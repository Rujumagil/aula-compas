const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const start=app.indexOf('function evoReviewRuntimeEnabled()');
const end=app.indexOf('function campusCourses()',start);
const course={id:'x',slug:'evo'};
function context({host='localhost',api='http://localhost:9000',flag='staging',response={data:'review'},active=true}={}){
 const state={user:{id:'a'},evoCourseModes:new Map(),evoModesError:false,myPlanAccess:[],myEnrollments:active?[{user_id:'a',course_id:'x',status:'active'}]:[]};
 const ctx=vm.createContext({state,window:{__COMPAS_EVO360_REVIEW_RUNTIME__:flag},CONFIG:{url:api},location:{hostname:host,origin:'http://'+host+':9000'},URL,EVO360_COURSE_IDS:new Map([['evo','x']]),db:{rpc:async()=>response}});
 vm.runInContext(app.slice(start,end),ctx);
 return ctx;
}
test('review is server authoritative and requires loopback API plus UI',async()=>{
 const c=context();assert.equal(await c.refreshEvoCourseMode(course),'review');assert.equal(c.isEvoPaidReview(course),true);assert.equal(c.ownAcademyEnrollment(course),true);
});
test('production host or cross-origin API never enables candidate',()=>{
 assert.equal(context({host:'aula.proyectocompas.app'}).evoReviewRuntimeEnabled(),false);
 assert.equal(context({api:'https://example.invalid'}).evoReviewRuntimeEnabled(),false);
 assert.equal(context({flag:'off'}).evoReviewRuntimeEnabled(),false);
});
test('legacy enrollment remains when candidate is disabled',()=>assert.equal(context({flag:'off'}).ownAcademyEnrollment(course),true));
test('invalid server result fails closed even with active client enrollment',async()=>{
 const c=context({response:{error:{message:'blocked'}}});
 assert.equal(await c.refreshEvoCourseMode(course),'none');assert.equal(c.ownAcademyEnrollment(course),false);assert.equal(c.state.evoModesError,true);
});
test('wrong user or unrecognized course cannot receive a review mode',async()=>{
 const c=context();assert.equal(await c.refreshEvoCourseMode(course,'other'),'none');assert.equal(await c.refreshEvoCourseMode({slug:'evo',id:'other'}),'none');assert.equal(c.state.evoCourseModes.size,0);
});
