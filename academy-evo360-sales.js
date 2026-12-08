(function(root,build){
  const sales=build();
  if(typeof module==='object'&&module.exports)module.exports=sales;
  else root.Evo360Sales=sales;
})(globalThis,function(){
  'use strict';
  const CONTACT='https://wa.me/5213336646803';
  const pricing=typeof module==='object'&&module.exports?require('./academy-evo360-plans.js'):globalThis.Evo360Plans;
  const chips=[
    ['course','¿Qué cursos hay?'],['plans','¿Qué incluye cada paquete?'],['recommend','¿Por dónde empiezo?'],['price','¿Cuánto cuesta?']
  ];
  const topics={
    method:{answer:'Compás EVO 360 es una academia para dueños de negocio. Aprendes, preparas el encargo con ANDY, practicas con un especialista y aplicas el resultado a tu propio proyecto.',next:'¿Qué quieres mejorar primero: atraer consultas, dar seguimiento o medir resultados?'},
    course:{answer:'El piloto es «Posiciona tu marca con LIA»: trabajas una oferta para tu página, comparas dos mensajes y defines cómo medir las consultas. NORA (seguimiento) y FARO (medición) son las dos especialidades propuestas que siguen en preparación.',next:'¿Te interesa empezar por atraer consultas o ya recibes y quieres darles seguimiento?'},
    plans:{answer:'EVO Organiza te ayuda a ordenar tu oferta y un primer proceso. EVO Implementa añade práctica para poner un flujo en marcha y medirlo. EVO Dirige se enfoca en coordinar varias áreas con ANDY. Marketing está previsto en las tres rutas.',next:'¿Ya tienes un proceso definido o quieres armarlo desde cero?'},
    price:{answer:pricing?.summary()||'Consulta con el equipo los precios y la disponibilidad de lanzamiento.',contact:true,seePlans:true},
    agents:{answer:'ANDY coordina tu recorrido. ADRE es el especialista comercial: te orienta antes de inscribirte. LIA trabaja marketing, CLARA operación, NORA seguimiento, FARO medición, MARA cierre y DELIVERY implementación. El acceso depende de la especialidad o paquete.',next:'¿Quieres saber qué agente te conviene según tu objetivo?'},
    website:{answer:'La propuesta para alumnos incluye el diseño de una página para aplicar lo aprendido. El alojamiento corre por cuenta del negocio; el dominio, si hace falta uno nuevo, se cotiza por separado. El equipo te puede confirmar el alcance antes de inscribirte.',contact:true},
    access:{answer:'Si ya tienes cuenta, usa «Ingresar» arriba. Si quieres conocer cupos, fechas o cómo entrar al piloto de LIA, el equipo comercial te puede orientar. No te inscribo ni tomo pagos desde este chat.',contact:true,login:true},
    safety:{answer:'Practicar con un agente no lo conecta a tus sistemas ni lo autoriza a publicar o enviar mensajes. Tú decides qué usar de lo que prepares.',next:'¿Te interesa un curso para aprender primero o quieres consultar las opciones de implementación con el equipo?'},
    contact:{answer:'Puedo abrir el WhatsApp oficial con un mensaje corto sobre EVO 360. Tú puedes editarlo o descartarlo; aquí no se envía nada automáticamente.',contact:true},
    attract:{answer:'Yo empezaría con LIA. Te ayuda a afinar una oferta, comparar dos mensajes para tu página y medir si llegan consultas. Es el primer curso piloto.',contact:true,label:'atraer más consultas con LIA'},
    follow:{answer:'NORA es la especialidad indicada si ya te llegan prospectos y lo difícil es darles seguimiento. Está en preparación; mientras tanto, el equipo puede orientarte sobre tu primer paso.',contact:true,label:'dar seguimiento a mis prospectos con NORA'},
    measure:{answer:'FARO es la especialidad indicada si ya tienes actividad y quieres saber de dónde salen las consultas. Está en preparación; el primer paso es definir qué resultado quieres medir.',contact:true,label:'medir qué funciona con FARO'},
    organize:{answer:'Por lo que me cuentas, te orientaría a EVO Organiza. Empiezas por tu oferta, un primer proceso y un indicador. LIA es el piloto para trabajar la parte de marketing.',contact:true,label:'conocer EVO Organiza'},
    implement:{answer:'Si ya tienes un proceso claro, miraría EVO Implementa. La diferencia es trabajar un flujo que puedas poner en marcha y medir. El equipo puede confirmar qué incluye en tu caso.',contact:true,label:'conocer EVO Implementa'},
    lead:{answer:'Si ya coordinas más de un área y necesitas ordenar responsables, indicadores y siguientes pasos, miraría EVO Dirige. El equipo puede confirmar si es el alcance que necesitas.',contact:true,label:'conocer EVO Dirige'},
    recommend:{answer:'Depende de dónde está el problema hoy. Si faltan consultas, miraría LIA; si llegan y se pierden, NORA; si ya haces varias cosas y no sabes qué sirve, FARO.',next:'¿Cuál de esos tres se parece más a lo que estás viviendo?'},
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
      ['follow',/\b(nora|dar seguimiento|no les doy seguimiento|pierdo prospectos|pierden los prospectos|se me van los clientes)\b/],
      ['measure',/\b(faro|mido|medir|metricas|analitica|indicadores|que funciona|que esta funcionando)\b/],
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
  function contactFor(result){
    const label=result?.label||'conocer cursos, paquetes y disponibilidad de Compás EVO 360';
    return CONTACT+'?text='+encodeURIComponent('Hola, llegué desde la portada de Compás EVO 360. Me interesa '+label+'. ¿Me pueden orientar?');
  }
  const greeting='Hola, soy ANDY. Te presento a ADRE, nuestro agente de ventas. Pregúntale qué puedes aprender, qué incluye cada ruta o cuál te conviene.';
  function markup(){
    return `<aside class="evo360-project evo360-sales" id="conversar" aria-labelledby="evo360-sales-title">
      <span class="evo360-label" data-sales-mode>Demostración guiada</span><h2 id="evo360-sales-title" tabindex="-1">Pregunta a ADRE</h2>
      <div class="evo360-sales-log" role="log" aria-label="Conversación con ANDY y ADRE" aria-live="polite"></div>
      <div class="evo360-sales-chips" aria-label="Preguntas sugeridas">${chips.map(([k,t])=>`<button type="button" data-sales-chip="${k}">${t}</button>`).join('')}</div>
      <form class="evo360-sales-form"><label for="evo360-sales-question">Tu pregunta</label>
      <div><input id="evo360-sales-question" name="question" maxlength="350" autocomplete="off" required placeholder="Ej. Ya tengo clientes, ¿qué curso me sirve?"><button class="evo360-button evo360-primary" type="submit">Preguntar</button></div></form>
      <p class="evo360-sales-note">No escribas datos personales. El chat no envía mensajes a terceros.</p>
      <div class="evo360-sales-cta" hidden><a data-sales-contact class="evo360-button evo360-login" href="${CONTACT}" target="_blank" rel="noopener noreferrer">Continuar con el equipo por WhatsApp</a><a data-sales-prices href="#catalog/paquetes" class="evo360-secondary" hidden>Ver planes y precios</a><small>Tú decides si envías el mensaje.</small></div>
    </aside>`;
  }
  const turns=[{who:'ANDY',text:greeting}];let last=null;
  function mount(root,{getLive}={}){
    const chat=root.querySelector('.evo360-sales');if(!chat)return;
    const log=chat.querySelector('[role=log]'),form=chat.querySelector('form'),input=chat.querySelector('input');
    const cta=chat.querySelector('.evo360-sales-cta'), mode=chat.querySelector('[data-sales-mode]');
    let busy=false;
    const render=()=>{
      log.replaceChildren(...turns.map(turn=>{
        const el=document.createElement('div');el.className='evo360-sales-turn'+(turn.who==='Tú'?' is-visitor':'');
        const who=document.createElement('strong');who.textContent=turn.who;
        const p=document.createElement('p');p.textContent=turn.text;el.append(who,p);return el;
      }));
      log.scrollTop=log.scrollHeight;
      cta.hidden=!last?.contact;
      if(last?.contact)cta.querySelector('[data-sales-contact]').href=contactFor(last);
      cta.querySelector('[data-sales-prices]').hidden=!last?.seePlans;
    };
    async function send(question,key){
      if(busy)return;
      const text=typeof question==='string'?question.trim().slice(0,350):'';
      if(!text)return;
      turns.push({who:'Tú',text:personal(text)?'[Pregunta con datos personales omitida]':text});
      busy=true;
      form.querySelector('button').disabled=true;
      input.disabled=true;
      render();
      let result=answer(text,key);
      const visitorInput=normal(text);
      if(getLive&&!key&&!personal(text)&&visitorInput){
        let selected;
        try{selected=await getLive(text);}catch{}
        if(selected&&Object.prototype.hasOwnProperty.call(topics,selected)){
          mode.textContent='Piloto asistido por IA';
          result=answer(text,selected);
        }
      }
      turns.push({who:'ADRE',text:result.answer+(result.next?' '+result.next:'')});if(turns.length>15)turns.splice(1,2);
      last=result;busy=false;input.value='';input.disabled=false;form.querySelector('button').disabled=false;render();
    }
    render();
    form.addEventListener('submit',event=>{event.preventDefault();send(input.value);});
    chat.querySelectorAll('[data-sales-chip]').forEach(b=>b.addEventListener('click',()=>send(b.textContent,b.dataset.salesChip)));
  }
  return {answer,classify,contactFor,markup,mount};
});
