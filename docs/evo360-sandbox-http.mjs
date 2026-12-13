// Reusable HTTP boundary; no route is deployed by this candidate.
// Instantiate only around the previously verified Sandbox SDK runtime.
export function createEvo360SandboxHttp({mode,appOrigin,router}){
  const origin=new URL(appOrigin);
  const loopback=['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
  if(mode!=='isolated-test'||(!loopback&&origin.protocol!=='https:')||origin.username||origin.password||
    origin.href!==origin.origin+'/'||['aula.proyectocompas.app','eco.proyectocompas.app','proyectocompas.app'].includes(origin.hostname)||
    typeof router?.checkout!=='function'||typeof router?.webhook!=='function')throw Error('Sandbox origin and router required');
  const reply=(status,code)=>new Response(JSON.stringify({code}),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
  return async function handle(req){
    const url=new URL(req.url);
    if(url.origin!==origin.origin||url.search||url.hash)return reply(404,'unknown_sandbox_route');
    if(req.method!=='POST')return reply(405,'method_not_allowed');
    if(url.pathname==='/api/evo360-sandbox/webhook')return router.webhook(req);
    if(url.pathname==='/api/evo360-sandbox/checkout'){
      if(req.headers.get('origin')!==origin.origin||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))
        return reply(403,'same_origin_required');
      const length=Number(req.headers.get('content-length')||0);
      if(length>4096)return reply(413,'payload_too_large');
      const reader=req.body?.getReader();
      if(!reader)return reply(400,'invalid_body');
      const parts=[];let total=0;
      try{
        for(;;){const {done,value}=await reader.read();if(done)break;
          total+=value.length;if(total>4096){await reader.cancel();return reply(413,'payload_too_large');}
          parts.push(value);
        }
      }catch{return reply(400,'invalid_body');}
      const bytes=new Uint8Array(total);let at=0;
      for(const part of parts){bytes.set(part,at);at+=part.length;}
      return router.checkout(new Request(req.url,{method:'POST',headers:req.headers,body:bytes}));
    }
    return reply(404,'unknown_sandbox_route');
  };
}
