(function(root,build){
  const api=build();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Evo360Checkout=api;
})(globalThis,function(){
  'use strict';
  const termsVersion='evo360-sandbox-2026-12-13';
  const statuses=new Set(['not_started','pending','confirmed','revoked','existing_access','unavailable']);
  function enabled(env=globalThis){
    try {
      const loc=env.location, base=new URL(env.SUPABASE_CONFIG?.url);
      return env.__COMPAS_EVO360_CHECKOUT_RUNTIME__==='isolated-test' &&
        env.__COMPAS_EVO360_REVIEW_RUNTIME__==='staging' &&
        ['localhost','127.0.0.1','[::1]'].includes(loc.hostname) &&
        base.origin===loc.origin && !base.username && !base.password;
    } catch { return false; }
  }
  const select=(plans,id)=>plans.find(p=>p.id===id);
  function requestFor(plan,accepted){
    if(!plan||accepted!==true)throw Error('Consent required');
    return {productId:plan.productId,offer:plan.id==='implementa'?'cash':'one_time',termsVersion,accept:true};
  }
  function checkoutUrl(data){
    if(data?.code!=='test_checkout_ready'||typeof data.checkoutUrl!=='string')throw Error('Invalid checkout response');
    const url=new URL(data.checkoutUrl);
    if(url.origin!=='https://checkout.stripe.com'||url.username||url.password||!/^\/c\/pay\/cs_test_[A-Za-z0-9]+$/.test(url.pathname))throw Error('Not a Stripe test checkout');
    return url.href;
  }
  const labels=Object.freeze({
    not_started:'Sin compra de prueba',
    pending:'Pago aún no confirmado',
    confirmed:'Pago de prueba confirmado',
    revoked:'Compra de prueba reembolsada',
    existing_access:'Ya existe un acceso a este paquete',
    unavailable:'No pudimos verificar esta compra'
  });
  function statusText(record){
    if(!record||!statuses.has(record.payment))return labels.unavailable;
    if(record.payment!=='confirmed')return labels[record.payment];
    if(record.access==='training')return labels.confirmed+' · formación disponible';
    if(record.access==='review')return labels.confirmed+' · repaso disponible';
    if(record.access==='mixed')return labels.confirmed+' · revisa tus cursos disponibles';
    return labels.confirmed+' · acceso pendiente de verificación';
  }
  function catalogLink(id=''){
    if(!enabled())return '';
    if(id&&!['organiza','implementa','dirige'].includes(id))return '';
    return '<a class="evo360-button evo360-login" href="#checkout'+(id?'/'+id:'')+'">Inscripción de prueba</a>';
  }
  function render(container,{plans,planId,session,actor,active,status,post,onNavigate,onRefresh}){
    const plan=select(plans,planId);
    // Known constant plans only; never print identifiers or errors from the provider.
    container.innerHTML='';
    const doc=container.ownerDocument;
    const el=(tag,content,parent,attrs={})=>{
      const n=doc.createElement(tag);
      n.textContent=content;
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
      parent.append(n);return n;
    };
    const section=el('section','',container,{class:'evo360-landing evo-private-catalog','data-evo-checkout':''});
    el('h1','Inscripción EVO 360 · Entorno de prueba',section,{class:'page-title'});
    const msiPreview=enabled()&&globalThis.__COMPAS_EVO360_MSI3_PREVIEW__==='test-only';
    el('p',msiPreview?'No se realizan cobros reales. En EVO Implementa Stripe puede ofrecer 3 meses sin intereses con tarjeta elegible; el importe total no cambia.':'No se realizan cobros reales. Los pagos en parcialidades todavía no están disponibles en esta prueba.',section);
    const money=p=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(p.cashPrice??p.price)+' · '+p.courseIds.length+' especialidad(es)';
    if(!plan){
      const links=el('div','',section,{class:'evo360-grid'});
      for(const p of plans){
        const card=el('article','',links,{class:'evo360-plan'});
        el('h2',p.name,card);
        el('p',money(p),card);
        el('a','Consultar prueba',card,{href:'#checkout/'+p.id,class:'btn btn-secondary'});
        const text=el('p','Consultando estado…',card,{role:'status'});
        Promise.resolve().then(()=>status(p.productId)).then(record=>{
          if(container.isConnected&&active())text.textContent=statusText(record);
        },()=>{if(container.isConnected&&active())text.textContent=labels.unavailable;});
      }
      return;
    }
    el('a','Cambiar de paquete',section,{href:'#checkout',class:'btn btn-secondary'});
    const detail=el('article','',section,{class:'evo360-plan'});
    el('h2',plan.name+(msiPreview&&plan.id==='implementa'?' · precio total':' · pago único'),detail);
    el('p',money(plan),detail);
    const feedback=el('p','Consultando estado de tu compra…',detail,{role:'status','aria-live':'polite','data-evo-checkout-status':''});
    const form=el('form','',detail);
    const label=el('label','',form);
    const consent=el('input','',label,{type:'checkbox',required:'',name:'consent'});
    label.append(doc.createTextNode(' Acepto iniciar una compra ficticia de este paquete. Entiendo que no es un contrato ni un cobro real, y que el acceso depende de la confirmación del servidor.'));
    const submit=el('button','Continuar a Stripe de prueba',form,{type:'submit',class:'btn btn-primary',disabled:''});
    const refresh=el('button','Actualizar estado',detail,{type:'button',class:'btn btn-secondary'});
    const courses=el('a','Ir a Mis cursos',detail,{href:'#courses',class:'btn btn-secondary'});
    courses.hidden=true; form.hidden=true;
    let busy=false,checking=false,version=0,current=null;
    const live=()=>container.isConnected&&active();
    function setRecord(record){
      current=record;feedback.textContent=statusText(record);
      form.hidden=!['not_started','pending'].includes(record?.payment);
      courses.hidden=!(record?.payment==='confirmed'&&['training','review','mixed'].includes(record.access));
      submit.disabled=busy||checking||!consent.checked;
    }
    async function check(){
      const request=++version;
      checking=true;refresh.disabled=true;submit.disabled=true;
      try {
        const data=await status(plan.productId);
        if(live()&&request===version)setRecord(data);
      } catch {if(live()&&request===version)setRecord(null);}
      finally{if(live()&&request===version){checking=false;refresh.disabled=false;submit.disabled=busy||!consent.checked;}}
    }
    consent.addEventListener('change',()=>{submit.disabled=busy||checking||!consent.checked;});
    refresh.addEventListener('click',()=>check());
    courses.addEventListener('click',event=>{event.preventDefault();onRefresh();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(busy||checking||!consent.checked||!live()||!['not_started','pending'].includes(current?.payment))return;
      busy=true;++version;submit.disabled=true;refresh.disabled=true;
      feedback.textContent='Creando una sesión de pago de prueba…';
      try {
        const token=await session();
        if(!live()||token?.user?.id!==actor||typeof token.access_token!=='string')throw Error('Session changed');
        const response=await post(requestFor(plan,true),token.access_token);
        if(!live())return;
        const target=checkoutUrl(response);
        onNavigate(target);
      }catch{
        if(live())feedback.textContent='No pudimos abrir el pago de prueba. Actualiza el estado antes de reintentar. Si la sesión venció, consulta al equipo de pruebas.';
      }finally{
        if(live()) {busy=false;refresh.disabled=false;submit.disabled=true;consent.checked=false;}
      }
    });
    return check();
  }
  return {enabled,requestFor,checkoutUrl,statusText,select,catalogLink,render};
});
