(function(root,build){
  const api=build();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Evo360Plans=api;
})(globalThis,function(){
  'use strict';
  const duration=90;
  // Deliberately off until each respective backend and staging gate is verified.
  // This flag is presentation only and must never grant an entitlement or a discount.
  const launch2027=Object.freeze({paidReview:false,studentGrowth:false});
  const growthBenefit=Object.freeze({monthly:1245,regularMonthly:2490,discountMonths:6,commitmentMonths:12,annualTotal:22410,optional:true,launchDate:'2027-01-01'});
  const plans=Object.freeze([
  {
    "id": "organiza",
    "name": "EVO Organiza",
    "productId": "ec360000-a710-4e60-8600-0e0c00000001",
    "price": 2990,
    "outcome": "Ordena tu oferta y prepara una acción para tu página.",
    "agents": [
      "LIA"
    ],
    "features": [
      "Curso de LIA: posiciona tu marca y escribe una oferta para tu negocio.",
      "Orientación de ANDY para empezar y organizar tu práctica."
    ],
    "courseIds": [
      "f6ea2179-09e6-4736-b6a1-0e90a5191cc4"
    ],
    "audience": "Para ordenar tu oferta y tu primer proceso."
  },
  {
    "id": "implementa",
    "name": "EVO Implementa",
    "productId": "ec360000-a710-4e60-8600-0e0c00000002",
    "price": 5990,
    "cashPrice": 5990,
    "installmentCount": 3,
    "installmentMode": "stripe_mx_native_msi",
    "installmentsCheckoutEnabled": false,
    "outcome": "Conecta la captación, la calificación, el seguimiento y el cierre.",
    "agents": [
      "LIA",
      "FARO",
      "ADRE",
      "NORA",
      "MARA"
    ],
    "features": [
      "Incluye lo de Organiza y suma cuatro cursos: FARO, ADRE, NORA y MARA.",
      "Arma una ruta desde detectar prospectos hasta confirmar acuerdos."
    ],
    "courseIds": [
      "f6ea2179-09e6-4736-b6a1-0e90a5191cc4",
      "2c360000-a710-4e60-8600-0e0c0a000001",
      "2c360000-a710-4e60-8600-0e0c0a000002",
      "2c360000-a710-4e60-8600-0e0c0a000003",
      "2c360000-a710-4e60-8600-0e0c0a000004"
    ],
    "audience": "Para conectar captación y seguimiento con ventas."
  },
  {
    "id": "dirige",
    "name": "EVO Dirige",
    "productId": "ec360000-a710-4e60-8600-0e0c00000003",
    "price": 12490,
    "outcome": "Coordina el negocio y revisa resultados con evidencia.",
    "agents": [
      "LIA",
      "FARO",
      "ADRE",
      "NORA",
      "MARA",
      "IVO",
      "CLARA",
      "ALMA",
      "LUPA",
      "VERA",
      "ANDY"
    ],
    "features": [
      "Incluye lo de Implementa y suma IVO, CLARA, ALMA, LUPA, VERA y el curso completo de ANDY.",
      "Organiza entregas, cobros, contenido, medición y calidad."
    ],
    "courseIds": [
      "f6ea2179-09e6-4736-b6a1-0e90a5191cc4",
      "2c360000-a710-4e60-8600-0e0c0a000001",
      "2c360000-a710-4e60-8600-0e0c0a000002",
      "2c360000-a710-4e60-8600-0e0c0a000003",
      "2c360000-a710-4e60-8600-0e0c0a000004",
      "2c360000-a710-4e60-8600-0e0c0a000005",
      "2c360000-a710-4e60-8600-0e0c0a000006",
      "2c360000-a710-4e60-8600-0e0c0a000008",
      "2c360000-a710-4e60-8600-0e0c0a000009",
      "2c360000-a710-4e60-8600-0e0c0a000010",
      "2c360000-a710-4e60-8600-0e0c0a000007"
    ],
    "audience": "Para coordinar varias áreas del negocio."
  }
].map(plan=>Object.freeze({...plan,features:Object.freeze(plan.features),agents:Object.freeze(plan.agents),courseIds:Object.freeze(plan.courseIds)})));
  const money=value=>{
    const digits=Number.isInteger(value)?0:2;
    return '$'+new Intl.NumberFormat('es-MX',{useGrouping:true,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)+' MXN';
  };
  function paymentOptions(plan){
    if(plan.cashPrice==null)return null;
    // The issuing bank splits the total; the display is illustrative.
    const totalCents=plan.price*100;
    const first=Math.round(totalCents/plan.installmentCount);
    return {
      cash:money(plan.cashPrice), total:money(plan.price),
      monthly:'Aprox. '+money(first/100)+' por mes; el emisor ajusta los centavos',
      availability:'3 meses sin intereses con tarjeta elegible; sujeto a confirmación de disponibilidad'
    };
  }
  const contact=p=>'https://wa.me/5213336646803?text='+encodeURIComponent('Hola, vi los planes de Compás EVO 360 en la academia. Me interesa '+p.name+'. ¿Me pueden confirmar qué está disponible y cómo empezar?');
  function summary(){
    const prices=plans.map(p=>{
      const options=paymentOptions(p);
      return p.name+': '+(options
        ? options.cash+' de contado o '+options.total+' en 3 pagos mensuales: '+options.monthly+'. '+options.availability
        : money(p.price)+' en pago único');
    });
    const access=launch2027.paidReview
      ? duration+' días de formación, repaso permanente del contenido adquirido y sin renovación automática del curso.'
      : duration+' días de acceso y sin renovación automática.';
    const promotion=launch2027.studentGrowth
      ? ' Beneficio empresarial opcional para alumnos de pago: Growth por '+money(growthBenefit.monthly)+' al mes durante 6 meses y '+money(growthBenefit.regularMonthly)+' desde el mes 7, con contrato de 12 meses. Su activación está sujeta a validación del equipo.'
      : '';
    return 'Precios de lanzamiento, con '+access+' '+prices.join('. ')+'. El equipo confirma cupos y coordina el pago por WhatsApp. No se cobra desde la página.'+promotion;
  }
  return {plans,duration,launch2027,growthBenefit,money,paymentOptions,contact,summary};
});
