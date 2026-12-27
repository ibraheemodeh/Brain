'use strict';
// Additive offline evidence format. It neither verifies external claims nor
// replaces the existing complete-tree + seven matching final-review workflow.
const policy=require('../policy/creative-review.json');
const roles=require('./roles.json');
const {resolveOfflineScope,digest,canonical}=require('../core/standalone-scope.cjs');
const ids=Object.freeze(['researcher','architect','developer','designer','qa',
 'auditor','documentation','brian']);
const own=(o,k)=>Object.hasOwn(o,k);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(v));
function exact(v,ks){
 return object(v)&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>own(v,k));
}
function text(v,max=1200){
 return typeof v==='string'&&v.trim().length>=8&&Buffer.byteLength(v,'utf8')<=max;
}
const norm=v=>v.trim().toLocaleLowerCase('en-US').replace(/\s+/g,' ');
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{1,63}$/.test(v);
function date(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const n=new Date(v+'T00:00:00.000Z');
 return Number.isFinite(n.valueOf())&&n.toISOString().slice(0,10)===v;
}
function reference(v){
 if(typeof v!=='string'||v.length>400)return false;
 if(/^provided:[a-zA-Z0-9_.:-]{1,100}$/.test(v))return true;
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&
   !!u.hostname&&!u.hash;}catch{return false;}
}
const unique=a=>new Set(a).size===a.length;
const refs=(v,known)=>Array.isArray(v)&&v.length>0&&v.length<=10&&
 unique(v)&&v.every(k=>known.has(k));
function validPolicy(p=policy){
 return exact(p,['schemaVersion','policyVersion','roleIds','minimumDesignerAlternatives',
  'minimumCompetitorComparisons','claimVerification','requireRoleSpecificProposal',
  'requireAccessibilityAndUsabilityCriteria','allowCopiedAssets','allowImplementation',
  'allowOwnerApproval'])&&p.schemaVersion===1&&p.policyVersion==='brain-creative-offline-review-v1'&&
  Array.isArray(p.roleIds)&&p.roleIds.length===ids.length&&p.roleIds.every((x,i)=>x===ids[i])&&
  roles.roles.length===7&&roles.roles.every((r,i)=>r.id===ids[i])&&
  p.minimumDesignerAlternatives===2&&p.minimumCompetitorComparisons===2&&
  p.claimVerification==='provided-references-not-independently-verified'&&
  p.requireRoleSpecificProposal===true&&p.requireAccessibilityAndUsabilityCriteria===true&&
  p.allowCopiedAssets===false&&p.allowImplementation===false&&p.allowOwnerApproval===false;
}
function evaluateCreativeReview(context,submission,options={}){
 const block=reason=>({ok:false,reason,status:'BLOCKED_OFFLINE_REVIEW',ownerReviewReady:false,
  ownerApproved:false,implementationAuthorized:false,releaseAuthorized:false,
  operationalExecutionEnabled:false});
 if(!object(options)||Reflect.ownKeys(options).some(k=>!['creativePolicy','scopePolicy'].includes(k))||
    (own(options,'creativePolicy')&&options.creativePolicy==null)||
    (own(options,'scopePolicy')&&options.scopePolicy==null))return block('CREATIVE_POLICY_MISMATCH');
 if(!validPolicy(own(options,'creativePolicy')?options.creativePolicy:policy))
  return block('CREATIVE_POLICY_MISMATCH');
 const binding=resolveOfflineScope(context,options.scopePolicy);
 if(!binding.ok)return block(binding.reason);
 if(!exact(submission,['userGoal','constraints','evidence','roleIdeas','competitors',
  'designerAlternatives','chosenAlternativeId','decisionRationale','copiedAssets']))
  return block('INVALID_CREATIVE_PACKET');
 if(!text(submission.userGoal)||!text(submission.constraints)||!text(submission.decisionRationale)||
    submission.copiedAssets!==false)return block('GOAL_LOCKS_OR_ORIGINALITY_MISSING');
 const evidence=submission.evidence;
 if(!Array.isArray(evidence)||evidence.length<2||evidence.length>20||
  !evidence.every(x=>exact(x,['id','reference','checkedDate','observation','limitations'])&&
   id(x.id)&&reference(x.reference)&&date(x.checkedDate)&&text(x.observation)&&text(x.limitations))||
  !unique(evidence.map(x=>x.id))||!unique(evidence.map(x=>norm(x.reference))))
  return block('INCOMPLETE_OR_DUPLICATE_EVIDENCE');
 const known=new Set(evidence.map(x=>x.id));
 const ideas=submission.roleIdeas;
 if(!exact(ideas,ids)||!ids.every(k=>exact(ideas[k],['idea','rationale','tradeoff','acceptance','evidenceRefs'])&&
  ['idea','rationale','tradeoff','acceptance'].every(f=>text(ideas[k][f]))&&refs(ideas[k].evidenceRefs,known))||
  !unique(ids.map(k=>norm(ideas[k].idea))))
  return block('MISSING_OR_DUPLICATE_ROLE_CONTRIBUTION');
 const comps=submission.competitors;
 if(!Array.isArray(comps)||comps.length<2||comps.length>8||
  !comps.every(x=>exact(x,['name','dimension','strength','gap','originalOpportunity','evidenceRefs'])&&
   typeof x.name==='string'&&x.name.trim().length>=2&&x.name.length<=100&&
   ['dimension','strength','gap','originalOpportunity'].every(k=>text(x[k]))&&refs(x.evidenceRefs,known))||
  !unique(comps.map(x=>norm(x.name)))||new Set(comps.flatMap(x=>x.evidenceRefs)).size<2)
  return block('DISTINCT_COMPETITOR_EVIDENCE_REQUIRED');
 const alternatives=submission.designerAlternatives;
 if(!Array.isArray(alternatives)||alternatives.length<2||alternatives.length>8||
  !alternatives.every(x=>exact(x,['id','concept','userBenefit','tradeoff','accessibilityPlan',
   'usabilityTest','distinctFromReference','evidenceRefs'])&&id(x.id)&&
   ['concept','userBenefit','tradeoff','accessibilityPlan','usabilityTest','distinctFromReference'].every(k=>text(x[k]))&&
   refs(x.evidenceRefs,known))||!unique(alternatives.map(x=>x.id))||
  !unique(alternatives.map(x=>norm(x.concept)))||
  !alternatives.some(x=>x.id===submission.chosenAlternativeId))
  return block('DISTINCT_DESIGN_ALTERNATIVES_AND_ACCESSIBILITY_REQUIRED');
 // Exact proposal digest binds the scoped evidence and all role contributions.
 const content=canonical({schema:'brain-creative-offline-review-v1',scope:binding.scope,
  scopeVersion:binding.scopeVersion,submission});
 return {ok:true,status:'DRAFT_OFFLINE_REVIEW_ONLY',version:digest(content),content,
  evidenceStatus:'provided-references-not-independently-verified',
  originalityVerified:false,ownerReviewReady:false,ownerApproved:false,
  implementationAuthorized:false,releaseAuthorized:false,operationalExecutionEnabled:false};
}
module.exports={validPolicy,evaluateCreativeReview};
