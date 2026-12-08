(() => {
  'use strict';
  const projects = new Map([
    ['evo360-lia-posiciona-tu-marca', {
      name:'Posiciona tu marca con LIA',
      agent:'LIA',
      role:'Especialista en marketing',
      goal:'Escribe una oferta clara y prueba un mensaje que invite a tus clientes a dar el siguiente paso.',
      outcomes:[
        'Una oferta que dice para quién es, qué beneficio puedes cumplir y qué debe hacer el cliente después.',
        'Un mensaje elegido después de comparar dos enfoques, más tres ideas de publicaciones.',
        'Un plan y un registro de siete días para saber cuántas consultas llegaron y qué conviene ajustar.'
      ],
      stages:[
        ['Aprender','Mira un ejemplo y escribe una oferta para tu negocio.'],
        ['Gestionar','Ordena con ANDY el encargo: cliente, beneficio, acción y límites.'],
        ['Practicar','Compara dos mensajes en el laboratorio de LIA y elige con tu propio criterio.'],
        ['Implementar','Lleva el mensaje a tu página y registra las consultas durante siete días.']
      ]
    }]
  ]);
  const esc = value => escapeHtml(String(value ?? ''));
  const path = value => encodeURIComponent(value);
  const courseHref = course => '#course/' + path(course.id);
  const href = (course, section = 'bienvenida') =>
    projects.has(course?.slug) && ['bienvenida','introduccion'].includes(section) ? courseHref(course) + '/' + section : '';
  const lessonHref = (course, lesson) => '#lesson/' + path(course.id) + '/' + path(lesson.id);

  const agentIcons = {
    ANDY:'<circle cx="24" cy="24" r="13"/><path d="M24 6v7m0 22v7M6 24h7m22 0h7m-12-6-4 11-10 3 4-11z"/>',
    LIA:'<path d="M10 16h28v18H20l-7 6v-6h-3zM16 28l6-6 5 4 6-7m-5 0h5v5"/>'
  };
  const avatar = (name) => `<span class="evo-intro-avatar evo-intro-avatar-${name.toLowerCase()}" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${agentIcons[name] || ''}</svg></span>`;

  function frame(course, step, contents) {
    return `<section class="evo-project-welcome evo-intro-path" aria-labelledby="evo-welcome-title">
      <a class="back-link" href="${courseHref(course)}">← Volver al curso</a>
      <ol class="evo-intro-stages" aria-label="Etapas de introducción">
        <li${step === 1 ? ' aria-current="step"' : ''}><b>01</b><span>Bienvenida al taller</span></li>
        <li${step === 2 ? ' aria-current="step"' : ''}><b>02</b><span>Mi primer curso</span></li>
      </ol>${contents}
    </section>`;
  }

  function guided(steps, nextLabels, finalHref, finalLabel, firstBack = '') {
    return `<div class="evo-intro-guide" data-intro-guide data-step="0">
      <nav class="evo-intro-rail" aria-label="Pasos de esta etapa">
        <ol>${steps.map(({label},i)=>`<li><button class="evo-intro-step-button" type="button" data-intro-go="${i}" aria-controls="evo-intro-panel-${i}"${i === 0 ? ' aria-current="step"' : ''}><b>${i + 1}</b><span>${esc(label)}</span></button></li>`).join('')}</ol>
      </nav>
      <div class="evo-intro-work">
        <div class="evo-intro-progress" data-intro-count>Paso 1 de ${steps.length}</div>
        ${steps.map(({heading,body},i)=>`<section class="evo-intro-panel" id="evo-intro-panel-${i}" aria-labelledby="evo-intro-heading-${i}" data-next-label="${esc(nextLabels[i] || '')}"${i ? ' hidden' : ''}>
          <h2 id="evo-intro-heading-${i}" tabindex="-1">${esc(heading)}</h2>${body}
        </section>`).join('')}
        <footer class="evo-intro-controls">
          ${firstBack ? `<a class="evo-intro-return" data-intro-stage-back href="${firstBack}">← Volver a la bienvenida</a>` : ''}
          <button class="btn btn-secondary" type="button" data-intro-prev hidden>← Anterior</button>
          <button class="btn btn-primary" type="button" data-intro-next><span>${esc(nextLabels[0])}</span> <span aria-hidden="true">→</span></button>
          ${finalHref ? `<a class="btn btn-primary" data-intro-finish href="${finalHref}" hidden>${esc(finalLabel)} <span aria-hidden="true">→</span></a>` : ''}
        </footer>
      </div>
    </div>`;
  }

  function setStep(guide,index) {
    const panels = [...guide.querySelectorAll('.evo-intro-panel')];
    if (!Number.isInteger(index) || index < 0 || index >= panels.length || Number(guide.dataset.step) === index) return;
    guide.dataset.step = String(index);
    panels.forEach((panel,i)=>{
      if (i !== index) panel.querySelector('[data-intro-video]')?.pause();
      panel.hidden = i !== index;
    });
    guide.querySelectorAll('[data-intro-go]').forEach((button,i)=>{
      if (i===index) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    guide.querySelector('[data-intro-count]').textContent = `Paso ${index + 1} de ${panels.length}`;
    const prev = guide.querySelector('[data-intro-prev]');
    const next = guide.querySelector('[data-intro-next]');
    const finish = guide.querySelector('[data-intro-finish]');
    const stageBack = guide.querySelector('[data-intro-stage-back]');
    prev.hidden = index === 0;
    next.hidden = index === panels.length - 1;
    if (!next.hidden) next.querySelector('span').textContent = panels[index].dataset.nextLabel;
    if (finish) finish.hidden = !next.hidden;
    if (stageBack) stageBack.hidden = index !== 0;
    const heading = panels[index].querySelector('h2');
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'nearest',behavior:'instant'});
  }

  document.addEventListener('click',event=>{
    const button = event.target.closest('button[data-intro-go],button[data-intro-next],button[data-intro-prev]');
    const guide = button?.closest('[data-intro-guide]');
    if (!guide) return;
    const index = Number(guide.dataset.step);
    setStep(guide,button.hasAttribute('data-intro-go') ? Number(button.dataset.introGo) : index + (button.hasAttribute('data-intro-next') ? 1 : -1));
  });

  // Each slot can take its own recording. These original sample clips have no audio.
  const demoContent = {"presentacion-ruben":[["Tu bienvenida","Rubén Martínez"],["Conecta tus herramientas","Página, procesos y agentes"],["Elige un proyecto","Trae un negocio real al taller"]],"compromiso":[["Tu parte en el taller","Avanza una lección a la vez"],["Aplica lo aprendido","Haz el ejercicio y guarda tu trabajo"],["Nuestro compromiso","Ejemplos, práctica y un entregable"]],"andy":[["Conoce a ANDY","Tu agente de acompañamiento"],["Ordena tu proyecto","Prepara el encargo del especialista"],["Tu primera especialista","LIA · Marketing"]],"presentacion-lia":[["ANDY presenta a LIA","Primero ordenamos el encargo"],["Hola, soy LIA","Especialista en marketing"],["Probemos tu mensaje","Compara dos versiones de tu oferta"]],"resultado-lia":[["Tu entrega final","Una oferta y un mensaje elegido"],["Llévalo a tu página","Tú decides qué probar y publicar"],["Mide las consultas","Registra lo que pasó en siete días"]],"modulo-lia":[["Tu ruta Compás","Un módulo · Cuatro lecciones"],["Aprender → Gestionar","Entiende la oferta y arma el encargo"],["Practicar → Implementar","Compara, aplica y mide"]]};

  function sampleVideo(key,label) {
    const slides = demoContent[key];
    if (!slides) return '';
    const asset = 'brand/evo360/bienvenida/' + key + '-muestra';
    return `<figure class="evo-intro-media">
      <video data-intro-video class="evo-intro-video-player" controls playsinline preload="none"
        width="640" height="360" poster="${asset}.webp" aria-label="Video de muestra: ${esc(label)}">
        <source src="${asset}.mp4" type="video/mp4">
        Tu navegador no puede reproducir este video.
      </video>
      <figcaption><strong>Video de muestra</strong><span>10 s · Sin audio</span></figcaption>
      <details class="evo-intro-media-transcript"><summary>Leer el texto del video</summary>
        <ol>${slides.map(([title,text])=>`<li><strong>${esc(title)}:</strong> ${esc(text)}</li>`).join('')}</ol>
      </details>
    </figure>`;
  }

  function welcome(course, project) {
    const steps = [
      {label:'Rubén',heading:'Bienvenida por Rubén Martínez',body:`
        ${sampleVideo('presentacion-ruben','Presentación de Rubén Martínez')}
        <div class="evo-intro-video evo-intro-clean">
          <img src="ruben.webp" width="80" height="80" alt="">
          <div><p>No vienes a comprar una página web ni a contratar marketing. Vienes a conectar tu página, tus procesos y tus agentes para captar, vender y organizar mejor tu negocio.</p></div>
        </div>`},
      {label:'Compromiso',heading:'Tu parte y nuestro compromiso',body:`
        ${sampleVideo('compromiso','Tu parte y nuestro compromiso')}
        <div class="evo-intro-split">
          <div><h3>Qué esperamos de ti</h3><p>Elige un proyecto real. Avanza una lección a la vez, aplica el ejercicio y guarda lo que construyes.</p></div>
          <div><h3>Qué puedes esperar de nosotros</h3><p>Te damos ejemplos, práctica guiada y un entregable por etapa. Al completar los ejercicios tendrás un resultado que podrás usar y evaluar. No prometemos un número de ventas.</p></div>
        </div>`},
      {label:'ANDY',heading:'Hola, soy ANDY',body:`
        ${sampleVideo('andy','Presentación de ANDY')}
        <div class="evo-intro-agent evo-intro-clean">${avatar('ANDY')}<div><span class="evo-intro-role">Tu agente de acompañamiento</span>
        <p>Te ayudo a ordenar tu proyecto, preparar el encargo y saber qué sigue.</p>
        <p>Tu primer recorrido es <strong>${esc(project.name)}</strong>. Allí te presentaré a ${esc(project.agent)}, la especialista que te guiará en la práctica.</p></div></div>`}
    ];
    return frame(course,1,`
      <header class="evo-intro-heading"><span>Taller y Asesoría Digital</span>
        <h1 id="evo-welcome-title">Bienvenida al Taller y Asesoría Digital</h1>
        <p>Tres pasos antes de entrar a tu primer curso. No cuentan como lección.</p>
      </header>
      ${guided(steps,['Ver el compromiso','Conocer a ANDY'],href(course,'introduccion'),'Ir a mi primer curso')}`);
  }

  function introduction(course, project, lessons, next) {
    const lesson = next || lessons[0];
    const action = next && next.id !== lessons[0]?.id ? 'Continuar mi proyecto' : !next && lesson ? 'Repasar la primera lección' : 'Empezar el taller con LIA';
    const modules = course.modules || [];
    const expanded = modules.length === 4;
    let stageIndex = 0;
    const moduleMarkup = modules.map((module,i) => `
      <details class="evo-intro-module" ${i === 0 ? 'open' : ''}>
        <summary><span>Módulo ${i + 1} · ${esc(module.title)}</span><small>${(module.lessons || []).length} lecciones</small></summary>
        <ol class="evo-welcome-steps">${(module.lessons || []).map(item => {
          const stage = project.stages[stageIndex++];
          return `<li><strong>${esc(expanded ? item.title : stage?.[0] || item.title)}</strong><span>${esc(expanded ? item.description || '' : stage?.[1] || '')}</span></li>`;
        }).join('')}</ol>
      </details>`).join('');
    const steps = [
      {label:'LIA',heading:'ANDY te presenta a LIA',body:`
        ${sampleVideo('presentacion-lia','ANDY presenta a LIA')}
        <p>Soy ANDY. Antes de que Rubén te enseñe el método, te presento a LIA, nuestra especialista en marketing. Con ella vas a convertir una idea de marca en un mensaje que puedas probar. Rubén te mostrará cómo y tú tomarás las decisiones en tu negocio.</p>
        <div class="evo-intro-agent evo-intro-agent-light">${avatar(project.agent)}<div><h3>Hola, soy ${esc(project.agent)}</h3>
        <span class="evo-intro-role">${esc(project.role)} · Laboratorio guiado</span>
        <p>Me verás en las prácticas: revisaré contigo a quién quieres atraer, qué puedes prometer, cómo comparar dos mensajes y qué hacer con las consultas. Rubén conduce las clases; tú decides qué aplicar y qué publicar.</p></div></div>`},
      {label:'Resultado',heading:'Qué obtendrás al terminar',body:`${sampleVideo('resultado-lia','Qué obtendrás al terminar')}<ul class="evo-intro-outcomes">${project.outcomes.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`},
      {label:expanded ? 'Módulos' : 'Módulo',heading:'Cómo vas a trabajar',body:(expanded ? '<p><strong>Cuatro módulos · Doce lecciones.</strong> Rubén te guía en las clases; LIA interviene en las prácticas. Los videos definitivos se agregarán conforme estén listos.</p>' : sampleVideo('modulo-lia','Módulo y lecciones de LIA')) + (moduleMarkup || '<p>Consulta las lecciones en el contenido del curso.</p>')}
    ];
    return frame(course,2,`
      <header class="evo-intro-heading"><span>Introducción al primer curso</span>
        <h1 id="evo-welcome-title">${esc(project.name)}</h1><p>${esc(project.goal)}</p><small>La introducción no cuenta como lección.</small>
      </header>
      ${guided(steps,['Ver qué voy a lograr',expanded ? 'Ver módulos y lecciones' : 'Ver el módulo y las lecciones'],lesson ? lessonHref(course,lesson) : '',action,href(course))}`);
  }

  function markup(course, lessons, next, section = 'bienvenida') {
    const project = projects.get(course?.slug);
    if (!project) return '';
    return section === 'introduccion' ? introduction(course,project,lessons,next) : welcome(course,project);
  }
  const title = section => section === 'introduccion' ? 'Introducción al curso | Compás EVO 360' : 'Bienvenida al Taller | Compás EVO 360';
  window.Evo360Welcome = Object.freeze({href,markup,title});
})();
