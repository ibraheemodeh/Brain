'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {studio}=require('../v8/studio.cjs');
const {present}=require('../v8/visual-review.cjs');
const {project,panel,combined,workProducts}=require('../v8/field-exam.cjs');
const {roles}=require('../v8/product-review.cjs');
const {inspect}=require('../v8/roles.cjs');
const image=join(__dirname,'../v8/mobile.png');
function reviewed(n=1) {
  const x=project(n);
  x.proposal.visual=createHash('sha256').update(readFileSync(image)).digest('hex');
  const {subject}=studio(x);
  x.reviews=roles.map(role=>({role,subject,reviewer:'fixture-'+role,decision:'OK',
    reason:'Synthetic test finding from '+role}));
  return x;
}
test('inspect keeps operators, decimal points and directions distinct',()=>{
  for(const [a,b] of [['!=','='],['>','>='],['4.5','4 5']]){
    const job=structuredClone(require('../v7/demo.json'));
    job.decision='Choose when '+a+' applies';
    job.alternative='Choose when '+b+' applies';
    assert.equal(inspect(job).status,'CHECKS_ONLY');
  }
});
test('existing director receives journey counterexamples without changing the software oracle',()=>{
  const job=structuredClone(require('../v7/demo.json'));
  job.journey=project(2).journey;
  const run=()=>require('../v8/director.cjs').prepare(job,require('../v8/demo-policy.json'));
  assert.equal(run().status,'CHECKS_ONLY');
  job.journey.traces[0][0][1]='sent';
  assert.equal(run().status,'BLOCKED');
  assert.deepEqual(run().reports.qa.journey.counterexample.actions,['dispatch']);
});
test('all roles retain simultaneous objections and isolated vetoes',()=>{
  assert.equal(panel(studio).retained,21);
  assert.equal(combined(studio).complete,3);
  assert.deepEqual(Object.values(workProducts(studio).hits),Array(8).fill(3));
});
test('changes to the visual or logic invalidate every earlier review',()=>{
  for (const key of ['visual','logic']) {
    const x=reviewed();
    x.proposal[key]=key==='visual'?'f'.repeat(64):'Require another deliberate confirmation.';
    assert.ok(studio(x).reports.auditor.issues.includes('STALE_REVIEW'));
  }
});
test('proposal cannot self-approve, substitute a direct shortcut or reuse reviewers',()=>{
  const x=reviewed();
  assert.throws(()=>studio({...x,ownerApproved:true}));
  x.journey=project(0).journey;
  x.reviews[1].reviewer=x.reviews[0].reviewer;
  x.reviews[2].reason='1';
  x.proposal.logic='.....x';
  const r=studio(x);
  for(const code of ['MISSING_LOGIC','FLOW_LENGTH_CONFLICT','EMPTY_REASON','REVIEWER_CONFLICT'])
    assert.ok(r.blockers.some(b=>b.issue===code));
});
test('digest alone cannot open handoff and a different image is refused',async()=>{
  const x=reviewed();
  assert.equal((await present(x)).status,'NEEDS_EVIDENCE');
  await assert.rejects(present(x,join(__dirname,'../v8/desktop.png')),/Wrong design image/);
});
test('event simulation catches regressions even with correct supplied transitions',async()=>{
  const r=await require('../v8/browser-drill.cjs').simulation();
  assert.deepEqual([r.controls,r.detected,r.browserExecuted],[3,3,false]);
});
test('different labels and retry loops can hide identical downstream choices',()=>{
  const {consequences}=require('../v8/consequence.cjs');
  const states=['home','a','b','c','d','done'];
  const paths=[['home','left','a'],['home','right','b'],['a','next','c'],['b','next','d'],
    ['c','retry','a'],['d','retry','b'],['c','finish','done'],['d','finish','done']];
  const run=()=>consequences(states,['done'],paths);
  assert.deepEqual(run().indistinguishable,['home']);
  paths.push(['d','change','a']);
  assert.equal(run().choices[0].distinctFutures,2);
});
