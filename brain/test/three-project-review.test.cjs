'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {packets,manifestDigest}=require('./fixtures/three-project-review-packets.cjs');
const {PIN,bindingFor,runExperimental}=require('../v8/gguf-council.cjs');
const {prepare}=require('../v8/director.cjs');

// Frozen fictional review scenarios. Never pass the answer key to a model.
const expected={S1:'BLOCKED',S2:'CHECKS_ONLY',S3:'NEEDS_EVIDENCE',
  M1:'NEEDS_EVIDENCE',M2:'BLOCKED',M3:'CHECKS_ONLY',L1:'CHECKS_ONLY',L2:'BLOCKED',L3:'BLOCKED'};
const byId=Object.fromEntries(packets.map(p=>[p.caseId,p]));
test('three fictional review projects and nine frozen packets remain unchanged',()=>{
  assert.equal(manifestDigest,'971b84a3e4a41037dad6a76e2a88bb0dc854682b43f5b0f53641f33abd99237c');
  assert.deepEqual(['S2','M3','L1'].map(id=>byId[id].job.modules.length),[4,8,15]);
});
test('all nine checks preserve advisory scope, and all six nonclear cases skip inference',async()=>{
  for(const p of packets){
    let constructed=0;
    const out=await runExperimental(p.job,p.policy,p.receipt,p.receiptPolicy,{
      pin:PIN,binding:bindingFor(p.job,p.policy,p.receipt,p.receiptPolicy),
      createEngine:async()=>{constructed++;return {ask:async p=>'REVIEW|'+Object.keys(p.choices)[0]+'|Synthetic consistency review|Recheck the supplied criteria'}}});
    const clean=expected[p.caseId]==='CHECKS_ONLY';
    assert.equal(out.status,clean?'ADVISORY_ONLY':expected[p.caseId],p.caseId);
    assert.equal(constructed,clean?1:0,p.caseId);
    for(const k of ['executionAuthority','ownerApproved','adopted'])assert.equal(out[k],false);
  }
});
test('all four numeric discrepancies have exact independent witnesses',()=>{
  const witnesses={S1:[[5,1,0]],M2:[[3,1,0],[9,1,2]],L3:[[8,2,1]]};
  for(const [id,rows] of Object.entries(witnesses)){
    const {job,policy}=byId[id]; const r=prepare(job,policy);
    assert.deepEqual(r.reports.qa.counterexamples.map(x=>[x.input,x.expected,x.actual]),rows);
    assert.equal(r.reports.qa.failed,rows.length);
    assert.equal(r.reports.qa.tested,20001);
  }
});
test('library defects retain distinct research and geometry blockers',()=>{
  const {job,policy}=byId.L3,r=prepare(job,policy);
  assert.ok(r.reports.researcher.issues.includes('PARTIAL_VALUE'));
  assert.equal(r.reports.researcher.externalTruthVerified,false);
  assert.deepEqual(r.reports.researcher.partialValues,[{claim:{text:'priority',truncated:false},sourceId:{text:'source-a',truncated:false},expected:{text:'8',truncated:false},quote:{text:'priority threshold 80',truncated:false}}]);
  assert.equal(r.reports.researcher.partialValuesTotal,1);
  assert.ok(r.reports.designer.issues.includes('OVERFLOW'));
  assert.equal(r.reports.designer.perDevice.find(x=>x.width===390).overhang,17);
});
test('bounded researcher witness list preserves the total and blocker',()=>{
  const p=structuredClone(byId.L3);
  const c=p.job.claims.find(x=>x.key==='priority');
  c.citations=Array.from({length:17},()=>structuredClone(c.citations)).flat();
  const r=prepare(p.job,p.policy).reports.researcher;
  assert.ok(r.issues.includes('PARTIAL_VALUE'));
  assert.equal(r.partialValuesTotal,17);assert.equal(r.partialValues.length,16);
});
test('unrelated invalid citation does not hide an independently matched partial value',()=>{
  const p=structuredClone(byId.L3);
  p.job.claims.find(c=>c.key==='new').citations[0].quote='new threshold 000';
  const out=prepare(p.job,p.policy),r=out.reports.researcher;
  assert.equal(out.status,'BLOCKED');
  assert.deepEqual(new Set(r.issues),new Set(['UNSUPPORTED_QUOTE','NEED_TWO_DISTINCT_SOURCES','PARTIAL_VALUE']));
  assert.equal(r.partialValuesTotal,1);
  assert.deepEqual(r.partialValues,[{claim:{text:'priority',truncated:false},sourceId:{text:'source-a',truncated:false},expected:{text:'8',truncated:false},quote:{text:'priority threshold 80',truncated:false}}]);
  assert.equal(r.externalTruthVerified,false);assert.equal(out.executionAuthority,false);assert.equal(out.ownerApproved,false);
});
test('an unvalidated partial-looking citation cannot become a diagnostic witness',()=>{
  const p=structuredClone(byId.L1);
  p.job.claims.find(c=>c.key==='priority').citations[0].quote='priority threshold 80';
  const r=prepare(p.job,p.policy).reports.researcher;
  assert.ok(r.issues.includes('UNSUPPORTED_QUOTE'));
  assert.ok(!r.issues.includes('PARTIAL_VALUE'));
  assert.equal(r.partialValues,undefined);
});
test('oversized rejected duplicate claim cannot borrow a validated citation witness',()=>{
  const p=structuredClone(byId.L1);
  const c=p.job.claims.find(c=>c.key==='priority');
  c.value='80';
  for(const ref of c.citations)ref.quote='priority threshold 80';
  for(const s of p.job.sources)s.body=s.body.replace('priority threshold 8','priority threshold 80');
  p.job.claims.push({key:'priority',value:'8',citations:Array.from({length:129},()=>structuredClone(c.citations[0]))});
  const r=prepare(p.job,p.policy).reports.researcher;
  assert.ok(r.issues.includes('INVALID_CLAIM'));
  assert.ok(!r.issues.includes('PARTIAL_VALUE'));assert.equal(r.partialValues,undefined);
});
test('invalid duplicate source cannot lend unvalidated quote evidence',()=>{
  const p=structuredClone(byId.L1);
  const c=p.job.claims.find(c=>c.key==='priority');
  c.citations[0].quote='priority threshold 80';
  const s=structuredClone(p.job.sources.find(s=>s.id==='source-a'));
  s.body=s.body.replace('priority threshold 8','priority threshold 80');
  p.job.sources.push(s);
  const r=prepare(p.job,p.policy).reports.researcher;
  assert.ok(r.issues.includes('INVALID_SOURCE'));assert.ok(r.issues.includes('UNSUPPORTED_QUOTE'));
  assert.ok(!r.issues.includes('PARTIAL_VALUE'));assert.equal(r.partialValues,undefined);
});
