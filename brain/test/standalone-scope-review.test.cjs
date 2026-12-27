'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path');
const {validatePolicy,resolveOfflineScope,historicalImportReference}=require('../core/standalone-scope.cjs');
const policy=require('../policy/standalone-scope.json');
const context=()=>({projectId:'brain',repository:'ibraheemodeh/Brain',branch:'main',
 sourceSha:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',intent:'offline-review'});
test('exact independent import is only declared offline scope, not approval or real checkout',()=>{
 const result=resolveOfflineScope(context());
 assert.equal(result.ok,true);
 assert.equal(result.scope.repository,'ibraheemodeh/Brain');
 assert.match(result.scopeVersion,/^sha256:[a-f0-9]{64}$/);
 for(const key of ['checkoutAuthenticated','ownerApproved','implementationAuthorized',
  'releaseAuthorized','operationalExecutionEnabled','remoteWritesEnabled'])assert.equal(result[key],false);
 assert.equal(result.bindingStatus,'REVIEW_BASELINE_ONLY');
 assert.equal(resolveOfflineScope({...context()}).scopeVersion,result.scopeVersion);
});
test('old Fattet identity is immutable provenance, never an operational target',()=>{
 const historic=historicalImportReference();
 assert.equal(historic.ok,true);assert.equal(historic.operationalTarget,false);
 assert.equal(historic.reference.repository,'ibraheemodeh/fattet-l3bet');
 assert.equal(historic.reference.sourceCommit,'d870aa2aba713651fd867a33c1e11db6e3816472');
 assert.equal(resolveOfflineScope({projectId:'fattet-l3bet',
  repository:historic.reference.repository,branch:historic.reference.branch,
  sourceSha:historic.reference.sourceCommit,intent:'offline-review'}).ok,false);
});
test('unknown project, other repo, ambiguous main, stale source, missing fields, extra approval all denied',()=>{
 const old={...context(),repository:'ibraheemodeh/fattet-l3bet'};
 const {intent,...missing}=context();
 for(const bad of [null,[],{},old,missing,{...context(),projectId:'game'},
  {...context(),repository:'ibraheemodeh/brain'},{...context(),branch:'brain/independent-lab'},
  {...context(),sourceSha:'0'.repeat(40)},{...context(),sourceSha:'a'.repeat(40)},
  {...context(),intent:'live'},{...context(),ownerApproved:true}]){
  const r=resolveOfflineScope(bad);assert.equal(r.ok,false);
  assert.equal(r.ownerApproved,false);assert.equal(r.operationalExecutionEnabled,false);
 }
});
test('no mutable config can grant a new repo, wildcard, future project, money, schedule or live actions',()=>{
 for(const mutate of [
  p=>p.operationalBaseline.repository='other/repo',p=>p.operationalBaseline.branch='*',
  p=>p.operationalBaseline.observedImportHead='a'.repeat(40),
  p=>p.historicalEvidence.repository='ibraheemodeh/Brain',
  p=>p.futureProjectRegistration='auto',p=>p.liveNetworkEnabled=true,
  p=>p.operationalExecutionEnabled=true,p=>p.paidApisEnabled=true,
  p=>p.remoteWritesEnabled=true,p=>p.scheduleEnabled=true,p=>p.ownerApprovalGranted=true,
  p=>p.extraProject={repository:'other/repo'},p=>delete p.ownerApprovalGranted]){
  const bad=structuredClone(policy);mutate(bad);
  assert.equal(validatePolicy(bad).ok,false);
  assert.equal(resolveOfflineScope(context(),bad).ok,false);
  assert.equal(historicalImportReference(bad).ok,false);
 }
 assert.equal(validatePolicy(null).ok,false);
});
test('actual CLI accepts check only and returns no execution or permission',()=>{
 const cli=path.join(__dirname,'../bin/standalone-review.cjs');
 const result=spawnSync(process.execPath,[cli,'check'],{encoding:'utf8',timeout:5000});
 assert.equal(result.status,0);const parsed=JSON.parse(result.stdout);
 assert.equal(parsed.status,'OFFLINE_POLICY_CHECK_ONLY');
 assert.equal(parsed.legacyExecutorWired,false);assert.equal(parsed.ownerApproved,false);
 for(const args of [[],['run'],['check','--repo','other/repo'],['check','--approve']]){
  const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,1);assert.match(r.stderr,/Only standalone-review/);
 }
});
