'use strict';
// Explicit offline gate after the existing program-tree-v3 team flow.
// No provider, worker, filesystem, remote transport, or approval executor.
const roles=require('./roles.json');
const {candidatePacket,reviewPacket}=require('./program-tree.cjs');
const {resolveOfflineScope,canonical,digest}=require('../core/standalone-scope.cjs');
const {evaluateCreativeReview}=require('./creative-review.cjs');
const reviewers=Object.freeze(roles.roles.map(r=>r.id));
const contributors=Object.freeze([...reviewers,'brian']);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(v));
const own=(v,k)=>Object.hasOwn(v,k);
const exact=(v,ks)=>object(v)&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>own(v,k));
const text=(v,max=1200)=>typeof v==='string'&&v.trim().length>=8&&Buffer.byteLength(v,'utf8')<=max;
const norm=v=>v.trim().toLocaleLowerCase('en-US').replace(/\s+/g,' ');
const unique=a=>new Set(a).size===a.length;
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{1,63}$/.test(v);
const refs=(v,known)=>Array.isArray(v)&&v.length>0&&v.length<=10&&unique(v)&&v.every(x=>known.has(x));
const shaPin=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|sha256:[a-f0-9]{64})$/.test(v)&&
 !/^(?:sha256:)?0+$/.test(v);
const denied=reason=>({ok:false,status:'BLOCKED_PRECODE_REVIEW',reason,
 ownerReviewReady:false,ownerApproved:false,implementationAuthorized:false,
 releaseAuthorized:false,operationalExecutionEnabled:false});

function inspectPlan(context,job){
 const binding=resolveOfflineScope(context);
 if(!binding.ok)return denied(binding.reason);
 if(!object(job)||job.mode!=='team'||job.status!=='PROPOSAL'||
    job.source!==binding.scope.sourceSha||job.scope!==binding.scope.projectId||
    job.workflowVersion!==roles.workflowVersion||
    typeof job.id!=='string'||!/^[a-zA-Z0-9_.:-]{1,100}$/.test(job.id)||
    !text(job.task,4500)||typeof job.model!=='string'||!/^[\w.:-]{1,75}$/.test(job.model)||/cloud/i.test(job.model)||
    typeof job.identity!=='string'||!job.identity.trim()||job.identity.length>200||
    (job.model!=='fixture'&&job.identity==='fixture')||
    !Number.isInteger(job.round)||job.round<0||job.round>roles.maxCorrectionRounds||
    job.ownerApproved!==false||job.implementationAuthorized!==false||job.releaseAuthorized!==false||
    !exact(job.outputs,contributors)||!exact(job.reviews,reviewers))
  return denied('INVALID_OR_UNSCOPED_TEAM_PLAN');
 // Never accept cached claim, previous approvals, nor loose review objects.
 if(!contributors.every(k=>{
  const o=job.outputs[k],tree=['architect','brian'].includes(k);
  return exact(o,tree?['decision','summary','note','tree']:['decision','summary','note'])&&
   o.decision==='OK'&&typeof o.summary==='string'&&o.summary.trim()&&o.summary.length<=1800&&
   typeof o.note==='string'&&o.note.length<=300;
 }))return denied('INVALID_TEAM_ROLE_OUTPUT');
 if(!reviewers.every(r=>exact(job.reviews[r],['decision','summary','note','reviewVersion'])&&
    job.reviews[r].decision==='OK'&&typeof job.reviews[r].summary==='string'&&
    job.reviews[r].summary.trim()&&job.reviews[r].summary.length<=1800&&
    typeof job.reviews[r].note==='string'&&job.reviews[r].note.length<=300))
  return denied('MISSING_OR_BLOCKED_TREE_REVIEW');
 let packet,reviewed;
 try{
  packet=candidatePacket(job);reviewed=reviewPacket(job);
 }catch{return denied('INVALID_TEAM_TREE');}
 if(!packet||!reviewed||reviewed.version!==packet.version||
    job.reviewCandidateVersion!==packet.version||
    !exact(job.ownerReview,['schema','version','content','reviews','status','ownerApproved','implementationAuthorized','releaseAuthorized'])||
    job.ownerReview.schema!==reviewed.schema||job.ownerReview.status!==reviewed.status||
    job.ownerReview.version!==packet.version||
    job.ownerReview.ownerApproved!==false||job.ownerReview.implementationAuthorized!==false||
    job.ownerReview.releaseAuthorized!==false||!object(job.ownerReview.content)||
    !object(job.ownerReview.reviews)||digest(job.ownerReview.content)!==digest(packet.content)||
    digest(job.ownerReview.reviews)!==digest(reviewed.reviews))
  return denied('STALE_OR_MISSING_EXACT_TREE_REVIEWS');
 const taskDigest=digest({schema:'brain-task-binding-v1',scope:binding.scope,
  jobId:job.id,task:job.task,source:job.source,workflowVersion:job.workflowVersion});
 return {ok:true,status:'EXACT_TREE_BINDING_ONLY',binding:{
  scopeVersion:binding.scopeVersion,taskDigest,planVersion:packet.version},
  scope:binding.scope,plan:packet.content,treeReviews:reviewed.reviews,
  fixture:job.model==='fixture',reviewEvidenceAuthenticated:false,ownerReviewReady:false,ownerApproved:false,
  implementationAuthorized:false,releaseAuthorized:false,operationalExecutionEnabled:false};
}

