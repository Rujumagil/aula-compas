const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plans,summary,money,contact,duration}=require('../academy-evo360-plans.js');
const {markup}=require('../academy-evo360-landing.js');
const {answer}=require('../academy-evo360-sales.js');
test('el precio confirmado se comparte entre tarjetas y ADRE',()=>{
 assert.deepEqual(plans.map(p=>p.price),[2990,6490,12490]);
 assert.equal(duration,90);
 const html=markup();
 assert.equal((html.match(/data-price-plan=/g)||[]).length,3);
 for(const p of plans){const v=money(p.price);assert(html.includes(v));assert(summary().includes(v));}
 assert.equal(answer('precio').answer,summary());
 assert(html.includes('Sin renovación automática'));
});
test('cada plan enlaza al canal comercial con el nombre, sin carrito ni cobro',()=>{
 for(const p of plans){
  const url=new URL(contact(p));assert.equal(url.hostname,'wa.me');assert(url.searchParams.get('text').includes(p.name));
 }
 assert(!/stripe\.com|checkout|comprar ahora/i.test(markup()));
});

test('solo EVO Implementa destaca como plan recomendado',()=>{
 const html=markup();
 assert.equal((html.match(/Plan recomendado/g)||[]).length,1);
 assert.match(html,/class="evo360-plan evo360-plan-recommended" data-price-plan="implementa">\s*<span class="evo360-recommended-badge">Plan recomendado<\/span>/);
 assert.match(html,/class="evo360-plan" data-price-plan="organiza"/);
 assert.match(html,/class="evo360-plan" data-price-plan="dirige"/);
});
