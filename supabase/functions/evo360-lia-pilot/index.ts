import { buildGeminiRequest, createHandler } from './core.mjs';

const env = (key: string) => Deno.env.get(key) ?? '';
const project = env('SUPABASE_URL').replace(/\/$/, '');
const secret = env('SUPABASE_SERVICE_ROLE_KEY');
const gemini = env('GEMINI_API_KEY');
const model = env('EVO360_LIA_PILOT_MODEL');
const reviewConfigured = Boolean(project && secret && gemini && /^gemini-[a-z0-9.-]{1,55}$/.test(model));
const configured = env('EVO360_LIA_PILOT_ENABLED') === 'true' && reviewConfigured;

Deno.serve(createHandler({
  configured, reviewConfigured,
  async authenticate(authorization: string) {
    if (!project || !secret) return null;
    const r = await fetch(project+'/auth/v1/user',{
      headers:{apikey:secret,authorization},signal:AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const u = await r.json();
    if (u.role!=='authenticated' || u.is_anonymous || !u.email_confirmed_at || typeof u.id!=='string') return null;
    return {id:u.id};
  },
  async reserve(userId: string, action: string) {
    const r=await fetch(project+'/rest/v1/rpc/academy_reserve_lia_pilot',{
      method:'POST', headers:{apikey:secret,authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify({p_user:userId,p_action:action}),signal:AbortSignal.timeout(5000),
    });
    if(!r.ok)throw new Error('ledger');
    return r.json();
  },
  async generate(args: {instruction:string;keys:string[];brief:Record<string,string>}) {
    const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent';
    const r=await fetch(url,{
      method:'POST', headers:{'x-goog-api-key':gemini,'Content-Type':'application/json'},
      body:JSON.stringify(buildGeminiRequest(args)),signal:AbortSignal.timeout(12000),
    });
    if(!r.ok)throw new Error('provider');
    const d=await r.json();
    const candidate=d.candidates?.[0];
    if(candidate?.finishReason!=='STOP')throw new Error('provider_finish');
    return JSON.parse((candidate.content?.parts??[]).filter((p:{thought?:boolean})=>!p.thought)
      .map((p:{text?:string})=>p.text??'').join(''));
  },
}));
