const assert = require('node:assert/strict');
const { test } = require('node:test');
const edge = import('../supabase/functions/evo360-lia-pilot/core.mjs');
const reply = (answer) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{text: JSON.stringify({answer, practice:''})}] } }] });
const pause = async () => {};
const lesson = 'evo-lia-01';
const ask = (question, previous) => new Request('https://aula.proyectocompas.app/functions/v1/evo360-lia-pilot',{
 method:'POST', headers:{authorization:'Bearer synthetic.user.jwt.001'}, body:JSON.stringify({action:'ask',lesson,question,previous}),
});
test('a transient provider timeout recovers a contextual follow-up using one academy consultation', async () => {
 const {createHandler,fetchLessonReply} = await edge;
 let bookings=0, calls=0;
 const reports=[];
 const previous={question:'¿Cómo hago memorable mi cafetería?',answer:'Prueba desayunos para oficinas, listos para recoger.'};
 const handle=createHandler({
  authenticate:async()=>({id:'synthetic'}),
  reserve:async(id,action)=>{assert.deepEqual([id,action],['synthetic','lia']); bookings++; return 'ok';},
  reviewConfigured:true,
  generate:async({instruction,brief})=>{
   assert.match(instruction,/cambia solo la frase durante siete días/);
   assert.match(instruction,/no descartes por ese motivo la duda/);
   assert.equal(brief.previousAnswer,previous.answer);
   return fetchLessonReply(async(signal)=>{
    assert.ok(signal instanceof AbortSignal);
    if(++calls===1)throw new DOMException('fixture','TimeoutError');
    return reply('Cambia solo la frase por siete días y compara las consultas nuevas. Es una señal inicial.');
   },{retry:true,pause,report:(...args)=>reports.push(args)});
  }
 });
 const res=await handle(ask('¿Cómo lo compruebo en siete días sin encuestas?',previous));
 assert.equal(res.status,200);
 assert.match((await res.json()).answer,/siete días/);
 assert.equal(bookings,1);
 assert.equal(calls,2);
 assert.deepEqual(reports,[['timeout',1]]);
});
test('an exhausted provider retry returns safely; total attempt count stays bounded', async () => {
 const {createHandler,fetchLessonReply} = await edge;
 let bookings=0,calls=0;
 const handle=createHandler({
  authenticate:async()=>({id:'synthetic'}),
  reserve:async()=>{bookings++;return 'ok';},reviewConfigured:true,
  generate:()=>fetchLessonReply(async()=>{calls++;return new Response('upstream',{status:503});},{retry:true,pause})
 });
 const res=await handle(ask('¿Cómo mejoro mi posicionamiento?'));
 assert.equal(res.status,503);
 assert.equal(calls,2);
 assert.equal(bookings,1);
 assert.deepEqual(await res.json(),{error:'unavailable'});
});
test('no retry for provider quota, bad credentials, invalid body, or non-chat operations', async () => {
 const {fetchLessonReply} = await edge;
 for(const [r,retry] of [[new Response(null,{status:429}),true],[new Response(null,{status:401}),true],[new Response('no-json'),true],[new Response(null,{status:503}),false]]){
  let calls=0;
  await assert.rejects(fetchLessonReply(async()=>{calls++; return r;},{retry,pause}));
  assert.equal(calls,1);
 }
});
test('no provider retry or call when the academic cap rejects the request', async () => {
 const {createHandler}=await edge;
 const h=createHandler({authenticate:async()=>({id:'synthetic'}),reserve:async()=> 'quota',generate:async()=>assert.fail('unexpected provider call'),reviewConfigured:true});
 const r=await h(ask('¿Qué es una marca?'));
 assert.equal(r.status,429);
});
