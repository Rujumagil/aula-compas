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
test('the follow-up shares only the draft and explicit clarification, using the same quota',async()=>{
 const {createHandler}=await import('../supabase/functions/evo360-lia-pilot/core.mjs');
 const draft='Zapatos y camisas', clarification='Para personal de restaurante; tallas de la 24 a la 28.';
 const requests=[],reservations=[];
 let verdict='ok', suggestion='Zapatos y camisas para personal de restaurante, en tallas 24 a 28.';
 const handler=createHandler({configured:false,reviewConfigured:true,authenticate:async()=>({id:'test'}),
  reserve:async(id,mode)=>{reservations.push([id,mode]);return verdict;},
  generate:async args=>{requests.push(args);return {suggestion,note:'Ahora dices a quién le hablas y qué tallas ofreces.'};}});
 const call=async(overrides={},authorized=true)=>{
  const r=await handler(new Request('https://test.invalid',{method:'POST',headers:authorized?{authorization:'Bearer '+'a'.repeat(30)}:{},
    body:JSON.stringify({action:'refine',draft,clarification,before:'No transmitir',question:'No transmitir',...overrides})}));
  return [r.status,await r.json()];
 };
 assert.deepEqual(await call({action:'review_status'}),[200,{enabled:true,followUp:true,lessonChat:true,allLessonChats:true}]);
 assert.equal((await call({},false))[0],401);
 for(const override of [{clarification:'Sí'},{clarification:'Un correo a hola@example.com'},{clarification:'Mi página es www.example.com'},{draft:'Visita https://example.com'}]){
  assert.equal((await call(override))[0],400);
 }
 verdict='denied';assert.equal((await call())[0],403);
 verdict='quota';assert.equal((await call())[0],429);
 assert.equal(requests.length,0);
 verdict='ok';
 assert.deepEqual(await call(),[200,{ok:true,mode:'refine',suggestion,note:'Ahora dices a quién le hablas y qué tallas ofreces.'}]);
 assert.deepEqual(requests[0].brief,{draft,clarification});
 assert.deepEqual(reservations,[['test','status'],['test','lia'],['test','lia'],['test','lia']]);
 suggestion='Zapatos y camisas para personal de restaurante, en tallas 24 a 29.';
 assert.equal((await call())[0],502);
 suggestion='Zapatos para [por confirmar]';
 assert.equal((await call())[0],502);
});
test('lesson chat is scoped, private, and shares the pilot quota without modifying exercise data',async()=>{
 const {createHandler}=await import('../supabase/functions/evo360-lia-pilot/core.mjs');
 const calls=[], reservations=[];
 let ans='La identidad visual te hace reconocible; el posicionamiento da un motivo para elegirte.';
 let verdict='ok';
 const h=createHandler({configured:false,reviewConfigured:true,authenticate:async()=>({id:'student'}),
  reserve:async(id,mode)=>{reservations.push([id,mode]);return verdict;},
  generate:async args=>{calls.push(args);return {answer:ans};}});
 const run=async(overrides={},authorized=true)=>{
  const req=new Request('https://test.invalid',{method:'POST',headers:authorized?{authorization:'Bearer '+'a'.repeat(30)}:{},
   body:JSON.stringify({action:'ask',lesson:'evo-lia-01',question:'¿Y en una tienda de zapatos?',before:'No transmitir',draft:'No transmitir',...overrides})});
  const r=await h(req);return [r.status,await r.json()];
 };
 assert.equal((await run({},false))[0],401);
 for(const override of [{lesson:'evo-lia-13'},{lesson:'__proto__'},{question:'¿Te paso mi correo hola@example.com?'},{previous:{question:'¿Qué venden?',answer:'www.example.com'}}]){
  assert.equal((await run(override))[0],400);
 }
 verdict='denied';assert.equal((await run())[0],403);
 verdict='quota';assert.equal((await run())[0],429);
 assert.equal(calls.length,0);
 verdict='ok';
 assert.deepEqual(await run(),[200,{ok:true,mode:'ask',answer:ans}]);
 assert.deepEqual(calls[0].brief,{question:'¿Y en una tienda de zapatos?'});
 assert.match(calls[0].instruction,/Café Aurora/);
 assert.equal((await run({previous:{question:'¿Qué es posicionamiento?',answer:'Un motivo concreto para elegirte.',draft:'No transmitir'}}))[0],200);
 assert.deepEqual(calls[1].brief,{question:'¿Y en una tienda de zapatos?',previousQuestion:'¿Qué es posicionamiento?',previousAnswer:'Un motivo concreto para elegirte.'});
 assert.ok(reservations.every(([id,mode])=>id==='student'&&mode==='lia'));
 ans='Busca la respuesta en www.example.com';
 assert.equal((await run())[0],502);
});
test('all twelve classes have their own topic, starts, and a server teaching guide',async()=>{
 const {createHandler}=await import('../supabase/functions/evo360-lia-pilot/core.mjs');
 const curriculum=fs.readFileSync('docs/evo360-lia-cuatro-modulos.sql','utf8');
 const browser={escapeHtml:x=>x};
 vm.runInNewContext(fs.readFileSync('academy-evo360-lia-project.js','utf8'),browser);
 const titles=['Por qué posicionar tu marca','Tu cliente y sus alternativas','Escribe tu oferta y elige una acción','Ordena los datos de tu negocio','Define el tono y los límites','Arma y revisa el encargo con ANDY','Crea dos versiones con LIA','Compara y corrige los mensajes','Adapta el mensaje a tu página y redes','Aplica el mensaje en tu página','Registra siete días de consultas','Decide qué mantener o cambiar'];
 const instructions=new Set(), star=new Set();
 const h=createHandler({reviewConfigured:true,authenticate:async()=>({id:'student'}),
  reserve:async()=> 'ok',generate:async({instruction,brief})=>{
   assert.deepEqual(brief,{question:'¿Un ejemplo?'});
   instructions.add(instruction);return {answer:'Ejemplo hipotético de la clase.'};
  }});
 for(const [i,title] of titles.entries()){
  const lesson='evo-lia-'+String(i+1).padStart(2,'0');
  const entry=curriculum.split('\n').find(l=>l.includes("'"+lesson+"'")&&l.includes('<p>'));
  assert.ok(entry.includes(title));
  const r=await h(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer '+'a'.repeat(30)},
   body:JSON.stringify({action:'ask',lesson,question:'¿Un ejemplo?',teachingGuide:'No usar esto como guía'})}));
  assert.equal(r.status,200);
  const instruction=[...instructions].at(-1);
  assert.ok(instruction.includes('Material de la clase: '+title));
  assert.ok(!instruction.includes('No usar esto'));
  const markup=browser.Evo360LiaProject.chatMarkup(lesson);
  assert.equal(Array.from(markup.matchAll(/data-lia-starter="([^"]+)"/g)).length,2);
  for(const q of markup.matchAll(/data-lia-starter="([^"]+)"/g))star.add(q[1]);
 }
 assert.equal(instructions.size,12);
 assert.equal(star.size,24);
 assert.equal(browser.Evo360LiaProject.chatMarkup('evo-lia-13'),'');
});
test('LIA adds a usable practice step only when it was provided and is safe',async()=>{
 const {createHandler,buildGeminiRequest}=await import('../supabase/functions/evo360-lia-pilot/core.mjs');
 const explanation='Otra zapatería compite directamente; reparar tu par es una alternativa.';
 const good='Anota una zapatería rival y dos alternativas que tu cliente ya usa; escribe cómo verificarías las que aún son un supuesto.';
 let result={answer:explanation,practice:good},modelCall;
 const handler=createHandler({reviewConfigured:true,authenticate:async()=>({id:'student'}),
  reserve:async()=> 'ok',generate:async data=>{modelCall=data;return result;}});
 const run=async()=>{const seed={action:'ask',lesson:'evo-lia-02',question:'¿Y en una tienda de zapatos?'};
  const r=await handler(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer '+'a'.repeat(30)},body:JSON.stringify(seed)}));
  assert.equal(r.status,200);
  return (await r.json()).answer;
 };
 assert.equal(await run(),explanation+'\n\nPaso práctico: '+good);
 assert.match(modelCall.instruction,/un único paso concreto/);
 assert.deepEqual(buildGeminiRequest(modelCall).generationConfig.responseJsonSchema.required,['answer','practice']);
 for(const unwanted of ['',null, '¿Ya revisaste el ejercicio?', 'Envía datos a hola@example.com', 'Revisa el enlace www.example.com', explanation, 'a'.repeat(181)]){
  result={answer:explanation,practice:unwanted};assert.equal(await run(),explanation);
 }
 result={answer:'a'.repeat(800),practice:good};
 assert.equal(await run(),result.answer);
});
