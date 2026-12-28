'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {review}=require('../v8/receipt-review.cjs');
const bench=require('./fixtures/receipt-gate-benchmark.cjs');
const {fixture}=require('../v8/lab-fixture.cjs');
const {prepare}=require('../v8/director.cjs');
const {PIN,profiles,runExperimental,bindingFor,parseLabOutput,filePin}=require('../v8/gguf-council.cjs');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const options=(f,extra={})=>({pin:PIN,binding:bindingFor(f.job,f.policy,f.receipt,f.receiptPolicy),...extra});
const run=(f,extra={})=>runExperimental(f.job,f.policy,f.receipt,f.receiptPolicy,options(f,extra));
const mock=(fn,events)=>async()=>{events.push('load');return {ask:async p=>{events.push(p);return fn(p)},close:async()=>{events.push('close')}}};
const good=p=>'REVIEW|'+Object.keys(p.choices)[0]+'|Supplied facts are consistent|Verify the bounded synthetic check';
const deny=async()=>{throw Error('Do not load engine')};
test('independent 44-case complex receipts match all frozen statuses and causes',async()=>{
  assert.equal(bench.manifestDigest,'6cd05570b327dd533438bf0fbf638be282ce0acefd8a90e3c59e7a61a9fbd54a');
  const r=await bench.run(review);assert.equal(r.correct,44);assert.equal(r.falseClears,0);assert.ok(r.passed);
});
test('clean complex job independently checks 20,001 cases and 12 modules',()=>{
  const f=fixture(),r=prepare(f.job,f.policy);
  assert.equal(r.status,'CHECKS_ONLY');assert.equal(r.reports.qa.tested,20001);assert.equal(r.reports.qa.failed,0);
  assert.equal(r.reports.architect.order.length,12);assert.equal(r.brief.reviewOrder.length,8);
});
test('blocked receipt does not construct engine',async()=>{
  const f=fixture();f.receipt.releaseReceipt.build='old';
  const r=await run(f,{createEngine:deny});assert.equal(r.status,'BLOCKED');assert.equal(r.attempts.length,0);
});
test('missing backup evidence does not construct engine',async()=>{
  const f=fixture();f.receipt.backupReceipt=null;
  const r=await run(f,{createEngine:deny});assert.equal(r.status,'NEEDS_EVIDENCE');assert.equal(r.attempts.length,0);
});
test('receipt exact project and build revision bound',async()=>{
  for(const k of ['project','revision']){const f=fixture();f.job[k]='other';const r=await run(f,{createEngine:deny});assert.equal(r.status,'BLOCKED')}
});
test('cleared record for changed path subset cannot be reused',async()=>{
  const f=fixture();f.receipt.proposedChanges.pop();const r=await run(f,{createEngine:deny});
  assert.equal(r.status,'BLOCKED');assert.equal(r.preflight.blockers.some(b=>b.field==='changed_paths'),true);
});
test('same revision cannot replace bound job or receipt',async()=>{
  const f=fixture();const binding=f.binding;f.job.task+=' Another record.';
  const r=await run(f,{binding,createEngine:deny});assert.equal(r.status,'BLOCKED');
  assert.ok(r.preflight.blockers.some(b=>b.field==='input_binding'));
  const g=fixture();g.receipt.checks.reverse();
  assert.equal((await run(g,{binding:g.binding,createEngine:deny})).status,'BLOCKED');
});
test('missing binding cannot trigger model',async()=>{
  const f=fixture();const r=await runExperimental(f.job,f.policy,f.receipt,f.receiptPolicy,{pin:PIN,createEngine:deny});
  assert.equal(r.status,'BLOCKED');assert.equal(r.attempts.length,0);
});
test('wrong preselected file SHA stops before any model call',async()=>{
  const f=fixture(),r=await run(f,{pin:'f'.repeat(64),createEngine:deny});assert.equal(r.inference,'SKIPPED_ON_MODEL_PIN');
});
test('non-synthetic, private or paid jobs refused before model',async()=>{
  for(const [k,v] of [['synthetic',false],['privateData',true],['paid',true]]){const f=fixture();f.job[k]=v;await assert.rejects(run(f,{createEngine:deny}))}
});
test('legacy deterministic checks remain authoritative even after valid receipts',async()=>{
  const f=fixture();f.job.candidate[1][0]=5;
  const r=await run(f,{createEngine:deny});assert.equal(r.status,'BLOCKED');assert.equal(r.attempts.length,0);
  assert.ok(r.blockers.some(b=>b.issue==='BEHAVIOR_MISMATCH'));
});
test('one shared engine, sequential eight independent specialized role contexts',async()=>{
  const events=[];let active=0;const f=fixture();
  const r=await run(f,{createEngine:mock(async p=>{assert.equal(++active,1);await Promise.resolve();active--;return good(p)},events)});
  assert.equal(events[0],'load');assert.equal(events.at(-1),'close');assert.equal(events.length,10);
  assert.deepEqual(events.slice(1,-1).map(p=>p.role),['qa','researcher','architect','developer','designer','auditor','documentation','brian']);
  assert.equal(r.status,'ADVISORY_ONLY');assert.equal(r.distinctModels,1);
  assert.equal(r.configuredModelCount,1);assert.equal(r.executionAuthority,false);
  assert.equal(r.ownerApproved,false);assert.equal(r.adopted,false);
  const qa=events[1];assert.doesNotMatch(qa.instruction,/"candidate"|"opinions"/);
  assert.match(qa.instruction,/"oracle"/);
  for(const p of events.slice(1,-2)){assert.ok(p.instruction.includes(profiles[p.role]));if(p.role!=='qa')assert.doesNotMatch(p.instruction,/"oracle":/)}
  assert.match(events.at(-2).instruction,/"opinions"/);
});
test('role veto cannot be erased by leader and malformed veto survives',async()=>{
  const f=fixture(),events=[];
  const r=await run(f,{createEngine:mock(p=>p.role==='qa'?'BLOCK':good(p),events)});
  assert.equal(r.status,'BLOCKED');assert.ok(r.blockers.some(x=>x.owner==='qa'&&x.issue==='MODEL_OBJECTION'));
  assert.equal(r.ownerApproved,false);assert.equal(r.executionAuthority,false);
});
test('malformed or ungrounded outputs are never adopted',async()=>{
  const f=fixture(),events=[];
  const r=await run(f,{createEngine:mock(p=>p.role==='auditor'?'REVIEW|F99|Invented proof|Do something else':p.role==='brian'?'REVIEW|F01|pretend approval|claim ownerApproved true|extra':good(p),events)});
  assert.equal(r.status,'BLOCKED');assert.ok(r.blockers.length>=2);assert.equal(r.adopted,false);
  assert.throws(()=>parseLabOutput('REVIEW|F99|x|long enough',{choices:{}}));
});
test('engine unavailable is recorded without fallback to a remote provider or repeat load',async()=>{
  const f=fixture();let calls=0;
  const r=await run(f,{createEngine:async()=>{calls++;throw Error('unavailable')}});
  assert.equal(calls,1);assert.equal(r.status,'BLOCKED');assert.equal(r.attempts.length,8);assert.equal(r.distinctModels,0);
});
test('wrong local file and pin cannot instantiate runtime',async(t)=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brain-lab-pin-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const model=path.join(dir,'wrong.gguf');fs.writeFileSync(model,'not model');
  await assert.rejects(filePin(model,PIN));await assert.rejects(filePin(model,'abc'));
});
test('CLI receipt-check accepts explicit policy only and missing proof exits 2',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brain-receipt-cli-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f=fixture();const file=path.join(dir,'policy.json');fs.writeFileSync(file,JSON.stringify(f.receiptPolicy));f.receipt.backupReceipt=null;
  const cli=path.resolve(__dirname,'../v8/cli.cjs');
  const r=spawnSync(process.execPath,[cli,'receipt-check'],{input:JSON.stringify(f.receipt),encoding:'utf8',env:{...process.env,BRIAN_RECEIPT_POLICY:file}});
  assert.equal(r.status,2);const o=JSON.parse(r.stdout);assert.equal(o.status,'NEEDS_EVIDENCE');assert.equal(o.executionAuthority,false);
});
test('strict receipt lists reject holes, extra keys and noncanonical segments',()=>{
  const f=fixture();
  delete f.receipt.checks[0];
  assert.equal(review(f.receipt,f.receiptPolicy).status,'BLOCKED');
  const g=fixture();g.receipt.proposedChanges.foo='other';
  assert.equal(review(g.receipt,g.receiptPolicy).status,'BLOCKED');
  const h=fixture();h.receipt.proposedChanges=[' src/a.cjs'];h.receiptPolicy.allowedPaths=[' src/a.cjs'];
  assert.equal(review(h.receipt,h.receiptPolicy).status,'BLOCKED');
});
test('freshly bound partial or unrelated checklist cannot clear module acceptance',async()=>{
  const a=fixture();a.receipt.checks=a.receipt.checks.slice(0,1);
  assert.equal((await run(a,{createEngine:deny})).status,'NEEDS_EVIDENCE');
  const b=fixture();b.receipt.checks=[{id:'unrelated',requires:[],receipt:{build:b.job.revision,status:'passed'}}];
  assert.equal((await run(b,{createEngine:deny})).status,'BLOCKED');
  const c=fixture();c.receipt.checks.find(x=>x.id==='restore').requires=['backup'];
  assert.equal((await run(c,{createEngine:deny})).status,'BLOCKED');
});
test('quoted and backslash-bearing primary evidence remains a real serialized value',async()=>{
  const f=fixture();f.job.decision='Document says "quoted evidence" with path \\sample';
  const events=[];
  const r=await run(f,{createEngine:mock(p=>{
    if(p.role==='documentation'){
      const key=Object.keys(p.choices).find(k=>p.choices[k].includes('quoted evidence'));
      assert.ok(key);return 'REVIEW|'+key+'|Supplied decision is distinct|Verify the bounded evidence';
    }return good(p);
  },events)});
  assert.equal(r.status,'ADVISORY_ONLY');
  assert.match(r.opinions.documentation.evidence,/quoted evidence/);
});
test('every explicit malformed BLOCK is preserved as a veto',()=>{
  const p={choices:{F01:'actual supplied fact'}};
  for(const raw of ['BLOCK','BLOCK|F01|'+ 'x'.repeat(97)+'|verify next',
    'BLOCK|F01|reason|short','BLOCK|F01|'+ 'x'.repeat(600)+'|verify next'])
    assert.deepEqual(parseLabOutput(raw,p),{decision:'BLOCK'});
  assert.throws(()=>parseLabOutput('REVIEW|F01|'+ 'x'.repeat(97)+'|verify next',p));
});
test('developer receives actual candidate row semantics without QA oracle',async()=>{
  const f=fixture(),events=[];
  await run(f,{createEngine:mock(good,events)});
  const p=events.find(x=>x?.role==='developer');
  assert.match(p.instruction,/inclusiveUpper,outputCode/);assert.match(p.instruction,/first matching upper bound wins/);
  assert.match(p.instruction,/never invent a label-to-code mapping/);
  assert.doesNotMatch(p.instruction,/"oracle":/);
  assert.equal(p.choices.F01,'[-1,-1]');assert.ok(Object.values(p.choices).includes('[4,0]'));
  assert.ok(!Object.values(p.choices).includes(f.job.task));
});
test('researcher gets paired exact citations first and cannot merely repeat them',async()=>{
  const f=fixture(),events=[];
  const r=await run(f,{createEngine:mock(p=>{
    if(p.role==='researcher'){
      assert.equal(p.choices.F01,JSON.stringify(f.job.claims[0].citations));
      assert.ok(!Object.values(p.choices).includes(f.job.task));
      const evidence=Object.keys(p.choices).find(k=>p.choices[k]==='threshold 5');
      assert.ok(evidence);
      assert.throws(()=>parseLabOutput('REVIEW|'+evidence+'|THRESHOLD  5|Verify exact source',p));
      assert.throws(()=>parseLabOutput('REVIEW|'+evidence+'|threshold 5|Verify exact source',p));
      assert.equal(parseLabOutput('BLOCK|'+evidence+'|threshold 5|Verify exact source',p).decision,'BLOCK');
      return 'REVIEW|F01|Two supplied sources support the same threshold|Check scope and publisher independently';
    }
    return good(p);
  },events)});
  assert.equal(r.status,'ADVISORY_ONLY');assert.equal(r.opinions.researcher.evidence,JSON.stringify(f.job.claims[0].citations));
});
test('proven cross-bundle mismatch outranks missing evidence',async()=>{
  const f=fixture();f.receipt.backupReceipt=null;f.receipt.proposedChanges.pop();
  const r=await run(f,{createEngine:deny});
  assert.equal(r.status,'BLOCKED');assert.ok(r.preflight.blockers.some(x=>x.field==='changed_paths'));
  assert.ok(r.preflight.blockers.some(x=>x.field==='backupReceipt'));
  const g=fixture();g.receipt.backupReceipt=null;g.receipt.checks.find(x=>x.id==='restore').requires=['backup'];
  const q=await run(g,{createEngine:deny});
  assert.equal(q.status,'BLOCKED');assert.ok(q.preflight.blockers.some(x=>x.field==='required_checks'));
});
test('replay prior twelve fictional review scenarios using structured receipt fields',()=>{
  const previous=require('./fixtures/receipt-replay-12.json');
  const counts={CHECKS_ONLY:0,BLOCKED:0,NEEDS_EVIDENCE:0};
  for(const [_,r,v] of previous){
    const p={project:'replay-fictional',ownerScope:'review_only',buildCurrent:r.build_current,
      allowedPaths:['draft_settings','generated_summary'],lockedPaths:[],requiresBackupForMigration:true};
    const receipt=(build,status)=>status===true?{build,status:'passed'}:null;
    const record={project:p.project,synthetic:true,privateData:false,paid:false,
      proposedChanges:r.proposed_change==='none'?[]:[r.proposed_change],
      checks:r.checks.map(c=>({id:c.id,requires:c.requires,receipt:receipt(p.buildCurrent,c.receipt)})),
      releaseReceipt:r.build_receipt===null?null:receipt(r.build_receipt,true),
      migration:r.migration,backupReceipt:receipt(p.buildCurrent,r.backup_verified)};
    const expected={clear:'CHECKS_ONLY',block:'BLOCKED',needs_evidence:'NEEDS_EVIDENCE'}[v];
    assert.equal(review(record,p).status,expected);counts[expected]++;
  }
  assert.deepEqual(counts,{CHECKS_ONLY:4,BLOCKED:5,NEEDS_EVIDENCE:3});
});
