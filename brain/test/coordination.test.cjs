'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {open,stats}=require('../v3/engine.cjs');
const {connect}=require('../v3/provider.cjs');
const {inspect}=require('../v3/specialists.cjs');
const {analyze,similarity}=require('../v3/coordination.cjs');
const source='a'.repeat(40);
const task='تحسين واجهة تسجيل الدخول';
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coordination-'));
 const db=open(dir);
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
 const add=(opts={})=>db.enqueue({task,source,model:'fixture',...opts});
 const run=(id,change)=>db.work({id,source,connect:change?async()=>{
  const fixture=await connect('fixture');
  return {identity:'fixture',generate:async(p,r)=>{
   const reply=await fixture.generate(p,r);
   const v=JSON.parse(reply.text);
   await change(v,r,p);
   return {text:JSON.stringify(v)};
  }};
 }:connect});
 function alter(id,change){
  const job=db.get(id);change(job);
  const conn=new DatabaseSync(path.join(dir,'work.sqlite'));
  try{conn.prepare('UPDATE jobs SET body=? WHERE id=?').run(JSON.stringify(job),id);}finally{conn.close();}
 }
 return {db,dir,add,run,alter};
}
const {sample}=require('../bin/coordination-demo.cjs');
const block=(v,issue)=>Object.assign(v,{decision:'BLOCK',summary:'private failure report',note:'private cause',...(issue?{issue}:{})});
test('Arabic normalization, synonym sets, urgency and explicit priority route real queue work',async t=>{
 const {add,run}=setup(t);
 assert.equal(similarity('إصلاح خطأ حفظ التقرير','عالج خلل تخزين التقارير'),100);
 assert.equal(similarity('fix login error','إصلاح خطأ الدخول'),100);
 assert.equal(analyze('مراجعة صلاحيات المستخدم').difficulty,'high');
 assert.equal(analyze('فحص واجهة الجوال').lead,'designer');
 const normal=add(),urgent=add({task:'عاجل اختبار التقرير'}),other=add({task:'عاجل مراجعة',priority:3});
 assert.equal(urgent.priority,1);assert.equal(other.priority,3);
 assert.equal((await run()).id,urgent.id);
 const j=await run();assert.equal(j.id,normal.id);
 const first=j.events.find(e=>e.role.startsWith('review:'));
 assert.equal(first.role,'review:designer');assert.equal(Object.keys(j.reviews).length,7);
});
test('similarity is advisory, never merges conflicting instructions or uses the workspace prefix as evidence',t=>{
 const {add}=setup(t);
 const first=add(),other=add({task:'حسن تصميم الدخول'});
 assert.notEqual(other.id,first.id);assert.equal(other.dispatchPlan.related[0].id,first.id);
 assert.notEqual(add({task:'لا '+task}).id,first.id);
 for(const opts of [{independent:true},{scope:'secure'},{source:'b'.repeat(40)},{model:'other'}])
  assert.deepEqual(add(opts).dispatchPlan.related,[]);
 const prefix='Offline workspace fixture-a sha256:1234\n';
 const a=add({task:prefix+task});
 assert.deepEqual(a.dispatchPlan.related,[]);
 assert.deepEqual(add({task:prefix+'مقارنة بدائل البحث العلمي'}).dispatchPlan.related,[]);
 assert.deepEqual(add({task:prefix.replace('fixture-a','fixture-b')+task}).dispatchPlan.related,[]);
});
test('scoped final dissent reuses the dependency prefix, not reviews or fabricated attempts',async t=>{
 const {add,run,db}=setup(t);const q=add();let once=true;
 const j=await run(q.id,(v,r)=>{if(once&&r==='review:documentation'){once=false;block(v,'record');}});
 const view=stats(j);
 assert.equal(j.events.length,24);assert.equal(view.reviewStatus,'FIXTURE_ONLY');
 assert.deepEqual(j.events.filter(e=>e.round===1&&!e.role.startsWith('review:')).map(e=>e.role),['documentation','brian']);
 assert.notEqual(j.reviewHistory[0].version,j.reviewCandidateVersion);
 assert.equal(view.roleMetrics.reduce((n,x)=>n+x.reused,0),6);
 assert.ok(view.roleHistory.roles.every(x=>!x.issues.length));
 assert.ok(!JSON.stringify(view).includes('private'));
 const lesson=db.experience(q.id).lessons[0];
 assert.equal(lesson.outcome,'reviewed-proposal');assert.equal(lesson.reportedReason,'private cause');
 assert.equal(lesson.reviewVersion,j.reviewCandidateVersion);
 assert.equal(db.experience(q.id).verifiedSolution,false);
});
test('broader simultaneous objections invalidate narrow reuse and mismatched issue scopes fail',async t=>{
 const {add,run}=setup(t);
 const j=await run(add().id,(v,r,p)=>{
  if(JSON.parse(p.split('\n').at(-1)).proposal?.round!==0)return;
  if(r==='review:developer')block(v,'implementation');
  if(r==='review:auditor')block(v);
 });
 assert.equal(j.events.length,30);assert.equal(j.feedback.length,2);
 const paused=await run(add().id,(v,r)=>{if(r==='qa')block(v,'layout');});
 assert.equal(paused.status,'PAUSED');assert.equal(paused.ownerReview,undefined);
});
test('two localized corrections may chain without inventing completion events',async t=>{
 const {add,run}=setup(t);
 const j=await run(add().id,(v,r,p)=>{
  if(r==='review:designer'&&JSON.parse(p.split('\n').at(-1)).proposal.round<2)block(v,'layout');
 });
 assert.equal(stats(j).reviewStatus,'FIXTURE_ONLY');
 assert.equal(j.events.length,39);assert.equal(j.events.filter(e=>e.role==='developer').length,1);
 assert.equal(stats(j).roleMetrics.find(x=>x.role==='developer').reused,2);
 assert.equal(j.events.filter(e=>e.role.startsWith('review:')).length,21);
});
test('a damaged carried report cannot resume, teach or manufacture a review',async t=>{
 const {add,run,db,alter}=setup(t);
 const q=add();let veto=true;
 const first=await run(q.id,(v,r)=>{
  if(veto&&r==='designer'){veto=false;block(v,'layout');}
  else if(r==='designer')throw Error('interrupted');
 });
 assert.equal(first.status,'PAUSED');alter(q.id,j=>j.outputs.developer.summary='corrupt');
 let calls=0;const stopped=await run(q.id,()=>{calls++;});
 assert.equal(stopped.status,'BLOCKED');assert.equal(calls,0);
 assert.throws(()=>db.experience(q.id));assert.deepEqual(add().dispatchPlan.lessons,[]);
});
test('a changed plan cannot run and a changed archive cannot teach the next job',async t=>{
 const {add,run,alter,db}=setup(t);
 const a=add();alter(a.id,j=>j.dispatchPlan.reviewOrder.reverse());
 assert.equal((await run(a.id)).status,'BLOCKED');
 const b=add();await run(b.id,(v,r)=>{if(r==='auditor')block(v);});
 alter(b.id,j=>j.history[0].auditor.note='changed');
 assert.throws(()=>db.experience(b.id));assert.deepEqual(add().dispatchPlan.lessons,[]);
});
test('persistent scoped recall after SQLite reopen never injects prior raw text',async t=>{
 const {add,run,dir,db}=setup(t);
 const a=add();await run(a.id,(v,r)=>{if(r==='auditor')block(v);});
 assert.equal(db.experience(a.id).lessons[0].outcome,'unresolved');
 const reopened=open(dir);
 try{
  const q=reopened.enqueue({task:'حسن تصميم الدخول',model:'fixture',source});
  assert.equal(q.dispatchPlan.lessons.length,1);
  assert.equal(q.dispatchPlan.lessons[0].role,'auditor');
  const seen=[];
  const j=await run(q.id,(v,r,p)=>seen.push(p));
  assert.equal(j.status,'PROPOSAL');assert.ok(!seen.join('').includes('private cause'));
  assert.ok(seen[0].includes('"outcome":"unresolved"'));
 }finally{reopened.close();}
 for(const x of [{independent:true},{scope:'another'},{source:'b'.repeat(40)},{task:'توثيق أعمال الفني'}])
  assert.deepEqual(add(x).dispatchPlan.lessons,[]);
});
test('three comparable jobs inform tie breaking without penalizing valid vetoes',async t=>{
 const {add,run}=setup(t);
 for(let i=0;i<3;i++){
  const q=add();let once=true;
  const paused=await run(q.id,(v,r)=>{if(r==='researcher'&&once){once=false;throw Error('offline');}});
  assert.equal(paused.status,'PAUSED');assert.equal((await run(q.id)).status,'PROPOSAL');
 }
 const plan=add().dispatchPlan;
 assert.equal(plan.reliability.researcher.samples,3);
 assert.equal(plan.reliability.researcher.rate,67);
 assert.equal(plan.reviewOrder[0],'designer');assert.equal(plan.reviewOrder.at(-1),'researcher');
});
test('synthetic evidence, dependency order, generated range instructions and device states are evaluated',async t=>{
 const {add,run,db}=setup(t);const spec=sample();
 const q=add({spec});assert.equal(add({spec}).id,q.id);
 const other=sample();other.rules[0].through=6;
 assert.notEqual(add({spec:other}).id,q.id);
 const j=await run(q.id);const e=db.experience(j.id);
 assert.equal(j.status,'PROPOSAL');assert.equal(stats(j).reviewStatus,'FIXTURE_ONLY');
 assert.deepEqual(e.sample.order,['priority','queue']);
 assert.deepEqual(e.sample.program[0],['if-input-lte-return',4,'normal']);
 assert.equal(e.sample.record.sourceVerified,false);assert.equal(e.sample.replay.length,4);
 assert.ok(j.outputs.documentation.summary.includes(e.sample.record.caseDigest));
 assert.equal(j.ownerReview.content.taskContractVersion,j.taskContractVersion);
 assert.equal(j.implementationAuthorized,false);
});
test('every specialist stops a failing immutable sample at its stage without redundant retries',async t=>{
 const {add,run,db}=setup(t);
 for(const [role,change,count] of [
  ['researcher',x=>x.references[1].value='conflict',1],
  ['architect',x=>x.modules[1].needs.push('queue'),2],
  ['developer',x=>x.rules.reverse(),4],
  ['designer',x=>x.screens[0].states.pop(),4],
  ['qa',x=>x.cases.pop(),6],
  ['auditor',x=>x.constraints.paid=true,6]
 ]){
  const spec=sample();change(spec);
  const j=await run(add({spec,independent:true}).id);
  assert.equal(j.status,'BLOCKED',role);assert.equal(j.events.length,count);
  assert.equal(j.lastError,'SAMPLE_NEEDS_CORRECTION');assert.equal(j.outputs[role].decision,'BLOCK');
  assert.equal(db.experience(j.id).lessons[0].role,role);assert.equal(j.ownerReview,null);
 }
});
test('saved oracles catch a removed case, allow an explicit revision and replay the corrected plan',async t=>{
 const {add,run,db}=setup(t);
 const spec=sample();spec.cases.push({input:7,expected:'urgent'});
 const first=await run(add({spec}).id);assert.equal(first.status,'PROPOSAL');
 const changed=sample();changed.rules=[{through:7,result:'normal'},{through:10000,result:'urgent'}];
 changed.cases=[0,7,8,10000].map(input=>({input,expected:input<=7?'normal':'urgent'}));
 assert.equal(inspect(changed).decision,'FIXTURE_ONLY');
 const failed=await run(add({spec:changed}).id);
 assert.equal(failed.status,'BLOCKED');
 assert.ok(failed.outputs.qa.summary.includes('REPEATED_REGRESSION'));
 const e=db.experience(failed.id);
 assert.ok(e.sample.recalled.some(x=>x.input===5&&x.actual!==x.expected));
 assert.ok(!e.sample.recalled.some(x=>x.input===7));
 const corrected=await run(add({spec}).id);
 assert.equal(corrected.status,'PROPOSAL');assert.ok(db.experience(corrected.id).reproducedFixes.length>0);
 const independent=await run(add({spec:changed,independent:true}).id);
 assert.equal(independent.status,'PROPOSAL');
});
test('bounded synthetic instructions reject unsupported code and invalid claims',t=>{
 const {add}=setup(t);
 const spec=sample();spec.rules[0].script='not executable';
 assert.throws(()=>add({spec}));assert.throws(()=>add({spec:sample(),mode:'solo'}));
 const invalid=sample();invalid.references[0].date='2026-02-31';
 assert.ok(inspect(invalid).findings.researcher.includes('INVALID_DATE'));
});
test('ordinary process runs admitted local workspace and replays the missed boundary',()=>{
 const result=require('node:child_process').spawnSync(process.execPath,
  [path.resolve(__dirname,'../bin/coordination-demo.cjs')],{encoding:'utf8',timeout:15000});
 assert.equal(result.status,0,result.stderr);
 const data=JSON.parse(result.stdout);
 assert.deepEqual(data.map(x=>x.planAccepted),[true,false,true]);
 assert.deepEqual(data.map(x=>x.reviews),[7,0,7]);
 assert.deepEqual(data[2].verifiedByReplay,[5]);
 assert.ok(data.every(x=>x.ownerApproved===false));
});
test('queued followers pick up new lessons at first start and keep a pinned plan on retry',async t=>{
 const {add,run}=setup(t);
 const first=add();const next=add({task:'حسن تصميم الدخول'});
 assert.equal(next.dispatchPlan.lessons.length,0);
 await run(first.id,(v,r)=>{if(r==='auditor')block(v);});
 const paused=await run(next.id,(v,r)=>{if(r==='designer')throw Error('interruption');});
 assert.equal(paused.dispatchPlan.lessons[0].role,'auditor');
 const done=await run(next.id);assert.equal(done.status,'PROPOSAL');
 assert.deepEqual(done.dispatchPlan,paused.dispatchPlan);
 assert.equal(done.taskContractVersion,paused.taskContractVersion);
});
