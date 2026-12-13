import EmbeddedPostgres from "embedded-postgres";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {createHmac,randomBytes} from "node:crypto";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createEvo360TestRefundHandler} from "../docs/evo360-test-refund-adapter.mjs";
import {createEvo360TestPaymentHandler} from "../docs/evo360-payment-webhook-candidate.mjs";
if (!process.env.QA_POSTGREST_BIN) throw Error("Set QA_POSTGREST_BIN to the local PostgREST binary");
const stripe=JSON.parse(await readFile(new URL("./fixtures/stripe-sandbox-payment-20261213.json",import.meta.url),"utf8"));
assert.equal(stripe.session.livemode,false);assert.equal(stripe.event.livemode,false);assert.equal(stripe.intent.livemode,false);assert.equal(stripe.charge.livemode,false);
const refund=JSON.parse(await readFile(new URL("./fixtures/stripe-sandbox-refund-20261213.json",import.meta.url),"utf8"));
assert.equal(refund.charge.livemode,false);assert.equal(refund.event.livemode,false);assert.equal(refund.refund.status,"succeeded");
const paths="tests/sql/evo360-entitlements/";
const files=[paths+"fixture.sql","docs/evo360-entitlements-candidate.sql",paths+"integration-fixture.sql","docs/evo360-entitlements-integration-candidate.sql",paths+"runtime-fixture.sql","docs/evo360-review-runtime-candidate.sql","docs/evo360-payment-proof-candidate.sql","docs/evo360-payment-grant-candidate.sql","docs/evo360-test-full-refund-candidate.sql"];
const dir=await mkdtemp(tmpdir()+"/evo-payment-http-");
const password=randomBytes(30).toString("hex"),secret=randomBytes(30).toString("hex");
const pg=new EmbeddedPostgres({databaseDir:dir+"/db",port:55662,user:"postgres",password,persistent:false,postgresFlags:["-h","127.0.0.1","-c","unix_socket_directories="],onLog:()=>{}});
const jwt=(role,sub)=>{
 const prefix=[{alg:"HS256",typ:"JWT"},{role,sub,exp:Math.floor(Date.now()/1000)+120}].map(v=>Buffer.from(JSON.stringify(v)).toString("base64url")).join(".");
 return prefix+"."+createHmac("sha256",secret).update(prefix).digest("base64url");
};
const actor="10000000-0000-4000-8000-000000000002", other="10000000-0000-4000-8000-000000000001",rest="http://127.0.0.1:58862";
let client,server;
async function rpc(role,path,body,sub){
 const h={authorization:"Bearer "+jwt(role,sub),"content-type":"application/json"};
 const res=await fetch(rest+"/rpc/"+path,{method:"POST",headers:h,body:JSON.stringify(body)});
 return {status:res.status,body:await res.json()};
}
try{
 await pg.initialise(); await pg.start(); client=pg.getPgClient(); await client.connect();
 for(const p of files){
  let sql=await readFile(new URL("../"+p,import.meta.url),"utf8");
  if(p.endsWith("integration-fixture.sql"))sql=sql.replace("nullif(current_setting('request.jwt.claim.sub', true), '')::uuid","coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid");
  await client.query(sql);
 }
 let fixture=await readFile(new URL("../"+paths+"payment-check.sql",import.meta.url),"utf8");
 await client.query(fixture.split("-- Build on the original isolated schema")[1].split("select pg_temp.check_payment('anonymous")[0].replace(/^.*?delete from public.academy_product_contents;/s,"alter table public.academy_orders add column provider text default 'manual'; alter table public.academy_orders add column provider_order_id text; delete from public.academy_product_contents;"));
 await client.query("grant anon,authenticated,service_role to postgres; update public.academy_student_access set status='revoked' where user_id='10000000-0000-4000-8000-000000000001'; alter table public.academy_student_access add column source text default 'manual', add column reference text, add column updated_at timestamptz default now(); delete from public.academy_student_access where id in ('40000000-0000-4000-8000-000000000012','40000000-0000-4000-8000-000000000014'); alter table public.academy_student_access add unique(user_id,product_id);");
 await client.query("update public.academy_orders set id=$1, provider_order_id=$2, approved_at=$3 where id='50000000-0000-4000-8000-000000000012'",[stripe.session.client_reference_id,stripe.session.id,new Date(stripe.event.created*1000).toISOString()]);
 server=spawn(process.env.QA_POSTGREST_BIN,[],{env:{...process.env,PGRST_DB_URI:`postgres://postgres:${password}@127.0.0.1:55662/postgres`,PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"58862"},stdio:"ignore"});
 let up=false;for(let i=0;i<72;i++){try{if((await fetch(rest+"/")).ok){up=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
 assert(up,"PostgREST failed to start");
 const body={p_order:stripe.session.client_reference_id,p_bound_user:actor,p_bound_product:"ec360000-a710-4e60-8600-0e0c00000001",p_bound_workspace:"91000000-0000-4000-8000-000000000001",p_checkout:stripe.session.id,p_payment_intent:stripe.intent.id,p_amount_minor:stripe.session.amount_total,p_currency:stripe.session.currency.toUpperCase(),p_livemode:false,p_settled_at:new Date(stripe.event.created*1000).toISOString(),p_consent_ref:"consent_fixture_sandbox_001",p_consent_at:new Date((stripe.session.created-1)*1000).toISOString()};
 const course={p_course:"f6ea2179-09e6-4736-b6a1-0e90a5191cc4"};
 const mode=(sub)=>rpc("authenticated","academy_evo360_my_course_mode",course,sub);
 assert.deepEqual(await mode(actor),{status:200,body:"none"});
 assert.equal((await rpc("authenticated","academy_evo360_apply_test_purchase",body,actor)).status,403);
 console.log("PASS authenticated HTTP cannot attest own order");
 const timestamp=Math.floor(Date.now()/1000);
 const event=stripe.event;
 const raw=Buffer.from(JSON.stringify(event));
 const sig=createHmac("sha256",secret).update(timestamp+'.').update(raw).digest('hex');
 const handler=createEvo360TestPaymentHandler({
   mode:'isolated-test',verifyEvent:async(bytes,signature)=>{assert.equal(signature,createHmac("sha256",secret).update(timestamp+'.').update(bytes).digest('hex'));return JSON.parse(bytes.toString());},
   retrieveSession:async id=>{assert.equal(id,stripe.session.id);return stripe.session;},
   retrieveIntent:async id=>{assert.equal(id,stripe.intent.id);return stripe.intent;},
   retrieveCharge:async id=>{assert.equal(id,stripe.charge.id);return stripe.charge;},
   lookupBinding:async()=>({checkoutId:body.p_checkout,livemode:false,orderId:body.p_order,userId:body.p_bound_user,productId:body.p_bound_product,workspaceId:body.p_bound_workspace,amountMinor:body.p_amount_minor,currency:body.p_currency,consentRef:body.p_consent_ref,consentAt:body.p_consent_at,settledAt:body.p_settled_at}),
   recordProof:async payload=>{const r=await rpc('service_role','academy_evo360_apply_test_purchase',payload);if(r.status!==200)throw Error('proof failed');return r.body}
 });
 const request=()=>handler(raw,sig);
 assert.deepEqual(await Promise.all([request(),request()]),[{status:200,code:'proof_recorded'},{status:200,code:'proof_recorded'}]);
 assert.deepEqual(await mode(actor),{status:200,body:"training"});
 const access=await client.query("select count(*)::int as count from public.academy_student_access where user_id=$1 and product_id=$2 and expires_at=granted_at+interval '2160 hours'",[actor,body.p_bound_product]);
 assert.equal(access.rows[0].count,1);
 await client.query("update public.academy_student_access set granted_at=now()-interval '91 days',expires_at=now()-interval '1 day',status='expired' where user_id=$1 and product_id=$2",[actor,body.p_bound_product]);
 assert.deepEqual(await mode(actor),{status:200,body:"review"});
 assert.deepEqual(await mode(other),{status:200,body:"none"});
 assert.equal((await client.query("select count(*)::int as count from academy_private.evo360_test_purchase_proofs")).rows[0].count,1);
 // Refund provider event was retrieved through Stripe's sandbox API. For local
 // replay only the original transport signature is replaced with a fixture HMAC.
 const refundPayload=Buffer.from(JSON.stringify(refund.event));
 const refundSig=createHmac("sha256",secret).update(timestamp+'.').update(refundPayload).digest('hex');
 const recordRefund=async payload=>{const r=await rpc('service_role','academy_evo360_revoke_test_full_refund',payload);if(r.status!==200)throw Error('refund proof failed: '+r.status);return r.body};
 const verify=async (bytes,signature)=>{assert.equal(signature,createHmac("sha256",secret).update(timestamp+'.').update(bytes).digest('hex'));return JSON.parse(bytes.toString());};
 const lookup=async pi=>{assert.equal(pi,stripe.intent.id);return {orderId:body.p_order,checkoutId:body.p_checkout,paymentIntentId:body.p_payment_intent,currency:'MXN',livemode:false,amountMinor:body.p_amount_minor,courseCount:1}};
 const mkRefund=(ch,rec=recordRefund)=>createEvo360TestRefundHandler({mode:'isolated-test',verifyEvent:verify,retrieveCharge:async id=>{assert.equal(id,ch.id);return ch},lookupBinding:lookup,recordRefund:rec});
 const noWrite=()=>{throw Error('should not write')};
 assert.equal((await mkRefund({...refund.charge,refunded:false,amount_refunded:1},noWrite)(refundPayload,refundSig)).code,'review_partial');
 assert.deepEqual(await mode(actor),{status:200,body:"review"});
 const refundBody={p_order:body.p_order,p_checkout:body.p_checkout,p_payment_intent:body.p_payment_intent,p_charge:refund.charge.id,p_event:refund.event.id,p_refund_minor:refund.charge.amount_refunded,p_currency:'MXN',p_livemode:false,p_refunded_at:new Date(refund.event.created*1000).toISOString()};
 assert.equal((await rpc('authenticated','academy_evo360_revoke_test_full_refund',refundBody,actor)).status,403);
 const apply=mkRefund(refund.charge);
 assert.deepEqual(await Promise.all([apply(refundPayload,refundSig),apply(refundPayload,refundSig)]),[{status:200,code:'revoked'},{status:200,code:'revoked'}]);
 assert.deepEqual(await mode(actor),{status:200,body:"none"});
 assert.equal((await client.query("select count(*)::int as count from academy_private.evo360_test_full_refund_proofs")).rows[0].count,1);
 await request();
 assert.deepEqual(await mode(actor),{status:200,body:"none"});
 assert.deepEqual(await mode(other),{status:200,body:"none"});
 console.log("PASS real Sandbox full-refund replay: partial rejected, student 403, duplicate refund one proof, access none, old purchase cannot reactivate");
 console.log("PASS authentic sandbox objects retrieved via API, local replay and two service RPC calls: exactly one 90d grant and one snapshot; owning student transitions none → training → review; outsider none");
}catch(e){console.error(e);process.exitCode=1}
finally{server?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})}

