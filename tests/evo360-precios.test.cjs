const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plans,summary,money,paymentOptions,contact,duration}=require('../academy-evo360-plans.js');
const {markup}=require('../academy-evo360-landing.js');
const {answer}=require('../academy-evo360-sales.js');
test('el precio confirmado se comparte entre tarjetas y ADRE',()=>{
 assert.deepEqual(plans.map(p=>p.price),[2990,5990,12490]);
 assert.equal(duration,90);
 const html=markup();
 assert.equal((html.match(/data-price-plan=/g)||[]).length,3);
 for(const p of plans){const v=money(p.price);assert(html.includes(v));assert(summary().includes(v));}
 assert.equal(answer('precio').answer,summary());
 assert(html.includes('Sin renovación automática'));
});
test('cada plan abre ADRE; WhatsApp es el canal comercial y no hay carrito ni cobro',()=>{
 for(const p of plans){
  assert(markup().includes('data-sales-open="'+p.id+'"'));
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

test('solo Implementa tiene contado y tres pagos con el total correcto',()=>{
 const [organiza,implementa,dirige]=plans;
 assert.equal(paymentOptions(organiza),null);
 assert.equal(paymentOptions(dirige),null);
 const options=paymentOptions(implementa);
 assert.deepEqual(options,{
  cash:'$5,990 MXN',total:'$5,990 MXN',
  monthly:'Aprox. $1,996.67 MXN por mes; el emisor ajusta los centavos',
  availability:'3 meses sin intereses con tarjeta elegible; sujeto a confirmación de disponibilidad'
 });
 const cards=Object.fromEntries([...markup().matchAll(/data-price-plan="([^"]+)">([\s\S]*?)<\/article>/g)].map(x=>[x[1],x[2]]));
 assert.equal(implementa.cashPrice,implementa.price);
 assert.equal(implementa.installmentCount,3);
 assert.equal(implementa.installmentMode,"stripe_mx_native_msi");
 assert.equal(implementa.installmentsCheckoutEnabled,false);
 assert.doesNotMatch(markup()+summary(),/6,490|Ahorras|ahorras/);
 for(const value of Object.values(options)){
  assert(cards.implementa.includes(value));
  assert(summary().includes(value));
 }
 for(const id of ['organiza','dirige']){
  assert(cards[id].includes('Pago único'));
  assert(!cards[id].includes('pagos mensuales'));
 }
 for(const q of ['¿Cuánto pago de contado?','¿Puedo pagar en cuotas?','¿Tienen mensualidades?']){
  assert.equal(answer(q).answer,summary());
 }
});

test('los tres paquetes acumulan 1, 5 y 11 cursos sin conceder agentes',()=>{
 const {plans}=require('../academy-evo360-plans.js');
 assert.deepEqual(plans.map(p=>p.courseIds.length),[1,5,11]);
 assert(plans[0].courseIds.every(id=>plans[1].courseIds.includes(id)));
 assert(plans[1].courseIds.every(id=>plans[2].courseIds.includes(id)));
 assert(!plans[0].agents.includes('ANDY'));
 assert(plans[2].agents.includes('ANDY'));
 assert.match(markup(),/chat en vivo y la activación de agentes se confirman por separado/i);
});

test('Growth estudiantil: seis cuotas con descuento, seis regulares, sin prometer el beneficio inactivo',()=>{
 const {growthBenefit:b,launch2027}=require('../academy-evo360-plans.js');
 const schedule=Array.from({length:b.commitmentMonths},(_,i)=>i<b.discountMonths?b.monthly:b.regularMonthly);
 assert.deepEqual(schedule,[1245,1245,1245,1245,1245,1245,2490,2490,2490,2490,2490,2490]);
 assert.equal(schedule.reduce((a,b)=>a+b),22410);
 assert.equal(b.annualTotal,22410);
 assert.equal(b.regularMonthly*b.commitmentMonths-b.annualTotal,7470);
 assert.equal(b.optional,true);
 assert.equal(b.launchDate,'2027-01-01');
 const html=markup();
 assert.deepEqual(launch2027,{paidReview:false,studentGrowth:false});
 for(const channel of [html,summary(),answer('precio').answer]){
  assert.doesNotMatch(channel,/id="growth-benefit"|repaso permanente|acceso permanente|beneficio.*growth|\$1,245 MXN/i);
  assert.match(channel,/90 días de acceso/);
 }
 assert.match(html,/El diseño de la página se incluye al inscribirte/);
 assert.doesNotMatch(html,/stripe\.com|checkout|comprar ahora/i);
});
