const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../academy-evo360-welcome.js'),'utf8');
const window={};
vm.runInNewContext(source,{window,escapeHtml:String});
const welcome=window.Evo360Welcome;
const course={id:'lia',slug:'evo360-lia-posiciona-tu-marca'};
const lessons=['uno','dos','tres','cuatro'].map(id=>({id}));
test('bienvenida separada de las cuatro lecciones y con resultados sin prometer ventas',()=>{
 const html=welcome.markup(course,lessons,lessons[0]);
 assert.equal(welcome.href(course),'#course/lia/bienvenida');
 assert.equal(welcome.href(null),'');
 assert.equal(welcome.href({id:'no-activo',slug:'nora'}),'');
 assert.match(html,/no vienes a comprar una página web/);
 assert.match(html,/Qué esperamos de ti[\s\S]*Cómo vas a trabajar[\s\S]*Qué obtendrás al terminar/);
 assert.match(html,/No prometemos un número de ventas/);
 assert.match(html,/No cuenta como lección/);
 assert.match(html,/4 lecciones · Un proyecto real/);
 assert.match(html,/#lesson\/lia\/uno">Empezar mi proyecto/);
});
test('respeta el avance y no fabrica acceso a lecciones ausentes ni a otros proyectos',()=>{
 assert.match(welcome.markup(course,lessons,lessons[1]),/#lesson\/lia\/dos">Continuar mi proyecto/);
 assert.match(welcome.markup(course,lessons,null),/Repasar la primera lección/);
 assert.doesNotMatch(welcome.markup(course,[],null),/#lesson\//);
 assert.equal(welcome.markup({slug:'nora'},lessons,lessons[0]),'');
});
