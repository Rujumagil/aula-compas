(() => {
  const steps = [
    ['Aprender', 'De visita a consulta', 'Entiende la fórmula de LIA con Café Aurora.', 'Escribe una oferta clara y elige qué quieres que haga tu cliente: pedir informes, reservar o cotizar.', 'Video y ejercicio'],
    ['Gestionar', 'Prepara el encargo con ANDY', 'Dale a ANDY el contexto de tu negocio.', 'Convierte tu oferta en un encargo para LIA: a quién le hablas, qué puedes cumplir y qué acción quieres provocar.', 'Guía'],
    ['Practicar', 'Compara dos mensajes con LIA', 'Prueba dos formas de presentar tu oferta.', 'Prepara dos mensajes en el laboratorio de LIA y elige el más claro para tu cliente.', 'Laboratorio'],
    ['Implementar', 'Aplica y mide en tu página', 'Usa tu mensaje en tu página y mídelo durante 7 días.', 'Lleva el mensaje elegido a tu página y registra cuántas consultas recibes en siete días.', 'Plan de acción']
  ];

  function context(course, lesson) {
    if (course.slug !== 'evo360-lia-posiciona-tu-marca') return null;
    const lessons = allLessons(course);
    const index = lessons.findIndex(item => item.id === lesson.id);
    if (lessons.length !== steps.length || index < 0) return null;
    const [,title,,goal] = steps[index];
    const progress = courseProgress(course);
    const href = i => `#lesson/${escapeHtml(course.id)}/${escapeHtml(lessons[i].id)}`;
    const button = ['Guardar y continuar con ANDY', 'Completar y abrir la práctica', 'Completar y pasar a implementación', 'Completar la especialidad'][index];

    return {
      index, lessons,
      header: () => `<div class="lia-workshop-head">
        <a class="back-link" href="#course/${escapeHtml(course.id)}">← Volver al curso</a>
        <div class="lia-workshop-heading">
          <div><span class="lia-workshop-id">Taller de marketing · LIA</span>
            <h1 class="page-title">${title}</h1>
            <p><strong>Tu objetivo:</strong> ${goal}</p>
          </div>
          <div class="lia-workshop-progress">
            <span>Paso ${index + 1} de ${steps.length}</span>
            <progress aria-label="Avance de la especialidad" max="100" value="${progress}"></progress>
            <small>${progress}% de la especialidad</small>
          </div>
        </div>
      </div>`,
      route: () => `<aside class="lia-workshop-rail">
        <details open data-lia-route>
          <summary><span><strong>Ruta Compás</strong><small>${steps[index][0]} · Paso ${index + 1} de ${steps.length}</small></span></summary>
          <nav aria-label="Pasos de la especialidad"><ol>${steps.map(([stage,,summary,,format], i) => {
            const done = isLessonCompleted(lessons[i].id);
            return `<li><a href="${href(i)}"${i === index ? ' aria-current="step"' : ''}>
              <span class="lia-step-index" aria-hidden="true">${done ? '✓' : String(i + 1).padStart(2,'0')}</span>
              <span><strong>${stage}</strong><span class="lia-step-goal">${summary}</span><small>${format}${done ? ' · Completado' : ''}</small></span>
            </a></li>`;
          }).join('')}</ol></nav>
        </details>
      </aside>`,
      exercise: (note, readError) => `<section class="lia-workshop-case" aria-labelledby="lia-case-title">
        <small>Caso de ejemplo</small><h2 id="lia-case-title">Café Aurora</h2>
        <div class="lia-case-grid">
          <div><strong>Antes · Una idea genérica</strong><p>«Calidad en cada taza».</p></div>
          <div><strong>Después · Una oferta con un siguiente paso</strong><p>«Desayunos para oficinas, listos para recoger. Consulta disponibilidad por WhatsApp».</p></div>
        </div>
      </section>
      <section class="lia-workshop-exercise" aria-labelledby="lia-offer-title">
        <small>Aplica a tu negocio</small><h2 id="lia-offer-title">Escribe tu oferta</h2>
        <p id="lia-offer-guide">Piensa en un cliente. Dile qué le ofreces, qué beneficio puedes cumplir y qué debe hacer a continuación.</p>
        <label for="lesson-notes">Tu borrador</label>
        <textarea id="lesson-notes" class="notes" rows="4" maxlength="6000" required aria-describedby="lia-offer-guide lia-offer-privacy" placeholder="Ayudo a [cliente] a [resultado]. Para empezar, [acción]." ${readError ? 'disabled' : ''}>${escapeHtml(note)}</textarea>
        <small id="lia-offer-privacy">${readError ? 'No pudimos cargar tu borrador. Vuelve a abrir la lección para intentarlo de nuevo.' : 'Tu borrador es privado. Podrás consultarlo en el paso de ANDY.'}</small>
        <button id="complete-current" type="button" class="btn btn-primary" ${readError ? 'disabled' : ''}>${button}</button>
      </section>`,
      previousOffer: note => note?.trim()
        ? `<details class="lia-workshop-support"><summary>Mi oferta del paso anterior</summary><p class="lia-saved-offer">${escapeHtml(note)}</p></details>`
        : '',
      tools: (note, material) => `<div class="lia-workshop-tools">
        ${index ? `<button id="complete-current" class="btn btn-primary" type="button">${button}</button><details class="lia-workshop-support">
          <summary>Mis notas privadas</summary>
          <label for="lesson-notes">Notas de esta lección</label>
          <textarea id="lesson-notes" class="notes" placeholder="Escribe aquí tus notas personales…">${escapeHtml(note)}</textarea>
          <small class="autosave-note">Tus notas se guardan automáticamente.</small>
        </details>` : ''}
        ${material ? '<button id="material-button" class="btn btn-secondary" type="button">Abrir material</button>' : ''}
        <details class="lia-workshop-support" data-lia-community><summary>Preguntas sobre esta lección</summary><div data-lia-community-body></div></details>
        ${lesson.transcript_text || lesson.accessibility_notes ? '<div data-lia-transcript></div>' : ''}
      </div>`
    };
  }

  function bind(page) {
    const rail = page.querySelector('[data-lia-route]');
    if (rail && window.matchMedia('(max-width: 1080px)').matches) rail.open = false;
  }

  window.Evo360LiaWorkshop = Object.freeze({context, bind});
})();
