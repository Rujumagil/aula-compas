globalThis.Evo360Sales=require('../academy-evo360-sales.js');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {markup,resolveGoal}=require('../academy-evo360-landing.js');
test('muestra tres cursos, tres paquetes y un ingreso separado de captación',()=>{
 const html=markup();
 assert.equal((html.match(/data-course-card/g)||[]).length,3);
 for(const name of ['EVO Organiza','EVO Implementa','EVO Dirige'])assert(html.includes(name));
 assert.match(html,/<header[^>]*>[\s\S]+href="#login">Ingresar<\/a>[\s\S]*<\/header>/);
 assert.match(html,/href="#catalog\/conversar" data-sales-open aria-haspopup="dialog">Hablar con ADRE/);
 assert.match(html,/href="#catalog\/paquetes">Ver planes y precios/);
 assert(!html.includes('Capacitación oficial para crecer como Freelance'));
 assert.equal((html.match(/class="evo360-status">En preparación/g)||[]).length,2);
 assert.match(html,/Piloto de marketing con LIA\. NORA y FARO siguen en preparación\./);
});
test('Discovery solo usa las tres opciones permitidas y enlaza al contacto oficial',()=>{
 for(const [key,agent] of [['atraer','LIA'],['seguimiento','NORA'],['medir','FARO']]){
   const d=resolveGoal(key),u=new URL(d.href);
   assert.equal(u.host,'wa.me'); assert.equal(u.pathname,'/5213336646803');
   assert(u.searchParams.get('text').includes(agent));assert.equal(d.path,agent);
 }
 assert.equal(resolveGoal('https://untrusted.example'),null);
});

test('quita los seis rótulos de sección sin quitar navegación, títulos ni estados',()=>{
 const html=markup();
 for(const label of ['Escuela de dirección empresarial','El método','Primeras especialidades','Precios de lanzamiento','Tu equipo de agentes','Discovery · primer paso gratuito']){
  assert(!html.includes('class="evo360-label">'+label+'</span>'),label);
 }
 for(const title of ['Tu negocio es el proyecto del curso.','Tres cursos, tres resultados.','Planes y precios','ANDY coordina. Tú decides.','¿Qué quieres mejorar primero?']){
  assert(html.includes('<h2>'+title+'</h2>'),title);
 }
 assert(html.includes('href="#catalog/metodo">El método</a>'));
 assert(html.includes('Plan recomendado'));
 assert(html.includes('Curso piloto'));
});
