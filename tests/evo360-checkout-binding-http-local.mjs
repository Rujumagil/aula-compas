import EmbeddedPostgres from "embedded-postgres";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {createHmac,randomBytes} from "node:crypto";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
if (!process.env.QA_POSTGREST_BIN) throw Error("Set QA_POSTGREST_BIN to the local PostgREST binary");
const paths="tests/sql/evo360-entitlements/";
const files=[paths+"fixture.sql","docs/evo360-entitlements-candidate.sql",paths+"integration-fixture.sql","docs/evo360-entitlements-integration-candidate.sql",paths+"runtime-fixture.sql","docs/evo360-review-runtime-candidate.sql","docs/evo360-payment-proof-candidate.sql","docs/evo360-payment-grant-candidate.sql","docs/evo360-test-full-refund-candidate.sql"];
const dir=await mkdtemp(tmpdir()+"/evo-payment-http-");
const password=randomBytes(30).toString("hex"),secret=randomBytes(30).toString("hex");
const pg=new EmbeddedPostgres({databaseDir:dir+"/db",port:55682,user:"postgres",password,persistent:false,postgresFlags:["-h","127.0.0.1","-c","unix_socket_directories="],onLog:()=>{}});
const jwt=(role,sub)=>{
 const prefix=[{alg:"HS256",typ:"JWT"},{role,sub,exp:Math.floor(Date.now()/1000)+120}].map(v=>Buffer.from(JSON.stringify(v)).toString("base64url")).join(".");
 return prefix+"."+createHmac("sha256",secret).update(prefix).digest("base64url");
};
const actor="10000000-0000-4000-8000-000000000002", other="10000000-0000-4000-8000-000000000001",rest="http://127.0.0.1:58882";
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
 await client.query(await readFile(new URL('../docs/evo360-test-checkout-binding-candidate.sql',import.meta.url),'utf8'));
 server=spawn(process.env.QA_POSTGREST_BIN,[],{env:{...process.env,PGRST_DB_URI:`postgres://postgres:${password}@127.0.0.1:55682/postgres`,PGRST_DB_SCHEMAS:"public",PGRST_DB_ANON_ROLE:"anon",PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:"127.0.0.1",PGRST_SERVER_PORT:"58882"},stdio:"ignore"});
 let up=false;for(let i=0;i<72;i++){try{if((await fetch(rest+"/")).ok){up=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
 assert(up,"PostgREST failed to start");
 const product='ec360000-a710-4e60-8600-0e0c00000002';
 const course={p_course:"2c360000-a710-4e60-8600-0e0c0a000004"};
 const svc=(name,body)=>rpc('service_role','academy_evo360_'+name,body);
 const auth=(name,body,sub=actor)=>rpc('authenticated','academy_evo360_'+name,body,sub);
 const input={p_product:product,p_offer:'cash',p_terms_version:'evo360-sandbox-2026-12-13',p_accept:true};
 assert.equal((await auth('start_test_checkout',{...input,p_accept:false})).status,400);
 assert.equal((await auth('start_test_checkout',{...input,p_terms_version:'unknown'})).status,400);
 assert.equal((await auth('start_test_checkout',{...input,p_offer:'installments'})).status,400);
 assert.equal((await auth('start_test_checkout',{...input,p_amount:1})).status,404);
 assert.equal((await auth('start_test_checkout',input,other)).status,400);
 console.log('PASS refuses missing/unknown consent, unapproved offer, browser amount and existing/revoked access');
 const [first,retry]=await Promise.all([auth('start_test_checkout',input),auth('start_test_checkout',input)]);
 assert.equal(first.status,200,JSON.stringify(first)); assert.deepEqual(retry,first);
 assert.equal(first.body.userId,actor); assert.equal(first.body.productId,product);
 assert.equal(first.body.workspaceId,'91000000-0000-4000-8000-000000000001');
 assert.equal(first.body.amountMinor,599000);assert.equal(first.body.checkoutId,null);
 const binding={p_order:first.body.orderId,p_checkout:'cs_test_BindingHTTP1234'};
 const get={p_checkout:binding.p_checkout};
 assert.equal((await auth('bind_test_checkout',binding)).status,403);
 assert.equal((await auth('get_test_checkout_binding',get)).status,403);
 assert.equal((await svc('bind_test_checkout',{...binding,p_checkout:'cs_live_BindingHTTP1234'})).status,400);
 assert.equal((await svc('bind_test_checkout',binding)).status,200);
 assert.equal((await svc('bind_test_checkout',binding)).status,200);
 assert.equal((await svc('bind_test_checkout',{...binding,p_checkout:'cs_test_AlternateHTTP1234'})).status,400);
 assert.equal((await svc('get_test_checkout_binding',get)).body.consentRef,first.body.consentRef);
 assert.equal((await svc('get_test_checkout_binding',get)).body.settledAt,null);
 console.log('PASS authenticated concurrent checkout creates one priced order; only service can bind/read immutable sandbox session');
 const proof={...get,p_payment_intent:'pi_BindingHTTP1234',p_amount_minor:599000,p_currency:'MXN',p_livemode:false,p_settled_at:new Date(Math.floor(Date.now()/1000)*1000).toISOString()};
 assert.equal((await auth('reconcile_test_checkout',proof)).status,403);
 assert.equal((await svc('reconcile_test_checkout',{...proof,p_livemode:true})).status,400);
 assert.equal((await svc('reconcile_test_checkout',{...proof,p_amount_minor:1})).status,400);
 assert.equal((await svc('reconcile_test_checkout',{...proof,p_checkout:'cs_test_MissingHTTP1234'})).status,400);
 assert.equal((await svc('reconcile_test_checkout',{...proof,p_settled_at:new Date(Date.now()-60000).toISOString()})).status,400);
 assert.equal((await auth('my_course_mode',course)).body,'none');
 const [p1,p2]=await Promise.all([svc('reconcile_test_checkout',proof),svc('reconcile_test_checkout',proof)]);
 assert.deepEqual(p1,{status:200,body:5});assert.deepEqual(p2,p1);
 assert.equal((await auth('my_course_mode',course)).body,'training');
 assert.equal((await auth('my_course_mode',course,other)).body,'none');
 const purchased=(await svc('get_test_checkout_binding',get)).body;
 assert.equal(purchased.paymentIntentId,proof.p_payment_intent);
 assert.ok(purchased.settledAt);
 assert.deepEqual((await svc('get_test_checkout_by_payment_intent',{p_payment_intent:proof.p_payment_intent})).body,purchased);
 assert.equal((await svc('reconcile_test_checkout',{...proof,p_payment_intent:'pi_Conflicting1234'})).status,400);
 assert.equal((await client.query("select count(*)::int as n from academy_private.evo360_test_purchase_proofs")).rows[0].n,1);
 await client.query("update public.academy_student_access set granted_at=now()-interval '91 days',expires_at=now()-interval '1 day',status='expired' where user_id=$1 and product_id=$2",[actor,product]);
 assert.equal((await auth('my_course_mode',course)).body,'review');
 const refund={p_order:first.body.orderId,p_checkout:get.p_checkout,p_payment_intent:proof.p_payment_intent,
   p_charge:'ch_BindingHTTP1234',p_event:'evt_BindingRefundHTTP1234',p_refund_minor:599000,p_currency:'MXN',p_livemode:false,
   p_refunded_at:new Date().toISOString()};
 assert.deepEqual(await svc('revoke_test_full_refund',refund),{status:200,body:5});
 assert.deepEqual(await svc('reconcile_test_checkout',{...proof,p_settled_at:new Date().toISOString()}),p1);
 assert.equal((await svc('get_test_checkout_binding',get)).body.settledAt,purchased.settledAt);
 assert.equal((await auth('my_course_mode',course)).body,'none');
 console.log('PASS full refund revokes purchased review; later payment notification with same intent cannot regrant or change original settlement');
 console.log('PASS service-only payment, mismatches rejected; concurrent replay is one grant, one proof and correct owner/review; lookup supports refund routing');
}catch(e){console.error(e);process.exitCode=1}
finally{server?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true})}

