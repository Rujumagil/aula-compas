const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const {join} = require('node:path');
const source = fs.readFileSync(join(__dirname, '..', 'academy-evo360-home.js'), 'utf8');

function render(overrides = {}) {
  const page = {innerHTML:''};
  const a = {id:'lia', title:'Posiciona tu marca', lessons:[{id:'one', title:'Primera'},{id:'two', title:'Siguiente'}]};
  const b = {id:'previous', title:'Curso de acceso anterior', lessons:[{id:'old',title:'Clase'}]};
  const context = {
    renderHome(){page.innerHTML = 'panel anterior';},
    escapeHtml(value){return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");},
    courseProgress: c => c.id === 'lia' ? 50 : 0,
    allLessons: c => c.lessons,
    isLessonCompleted: id => id === 'one',
    canManageContent: () => false,
    displayName: () => 'Ana Prueba',
    state: {session:true,user:{id:'me'},courses:[a,b],myEnrollments:[{course_id:'lia',user_id:'me',status:'active'},{course_id:'previous',user_id:'not-me',status:'active'}]},
    location: {hash:'#home'},
    document: {querySelector: () => page},
    ...overrides
  };
  vm.runInNewContext(source,context,{timeout:1000});
  return page.innerHTML;
}
test('bienvenida, avance y reanudación del curso del alumno',()=>{
  const html = render();
  assert.match(html,/Bienvenido, Ana/);
  assert.match(html,/Mis cursos inscritos/);
  assert.match(html,/Siguiente lección: Siguiente/);
  assert.match(html,/#lesson\/lia\/two/);
  assert.match(html,/value="50"/);
  const [enrolled, other] = html.split('Otros cursos con acceso');
  assert.doesNotMatch(enrolled,/Curso de acceso anterior/);
  assert.match(other,/Curso de acceso anterior/);
  assert.match(html,/Sin ofertas activas/);
});
test('consulta de inscripciones no disponible: preserva acceso anterior',()=>{
  const course = {id:'prior',title:'Acceso conservado',lessons:[]};
  const html = render({state:{session:true,user:{id:'me'},courses:[course],myEnrollments:null}});
  assert.match(html,/No pudimos confirmar/);
  assert.match(html,/Acceso conservado/);
});
test('alumno sin cursos no recibe contenidos o progreso ficticios',()=>{
  const html = render({state:{session:true,user:{id:'me'},courses:[],myEnrollments:[]}});
  assert.match(html,/Tus cursos aparecerán aquí/);
  assert.doesNotMatch(html,/#lesson\//);
});
test('admin conserva su tablero anterior y se escapa el nombre del alumno',()=>{
  assert.equal(render({canManageContent:()=>true}),'panel anterior');
  assert.match(render({displayName:()=>'<Prueba>'}),/&lt;Prueba&gt;/);
});
