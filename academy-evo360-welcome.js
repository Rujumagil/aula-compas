(() => {
  'use strict';
  const projects = new Map([
    ['evo360-lia-posiciona-tu-marca', {
      name: 'Posiciona tu marca con LIA',
      goal: 'Convierte una visita a tu página en una consulta.',
      result: ['Una oferta que dice para quién es, qué beneficio puedes cumplir y cuál es el siguiente paso.',
        'Un mensaje elegido después de comparar dos enfoques, más tres ideas de publicaciones.',
        'Un plan y un registro de siete días para saber cuántas consultas llegaron y qué conviene ajustar.'],
      steps: [
        ['Aprender','Mira un ejemplo y escribe una primera oferta para tu negocio.'],
        ['Gestionar','Ordena con ANDY el encargo: cliente, beneficio, acción y límites.'],
        ['Practicar','En el laboratorio de LIA, compara dos mensajes y elige con tu propio criterio.'],
        ['Implementar','Lleva el mensaje a tu página y registra las consultas durante siete días.']
      ]
    }]
  ]);
  const esc = value => escapeHtml(String(value ?? ''));
  const path = value => encodeURIComponent(value);
  const href = course => projects.has(course?.slug) ? '#course/' + path(course.id) + '/bienvenida' : '';
  const lessonHref = (course, lesson) => '#lesson/' + path(course.id) + '/' + path(lesson.id);

  function markup(course, lessons, next) {
    const project = projects.get(course?.slug);
    if (!project) return '';
    const lesson = next || lessons[0];
    const action = next && next.id !== lessons[0]?.id ? 'Continuar mi proyecto' : !next && lesson ? 'Repasar la primera lección' : 'Empezar mi proyecto';
    const courseUrl = '#course/' + path(course.id);
    return `<section class="evo-project-welcome" aria-labelledby="evo-welcome-title">
      <a class="back-link" href="${courseUrl}">← Volver al curso</a>
      <header class="evo-welcome-head">
        <span>Compás EVO 360 · ${esc(project.name)}</span>
        <h1 id="evo-welcome-title">Bienvenido a tu proyecto</h1>
        <p>En Compás EVO 360 no vienes a comprar una página web ni a contratar a alguien que haga el marketing por ti. Vienes a aprender a usar las herramientas correctas para sacarle más provecho a lo que ya sabes hacer.</p>
        <p>Tú conoces tu negocio. Aquí aprenderás a conectar tu página, tus procesos y tus agentes de IA para atraer prospectos, dar seguimiento, vender y organizar tu operación. La página es un espacio para practicar; la meta es que tú sepas dirigir tu ecosistema.</p>
        <small>Introducción · No cuenta como lección</small>
      </header>
      <div class="evo-welcome-sections">
        <article class="evo-welcome-card">
          <span aria-hidden="true">01</span><div>
            <h2>Qué esperamos de ti</h2>
            <p>Elige un negocio o proyecto real. Trabaja una lección a la vez, aplica cada ejercicio y guarda lo que construyes. No necesitas saber usar IA ni acertar a la primera.</p>
            <h3>Nuestro compromiso contigo</h3>
            <p>Te damos ejemplos, práctica guiada y un entregable en cada etapa. Si completas y guardas los ejercicios, saldrás con una oferta y un mensaje que puedes aplicar, y una forma de medir la respuesta. No prometemos un número de ventas.</p>
          </div>
        </article>
        <article class="evo-welcome-card">
          <span aria-hidden="true">02</span><div>
            <h2>Cómo vas a trabajar</h2>
            <ol class="evo-welcome-steps">${project.steps.map(([name,detail]) => `<li><strong>${esc(name)}</strong><span>${esc(detail)}</span></li>`).join('')}</ol>
          </div>
        </article>
        <article class="evo-welcome-card">
          <span aria-hidden="true">03</span><div>
            <h2>Qué obtendrás al terminar</h2>
            <p><strong>${esc(project.goal)}</strong></p>
            <ul>${project.result.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
          </div>
        </article>
      </div>
      <footer class="evo-welcome-footer">
        <p>${lessons.length} lecciones · Un proyecto real</p>
        ${lesson ? `<a class="btn btn-primary" href="${lessonHref(course,lesson)}">${action} <span aria-hidden="true">→</span></a>` : ''}
      </footer>
    </section>`;
  }

  window.Evo360Welcome = Object.freeze({href,markup});
})();
