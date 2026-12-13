// TEST-ONLY server adapter contract. No network, routes, API keys or live payments.
// The real sandbox wiring must pass Stripe SDK constructEvent and retrieve methods
// plus server-owned checkout binding and transactional proof writer. Never client input.
const eventKinds = new Set(['checkout.session.completed','checkout.session.async_payment_succeeded']);
const recognizedNoGrant = new Set(['checkout.session.async_payment_failed','checkout.session.expired']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sessionId = /^cs_test_[A-Za-z0-9]{8,200}$/;
const intentId = /^pi_[A-Za-z0-9]{8,200}$/;
const chargeId = /^ch_[A-Za-z0-9]{8,200}$/;
const allowed = new Map([
 ['ec360000-a710-4e60-8600-0e0c00000001',[299000]],
 ['ec360000-a710-4e60-8600-0e0c00000002',[599000,649000]],
 ['ec360000-a710-4e60-8600-0e0c00000003',[1249000]],
]);
const response=(status,code)=>({status,code});
const objectId = x => typeof x==='string' ? x : x?.id;
const finiteDate = x => typeof x==='string' && Number.isFinite(Date.parse(x));

export function createEvo360TestPaymentHandler({mode,verifyEvent,retrieveSession,retrieveIntent,retrieveCharge,lookupBinding,recordProof,captureInstallmentTerms=false,now=()=>Date.now()}) {
 if (mode!=='isolated-test' || [verifyEvent,retrieveSession,retrieveIntent,retrieveCharge,lookupBinding,recordProof,now].some(x=>typeof x!=='function')) throw Error('Test isolation and trusted dependencies required');
 return async function handle(rawBody,signature) {
  if (!(rawBody instanceof Uint8Array) || !rawBody.length || rawBody.length>262144 || typeof signature!=='string' || !signature || signature.length>8192) return response(400,'invalid_request');
  let event;
  try { event=await verifyEvent(rawBody,signature); } catch { return response(400,'invalid_signature'); }
  if(event?.livemode!==false || event?.object!=='event' || typeof event.id!=='string' || !/^evt_[A-Za-z0-9]{8,200}$/.test(event.id)) return response(400,'invalid_test_event');
  if(recognizedNoGrant.has(event.type)) return response(200,'not_paid');
  if(!eventKinds.has(event.type)) return response(200,'ignored_event');
  if(!Number.isSafeInteger(event.created)||event.created*1000>now()+30000 || event.created<=0) return response(400,'invalid_event_time');
  const rawSession=event.data?.object;
  if(rawSession?.object!=='checkout.session'||rawSession.livemode!==false||!sessionId.test(rawSession.id||'')) return response(400,'invalid_test_checkout');
  try {
   // Never trust amount, identity, status or metadata from a browser or event object.
   const session=await retrieveSession(rawSession.id);
   if(session?.id!==rawSession.id || session.object!=='checkout.session' || session.livemode!==false || session.mode!=='payment') return response(422,'checkout_mismatch');
   if(session.payment_status==='unpaid') return response(200,'not_paid');
   if(session.payment_status!=='paid' || session.status!=='complete' || session.currency!=='mxn') return response(422,'checkout_not_settled');
   const piId=objectId(session.payment_intent);
   if(!intentId.test(piId||'')) return response(422,'intent_missing');
   // Private checkout map must be written by the server on authenticated Checkout
   // creation and include the consent record; do not bind via metadata or email.
   const binding=await lookupBinding(session.id);
   if(!binding || binding.checkoutId!==session.id || binding.livemode!==false ||
      !UUID.test(binding.orderId||'') || !UUID.test(binding.userId||'') || !UUID.test(binding.workspaceId||'') ||
      !allowed.get(binding.productId)?.includes(binding.amountMinor) || binding.currency!=='MXN' ||
      binding.amountMinor!==session.amount_total || session.client_reference_id!==binding.orderId ||
      !/^[A-Za-z0-9_-]{12,200}$/.test(binding.consentRef||'') || !finiteDate(binding.consentAt) || !finiteDate(binding.settledAt) ||
      Date.parse(binding.consentAt)>Date.parse(binding.settledAt) || Date.parse(binding.settledAt)>now() ||
      Date.parse(binding.settledAt)>event.created*1000+30000) return response(422,'binding_or_consent_mismatch');
   const intent=await retrieveIntent(piId);
   if(intent?.id!==piId || intent.object!=='payment_intent' || intent.livemode!==false || intent.status!=='succeeded' ||
      intent.currency!=='mxn' || intent.amount!==binding.amountMinor || intent.amount_received!==binding.amountMinor ||
      !chargeId.test(objectId(intent.latest_charge)||'')) return response(422,'intent_not_settled');
   const charge=await retrieveCharge(objectId(intent.latest_charge));
   if(charge?.id!==objectId(intent.latest_charge) || charge.object!=='charge' || charge.livemode!==false || objectId(charge.payment_intent)!==piId ||
      charge.currency!=='mxn' || charge.amount!==binding.amountMinor || charge.amount_captured!==binding.amountMinor ||
      charge.status!=='succeeded' || charge.paid!==true || charge.captured!==true || charge.refunded!==false || charge.amount_refunded!==0 || charge.disputed!==false) return response(422,'charge_not_eligible');
   // Native MSI is one settled charge. The card issuer pays over time; no
   // entitlement based on a first partial payment. Only server-retrieved
   // Stripe charge details and the pre-Checkout persisted policy qualify it.
   const details=charge.payment_method_details;
   const card=details?.card,financing=card?.installments;
   let paidMonths=0;
   if(captureInstallmentTerms&&![0,3].includes(binding.allowedMonths))return response(422,'installment_policy_missing');
   if(captureInstallmentTerms&&binding.allowedMonths===3&&(
      typeof details?.type!=='string'||(details.type==='card'&&(!card||!Object.hasOwn(card,'installments')||
      (financing!==null&&(!financing||!Object.hasOwn(financing,'plan')))))))return response(422,'installment_details_missing');
   if(financing?.plan!==null&&financing?.plan!==undefined){
     const plan=financing.plan;
     if(!captureInstallmentTerms||binding.allowedMonths!==3||
       binding.productId!=='ec360000-a710-4e60-8600-0e0c00000002'||binding.amountMinor!==599000||
       session.payment_method_options?.card?.installments?.enabled!==true||
       details.type!=='card'||card.country!=='MX'||plan.type!=='fixed_count'||plan.interval!=='month'||plan.count!==3)
       return response(422,'installment_terms_unapproved');
     paidMonths=3;
   }
   const result=await recordProof({p_order:binding.orderId,p_bound_user:binding.userId,p_bound_product:binding.productId,p_bound_workspace:binding.workspaceId,p_checkout:session.id,p_payment_intent:piId,
      p_amount_minor:binding.amountMinor,p_currency:binding.currency,p_livemode:false,
      p_settled_at:binding.settledAt,p_consent_ref:binding.consentRef,p_consent_at:binding.consentAt,
      ...(captureInstallmentTerms?{p_paid_months:paidMonths}:{})});
   // Treat missing or incompatible durable ack as retryable. SQL deduplicates.
   const expected=({'ec360000-a710-4e60-8600-0e0c00000001':1,'ec360000-a710-4e60-8600-0e0c00000002':5,'ec360000-a710-4e60-8600-0e0c00000003':11})[binding.productId];
   return result===expected ? response(200,'proof_recorded') : response(503,'proof_not_confirmed');
  } catch { return response(503,'retry_reconciliation'); }
 };
}
