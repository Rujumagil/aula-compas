const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const {join} = require('node:path');
const source = fs.readFileSync(join(__dirname, '..', 'academy-evo360-home.js'), 'utf8');

const appSource = fs.readFileSync(join(__dirname, '..', 'app.js'), 'utf8');
const selectors = appSource.slice(appSource.indexOf('const EVO360_COURSE_IDS'), appSource.indexOf('const navItems'));

function render(overrides = {}) {
  const page = {innerHTML:''};
  const a = {id:'lia', slug:'evo360-lia-posiciona-tu-marca', status:'published', title:'Posiciona tu marca', lessons:[{id:'one', title:'Primera'},{id:'two', title:'Siguiente'}]};
  const b = {id:'previous', title:'Curso de acceso anterior', lessons:[{id:'old',title:'Clase'}]};
  const context = {
    renderHome(){page.innerHTML = 'panel anterior';},
    escapeHtml(value){return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");},
    courseProgress: c => c.id === 'lia' ? 50 : 0,
    allLessons: c => c.lessons,
    isLessonCompleted: id => id === 'one',
    canManageContent: () => false,
    displayName: () => 'Ana Prueba',
    whatsappUrl: message => 'https://wa.me/5213336646803?text='+encodeURIComponent(message),
    state: {session:true,user:{id:'me'},courses:[a,b],myEnrollments:[{course_id:'lia',user_id:'me',status:'active'},{course_id:'previous',user_id:'me',status:'active'}]},
    location: {hash:'#home'},
    document: {querySelector: selector => selector === '#page' ? page : null},
    ...overrides
  };
  vm.runInNewContext(selectors + source,context,{timeout:1000});
  return page.innerHTML;
}
test('bienvenida, avance y reanudación del curso del alumno',()=>{
  const html = render();
  assert.match(html,/evo-daily-banner/);
  assert.doesNotMatch(html,/Bienvenido,/);
  assert.match(html,/Continuar lección/);
  assert.doesNotMatch(html,/Mi biblioteca|Mi progreso/);
  assert.doesNotMatch(html,/CEO CAMPUS|Consultar disponibilidad|Ver todos/);
  assert.match(html,/Siguiente lección: Siguiente/);
  assert.match(html,/#lesson\/lia\/two/);
  assert.match(html,/value="50"/);
  assert.doesNotMatch(html,/Curso de acceso anterior|Otros cursos con acceso/);
});
test('sin consulta de inscripciones no muestra cursos ajenos ni da acceso aparente',()=>{
  const course = {id:'prior',slug:'evo360-lia-posiciona-tu-marca',status:'published',title:'Acceso sin confirmar',lessons:[]};
  const html = render({state:{session:true,user:{id:'me'},courses:[course],myEnrollments:null}});
  assert.match(html,/No pudimos comprobar/);
  assert.match(html,/Reintentar/);
  assert.doesNotMatch(html,/Consultar disponibilidad/);
  assert.doesNotMatch(html,/Acceso sin confirmar|#lesson\//);
});
test('alumno sin cursos no recibe contenidos o progreso ficticios',()=>{
  const html = render({state:{session:true,user:{id:'me'},courses:[],myEnrollments:[]}});
  assert.match(html,/Posiciona tu marca con LIA/);
  assert.equal((html.match(/Consultar disponibilidad/g)||[]).length,1);
  assert.match(html,/Ya me inscribí y no veo mi curso/);
  assert.doesNotMatch(html,/Ver todos|Mis cursos inscritos|CEO CAMPUS/);
  assert.match(html,/https:\/\/wa\.me\/5213336646803/);
  assert.doesNotMatch(html,/#lesson\//);
});
test('el inicio de administradores también es EVO 360 sin mostrar el nombre en la portada',()=>{
  assert.doesNotMatch(render({canManageContent:()=>true}),/panel anterior|Curso de acceso anterior/);
  assert.doesNotMatch(render({displayName:()=>'<Prueba>'}),/Prueba/);
});

test('sólo cursos publicados e inscritos y sus materiales se muestran en el campus',()=>{
 const state={user:{id:'me'},courses:[
  {id:'lia',slug:'evo360-lia-posiciona-tu-marca',status:'published'},
  {id:'lia-without-enrollment',slug:'evo360-lia-posiciona-tu-marca',status:'published'},
  {id:'legacy',slug:'nivel-1-inicio-comercial-compas',status:'published'}
 ],myEnrollments:[
  {course_id:'lia',user_id:'me',status:'active'},
  {course_id:'lia-without-enrollment',user_id:'other',status:'active'},
  {course_id:'legacy',user_id:'me',status:'active'}
 ],resources:[
  {id:'keep',course_id:'lia'}, {id:'other',course_id:'lia-without-enrollment'},
  {id:'old',course_id:'legacy'}, {id:'unassigned',course_id:null}
 ]};
 const listed = vm.runInNewContext(selectors+'JSON.stringify([campusCourses().map(x=>x.id),campusResources().map(x=>x.id)])',{state});
 assert.deepEqual(JSON.parse(listed),[['lia'],['keep']]);
});

test('los enlaces privados sin sesión sólo admiten especialidades vigentes',()=>{
 const allowed = vm.runInNewContext(selectors + "JSON.stringify([knownCampusLink('evo360-lia-posiciona-tu-marca'), knownCampusLink('f6ea2179-09e6-4736-b6a1-0e90a5191cc4'), knownCampusLink('nivel-1-inicio-comercial-compas'), knownCampusLink('00000000-0000-0000-0000-000000000000')])", {});
 assert.deepEqual(JSON.parse(allowed),[true,true,false,false]);
});
test('un curso histórico queda bloqueado incluso para personal en el aula',()=>{
 const state = {user:{id:'me'},myEnrollments:[{course_id:'old',user_id:'me',status:'active'}]};
 const context={state,findCourse:()=>({id:'old',slug:'nivel-1-inicio-comercial-compas',status:'published'}),canManageContent:()=>true};
 assert.equal(vm.runInNewContext(selectors + "campusCourseForLink('old')",context),null);
});

test('inicio de LIA muestra etapas y avance real sin inventar un borrador',()=>{
 const lia={id:'lia',slug:'evo360-lia-posiciona-tu-marca',status:'published',title:'Posiciona tu marca con LIA',
  lessons:[{id:'one',title:'Aprender'},{id:'two',title:'Gestionar'},{id:'three',title:'Practicar'},{id:'four',title:'Implementar'}]};
 const html = render({
  state:{session:true,user:{id:'me'},courses:[lia],myEnrollments:[{user_id:'me',course_id:'lia',status:'active'}]},
  courseProgress:()=>25
 });
 assert.match(html,/1 de 4 lecciones/);
 assert.match(html,/value="25"/);
 assert.match(html,/aria-current="step">[\s\S]*?<strong>Gestionar<\/strong>/);
 assert.match(html,/#lesson\/lia\/two/);
 assert.match(html,/Entregables del curso/);
 assert.doesNotMatch(html,/Retomar mi práctica|Mi biblioteca/);
});

test('novedades muestran fuente oficial, estados y dos acciones voluntarias distintas',()=>{
 const html=render({Evo360PublicLanding:{upcomingSpecialties:()=>[{name:'Da seguimiento con NORA',tag:'En preparación'}]}});
 assert.match(html,/Google presenta Gemini 4 Live/);
 assert.match(html,/https:\/\/blog\.google/);
 assert.match(html,/Da seguimiento con NORA[\s\S]*En preparación/);
 assert.match(html,/Sin fecha de apertura confirmada/);
 assert(html.indexOf("Red Comercial Compás") < html.indexOf("Google presenta Gemini 4 Live"));
 assert.match(html,/Ofrecer un producto o servicio/);
 assert.match(html,/Buscar un proveedor/);
 const links=[...html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map(m=>new URL(m[1]).searchParams.get('text'));
 assert.equal(links.length,2);
 assert.match(links[0],/ofrecer un producto o servicio/);
 assert.match(links[1],/buscando un proveedor/);
 assert(links.every(x=>!x.includes('Ana')));
});

test('cada tarjeta informativa tiene su portada decorativa y conserva su acción',()=>{
 const html=render();
 for(const file of ['radar-ia.svg','proximos-cursos.svg','red-comercial.svg']){
  assert(html.includes('src="brand/evo360/editorial/'+file+'" width="800" height="320" alt=""'));
 }
 assert.match(html,/Leer anuncio de Google/);
 assert.match(html,/Ver especialidades/);
 assert.match(html,/Buscar un proveedor/);
});

test('la frase cambia a medianoche de México sin duplicar texto ni tocar los cursos',()=>{
 const at=iso=>render({Date:class extends Date {constructor(){super(iso);}}});
 const sameDay=at('2026-12-09T05:59:00Z');
 const nextDay=at('2026-12-09T06:00:00Z');
 assert.match(sameDay,/<h1>Lo que aprendes vale más cuando lo aplicas\.<\/h1>/);
 assert.match(nextDay,/<h1>Antes de automatizar, entiende qué quieres mejorar\.<\/h1>/);
 assert.match(nextDay,/ia-frase-diaria\.webp" alt=""/);
 assert.doesNotMatch(nextDay,/Bienvenido,|CEO CAMPUS/);
 assert.match(nextDay,/Continuar lección/);
});

test('estados del proyecto se derivan solo de una nota o datos persistidos del laboratorio',()=>{
 const a=source.indexOf('  function projectStatus');
 const b=source.indexOf('  async function showProjectStatus',a);
 const f=vm.runInNewContext(source.slice(a,b)+'projectStatus');
 const lab=require('../academy-evo360-lia-lab.js');
 const status=(...inputs)=>JSON.parse(JSON.stringify(f(...inputs,lab)));
 assert.deepEqual(status('',null,null,null),{offer:'pending',message:'pending',measurement:'pending'});
 assert.deepEqual(status('Una oferta',null,{kind:lab.key,choice:'A',final:'Texto',metric:'Registra consultas'},null),{offer:'saved',message:'saved',measurement:'saved'});
 assert.deepEqual(status('Una oferta',null,{kind:lab.key,choice:'X',final:'Texto'},null),{offer:'saved',message:'pending',measurement:'pending'});
 assert.deepEqual(status('',true,{kind:'otro',choice:'A',final:'Ajeno'},true),{offer:'unknown',message:'unknown',measurement:'unknown'});
});

test('las diez vistas requieren curso publicado y su propia inscripción',()=>{
  const courses = [{"id":"2c360000-a710-4e60-8600-0e0c0a000001","slug":"evo360-faro-prospeccion","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000002","slug":"evo360-adre-calificacion","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000003","slug":"evo360-nora-seguimiento","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000004","slug":"evo360-mara-cierre","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000005","slug":"evo360-ivo-entrega","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000006","slug":"evo360-clara-cobranza","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000007","slug":"evo360-andy-coordinacion","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000008","slug":"evo360-alma-contenido","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000009","slug":"evo360-lupa-analitica","category":"Vista de revisión","status":"published"},{"id":"2c360000-a710-4e60-8600-0e0c0a000010","slug":"evo360-vera-calidad","category":"Vista de revisión","status":"published"}];
  const state = {user:{id:'owner'},courses,myEnrollments:[]};
  const ctx = {state,canManageContent:()=>false,findCourse:id=>courses.find(c=>[c.id,c.slug].includes(id))};
  vm.runInNewContext(selectors + `
    if (coursesForTest().length !== 0) throw Error('acceso sin inscripción');
    function coursesForTest(){return campusCourses()}
    for(const course of state.courses){
      if (!knownCampusLink(course.id) || !isEvoReviewCourse(course) || campusCourseForLink(course.id)) throw Error('ruta sin inscripción');
      state.myEnrollments.push({user_id:'owner',course_id:course.id,status:'active'});
      if (campusCourseForLink(course.id) !== course) throw Error('ruta inscrita no disponible');
    }
    state.courses[0].status = 'draft';
    if (campusCourseForLink(state.courses[0].id) || coursesForTest().length !== 9) throw Error('borrador visible');
  `,ctx);
});

test('acceso a paquete respeta propietario, vigencia y suspensión sin quitar inscripción directa',()=>{
 const plans=require('../academy-evo360-plans.js').plans;
 const courses=plans[2].courseIds.map(id=>({id,slug:null,status:'published'}));
 const source=selectors + `
 for(const c of state.courses) c.slug=[...EVO360_COURSE_IDS].find(row=>row[1]===c.id)?.[0];
 const count = () => campusCourses().length;
 const [o,i,d]=window.Evo360Plans.plans;
 const add=(p,settings={})=>state.myPlanAccess.push({product_id:p.productId,user_id:'me',status:'active',product:{status:'active'},expires_at:'2099-01-01',...settings});
 if(count()!==0) throw Error('sin acceso');
 add(o); if(count()!==1) throw Error('Organiza');
 add(i); if(count()!==5) throw Error('Implementa');
 add(d); if(count()!==11) throw Error('Dirige');
 state.myPlanAccess[2].status='suspended'; if(count()!==5) throw Error('suspensión acumulativa');
 state.myPlanAccess[1].product.status='inactive'; if(count()!==1) throw Error('paquete inactivo');
 state.myPlanAccess[0].expires_at='2000-01-01'; if(count()!==0) throw Error('vigencia');
 add(d,{user_id:'other'}); if(count()!==0) throw Error('paquete ajeno');
 state.myEnrollments.push({user_id:'me',course_id:o.courseIds[0],status:'active',expires_at:'2099-01-01'});
 if(count()!==1) throw Error('inscripción directa');
 `;
 vm.runInNewContext(source,{window:{Evo360Plans:{plans}},state:{user:{id:'me'},courses,myEnrollments:[],myPlanAccess:[]}});
});
