// Server-only sandbox router. Reuses the verified-payment and refund adapters.
// No deployment, keys or configuration in this candidate. Server must supply an
// isolated Supabase and verified Sandbox Stripe SDK, never production credentials.
import {createEvo360TestPaymentHandler} from './evo360-payment-webhook-candidate.mjs';
import {createEvo360TestRefundHandler} from './evo360-test-refund-adapter.mjs';
const TERMS='evo360-sandbox-2026-12-13';
const products={
 'ec360000-a710-4e60-8600-0e0c00000001':{name:'EVO Organiza',offer:'one_time',amount:299000,courses:1},
 'ec360000-a710-4e60-8600-0e0c00000002':{name:'EVO Implementa',offer:'cash',amount:599000,courses:5},
 'ec360000-a710-4e60-8600-0e0c00000003':{name:'EVO Dirige',offer:'one_time',amount:1249000,courses:11},
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const testCheckout=/^cs_test_[A-Za-z0-9]{8,200}$/;
const reply=(status,code,other={})=>new Response(JSON.stringify({code,...other}),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
function safeReturnUrl(value){
 const url=new URL(value);
 if(url.protocol!=='https:' || url.username || url.password || url.hash)throw Error('HTTPS sandbox return URL required');
 return url.href;
}
function bindingMatches(binding,product){
 return binding?.livemode===false && uuid.test(binding.orderId||'') && uuid.test(binding.userId||'') && uuid.test(binding.workspaceId||'') &&
  uuid.test(binding.consentRef||'') && Number.isFinite(Date.parse(binding.consentAt||'')) &&
  binding.productId===product && binding.amountMinor===products[product]?.amount && binding.currency==='MXN' && binding.termsVersion===TERMS;
}
export function createEvo360SandboxRouter({mode,checkoutApi,verifyEvent,authStart,serviceRpc,successUrl,cancelUrl,msi3Enabled=false,now=()=>Date.now()}){
 if(mode!=='isolated-test'||[verifyEvent,authStart,serviceRpc,now].some(x=>typeof x!=='function')||['createSession','retrieveSession','retrieveIntent','retrieveCharge'].some(x=>typeof checkoutApi?.[x]!=='function'))throw Error('Sandbox-only dependencies required');
 const success=safeReturnUrl(successUrl),cancel=safeReturnUrl(cancelUrl);
 // Dedicated binding identifiers are server-derived. Provider metadata is not authoritative.
 async function checkout(request) {
  if(request.method!=='POST')return reply(405,'method_not_allowed');
  const authorization=request.headers.get('authorization'); if(!authorization?.startsWith('Bearer '))return reply(401,'authentication_required');
  let body;try{const text=await request.text();if(text.length>4096)return reply(413,'payload_too_large');body=JSON.parse(text)}catch{return reply(400,'invalid_json')}
  if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(x=>!['productId','offer','termsVersion','accept'].includes(x)))return reply(400,'invalid_checkout_request');
  const product=products[body.productId];
  if(!product||body.offer!==product.offer||body.termsVersion!==TERMS||body.accept!==true)return reply(422,'package_or_consent_invalid');
  try {
   // authStart must validate the actual bearer through GoTrue and invoke the
   // RPC with the same authenticated user, never service role.
   const binding=await authStart(authorization,{p_product:body.productId,p_offer:body.offer,p_terms_version:TERMS,p_accept:true});
   if(!bindingMatches(binding,body.productId))return reply(422,'binding_invalid');
   // Persist the permitted financing terms before any Checkout is created.
   // A retry keeps its original policy; a config toggle cannot change an old order.
   const requestedMonths=msi3Enabled===true&&body.productId==='ec360000-a710-4e60-8600-0e0c00000002'?3:0;
   const terms=await serviceRpc('academy_evo360_ensure_test_checkout_terms',{p_order:binding.orderId,p_allowed_months:requestedMonths});
   if(![0,3].includes(terms?.allowedMonths)||terms.paidMonths!==null)return reply(503,'checkout_terms_not_confirmed');
   const enabled=terms.allowedMonths===3;
   if(enabled&&requestedMonths!==3)return reply(503,'installments_temporarily_unavailable');
   const session=binding.checkoutId
    ? await checkoutApi.retrieveSession(binding.checkoutId)
    : await checkoutApi.createSession({mode:'payment',currency:'mxn',client_reference_id:binding.orderId,locale:'es',
      line_items:[{quantity:1,price_data:{currency:'mxn',unit_amount:binding.amountMinor,tax_behavior:'inclusive',product_data:{name:'QA NO COMERCIAL - '+product.name}}}],
      metadata:{qa:'evo360_sandbox_only'},integration_identifier:'compas_evo360_test_kjwpmzqx',
      payment_method_options:{card:{installments:{enabled}}},
      automatic_tax:{enabled:false},adaptive_pricing:{enabled:false},allow_promotion_codes:false,
      success_url:success,cancel_url:cancel},{idempotencyKey:'evo360-test-checkout-'+binding.orderId});
   if(!testCheckout.test(session?.id||'')||session.livemode!==false||session.mode!=='payment'||session.client_reference_id!==binding.orderId||
      session.amount_total!==binding.amountMinor||session.currency!=='mxn'||session.status!=='open'||typeof session.url!=='string')return reply(422,'test_checkout_mismatch');
   const providerEnabled=session.payment_method_options?.card?.installments?.enabled;
   if((enabled&&providerEnabled!==true)||(!enabled&&providerEnabled===true))return reply(422,'checkout_installment_config_mismatch');
   const url=new URL(session.url);if(url.origin!=='https://checkout.stripe.com')return reply(422,'checkout_url_invalid');
   if(!binding.checkoutId){
    const saved=await serviceRpc('academy_evo360_bind_test_checkout',{p_order:binding.orderId,p_checkout:session.id});
    if(!bindingMatches(saved,body.productId)||saved.checkoutId!==session.id)return reply(503,'binding_not_confirmed');
   }
   return reply(200,'test_checkout_ready',{checkoutUrl:url.href,orderId:binding.orderId});
  }catch{return reply(503,'checkout_retry')}
 }
 async function webhook(request){
  if(request.method!=='POST')return reply(405,'method_not_allowed');
  const sig=request.headers.get('stripe-signature');
  if(!sig||sig.length>8192)return reply(400,'missing_signature');
  const declared=Number(request.headers.get('content-length')||0);if(declared>262144)return reply(413,'payload_too_large');
  const reader=request.body?.getReader();if(!reader)return reply(400,'invalid_body');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>262144){await reader.cancel();return reply(413,'payload_too_large');}chunks.push(value);}}catch{return reply(400,'invalid_body')}
  if(!size)return reply(400,'invalid_body');const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
  let event;try{event=await verifyEvent(bytes,sig)}catch{return reply(400,'invalid_signature')}
  if(event?.object!=='event'||event.livemode!==false)return reply(400,'not_sandbox');
  // Verify once on exact raw bytes. Adapters must receive that same object/bytes.
  const trusted=async(raw,signature)=>{if(raw!==bytes||signature!==sig)throw Error('payload changed');return event;};
  const dependencies={mode:'isolated-test',verifyEvent:trusted,now,retrieveSession:id=>checkoutApi.retrieveSession(id),retrieveIntent:id=>checkoutApi.retrieveIntent(id),retrieveCharge:id=>checkoutApi.retrieveCharge(id)};
  let output;
  if(event.type==='charge.refunded'){
   const handler=createEvo360TestRefundHandler({...dependencies,
     lookupBinding:async pi=>{const b=await serviceRpc('academy_evo360_get_test_checkout_by_payment_intent',{p_payment_intent:pi});if(!b||!bindingMatches(b,b.productId))return null;return {...b,courseCount:products[b.productId].courses};},
     recordRefund:p=>serviceRpc('academy_evo360_revoke_test_full_refund',p)});
   output=await handler(bytes,sig);
  }else {
   const handler=createEvo360TestPaymentHandler({...dependencies,captureInstallmentTerms:true,
     lookupBinding:async checkoutId=>{const b=await serviceRpc('academy_evo360_get_test_checkout_binding',{p_checkout:checkoutId});if(!b||!bindingMatches(b,b.productId))return null;
       const terms=await serviceRpc('academy_evo360_get_test_checkout_terms',{p_checkout:checkoutId});
       if(![0,3].includes(terms?.allowedMonths))return null;
       // Provider event timestamp only after signature verification; preserve existing settlement.
       const settledAt=b.settledAt||new Date(Math.max(event.created*1000,Date.parse(b.consentAt))).toISOString();return {...b,settledAt,allowedMonths:terms.allowedMonths};},
     recordProof:p=>serviceRpc('academy_evo360_reconcile_test_checkout_terms',{p_checkout:p.p_checkout,p_payment_intent:p.p_payment_intent,p_amount_minor:p.p_amount_minor,p_currency:p.p_currency,p_livemode:false,p_settled_at:p.p_settled_at,p_paid_months:p.p_paid_months})});
   output=await handler(bytes,sig);
  }
  return reply(output.status,output.code);
 }
 return {checkout,webhook};
}
