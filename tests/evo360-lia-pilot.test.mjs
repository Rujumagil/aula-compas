import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildGeminiRequest,createHandler} from '../supabase/functions/evo360-lia-pilot/core.mjs';
const origin='https://aula.proyectocompas.app';
const brief={project:'Café Aurora',audience:'oficinas',need:'desayunos listos para recoger',offer:'Pan y café',action:'Consulta disponibilidad',limits:'No prometer envíos'};
const raw={andy:{summary:'Desayunos para oficinas.',check:'Confirma disponibilidad.'},lia:{adA:'Pan y café. Consulta disponibilidad.',adB:'¿Desayuno de equipo? Consulta disponibilidad.'}};
const request=(body,{token=true,where=origin,method='POST'}={})=>new Request(origin,{
  method,headers:{...(token?{authorization:'Bearer example-valid-token-for-test'}:{}),origin:where,'content-type':'application/json'},
  ...(method==='POST'?{body:JSON.stringify(body)}:{})
});
function setup({configured=true,authenticated=true,reserved='ok',model=true,payload}={}){
 const events=[];
 const handle=createHandler({configured,authenticate:async()=>authenticated?{id:'qa'}:null,
   reserve:async(id,action)=>{events.push(['quota',id,action]);return reserved;},
   generate:async opt=>{events.push(['model',opt]);if(!model)throw Error('unavailable');return payload??(opt.keys[0]==='adA'?raw.lia:raw.andy);}
 });
 return {handle,events};
}
test('modo apagado y estatus no invocan el proveedor',async()=>{
 const {handle,events}=setup({configured:false});
 assert.deepEqual(await (await handle(request({action:'status'}))).json(),{enabled:false});
 assert.equal((await handle(request({action:'lia',brief}))).status,503);
 assert.deepEqual(events,[]);
});
test('origen o sesión inválidos no llegan a cuota ni proveedor',async()=>{
 const {handle,events}=setup({authenticated:false});
 assert.equal((await handle(request({action:'lia',brief},{where:'https://example.net'}))).status,403);
 assert.equal((await handle(request({action:'lia',brief}))).status,401);
 assert.deepEqual(events,[]);
});
test('el alcance del piloto y el límite se verifican antes de inferir',async()=>{
 for(const [reserved,status] of [['denied',403],['quota',429]]){
   const {handle,events}=setup({reserved});
   assert.equal((await handle(request({action:'lia',brief}))).status,status);
   assert.deepEqual(events,[['quota','qa','lia']]);
 }
});
test('rechaza cuerpo sobredimensionado o contactos visibles sin reservar cuota',async()=>{
 const {handle,events}=setup();
 for(const b of [{...brief,offer:'cliente@example.com'},{...brief,offer:'Márcame al 3312345678'},{...brief,project:'a'.repeat(7000)},{}]){
   assert.equal((await handle(request({action:'andy',brief:b}))).status,400);
 }
 assert.deepEqual(events,[]);
});
test('separación de instrucciones y datos: solo encargo permitido, sin herramientas',async()=>{
 for(const mode of ['andy','lia']){
   const {handle,events}=setup();
   const res=await handle(request({action:mode,brief:{...brief,history:'dato que no se envía'}}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('access-control-allow-origin'),origin);
   assert.deepEqual(await res.json(),{ok:true,mode,...raw[mode]});
   assert.equal(events[0][0],'quota');
   const payload=buildGeminiRequest(events[1][1]);
   assert.deepEqual(Object.keys(JSON.parse(payload.contents[0].parts[0].text)).sort(),Object.keys(brief).sort());
   assert.equal(payload.tools,undefined);
   assert.equal(payload.generationConfig.responseMimeType,'application/json');
 }
});
test('descarta respuesta inválida y nunca revela el error del proveedor',async()=>{
 const bad=setup({payload:{adA:'http://example.net',adB:'Otro borrador'}});
 assert.equal((await bad.handle(request({action:'lia',brief}))).status,502);
 const down=setup({model:false});
 assert.deepEqual(await (await down.handle(request({action:'lia',brief}))).json(),{error:'unavailable'});
});
