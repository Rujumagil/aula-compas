const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('LIA presenta el resultado y la ruta; la oferta privada se recupera en ANDY', () => {
  const course = {id:'course', slug:'evo360-lia-posiciona-tu-marca', lessons:[1,2,3,4].map(id=>({id}))};
  const ctx = {window:{}, allLessons:c=>c.lessons, courseProgress:()=>25, isLessonCompleted:id=>id===1, escapeHtml:text=>String(text).replaceAll('<','&lt;')};
  vm.runInNewContext(source('academy-evo360-lia-workshop.js'),ctx);
  const workshop=ctx.window.Evo360LiaWorkshop;
  const first=workshop.context(course,course.lessons[0]);
  assert.match(first.header(), /Paso 1 de 4/);
  assert.match(first.header(), /pedir informes, reservar o cotizar/);
  assert.equal((first.route().match(/aria-current="step"/g)||[]).length,1);
  assert.match(first.route(), /Aprender[\s\S]+Gestionar[\s\S]+Practicar[\s\S]+Implementar/);
  assert.match(first.exercise('<script>',false), /&lt;script>/);
  assert.match(first.exercise('',false), /Guardar y continuar con ANDY/);
  assert.doesNotMatch(first.tools('',null), /Abrir material/);
  assert.match(first.tools('',{}), /Abrir material/);
  assert.match(workshop.context(course,{id:2}).previousOffer('Mi oferta'), /Mi oferta del paso anterior/);
  assert.equal(workshop.context({...course,slug:'otro'},course.lessons[0]),null);
});

test('renovar tokens y volver a enfocar no vuelve a dibujar la lección; salir y entrar sí', async () => {
  const app=source('app.js');
  const init=app.slice(app.indexOf('async function init()'),app.indexOf('function clearUserData()'));
  const calls=[];
  let handler;
  const session={user:{id:'student'},access_token:'old'};
  const state={};
  const ctx = {
    state,URLSearchParams,location:{search:'',hash:'#lesson/c/1'},navigator:{},console,setTimeout,
    db:{auth:{getSession:async()=>({data:{session}}),onAuthStateChange:f=>{handler=f;}}},
    loadingScreen:()=>{},clearUserData:()=>calls.push('clear'),
    renderPasswordUpdate:()=>calls.push('recover'),
    loadApplicationData:async()=>calls.push('load'),route:async()=>calls.push('route')
  };
  await vm.runInNewContext(init+'\ninit()',ctx);
  const flush=()=>new Promise(resolve=>setTimeout(resolve,10));
  const fresh={...session,access_token:'new'};
  handler('INITIAL_SESSION',session);
  handler('TOKEN_REFRESHED',fresh);
  handler('SIGNED_IN',fresh);
  await flush();
  assert.equal(state.session.access_token,'new');
  assert.deepEqual(calls,['load','route']);
  handler('SIGNED_OUT',null);
  await flush();
  assert.equal(state.user,null);
  assert.deepEqual(calls,['load','route','clear','route']);
  handler('SIGNED_IN',fresh);
  await flush();
  assert.deepEqual(calls.slice(-3),['clear','load','route']);
  handler('PASSWORD_RECOVERY',fresh);
  await flush();
  assert.equal(calls.at(-1),'recover');
});

test('el taller de doce lecciones conserva la ruta por módulo y el espacio de video', () => {
 const lessons=Array.from({length:12},(_,i)=>({id:String(i+1),title:'Lección '+(i+1),lesson_code:'evo-lia-'+String(i+1).padStart(2,'0'),description:'Ejercicio <privado>'}));
 const course={id:'course',slug:'evo360-lia-posiciona-tu-marca',modules:[0,1,2,3].map(i=>({title:'Modulo '+(i+1),lessons:lessons.slice(i*3,i*3+3)}))};
 const ctx={window:{},allLessons:c=>c.modules.flatMap(m=>m.lessons),courseProgress:()=>8,isLessonCompleted:i=>i==='1',escapeHtml:t=>String(t).replaceAll('<','&lt;')};
 vm.runInNewContext(source('academy-evo360-lia-workshop.js'),ctx);
 const w=ctx.window.Evo360LiaWorkshop.context(course,lessons[5]);
 assert.match(w.header(),/Lección 6 de 12/);
 assert.match(w.header(),/&lt;privado>/);
 assert.match(w.recording(false,false),/Grabación pendiente/);
 assert.match(w.recording(true,true),/Ejemplo del piloto/);
 assert.match(w.route(),/Modulo 4/);
 assert.deepEqual([...w.offerLessonIds],['3','1']);
 assert(ctx.window.Evo360LiaWorkshop.context(course,lessons[2]).isOffer);
 const lab=require('../academy-evo360-lia-lab.js');
 const block={id:'f16d4e37-532e-42bb-9b60-53b7fd94c73f',block_type:'activity',content:{lab_template:lab.key}};
 assert(lab.matches(course,{lesson_code:'evo-lia-07',position:1},block));
 assert(!lab.matches(course,{lesson_code:'evo-lia-03',position:3},block));
});

test('el guardado de práctica espera la edición más reciente sin completar la lección', async () => {
 const callbacks={}, field={value:'Nota original',addEventListener:(k,f)=>callbacks[k]=f};
 const button={addEventListener:(k,f)=>callbacks['btn-'+k]=f};
 const status={textContent:''};
 const ctx={window:{},setTimeout,clearTimeout};
 vm.runInNewContext(source('academy-evo360-lia-workshop.js'),ctx);
 const writes=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const practice=ctx.window.Evo360LiaWorkshop.bindPractice({querySelector:key=>key==='textarea'?field:key.includes('save')?button:status},
  {key:'student:lesson-02',active:()=>true,save:async value=>{writes.push(value);if(writes.length===1)await gate;return true;}});
 field.value='Primera edición';const first=practice.flush();
 await new Promise(resolve=>setImmediate(resolve));
 field.value='Nota original';const last=practice.flush();release();
 assert.equal(await first,true);
 assert.equal(await last,true);
 assert.deepEqual(writes,['Primera edición','Nota original']);
 assert.equal(status.textContent,'Guardado en tu cuenta.');
 field.disabled=true;field.value='No sobrescribir';assert.equal(await practice.flush(),true);
 assert.equal(writes.length,2);
});
