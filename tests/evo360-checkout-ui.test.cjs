const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../academy-evo360-checkout.js');
const {plans}=require('../academy-evo360-plans.js');
const env=(url,db=url,flag='isolated-test')=>({location:new URL(url),SUPABASE_CONFIG:{url:db},__COMPAS_EVO360_CHECKOUT_RUNTIME__:flag,__COMPAS_EVO360_REVIEW_RUNTIME__:'staging'});
test('checkout UI is opt-in and only on same-origin isolated loopback',()=>{
  assert.equal(api.enabled(env('http://127.0.0.1:8888')),true);
  assert.equal(api.enabled(env('https://aula.proyectocompas.app')),false);
  assert.equal(api.enabled(env('http://localhost:8888','https://qwxydjotwhniahaovrff.supabase.co')),false);
  assert.equal(api.enabled(env('http://localhost:8888','http://localhost:8888','off')),false);
  const noReview=env('http://localhost:8888');delete noReview.__COMPAS_EVO360_REVIEW_RUNTIME__;
  assert.equal(api.enabled(noReview),false);
});
test('three known packages: only identifiers, approved offer and affirmative consent go to server',()=>{
  assert.deepEqual(plans.map(p=>api.requestFor(p,true)),plans.map(p=>({productId:p.productId,offer:p.id==='implementa'?'cash':'one_time',termsVersion:'evo360-sandbox-2026-12-13',accept:true})));
  assert.throws(()=>api.requestFor(plans[0],false));
  assert.equal(api.select(plans,'<img>'),undefined);
});
test('test Checkout redirect cannot be replaced with live, spoofed or arbitrary URLs',()=>{
  const data=url=>({code:'test_checkout_ready',checkoutUrl:url});
  const good='https://checkout.stripe.com/c/pay/cs_test_FixtureABC#some-data';
  assert.equal(api.checkoutUrl(data(good)),good);
  for(const u of ['https://checkout.stripe.com/c/pay/cs_live_Abc','https://evil.test/c/pay/cs_test_ABC','https://checkout.stripe.com.evil.test/c/pay/cs_test_ABC','https://user:pass@checkout.stripe.com/c/pay/cs_test_ABC','javascript:alert(1)','https://checkout.stripe.com/other'])assert.throws(()=>api.checkoutUrl(data(u)),u);
  assert.throws(()=>api.checkoutUrl({code:'pending',checkoutUrl:good}));
});
test('UI only reports confirmed payment and access when server projection says so',()=>{
  assert.match(api.statusText({payment:'pending',access:'training'}),/aún no confirmado/);
  assert.match(api.statusText({payment:'confirmed',access:'none'}),/pendiente de verificación/);
  assert.match(api.statusText({payment:'confirmed',access:'review'}),/repaso disponible/);
  assert.match(api.statusText({payment:'revoked',access:'training'}),/reembolsada/);
  assert.match(api.statusText({payment:'bogus'}),/No pudimos/);
});
test('dedicated HTTP boundary rejects live origin, cross-origin requests, wrong path and oversized body',async()=>{
  const {createEvo360SandboxHttp}=await import('../docs/evo360-sandbox-http.mjs');
  const origin='http://127.0.0.1:58843',checkoutPath='/api/evo360-sandbox/checkout';
  let calls=0,webhooks=0;
  const router={checkout:async req=>{calls++;assert.deepEqual(await req.json(),{accept:true});return new Response('ok');},webhook:async()=>{webhooks++;return new Response('ok');}};
  assert.throws(()=>createEvo360SandboxHttp({mode:'isolated-test',appOrigin:'https://aula.proyectocompas.app',router}));
  const h=createEvo360SandboxHttp({mode:'isolated-test',appOrigin:origin,router});
  const req=(path=checkoutPath,from=origin,body='{"accept":true}')=>new Request(origin+path,{method:'POST',headers:{origin:from,'content-type':'application/json'},body});
  assert.equal((await h(req(checkoutPath,'https://evil.test'))).status,403);
  assert.equal((await h(req('/api/other'))).status,404);
  assert.equal((await h(req(checkoutPath+'?paid=1'))).status,404);
  assert.equal((await h(req(checkoutPath,origin,'x'.repeat(4097)))).status,413);
  assert.equal(calls,0);
  assert.equal((await h(req())).status,200);assert.equal(calls,1);
  assert.equal((await h(req('/api/evo360-sandbox/webhook','https://stripe.test'))).status,200);assert.equal(webhooks,1);
});
test('service worker bypasses authenticated same-origin API requests instead of persisting private data',()=>{
  const vm=require('node:vm'),fs=require('node:fs');
  const listeners={};
  vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{URL,self:{location:{origin:'http://localhost:8888'},addEventListener:(event,fn)=>listeners[event]=fn}});
  for(const path of ['/auth/v1/user','/rest/v1/academy_student_access','/storage/v1/object/private','/api/evo360-sandbox/checkout','/functions/v1/agent']){
    let cached=false;listeners.fetch({request:new Request('http://localhost:8888'+path),respondWith(){cached=true;}});
    assert.equal(cached,false,path);
  }
  let cached=false;listeners.fetch({request:new Request('http://localhost:8888/anything',{headers:{authorization:'Bearer fictional'}}),respondWith(){cached=true;}});
  assert.equal(cached,false);
});
