(function(root,make){
  const landing=make();
  if(typeof module==='object'&&module.exports){module.exports=landing;return;}
  root.Evo360PublicLanding=landing;
  let authInstalled=false;
  landing.installAuth=function(){
  if(authInstalled)return;
  const previousAuth=typeof renderAuth==='function'?renderAuth:null;
  if(!previousAuth)return;
  authInstalled=true;
  if(previousAuth)renderAuth=function evoPortalAccess(mode='login'){
    const result=previousAuth(mode);
    const story=app.querySelector('.academy-auth-story');
    if(story){
      const heading=story.querySelector('h2'),copy=story.querySelector('p');
      if(heading)heading.textContent='Tu espacio de Compás EVO 360';
      if(copy)copy.textContent='Retoma tu curso, practica con tus agentes y conserva los resultados en tu portafolio.';
      for(const link of story.querySelectorAll('a')){
        if(link.hostname==='www.proyectocompas.com')link.href='https://proyectocompas.app/';
      }
    }
    const intro=app.querySelector('.auth-card .product-kicker');
    if(intro)intro.textContent='COMPÁS EVO 360';
    const submit=app.querySelector('#auth-form button[type=submit]');
    if(mode==='login'){
      const screen=app.querySelector('.auth-screen');
      const card=screen?.querySelector('.auth-card');
      if(screen&&card&&story){
        screen.classList.add('evo360-access');
        story.innerHTML=`
          <div class="evo360-access-brand">
            <img src="brand/academy/icon-ice.svg?v=29.2.0" width="54" height="54" alt="">
            <span>Compás EVO 360</span>
          </div>
          <div class="evo360-access-story-copy">
            <h2>Tu avance, en un solo lugar.</h2>
            <p>Retoma tus cursos, practica con tus agentes y guarda lo que apliques en tu portafolio.</p>
          </div>`;
        const brand=card.querySelector('.login-brand');
        const heading=brand?.querySelector('h1');
        if(heading)heading.textContent='Ingresa a tu aula';
        const introCopy=brand?.querySelector('p');
        if(introCopy)introCopy.textContent='Continúa desde donde te quedaste.';
        brand?.querySelector('.official-lockup')?.remove();
        intro?.remove();
        brand?.insertAdjacentHTML('afterbegin',`<div class="evo360-access-mobile-brand"><img src="brand/academy/icon.svg?v=29.2.0" width="40" height="40" alt=""><span>Compás EVO 360</span></div>`);
        const toggle=card.querySelector('[data-toggle-password]');
        toggle?.addEventListener('click',()=>{
          const visible=card.querySelector('#password')?.type==='text';
          toggle.setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');
        });
        const recover=card.querySelector('[data-mode="recover"]');
        const passwordField=card.querySelector('#password')?.closest('.field');
        if(recover&&passwordField){
          recover.classList.add('evo360-access-recover');
          passwordField.append(recover);
        }
        const actions=card.querySelector('.auth-options');
        actions?.insertAdjacentHTML('beforeend','<a class="auth-link evo360-access-back" href="#catalog">Volver a la academia</a>');
      }
      if(submit)submit.textContent='Ingresar';
    }
    return result;
  };
  };
})(globalThis,function(){
  'use strict';
  const courses=[
    {name:'Posiciona tu marca con LIA',role:'Marketing · LIA',tag:'Curso piloto',theme:'pink',icon:'L',
      goal:'Convierte una visita a tu página en una oportunidad de conversación.',
      content:['Define a quién le vendes y qué puedes ofrecer.','Compara dos mensajes y elige el que mejor suene a tu marca.','Prepara tres publicaciones y mide consultas durante siete días.'],
      result:'Una oferta lista para tu página y una forma de medirla.'},
    {name:'Da seguimiento con NORA',role:'Seguimiento · NORA',tag:'Según paquete',theme:'mint',icon:'N',
      goal:'Sabe a quién dar seguimiento y qué paso dar después de cada conversación.',
      content:['Distingue contactos nuevos, interesados y oportunidades activas.','Prepara mensajes de seguimiento con un siguiente paso claro.','Organiza tus pendientes por responsable y fecha.'],
      result:'Un flujo de seguimiento que puedes aplicar en tu negocio.'},
    {name:'Mide y decide con LUPA',role:'Analítica · LUPA',tag:'Según paquete',theme:'blue',icon:'L',
      goal:'Distingue lo que genera consultas de lo que solo recibe clics.',
      content:['Establece tu punto de partida y elige qué medir.','Compara canales y registra el origen de las consultas.','Decide qué mantener, ajustar o dejar de hacer.'],
      result:'Un tablero sencillo de resultados y una decisión de mejora.'},
  ];
  const pricing=typeof module==='object'&&module.exports?require('./academy-evo360-plans.js'):globalThis.Evo360Plans;
  const stages=[
    ['Aprende','Ve el ejemplo y entiende para qué sirve el agente.'],
    ['Gestiona','Con ANDY, define el encargo y el resultado que esperas.'],
    ['Practica','Prueba, compara y corrige en el laboratorio.'],
    ['Implementa','Lleva el trabajo a tu negocio y documenta qué pasó.']
  ];
  const anchors={programs:'cursos',routes:'metodo',instructor:'agentes'};
  const contact='https://wa.me/5213336646803';
  const choices=[
    {key:'atraer',label:'Atraer más consultas',path:'LIA',description:'Empieza por una oferta clara para tu página y prueba dos mensajes.'},
    {key:'seguimiento',label:'Dar seguimiento a mis prospectos',path:'NORA',description:'Empieza ordenando tus contactos, próximos pasos y fechas de seguimiento.'},
    {key:'medir',label:'Saber qué está funcionando',path:'LUPA',description:'Empieza por un indicador y separa las consultas del resto de la actividad.'}
  ];
  function resolveGoal(key){
    const option=choices.find(goal=>goal.key===key);
    if(!option)return null;
    return {...option,href:contact+'?text='+encodeURIComponent('Hola, conocí Compás EVO 360 desde la portada de la academia. Mi objetivo es: '+option.label+'. Me interesa saber cómo empezar con '+option.path+' y consultar disponibilidad.')};
  }
  function cards(){
    return courses.map(course=>`<article class="evo360-course" data-course-card>
      <div class="evo360-course-top"><span class="evo360-avatar ${course.theme}" aria-hidden="true">${course.icon}</span><span class="evo360-status">${course.tag}</span></div>
      <span class="evo360-label">${course.role}</span><h3>${course.name}</h3><p>${course.goal}</p>
      <ul>${course.content.map(x=>`<li>${x}</li>`).join('')}</ul>
      <p class="evo360-result"><strong>Te llevas</strong><br>${course.result}</p></article>`).join('');
  }
  function markup(){
    return `<div class="evo360-landing">
      <header class="evo360-public-header">
        <div class="evo360-container evo360-head">
          <a class="evo360-logo" href="#catalog" aria-label="Compás EVO 360, inicio"><img src="brand/academy/icon.svg?v=29.2.0" alt="" width="42" height="42"><span>COMPÁS <b>EVO 360</b></span></a>
          <nav class="evo360-nav" aria-label="Navegación de la portada"><a href="#catalog/metodo">El método</a><a href="#catalog/cursos">Cursos</a><a href="#catalog/agentes">Agentes</a><a href="#catalog/paquetes">Planes y precios</a></nav>
          <a class="evo360-button evo360-login" href="#login">Ingresar</a>
        </div>
      </header>
      <main id="main-content">
        <section class="evo360-container evo360-hero" aria-labelledby="evo360-headline">
          <div class="evo360-hero-copy">
            <h1 id="evo360-headline">Aprende con agentes.<br><em>Avanza en tu propio negocio.</em></h1>
            <p>Compás EVO 360 es una academia para quienes dirigen un negocio. ANDY te ayuda a ordenar lo que quieres lograr y cada especialidad te enseña a usar un agente en un proyecto real.</p>
            <div class="evo360-hero-actions"><a class="evo360-button evo360-primary" href="#catalog/conversar" data-sales-open aria-haspopup="dialog">Hablar con ADRE</a><a class="evo360-secondary" href="#catalog/paquetes">Ver planes y precios</a></div>
            <small>Pregunta sin costo y sin crear una cuenta.</small>
          </div>
          <aside class="evo360-project evo360-sales-preview"><span class="evo360-label">Orientación comercial 24/7</span><h2>Encuentra tu plan con ADRE</h2><p>Cuéntale tu objetivo. Te guía según lo que ya tienes en marcha y, si quieres, te conecta con el equipo.</p><a class="evo360-button evo360-login" data-sales-open aria-haspopup="dialog" href="#catalog/conversar">Abrir conversación</a></aside>
        </section>
        <section class="evo360-band" id="metodo"><div class="evo360-container">
          <div class="evo360-section-head"><div><h2>Tu negocio es el proyecto del curso.</h2></div><p>En cada especialidad pasas del ejemplo a una tarea que puedes poner en práctica. El resultado se guarda en tu portafolio.</p></div>
          <div class="evo360-steps">${stages.map(([head,body],i)=>`<article><b>0${i+1}</b><h3>${head}</h3><p>${body}</p></article>`).join('')}</div>
        </div></section>
        <section class="evo360-container evo360-section" id="cursos">
          <div class="evo360-section-head"><div><h2>Tres maneras de empezar.</h2></div><p>Conoce tres de las once especialidades. Cada paquete abre una parte distinta del recorrido.</p></div>
          <div class="evo360-grid">${cards()}</div>
        </section>
        <section class="evo360-container evo360-section" id="paquetes">
          <div class="evo360-section-head"><div><h2>Planes y precios</h2></div><p>${pricing.launch2027.paidReview ? `${pricing.duration} días de formación y acceso permanente al contenido adquirido para repasar. Sin renovación automática del curso.` : `${pricing.duration} días de acceso. Sin renovación automática.`} Los tres incluyen el curso de LIA y la orientación de ANDY; su curso completo está en Dirige.</p></div>
          <div class="evo360-grid">${pricing.plans.map(p=>{
            const recommended=p.id==='implementa';
            const payment=pricing.paymentOptions(p);
            return `<article class="evo360-plan${recommended?' evo360-plan-recommended':''}" data-price-plan="${p.id}">
            ${recommended?'<span class="evo360-recommended-badge">Plan recomendado</span>':''}
            <span class="evo360-label">${p.audience}</span><h3>${p.name}</h3>
            ${payment?`<div class="evo360-price">${payment.cash}</div><small>De contado · mismo total a 3 pagos</small>
            <div class="evo360-payment-options">
              <strong>${payment.total} en 3 pagos mensuales</strong>
              <small>${payment.monthly}</small><small>${payment.availability}</small>
            </div>`:`<div class="evo360-price">${pricing.money(p.price)}</div><small>Pago único · ${pricing.duration} días${pricing.launch2027.paidReview?' de formación':''}</small>`}
            <p>${p.outcome}</p><strong>${p.courseIds.length} ${p.courseIds.length===1?'curso':'cursos'}</strong><ul>${p.features.map(x=>`<li>${x}</li>`).join('')}</ul>
            <button type="button" class="evo360-button evo360-login evo360-plan-cta" data-sales-open="${p.id}" aria-haspopup="dialog">Hablar con ADRE <span class="evo360-sr-only">sobre ${p.name}</span></button>
            ${globalThis.Evo360Checkout?.catalogLink(p.id)||''}
          </article>`;}).join('')}</div>
          <p class="evo360-pricing-note"><strong>Antes de inscribirte:</strong> el equipo confirma disponibilidad y habilita el acceso al curso de forma manual. El chat en vivo y la activación de agentes se confirman por separado. ${pricing.launch2027.studentGrowth ? 'La implementación empresarial se contrata por separado mediante el beneficio Growth. El dominio, publicidad y servicios externos no están incluidos.' : 'El diseño de la página se incluye al inscribirte; alojamiento y un dominio nuevo, si lo necesitas, van por tu cuenta.'} ADRE te orienta antes de pasar a WhatsApp. No hay cobros en la página.</p>
        </section>
        ${pricing.launch2027.studentGrowth ? `<section class="evo360-container evo360-section" id="growth-benefit"><div class="evo360-section-head"><div><h2>De aprender a operar tu negocio</h2></div><p>Beneficio opcional para alumnos de pago · lanzamiento 1 de enero de 2027.</p></div><article class="evo360-plan evo360-plan-recommended"><h3>Evolution Growth</h3><div class="evo360-price">${pricing.money(pricing.growthBenefit.monthly)} / mes</div><p>50% de descuento durante 6 meses. Desde el mes 7: ${pricing.money(pricing.growthBenefit.regularMonthly)} al mes. Contrato empresarial de 12 meses; total ${pricing.money(pricing.growthBenefit.annualTotal)}. No incluido en la colegiatura.</p><p>ANDY, hasta cinco especialistas, CRM y KPIs personalizados, sitio web estándar y configuración inicial de Facebook e Instagram con contrato anual. Activación y capacidad sujetas a confirmación del equipo.</p><a class="evo360-button evo360-login" href="${contact}?text=Hola%2C%20quiero%20consultar%20el%20beneficio%20Growth%20para%20alumnos" target="_blank" rel="noopener noreferrer">Consultar beneficio</a></article></section>` : ''}
        <section class="evo360-band" id="agentes"><div class="evo360-container evo360-agents">
          <div><h2>ANDY coordina. Tú decides.</h2><p>Son 11 agentes en el ecosistema: ANDY y 10 especialistas. ANDY te ayuda a plantear la tarea, elegir el agente adecuado y revisar el resultado.</p><p>Practicar en el laboratorio no activa un agente en tu negocio. Tú decides qué aplicar, publicar o enviar.</p></div>
          <ul class="evo360-agent-list"><li><strong>FARO</strong><span>Prospección</span></li><li><strong>ADRE</strong><span>Calificación comercial</span></li><li><strong>NORA</strong><span>Seguimiento</span></li><li><strong>MARA</strong><span>Cierre</span></li><li><strong>IVO</strong><span>Entregas</span></li><li><strong>CLARA</strong><span>Cobranza</span></li><li><strong>LIA</strong><span>Posicionamiento de marca</span></li><li><strong>ALMA</strong><span>Contenido y comunidad</span></li><li><strong>LUPA</strong><span>Analítica</span></li><li><strong>VERA</strong><span>Calidad</span></li></ul>
        </div></section>
        <section class="evo360-container evo360-section" id="discovery"><div class="evo360-discovery">
          <div><h2>¿Qué quieres mejorar primero?</h2><p>Elige un objetivo y te recomendamos por dónde empezar. Tú decides si quieres hablar con el equipo.</p></div>
          <form><fieldset><legend>Elige tu objetivo</legend>${choices.map(c=>`<label><input type="radio" value="${c.key}" name="goal" required> ${c.label}</label>`).join('')}</fieldset>
          <button class="evo360-button evo360-primary" type="submit">Ver mi recomendación</button>
          <div class="evo360-recommend" hidden aria-live="polite"><strong data-route-name></strong><p data-route-copy></p>
          <a data-contact href="${contact}" class="evo360-button evo360-login" target="_blank" rel="noopener noreferrer">Consultar disponibilidad por WhatsApp</a>
          <small>La recomendación no pide tus datos ni envía un mensaje. Si abres WhatsApp, tú decides si lo envías.</small></div></form>
        </div></section>
      </main>
      ${globalThis.Evo360Sales?.markup() || ''}
      <footer class="evo360-container evo360-footer"><span>Compás EVO 360 · Compás Evolution</span><div><a href="#login">Ingresar</a><a href="https://proyectocompas.app/privacidad">Aviso de privacidad</a></div></footer>
    </div>`;
  }
  function bind(root,section){
    const shell=root.querySelector('.evo360-landing');
    const form=shell.querySelector('.evo360-discovery form');
    const result=shell.querySelector('.evo360-recommend');
    const sales=globalThis.Evo360Sales?.mount(root);
    form.addEventListener('change',()=>{result.hidden=true;});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const picked=resolveGoal(form.querySelector('input:checked')?.value);
      if(!picked)return;
      result.querySelector('[data-route-name]').textContent='Te recomendamos comenzar con '+picked.path+'.';
      result.querySelector('[data-route-copy]').textContent=picked.description;
      result.querySelector('[data-contact]').href=picked.href;
      result.hidden=false;
    });
    const target=anchors[section]||section;
    if(target==='conversar'){
      sales?.open(shell.querySelector('.evo360-hero-actions [data-sales-open]'));
    }else if(target && ['metodo','cursos','agentes','paquetes','discovery'].includes(target)){
      requestAnimationFrame(()=>root.querySelector('#'+target)?.scrollIntoView({block:'start'}));
    }else window.scrollTo({top:0});
  }
  const upcomingSpecialties=()=>courses.filter(course=>course.tag==='En preparación')
    .map(({name,tag})=>({name,tag}));
  return {markup,resolveGoal,bind,specialtyCards:cards,upcomingSpecialties};
});
