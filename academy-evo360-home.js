(() => {
  'use strict';
  const esc = value => escapeHtml(String(value ?? ''));
  const courseHref = course => '#course/' + encodeURIComponent(course.id);

  function describeCourse(course) {
    const lessons = allLessons(course);
    const next = lessons.find(lesson => !isLessonCompleted(lesson.id));
    const completed = lessons.length > 0 && !next;
    const percent = Math.min(completed ? 100 : 99, Math.max(0, Number(courseProgress(course)) || 0));
    return { course, next, completed, percent };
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
    return resumeCard(current) + `
      <nav class="evo-home-utilities" aria-label="Accesos del alumno">
        <a class="evo-link" href="#progress">Mi progreso</a><a class="evo-link" href="#resources">Mi biblioteca</a>
      </nav>` + (others.length ? `
      <section aria-labelledby="evo-courses"><header class="evo-section-heading"><h2 id="evo-courses">Otros cursos inscritos</h2>
      <a class="evo-link" href="#courses">Mis cursos <span aria-hidden="true">→</span></a></header>
      <div class="evo-course-list">${others.map(summaryCard).join('')}</div></section>` : '');
  }

  function evoHome() {
    const page = document.querySelector('#page');
    if (!page) return;
    const first = String(displayName() || 'Alumno').trim().split(/\s+/)[0] || 'Alumno';
    const verified = Array.isArray(state.myEnrollments);
    const enrolled = verified ? campusCourses() : [];
    page.innerHTML = `<section class="evo-home evo-next-home">
      <header class="evo-welcome"><div><span class="evo-label">COMPÁS EVO 360</span><h1>Bienvenido, ${esc(first)}</h1></div></header>
      ${!verified ? failedCheck() : enrolled.length ? nextContent(enrolled) : firstStep()}
    </section>`;
    if (!verified) document.querySelector('#evo-home-retry')?.addEventListener('click', () => document.querySelector('#refresh-button')?.click());
  }

  renderHome = evoHome;
  if (state.session && (!location.hash || location.hash === '#home')) evoHome();
})();
