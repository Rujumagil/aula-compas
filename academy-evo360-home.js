(() => {
  'use strict';
  const esc = (value) => escapeHtml(String(value ?? ''));
  const path = (value) => encodeURIComponent(String(value));
  const progress = (course) => Math.min(100, Math.max(0, Number(courseProgress(course)) || 0));
  const courseHref = (course) => '#course/' + path(course.id);
  const nextLesson = (course) => allLessons(course).find(lesson => !isLessonCompleted(lesson.id));
  function resumeHref(course) {
    const lesson = nextLesson(course);
    return lesson ? '#lesson/' + path(course.id) + '/' + path(lesson.id) : courseHref(course);
  }
  const statusLabel = (percent) => percent === 100 ? 'Completado' : percent ? 'En curso' : 'Por empezar';
  function summaryCard(course) {
    const percent = progress(course);
    return `<article class="evo-course">
      <div><small>${esc(course.category || 'Especialidad')}</small><h3><a href="${courseHref(course)}">${esc(course.title)}</a></h3></div>
      <strong class="evo-pill">${statusLabel(percent)}</strong>
      <div class="evo-meter"><progress max="100" value="${percent}" aria-label="Avance de ${esc(course.title)}"></progress><span>${percent}%</span></div>
      <a href="${resumeHref(course)}" class="evo-link">${percent === 100 ? 'Repasar curso' : percent ? 'Continuar' : 'Abrir curso'} <span aria-hidden="true">→</span></a>
    </article>`;
  }
  function resumeCard(course) {
    if (!course) return `<section class="evo-resume" aria-label="Tu próximo paso"><div><span class="evo-label">TU PRÓXIMO PASO</span><h2>Tus cursos aparecerán aquí</h2><p>Consulta las especialidades de la academia. Si ya tienes una inscripción que no aparece, abre el Centro de ayuda.</p></div><a class="btn btn-secondary" href="#catalog">Ver especialidades</a></section>`;
    const percent = progress(course);
    const next = nextLesson(course);
    return `<section class="evo-resume" aria-label="Continúa tu formación"><div><span class="evo-label">TU PRÓXIMO PASO</span><h2>${esc(course.title)}</h2><p>${next ? 'Siguiente lección: ' + esc(next.title) : percent === 100 ? 'Curso completado' : 'Consulta el programa del curso'}</p></div><a class="btn btn-primary" href="${resumeHref(course)}">${percent === 100 ? 'Repasar curso' : percent ? 'Continuar lección' : 'Abrir curso'} <span aria-hidden="true">→</span></a><div class="evo-meter"><progress max="100" value="${percent}" aria-label="Avance del curso actual"></progress><span>${percent}%</span></div></section>`;
  }
  function evoHome() {
    const page = document.querySelector('#page');
    if (!page) return;
    const enrolled = campusCourses();
    const current = enrolled.find(course => progress(course) > 0 && progress(course) < 100) ||
      enrolled.find(course => progress(course) < 100) || enrolled[0];
    const first = String(displayName() || 'Alumno').trim().split(/\s+/)[0] || 'Alumno';
    page.innerHTML = `<section class="evo-home">
      <header class="evo-welcome"><div><span class="evo-label">COMPÁS EVO 360 · CEO CAMPUS</span><h1>Bienvenido, ${esc(first)}</h1><p>Retoma tus cursos y aplica lo aprendido en tu proyecto.</p></div><span class="evo-mark" aria-hidden="true">✦</span></header>
      ${resumeCard(current)}
      <div class="evo-home-grid">
        <section aria-labelledby="evo-courses"><header class="evo-section-heading"><div><span class="evo-label">APRENDIZAJE</span><h2 id="evo-courses">Mis cursos inscritos</h2></div><a class="evo-link" href="#courses">Ver todos →</a></header>
          ${enrolled.length ? `<div class="evo-course-list">${enrolled.map(summaryCard).join('')}</div>` : '<p class="evo-empty">' + (state.myEnrollments === null ? 'No pudimos confirmar tus inscripciones. Actualiza la página o consulta con soporte.' : 'Todavía no tienes una especialidad de Compás EVO 360 inscrita.') + '</p>'}
        </section>
        <section aria-labelledby="evo-quick"><header class="evo-section-heading"><div><span class="evo-label">HERRAMIENTAS</span><h2 id="evo-quick">Accesos rápidos</h2></div></header>
          <nav class="evo-shortcuts" aria-label="Accesos rápidos"><a href="#progress">Mi progreso</a><a href="#resources">Biblioteca</a><a href="#catalog">Especialidades EVO 360</a><a href="#help">Centro de ayuda</a></nav>
        </section>
      </div>
    </section>`;
  }
  renderHome = evoHome;
  // La primera carga puede haber terminado antes de que Bootstrap llegue a este módulo.
  if (state.session && (!location.hash || location.hash === '#home')) evoHome();
})();
