// Isolated candidate. Real sandbox reconciler must use Stripe SDK signature
// verification and authenticated server retrieval, never an event body alone.
const respond=(status,code)=>({status,code});
export function createEvo360TestRefundHandler({mode,verifyEvent,retrieveCharge,lookupBinding,recordRefund,now=()=>Date.now()}){
 if(mode!=='isolated-test'||[verifyEvent,retrieveCharge,lookupBinding,recordRefund,now].some(x=>typeof x!=='function'))throw Error('Isolated test dependencies required');
 return async (raw,signature)=>{
  if(!(raw instanceof Uint8Array)||!raw.length||raw.length>262144||typeof signature!=='string'||!signature||signature.length>8192)return respond(400,'invalid_request');
  let event;try{event=await verifyEvent(raw,signature)}catch{return respond(400,'invalid_signature')}
  if(event?.object!=='event'||event.livemode!==false||!/^evt_[A-Za-z0-9]{8,200}$/.test(event.id||''))return respond(400,'invalid_test_event');
  if(event.type!=='charge.refunded')return respond(200,'ignored');
  if(!Number.isSafeInteger(event.created)||event.created<=0||event.created*1000>now()+30000)return respond(400,'invalid_event_time');
  const body=event.data?.object;if(body?.object!=='charge'||body.livemode!==false||!/^ch_[A-Za-z0-9]{8,200}$/.test(body.id||''))return respond(400,'invalid_charge');
  try{
   const ch=await retrieveCharge(body.id);
   if(ch?.id!==body.id||ch.object!=='charge'||ch.livemode!==false||ch.currency!=='mxn'||!/^pi_[A-Za-z0-9]{8,200}$/.test(ch.payment_intent||''))return respond(422,'charge_mismatch');
   const bind=await lookupBinding(ch.payment_intent);
   if(!bind||bind.livemode!==false||bind.paymentIntentId!==ch.payment_intent||bind.currency!=='MXN'||bind.amountMinor!==ch.amount||!/^cs_test_[A-Za-z0-9]{8,200}$/.test(bind.checkoutId||''))return respond(422,'binding_mismatch');
   // Partial refunds and disputes require explicit policy; no unilateral access change.
   if(ch.refunded!==true||ch.amount_refunded!==ch.amount)return respond(422,'review_partial');
   const n=await recordRefund({p_order:bind.orderId,p_checkout:bind.checkoutId,p_payment_intent:ch.payment_intent,p_charge:ch.id,p_event:event.id,p_refund_minor:ch.amount_refunded,p_currency:'MXN',p_livemode:false,p_refunded_at:new Date(event.created*1000).toISOString()});
   return n===bind.courseCount&&[1,5,11].includes(n)?respond(200,'revoked'):respond(503,'not_confirmed');
  }catch{return respond(503,'retry_reconciliation')}
 };
}
