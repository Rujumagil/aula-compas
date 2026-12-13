// Run on disposable Supabase CLI stack ONLY; auth, DB and Storage all real local services.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
const envFile=process.argv[2];assert.ok(envFile,'Usage: node tests/evo360-storage-stack-qa.mjs <local status env>');
const cfg=Object.fromEntries(readFileSync(envFile,'utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{
 const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];
}));
const origin=new URL(cfg.API_URL),pg=new URL(cfg.DB_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(origin.hostname)&&origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(pg.hostname)&&['postgres:','postgresql:'].includes(pg.protocol),'loopback stack only');
assert.ok(cfg.ANON_KEY&&cfg.SERVICE_ROLE_KEY,'local legacy JWT keys required');
const password=randomBytes(24).toString('base64url');
const service={apikey:cfg.SERVICE_ROLE_KEY,authorization:'Bearer '+cfg.SERVICE_ROLE_KEY,'content-type':'application/json'};
const anon={apikey:cfg.ANON_KEY,'content-type':'application/json'};
async function request(path,headers,body){
 const r=await fetch(new URL(path,origin),{method:'POST',headers,body:typeof body==='string'?body:JSON.stringify(body),redirect:'error'});
 assert.ok(r.ok,'local request failed: '+path.split('?')[0]+' status '+r.status);
 return r.json();
}
async function user(name){
 const email=name+'@example.invalid';
 const row=await request('/auth/v1/admin/users',service,{email,password,email_confirm:true});
 const auth=await request('/auth/v1/token?grant_type=password',anon,{email,password});
 assert.ok(row.id&&auth.access_token);
 return {id:row.id,token:auth.access_token};
}
const review=await user('review-qa'),training=await user('training-qa'),outside=await user('outside-qa'),revoked=await user('revoked-qa');
const rdir='tests/sql/evo360-entitlements/';
const files=[rdir+'fixture.sql','docs/evo360-entitlements-candidate.sql',rdir+'integration-fixture.sql','docs/evo360-entitlements-integration-candidate.sql',rdir+'runtime-fixture.sql','docs/evo360-review-runtime-candidate.sql',rdir+'storage-check.sql','docs/evo360-review-storage-candidate.sql'];
function sqlExecute(sql){
 // The disposable CLI postgres login is deliberately not the Storage table owner.
 // Seed fixtures through the local database container's administrative socket.
 const list=spawnSync('docker',['ps','--format','{{.Names}}'],{encoding:'utf8'});
 assert.equal(list.status,0,'local Docker must be available');
 const dbs=list.stdout.trim().split(/\r?\n/).filter(n=>/^supabase_db_[A-Za-z0-9_-]+$/.test(n));
 assert.equal(dbs.length,1,'exactly one disposable Supabase database expected');
 const published=spawnSync('docker',['port',dbs[0],'5432/tcp'],{encoding:'utf8'});
 assert.ok(published.status===0&&published.stdout.split(/\r?\n/).some(x=>x.trim().endsWith(':'+pg.port)),'database port must match local stack');
 const r=spawnSync('docker',['exec','-i',dbs[0],'psql','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input:sql,encoding:'utf8',maxBuffer:8*1024*1024});
 if(r.status!==0){console.error((r.stderr||'').replaceAll(cfg.DB_URL,'[local-db]'));throw Error('isolated fixture failed')}
}
// No fixture-created auth/Storage schema or synthetic metadata rows; actual
// Auth and Storage already have real schema, objects created through upload.
let sql='';
for(const file of files){
 let x=readFileSync(resolve(file),'utf8').replaceAll('10000000-0000-4000-8000-000000000001',review.id).replaceAll('10000000-0000-4000-8000-000000000002',training.id);
 if(file.endsWith('/fixture.sql'))x=x.replace(/^create role .*;\s*$/gm,'');
 if(file.endsWith('integration-fixture.sql'))x=x.replace('create schema auth;','').replace(/create function auth\.uid\(\)[\s\S]*?\$\$;/,'');
 if(file.endsWith('runtime-fixture.sql'))x=x.replace('create schema storage;','').replace('create schema private;','create schema if not exists private;').replace(/create table storage\.objects\([^;]*;/,'');
 x=x.replace(/insert into storage\.objects(?:\([^;]*?\))?\s*values[\s\S]*?;/gi,'');
 sql+=x+'\n';
}
sql+=`
update public.academy_student_access set granted_at=now()-interval '91 days',expires_at=now()-interval '1 day' where user_id='${review.id}';
insert into public.academy_profiles(id,account_status,role) values('${outside.id}','active','student'),('${revoked.id}','active','student');
insert into public.academy_student_access(id,user_id,product_id,status,granted_at,expires_at) values('40000000-0000-4000-8000-000000000099','${revoked.id}','ec360000-a710-4e60-8600-0e0c00000002','expired',now()-interval '91 days',now()-interval '1 day');
insert into public.academy_orders(id,user_id,product_id,workspace_id,currency,amount,status,approved_at) values('50000000-0000-4000-8000-000000000099','${revoked.id}','ec360000-a710-4e60-8600-0e0c00000002','91000000-0000-4000-8000-000000000001','MXN',5990,'paid',now()-interval '91 days');
insert into academy_private.evo360_paid_course_entitlements(access_id,course_id,verified_order_id,verified_at,revoked_at) values('40000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000099',now()-interval '91 days',now());
commit;
`;
sqlExecute(sql);
for(const bucket of ['lesson-media','digital-products'])await request('/storage/v1/bucket',service,{id:bucket,name:bucket,public:false});
const linkedObjects=[
 {path:'lesson-media/courses/20000000-0000-4000-8000-000000000001/lessons/22000000-0000-4000-8000-000000000001/blocks/23000000-0000-4000-8000-000000000001/1760000000000.mp4',body:'synthetic-linked-media'},
 {path:'digital-products/course-qa/manual.pdf',body:'synthetic-linked-manual'},
];
const restrictedObjects=[
 'lesson-media/courses/20000000-0000-4000-8000-000000000001/lessons/22000000-0000-4000-8000-000000000001/blocks/23000000-0000-4000-8000-000000000001/1760000000001.mp4',
 'lesson-media/courses/20000000-0000-4000-8000-000000000002/lecture.mp4',
 'digital-products/other-qa/manual.pdf',
 'digital-products/unlinked-qa/private.pdf',
];
for(const file of [...linkedObjects,...restrictedObjects.map(path=>({path,body:'synthetic-restricted'}))]){
 const r=await fetch(new URL('/storage/v1/object/'+file.path.split('/').map(encodeURIComponent).join('/'),origin),{method:'POST',headers:{...service,'content-type':'application/octet-stream'},body:file.body,redirect:'error'});
 assert.ok(r.ok,'test upload failed '+r.status);
}
const input={origin:origin.origin+'/',anonKey:cfg.ANON_KEY,jwt:{training:training.token,review:review.token,outside:outside.token,revoked:revoked.token},linkedObjects,restrictedObjects};
const proc=spawnSync(process.execPath,['tests/evo360-storage-http.mjs'],{input:JSON.stringify(input),stdio:['pipe','inherit','inherit']});
assert.equal(proc.status,0);
