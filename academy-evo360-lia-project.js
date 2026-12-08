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
  function markup(raw,blocked=false){
    const data=decode(raw);
    return `<section class="lia-workshop-exercise lia-project-exercise" data-lia-project-review aria-labelledby="lia-review-title">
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
    </section>`;
  }

  function bind(host,{userId,lessonId,save,complete,canSave,invoke}){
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
    let checked=false;
    detail.addEventListener('toggle',async event=>{
      if(!event.currentTarget.open||checked)return;
      checked=true;
      try{
        const availability=await invoke({action:'review_status'});
        if(availability?.enabled===true && host.isConnected && canSave()){
          followUp=availability.followUp===true;
          livePanel.hidden=false;
        }
      }catch{checked=false;}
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
  root.Evo360LiaProject=Object.freeze({decode,encode,offer,markup,bind,comparison});
})(typeof globalThis==='object'?globalThis:window);
