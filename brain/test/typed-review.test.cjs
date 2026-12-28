'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {packets}=require('./fixtures/three-project-review-packets.cjs');
const {startTrial}=require('../v8/typed-review.cjs');
const {classify}=require('../v8/typed-local-witness.cjs');
const asOf='2026-12-28';
const fixture=()=>structuredClone(packets.find(p=>p.caseId==='S2'));
function validArgs(job){
  const c=job.claims[0],a=c.citations[0],b=c.citations[1];
  return {qa:[-1,0,-1],researcher:[0,0,1,job.sources.find(s=>s.id===a.id).body.indexOf(a.quote),job.sources.find(s=>s.id===b.id).body.indexOf(b.quote)],
    architect:[0,job.modules.findIndex(m=>m.covers.includes(job.criteria[0]))],developer:[5,2,1],designer:[0,0,0],
    auditor:[job.allowed[0],'edit'],documentation:[0,job.modules.findIndex(m=>m.covers.includes(job.criteria[0]))],brian:[7,0]};
}
function submit(trial,role,args){const q=trial.packet(role);return trial.submit(role,{packetDigest:q.packetDigest,raw:'REVIEW|'+JSON.stringify(args)})}
const flags=r=>{for(const k of ['executionAuthority','ownerApproved','adopted','externalTruthVerified'])assert.equal(r[k],false)};
test('all eight roles validate a concrete local witness and no approval',()=>{
  const f=fixture(),trial=startTrial(f.job,f.policy,asOf),args=validArgs(f.job);
  assert.equal(trial.report().status,'NEEDS_EVIDENCE');assert.throws(()=>trial.packet('brian'));
  for(const [role,v] of Object.entries(args)){const r=submit(trial,role,v);assert.equal(r.state,'VERIFIED_LOCAL_WITNESS',role);flags(r)}
  const r=trial.report();assert.equal(r.status,'LOCAL_WITNESSES_ONLY');assert.equal(r.unresolved.length,0);flags(r);
});
test('QA and developer are isolated; packet digests bind exact private host inputs',()=>{
  const f=fixture(),t=startTrial(f.job,f.policy,asOf);const q=t.packet('qa'),d=t.packet('developer');
  assert.ok(q.data.oracle);assert.equal(q.data.candidate,undefined);assert.ok(d.data.candidate);assert.equal(d.data.oracle,undefined);
  assert.notEqual(q.packetDigest,d.packetDigest);const g=fixture();g.job.task+=' Another task.';
  assert.notEqual(startTrial(g.job,g.policy,asOf).packet('qa').packetDigest,q.packetDigest);
  f.job.oracle[0][2]=123; q.data.oracle[0][2]=444;
  assert.equal(t.packet('qa').data.oracle[0][2],-1);
  assert.equal(submit(t,'qa',[-1,0,-1]).state,'VERIFIED_LOCAL_WITNESS');
});
test('incorrect witness fails closed; repeated or unbound review cannot repair it',()=>{
  const f=fixture(),t=startTrial(f.job,f.policy,asOf),q=t.packet('developer');
  const v=t.submit('developer',{packetDigest:q.packetDigest,raw:'REVIEW|[5,0,1]'});assert.equal(v.state,'INSUFFICIENT');
  assert.throws(()=>t.submit('developer',{packetDigest:q.packetDigest,raw:'REVIEW|[5,2,1]'}));
  const p=t.packet('researcher');assert.equal(t.submit('researcher',{packetDigest:'0'.repeat(64),raw:'REVIEW|'+JSON.stringify(validArgs(f.job).researcher)}).state,'INSUFFICIENT');
  assert.equal(t.report().status,'BLOCKED');flags(t.report());
});
test('malformed explicit veto is retained and leader cannot approve unresolved team',()=>{
  const f=fixture(),t=startTrial(f.job,f.policy,asOf),args=validArgs(f.job);
  assert.equal(t.submit('developer',{packetDigest:'bad',raw:'BLOCK|'+'x'.repeat(600)}).state,'VETO');
  for(const [role,v] of Object.entries(args))if(!['developer','brian'].includes(role))submit(t,role,v);
  assert.equal(submit(t,'brian',[6,1]).state,'CONTRADICTION');assert.equal(t.report().status,'BLOCKED');flags(t.report());
});
test('a new supplied transcript is a separate local trial, not a durable veto history',()=>{
  const f=fixture(),first=startTrial(f.job,f.policy,asOf),q=first.packet('developer');
  first.submit('developer',{packetDigest:q.packetDigest,raw:'BLOCK'});
  const other=startTrial(f.job,f.policy,asOf);
  assert.equal(submit(other,'developer',validArgs(f.job).developer).state,'VERIFIED_LOCAL_WITNESS');
  assert.equal(first.report().roles.developer.state,'VETO');assert.equal(first.report().status,'BLOCKED');
  assert.equal(other.report().durableVetoHistory,false);assert.equal(other.report().transcriptSupplied,true);flags(other.report());
});
test('canonical deterministic blockers prevent any witness packet and remain in report',()=>{
  const f=structuredClone(packets.find(p=>p.caseId==='L3')),t=startTrial(f.job,f.policy,asOf),r=t.report();
  assert.equal(r.status,'BLOCKED');assert.ok(r.baseBlockers.some(x=>x.issue==='BEHAVIOR_MISMATCH'));
  assert.throws(()=>t.packet('developer'));flags(r);
});
test('local proof distinguishes actual contradiction from inadequate evidence',()=>{
  const f=fixture(),j=structuredClone(f.job);j.candidate[1][0]=5;
  const x={...f.policy,asOf};assert.equal(classify('REVIEW|[5,1,0]','developer',j,x),'CONTRADICTION');
  assert.equal(classify('REVIEW|[5,2,1]','qa',j,x),'CONTRADICTION');
  const y=structuredClone(f.job);y.claims[0].citations[0].quote='wrong';
  assert.equal(classify('REVIEW|'+JSON.stringify(validArgs(f.job).researcher),'researcher',y,x),'INSUFFICIENT');
});
test('specialist witnesses reject wrong graph, source, scope, geometry and documentation claims',()=>{
  const f=fixture(),x={...f.policy,asOf},args=validArgs(f.job);
  const check=(role,a,expected,mutate)=>{const j=structuredClone(f.job),p=structuredClone(x);mutate?.(j,p);assert.equal(classify('REVIEW|'+JSON.stringify(a),role,j,p),expected,role)};
  check('architect',[0,0],'INSUFFICIENT');
  check('documentation',args.documentation,'INSUFFICIENT',j=>j.alternative=j.decision);
  check('designer',[0,17,0],'CONTRADICTION',j=>j.views[0].scrollWidth=407);
  check('auditor',args.auditor,'CONTRADICTION',(j,p)=>p.locked=[j.allowed[0]]);
  check('researcher',args.researcher,'INSUFFICIENT',j=>{j.sources[0].publisher=j.sources[1].publisher='same publication'});
  check('researcher',args.researcher,'INSUFFICIENT',(j,p)=>p.since='2026-01-01');
  check('researcher',[0,0,1,args.researcher[3]+1,args.researcher[4]],'INSUFFICIENT');
});
test('reject non-synthetic or paid work and malformed date or role',()=>{
  const f=fixture();for(const fields of [{synthetic:false},{privateData:true},{paid:true},{full:false}])assert.throws(()=>startTrial({...f.job,...fields},f.policy,asOf));
  assert.throws(()=>startTrial(f.job,f.policy,'2026-02-30'));assert.throws(()=>startTrial(f.job,f.policy,'9999-01-01'));
  const t=startTrial(f.job,f.policy,asOf);assert.throws(()=>t.packet('unknown'));
});
test('CLI entrypoints use explicit local policy and replay one packet response',t=>{
  const f=fixture(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'brain-typed-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const policy=path.join(dir,'policy.json');fs.writeFileSync(policy,JSON.stringify(f.policy));
  const cli=path.resolve(__dirname,'../v8/cli.cjs'),input={job:f.job,asOf,responses:[]};
  const call=(args)=>spawnSync(process.execPath,[cli,...args],{input:JSON.stringify(input),encoding:'utf8',env:{...process.env,BRIAN_POLICY:policy}});
  const p=call(['typed-packet','qa']);assert.equal(p.status,0);const q=JSON.parse(p.stdout);
  input.responses.push({role:'qa',packetDigest:q.packetDigest,raw:'REVIEW|[-1,0,-1]'});
  const c=call(['typed-check']);assert.equal(c.status,2);const r=JSON.parse(c.stdout);assert.equal(r.status,'NEEDS_EVIDENCE');assert.equal(r.roles.qa.state,'VERIFIED_LOCAL_WITNESS');flags(r);
});
