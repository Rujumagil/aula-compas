import EmbeddedPostgres from 'embedded-postgres';
import {randomBytes,createHmac} from 'node:crypto';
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
 const authEnv={...process.env,GOTRUE_API_HOST:'127.0.0.1',PORT:'58841',API_EXTERNAL_URL:base,GOTRUE_SITE_URL:origin,GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:dbUrl+'?sslmode=disable&search_path=auth',DB_NAMESPACE:'auth',GOTRUE_JWT_SECRET:key,GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true'};
 const mig=spawnSync(process.env.QA_GOTRUE_BIN,['migrate'],{env:authEnv,stdio:['ignore',log,log]});
 if(mig.status!==0)throw Error('Migración local Auth falló');
 auth=spawn(process.env.QA_GOTRUE_BIN,['serve'],{env:authEnv,stdio:['ignore',log,log]});await waitFor(base+'/health',auth);
 async function localUser(mail,name){
  const r=await fetch(base+'/admin/users',{method:'POST',headers:{authorization:'Bearer '+jwt('service_role'),'content-type':'application/json'},body:JSON.stringify({email:mail,password,email_confirm:true,user_metadata:{full_name:name}})});
  if(!r.ok)throw Error('No se pudo crear una identidad local ('+r.status+')');
  return (await r.json()).id;
 }
 const actor=await localUser(email,'Chatito QA'),other=await localUser('otro-alumno@example.invalid','Otro alumno');



 const fixtureRoot=root;
 const course='f6ea2179-09e6-4736-b6a1-0e90a5191cc4',foreign='2c360000-a710-4e60-8600-0e0c0a000001';
 const outsider=await localUser('ajeno@example.invalid','Ajeno QA');
 const rewrite=sql=>sql.replaceAll('10000000-0000-4000-8000-000000000001',actor).replaceAll('10000000-0000-4000-8000-000000000002',other).replaceAll('20000000-0000-4000-8000-000000000001',course).replaceAll('20000000-0000-4000-8000-000000000002',foreign);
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
  update academy_student_access set granted_at=now()-interval '100 days',expires_at=now()-interval '10 days',status='expired' where user_id='${actor}';
  update academy_orders set approved_at=now()-interval '100 days' where user_id='${actor}';
  update academy_courses set slug='evo360-faro-prospeccion' where id='${foreign}';
  insert into academy_profiles(id,account_status,role,full_name,email) values ('${outsider}','active','student','Ajeno QA','ajeno@example.invalid');
  insert into academy_lesson_blocks(id,lesson_id,content,block_type,position) values(gen_random_uuid(),'22000000-0000-4000-8000-000000000001','{"title":"Práctica QA","prompt":"No se escribe durante repaso"}','activity',2);
  insert into academy_certificates(user_id,course_id,status,issued_at,verification_code,credential_code,recipient_name) values('${actor}','${course}','issued',now()-interval '12 days','QA-ONLY','QA-ONLY','Alumno ficticio');
 `);
 postgrest=spawn(process.env.QA_POSTGREST_BIN,[],{env:{...process.env,PGRST_DB_URI:dbUrl,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:key,PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:'58842'},stdio:['ignore',log,log]});
 await waitFor(rest+'/',postgrest);
 const types={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.json':'application/json','.html':'text/html; charset=utf-8'};
 app=createServer(async(req,res)=>{try{
  const url=new URL(req.url,origin);
  if(url.pathname.startsWith('/auth/v1/')||url.pathname.startsWith('/rest/v1/')){
   const target=url.pathname.startsWith('/auth')?base:rest;
   const chunks=[];for await(const ch of req)chunks.push(ch);
   const headers={...req.headers};delete headers.host;delete headers['content-length'];delete headers.connection;
   const reply=await fetch(target+url.pathname.slice(8)+url.search,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined});
   for(const name of ['content-type','content-range','preference-applied','location','range-unit'])if(reply.headers.has(name))res.setHeader(name,reply.headers.get(name));
   res.statusCode=reply.status;res.end(Buffer.from(await reply.arrayBuffer()));return;
  }
  if(url.pathname==='/supabase-config.js'){res.setHeader('content-type','application/javascript');res.end('window.SUPABASE_CONFIG='+JSON.stringify({url:origin,publishableKey:jwt('anon')})+';window.__COMPAS_EVO360_REVIEW_RUNTIME__="staging";');return;}
  const rel=url.pathname==='/'?'index.html':url.pathname.slice(1);
  const f=resolve(root,rel);
  if(!f.startsWith(root+sep)){res.statusCode=403;res.end();return;}
  let data=await readFile(f);
  if(rel==='bootstrap.js')data=data.toString().replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2/g,'/__test_sdk.js');
  res.setHeader('content-type',types[extname(f)]||'application/octet-stream');res.end(data);
 }catch{if(req.url==='/__test_sdk.js'){res.setHeader('content-type','application/javascript');res.end(await readFile(resolve('node_modules/@supabase/supabase-js/dist/umd/supabase.js')));return;}res.statusCode=404;res.end();}});
 await new Promise(r=>app.listen(58843,'127.0.0.1',r));

 const processBrowser=spawn('python',[resolve(root,'tests/evo360-review-browser.py')],{env:{...process.env,QA_ORIGIN:origin,QA_EMAIL:email,QA_PASSWORD:password,QA_OTHER:"otro-alumno@example.invalid",QA_ACTOR:actor,QA_COURSE:course,QA_FOREIGN:foreign,QA_OUTSIDER:outsider},stdio:'inherit',timeout:90000});
 const outcome=await new Promise((resolve,reject)=>{processBrowser.on('error',reject);processBrowser.on('exit',resolve);});
 if(outcome!==0)throw Error('Fallo navegador');
 const rows=await client.query('select count(*)::int n from academy_lesson_progress where user_id=$1',[actor]);
 if(rows.rows[0].n)throw Error('Review changed progress');
 console.log('PASS no review progress');
}finally{app?.close();auth?.kill();postgrest?.kill();await client?.end();await pg.stop().catch(()=>{});await rm(folder,{recursive:true,force:true});}
