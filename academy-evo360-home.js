(() => {
  'use strict';
  const phrases = [
    'Lo que aprendes vale más cuando lo aplicas.',
    'Antes de automatizar, entiende qué quieres mejorar.',
    'Un buen sistema empieza con una pregunta clara.',
    'Cuando todos saben qué sigue, el trabajo avanza.',
    'Una prueba pequeña puede aclarar una decisión grande.',
    'Mide lo que te ayuda a decidir, no todo lo que puedes contar.',
    'Antes de buscar más clientes, revisa qué haces con los que ya llegan.',
    'Dale contexto a la IA. El criterio lo pones tú.',
    'Una idea se vuelve útil cuando alguien puede ponerla a prueba.',
    'Una oferta clara le ahorra dudas a tu cliente.',
    'Cuida tanto el seguimiento como la primera conversación.',
    'Define el resultado antes de elegir la herramienta.',
    'Cambia una cosa a la vez para saber qué funcionó.',
    'Un dato sirve si te ayuda a decidir el siguiente paso.',
    'Antes de delegar, explica cómo se ve un buen resultado.',
    'Si no puedes explicar tu proceso, todavía no es momento de automatizarlo.',
    'La IA puede darte opciones. Tú decides cuál merece una prueba.',
    'Revisa tus resultados antes de repetir tu estrategia.',
    'Un buen mensaje parte de lo que el cliente necesita saber.',
    'Lo que tu equipo documenta hoy le ahorra tiempo mañana.',
    'Aclara las prioridades antes de llenar el calendario.',
    'Una tarea tiene más posibilidades de avanzar si tiene un responsable.',
    'Tres buenas preguntas valen más que veinte respuestas genéricas.',
    'Tu primer borrador no tiene que estar listo para publicarse.',
    'La siguiente lección vale por lo que cambias después de verla.',
    'Primero entiende el problema. Luego diseña el flujo.',
    'Lo que mejora tu negocio no siempre es lo que ocupa más tiempo.',
    'Las decisiones claras dejan menos trabajo que corregir.'
  ];
  const mexicoDay = new Intl.DateTimeFormat('es-MX', {
    timeZone:'America/Mexico_City', year:'numeric', month:'numeric', day:'numeric'
  });
  function phraseOfDay(now = new Date()) {
    const parts = Object.fromEntries(mexicoDay.formatToParts(now).map(part => [part.type, part.value]));
    const offset = Math.round((Date.UTC(+parts.year,+parts.month-1,+parts.day) - Date.UTC(2026,11,8))/86400000);
    return phrases[((offset % phrases.length)+phrases.length)%phrases.length];
  }
  const esc = value => escapeHtml(String(value ?? ''));
  const courseHref = course => '#course/' + encodeURIComponent(course.id);

  function describeCourse(course) {
    const lessons = allLessons(course);
    const done = lessons.filter(lesson => isLessonCompleted(lesson.id)).length;
    const next = lessons.find(lesson => !isLessonCompleted(lesson.id));
    const completed = lessons.length > 0 && !next;
    const percent = Math.min(completed ? 100 : 99, Math.max(0, Number(courseProgress(course)) || 0));
    return { course, lessons, done, next, completed, percent };
  }

  function meter(label, percent) {
    return `<div class="evo-meter"><progress max="100" value="${percent}" aria-label="${esc(label)}"></progress><span>${percent}%</span></div>`;
  }

  function summaryCard({course, percent, completed}) {
    return `<article class="evo-course">
      <div><small>${esc(course.category || 'Especialidad')}</small><h3><a href="${courseHref(course)}">${esc(course.title)}</a></h3></div>
      <strong class="evo-pill">${completed ? 'Completado' : percent ? 'En curso' : 'Por empezar'}</strong>
      ${meter('Avance de ' + course.title, percent)}
    </article>`;
  }

  function resumeCard({course, next, completed, percent}) {
    const href = next ? '#lesson/' + encodeURIComponent(course.id) + '/' + encodeURIComponent(next.id) : courseHref(course);
    const action = next ? (percent ? 'Continuar lección' : 'Empezar primera lección') : completed ? 'Repasar curso' : 'Ver programa';
    return `<section class="evo-resume evo-next-course" aria-label="Continúa tu formación">
      <div><span class="evo-label">${completed ? 'CURSO COMPLETADO' : 'TU PRÓXIMO PASO'}</span>
      <h2>${esc(course.title)}</h2><p>${next ? 'Siguiente lección: ' + esc(next.title) : completed ? 'Puedes volver al contenido cuando lo necesites.' : 'Consulta el programa de tu especialidad.'}</p></div>
      <a class="btn btn-primary" href="${href}">${action} <span aria-hidden="true">→</span></a>
      ${meter('Avance del curso actual', percent)}
    </section>`;
  }

  const liaStages = [
    ['Aprender','Detecta dónde una visita puede convertirse en consulta.'],
    ['Gestionar','Define a quién le vendes y qué le ofreces.'],
    ['Practicar','Compara dos mensajes en el laboratorio.'],
    ['Implementar','Aplica tu mensaje y mide las consultas durante siete días.']
  ];
  const liaMark = `<svg class="evo-lia-mark" viewBox="0 0 160 140" width="160" height="140" aria-hidden="true" focusable="false" fill="none">
    <circle cx="86" cy="69" r="56" stroke="#7caae0" stroke-opacity=".45"/><circle cx="86" cy="69" r="41" stroke="#7caae0" stroke-opacity=".5"/>
    <path d="M30 69h112M86 13v112M47 30l78 78M47 108l78-78" stroke="#a6c7ec" stroke-opacity=".26"/>
    <path d="M47 96l23-17 17 6 29-36h-17m17 0v17" stroke="#ffd778" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="116" cy="49" r="4" fill="#ffd778"/><circle cx="48" cy="96" r="3" fill="#d0e3fa"/>
  </svg>`;

  const deliverables = [
    ['offer','Oferta para tu página'],
    ['message','Mensaje elegido'],
    ['measurement','Plan de medición de 7 días']
  ];

  function projectStatus(note, noteError, labResult, labError, lab) {
    const data = labResult?.kind === lab.key ? lab.normalize(labResult) : null;
    const fromField = (value, failed) => value ? 'saved' : failed ? 'unknown' : 'pending';
    return {
      offer: fromField(data?.offer || (typeof note === 'string' && note.trim()), noteError || labError),
      message: fromField(data?.choice && data?.final, labError),
      measurement: fromField(data?.metric, labError)
    };
  }

  async function showProjectStatus(page, course) {
    const project = page.querySelector('[data-evo-project]');
    const lab = globalThis.Evo360LiaLab;
    const userId = state.user?.id;
    if (!project || !lab || !userId) return;
    const lessons = allLessons(course);
    const first = lessons.find(item => item.lesson_code === 'evo-lia-03') || lessons[0];
    const original = lessons.find(item => item.lesson_code === 'evo-lia-01');
    const practice = lessons.find(item => item.lesson_code === 'evo-lia-07') || lessons[2];
    const stillHere = () => project.isConnected && state.user?.id === userId;
    const apply = status => {
      if (!stillHere()) return;
      for (const [key,value] of Object.entries(status)) {
        const badge = project.querySelector('[data-project-item="' + key + '"]');
        badge.dataset.status = value;
        badge.textContent = value === 'saved' ? 'Guardado' : value === 'pending' ? 'Por guardar' : 'Sin confirmar';
      }
      project.removeAttribute('aria-busy');
    };
    try {
      const [firstNote, blocks, originalNote] = await Promise.all([
        db.from('lesson_notes').select('note').eq('user_id',userId).eq('lesson_id',first.id).maybeSingle(),
        db.from('lesson_blocks').select('id,block_type,content').eq('lesson_id',practice.id),
        original && original.id!==first.id ? db.from('lesson_notes').select('note').eq('user_id',userId).eq('lesson_id',original.id).maybeSingle() : null
      ]);
      if (!stillHere()) return;
      const block = (blocks.data || []).find(item => lab.matches(course,practice,item));
      const result = block ? await db.from('block_responses').select('response').eq('user_id',userId).eq('block_id',block.id).maybeSingle() : null;
      const decoded = globalThis.Evo360LiaProject?.offer(originalNote?.data?.note);
      apply(projectStatus(firstNote.data?.note || decoded, firstNote.error || originalNote?.error, result?.data?.response, blocks.error || !block || result?.error, lab));
    } catch {
      apply({offer:'unknown',message:'unknown',measurement:'unknown'});
    }
  }

  function liaOverview({course, lessons, done, next, completed, percent}) {
    const href = next ? '#lesson/' + encodeURIComponent(course.id) + '/' + encodeURIComponent(next.id) : courseHref(course);
    const welcomeHref = next && !done ? globalThis.Evo360Welcome?.href(course) : '';
    const action = next ? (done ? 'Continuar lección' : welcomeHref ? 'Empezar mi proyecto' : 'Empezar primera lección') : completed ? 'Repasar curso' : 'Ver programa';
    const sections = course.modules?.length === 4 ? course.modules.map(item => item.lessons) : lessons.map(item => [item]);
    const currentIndex = sections.findIndex(items => items.some(item => item.id === next?.id));
    const finished = i => sections[i]?.length && sections[i].every(item => isLessonCompleted(item.id));
    const steps = liaStages.map(([title, description], index) => {
      const current = index === currentIndex;
      return `<li class="evo-route-step${current ? ' is-current' : ''}"${current ? ' aria-current="step"' : ''}>
        <span class="evo-stage-index" aria-hidden="true">0${index + 1}</span><div><strong>${title}</strong><p>${description}</p></div>
        <small>${finished(index) ? 'Completado' : current ? 'Ahora' : 'Pendiente'}</small></li>`;
    }).join('');
    const strip = liaStages.map(([title], index) =>
      `<span class="${index === currentIndex ? 'is-current' : ''}${finished(index) ? ' is-complete' : ''}"><b>${finished(index) ? '✓' : index + 1}</b>${title}</span>`
    ).join('');
    return `<div class="evo-lia-workbench">
      <section class="evo-lia-hero" aria-label="Continúa tu formación">
        <div class="evo-lia-heading"><div><span class="evo-lia-label">LIA · MARKETING</span><h2>${esc(course.title)}</h2></div>${liaMark}</div>
        <p class="evo-lia-goal">Tu meta: definir tu oferta y probar dos mensajes para tu negocio.</p>
        <div class="evo-lia-next"><small>${next ? 'Tu próxima lección' : completed ? 'Curso completado' : 'Tu programa'}</small><strong>${next ? esc(next.title) : completed ? 'Tu formación está lista para repasar.' : 'Consulta el contenido del curso.'}</strong></div>
        <a class="btn btn-primary evo-lia-action" href="${welcomeHref || href}">${action} <span aria-hidden="true">→</span></a>
        <div class="evo-lia-progress"><strong>${done} de ${lessons.length} lecciones</strong>${meter('Avance del curso actual',percent)}</div>
      </section>
      <section class="evo-lia-route" aria-labelledby="evo-lia-route-title">
        <h2 id="evo-lia-route-title">Tu ruta de trabajo</h2>
        <div class="evo-route-compact" aria-hidden="true">${strip}</div>
        <p class="evo-route-now">${currentIndex >= 0 ? `<strong>${liaStages[currentIndex][0]}:</strong> ${liaStages[currentIndex][1]}` : 'Completaste los cuatro pasos.'}</p>
        <details class="evo-route-details" open><summary>Ver ruta completa</summary><ol aria-label="Etapas de LIA">${steps}</ol></details>
      </section>
      <section class="evo-lia-project" aria-labelledby="evo-lia-project-title">
        <span class="evo-lia-project-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12v16H6zM9 9h6M9 13h6M9 17h4"/></svg></span>
        <div class="evo-project-body"><h2 id="evo-lia-project-title">Mi proyecto</h2>
          <ul data-evo-project aria-label="Entregables del curso" aria-busy="true">${deliverables.map(([key,label]) =>
            `<li><span>${label}</span><small data-project-item="${key}" data-status="loading">Consultando…</small></li>`).join('')}</ul>
        </div>
      </section>
    </div>`;
  }

  function firstStep() {
    const inquiry = whatsappUrl('Hola, me interesa Posiciona tu marca con LIA, el curso piloto de Compás EVO 360. ¿Me pueden confirmar la disponibilidad?');
    return `<section class="evo-resume evo-first-step" aria-labelledby="evo-first-title">
      <div><span class="evo-label">EMPIEZA POR AQUÍ</span><h2 id="evo-first-title">Posiciona tu marca con LIA</h2>
      <p>Define tu oferta y prueba dos mensajes para tu negocio.</p><span class="evo-pill">Curso piloto · sujeto a cupo</span></div>
      <div class="evo-start-action"><a class="btn btn-primary" href="${esc(inquiry)}" target="_blank" rel="noopener noreferrer">Consultar disponibilidad</a><small>Por WhatsApp</small></div>
      <div class="evo-start-help"><a class="evo-link" href="#help">Ya me inscribí y no veo mi curso</a></div>
    </section>`;
  }

  function failedCheck() {
    return `<section class="evo-resume evo-access-check" aria-labelledby="evo-check-title">
      <div><span class="evo-label">TUS INSCRIPCIONES</span><h2 id="evo-check-title">No pudimos comprobar tus inscripciones</h2>
      <p>Intenta actualizar la lista. Si el problema sigue, te ayudamos a revisar tu acceso.</p></div>
      <button class="btn btn-primary" type="button" id="evo-home-retry">Reintentar</button>
      <div class="evo-start-help"><a class="evo-link" href="#help">Abrir el Centro de ayuda</a></div>
    </section>`;
  }

  function nextContent(enrolled) {
    const courses = enrolled.map(describeCourse);
    const current = courses.find(item => item.next && item.percent) ||
      courses.find(item => item.next) || courses[0];
    const others = courses.filter(item => item !== current);
    const isLia = current.course.slug === 'evo360-lia-posiciona-tu-marca' && (current.course.modules?.length === 4 || current.lessons.length === liaStages.length);
    return (isLia ? liaOverview(current) : resumeCard(current)) + (others.length ? `
      <section aria-labelledby="evo-courses"><header class="evo-section-heading"><h2 id="evo-courses">Otros cursos inscritos</h2>
      <a class="evo-link" href="#courses">Mis cursos <span aria-hidden="true">→</span></a></header>
      <div class="evo-course-list">${others.map(summaryCard).join('')}</div></section>` : '');
  }

  function developments() {
    const upcoming = globalThis.Evo360PublicLanding?.upcomingSpecialties?.() || [];
    const offer = whatsappUrl('Hola, vengo de Compás EVO 360. Quiero ofrecer un producto o servicio en la Red Comercial. ¿Cómo puedo participar?');
    const request = whatsappUrl('Hola, vengo de Compás EVO 360. Estoy buscando un proveedor para mi negocio. ¿Cómo puedo compartir lo que necesito?');
    return `<section class="evo-developments" aria-labelledby="evo-developments-title">
      <header><h2 id="evo-developments-title">Novedades y oportunidades</h2><p>Conecta con otros negocios y descubre qué viene en el aula.</p></header>
      <div class="evo-development-grid">
        <article class="evo-development-card evo-network">
          <img class="evo-editorial-cover" src="brand/evo360/editorial/red-comercial.svg" width="800" height="320" alt="" loading="lazy" decoding="async">
          <div class="evo-card-editorial-body">
            <span class="evo-development-meta">PILOTO DE VINCULACIÓN</span><h3>Red Comercial Compás</h3>
            <p>Ofrece un producto o servicio, o cuéntale al equipo qué proveedor buscas para tu negocio.</p>
            <footer>
              <div class="evo-network-options">
                <a class="evo-link" href="${esc(offer)}" target="_blank" rel="noopener noreferrer">Ofrecer un producto o servicio <span aria-hidden="true">↗</span></a>
                <a class="evo-link" href="${esc(request)}" target="_blank" rel="noopener noreferrer">Buscar un proveedor <span aria-hidden="true">↗</span></a>
              </div>
              <small>Las opciones abren WhatsApp. Tú decides si envías el mensaje.</small>
            </footer>
          </div>
        </article>
        <article class="evo-development-card evo-radar">
          <img class="evo-editorial-cover" src="brand/evo360/editorial/radar-ia.svg" width="800" height="320" alt="" loading="lazy" decoding="async">
          <div class="evo-card-editorial-body">
            <span class="evo-development-meta">NOTICIAS DE IA</span><h3>Google presenta Gemini 4 Live</h3>
            <p>Mejoras en voz y traducción en tiempo real. Para probarlo, ensaya una conversación de venta con un cliente ficticio.</p>
            <time datetime="2026-12-02">2 dic 2026 · Google</time>
            <footer><a class="evo-link" href="https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-live-gemini-4-live-translate/" target="_blank" rel="noopener noreferrer">Leer anuncio de Google <span aria-hidden="true">↗</span></a></footer>
          </div>
        </article>
        <article class="evo-development-card evo-upcoming">
          <img class="evo-editorial-cover" src="brand/evo360/editorial/proximos-cursos.svg" width="800" height="320" alt="" loading="lazy" decoding="async">
          <div class="evo-card-editorial-body">
            <span class="evo-development-meta">LO QUE SIGUE</span><h3>Próximos cursos</h3>
            ${upcoming.length ? `<ul class="evo-upcoming-list">${upcoming.map(x=>`<li><strong>${esc(x.name)}</strong><span>${esc(x.tag)}</span></li>`).join('')}</ul><p>Sin fecha de apertura confirmada.</p>` : '<p>Las especialidades nuevas aparecerán aquí cuando se anuncien.</p>'}
            <footer><a class="evo-link" href="#catalog">Ver especialidades <span aria-hidden="true">→</span></a></footer>
          </div>
        </article>
      </div>
    </section>`;
  }

  function evoHome() {
    const page = document.querySelector('#page');
    if (!page) return;
    const verified = Array.isArray(state.myEnrollments);
    const enrolled = verified ? campusCourses() : [];
    page.innerHTML = `<section class="evo-home evo-next-home">
      <header class="evo-daily-banner">
        <img src="brand/evo360/editorial/ia-frase-diaria.webp" alt="" width="1500" height="500" decoding="async" fetchpriority="high">
        <h1>${esc(phraseOfDay())}</h1>
      </header>
      ${!verified ? failedCheck() : enrolled.length ? nextContent(enrolled) : firstStep()}
      ${developments()}
    </section>`;
    const fullRoute = document.querySelector('.evo-route-details');
    if (fullRoute && globalThis.matchMedia?.('(max-width: 760px)').matches) fullRoute.open = false;
    const lia = enrolled.find(course => course.slug === 'evo360-lia-posiciona-tu-marca');
    if (lia && globalThis.Evo360LiaLab) void showProjectStatus(page,lia);
    if (!verified) document.querySelector('#evo-home-retry')?.addEventListener('click', () => document.querySelector('#refresh-button')?.click());
  }

  renderHome = evoHome;
  if (state.session && (!location.hash || location.hash === '#home')) evoHome();
})();
