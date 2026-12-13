import EmbeddedPostgres from "embedded-postgres";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {createHmac,randomBytes} from "node:crypto";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createEvo360TestPaymentHandler} from "../docs/evo360-payment-webhook-candidate.mjs";
if (!process.env.QA_POSTGREST_BIN) throw Error("Set QA_POSTGREST_BIN to the local PostgREST binary");
const paths="tests/sql/evo360-entitlements/";
const files=[paths+"fixture.sql","docs/evo360-entitlements-candidate.sql",paths+"integration-fixture.sql","docs/evo360-entitlements-integration-candidate.sql",paths+"runtime-fixture.sql","docs/evo360-review-runtime-candidate.sql","docs/evo360-payment-proof-candidate.sql","docs/evo360-payment-grant-candidate.sql"];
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
 await client.query("grant anon,authenticated,service_role to postgres; update public.academy_student_access set status='revoked' where user_id='10000000-0000-4000-8000-000000000001'; alter table public.academy_student_access add column source text default 'manual', add column reference text, add column updated_at timestamptz default now(); delete from public.academy_student_access where id in ('40000000-0000-4000-8000-000000000011','40000000-0000-4000-8000-000000000014'); alter table public.academy_student_access add unique(user_id,product_id);");
 server=spawn(process.env.QA_POSTGREST_BIN,[],{env:{...process.env,PGRST_DB_URI:`postgres://postgres:${password}@127.0.0.1:55662/postgres`,PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"58862"},stdio:"ignore"});
 let up=false;for(let i=0;i<72;i++){try{if((await fetch(rest+"/")).ok){up=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
 assert(up,"PostgREST failed to start");
 const body={p_order:"50000000-0000-4000-8000-000000000011",p_bound_user:actor,p_bound_product:"ec360000-a710-4e60-8600-0e0c00000002",p_bound_workspace:"91000000-0000-4000-8000-000000000001",p_checkout:"cs_test_Correlated11",p_payment_intent:"pi_Correlated11",p_amount_minor:599000,p_currency:"MXN",p_livemode:false,p_settled_at:new Date(Date.now()-2*86400000).toISOString(),p_consent_ref:"consent_test_0011",p_consent_at:new Date(Date.now()-3*86400000).toISOString()};
 const course={p_course:"2c360000-a710-4e60-8600-0e0c0a000004"};
 const mode=(sub)=>rpc("authenticated","academy_evo360_my_course_mode",course,sub);
 assert.deepEqual(await mode(actor),{status:200,body:"none"});
 assert.equal((await rpc("authenticated","academy_evo360_apply_test_purchase",body,actor)).status,403);
 console.log("PASS authenticated HTTP cannot attest own order");
 const timestamp=Math.floor(Date.now()/1000);
 const event={id:'evt_Fictional12345',object:'event',created:timestamp,livemode:false,type:'checkout.session.completed',data:{object:{id:body.p_checkout,object:'checkout.session',livemode:false}}};
 const raw=Buffer.from(JSON.stringify(event));
 const sig=createHmac("sha256",secret).update(timestamp+'.').update(raw).digest('hex');
 const handler=createEvo360TestPaymentHandler({
   mode:'isolated-test',verifyEvent:async(bytes,signature)=>{assert.equal(signature,createHmac("sha256",secret).update(timestamp+'.').update(bytes).digest('hex'));return JSON.parse(bytes.toString());},
   retrieveSession:async()=>({id:body.p_checkout,object:'checkout.session',livemode:false,mode:'payment',payment_status:'paid',status:'complete',currency:'mxn',amount_total:body.p_amount_minor,client_reference_id:body.p_order,payment_intent:body.p_payment_intent}),
   retrieveIntent:async()=>({id:body.p_payment_intent,object:'payment_intent',livemode:false,status:'succeeded',currency:'mxn',amount:body.p_amount_minor,amount_received:body.p_amount_minor,latest_charge:'ch_Fictional12345'}),
   retrieveCharge:async()=>({id:'ch_Fictional12345',object:'charge',livemode:false,payment_intent:body.p_payment_intent,currency:'mxn',amount:body.p_amount_minor,amount_captured:body.p_amount_minor,status:'succeeded',paid:true,captured:true,refunded:false,amount_refunded:0,disputed:false}),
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
 console.log("PASS service RPC concurrent retries create exactly one 90d grant and one snapshot; owning student transitions none → training → review");
}catch(e){console.error(e);process.exitCode=1}
finally{server?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})}
