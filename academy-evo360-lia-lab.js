(function (root, make) {
  const lab = make();
  if (typeof module === 'object' && module.exports) module.exports = lab;
  else root.Evo360LiaLab = lab;
})(globalThis, function () {
  'use strict';
  const key = 'evo360-lia-v1';
  const names = {
    project:'Proyecto', audience:'Público concreto', need:'Necesidad',
    offer:'Oferta verificable', action:'Llamado a la acción', limits:'Límites que debo respetar',
    choice:'Enfoque elegido', adA:'Propuesta A', adB:'Propuesta B',
    final:'Mensaje final', reason:'Motivo de la decisión', posts:'Ideas para tres publicaciones',
    metric:'Cómo registraré consultas nuevas durante 7 días'
  };
  const limits = {project:100,audience:150,need:220,offer:260,action:100,limits:300,
    choice:1,adA:500,adB:500,final:500,reason:380,posts:720,metric:500,andySummary:350,andyCheck:280};
  const andy = ['project','audience','need','offer','action'];
  const complete = ['choice','final','reason','posts','metric'];
  const stages = ['Aprender','Gestionar','Practicar','Implementar'];
  const shorten = (v, n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
  function normalize(raw = {}) {
    if (!raw || typeof raw !== 'object') raw = {};
    const next = {kind:key,stage: Number.isInteger(raw.stage) && raw.stage >= 0 && raw.stage <= 3 ? raw.stage : 0};
    for (const [n,len] of Object.entries(limits)) next[n] = shorten(raw[n],len);
    if (!['A','B'].includes(next.choice)) next.choice = '';
    next.portfolio = raw.portfolio === true && andy.concat(complete).every(n => next[n]);
    return next;
  }
  const readyBrief = src => andy.every(n => normalize(src)[n]);
  function proposals(raw) {
    const d = normalize(raw);
    if (!readyBrief(d)) return null;
    const a = d.offer.replace(/[.!?]+$/, '') + '. ' + d.action;
    const context = 'Para ' + shorten(d.audience,90).replace(/[.!?]+$/, '') + ': ' + shorten(d.need,25).replace(/[.!?]+$/, '') + '. ';
    const b = context + a;
    return {adA:shorten(a,limits.adA),adB:shorten(b,limits.adB)};
  }
  function portfolioText(raw) {
    const d = normalize(raw);
    if (!d.portfolio) return '';
    return ['Compás EVO 360 · Laboratorio de LIA', ...Object.keys(names).filter(n => d[n]).map(n => names[n]+':\n'+d[n])].join('\n\n')+'\n';
  }
  function matches(course, lesson, block) {
    return course?.slug === 'evo360-lia-posiciona-tu-marca' && Number(lesson?.position) === 3 &&
      block?.block_type === 'activity' && block.content?.lab_template === key &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(block.id || '');
  }
  const field = (n, multiline=false) => '<label>' + names[n] + (multiline ? '<textarea rows="3"' : '<input type="text"') +
    ' name="'+n+'" maxlength="'+limits[n]+'"'+(multiline?'></textarea>':'>')+'</label>';
  function render(blockId) {
    return '<details class="student-content-block evo-lia-lab" data-evo-lia="'+blockId+'"><summary>Abrir mi laboratorio de LIA</summary><div class="evo-lia-content"></div></details>';
  }
  function mount(host, client, userId) {
    const blockId=host.dataset.evoLia;
    const row=host.querySelector('.evo-lia-content');
    let state=normalize(), busy=false, loaded=false, dirty=false, live=false, checking=false;
    const table=()=>client.from('block_responses');
    const briefText='Define a quién le vendes, qué puedes cumplir y cuál es la única acción que quieres que tome.';
    function say(msg) { const line=row.querySelector('[role=status]'); if(line)line.textContent=msg; }
    function draw() {
      const liveButton = (action,label) => live ? '<p><small>Solo envía al proveedor de IA los datos de este encargo al pulsar el botón. No agregues datos personales ni información confidencial.</small></p><button type="button" data-live="'+action+'">'+label+'</button>' : '';
      const sections=[
        '<h3>Una oferta y una acción</h3><p>Abre con el caso Café Aurora: cambia “Calidad en cada taza” por una oferta concreta y pide una sola acción.</p><button type="button" data-fill>Usar el ejemplo Café Aurora</button><p>También puedes empezar con tu propio proyecto.</p>',
        '<h3>Prepara el encargo</h3>'+andy.map(n=>field(n,['need','offer'].includes(n))).join('')+field('limits',true)+liveButton('andy','Revisar encargo con ANDY')+'<p data-andy-summary></p><p data-andy-check></p>',
        '<h3>Compara los mensajes A y B</h3><p>A abre con la oferta. B abre con la necesidad. Ajusta ambos sin agregar promesas que no puedas cumplir.</p><button type="button" data-propose>Crear dos borradores guiados</button>'+liveButton('lia','Pedir dos borradores a LIA')+
          field('adA',true)+field('adB',true)+'<fieldset><legend>¿Con cuál te quedas?</legend><label class="evo-choice"><input type="radio" name="choice" value="A"> A · Oferta</label><label class="evo-choice"><input type="radio" name="choice" value="B"> B · Necesidad</label></fieldset>'+
          '<button type="button" data-copy>Copiar elección al mensaje final</button>'+field('final',true)+field('reason',true),
        '<h3>Prepara la implementación</h3>'+field('final',true)+field('posts',true)+field('metric',true)+
          '<p>Los clics van aparte. Si no hay datos o no sabes el origen, anótalo sin atribuirlo.</p><button type="button" data-portfolio>Guardar en mi portafolio</button> <button type="button" data-export>Descargar portafolio</button>'
      ];
      const guidance=[
        ['ANDY · Guía','Elige una meta para esta práctica: pasar de una visita a una consulta.'],
        ['ANDY · Encargo',briefText],
        ['LIA · Comparación','Primero compara. Después elige un borrador y cambia lo que no suene a tu marca.'],
        ['ANDY · Implementación','Decide tú qué publicas. Durante siete días cuenta las conversaciones nuevas que llegaron por tu página.']
      ][state.stage];
      row.innerHTML='<p class="evo-lia-eyebrow">COMPÁS EVO 360 · MODO PRÁCTICA</p><h2>De tu oferta a tu primera campaña</h2>'+
        (live?'<p>Piloto de ANDY y LIA. Sus sugerencias son borradores y nunca se publican ni se envían a terceros automáticamente.</p>':'<p>Práctica con guías y plantillas de ANDY y LIA. No usa agentes en vivo ni envía mensajes.</p>')+
        '<nav aria-label="Etapas del laboratorio">'+stages.map((text,i)=>'<button type="button" data-stage="'+i+'"'+(i===state.stage?' aria-current="step"':'')+'>'+text+'</button>').join('')+'</nav>'+
        '<div class="evo-lia-grid"><aside><b>'+guidance[0]+'</b><p>'+guidance[1]+'</p><small>No incluyas datos personales de clientes.</small></aside><form>'+sections[state.stage]+
        '<div class="evo-lia-actions"><button type="submit">Guardar borrador</button>'+(state.stage<3?'<button type="button" data-next>Siguiente etapa</button>':'')+'</div></form></div>'+
        '<p role="status" aria-live="polite">'+(state.portfolio?'Portafolio guardado.':'')+'</p>';
      const summary=row.querySelector('[data-andy-summary]'), check=row.querySelector('[data-andy-check]');
      if(summary&&state.andySummary)summary.textContent='Encargo: '+state.andySummary;
      if(check&&state.andyCheck)check.textContent='Revisa: '+state.andyCheck;
      for (const input of row.querySelectorAll('[name]')) {
        if(input.type==='radio')input.checked=state.choice===input.value;
        else input.value=state[input.name]||'';
      }
    }
    function read() {
      const draft={...state};
      for(const input of row.querySelectorAll('[name]')){
        if(input.type!=='radio' || input.checked)draft[input.name]=input.value;
      }
      if(Object.keys(names).some(n=>draft[n]!==state[n])) draft.portfolio=false;
      return normalize(draft);
    }
    async function persist(next, msg, rerender=true) {
      if(busy||!loaded) return false;
      busy=true;
      const locked=Array.from(row.querySelectorAll('button,input,textarea')).filter(el=>!el.disabled);
      locked.forEach(el=>{el.disabled=true;});
      say('Guardando…');
      try {
        const {error}=await table().upsert({user_id:userId,block_id:blockId,response:next,updated_at:new Date().toISOString()},{onConflict:'user_id,block_id'});
        if(error)throw error;
        state=next;dirty=false;
        if(rerender)draw();
        say(msg);
        return true;
      } catch {
        say('No se guardó el cambio. Tus respuestas siguen aquí; vuelve a intentar.');
        return false;
      } finally {
        busy=false;
        locked.forEach(el=>{el.disabled=false;});
      }
    }
    async function hydrate() {
      if(loaded||busy)return;
      busy=true;
      row.textContent='Buscando tu borrador…';
      try {
        const {data,error}=await table().select('response').eq('user_id',userId).eq('block_id',blockId).maybeSingle();
        if(error)throw error;
        state=normalize(data?.response?.kind===key?data.response:{});
        if(client.functions && !checking) {
          checking=true;
          try {
            const result=await client.functions.invoke('evo360-lia-pilot',{body:{action:'status'}});
            live=result.error==null&&result.data?.enabled===true;
          } catch { live=false; }
        }
        loaded=true;draw();
        if(data?.response?.kind===key&&!state.portfolio)say('Borrador recuperado.');
      }catch{
        row.innerHTML='<p role="status">No pudimos abrir tu borrador. No se cambió tu trabajo.</p><button type="button" data-retry>Volver a intentar</button>';
      } finally { busy=false; }
    }
    async function advance(target) {
      const d=read();
      if(target>=2&&!readyBrief(d)){say('Completa el encargo con ANDY antes de avanzar.');return;}
      if(target===3&&(!d.choice||!d.final||!d.reason)){say('Elige un enfoque, ajusta el mensaje y explica por qué antes de avanzar.');return;}
      d.stage=target;
      await persist(d,'Borrador guardado.');
    }
    async function liveSuggestion(d,mode) {
      if(!live||!['andy','lia'].includes(mode))return;
      if(!readyBrief(d)){say('Completa primero el encargo con los datos de tu proyecto.');return;}
      if(mode==='lia'&&(d.adA||d.adB)){say('Conservé tus borradores. Puedes editarlos directamente.');return;}
      const brief=Object.fromEntries([...andy,'limits'].map(n=>[n,d[n]]));
      const locked=Array.from(row.querySelectorAll('button,input,textarea')).filter(el=>!el.disabled);
      locked.forEach(el=>{el.disabled=true;});
      busy=true;
      say(mode==='andy'?'ANDY está revisando el encargo…':'LIA está preparando dos borradores…');
      let response;
      try {
        const r=await client.functions.invoke('evo360-lia-pilot',{body:{action:mode,brief}});
        if(r.error){
          const status=r.error.context?.status;
          say(status===429?'Llegaste al límite de práctica por hoy. Puedes seguir con las plantillas.':
              status===400?'Revisa el encargo. No incluyas correos ni números de teléfono.':
              'No se pudo obtener una sugerencia. Tu borrador sigue intacto.');
          return;
        }
        if(!r.data?.ok||r.data.mode!==mode)throw new Error('unexpected');
        response=r.data;
      } catch {
        say('No se pudo obtener una sugerencia. Tu borrador sigue intacto.');
        return;
      } finally {
        busy=false;locked.forEach(el=>{el.disabled=false;});
      }
      const updated=mode==='andy'?{...d,andySummary:response.summary,andyCheck:response.check}:{...d,adA:response.adA,adB:response.adB};
      await persist(normalize(updated),mode==='andy'?'Revisión guardada.':'Borradores de LIA guardados. Revísalos antes de usarlos.');
    }
    row.addEventListener('input',()=>{dirty=true;say('Cambios sin guardar. Guarda antes de salir.');});
    row.addEventListener('submit',event=>{
      event.preventDefault();
      if(loaded&&!busy) persist(read(),'Borrador guardado.');
    });
    row.addEventListener('click',async event=>{
      const b=event.target.closest('button');if(!b||busy)return;
      if('retry' in b.dataset){await hydrate();return;}
      if(!loaded)return;
      const d=read();
      if(b.dataset.live){await liveSuggestion(d,b.dataset.live);return;}
      if(b.dataset.stage!==undefined||'next' in b.dataset){
        await advance('next' in b.dataset?Math.min(3,d.stage+1):Number(b.dataset.stage));return;
      }
      if('fill' in b.dataset){
        const sample={project:'Café Aurora',audience:'equipos de oficinas cercanas',need:'desayuno de equipo listo para recoger',offer:'Desayunos para oficinas, listos para recoger',action:'Consulta disponibilidad por WhatsApp.',limits:'No prometer envío a domicilio ni disponibilidad sin confirmar.'};
        for(const [k,v] of Object.entries(sample))if(!d[k])d[k]=v;
        d.stage=1;await persist(d,'Ejemplo guardado. Puedes editarlo.');return;
      }
      if('propose' in b.dataset){
        const p=proposals(d);if(!p){say('Completa el encargo primero.');return;}
        if(d.adA||d.adB){say('Ya tienes borradores. Puedes editarlos aquí sin perder tus cambios.');return;}
        await persist({...d,...p},'Dos borradores guardados. Revísalos.');return;
      }
      if('copy' in b.dataset){
        if(d.final){say('Ya hay un mensaje final. Edítalo directamente para conservar tus cambios.');return;}
        const suggestion=d.choice==='A'?d.adA:d.choice==='B'?d.adB:'';
        if(!suggestion){say('Elige A o B y asegúrate de que tenga texto.');return;}
        await persist({...d,final:suggestion},'Mensaje copiado. Puedes editarlo.');return;
      }
      if('portfolio' in b.dataset){
        if(!andy.concat(complete).every(n=>d[n])){say('Completa el encargo, la decisión, las tres ideas y la medición.');return;}
        await persist({...d,portfolio:true},'Portafolio guardado en tu cuenta.');return;
      }
      if('export' in b.dataset){
        const text=portfolioText(state);
        if(!text||dirty){say('Guarda el portafolio antes de descargarlo.');return;}
        const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
        const a=document.createElement('a');a.href=url;a.download='Compas-EVO360-Portafolio-LIA.txt';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        say('Portafolio descargado.');
      }
    });
    host.addEventListener('toggle',()=>{if(host.open&&!loaded)hydrate();});
    if(host.open)hydrate();
  }
  return {key,normalize,readyBrief,proposals,portfolioText,matches,render,mount};
});
