const test=require('node:test');
const assert=require('node:assert/strict');
const lab=require('../academy-evo360-lia-lab.js');
const sample={project:'Café Aurora',audience:'oficinas',need:'desayuno temprano',offer:'Pan y café para recoger',action:'Pide información por WhatsApp.',limits:'No inventar entregas'};
test('solo activa el laboratorio del bloque reservado de LIA en Practicar',()=>{
 const block={block_type:'activity',id:'237ce320-64fb-4869-b5f5-e095bec5a49c',content:{lab_template:lab.key}};
 const course={slug:'evo360-lia-posiciona-tu-marca'};
 assert(lab.matches(course,{position:3},block));
 assert(!lab.matches(course,{position:2},block));
 assert(!lab.matches({slug:'otro'},{position:3},block));
 assert(!lab.matches(course,{position:3},{...block,id:'" onclick="x'}));
});
test('el encargo incompleto no produce borradores; A y B conservan la acción',()=>{
 assert(!lab.proposals({offer:'Pan'}));
 const {adA,adB}=lab.proposals(sample);
 assert.match(adA,/^Pan y café/);
 assert.match(adB,/^Para oficinas: desayuno temprano/);
 assert(adA.endsWith(sample.action)&&adB.endsWith(sample.action));
});
test('los campos no válidos, etapas y estado de portafolio se normalizan',()=>{
 const d=lab.normalize({stage:-1,offer:[],choice:'Z',portfolio:true,audience:'a'.repeat(160)});
 assert.equal(d.stage,0);assert.equal(d.offer,'');assert.equal(d.choice,'');
 assert.equal(d.audience.length,150);assert(!d.portfolio);
});
test('exporta el resultado elegido y su medición solo al guardar portafolio completo',()=>{
 const d={...sample,choice:'B',final:'Recoge tu desayuno',reason:'Es específico',posts:'Necesidad, oferta y pregunta',metric:'7 días; consultas nuevas vía web'};
 assert.equal(lab.portfolioText(d),'');
 assert.match(lab.portfolioText({...d,portfolio:true}),/7 días; consultas nuevas vía web/);
 assert.match(lab.portfolioText({...d,portfolio:true}),/Recoge tu desayuno/);
});