function validEvidence(x){
 if(!exact(x,['id','reference','checkedDate','observation','limitations'])||
  !id(x.id)||x.id==='plan'||typeof x.reference!=='string'||x.reference.length>400||
  typeof x.checkedDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.checkedDate)||
  !text(x.observation)||!text(x.limitations))return false;
 const n=new Date(x.checkedDate+'T00:00:00.000Z');
 if(!Number.isFinite(n.valueOf())||n.toISOString().slice(0,10)!==x.checkedDate)return false;
 if(/^provided:[a-zA-Z0-9_.:-]{1,100}$/.test(x.reference))return true;
 try{const u=new URL(x.reference);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname&&!u.hash;}
 catch{return false;}
}
function baseSubmission(s){
 if(!exact(s,['userGoal','constraints','evidence','roleIdeas','competitors','designerAlternatives',
  'chosenAlternativeId','decisionRationale','copiedAssets'])||
  !text(s.userGoal)||!text(s.constraints)||!text(s.decisionRationale)||s.copiedAssets!==false||
  !Array.isArray(s.evidence)||s.evidence.length>20||!s.evidence.every(validEvidence)||
  !unique(s.evidence.map(x=>x.id))||!unique(s.evidence.map(x=>norm(x.reference))))
  return null;
 // 'plan' refers to the recomputed local exact plan, not an invented citation.
 return new Set(['plan',...s.evidence.map(x=>x.id)]);
}
function nonvisualIdeas(s,known){
 return exact(s.roleIdeas,contributors)&&contributors.every(k=>
  exact(s.roleIdeas[k],['idea','rationale','tradeoff','acceptance','evidenceRefs'])&&
  ['idea','rationale','tradeoff','acceptance'].every(f=>text(s.roleIdeas[k][f]))&&
  refs(s.roleIdeas[k].evidenceRefs,known))&&unique(contributors.map(k=>norm(s.roleIdeas[k].idea)));
}
function materialDesign(axes,alternatives,known){
 return Array.isArray(axes)&&axes.length===alternatives.length&&
  axes.every(x=>exact(x,['id','layoutStructure','interactionSequence','materialDifference','visualOnly','evidenceRefs'])&&
   id(x.id)&&alternatives.some(a=>a.id===x.id)&&x.visualOnly===false&&
   ['layoutStructure','interactionSequence','materialDifference'].every(k=>text(x[k]))&&
   refs(x.evidenceRefs,known))&&unique(axes.map(x=>x.id))&&
  unique(axes.map(x=>norm(x.layoutStructure)))&&unique(axes.map(x=>norm(x.interactionSequence)));
}
function technicalOptions(options,applicable,chosen,known){
 if(!Array.isArray(options))return false;
 if(!applicable)return options.length===0&&chosen===null;
 return options.length>=2&&options.length<=8&&
  options.every(x=>exact(x,['id','approach','benefit','tradeoff','acceptance','evidenceRefs'])&&id(x.id)&&
   ['approach','benefit','tradeoff','acceptance'].every(k=>text(x[k]))&&refs(x.evidenceRefs,known))&&
  unique(options.map(x=>x.id))&&unique(options.map(x=>norm(x.approach)))&&
  options.some(x=>x.id===chosen);
}

