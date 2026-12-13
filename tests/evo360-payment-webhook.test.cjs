const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac,timingSafeEqual,randomBytes}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const modulePath=pathToFileURL(resolve(__dirname,'../docs/evo360-payment-webhook-candidate.mjs')).href;
const stamp=1800000000, secret=randomBytes(32);
const checkout='cs_test_Fake123456789', pi='pi_Fake123456789', ch='ch_Fake123456789';
const order='10000000-0000-4000-8000-000000000001',access='10000000-0000-4000-8000-000000000002';
const user='10000000-0000-4000-8000-000000000003',workspace='10000000-0000-4000-8000-000000000004',product='ec360000-a710-4e60-8600-0e0c00000001';
const iso=t=>new Date(t*1000).toISOString();
function signed(raw,t=stamp){return 't='+t+',v1='+createHmac('sha256',secret).update(String(t)+'.').update(raw).digest('hex')}
// Fixture verifier uses Stripe's documented raw-payload algorithm solely for
// these tests; actual provider adapter must use official Stripe SDK constructEvent.
async function fixtureVerify(raw,header){
 const parts=Object.fromEntries(header.split(',').map(s=>s.split('=')));
 const t=Number(parts.t);
 if(!Number.isSafeInteger(t)||Math.abs(stamp-t)>300||!/^([0-9a-f]{64})$/.test(parts.v1||''))throw Error('signature');
 const digest=createHmac('sha256',secret).update(String(t)+'.').update(raw).digest();
 if(!timingSafeEqual(digest,Buffer.from(parts.v1,'hex')))throw Error('signature');
 return JSON.parse(Buffer.from(raw).toString('utf8'));
}
async function build(overrides={}){
 const {createEvo360TestPaymentHandler}=await import(modulePath);
 const event={id:'evt_Fake123456789',object:'event',livemode:false,created:stamp,type:'checkout.session.completed',data:{object:{id:checkout,object:'checkout.session',livemode:false,amount_total:1,payment_status:'unpaid',metadata:{user_id:'untrusted'}}}};
 const session={id:checkout,object:'checkout.session',livemode:false,mode:'payment',payment_status:'paid',status:'complete',currency:'mxn',amount_total:299000,client_reference_id:order,payment_intent:pi};
 const intent={id:pi,object:'payment_intent',livemode:false,status:'succeeded',currency:'mxn',amount:299000,amount_received:299000,latest_charge:ch};
 const charge={id:ch,object:'charge',livemode:false,payment_intent:pi,currency:'mxn',amount:299000,amount_captured:299000,status:'succeeded',paid:true,captured:true,refunded:false,amount_refunded:0,disputed:false};
 const binding={checkoutId:checkout,livemode:false,orderId:order,accessId:access,userId:user,workspaceId:workspace,productId:product,amountMinor:299000,currency:'MXN',consentRef:'consent-fixture-0001',consentAt:iso(stamp-120),settledAt:iso(stamp-1)};
 let calls=0,proof=null,proofWrites=0;
 const handler=createEvo360TestPaymentHandler({mode:'isolated-test',verifyEvent:fixtureVerify,now:()=>stamp*1000,
  retrieveSession:async id=>{assert.equal(id,checkout);return session},
  retrieveIntent:async id=>{assert.equal(id,pi);return intent},
  retrieveCharge:async id=>{assert.equal(id,ch);return charge},
  lookupBinding:async id=>{assert.equal(id,checkout);return binding},
  recordProof:async p=>{calls++;if(!proof){proof=p;proofWrites++}else assert.deepEqual(p,proof);return 1},
  ...overrides});
 const send=async (edit=x=>x)=>{edit(event);const raw=Buffer.from(JSON.stringify(event));return handler(raw,signed(raw))};
 return {send,handler,event,session,intent,charge,binding,stats:()=>({calls,proof,proofWrites})};
}
test('paid provider retrieval plus private consent binds exact proof even with misleading event fields',async()=>{const x=await build();assert.deepEqual(await x.send(),{status:200,code:'proof_recorded'});assert.equal(x.stats().proof.p_amount_minor,299000);assert.equal(x.stats().proof.p_order,order)});
test('async succeeded replay stable, same proof request; DB idempotency still required',async()=>{const x=await build();await x.send();assert.equal((await x.send(e=>{e.type='checkout.session.async_payment_succeeded';e.id='evt_Another123456'})).code,'proof_recorded');assert.equal(x.stats().proofWrites,1)});
test('wrong signature, tampering and stale signatures do not fetch or write',async()=>{const x=await build({retrieveSession:()=>{throw Error('must not retrieve')}});const raw=Buffer.from(JSON.stringify(x.event));for(const h of ['wrong',signed(Buffer.concat([raw,Buffer.from('x')])),signed(raw,stamp-301)])assert.equal((await x.handler(raw,h)).code,'invalid_signature');assert.equal(x.stats().calls,0)});
test('live and malformed signed events denied before reconciliation',async()=>{const x=await build();assert.equal((await x.send(e=>e.livemode=true)).status,400);assert.equal(x.stats().calls,0)});
test('unpaid completed and async failure never record',async()=>{const x=await build();x.session.payment_status='unpaid';assert.equal((await x.send()).code,'not_paid');assert.equal((await x.send(e=>e.type='checkout.session.async_payment_failed')).code,'not_paid');assert.equal(x.stats().calls,0)});
test('tampered or missing binding, non-approved price, wrong currency or absent consent denied',async()=>{for(const patch of [{userId:null},{workspaceId:null},{checkoutId:'other'},{amountMinor:1},{productId:'other'},{currency:'USD'},{consentRef:''},{consentAt:iso(stamp+1)},{settledAt:iso(stamp+1)}]){const x=await build();Object.assign(x.binding,patch);assert.equal((await x.send()).code,'binding_or_consent_mismatch');assert.equal(x.stats().calls,0)}});
test('provider checkout wrong order, currency, session mode or live denied',async()=>{for(const patch of [{client_reference_id:'else'},{currency:'usd'},{mode:'subscription'},{livemode:true},{status:'open'}]){const x=await build();Object.assign(x.session,patch);assert.equal((await x.send()).status,422);assert.equal(x.stats().calls,0)}});
test('processing, incomplete payment, wrong currency or live intent denied',async()=>{for(const patch of [{status:'processing'},{amount_received:100},{currency:'usd'},{livemode:true},{latest_charge:null}]){const x=await build();Object.assign(x.intent,patch);assert.equal((await x.send()).status,422);assert.equal(x.stats().calls,0)}});
test('partial refund, full refund, disputed, unpaid or uncaptured charges denied',async()=>{for(const patch of [{amount_refunded:1},{refunded:true},{disputed:true},{paid:false},{captured:false},{amount_captured:0},{payment_intent:'pi_wrong12345678'}]){const x=await build();Object.assign(x.charge,patch);assert.equal((await x.send()).code,'charge_not_eligible');assert.equal(x.stats().calls,0)}});
test('no success acknowledgment without durable proof count, network/DB error retryable',async()=>{for(const fn of [async()=>null,async()=>5,async()=>{throw Error('synthetic')}]){const x=await build({recordProof:fn});assert.equal((await x.send()).status,503)}});
test('production mode rejected at construction',async()=>{const {createEvo360TestPaymentHandler}=await import(modulePath);assert.throws(()=>createEvo360TestPaymentHandler({mode:'production'}));});
