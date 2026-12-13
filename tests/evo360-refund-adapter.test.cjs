const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac,timingSafeEqual,randomBytes}=require('node:crypto');
const path=require('node:path');
const URL=require('node:url').pathToFileURL(path.resolve(__dirname,'../docs/evo360-test-refund-adapter.mjs')).href;
const now=1800000000,secret=randomBytes(32);
const event={id:'evt_FullRefund1234',object:'event',livemode:false,created:now,type:'charge.refunded',data:{object:{id:'ch_FullRefund1234',object:'charge',livemode:false}}};
const charge={id:'ch_FullRefund1234',object:'charge',livemode:false,currency:'mxn',payment_intent:'pi_TestPurchase1234',amount:299000,refunded:true,amount_refunded:299000};
const bind={orderId:'10000000-0000-4000-8000-000000000001',checkoutId:'cs_test_Purchase1234',paymentIntentId:charge.payment_intent,livemode:false,currency:'MXN',amountMinor:299000,courseCount:1};
const sign=raw=>createHmac('sha256',secret).update(raw).digest('hex');
async function scenario({patch={},binding={},eventPatch={},record}={}){
 const {createEvo360TestRefundHandler}=await import(URL);let writes=0;
 const raw=Buffer.from(JSON.stringify({...event,...eventPatch}));
 const handler=createEvo360TestRefundHandler({mode:'isolated-test',now:()=>now*1000,verifyEvent:async(b,s)=>{if(!/^[0-9a-f]{64}$/.test(s)||!timingSafeEqual(Buffer.from(sign(b),'hex'),Buffer.from(s,'hex')))throw Error('signature');return JSON.parse(b.toString())},retrieveCharge:async()=>({...charge,...patch}),lookupBinding:async()=>({...bind,...binding}),recordRefund:async p=>{writes++;assert.equal(p.p_order,bind.orderId);return record?record():1}});
 return {run:()=>handler(raw,sign(raw)),invalid:()=>handler(raw,'wrong'),writes:()=>writes};
}
test('verified full refund records exact purchase once per invocation, database deduplicates',async()=>{const s=await scenario();assert.deepEqual(await s.run(),{status:200,code:'revoked'});assert.equal(s.writes(),1)});
test('partial or unconfirmed refund never changes access',async()=>{const s=await scenario({patch:{refunded:false,amount_refunded:1}});assert.equal((await s.run()).code,'review_partial');assert.equal(s.writes(),0)});
test('mismatched provider binding is rejected',async()=>{for(const binding of [{amountMinor:1},{paymentIntentId:'wrong'},{livemode:true},{currency:'USD'}]){const s=await scenario({binding});assert.equal((await s.run()).status,422);assert.equal(s.writes(),0)}});
test('bad signature or live event denied',async()=>{const s=await scenario();assert.equal((await s.invalid()).status,400);const l=await scenario({eventPatch:{livemode:true}});assert.equal((await l.run()).status,400);assert.equal(s.writes()+l.writes(),0)});
test('durable acknowledgment is required for completion',async()=>{for(const record of [()=>null,()=>5,()=>{throw Error('fail')}]){const s=await scenario({record});assert.equal((await s.run()).status,503)}});