function buildPrecodeDraft(context,job,creative){
 const plan=inspectPlan(context,job);
 if(!plan.ok)return plan;
 if(!exact(creative,['binding','applicability','submission','materialAxes','technicalAlternatives',
  'roleAlternatives','reconciliation'])||
  !exact(creative.binding,['scopeVersion','taskDigest','planVersion'])||
  !Object.keys(plan.binding).every(k=>creative.binding[k]===plan.binding[k]))
  return denied('CREATIVE_BINDING_MISMATCH');
 const a=creative.applicability,s=creative.submission,known=baseSubmission(s);
 if(!known||!exact(a,['mode','reason','lockStatus','protectedEvidenceRefs',
  'protectedBaselineVersion','preservationPlan','changesProtectedFlow','alternativesApplicable','lockStatement'])||
  !['design-change','non-design','locked-unchanged'].includes(a.mode)||
  !text(a.reason)||a.lockStatement!==plan.plan.tree.exclusionsAndLocks||typeof a.alternativesApplicable!=='boolean'||
  a.changesProtectedFlow!==false||!Array.isArray(a.protectedEvidenceRefs))
  return denied('INVALID_DESIGN_APPLICABILITY_OR_LOCKS');
 if(a.lockStatus==='locked-unchanged'){
  if(a.mode!=='locked-unchanged'||!shaPin(a.protectedBaselineVersion)||
   !refs(a.protectedEvidenceRefs,new Set(s.evidence.map(x=>x.id)))||
   !text(a.preservationPlan))return denied('LOCKED_BASELINE_PRESERVATION_REQUIRED');
 }else if(a.lockStatus!=='unlocked'||a.mode==='locked-unchanged'||
   a.protectedBaselineVersion!==null||a.protectedEvidenceRefs.length!==0||a.preservationPlan!==null)
  return denied('UNKNOWN_OR_CONTRADICTORY_BASELINE');
 let creativeVersion;
 if(a.mode==='design-change'){
  if(!a.alternativesApplicable||!Array.isArray(creative.technicalAlternatives)||
     creative.technicalAlternatives.length!==0)return denied('DESIGN_ALTERNATIVES_REQUIRED');
  const evaluated=evaluateCreativeReview(context,s);
  if(!evaluated.ok)return denied(evaluated.reason);
  if(!materialDesign(creative.materialAxes,s.designerAlternatives,known))
   return denied('MATERIALLY_DIFFERENT_DESIGN_STRUCTURES_REQUIRED');
  creativeVersion=evaluated.version;
 }else{
  // Non-visual or protected unchanged design: never force competitor citations,
  // visual redesign or borrowed reference assets into technical tasks.
  if(!nonvisualIdeas(s,known)||!Array.isArray(s.competitors)||s.competitors.length||
     !Array.isArray(s.designerAlternatives)||s.designerAlternatives.length||
     !Array.isArray(creative.materialAxes)||creative.materialAxes.length||
     !technicalOptions(creative.technicalAlternatives,a.alternativesApplicable,s.chosenAlternativeId,known))
   return denied('NONVISUAL_ALTERNATIVE_OR_ROLE_EVIDENCE_REQUIRED');
  creativeVersion=digest({schema:'brain-nonvisual-creativity-v1',scope:plan.scope,submission:s});
 }
 // Every role offers at least one reasoned alternative; if the flow is locked,
 // a preserve-current-behavior alternative is legitimate, not a redesign.
 if(!exact(creative.roleAlternatives,contributors)||!contributors.every(k=>{
  const v=creative.roleAlternatives[k];
  return exact(v,['alternative','whyNotChosen','evidenceRefs'])&&text(v.whyNotChosen)&&refs(v.evidenceRefs,known)&&
   (v.alternative===null?!a.alternativesApplicable:
    text(v.alternative)&&norm(v.alternative)!==norm(s.roleIdeas[k].idea));
 })||!unique(contributors.map(k=>creative.roleAlternatives[k].alternative)
   .filter(v=>v!==null).map(norm)))return denied('ROLE_SPECIFIC_REASONED_ALTERNATIVES_REQUIRED');
 const r=creative.reconciliation;
 if(!exact(r,['chosenAlternativeId','rationale','roleDispositions'])||
  r.chosenAlternativeId!==s.chosenAlternativeId||!text(r.rationale)||
  !exact(r.roleDispositions,contributors)||!contributors.every(k=>{
   const d=r.roleDispositions[k];
   return exact(d,['decision','reason','evidenceRefs'])&&['adopted','deferred','rejected'].includes(d.decision)&&
    text(d.reason)&&refs(d.evidenceRefs,known);
  })||!unique(contributors.map(k=>norm(r.roleDispositions[k].reason)))||
  r.roleDispositions.brian.decision!=='adopted')return denied('BRIAN_RECONCILIATION_INCOMPLETE');
 // Lock declarations/supplied evidence require human scrutiny; they do not
 // authenticate historic approval or prove preservation/novelty.
 const content=canonical({schema:'brain-precode-combined-review-v1',scope:plan.scope,
  binding:plan.binding,plan:plan.plan,treeReviews:plan.treeReviews,creativeVersion,creative});
 return {ok:true,status:'DRAFT_COMBINED_REVIEW_REQUIRED',version:digest(content),content,
  fixture:plan.fixture,evidenceVerifiedLive:false,originalityVerified:false,
  ownerReviewReady:false,ownerApproved:false,implementationAuthorized:false,
  releaseAuthorized:false,operationalExecutionEnabled:false};
}
function evaluatePrecodeGate(context,job,creative,reviews){
 const draft=buildPrecodeDraft(context,job,creative);
 if(!draft.ok)return draft;
 const known=new Set(['plan',...creative.submission.evidence.map(x=>x.id)]);
 if(!exact(reviews,reviewers))return denied('MISSING_COMBINED_SPECIALIST_REVIEWS');
 for(const role of reviewers){
  const r=reviews[role];
  if(!exact(r,['decision','reviewVersion','summary','evidenceRefs','limitations'])||
   r.reviewVersion!==draft.version||!['OK','BLOCK'].includes(r.decision)||!text(r.summary)||
   !text(r.limitations)||!refs(r.evidenceRefs,known))
   return denied('STALE_OR_INVALID_COMBINED_REVIEW');
  if(r.decision!=='OK')return denied('UNRESOLVED_COMBINED_SPECIALIST_OBJECTION');
 }
 const receipt=canonical({schema:'brain-precode-owner-decision-packet-v1',
  proposalVersion:draft.version,proposal:draft.content,reviews});
 return {ok:true,status:draft.fixture?'FIXTURE_ONLY':'PENDING_AUTHENTIC_OWNER_DECISION',
  proposalVersion:draft.version,ownerDecisionVersion:digest(receipt),content:receipt,
  reviewEvidenceAuthenticated:false,evidenceVerifiedLive:false,originalityVerified:false,
  structuralReviewComplete:true,readyForOwnerPresentation:!draft.fixture,ownerReviewReady:false,
  ownerApproved:false,implementationAuthorized:false,
  releaseAuthorized:false,operationalExecutionEnabled:false};
}
module.exports={inspectPlan,buildPrecodeDraft,evaluatePrecodeGate};
