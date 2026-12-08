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

  function welcome(course, project) {
    return frame(course,1,`
      <header class="evo-welcome-head">
        <span>Etapa 1 · Compás EVO 360</span>
        <h1 id="evo-welcome-title">Bienvenida al Taller y Asesoría Digital</h1>
        <p>No vienes a comprar una página web ni a contratar a alguien para que haga el marketing por ti. Vienes a aprender a conectar tu página, tus procesos y tus agentes para captar, vender y organizar mejor tu negocio.</p>
      </header>
      <div class="evo-welcome-sections">
        <article class="evo-intro-video">
          <img src="ruben.webp" width="80" height="80" alt="">
          <div><h2>Bienvenida por Rubén Martínez</h2><p>Tú conoces tu negocio. Vamos a usar lo que ya sabes para construir un sistema que puedas dirigir.</p>
          <span class="evo-intro-tag">Video de bienvenida · Próximamente</span></div>
        </article>
        <article class="evo-welcome-card">
          <span aria-hidden="true">01</span><div><h2>Qué esperamos de ti</h2>
          <p>Elige un proyecto real. Avanza una lección a la vez, aplica el ejercicio y guarda lo que construyes.</p>
          <h3>Nuestro compromiso contigo</h3>
          <p>Encontrarás ejemplos, práctica guiada y un entregable en cada etapa. Si completas y guardas los ejercicios, te llevarás un resultado que puedes usar y evaluar. No prometemos un número de ventas.</p></div>
        </article>
        <article class="evo-intro-agent">
          ${avatar('ANDY')}<div><h2>Hola, soy ANDY</h2><span class="evo-intro-role">Tu agente de acompañamiento</span>
          <p>Te ayudo a ordenar tu proyecto, preparar el encargo y saber qué sigue. Te presentaré al especialista cuando llegue el momento de trabajar con él.</p></div>
        </article>
        <section class="evo-intro-agent evo-intro-agent-light" aria-labelledby="evo-first-agent">
          ${avatar(project.agent)}<div><h2 id="evo-first-agent">Agente de tu primer recorrido: ${esc(project.agent)}</h2>
          <p>${esc(project.role)}. La conocerás al entrar al curso <strong>${esc(project.name)}</strong>.</p></div>
        </section>
      </div>
      <footer class="evo-welcome-footer"><p>Etapa 1 de 2 · No cuenta como lección</p>
        <a class="btn btn-primary" href="${href(course,'introduccion')}">Ir a mi primer curso <span aria-hidden="true">→</span></a>
      </footer>`);
  }

  function introduction(course, project, lessons, next) {
    const lesson = next || lessons[0];
    const action = next && next.id !== lessons[0]?.id ? 'Continuar mi proyecto' : !next && lesson ? 'Repasar la primera lección' : 'Empezar el taller con LIA';
    const modules = course.modules || [];
    let stageIndex = 0;
    const moduleMarkup = modules.map((module,i) => `
      <details class="evo-intro-module" ${i === 0 ? 'open' : ''}>
        <summary><span>Módulo ${i + 1} · ${esc(module.title)}</span><small>${(module.lessons || []).length} lecciones</small></summary>
        <ol class="evo-welcome-steps">${(module.lessons || []).map(item => {
          const stage = project.stages[stageIndex++];
          return `<li><strong>${esc(stage?.[0] || item.title)}</strong><span>${esc(stage?.[1] || '')}</span></li>`;
        }).join('')}</ol>
      </details>`).join('');
    return frame(course,2,`
      <header class="evo-welcome-head">
        <span>Etapa 2 · Introducción al primer curso</span><h1 id="evo-welcome-title">${esc(project.name)}</h1>
        <p>${esc(project.goal)}</p><small>Introducción · No cuenta como lección</small>
      </header>
      <div class="evo-welcome-sections">
        <article class="evo-intro-agent">
          ${avatar('ANDY')}<div><h2>ANDY te presenta a ${esc(project.agent)}</h2>
          <p>Para este proyecto necesitamos que tu oferta se entienda y que invite a dar un siguiente paso. Yo te ayudo a ordenar el encargo. Ahora te presento a quien te acompañará en la práctica.</p></div>
        </article>
        <article class="evo-intro-agent evo-intro-agent-light">
          ${avatar(project.agent)}<div><h2>Hola, soy ${esc(project.agent)}</h2><span class="evo-intro-role">${esc(project.role)} · Laboratorio guiado</span>
          <p>En el taller te guiaré para revisar tu oferta, comparar dos versiones de tu mensaje y elegir qué vale la pena probar. Tú decides qué aplicar y qué publicar.</p></div>
        </article>
        <article class="evo-welcome-card">
          <span aria-hidden="true">01</span><div><h2>Qué obtendrás al terminar</h2>
          <ul>${project.outcomes.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></div>
        </article>
        <article class="evo-welcome-card">
          <span aria-hidden="true">02</span><div><h2>Cómo vas a trabajar</h2>
          ${moduleMarkup || '<p>Consulta las lecciones en el contenido del curso.</p>'}</div>
        </article>
      </div>
      <footer class="evo-welcome-footer"><a class="evo-intro-return" href="${href(course)}">← Volver a la bienvenida</a>
        ${lesson ? `<a class="btn btn-primary" href="${lessonHref(course,lesson)}">${action} <span aria-hidden="true">→</span></a>` : ''}
      </footer>`);
  }

  function markup(course, lessons, next, section = 'bienvenida') {
    const project = projects.get(course?.slug);
    if (!project) return '';
    return section === 'introduccion' ? introduction(course,project,lessons,next) : welcome(course,project);
  }
  const title = section => section === 'introduccion' ? 'Introducción al curso | Compás EVO 360' : 'Bienvenida al Taller | Compás EVO 360';
  window.Evo360Welcome = Object.freeze({href,markup,title});
})();
