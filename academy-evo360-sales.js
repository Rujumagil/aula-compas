(function(root,build){
  const sales=build();
  if(typeof module==='object'&&module.exports)module.exports=sales;
  else root.Evo360Sales=sales;
})(globalThis,function(){
  'use strict';
  const CONTACT='https://wa.me/5213336646803';
  const pricing=typeof module==='object'&&module.exports?require('./academy-evo360-plans.js'):globalThis.Evo360Plans;
  const topics={
    method:{answer:'Compás EVO 360 es una academia para dueños de negocio. Aprendes, preparas el encargo con ANDY, practicas con un especialista y aplicas el resultado a tu propio proyecto.',next:'¿Qué quieres mejorar primero: atraer consultas, dar seguimiento o medir resultados?'},
    course:{answer:'El piloto es «Posiciona tu marca con LIA»: trabajas una oferta para tu página, comparas dos mensajes y defines cómo medir las consultas. El temario de las otras diez especialidades se distribuye en Implementa y Dirige; el equipo confirma acceso y grabaciones antes de inscribirte.',next:'¿Te interesa empezar por atraer consultas o ya recibes y quieres darles seguimiento?'},
    plans:{answer:'EVO Organiza incluye LIA y orientación de ANDY. EVO Implementa suma FARO, ADRE, NORA y MARA. EVO Dirige suma IVO, CLARA, ALMA, LUPA, VERA y el curso de ANDY. El acceso al curso no activa el agente en vivo.',next:'¿Ya tienes un proceso definido o quieres armarlo desde cero?'},
    price:{answer:pricing?.summary()||'Consulta con el equipo los precios y la disponibilidad de lanzamiento.',contact:true,seePlans:true},
    agents:{answer:'ANDY coordina tu recorrido. ADRE es el especialista comercial: te orienta antes de inscribirte. LIA trabaja posicionamiento, ALMA contenido, FARO prospección, NORA seguimiento, MARA cierre, IVO entregas, CLARA cobranza, LUPA analítica y VERA calidad. El acceso depende de la especialidad o paquete.',next:'¿Quieres saber qué agente te conviene según tu objetivo?'},
    website:{answer:'La propuesta para alumnos incluye el diseño de una página para aplicar lo aprendido. El alojamiento corre por cuenta del negocio; el dominio, si hace falta uno nuevo, se cotiza por separado. El equipo te puede confirmar el alcance antes de inscribirte.',contact:true},
    access:{answer:'Si ya tienes cuenta, usa «Ingresar» arriba. Si quieres conocer cupos, fechas o cómo entrar al piloto de LIA, el equipo comercial te puede orientar. No te inscribo ni tomo pagos desde este chat.',contact:true,login:true},
    safety:{answer:'Practicar con un agente no lo conecta a tus sistemas ni lo autoriza a publicar o enviar mensajes. Tú decides qué usar de lo que prepares.',next:'¿Te interesa un curso para aprender primero o quieres consultar las opciones de implementación con el equipo?'},
    contact:{answer:'Puedo abrir el WhatsApp oficial con un mensaje corto sobre EVO 360. Tú puedes editarlo o descartarlo; aquí no se envía nada automáticamente.',contact:true},
    attract:{answer:'Yo empezaría con LIA. Te ayuda a afinar una oferta, comparar dos mensajes para tu página y medir si llegan consultas. Es el primer curso piloto.',contact:true,label:'atraer más consultas con LIA'},
    prospect:{answer:'FARO te enseña a identificar prospectos con evidencia y preparar el traspaso a ADRE. El curso se incluye en Implementa y Dirige.',contact:true,label:'encontrar prospectos con FARO'},
    follow:{answer:'NORA es la especialidad indicada si ya te llegan prospectos y lo difícil es darles seguimiento. Está en Implementa y Dirige. El equipo confirma el acceso y qué materiales están disponibles.',contact:true,label:'dar seguimiento a mis prospectos con NORA'},
    measure:{answer:'LUPA es la especialidad de Dirige para medir cuál parte de tu recorrido conviene revisar. FARO, en cambio, ayuda a prospectar y documentar candidatos.',contact:true,label:'medir qué funciona con LUPA'},
    organize:{answer:'Por lo que me cuentas, te orientaría a EVO Organiza. Empiezas por tu oferta, un primer proceso y un indicador. LIA es el piloto para trabajar la parte de marketing.',contact:true,label:'conocer EVO Organiza'},
    implement:{answer:'Si ya tienes un proceso claro, miraría EVO Implementa. La diferencia es trabajar un flujo que puedas poner en marcha y medir. El equipo puede confirmar qué incluye en tu caso.',contact:true,label:'conocer EVO Implementa'},
    lead:{answer:'Si ya coordinas más de un área y necesitas ordenar responsables, indicadores y siguientes pasos, miraría EVO Dirige. El equipo puede confirmar si es el alcance que necesitas.',contact:true,label:'conocer EVO Dirige'},
    recommend:{answer:'Depende de dónde está el problema hoy. Si faltan consultas, miraría LIA; si llegan y se pierden, NORA; si ya haces varias cosas y no sabes qué sirve, LUPA.',next:'¿Cuál de esos tres se parece más a lo que estás viviendo?'},
    unknown:{answer:'Puedo orientarte sobre Compás EVO 360, sus cursos, paquetes y agentes. Si buscas una fecha, un precio exacto o algo que no aparece aquí, mejor lo confirmamos con el equipo.',contact:true},
    personal:{answer:'Para cuidar tus datos, no escribas teléfonos, correos ni información de clientes aquí. Puedes preguntar sin esos datos o abrir el canal comercial si tú lo decides.',contact:true}
  };
  const normal=s=>typeof s==='string'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim():'';
  const personal=s=>/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\d\s().-]{7,}\d)/i.test(s);
  function classify(question){
    if(personal(question))return 'personal';
    const q=normal(question).slice(0,450);
    if(!q)return 'unknown';
    for(const [key,regex] of [
      ['price',/\b(precio|precios|costo|cuesta|tarifa|inversion|descuento|descuentos|pagos?|pagar|contado|mensualidades?|cuotas?|parcialidades?|plazos?|presupuesto)\b/],
      ['website',/\b(hosting|alojamiento|dominio|pagina web|sitio web|pagina gratis|pagina incluida)\b/],
      ['access',/\b(inscrib|inscripcion|inscribirme|acceso|ingresar|entrar|cupos?|fechas?|cuando empieza|iniciar sesion)\b/],
      ['contact',/\b(whatsapp|contactar|contacto|asesor|persona|hablar con alguien)\b/],
      ['safety',/\b(publica|publican|publicar|automatico|automatiza|conecta|conectan|envia|envian)\b/],
      ['prospect',/\b(faro|prospectar|prospeccion)\b/],
      ['follow',/\b(nora|dar seguimiento|no les doy seguimiento|pierdo prospectos|pierden los prospectos|se me van los clientes)\b/],
      ['measure',/\b(lupa|mido|medir|metricas|analitica|indicadores|que funciona|que esta funcionando)\b/],
      ['attract',/\b(lia|atraer|marketing|captacion|conseguir clientes|mas consultas)\b/],
      ['organize',/\b(desde cero|soy nuevo|estoy empezando|evo organiza|ordenar mi negocio)\b/],
      ['implement',/\b(evo implementa|ya tengo un proceso|poner en marcha)\b/],
      ['lead',/\b(evo dirige|varias areas|coordinar mi equipo)\b/],
      ['plans',/\b(paquetes?|planes?|diferencia|incluye)\b/],
      ['agents',/\b(andy|adre|agente|agentes|clara|mara|delivery)\b/],
      ['course',/\b(cursos?|especialidad|especialidades|temario|lecciones?)\b/],
      ['method',/\b(metodo|que es|como funciona|como se aprende|de que trata)\b/],
      ['recommend',/\b(empiezo|empezar|recomiendas|ruta|por donde|conviene)\b/]
    ])if(regex.test(q))return key;
    return 'unknown';
  }
  function answer(question,selected){
    if(personal(question))return {key:'personal',...topics.personal};
    const key=Object.prototype.hasOwnProperty.call(topics,selected)?selected:classify(question);
    return {key,...topics[key]};
  }

  const goals={
    attract:{label:'Atraer más consultas',reply:'Empecemos por afinar tu oferta y medir las consultas.'},
    follow:{label:'Dar seguimiento a prospectos',reply:'Conviene ordenar a quién seguir y cuál es el siguiente paso. NORA todavía está en preparación.'},
    measure:{label:'Medir qué funciona',reply:'Empecemos por un indicador que puedas usar para decidir. FARO sigue en preparación.'}
  };
  const stages={
    organize:{label:'Estoy empezando',plan:'organiza',why:'te ayuda a ordenar la oferta y definir tu primer proceso'},
    implement:{label:'Ya tengo un proceso',plan:'implementa',why:'te ayuda a poner ese flujo en marcha y medirlo'},
    lead:{label:'Coordino varias áreas',plan:'dirige',why:'está pensado para coordinar prioridades e indicadores entre áreas'}
  };
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)?obj[key]:null;
  const findPlan=id=>pricing?.plans.find(p=>p.id===id);
  const stateFor=plan=>({plan:findPlan(plan)?.id||null,payment:null,goal:null,stage:null});
  const goalPrompt='¿Qué quieres mejorar primero: atraer consultas, dar seguimiento o medir resultados?';
  const stagePrompt='¿Estás empezando, ya tienes un proceso o coordinas varias áreas?';
  function respond(state,question,selected){
    const result=answer(question,selected);
    const next={...state};
    if(result.key==='personal')return {state:next,result};
    const q=normal(question);
    const named=pricing?.plans.filter(p=>new RegExp('\\bevo '+p.id+'\\b').test(q)||q===p.id)||[];
    const plan=named.length===1?named[0]:null;
    if(plan&&plan.id!==state.plan){
      next.plan=plan.id;
      next.payment=null;
    }
    if(result.key==='price'){
      const cash=/\bcontado\b/.test(q);
      const installments=/\b(tres pagos|3 pagos|tres plazos|3 plazos|mensualidades?|cuotas?|parcialidades?)\b/.test(q);
      if(next.plan==='implementa'&&cash!==installments)next.payment=cash?'contado':'mensualidades';
      const chosen=findPlan(next.plan);
      if(chosen){
        const options=pricing.paymentOptions(chosen);
        result.answer=chosen.name+': '+(options
          ?options.cash+' de contado (ahorras '+options.savings+') o '+options.total+' en 3 pagos mensuales: '+options.monthly
          :pricing.money(chosen.price)+' en pago único')+'. Incluye '+pricing.duration+' días de acceso, sin renovación automática. No se cobra en esta ventana.';
      }
      return {state:next,result};
    }
    const goal=own(goals,result.key);
    const stage=!plan?own(stages,result.key):null;
    if(goal){
      next.goal=result.key;
      result.answer=goal.reply;
      result.next=next.stage?'':stagePrompt;
    }
    if(stage){
      next.stage=result.key;
      result.answer='Te recomiendo '+findPlan(stage.plan).name+': '+stage.why+'. El equipo confirma la disponibilidad de contenidos y asesoría antes de inscribirte.';
      result.next=next.goal?'':goalPrompt;
      result.contact=true;
    }
    return {state:next,result};
  }
  function contactFor(result,state=stateFor()){
    const plan=findPlan(state.plan)||findPlan(own(stages,state.stage)?.plan);
    const goal=own(goals,state.goal)?.label;
    const intent=plan?.id==='implementa'&&['contado','mensualidades'].includes(state.payment)?state.payment:null;
    const label=plan?'conocer '+plan.name:result?.label||'conocer cursos, paquetes y disponibilidad de Compás EVO 360';
    const message='Hola, llegué desde Compás EVO 360. Me interesa '+label+'.'+
      (intent?' Quiero información sobre '+(intent==='contado'?'el pago de contado':'los tres pagos mensuales')+'.':'')+
      (goal?' Mi objetivo: '+goal+'.':'')+' ¿Me pueden orientar?';
    return CONTACT+'?text='+encodeURIComponent(message);
  }
  const greeting='Hola, soy ADRE, la agente de ventas de Compás EVO 360. Puedo responder tus dudas o ayudarte a elegir un plan.';
  function markup(){
    return`<dialog class="evo360-sales-dialog" id="conversar" aria-labelledby="evo360-sales-title">
      <div class="evo360-sales-frame">
        <header class="evo360-sales-header">
          <div><span class="evo360-label" data-sales-mode>Asistente de ventas · Demostración guiada 24/7</span><h2 id="evo360-sales-title" tabindex="-1">Habla con ADRE</h2></div>
          <button class="evo360-button evo360-login" type="button" data-sales-close aria-label="Cerrar ventana de ventas">Cerrar</button>
        </header>
        <p class="evo360-sales-context" data-sales-context></p>
        <div class="evo360-sales-log" role="log" aria-label="Conversación con ADRE" tabindex="0"></div>
        <div class="evo360-sales-bottom">
          <div class="evo360-sales-chips" aria-label="Respuestas y preguntas sugeridas"></div>
          <form class="evo360-sales-form"><label for="evo360-sales-question">Tu mensaje</label>
          <div><input id="evo360-sales-question" name="question" maxlength="350" autocomplete="off" required placeholder="Ej. ¿Puedo pagar en tres plazos?"><button class="evo360-button evo360-primary" type="submit">Enviar</button></div></form>
          <p class="evo360-sales-note">No escribas datos personales. El chat no envía mensajes a terceros.</p>
          <div class="evo360-sales-cta" hidden><a data-sales-contact class="evo360-button evo360-login" href="${CONTACT}" target="_blank" rel="noopener noreferrer">Continuar con el equipo por WhatsApp</a><small>Solo se prepara un mensaje breve. Tú decides si lo envías.</small></div>
        </div>
      </div>
    </dialog>`;
  }
  function mount(root){
    const dialog=root.querySelector('.evo360-sales-dialog');if(!dialog)return;
    const title=dialog.querySelector('h2'), log=dialog.querySelector('[role=log]'), form=dialog.querySelector('form'), input=dialog.querySelector('input');
    const suggestions=dialog.querySelector('.evo360-sales-chips'), context=dialog.querySelector('[data-sales-context]');
    const cta=dialog.querySelector('.evo360-sales-cta'), contact=cta.querySelector('[data-sales-contact]');
    let state=stateFor(), opener, entry, last;
    function add(who,text){
      const el=document.createElement('div');
      el.className='evo360-sales-turn'+(who==='Tú'?' is-visitor':'');
      const tag=document.createElement('strong'),content=document.createElement('p');
      tag.textContent=who;content.textContent=text;el.append(tag,content);log.append(el);
      if(log.children.length>24)log.firstElementChild.remove();
      log.scrollTop=log.scrollHeight;
    }
    function render(){
      const plan=findPlan(state.plan);
      context.textContent=plan?'Estás consultando '+plan.name:'Orientación para elegir un plan';
      cta.hidden=!last?.contact;
      if(last?.contact)contact.href=contactFor(last,state);
      const choices=!state.goal?Object.entries(goals).map(([k,v])=>[k,v.label]):
        !state.stage?Object.entries(stages).map(([k,v])=>[k,v.label]):[];
      const list=[...choices,['price','¿Cuánto cuesta?'],['course','¿Qué está disponible?'],['contact','Hablar con el equipo']];
      if(suggestions.dataset.stage===list[0][0])return;
      const focusWasHere=suggestions.contains(document.activeElement);
      suggestions.dataset.stage=list[0][0];
      suggestions.replaceChildren(...list.map(([id,label])=>{
        const b=document.createElement('button');b.type='button';b.dataset.salesChip=id;b.textContent=label;
        b.addEventListener('click',()=>send(label,id));return b;
      }));
      if(focusWasHere)title.focus({preventScroll:true});
    }
    function send(question,key){
      const text=question.trim().slice(0,350);if(!text)return;
      const privateInput=personal(text);
      add('Tú',privateInput?'[Pregunta con datos personales omitida]':text);
      const response=respond(state,text,key);
      state=response.state;last=response.result;
      const continuation=!privateInput&&!last.next&&(last.key==='price'||last.key==='course')
        ?(!state.goal?goalPrompt:!state.stage?stagePrompt:''):'';
      add('ADRE',[last.answer,last.next,continuation].filter(Boolean).join(' '));
      input.value='';render();log.scrollTop=log.scrollHeight;
    }
    function open(el,planId){
      if(typeof dialog.showModal!=='function')return;
      opener=el||document.activeElement;
      const newEntry=findPlan(planId)?.id||null;
      if(entry!==newEntry){
        entry=newEntry;state=stateFor(entry);last=null;log.replaceChildren();input.value='';
        const plan=findPlan(entry);
        add('ADRE',greeting+(plan?' Vienes de '+plan.name+'.':'')+' '+goalPrompt);
      }
      render();
      if(!dialog.open)dialog.showModal();
      title.focus({preventScroll:true});log.scrollTop=log.scrollHeight;
    }
    dialog.querySelector('[data-sales-close]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus({preventScroll:true});});
    form.addEventListener('submit',event=>{event.preventDefault();send(input.value);});
    root.querySelectorAll('[data-sales-open]').forEach(el=>el.addEventListener('click',event=>{
      event.preventDefault();open(el,el.dataset.salesOpen);
    }));
    return {open};
  }
  return {answer,classify,contactFor,markup,mount,stateFor,respond};
});
