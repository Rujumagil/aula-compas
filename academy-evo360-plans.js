(function(root,build){
  const api=build();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Evo360Plans=api;
})(globalThis,function(){
  'use strict';
  const duration=90;
  const plans=Object.freeze([
    Object.freeze({id:'organiza',name:'EVO Organiza',price:2990,audience:'Para ordenar tu oferta y tu primer proceso.',outcome:'Define qué vendes, a quién y cómo vas a medir las primeras consultas.',features:['Marketing con LIA, operación con CLARA, seguimiento con NORA y medición con FARO.','ANDY te guía para organizar el trabajo en tu proyecto.','Práctica en laboratorio, sin agentes operando en tus cuentas.']}),
    Object.freeze({id:'implementa',name:'EVO Implementa',price:6490,audience:'Para poner en marcha un flujo y medirlo.',outcome:'Pasa de tener un plan a aplicar un flujo de captación, ventas o seguimiento.',features:['Incluye las especialidades de Organiza y suma ADRE, MARA y DELIVERY.','Aplica el flujo en tu negocio y compáralo con tu punto de partida.','Si quieres un agente operativo, el equipo confirma el alcance y los permisos.']}),
    Object.freeze({id:'dirige',name:'EVO Dirige',price:12490,audience:'Para coordinar varias áreas del negocio.',outcome:'Ordena responsables y decide qué mejorar a partir de indicadores compartidos.',features:['Ruta ampliada con los especialistas del ecosistema.','ANDY te ayuda a coordinar prioridades y revisar avances entre áreas.','La activación de agentes en tus sistemas se acuerda por separado según alcance y permisos.']})
  ]);
  for(const plan of plans)Object.freeze(plan.features);
  const money=value=>'$'+new Intl.NumberFormat('es-MX',{useGrouping:true,minimumFractionDigits:0,maximumFractionDigits:0}).format(value)+' MXN';
  const contact=p=>'https://wa.me/5213336646803?text='+encodeURIComponent('Hola, vi los planes de Compás EVO 360 en la academia. Me interesa '+p.name+'. ¿Me pueden confirmar qué está disponible y cómo empezar?');
  function summary(){
    return 'Precios de lanzamiento por '+duration+' días: '+plans.map(p=>p.name+' '+money(p.price)).join('; ')+'. Son de pago único, sin renovación automática. Si quieres, el equipo te confirma qué especialidades y cupos están disponibles.';
  }
  return {plans,duration,money,contact,summary};
});
