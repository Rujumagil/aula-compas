import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {randomBytes} from 'node:crypto';
import {createEvo360SandboxRouter} from '../../docs/evo360-sandbox-router.mjs';
const sdk=new Stripe('sk_test_local_fixture_only');
const secret='whsec_'+randomBytes(32).toString('hex');
const product='ec360000-a710-4e60-8600-0e0c00000001',order='10000000-0000-4000-8000-000000000011',user='10000000-0000-4000-8000-000000000012',workspace='10000000-0000-4000-8000-000000000013';
const checkoutId='cs_test_RouterFake12345',pi='pi_RouterFake12345',ch='ch_RouterFake12345';
const now=Math.floor(Date.now()/1000);
const terms='evo360-sandbox-2026-12-13';
const binding={orderId:order,userId:user,productId:product,workspaceId:workspace,amountMinor:299000,currency:'MXN',consentRef:'10000000-0000-4000-8000-000000000014',consentAt:new Date((now-10)*1000).toISOString(),termsVersion:terms,livemode:false,checkoutId:null};
const paid={id:checkoutId,object:'checkout.session',livemode:false,mode:'payment',payment_status:'paid',status:'complete',currency:'mxn',amount_total:299000,client_reference_id:order,payment_intent:pi};
const intent={id:pi,object:'payment_intent',livemode:false,status:'succeeded',currency:'mxn',amount:299000,amount_received:299000,latest_charge:ch};
const charge={id:ch,object:'charge',livemode:false,payment_intent:pi,currency:'mxn',amount:299000,amount_captured:299000,status:'succeeded',paid:true,captured:true,refunded:false,amount_refunded:0,disputed:false};
const event={id:'evt_RouterFake12345',object:'event',livemode:false,created:now,type:'checkout.session.completed',data:{object:{id:checkoutId,object:'checkout.session',livemode:false}}};
function build({initial={...binding},state={...paid},chargeState={...charge},intentState={...intent},initialTerms=null,overrides={}}={}){
 let calls={start:0,create:0,reconcile:0,refund:0,bind:0};let b=initial;let financing=initialTerms;let capturedTerms=null;let createdParams=null;
 const deps={mode:'isolated-test',successUrl:'https://example.invalid/qa/complete',cancelUrl:'https://example.invalid/qa/cancel',
 verifyEvent:(raw,sig)=>sdk.webhooks.constructEvent(Buffer.from(raw),sig,secret,300),
 checkoutApi:{createSession:async(params,options)=>{calls.create++;createdParams=params;assert.equal(params.line_items[0].price_data.unit_amount,initial.amountMinor);assert.equal(params.client_reference_id,order);assert.equal(options.idempotencyKey,'evo360-test-checkout-'+order);return {...state,payment_method_options:params.payment_method_options,status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/'+checkoutId}},retrieveSession:async()=>state,retrieveIntent:async()=>intentState,retrieveCharge:async()=>chargeState},
 authStart:async(auth,input)=>{calls.start++;assert.equal(auth,'Bearer TEST');assert.equal(input.p_product,initial.productId);assert.equal(input.p_accept,true);return b},
 serviceRpc:async(name,p)=>{
   if(name==='academy_evo360_ensure_test_checkout_terms'){financing??={allowedMonths:b.checkoutId?0:p.p_allowed_months,paidMonths:null};return financing;}
   if(name==='academy_evo360_get_test_checkout_terms')return financing??{allowedMonths:0,paidMonths:null};
   if(name==='academy_evo360_bind_test_checkout'){calls.bind++;b={...b,checkoutId:p.p_checkout};return b}
   if(name==='academy_evo360_get_test_checkout_binding')return b;
   if(name==='academy_evo360_get_test_checkout_by_payment_intent')return {...b,paymentIntentId:pi};
   if(name==='academy_evo360_reconcile_test_checkout_terms'){calls.reconcile++;assert.equal(p.p_amount_minor,initial.amountMinor);assert.equal(p.p_checkout,checkoutId);capturedTerms=p.p_paid_months;return initial.productId===product?1:5;}
   if(name==='academy_evo360_revoke_test_full_refund'){calls.refund++;return 1;}
   throw Error('unexpected RPC');
 },...overrides};
 const router=createEvo360SandboxRouter(deps);
 const checkout=(payload={productId:initial.productId,offer:initial.productId===product?'one_time':'cash',termsVersion:terms,accept:true},auth='Bearer TEST')=>router.checkout(new Request('http://127.0.0.1/checkout',{method:'POST',headers:auth?{authorization:auth}:{},body:JSON.stringify(payload)}));
 const webhook=async(data=event,{wrong=false,tamper=false,timestamp=now}={})=>{let payload=JSON.stringify(data),header=sdk.webhooks.generateTestHeaderString({payload,secret:wrong?'whsec_invalid':secret,timestamp});if(tamper)payload+=' ';return router.webhook(new Request('http://127.0.0.1/webhook',{method:'POST',headers:{'stripe-signature':header},body:payload}));};
 return {checkout,webhook,calls,terms:()=>capturedTerms,params:()=>createdParams};
}
test('checkout derives amount from authenticated order and binds exact session',async()=>{const x=build();const r=await x.checkout();assert.equal(r.status,200);assert.equal((await r.json()).orderId,order);assert.deepEqual(x.calls,{start:1,create:1,reconcile:0,refund:0,bind:1})});
test('checkout refuses missing JWT, extra price fields, invalid offers and no consent',async()=>{const x=build();assert.equal((await x.checkout(undefined,null)).status,401);for(const patch of [{price:1},{offer:'installments'},{accept:false},{termsVersion:'old'}])assert.notEqual((await x.checkout({productId:product,offer:'one_time',termsVersion:terms,accept:true,...patch})).status,200);assert.equal(x.calls.create,0)});
test('missing durable bind never returns checkout URL',async()=>{const x=build({overrides:{serviceRpc:async()=>null}});assert.equal((await x.checkout()).status,503)});
test('official SDK verifies exact signature and binds server payment; forged/tampered/stale event refused',async()=>{const x=build({initial:{...binding,checkoutId}});for(const opts of [{wrong:true},{tamper:true},{timestamp:now-301}])assert.equal((await x.webhook(event,opts)).status,400);assert.equal(x.calls.reconcile,0);const r=await x.webhook();assert.equal(r.status,200);assert.equal((await r.json()).code,'proof_recorded');assert.equal(x.calls.reconcile,1)});
test('unpaid or live checkout never grants access',async()=>{const x=build({initial:{...binding,checkoutId},state:{...paid,payment_status:'unpaid'}});assert.equal((await x.webhook()).status,200);assert.equal(x.calls.reconcile,0);assert.equal((await x.webhook({...event,livemode:true})).status,400)});
test('refund requires verified full amount and trusted PI binding',async()=>{const refund={...event,type:'charge.refunded',data:{object:{id:ch,object:'charge',livemode:false}}};const x=build({initial:{...binding,checkoutId},chargeState:{...charge,refunded:true,amount_refunded:299000}});assert.equal((await x.webhook(refund)).status,200);assert.equal(x.calls.refund,1);const y=build({initial:{...binding,checkoutId},chargeState:{...charge,amount_refunded:1}});assert.equal((await y.webhook(refund)).status,422);assert.equal(y.calls.refund,0)});

const implementa='ec360000-a710-4e60-8600-0e0c00000002';
const msiBinding={...binding,productId:implementa,amountMinor:599000};
const msiPaid={...paid,amount_total:599000,payment_method_options:{card:{installments:{enabled:true}}}};
const msiIntent={...intent,amount:599000,amount_received:599000};
const nativePlan={count:3,interval:'month',type:'fixed_count'};
const financed=(plan=nativePlan)=>({...charge,amount:599000,amount_captured:599000,payment_method_details:{type:'card',card:{country:'MX',installments:{plan}}}});
const msi=({chargeState=financed(),state=msiPaid,initial={...msiBinding,checkoutId},initialTerms={allowedMonths:3,paidMonths:null},overrides={}}={})=>build({initial,state,chargeState,intentState:msiIntent,initialTerms,overrides});
test('no installments by default or on Organiza even if Sandbox gate becomes enabled',async()=>{
 const a=build({overrides:{msi3Enabled:true}});assert.equal((await a.checkout()).status,200);assert.equal(a.params().payment_method_options.card.installments.enabled,false);
 const b=msi({initial:msiBinding,initialTerms:null});assert.equal((await b.checkout()).status,200);assert.equal(b.params().payment_method_options.card.installments.enabled,false);
});
test('only gated Implementa uses one 599000-cent Checkout with native installments enabled',async()=>{
 const x=msi({initial:msiBinding,initialTerms:null,overrides:{msi3Enabled:true}});
 assert.equal((await x.checkout()).status,200);
 assert.equal(x.params().payment_method_options.card.installments.enabled,true);
 assert.equal(x.params().line_items[0].quantity,1);
 assert.equal(x.params().line_items[0].price_data.unit_amount,599000);
 assert.equal(x.params().mode,'payment');
 assert.equal(Object.hasOwn(x.params(),'payment_method_types'),false);
});
test('provider-confirmed 3 monthly fixed installments reconcile the entire amount once',async()=>{
 const x=msi();const r=await x.webhook();assert.equal(r.status,200);assert.equal(x.terms(),3);assert.equal(x.calls.reconcile,1);
});
test('the same three-month-enabled session allows verified full one-time payment',async()=>{
 const x=msi({chargeState:financed(null)});assert.equal((await x.webhook()).status,200);assert.equal(x.terms(),0);
});
test('unsupported counts, non-MX card, missing financing details, and unapproved policy cannot grant access',async()=>{
 for(const opts of [
   {chargeState:financed({...nativePlan,count:6})},
   {chargeState:financed({...nativePlan,type:'revolving'})},
   {chargeState:{...financed(),payment_method_details:{type:'card',card:{country:'US',installments:{plan:nativePlan}}}}},
   {chargeState:{...charge,amount:599000,amount_captured:599000}},
   {initialTerms:{allowedMonths:0,paidMonths:null}},
   {state:{...msiPaid,payment_method_options:{card:{installments:{enabled:false}}}}}
 ]){const x=msi(opts);assert.equal((await x.webhook()).status,422,JSON.stringify(opts));assert.equal(x.calls.reconcile,0);}
});
test('partial capture remains blocked even with an eligible 3-month card',async()=>{
 const x=msi({chargeState:{...financed(),amount_captured:199667}});assert.equal((await x.webhook()).status,422);assert.equal(x.calls.reconcile,0);
});
