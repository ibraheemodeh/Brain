'use strict';
// An offline proposal namespace, NOT checkout authentication, permission,
// network configuration, or a switch that activates a legacy executor.
const {createHash}=require('node:crypto');
const packaged=require('../policy/standalone-scope.json');
const expected={
 schemaVersion:1,policyVersion:'brain-offline-scope-review-v1',
 operationalBaseline:{projectId:'brain',repository:'ibraheemodeh/Brain',
  branch:'main',observedImportHead:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc'},
 historicalEvidence:{projectId:'fattet-l3bet',repository:'ibraheemodeh/fattet-l3bet',
  branch:'brain/independent-lab',sourceCommit:'d870aa2aba713651fd867a33c1e11db6e3816472',
  purpose:'immutable-import-provenance'},
 futureProjectRegistration:'explicit-owner-reviewed-change-required',
 permittedIntent:'offline-review',operationalExecutionEnabled:false,
 liveNetworkEnabled:false,paidApisEnabled:false,scheduleEnabled:false,
 remoteWritesEnabled:false,ownerApprovalGranted:false
};
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(v));
function keys(v,wanted){
 if(!record(v))return false;
 const k=Reflect.ownKeys(v);
 return k.every(x=>typeof x==='string')&&k.length===wanted.length&&
  wanted.every(x=>Object.hasOwn(v,x));
}
function sameShape(v,e){
 if(!record(e))return v===e;
 return keys(v,Object.keys(e))&&Object.keys(e).every(k=>sameShape(v[k],e[k]));
}
function validatePolicy(policy=packaged){
 if(!sameShape(policy,expected))return {ok:false,reason:'OFFLINE_SCOPE_POLICY_MISMATCH'};
 return {ok:true};
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(record(value))return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
function digest(value){
 return 'sha256:'+createHash('sha256').update(JSON.stringify(canonical(value)),'utf8').digest('hex');
}
function denied(reason){
 return {ok:false,reason,ownerApproved:false,implementationAuthorized:false,
  operationalExecutionEnabled:false,remoteWritesEnabled:false,releaseAuthorized:false};
}
function resolveOfflineScope(context,policy=packaged){
 if(!validatePolicy(policy).ok)return denied('OFFLINE_SCOPE_POLICY_MISMATCH');
 if(!keys(context,['projectId','repository','branch','sourceSha','intent']))
  return denied('MISSING_OR_AMBIGUOUS_SCOPE');
 const b=policy.operationalBaseline;
 if(context.projectId!==b.projectId||context.repository!==b.repository||
    context.branch!==b.branch||context.sourceSha!==b.observedImportHead||
    context.intent!==policy.permittedIntent)
  return denied('UNREGISTERED_OR_STALE_OFFLINE_SCOPE');
 const scope={schema:'brain-offline-scope-v1',policyVersion:policy.policyVersion,
  projectId:b.projectId,repository:b.repository,branch:b.branch,
  sourceSha:b.observedImportHead,intent:policy.permittedIntent};
 return {ok:true,scope,scopeVersion:digest(scope),
  bindingStatus:'REVIEW_BASELINE_ONLY',checkoutAuthenticated:false,
  ownerApproved:false,implementationAuthorized:false,operationalExecutionEnabled:false,
  remoteWritesEnabled:false,releaseAuthorized:false};
}
function historicalImportReference(policy=packaged){
 if(!validatePolicy(policy).ok)return denied('OFFLINE_SCOPE_POLICY_MISMATCH');
 return {ok:true,reference:{...policy.historicalEvidence},operationalTarget:false,
  evidenceVerifiedLive:false,ownerApproved:false,implementationAuthorized:false,
  operationalExecutionEnabled:false,remoteWritesEnabled:false,releaseAuthorized:false};
}
module.exports={validatePolicy,resolveOfflineScope,historicalImportReference,canonical,digest};
