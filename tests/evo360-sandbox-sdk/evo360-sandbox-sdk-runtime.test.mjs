import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvo360SandboxSdkRuntime} from '../../docs/evo360-sandbox-sdk-runtime.mjs';
const expected='acct_Sandbox123';
const config={mode:'isolated-test',stripeTestKey:'sk_test_fixture_no_api',webhookTestSecret:'whsec_fixture_no_api',expectedSandboxAccount:expected,sandboxSupabaseUrl:'https://qa.example.invalid/',expectedSandboxDbHost:'qa.example.invalid',sandboxAnonKey:'anon-fixture',sandboxServiceKey:'service-fixture',successUrl:'https://example.invalid/success',cancelUrl:'https://example.invalid/cancel'};
class StripeGood{constructor(){this.accounts={retrieve:async()=>({id:expected})};this.checkout={sessions:{create(){},retrieve(){}}};this.paymentIntents={retrieve(){}};this.charges={retrieve(){}};this.webhooks={constructEventAsync(){}}}}
const client=()=>({rpc:async()=>({data:null}),auth:{getUser:async()=>({error:true})}});
test('factory denies live key and known production DB',async()=>{for(const x of [{stripeTestKey:'sk_live_fixture'},{mode:'live'},{sandboxSupabaseUrl:'https://qwxydjotwhniahaovrff.supabase.co/',expectedSandboxDbHost:'qwxydjotwhniahaovrff.supabase.co'}])await assert.rejects(createEvo360SandboxSdkRuntime({...config,StripeClient:StripeGood,createSupabaseClient:client,...x}))});
test('factory checks identity of Stripe account before making clients',async()=>{class Wrong extends StripeGood{constructor(){super();this.accounts={retrieve:async()=>({id:'acct_wrong'})}}}await assert.rejects(createEvo360SandboxSdkRuntime({...config,StripeClient:Wrong,createSupabaseClient:()=>{throw Error('must not create client')}}),/does not match/);});
test('factory requires actual Auth verification before authenticated order RPC',async()=>{let calls=0;const runtime=await createEvo360SandboxSdkRuntime({...config,StripeClient:StripeGood,createSupabaseClient:()=>({rpc:async()=>{calls++;return {data:null}},auth:{getUser:async()=>({error:true})}})});const r=await runtime.checkout(new Request('http://127.0.0.1/checkout',{method:'POST',headers:{authorization:'Bearer invalid'},body:JSON.stringify({productId:'ec360000-a710-4e60-8600-0e0c00000001',offer:'one_time',termsVersion:'evo360-sandbox-2026-12-13',accept:true})}));assert.equal(r.status,503);assert.equal(calls,0)});

test('installments require explicit recent Dashboard evidence for the correct Mexican Sandbox',async()=>{
 class Mexico extends StripeGood{constructor(){super();this.accounts={retrieve:async()=>({id:expected,country:'MX'})};}}
 const opts={...config,StripeClient:Mexico,createSupabaseClient:client};
 const evidence={accountId:expected,source:'verified_sandbox_dashboard',currency:'MXN',allowedMonths:[3],verifiedAt:new Date().toISOString()};
 await assert.doesNotReject(createEvo360SandboxSdkRuntime({...opts,verifiedMsi3:evidence}));
 for(const invalid of [{...evidence,allowedMonths:[3,6]}, {...evidence,accountId:'acct_wrong'}, {...evidence,verifiedAt:'2020-01-01'}, {...evidence,source:'assumed'}]){
   await assert.rejects(createEvo360SandboxSdkRuntime({...opts,verifiedMsi3:invalid}),/not verified/);
 }
 await assert.rejects(createEvo360SandboxSdkRuntime({...opts,StripeClient:StripeGood,verifiedMsi3:evidence}),/not verified/);
});
