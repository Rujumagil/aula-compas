const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../academy-evo360-welcome.js'),'utf8');
const window={};
vm.runInNewContext(source,{window,document:{addEventListener(){}},escapeHtml:text=>String(text).replaceAll('<','&lt;')});
const welcome=window.Evo360Welcome;
const lessons=['uno','dos','tres','cuatro'].map(id=>({id,title:id}));
const course={id:'lia',slug:'evo360-lia-posiciona-tu-marca',modules:[{title:'De tu oferta a tu primera campaña',lessons}]};
test('etapa 1 presenta a Rubén y a ANDY y abre la introducción, no una lección',()=>{
 const html=welcome.markup(course,lessons,lessons[0]);
 assert.equal(welcome.href(course),'#course/lia/bienvenida');
 assert.equal(welcome.href(course,'introduccion'),'#course/lia/introduccion');
 assert.equal(welcome.href(course,'otra'),'');
 assert.match(html,/Bienvenida al Taller y Asesoría Digital/);
 assert.match(html,/Bienvenida por Rubén Martínez[\s\S]*Hola, soy ANDY/);
 assert.equal((html.match(/data-intro-video/g)||[]).length,3);
 for (const slug of ['presentacion-ruben','compromiso','andy']) {
  assert(fs.existsSync(require('node:path').join(__dirname,'../brand/evo360/bienvenida',slug+'-muestra.mp4')));
  assert(html.includes(slug+'-muestra.webp'));
  assert(html.includes(slug+'-muestra.mp4'));
 }
 assert.match(html,/Video de muestra/);
 assert.match(html,/Sin audio/);
 assert.match(html,/Leer el texto del video/);
 assert.doesNotMatch(html,/autoplay/);
 assert.match(html,/Paso 1 de 3/);
 assert.equal((html.match(/data-next-label="[^"]*" hidden/g)||[]).length,2);
 assert.match(html,/No prometemos un número de ventas/);
 assert.match(html,/#course\/lia\/introduccion" hidden>Ir a mi primer curso/);
 assert.doesNotMatch(html,/NORA|FARO|#lesson\//);
});
test('etapa 2 tiene presentación de LIA, módulo real y la primera lección existente',()=>{
 const html=welcome.markup(course,lessons,lessons[0],'introduccion');
 assert.match(html,/ANDY te presenta a LIA[\s\S]+Hola, soy LIA/);
 assert.match(html,/Laboratorio guiado/);
 assert.equal((html.match(/data-intro-video/g)||[]).length,3);
 for (const slug of ['presentacion-lia','resultado-lia','modulo-lia']) {
  assert(fs.existsSync(require('node:path').join(__dirname,'../brand/evo360/bienvenida',slug+'-muestra.mp4')));
  assert(html.includes(slug+'-muestra.webp'));
  assert(html.includes(slug+'-muestra.mp4'));
 }
 assert.doesNotMatch(html,/autoplay|presentacion-ruben-muestra/);
 assert.match(html,/no cuenta como lección/i);
 assert.match(html,/Módulo 1 · De tu oferta a tu primera campaña/);
 assert.match(html,/4 lecciones/);
 assert.match(html,/Aprender[\s\S]*Gestionar[\s\S]*Practicar[\s\S]*Implementar/);
 assert.match(html,/#lesson\/lia\/uno" hidden>Empezar el taller con LIA/);
 assert.match(html,/#course\/lia\/bienvenida">← Volver a la bienvenida/);
});
test('respeta el avance; no fabrica acceso a otras especialidades',()=>{
 assert.match(welcome.markup(course,lessons,lessons[1],'introduccion'),/#lesson\/lia\/dos" hidden>Continuar mi proyecto/);
 assert.match(welcome.markup(course,lessons,null,'introduccion'),/Repasar la primera lección/);
 assert.doesNotMatch(welcome.markup(course,[],null,'introduccion'),/#lesson\//);
 assert.equal(welcome.href(null),'');
 assert.equal(welcome.href({id:'no-activo',slug:'nora'}),'');
 assert.equal(welcome.markup({slug:'nora'},lessons,lessons[0],'introduccion'),'');
});
