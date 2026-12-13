import EmbeddedPostgres from 'embedded-postgres';
import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {createEvo360SandboxRouter} from '../docs/evo360-sandbox-router.mjs';
import {createEvo360SandboxHttp} from '../docs/evo360-sandbox-http.mjs';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {openSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,extname,sep} from 'node:path';

const root=resolve(process.env.QA_REPO_ROOT || '.');
if (!process.env.QA_GOTRUE_BIN || !process.env.QA_POSTGREST_BIN) throw Error('Set QA_GOTRUE_BIN and QA_POSTGREST_BIN to local binaries');
const folder=await mkdtemp(tmpdir()+'/evo-qa-');
const key=randomBytes(40).toString('hex'),pgPassword=randomBytes(24).toString('hex');
const password=randomBytes(24).toString('base64url'),email='chatito-qa@example.invalid';
const jwt=(role)=>{const t=[{alg:'HS256',typ:'JWT'},{role,exp:Math.floor(Date.now()/1000)+600}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');return t+'.'+createHmac('sha256',key).update(t).digest('base64url');};
const pg=new EmbeddedPostgres({databaseDir:folder+'/db',port:55641,user:'postgres',password:pgPassword,persistent:false,postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{}});
const dbUrl='postgres://postgres:'+pgPassword+'@127.0.0.1:55641/postgres';
const base='http://127.0.0.1:58841',rest='http://127.0.0.1:58842',origin='http://127.0.0.1:58843';
const log=openSync(folder+'/qa-services.log','w',0o600);
let auth, postgrest, app, client;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(url,process) {
 for(let i=0;i<65;i++){if(process.exitCode!==null)break;try{if((await fetch(url)).ok)return;}catch{}await pause(160);}
 throw Error('Un servicio local no inició: '+new URL(url).port);
}
try{
 await pg.initialise();await pg.start();client=pg.getPgClient();await client.connect();
 await client.query('create schema auth;create role anon;create role authenticated;create role service_role;create role supabase_auth_admin;grant anon,authenticated,service_role to postgres');
 const authEnv={...process.env,GOTRUE_API_HOST:'127.0.0.1',PORT:'58841',API_EXTERNAL_URL:base,GOTRUE_SITE_URL:origin,GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:dbUrl+'?sslmode=disable&search_path=auth',DB_NAMESPACE:'auth',GOTRUE_JWT_SECRET:key,GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_DISABLE_SIGNUP:'false',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true'};
 const mig=spawnSync(process.env.QA_GOTRUE_BIN,['migrate'],{env:authEnv,stdio:['ignore',log,log]});
 if(mig.status!==0)throw Error('Migración local Auth falló');
 auth=spawn(process.env.QA_GOTRUE_BIN,['serve'],{env:authEnv,stdio:['ignore',log,log]});await waitFor(base+'/health',auth);
 async function localUser(mail,name){
  const r=await fetch(base+'/admin/users',{method:'POST',headers:{authorization:'Bearer '+jwt('service_role'),'content-type':'application/json'},body:JSON.stringify({email:mail,password,email_confirm:true,user_metadata:{full_name:name}})});
  if(!r.ok)throw Error('No se pudo crear una identidad local ('+r.status+')');
  return (await r.json()).id;
 }
 const actor=await localUser(email,'Alumno QA'),other=await localUser('otro-alumno@example.invalid','Otro alumno');



 const fixtureRoot=root;
 const course='f6ea2179-09e6-4736-b6a1-0e90a5191cc4',foreign='2c360000-a710-4e60-8600-0e0c0a000001';
 const outsider=await localUser('ajeno@example.invalid','Ajeno QA');
 const rewrite=sql=>sql;
 const dir='tests/sql/evo360-entitlements/';
 for(const file of [dir+'fixture.sql','docs/evo360-entitlements-candidate.sql',dir+'integration-fixture.sql','docs/evo360-entitlements-integration-candidate.sql',dir+'runtime-fixture.sql','docs/evo360-review-runtime-candidate.sql']){
   let sql=rewrite(await readFile(fixtureRoot+'/'+file,'utf8'));
   if(file===dir+'fixture.sql')sql=sql.replace(/create role (anon|authenticated|service_role bypassrls);/g,'');
   if(file===dir+'integration-fixture.sql')sql=sql.replace('create schema auth;','').replace('create function auth.uid()', 'create or replace function auth.uid()').replace("nullif(current_setting('request.jwt.claim.sub', true), '')::uuid","coalesce(nullif(current_setting('request.jwt.claim.sub',true),''), nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid");
   await client.query(sql);
 }
 await client.query(`
  commit;
  alter table academy_profiles add column avatar_url text;
  alter table academy_courses add column featured boolean default false,add column created_at timestamptz default now(),add column category text default 'Especialidad',add column description text default 'Curso sintético de QA',add column subtitle text,add column cover_url text;
  alter table academy_modules add column position int default 1,add column title text default 'Módulo de prueba';
  alter table academy_lessons add column title text default 'Lección de prueba',add column position int default 1,add column content_html text default '<p>Contenido comprado de prueba.</p>',add column lesson_type text default 'text',add column duration_minutes int default 10,add column lesson_code text,add column video_url text;
  alter table academy_lesson_blocks alter column content type jsonb using jsonb_build_object('text',content);
  alter table academy_lesson_blocks add column block_type text default 'text',add column position int default 1;
  alter table academy_resources add column created_at timestamptz default now(),add column title text default 'Manual de prueba',add column resource_type text default 'pdf';
  alter table academy_lesson_progress alter column id set default gen_random_uuid(),add column completed_at timestamptz,add column updated_at timestamptz,add unique(user_id,lesson_id);
  alter table academy_lesson_notes alter column id set default gen_random_uuid(),add column updated_at timestamptz,add unique(user_id,lesson_id);
  alter table academy_block_responses add column updated_at timestamptz,add unique(user_id,block_id);
  alter table academy_assessments add column position int default 1,add column title text default 'Evaluación de prueba', add column assessment_type text default 'quiz',add column description text;
  alter table academy_profiles enable row level security;
  grant select on academy_profiles,academy_enrollments,academy_student_access,academy_products to authenticated;
  alter table academy_enrollments enable row level security;
  alter table academy_student_access enable row level security;
  create policy qa_profile on academy_profiles for select to authenticated using(id=auth.uid());
  create policy qa_enrollment on academy_enrollments for select to authenticated using(user_id=auth.uid());
  create policy qa_access on academy_student_access for select to authenticated using(user_id=auth.uid());
  alter table academy_student_access add foreign key(product_id) references academy_products(id);
  grant usage on schema auth to authenticated;

  delete from academy_private.evo360_paid_course_entitlements;
  delete from academy_student_access;
  delete from academy_orders;
  delete from academy_enrollments;
  update academy_courses set slug=null;
  alter table academy_student_access add column source text default 'manual',add column reference text,add column updated_at timestamptz default now(),add unique(user_id,product_id);
  insert into academy_profiles(id,account_status,role,full_name,email) values ('${actor}','active','student','Alumno QA','${email}'),('${other}','active','student','Otro alumno','otro-alumno@example.invalid'),('${outsider}','active','student','Ajeno QA','ajeno@example.invalid');
  create function public.qa_signup_profile() returns trigger language plpgsql security definer set search_path='' as $$
    begin insert into public.academy_profiles(id,account_status,role,full_name,email)
    values(new.id,'active','student',coalesce(new.raw_user_meta_data->>'full_name','Alumno QA'),new.email) on conflict do nothing;return new;end $$;
  create trigger qa_signup_profile after insert on auth.users for each row execute function public.qa_signup_profile();

 `);

 const paymentSetup=(await readFile(root+'/'+dir+'payment-check.sql','utf8')).split('-- Build on the original isolated schema')[1].split('insert into public.academy_student_access')[0];
 await client.query(paymentSetup.substring(paymentSetup.indexOf('alter table public.academy_orders')));
 const slugs=['evo360-faro-prospeccion','evo360-adre-calificacion','evo360-nora-seguimiento','evo360-mara-cierre','evo360-ivo-entrega','evo360-clara-cobranza','evo360-andy-coordinacion','evo360-alma-contenido','evo360-lupa-analitica','evo360-vera-calidad'];
 await client.query("update public.academy_courses set slug='evo360-lia-posiciona-tu-marca',title='Posiciona tu marca QA' where id=$1",[course]);
 for(let i=0;i<slugs.length;i++)await client.query("update public.academy_courses set slug=$1,title=$1 where id=$2",[slugs[i],'2c360000-a710-4e60-8600-0e0c0a0000'+String(i+1).padStart(2,'0')]);
 for (const f of ['docs/evo360-payment-proof-candidate.sql','docs/evo360-payment-grant-candidate.sql','docs/evo360-test-full-refund-candidate.sql','docs/evo360-test-checkout-binding-candidate.sql','docs/evo360-test-checkout-status-candidate.sql','docs/evo360-test-native-installments-candidate.sql'])await client.query(await readFile(root+'/'+f,'utf8'));
 postgrest=spawn(process.env.QA_POSTGREST_BIN,[],{env:{...process.env,PGRST_DB_URI:dbUrl,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:key,PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:'58842'},stdio:['ignore',log,log]});
 await waitFor(rest+'/',postgrest);
 // Model provider results only for browser-level test, no network to Stripe.
 const entries=new Map(), byOrder=new Map(), intents=new Map(), charges=new Map();
 const signatureKey=randomBytes(32),control=randomBytes(24).toString('hex');
 const signed=raw=>createHmac('sha256',signatureKey).update(raw).digest('hex');
 const rpc=async(token,name,payload)=>{
   const res=await fetch(rest+'/rpc/'+name,{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify(payload)});
   const data=await res.json();if(!res.ok)throw Error('RPC '+name+' rejected: '+res.status);return data;
 };
 const serviceRpc=(name,payload)=>rpc('Bearer '+jwt('service_role'),name,payload);
 const router=createEvo360SandboxRouter({mode:'isolated-test',msi3Enabled:true,
  successUrl:'https://example.invalid/?evo360Checkout=return',cancelUrl:'https://example.invalid/?evo360Checkout=return',
  authStart:async(bearer,payload)=>{
    const user=await fetch(base+'/user',{headers:{authorization:bearer}});if(!user.ok)throw Error('Auth rejected');
    return rpc(bearer,'academy_evo360_start_test_checkout',payload);
  },serviceRpc,
  checkoutApi:{
    async createSession(p,o){
     const old=byOrder.get(o.idempotencyKey);if(old)return old;
     const n=entries.size+10001,id='cs_test_BrowserQA'+n,amount=p.line_items[0].price_data.unit_amount;
     const item={id,object:'checkout.session',livemode:false,mode:'payment',status:'open',payment_status:'unpaid',client_reference_id:p.client_reference_id,amount_total:amount,currency:'mxn',payment_method_options:p.payment_method_options,url:'https://checkout.stripe.com/c/pay/'+id};
     byOrder.set(o.idempotencyKey,item);entries.set(id,item);return item;
    },retrieveSession:async id=>entries.get(id),retrieveIntent:async id=>intents.get(id),retrieveCharge:async id=>charges.get(id)
  },verifyEvent:async(raw,sig)=>{
    const expected=signed(raw);if(sig.length!==expected.length||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))throw Error('bad signature');return JSON.parse(Buffer.from(raw));
  }
 });
 const handle=createEvo360SandboxHttp({mode:'isolated-test',appOrigin:origin,router});
 async function fixtureEvent(sessionId,kind){
   const item=entries.get(sessionId);if(!item)throw Error('Unknown synthetic checkout');
   const suffix=sessionId.replace('cs_test_',''),pi='pi_'+suffix,ch='ch_'+suffix;
   const amount=item.amount_total,created=Math.floor(Date.now()/1000);
   let event;
   if(kind==='payment'){
     Object.assign(item,{status:'complete',payment_status:'paid',payment_intent:pi});
     intents.set(pi,{id:pi,object:'payment_intent',livemode:false,status:'succeeded',currency:'mxn',amount,amount_received:amount,latest_charge:ch});
     charges.set(ch,{id:ch,object:'charge',livemode:false,payment_intent:pi,currency:'mxn',amount,amount_captured:amount,status:'succeeded',paid:true,captured:true,refunded:false,amount_refunded:0,disputed:false,payment_method_details:{type:'card',card:{country:'MX',installments:item.payment_method_options?.card?.installments?.enabled?{plan:{count:3,type:'fixed_count',interval:'month'}}:null}}});
     event={id:'evt_Paid'+suffix,object:'event',livemode:false,created,type:'checkout.session.completed',data:{object:item}};
   }else{
     const charge=charges.get(ch);if(!charge)throw Error('Unpaid fixture');
     Object.assign(charge,{refunded:true,amount_refunded:amount});
     event={id:'evt_Refund'+suffix,object:'event',livemode:false,created,type:'charge.refunded',data:{object:charge}};
   }
   const raw=Buffer.from(JSON.stringify(event));
   const response=await handle(new Request(origin+'/api/evo360-sandbox/webhook',{method:'POST',headers:{'stripe-signature':signed(raw)},body:raw}));
   return {status:response.status,data:await response.json()};
 }
 const types={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.json':'application/json','.html':'text/html; charset=utf-8'};
 app=createServer(async(req,res)=>{try{
  const url=new URL(req.url,origin);
  if(url.pathname.startsWith('/api/evo360-sandbox/')){
    const chunks=[];for await(const c of req)chunks.push(c);
    const response=await handle(new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):undefined}));
    res.statusCode=response.status;res.setHeader('content-type','application/json');res.end(await response.text());return;
  }
  // Test-only control, not included in runtime or deployment.
  if(url.pathname==='/qa/fixture-event'&&req.method==='POST'&&req.headers['x-qa-control']===control){
    const chunks=[];for await(const c of req)chunks.push(c);const {sessionId,kind}=JSON.parse(Buffer.concat(chunks));
    const out=await fixtureEvent(sessionId,kind);res.statusCode=out.status;res.setHeader('content-type','application/json');res.end(JSON.stringify(out.data));return;
  }
  if(url.pathname.startsWith('/auth/v1/')||url.pathname.startsWith('/rest/v1/')){
   const target=url.pathname.startsWith('/auth')?base:rest;
   const chunks=[];for await(const ch of req)chunks.push(ch);
   const headers={...req.headers};delete headers.host;delete headers['content-length'];delete headers.connection;
   const reply=await fetch(target+url.pathname.slice(8)+url.search,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined});
   for(const name of ['content-type','content-range','preference-applied','location','range-unit'])if(reply.headers.has(name))res.setHeader(name,reply.headers.get(name));
   res.statusCode=reply.status;res.end(Buffer.from(await reply.arrayBuffer()));return;
  }
  if(url.pathname==='/supabase-config.js'){res.setHeader('content-type','application/javascript');res.end('window.SUPABASE_CONFIG='+JSON.stringify({url:origin,publishableKey:jwt('anon')})+';window.__COMPAS_EVO360_REVIEW_RUNTIME__="staging";window.__COMPAS_EVO360_CHECKOUT_RUNTIME__="isolated-test";window.__COMPAS_EVO360_MSI3_PREVIEW__="test-only";');return;}
  const rel=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(rel!=='__test_sdk.js'&&rel.split('/').some(part=>part.startsWith('.')||['docs','tests','node_modules'].includes(part))){res.statusCode=404;res.end();return;}
  const f=resolve(root,rel);
  if(!f.startsWith(root+sep)){res.statusCode=403;res.end();return;}
  let data=await readFile(f);
  if(rel==='bootstrap.js')data=data.toString().replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/g,'/__test_sdk.js');
  res.setHeader('content-type',types[extname(f)]||'application/octet-stream');res.end(data);
 }catch{if(req.url==='/__test_sdk.js'){res.setHeader('content-type','application/javascript');res.end(await readFile(resolve(root,'node_modules/@supabase/supabase-js/dist/umd/supabase.js')));return;}res.statusCode=404;res.end();}});
 await new Promise(r=>app.listen(58843,'127.0.0.1',r));

 const processBrowser=spawn('python',[resolve(root,'tests/evo360-checkout-browser.py')],{env:{...process.env,QA_ORIGIN:origin,QA_EMAIL:email,QA_PASSWORD:password,QA_OTHER:"otro-alumno@example.invalid",QA_ACTOR:actor,QA_COURSE:course,QA_FOREIGN:foreign,QA_OUTSIDER:outsider,QA_CONTROL:control},stdio:'inherit',timeout:90000});
 const outcome=await new Promise((resolve,reject)=>{processBrowser.on('error',reject);processBrowser.on('exit',resolve);});
 if(outcome!==0)throw Error('Fallo navegador');
 const amounts=(await client.query("select amount_minor, count(*)::int n from academy_private.evo360_test_checkout_bindings group by amount_minor order by amount_minor")).rows;
 if(JSON.stringify(amounts)!==JSON.stringify([{amount_minor:'299000',n:1},{amount_minor:'599000',n:1},{amount_minor:'1249000',n:1}]))throw Error('Wrong binding count or prices: '+JSON.stringify(amounts));
 const count=(await client.query("select (select count(*)::int from academy_private.evo360_test_purchase_proofs) as p,(select count(*)::int from academy_private.evo360_test_full_refund_proofs) as r")).rows[0];
 if(count.p!==3||count.r!==1)throw Error('Wrong reconciliation count');
 const termRows=(await client.query('select b.amount_minor,t.allowed_months,t.paid_months from academy_private.evo360_test_checkout_terms t join academy_private.evo360_test_checkout_bindings b using(order_id) order by b.amount_minor')).rows;
 if(JSON.stringify(termRows)!==JSON.stringify([{amount_minor:'299000',allowed_months:0,paid_months:0},{amount_minor:'599000',allowed_months:3,paid_months:3},{amount_minor:'1249000',allowed_months:0,paid_months:0}]))throw Error('Wrong native installment terms');
 console.log('PASS 3 server-bound purchases, 1 refund, only Implementa issued native 3-month plan and one full merchant settlement');

}finally{app?.close();auth?.kill();postgrest?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(folder,{recursive:true,force:true});}
