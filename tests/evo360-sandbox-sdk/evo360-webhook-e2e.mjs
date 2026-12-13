import EmbeddedPostgres from 'embedded-postgres';
import Stripe from 'stripe';
import {readFile,mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHmac,randomBytes} from 'node:crypto';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createEvo360SandboxRouter} from '../../docs/evo360-sandbox-router.mjs';
const run=promisify(execFile);
for(const k of ['QA_STRIPE_HOME','QA_STRIPE_CONFIG','QA_STRIPE_CLI_BIN','QA_POSTGREST_BIN','QA_EXPECTED_STRIPE_ACCOUNT','QA_RESULT_DIR'])if(!process.env[k])throw Error('Missing '+k);
const resultDir=resolve(process.env.QA_RESULT_DIR);await mkdir(resultDir,{recursive:true,mode:0o700});
const env={...process.env,HOME:resolve(process.env.QA_STRIPE_HOME),XDG_CONFIG_HOME:resolve(process.env.QA_STRIPE_HOME,'.config')};delete env.STRIPE_API_KEY;
const cliArgs=['--config',resolve(process.env.QA_STRIPE_CONFIG),'--project-name','evo360-qa','--color','off'];
async function stripeCli(...args){
 assert.ok(!args.includes('--live'),'LIVE prohibited');
 const r=await run(resolve(process.env.QA_STRIPE_CLI_BIN),[...cliArgs,...args],{env,timeout:30000,maxBuffer:8*1024*1024});
 return JSON.parse(r.stdout);
}
const account=await stripeCli('get','/v1/account','--confirm');
assert.equal(account.id,process.env.QA_EXPECTED_STRIPE_ACCOUNT,'expected authorized sandbox only');
const msi3Enabled=process.env.QA_MSI3_DASHBOARD_VERIFIED==='only-three-months';
if(msi3Enabled){
 const checked=Date.parse(process.env.QA_MSI3_VERIFIED_AT||'');
 assert.equal(account.country,'MX');assert.ok(Number.isFinite(checked)&&checked<=Date.now()&&Date.now()-checked<86400000,'Recent exact Sandbox Dashboard verification required');
}
let endpointSecret=''; let listener;
const stripe = new Stripe('sk_test_synthetic_no_network_for_signature');
const paths='tests/sql/evo360-entitlements/';
const files=[paths+'fixture.sql','docs/evo360-entitlements-candidate.sql',paths+'integration-fixture.sql','docs/evo360-entitlements-integration-candidate.sql',paths+'runtime-fixture.sql','docs/evo360-review-runtime-candidate.sql','docs/evo360-payment-proof-candidate.sql','docs/evo360-payment-grant-candidate.sql','docs/evo360-test-full-refund-candidate.sql'];
const dir=await mkdtemp(tmpdir()+'/evo360-webhook-http-');
const password=randomBytes(24).toString('hex'),jwtSecret=randomBytes(30).toString('hex');
const pg=new EmbeddedPostgres({databaseDir:dir+'/db',port:55685,user:'postgres',password,persistent:false,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{}});
const jwt=(role,sub)=>{const head=[{alg:'HS256',typ:'JWT'},{role,sub,exp:Math.floor(Date.now()/1000)+1800}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');return head+'.'+createHmac('sha256',jwtSecret).update(head).digest('base64url')};
const actor='10000000-0000-4000-8000-000000000002',other='10000000-0000-4000-8000-000000000001',rest='http://127.0.0.1:58885';
const actorToken=jwt('authenticated',actor),otherToken=jwt('authenticated',other);
let client,postgrest,http;
async function rpc(token,name,payload){
 const r=await fetch(rest+'/rpc/'+name,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(payload)});
 const body=await r.json();if(!r.ok)throw Error('RPC '+name+' status '+r.status);return body;
}
const serviceRpc=(name,payload)=>rpc(jwt('service_role'),name,payload);
function flatten(obj,prefix='',out=[]){for(const [k,v] of Object.entries(obj)){const name=prefix?prefix+'['+k+']':k;if(v&&typeof v==='object')flatten(v,name,out);else out.push('-d',name+'='+v);}return out;}
const cliProvider={
 createSession:async(params,options)=>stripeCli('post','/v1/checkout/sessions','--confirm','--idempotency',options.idempotencyKey,...flatten(params)),
 retrieveSession:id=>stripeCli('get','/v1/checkout/sessions/'+id,'--confirm'),
 retrieveIntent:id=>stripeCli('get','/v1/payment_intents/'+id,'--confirm'),
 retrieveCharge:id=>stripeCli('get','/v1/charges/'+id,'--confirm')
};
const cleanup=async()=>{listener?.kill();http?.close();postgrest?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(dir,{recursive:true,force:true});};
process.on('SIGTERM',async()=>{await cleanup();process.exit(0)});
try{
 await pg.initialise();await pg.start();client=pg.getPgClient();await client.connect();
 for(const file of files){let sql=await readFile(resolve(file),'utf8');if(file.endsWith('integration-fixture.sql'))sql=sql.replace("nullif(current_setting('request.jwt.claim.sub', true), '')::uuid","coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid");await client.query(sql);}
 let fixture=await readFile(resolve(paths+'payment-check.sql'),'utf8');
 await client.query(fixture.split('-- Build on the original isolated schema')[1].split("select pg_temp.check_payment('anonymous")[0].replace(/^.*?delete from public.academy_product_contents;/s,"alter table public.academy_orders add column provider text default 'manual'; alter table public.academy_orders add column provider_order_id text; delete from public.academy_product_contents;"));
 await client.query("grant anon,authenticated,service_role to postgres; update public.academy_student_access set status='revoked' where user_id='10000000-0000-4000-8000-000000000001'; alter table public.academy_student_access add column source text default 'manual', add column reference text, add column updated_at timestamptz default now(); delete from public.academy_student_access where id in ('40000000-0000-4000-8000-000000000011','40000000-0000-4000-8000-000000000014'); alter table public.academy_student_access add unique(user_id,product_id);");
 await client.query(await readFile(resolve('docs/evo360-test-checkout-binding-candidate.sql'),'utf8'));
 await client.query(await readFile(resolve('docs/evo360-test-native-installments-candidate.sql'),'utf8'));
 postgrest=spawn(resolve(process.env.QA_POSTGREST_BIN),[],{env:{...process.env,PGRST_DB_URI:'postgres://postgres:'+password+'@127.0.0.1:55685/postgres',PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:jwtSecret,PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:'58885'},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(rest+'/')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const receiver=createEvo360SandboxRouter({mode:'isolated-test',msi3Enabled,checkoutApi:cliProvider,verifyEvent:(raw,sig)=>stripe.webhooks.constructEvent(Buffer.from(raw),sig,endpointSecret,300),authStart:(bearer,args)=>rpc(bearer.slice(7),'academy_evo360_start_test_checkout',args),serviceRpc,successUrl:'https://example.invalid/compas-qa/complete',cancelUrl:'https://example.invalid/compas-qa/cancel'});
 http=createServer(async(req,res)=>{
  if(!['/checkout','/webhook','/health'].includes(req.url)){res.writeHead(404);return res.end()}
  if(req.url==='/health'){res.writeHead(200);return res.end('isolated')}
  const chunks=[];let size=0;try{
   for await(const c of req){size+=c.length;if(size>262144){res.writeHead(413);return res.end()}chunks.push(c)}
   const request=new Request('http://127.0.0.1:58897'+req.url,{method:req.method,headers:req.headers,body:Buffer.concat(chunks)});
   const result=await (req.url==='/checkout'?receiver.checkout(request):receiver.webhook(request));
   const out=await result.text();res.writeHead(result.status,{'content-type':'application/json'});res.end(out);
   if(req.url==='/webhook')console.log('Stripe webhook HTTP',result.status,JSON.parse(out).code);
  }catch{res.writeHead(503);res.end('test receiver error')}
 });
 await new Promise(r=>http.listen(58897,'127.0.0.1',r));
 // Keep Stripe's websocket relay and local HTTP server in one execution network namespace.
 listener=spawn(resolve(process.env.QA_STRIPE_CLI_BIN),[...cliArgs,'listen','--skip-update','--events','checkout.session.completed,checkout.session.async_payment_succeeded,charge.refunded','--events-from','@self','--forward-to','http://127.0.0.1:58897/webhook'],{env,stdio:['ignore','pipe','pipe']});
 let lines='';
 const listenerReady=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('listener readiness timeout')),30000);
  const receive=buf=>{lines+=buf.toString();const m=lines.match(/whsec_[A-Za-z0-9]+/);
    if(m&&!endpointSecret){endpointSecret=m[0];clearTimeout(timeout);resolve();}
    for(const line of buf.toString().split('\n'))if(/-->|<--|Failed to POST|ERROR/.test(line))console.log('CLI',line.replace(/whsec_[A-Za-z0-9]+/g,'[secret]').slice(0,450));};
  listener.stdout.on('data',receive);listener.stderr.on('data',receive);listener.once('exit',()=>{clearTimeout(timeout);reject(Error('listener stopped'));});
 });
 await listenerReady;console.log('PASS authentic Stripe CLI relay connected; signing secret held in memory');
 const product='ec360000-a710-4e60-8600-0e0c00000002',course={p_course:'2c360000-a710-4e60-8600-0e0c0a000004'};
 const mode=(token)=>rpc(token,'academy_evo360_my_course_mode',course);
 assert.equal(await mode(actorToken),'none');assert.equal(await mode(otherToken),'none');
 const checkout=async()=>{const r=await fetch('http://127.0.0.1:58897/checkout',{method:'POST',headers:{authorization:'Bearer '+actorToken,'content-type':'application/json'},body:JSON.stringify({productId:product,offer:'cash',termsVersion:'evo360-sandbox-2026-12-13',accept:true})});const b=await r.json();assert.equal(r.status,200,JSON.stringify(b));return b;};
 const first=await checkout(),same=await checkout();assert.deepEqual(first,same);
 const checkoutId=new URL(first.checkoutUrl).pathname.split('/').pop();
 await writeFile(resolve(resultDir,'bound.json'),JSON.stringify({checkoutId,orderId:first.orderId,checkoutUrl:first.checkoutUrl}),{mode:0o600});
 console.log('PASS authenticated intent ready, one server order, same Checkout on retry. Await actual Stripe test payment.');
 async function stats(){
  const records=await client.query('select count(*)::int n from academy_private.evo360_test_purchase_proofs');
  const refunds=await client.query('select count(*)::int n from academy_private.evo360_test_full_refund_proofs');
  const terms=await serviceRpc('academy_evo360_get_test_checkout_terms',{p_checkout:checkoutId});
  const result={actor:await mode(actorToken),other:await mode(otherToken),purchases:records.rows[0].n,refunds:refunds.rows[0].n,terms};
  await writeFile(resolve(resultDir,'stats.json'),JSON.stringify(result),{mode:0o600});return result;
 }
 let last='';const timer=setInterval(async()=>{try{const s=await stats();const line=JSON.stringify(s);if(line!==last){console.log('Access:',line);last=line;}}catch{console.log('stats not ready')}},1500);
 setTimeout(async()=>{clearInterval(timer);await cleanup();process.exit(0)},600000);
}catch(e){console.error('QA failed:',e.message);await cleanup();process.exitCode=1}
