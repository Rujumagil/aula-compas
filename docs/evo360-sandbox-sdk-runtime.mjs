// Actual server SDK adapter, not a public endpoint and not activated by this PR.
// Configure only in separate sandbox infrastructure. Never provide production
// Supabase URLs or Stripe live credentials. Secrets must come from vault.
import {createEvo360SandboxRouter} from './evo360-sandbox-router.mjs';
export async function createEvo360SandboxSdkRuntime({
 mode, StripeClient, createSupabaseClient, stripeTestKey, webhookTestSecret,
 expectedSandboxAccount, sandboxSupabaseUrl, expectedSandboxDbHost,
 sandboxAnonKey, sandboxServiceKey, successUrl, cancelUrl, verifiedMsi3
}){
 if(mode!=='isolated-test'||typeof StripeClient!=='function'||typeof createSupabaseClient!=='function'||
 !/^(sk|rk)_test_/.test(stripeTestKey||'')||!/^whsec_/.test(webhookTestSecret||'')||!/^acct_[A-Za-z0-9]+$/.test(expectedSandboxAccount||'')||
 !sandboxAnonKey||!sandboxServiceKey||sandboxAnonKey===sandboxServiceKey)throw Error('Sandbox-only secret bindings required');
 const dbUrl=new URL(sandboxSupabaseUrl);
 if(dbUrl.protocol!=='https:'||dbUrl.host!==expectedSandboxDbHost||dbUrl.username||dbUrl.password||dbUrl.pathname!=='/'||
 dbUrl.hostname==='qwxydjotwhniahaovrff.supabase.co')throw Error('Isolated database must be explicitly pinned, not Compás production');
 const stripe=new StripeClient(stripeTestKey,{maxNetworkRetries:2,timeout:15000});
 const account=await stripe.accounts.retrieve();
 if(account?.id!==expectedSandboxAccount)throw Error('Stripe sandbox account does not match authorized account');
 // No runtime assumes that enabling installments limits the plan to 3 months.
 // An operator must verify this exact Sandbox account in the Dashboard first.
 let msi3Enabled=false;
 if(verifiedMsi3!==undefined){
   const checked=Date.parse(verifiedMsi3?.verifiedAt||'');
   if(account.country!=='MX'||verifiedMsi3.accountId!==expectedSandboxAccount||
     verifiedMsi3.source!=='verified_sandbox_dashboard'||verifiedMsi3.currency!=='MXN'||
     !Array.isArray(verifiedMsi3.allowedMonths)||verifiedMsi3.allowedMonths.length!==1||verifiedMsi3.allowedMonths[0]!==3||
     !Number.isFinite(checked)||checked>Date.now()||Date.now()-checked>86400000)
     throw Error('Three-month Sandbox settings are not verified');
   msi3Enabled=true;
 }
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const service=createSupabaseClient(dbUrl.origin,sandboxServiceKey,options);
 async function rpc(client,name,payload){const {data,error}=await client.rpc(name,payload);if(error)throw Error('RPC failed');return data}
 const authStart=async(bearer,payload)=>{
  // Validate the access token with Auth; never call student SQL with service key.
  const token=bearer.slice(7);if(!token)throw Error('Missing token');
  const scoped=createSupabaseClient(dbUrl.origin,sandboxAnonKey,{...options,global:{headers:{Authorization:bearer}}});
  const {data,error}=await scoped.auth.getUser(token);
  if(error||!data?.user?.id)throw Error('Invalid session');
  return rpc(scoped,'academy_evo360_start_test_checkout',payload);
 };
 return createEvo360SandboxRouter({mode,checkoutApi:{
   createSession:(p,o)=>stripe.checkout.sessions.create(p,o),
   retrieveSession:id=>stripe.checkout.sessions.retrieve(id),
   retrieveIntent:id=>stripe.paymentIntents.retrieve(id),
   retrieveCharge:id=>stripe.charges.retrieve(id)
 },verifyEvent:(raw,sig)=>stripe.webhooks.constructEventAsync(raw,sig,webhookTestSecret,300),
 authStart,serviceRpc:(name,payload)=>rpc(service,name,payload),successUrl,cancelUrl,msi3Enabled});
}
