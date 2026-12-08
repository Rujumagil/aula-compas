(function(root){
  'use strict';
  const prefix='evo360-lia-draft-v1:';
  const clip=t=>typeof t==='string'?t.slice(0,1400):'';
  function decode(raw){
    if(typeof raw!=='string')return {before:'',after:''};
    if(raw.startsWith(prefix)){
      try{const x=JSON.parse(raw.slice(prefix.length));return {before:clip(x.before),after:clip(x.after)};}
      catch{return {before:'',after:''};}
    }
    return {before:'',after:clip(raw)};
  }
  const encode=(draft)=>prefix+JSON.stringify({before:clip(draft.before),after:clip(draft.after)});
  const offer=raw=>decode(raw).after.trim();
  const pending=new Map();
  const serial=new Map();
  function readLocal(key){
    try{const value=JSON.parse(sessionStorage.getItem(key)||'null');if(typeof value?.raw==='string'&&value.raw.startsWith(prefix))return value.raw;}catch{}
    return pending.get(key);
  }
  function writeLocal(key,raw){
    pending.set(key,raw);
    try{sessionStorage.setItem(key,JSON.stringify({raw}));return true;}catch{return false;}
  }
  function clearLocal(key,raw){
    if(readLocal(key)!==raw)return;
    pending.delete(key);
    try{sessionStorage.removeItem(key);}catch{}
  }
  const contact=/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\d\s().-]{7,}\d)|(?:https?:\/\/|www\.)/i;
  const placeholder=/\[[^\]]+\]/;
  const html = v => root.escapeHtml ? root.escapeHtml(v) : escapeHtml(v);
  const questionsByLesson = [
  [
    "¿Cuál es la diferencia entre posicionamiento e identidad visual?",
    "¿Puedes darme otro ejemplo de posicionamiento?"
  ],
  [
    "¿Cuál es la diferencia entre un competidor y lo que mi cliente ya hace?",
    "¿Cómo convierto un supuesto sobre mi cliente en una pregunta?"
  ],
  [
    "¿Cómo sé si el beneficio de mi oferta es comprobable?",
    "¿Qué significa usar una sola llamada a la acción?"
  ],
  [
    "¿Qué diferencia hay entre un hecho verificado y un límite?",
    "¿Qué datos necesito confirmar antes de escribir?"
  ],
  [
    "¿Cómo defino dos rasgos para el tono de mi marca?",
    "¿Cómo aclaro una condición sin que suene a una promesa?"
  ],
  [
    "¿Qué datos no pueden faltar en un encargo para ANDY?",
    "¿Cómo pido dos versiones sin cambiar la promesa?"
  ],
  [
    "¿Cómo escribo dos mensajes con ángulos distintos?",
    "¿Qué debe quedarse igual en las versiones A y B?"
  ],
  [
    "¿Qué preguntas hago para comparar dos versiones?",
    "¿Cómo registro una observación sin guiar la respuesta?"
  ],
  [
    "¿Cómo adapto el mismo mensaje a página y redes?",
    "¿Qué debe quedarse igual al cambiar de formato?"
  ],
  [
    "¿Qué reviso en móvil antes de publicar?",
    "¿Cómo compruebo que el botón lleva al canal correcto?"
  ],
  [
    "¿Cuál es la diferencia entre un clic y una consulta?",
    "¿Cómo registro un día sin datos?"
  ],
  [
    "¿Qué reviso si hay visitas pero no llegan consultas?",
    "¿Cómo elijo un solo cambio para la siguiente prueba?"
  ]
];
  const chatSpec = lesson => /^evo-lia-(0[1-9]|1[0-2])$/.test(lesson||'') ? questionsByLesson[Number(lesson.slice(-2))-1] : null;
  function chatMarkup(lesson){
    const questions=chatSpec(lesson);
    if(!questions)return '';
    return `<div class="lia-project-workspace">
<details class="lia-project-chat" data-lia-chat hidden>
      <summary>Pregúntale a LIA sobre esta clase</summary>
      <p>Pregunta sobre el tema o pide otro ejemplo. La conversación no se publica en la comunidad ni cambia tu ejercicio.</p>
      <form data-lia-chat-form>
        <div data-lia-messages role="log" aria-label="Conversación con LIA"></div>
        <div class="lia-project-buttons" data-lia-starters>
          ${questions.map((question,i)=>`<button type="button" class="btn btn-secondary" data-lia-starter="${html(question)}">${lesson==='evo-lia-01'?(i===0?'Posicionamiento vs. identidad':'Ver otro ejemplo'):html(question)}</button>`).join('')}
        </div>
        <label for="lia-class-question">Tu pregunta para LIA</label>
        <textarea id="lia-class-question" maxlength="600" rows="2" required aria-describedby="lia-chat-privacy" placeholder="Escribe tu duda o una pregunta de seguimiento."></textarea>
        <p id="lia-chat-privacy">Al enviar, el proveedor de IA recibe tu pregunta y el último intercambio para dar seguimiento. No se envían tus apuntes ni tu borrador. La conversación se conserva en esta pestaña hasta recargar; no se guarda en la academia. No incluyas datos personales. Cada respuesta usa una consulta de tu cupo diario.</p>
        <p role="status" data-lia-chat-status></p>
        <div class="lia-project-buttons">
          <button type="submit" class="btn btn-primary">Enviar pregunta</button>
          <button type="button" class="btn btn-secondary" data-lia-reset hidden>Empezar otra conversación</button>
        </div>
      </form>
    </details></div>`;
  }
  function markup(raw,blocked=false){
    const data=decode(raw);
    return `<div data-lia-project-review class="lia-project-workspace">
    <section class="lia-workshop-exercise lia-project-exercise" aria-labelledby="lia-review-title">
      <h2 id="lia-review-title">Haz tu antes y después</h2>
      <p>Copia tu mensaje actual en «Antes». En «Después», escribe para quién es, qué puedes ofrecer de verdad y qué quieres que haga esa persona. Puedes guardar sin completar la lección.</p>
      <fieldset ${blocked ? 'disabled' : ''}>
        <label for="lia-before">Antes · Lo que dices hoy</label>
        <textarea id="lia-before" maxlength="1400" rows="3" placeholder="Copia el mensaje que ya usas.">${html(data.before)}</textarea>
        <label for="lia-after">Después · Tu propuesta</label>
        <textarea id="lia-after" maxlength="1400" rows="4" placeholder="Escribe para quién es, qué puedes cumplir y cuál es el siguiente paso.">${html(data.after)}</textarea>
      </fieldset>
      <details class="lia-project-review">
        <summary>Revisar mi oferta con LIA</summary>
        <p>Comprueba que se entienda a quién le hablas, que puedes cumplir lo que ofreces y que hay un solo siguiente paso.</p>
        <div data-lia-live hidden>
          <p>Al pedir la revisión, solo se envía tu texto «Después» al proveedor de IA. No incluyas nombres ni datos de contacto de clientes.</p>
          <button type="button" class="btn btn-secondary" data-lia-request>Enviar «Después» a LIA</button>
        </div>
        <p role="status" data-lia-review-status></p>
        <section data-lia-response hidden>
          <p><strong>Pregunta de LIA:</strong> <span data-lia-question></span></p>
          <div class="lia-project-reply" data-lia-reply hidden>
            <label for="lia-clarification">Tu respuesta para LIA</label>
            <p id="lia-clarification-hint">Da un detalle real de tu oferta. Para afinarla, se enviarán tu «Después» y esta respuesta al proveedor de IA. Evita datos de clientes.</p>
            <textarea id="lia-clarification" rows="3" maxlength="500" aria-describedby="lia-clarification-hint" placeholder="Cuenta para quién es tu oferta o qué puedes cumplir."></textarea>
            <button type="button" class="btn btn-primary" data-lia-refine>Responder a LIA</button>
          </div>
          <p data-lia-refine-note hidden></p>
          <label for="lia-suggestion">Sugerencia de LIA (puedes editarla)</label>
          <textarea id="lia-suggestion" rows="4" maxlength="1400"></textarea>
          <div class="lia-project-buttons">
            <button type="button" class="btn btn-secondary" data-lia-apply>Usar sugerencia</button>
            <button type="button" class="btn btn-secondary" data-lia-keep>Conservar mi versión</button>
          </div>
        </section>
      </details>
      <div class="lia-project-buttons lia-project-navigation">
        <button type="button" class="btn btn-secondary" data-lia-save ${blocked ? 'disabled' : ''}>Guardar borrador</button>
        <button type="button" class="btn btn-primary" id="complete-current" ${blocked ? 'disabled' : ''}>Completar y continuar</button>
      </div>
      <p role="status" class="lia-project-status" data-lia-save-status>${blocked ? 'No se pudo cargar tu borrador. Vuelve a abrir la lección para intentar otra vez.' : ''}</p>
    </section></div>`;
  }

  function bind(host,{userId,lessonId,save,complete,canSave,invoke,availability}){
    if(!host)return;
    const key=prefix+userId+':'+lessonId;
    const before=host.querySelector('#lia-before'),after=host.querySelector('#lia-after');
    const status=host.querySelector('[data-lia-save-status]');
    const reviewStatus=host.querySelector('[data-lia-review-status]');
    const livePanel=host.querySelector('[data-lia-live]');
    const response=host.querySelector('[data-lia-response]');
    const completeBtn=host.querySelector('#complete-current');
    const saveBtn=host.querySelector('[data-lia-save]');
    const reply=host.querySelector('[data-lia-reply]');
    const detail=host.querySelector('.lia-project-review');
    const clarification=host.querySelector('#lia-clarification');
    const refine=host.querySelector('[data-lia-refine]');
    const refinement=host.querySelector('[data-lia-refine-note]');
    const question=host.querySelector('[data-lia-question]');
    const suggestion=host.querySelector('#lia-suggestion');
    const apply=host.querySelector('[data-lia-apply]');
    const keep=host.querySelector('[data-lia-keep]');
    let followUp=false,busy=false;
    let timer,base=encode({before:before.value,after:after.value}),reviewOf='';
    const setStatus=t=>{if(host.isConnected)status.textContent=t;};
    const restored=readLocal(key);
    if(restored){
      const data=decode(restored);
      before.value=data.before;after.value=data.after;
      host.querySelector('fieldset').disabled=false;
      saveBtn.disabled=false;completeBtn.disabled=false;
      setStatus('Borrador recuperado de esta pestaña.');
    }
    const draft=()=>({before:before.value,after:after.value});
    function persist(raw,explicit=false){
      if(!canSave())return Promise.resolve(false);
      clearTimeout(timer);
      if(raw===base&&!serial.has(key)){clearLocal(key,raw);setStatus('Guardado en tu cuenta.');return Promise.resolve(true);}
      writeLocal(key,raw);
      setStatus('Guardando borrador…');
      let queued=(serial.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>{
        if(!canSave())return false;
        try{
          if(!await save(raw))throw Error('save');
          base=raw;
          if(readLocal(key)===raw && encode(draft())===raw){clearLocal(key,raw);setStatus('Guardado en tu cuenta.');}
          return true;
        }catch{
          if(readLocal(key)===raw)setStatus('No se guardó en tu cuenta. El borrador sigue en esta pestaña; toca «Guardar borrador» para reintentar.');
          return false;
        }
      });
      serial.set(key,queued);
      void queued.finally(()=>{if(serial.get(key)===queued)serial.delete(key);});
      return queued;
    }
    function changed(){
      const raw=encode(draft());
      writeLocal(key,raw);
      setStatus('Cambios pendientes de guardar…');
      clearTimeout(timer);
      timer=setTimeout(()=>void persist(raw),550);
    }
    before.addEventListener('input',changed);after.addEventListener('input',changed);
    if(restored) timer=setTimeout(()=>void persist(restored),50);
    saveBtn.addEventListener('click',()=>void persist(encode(draft()),true));
    completeBtn.addEventListener('click',async()=>{
      if(!after.value.trim()){setStatus('Escribe tu propuesta «Después» antes de completar.');after.focus();return;}
      completeBtn.disabled=true;
      try{if(await persist(encode(draft()),true) && host.isConnected && canSave())await complete();}
      finally{completeBtn.disabled=false;}
    });
    detail.addEventListener('toggle',async event=>{
      if(!event.currentTarget.open||!livePanel.hidden)return;
      const access=await availability();
      if(access?.enabled===true && active()){
        followUp=access.followUp===true;
        livePanel.hidden=false;
      }
    });
    const request=host.querySelector('[data-lia-request]');
    function active(){return host.isConnected&&canSave();}
    function setBusy(value){
      busy=value;
      request.disabled=value;
      refine.disabled=value;
      apply.disabled=value;
      keep.disabled=value;
    }
    function validate(value,min,empty,field){
      if(value.length<min){reviewStatus.textContent=empty;field.focus();return false;}
      if(contact.test(value)){reviewStatus.textContent='Quita teléfonos, correos y enlaces antes de enviar el texto a LIA.';field.focus();return false;}
      return true;
    }
    function unchanged(){
      if(after.value.trim()===reviewOf)return true;
      reviewStatus.textContent='Tu propuesta cambió. Envíala de nuevo para revisar la versión actual.';
      return false;
    }
    function failed(error){
      const code=error?.context?.status;
      reviewStatus.textContent=code===429
        ?'Alcanzaste el límite diario de LIA. Puedes seguir editando o guardar tu borrador.'
        :'No se pudo completar la consulta. Tu borrador sigue intacto y puedes reintentar.';
    }
    request.addEventListener('click',async()=>{
      if(busy||!active()||host.querySelector('fieldset').disabled)return;
      const value=after.value.trim();
      if(!validate(value,8,'Escribe primero tu propuesta «Después».',after))return;
      setBusy(true);response.hidden=true;reviewStatus.textContent='LIA está revisando tu propuesta…';
      try{
        const r=await invoke({action:'review',draft:value});
        if(!r?.ok||typeof r.question!=='string'||typeof r.suggestion!=='string')throw Error('review');
        if(!active())return;
        reviewOf=value;
        if(!unchanged())return;
        question.textContent=r.question;
        suggestion.value=clip(r.suggestion);
        clarification.value='';
        reply.hidden=!followUp;
        refinement.hidden=true;
        response.hidden=false;
        reviewStatus.textContent=followUp?'LIA hizo una pregunta. Contéstala para afinar tu propuesta.':'LIA respondió. Tú decides qué editar o conservar.';
      }catch(error){if(active())failed(error);}
      finally{setBusy(false);}
    });
    refine.addEventListener('click',async()=>{
      if(busy||!active()||!followUp||response.hidden||reply.hidden||!unchanged())return;
      const answer=clarification.value.trim();
      if(!validate(answer,5,'Agrega un detalle concreto para que LIA pueda ayudarte.',clarification))return;
      const initial=reviewOf;
      setBusy(true);reviewStatus.textContent='LIA está afinando tu propuesta…';
      try{
        const r=await invoke({action:'refine',draft:initial,clarification:answer});
        if(!r?.ok||typeof r.note!=='string'||typeof r.suggestion!=='string')throw Error('refine');
        if(!active()||!unchanged())return;
        suggestion.value=clip(r.suggestion);
        refinement.textContent=r.note;
        refinement.hidden=false;
        reply.hidden=true;
        reviewStatus.textContent='LIA afinó la sugerencia. Puedes editarla antes de usarla.';
        suggestion.focus({preventScroll:true});
      }catch(error){if(active())failed(error);}
      finally{setBusy(false);}
    });
    apply.addEventListener('click',()=>{
      if(!active()||busy||response.hidden||!unchanged())return;
      const proposed=suggestion.value.trim();
      if(!proposed||placeholder.test(proposed)){
        reviewStatus.textContent='Completa los datos pendientes o responde a LIA antes de usar la sugerencia.';
        if(!reply.hidden)clarification.focus();else suggestion.focus();
        return;
      }
      after.value=proposed;response.hidden=true;changed();
      reviewStatus.textContent='Sugerencia aplicada al «Después». El «Antes» se conservó.';
      after.focus();
    });
    keep.addEventListener('click',()=>{
      if(!active()||busy||response.hidden)return;
      response.hidden=true;reviewStatus.textContent='Conservaste tu versión; no se cambió el borrador.';
      request.focus({preventScroll:true});
    });
  }

  let chatOwner;
  const lessonHistory=new Map();
  function bindClassChat(chat,{lesson,userId,active:routeIsActive,invoke,availability}){
    if(!chat||!chatSpec(lesson))return;
    const active=()=>chat.isConnected&&routeIsActive();
    if(chatOwner!==userId){lessonHistory.clear();chatOwner=userId;}
    const history=lessonHistory.get(lesson)||[];
    void availability().then(access=>{
      if(active()&&access?.enabled===true&&(access.allLessonChats===true||(lesson==='evo-lia-01'&&access.lessonChat===true)))chat.hidden=false;
    });
    const form=chat.querySelector('form');
    const input=chat.querySelector('#lia-class-question');
    const status=chat.querySelector('[data-lia-chat-status]');
    const log=chat.querySelector('[data-lia-messages]');
    const reset=chat.querySelector('[data-lia-reset]');
    const starters=chat.querySelector('[data-lia-starters]');
    const submit=chat.querySelector('[type=submit]');
    let sending=false;
    function addMessage(who,body){
      const msg=document.createElement('div');
      const label=document.createElement('strong');
      const text=document.createElement('p');
      label.textContent=who;text.textContent=body;msg.append(label,text);log.append(msg);
    }
    for(const entry of history){addMessage('Tú',entry.question);addMessage('LIA',entry.answer);}
    if(history.length){reset.hidden=false;starters.hidden=true;}
    for(const starter of starters.querySelectorAll('[data-lia-starter]')){
      starter.addEventListener('click',()=>{
        input.value=starter.dataset.liaStarter;input.focus();
      });
    }
    reset.addEventListener('click',()=>{
      if(sending)return;
      history.length=0;lessonHistory.delete(lesson);input.value='';log.replaceChildren();reset.hidden=true;starters.hidden=false;
      status.textContent='';input.focus();
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(sending||chat.hidden||!active())return;
      const question=input.value.trim();
      if(question.length<3){status.textContent='Escribe tu duda antes de enviarla.';input.focus();return;}
      if(contact.test(question)){status.textContent='Quita los datos de contacto y enlaces antes de enviarla.';input.focus();return;}
      sending=true;submit.disabled=true;reset.disabled=true;input.readOnly=true;starters.hidden=true;
      status.textContent='LIA está respondiendo…';
      try{
        const previous=history.at(-1);
        const data=await invoke({action:'ask',lesson,question,...(previous?{previous}:{})});
        if(!data?.ok||typeof data.answer!=='string'||!data.answer.trim())throw Error('lesson_chat');
        if(!active())return;
        addMessage('Tú',question);addMessage('LIA',data.answer);
        while(log.childElementCount>6){log.firstElementChild.remove();log.firstElementChild.remove();}
        history.push({question,answer:data.answer});
        if(history.length>3)history.shift();
        lessonHistory.set(lesson,history);
        log.scrollTop=log.scrollHeight;
        input.value='';reset.hidden=false;status.textContent='';
      }catch(error){
        if(active())status.textContent=error?.context?.status===429
          ?'Ya usaste tus consultas de hoy. Tu pregunta no se borró.'
          :'LIA no pudo responder ahora. Puedes reintentar sin escribir la pregunta de nuevo.';
      }finally{sending=false;submit.disabled=false;reset.disabled=false;input.readOnly=false;}
    });
  }
  function comparison(before,after,chosen){
    return `<section class="lia-workshop-case" aria-labelledby="lia-compare-title">
      <h2 id="lia-compare-title">Antes y después de mi proyecto</h2>
      <div class="lia-case-grid">
        <div><strong>Antes · Tu punto de partida</strong><p class="lia-saved-offer">${html(before || 'No hay un mensaje inicial guardado en la primera lección.')}</p></div>
        <div><strong>${chosen ? 'Después · Mensaje guardado en el laboratorio' : 'Después · Última propuesta guardada'}</strong><p class="lia-saved-offer">${html(after || 'No hay una propuesta guardada todavía.')}</p></div>
      </div>
      <p>Compara estos textos con el que aplicaste de verdad. Anota en tu práctica lo que cambió y las consultas que observaste.</p>
    </section>`;
  }
  root.Evo360LiaProject=Object.freeze({decode,encode,offer,markup,bind,comparison,chatMarkup,bindClassChat});
})(typeof globalThis==='object'?globalThis:window);
