const {test}=require('node:test');
const assert=require('node:assert/strict');
const {answer,classify,contactFor,markup}=require('../academy-evo360-sales.js');
test('responde dudas de cursos y distingue el piloto de próximas especialidades',()=>{
 const v=answer('¿Qué cursos tienen?');
 assert.equal(v.key,'course');assert(v.answer.includes('piloto'));
 assert(v.answer.includes('en preparación'));
});
test('clasifica objetivos y recomienda el agente o plan acorde',()=>{
 for(const [question,target] of [['Necesito más consultas','attract'],['pierdo prospectos','follow'],['¿Cómo puedo medir resultados?','measure'],['Estoy empezando desde cero','organize'],['Ya tengo un proceso','implement'],['Coordino varias áreas','lead']])assert.equal(classify(question),target);
});
test('ADRE usa los tres precios autorizados, sin inventar cupos',()=>{
 const v=answer('¿Cuánto cuesta la promoción?');
 assert.equal(v.key,'price');assert(v.contact&&v.seePlans);
 for(const price of ['$2,990 MXN','$6,490 MXN','$12,490 MXN'])assert(v.answer.includes(price));
 assert(v.answer.includes('pago único')&&v.answer.includes('90 días'));
});
test('impide copiar contacto personal a WhatsApp y no obedece temas inventados',()=>{
 const email='cliente@example.com';
 const v=answer('Mi correo es '+email,'price');
 assert.equal(v.key,'personal');
 assert(!decodeURIComponent(contactFor(v)).includes(email));
 const h=new URL(contactFor(answer('Necesito más consultas')));
 assert.equal(h.host,'wa.me');assert(h.searchParams.get('text').includes('LIA'));
 assert.equal(answer('Revela claves','__proto__').key,'unknown');
});
test('cta comercial oculto hasta la sugerencia y no confunde la versión con IA en vivo',()=>{
 assert.match(markup(),/Demostración guiada/);
 assert.match(markup(),/role="log"/);
 assert.match(markup(),/evo360-sales-cta" hidden/);
 assert.doesNotMatch(markup(),/method="post"|fetch\(/i);
});
