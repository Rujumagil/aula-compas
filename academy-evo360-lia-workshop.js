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
    const expanded = /^evo-lia-\d{2}$/.test(lesson.lesson_code || '');
    if (index < 0 || (!expanded && lessons.length !== steps.length)) return null;
    const module = (course.modules || []).find(item => item.lessons.some(child => child.id === lesson.id));
    const moduleIndex = (course.modules || []).indexOf(module);
    const [stage,title,,goal] = expanded
      ? [module?.title || 'Taller de LIA',lesson.title,'',lesson.description || 'Aplica esta práctica a tu negocio.']
      : steps[index];
    const progress = courseProgress(course);
    const href = i => `#lesson/${escapeHtml(course.id)}/${escapeHtml(lessons[i].id)}`;
    const isOffer = expanded ? ['evo-lia-01','evo-lia-03'].includes(lesson.lesson_code) : index === 0;
    const first = index === 0;
    const offerLessonIds = expanded
      ? (lesson.lesson_code === 'evo-lia-06' ? [lessons.find(item => item.lesson_code === 'evo-lia-03')?.id,lessons[0].id].filter(Boolean) : [])
      : index === 1 ? [lessons[0].id] : [];
    const button = expanded
      ? (isOffer ? 'Guardar y continuar' : index === lessons.length - 1 ? 'Completar la especialidad' : 'Completar y continuar')
      : ['Guardar y continuar con ANDY', 'Completar y abrir la práctica', 'Completar y pasar a implementación', 'Completar la especialidad'][index];
    const route = expanded ? (course.modules || []).map((part,i) => `<details class="lia-route-module"${i === moduleIndex ? ' open' : ''}>
      <summary>${escapeHtml(part.title)}</summary><ol>${part.lessons.map(item => {
        const n = lessons.findIndex(child => child.id === item.id);
        return `<li><a href="${href(n)}"${n === index ? ' aria-current="step"' : ''}>
          <span class="lia-step-index" aria-hidden="true">${isLessonCompleted(item.id) ? '✓' : n + 1}</span>
          <span><strong>${escapeHtml(item.title)}</strong></span>
        </a></li>`;
      }).join('')}</ol>
    </details>`).join('') : `<ol>${steps.map(([name,,summary,,format], i) => {
        const done = isLessonCompleted(lessons[i].id);
        return `<li><a href="${href(i)}"${i === index ? ' aria-current="step"' : ''}>
          <span class="lia-step-index" aria-hidden="true">${done ? '✓' : String(i + 1).padStart(2,'0')}</span>
          <span><strong>${name}</strong><span class="lia-step-goal">${summary}</span><small>${format}${done ? ' · Completado' : ''}</small></span>
        </a></li>`;
      }).join('')}</ol>`;
    return {
      index, lessons, isOffer, expanded, offerLessonIds,
      recording: (hasVideo, sample) => expanded ? `<section class="lia-recording-slot${hasVideo ? '' : ' is-pending'}">
        <span class="lia-recording-icon" aria-hidden="true">▣</span><div><h2>${hasVideo && !sample ? 'Clase con Rubén Martínez' : 'Video de Rubén Martínez'}</h2>
        <p>${sample ? 'Ejemplo del piloto. La grabación de Rubén se agregará en este espacio.' : hasVideo ? 'Mira la demostración y luego aplica el ejercicio.' : 'Grabación pendiente. Mientras tanto puedes leer la guía y hacer el ejercicio.'}</p></div>
      </section>` : '',
      header: () => `<div class="lia-workshop-head">
        <a class="back-link" href="#course/${escapeHtml(course.id)}">← Volver al curso</a>
        <div class="lia-workshop-heading">
          <div><span class="lia-workshop-id">Taller de marketing · LIA</span>
            <h1 class="page-title">${escapeHtml(title)}</h1>
            <p><strong>Tu objetivo:</strong> ${escapeHtml(goal)}</p>
          </div>
          <div class="lia-workshop-progress">
            <span>${expanded ? 'Lección' : 'Paso'} ${index + 1} de ${lessons.length}</span>
            <progress aria-label="Avance de la especialidad" max="100" value="${progress}"></progress>
            <small>${progress}% de la especialidad</small>
          </div>
        </div>
      </div>`,
      route: () => `<aside class="lia-workshop-rail">
        <details open data-lia-route>
          <summary><span><strong>Ruta Compás</strong><small>${escapeHtml(stage)} · ${expanded ? 'Lección' : 'Paso'} ${index + 1} de ${lessons.length}</small></span></summary>
          <nav aria-label="Pasos de la especialidad">${route}</nav>
        </details>
      </aside>`,
      exercise: (note, readError) => `${first ? `<section class="lia-workshop-case" aria-labelledby="lia-case-title">
        <small>Caso de ejemplo</small><h2 id="lia-case-title">Café Aurora</h2>
        <div class="lia-case-grid">
          <div><strong>Antes · Una idea genérica</strong><p>«Calidad en cada taza».</p></div>
          <div><strong>Después · Una oferta con un siguiente paso</strong><p>«Desayunos para oficinas, listos para recoger. Consulta disponibilidad por WhatsApp».</p></div>
        </div>
      </section>` : ''}
      <section class="lia-workshop-exercise" aria-labelledby="lia-offer-title">
        <small>Aplica a tu negocio</small><h2 id="lia-offer-title">${expanded && first ? 'Define tu momento de compra' : 'Escribe tu oferta'}</h2>
        <p id="lia-offer-guide">${expanded && first ? 'Escribe cuándo quieres que un cliente piense en tu marca y qué necesita resolver en ese momento.' : 'Piensa en un cliente. Dile qué le ofreces, qué beneficio puedes cumplir y qué debe hacer a continuación.'}</p>
        <label for="lesson-notes">Tu borrador</label>
        <textarea id="lesson-notes" class="notes" rows="4" maxlength="6000" required aria-describedby="lia-offer-guide lia-offer-privacy" placeholder="${expanded && first ? 'Quiero que [cliente] piense en mi marca cuando [situación].' : 'Ayudo a [cliente] a [resultado]. Para empezar, [acción].'}" ${readError ? 'disabled' : ''}>${escapeHtml(note)}</textarea>
        <small id="lia-offer-privacy">${readError ? 'No pudimos cargar tu borrador. Vuelve a abrir la lección para intentarlo de nuevo.' : expanded && first ? 'Tu borrador es privado. Podrás afinarlo en las siguientes lecciones.' : 'Tu borrador es privado. Podrás consultarlo cuando prepares el encargo con ANDY.'}</small>
        <button id="complete-current" type="button" class="btn btn-primary" ${readError ? 'disabled' : ''}>${button}</button>
      </section>`,
      previousOffer: note => note?.trim()
        ? `<details class="lia-workshop-support"><summary>Mi oferta del paso anterior</summary><p class="lia-saved-offer">${escapeHtml(note)}</p></details>`
        : '',
      tools: (note, material, noteReadError=false) => `<div class="lia-workshop-tools">
        ${!isOffer ? expanded ? `<details class="lia-workshop-support" data-lia-practice>
          <summary>Guardar mi práctica o notas</summary>
          <label for="lesson-notes">Mi práctica o notas de esta lección</label>
          <textarea id="lesson-notes" class="notes" rows="4" maxlength="6000" aria-describedby="lia-practice-note" placeholder="Escribe lo que observaste, decidiste o necesitas comprobar." ${noteReadError ? 'disabled' : ''}>${escapeHtml(note)}</textarea>
          <small id="lia-practice-note">Este espacio es privado. Guardar no marca la lección como completada.</small>
          <p role="status" data-lia-practice-status>${noteReadError ? 'No pudimos recuperar tus notas. Vuelve a abrir la lección antes de editarlas.' : note ? 'Guardado en tu cuenta.' : ''}</p>
          <button type="button" class="btn btn-secondary" data-lia-save-practice ${noteReadError ? 'disabled' : ''}>Guardar práctica</button>
        </details><button id="complete-current" class="btn btn-primary" type="button">${button}</button>` : `<button id="complete-current" class="btn btn-primary" type="button">${button}</button><details class="lia-workshop-support">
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

  const noteQueues = new Map();
  function bindPractice(box,{key,save,active}){
    if(!box)return null;
    const field=box.querySelector('textarea');
    const button=box.querySelector('[data-lia-save-practice]');
    const status=box.querySelector('[data-lia-practice-status]');
    let delay,saved=field.value,latest=0;
    const show=text=>{if(active())status.textContent=text;};
    function flush(){
      clearTimeout(delay);
      if(field.disabled)return Promise.resolve(true);
      const value=field.value;
      if(value===saved&&!noteQueues.has(key)){
        show(value?'Guardado en tu cuenta.':'Sin cambios que guardar.');
        return Promise.resolve(true);
      }
      const sequence=++latest;
      show('Guardando práctica…');
      const job=(noteQueues.get(key)||Promise.resolve()).catch(()=>false).then(async()=>{
        let ok=false;
        try{ok=await save(value);}catch{}
        if(ok)saved=value;
        if(sequence===latest&&field.value===value)show(ok?'Guardado en tu cuenta.':'No se pudo guardar. Tu texto sigue aquí; toca «Guardar práctica» para reintentar.');
        return Boolean(ok);
      });
      noteQueues.set(key,job);
      void job.finally(()=>{if(noteQueues.get(key)===job)noteQueues.delete(key);});
      return job;
    }
    field.addEventListener('input',()=>{
      clearTimeout(delay);show('Cambios pendientes de guardar…');
      delay=setTimeout(()=>void flush(),700);
    });
    button.addEventListener('click',()=>void flush());
    return Object.freeze({flush});
  }

  window.Evo360LiaWorkshop = Object.freeze({context, bind, bindPractice});
})();
