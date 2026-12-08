const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
test('before and after stay separate; a plain pilot note remains recoverable',()=>{
 const x={escapeHtml:s=>s.replaceAll('<','&lt;')};
 vm.runInNewContext(fs.readFileSync('academy-evo360-lia-project.js','utf8'),x);
 const draft=x.Evo360LiaProject;
 assert.equal(draft.offer('Oferta original'),'Oferta original');
 const raw=draft.encode({before:'Lo de antes',after:'Un <mensaje>'});
 assert.equal(draft.decode(raw).before,'Lo de antes');
 assert.equal(draft.offer(raw),'Un <mensaje>');
 assert.match(draft.markup(raw),/Un &lt;mensaje>/);
 assert.match(draft.comparison('',draft.offer(raw),true),/Mensaje guardado en el laboratorio/);
 assert.doesNotMatch(draft.comparison('',draft.offer(raw),true),/publicado/);
});
test('review requires authenticated membership before provider; only sends selected draft',async()=>{
 const {createHandler}=await import('../supabase/functions/evo360-lia-pilot/core.mjs');
 const call=async(action,draft,verdict='ok',provider={question:'¿Para quién?',suggestion:'Desayunos para oficinas'},configured=true)=>{
  const requests=[],reservations=[];
  const h=createHandler({configured:false,reviewConfigured:configured,authenticate:async()=>({id:'test'}),reserve:async(id,mode)=>{reservations.push(mode);return verdict;},generate:async data=>{requests.push(data);return provider;}});
  const r=await h(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer '+'a'.repeat(30),origin:'https://aula.proyectocompas.app'},body:JSON.stringify({action,draft,before:'No transmitir'})}));
  return {http:r.status,body:await r.json(),requests,reservations};
 };
 let result=await call('review','Desayunos de oficina','denied');
 assert.equal(result.http,403);
 assert.equal(result.requests.length,0);
 result=await call('review','Desayunos de oficina','quota');assert.equal(result.http,429);
 result=await call('review','Desayunos y contacto hola@example.com');assert.equal(result.http,400);assert.equal(result.requests.length,0);
 result=await call('review','Desayunos de oficina');
 assert.equal(result.http,200);
 assert.deepEqual(result.requests[0].brief,{draft:'Desayunos de oficina'});
 assert.deepEqual(result.reservations,['lia']);
 result=await call('review','Desayunos de oficina','ok',{question:'¿Para quién?',suggestion:'Ofertas a 99 pesos'});
 assert.equal(result.http,502);
 assert.equal((await call('review_status',null,'ok',null,false)).body.enabled,false);
 assert.equal((await call('review_status',null,'ok')).body.enabled,true);
 assert.equal((await call('status',null)).body.enabled,false);
});
