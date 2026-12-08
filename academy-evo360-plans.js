(function(root,build){
  const api=build();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Evo360Plans=api;
})(globalThis,function(){
  'use strict';
  const duration=90;
  const plans=Object.freeze([
    Object.freeze({id:'organiza',name:'EVO Organiza',price:2990,audience:'Para ordenar tu oferta y tu primer proceso.',outcome:'Define qué vendes, a quién y cómo vas a medir las primeras consultas.',features:['Piloto de marketing con LIA. NORA y FARO siguen en preparación.','ANDY te guía para organizar el trabajo en tu proyecto.','Práctica en laboratorio, sin agentes operando en tus cuentas.']}),
    Object.freeze({id:'implementa',name:'EVO Implementa',price:6490,cashPrice:5990,audience:'Para poner en marcha un flujo y medirlo.',outcome:'Pasa de tener un plan a aplicar un flujo de captación, ventas o seguimiento.',features:['La ruta contempla ventas con ADRE, cierre con MARA y puesta en marcha con DELIVERY. Consulta cuáles están habilitadas.','Aplica el flujo en tu negocio y compáralo con tu punto de partida.','Si quieres un agente operativo, el equipo confirma el alcance y los permisos.']}),
    Object.freeze({id:'dirige',name:'EVO Dirige',price:12490,audience:'Para coordinar varias áreas del negocio.',outcome:'Ordena responsables y decide qué mejorar a partir de indicadores compartidos.',features:['Ruta ampliada; el equipo confirma los especialistas disponibles.','ANDY te ayuda a coordinar prioridades y revisar avances entre áreas.','La activación de agentes en tus sistemas se acuerda por separado según alcance y permisos.']})
  ]);
  for(const plan of plans)Object.freeze(plan.features);
  const money=value=>{
    const digits=Number.isInteger(value)?0:2;
    return '$'+new Intl.NumberFormat('es-MX',{useGrouping:true,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)+' MXN';
  };
  function paymentOptions(plan){
    if(plan.cashPrice==null)return null;
    // Divide in cents; the final payment absorbs the rounding remainder.
    const totalCents=plan.price*100;
    const first=Math.floor(totalCents/3);
    return {
      cash:money(plan.cashPrice), savings:money(plan.price-plan.cashPrice), total:money(plan.price),
      monthly:'2 pagos de '+money(first/100)+' y un último de '+money((totalCents-2*first)/100)
    };
  }
  const contact=p=>'https://wa.me/5213336646803?text='+encodeURIComponent('Hola, vi los planes de Compás EVO 360 en la academia. Me interesa '+p.name+'. ¿Me pueden confirmar qué está disponible y cómo empezar?');
  function summary(){
    const prices=plans.map(p=>{
      const options=paymentOptions(p);
      return p.name+': '+(options
        ? options.cash+' de contado (ahorras '+options.savings+') o '+options.total+' en 3 pagos mensuales: '+options.monthly
        : money(p.price)+' en pago único');
    });
    return 'Precios de lanzamiento, con '+duration+' días de acceso y sin renovación automática. '+prices.join('. ')+'. El equipo confirma cupos y coordina el pago por WhatsApp. No se cobra desde la página.';
  }
  return {plans,duration,money,paymentOptions,contact,summary};
});
