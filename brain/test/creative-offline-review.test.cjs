'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {evaluateCreativeReview,validPolicy}=require('../team/creative-review.cjs');
const policy=require('../policy/creative-review.json');
const context=()=>({projectId:'brain',repository:'ibraheemodeh/Brain',branch:'main',
 sourceSha:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',intent:'offline-review'});
function fixture(){
 const roles=['researcher','architect','developer','designer','qa','auditor','documentation','brian'];
 return {userGoal:'Synthetic example: choose a clear maintenance task flow',
  constraints:'Respect fictional approved layouts; no copying or release',
  copiedAssets:false,evidence:[
   {id:'ref-a',reference:'provided:synthetic-a',checkedDate:'2026-12-26',
    observation:'Fictional benchmark A uses a condensed queue',limitations:'Provided fixture; not real product evidence'},
   {id:'ref-b',reference:'provided:synthetic-b',checkedDate:'2026-12-26',
    observation:'Fictional benchmark B uses staged checklist',limitations:'Provided fixture; not real product evidence'}],
  roleIdeas:Object.fromEntries(roles.map((r,i)=>[r,{idea:r+' specific synthetic idea '+i,
   rationale:'Specific user benefit to be validated',tradeoff:'May need an additional step',
   acceptance:'Compare completion time and errors',evidenceRefs:['ref-a']}])) ,
  competitors:[
   {name:'Fictional A',dimension:'Task navigation',strength:'Compact queue view',gap:'Limited explanation',
    originalOpportunity:'Use a staged task summary',evidenceRefs:['ref-a']},
   {name:'Fictional B',dimension:'Checklist recovery',strength:'Clear completed states',gap:'Lost interruption context',
    originalOpportunity:'Restore a prior focus location',evidenceRefs:['ref-b']}],
  designerAlternatives:[
   {id:'queue-view',concept:'Original compact work queue with staged preview',
    userBenefit:'Reduce switching between screens',tradeoff:'Less room for details',
    accessibilityPlan:'Keyboard traversal and screen reader labels',
    usabilityTest:'Measure task completion and focus order',
    distinctFromReference:'Separate summary and context rather than imitate comparator layout',
    evidenceRefs:['ref-a']},
   {id:'timeline-view',concept:'Original chronological timeline with expanded context',
    userBenefit:'Show sequence of events and checkpoints',tradeoff:'Needs vertical scrolling',
    accessibilityPlan:'Responsive RTL and semantic timeline labels',
    usabilityTest:'Measure search time and lost context',
    distinctFromReference:'Chronological grouping with no copied navigation or assets',
    evidenceRefs:['ref-b']}],
  chosenAlternativeId:'queue-view',decisionRationale:'Choose the compact queue to minimize task switching; validate before owner review'};
}
test('eight distinct role proposals and two designer alternatives produce draft only, no verified claim',()=>{
 const r=evaluateCreativeReview(context(),fixture());
 assert.equal(r.ok,true);assert.equal(r.status,'DRAFT_OFFLINE_REVIEW_ONLY');
 assert.match(r.version,/^sha256:[a-f0-9]{64}$/);
 assert.equal(Object.keys(r.content.submission.roleIdeas).length,8);
 for(const k of ['originalityVerified','ownerReviewReady','ownerApproved','implementationAuthorized',
  'releaseAuthorized','operationalExecutionEnabled'])assert.equal(r[k],false);
 assert.equal(r.evidenceStatus,'provided-references-not-independently-verified');
});
test('scope, role ideas, alternatives and references are version-bound; textual change changes digest',()=>{
 const f=fixture(),a=evaluateCreativeReview(context(),f);
 const reordered=Object.fromEntries(Object.entries(f).reverse());
 assert.equal(evaluateCreativeReview(context(),reordered).version,a.version);
 f.roleIdeas.designer.idea+=' revised';const b=evaluateCreativeReview(context(),f);
 assert.notEqual(b.version,a.version);
 f.designerAlternatives[0].tradeoff+=' on smaller screens';assert.notEqual(evaluateCreativeReview(context(),f).version,b.version);
 f.evidence[0].limitations+=' still unverified';assert.notEqual(evaluateCreativeReview(context(),f).version,b.version);
 assert.equal(evaluateCreativeReview({...context(),sourceSha:'b'.repeat(40)},f).ok,false);
});
test('all roles must give their own specific idea and known evidence; no silent approval',()=>{
 for(const change of [x=>delete x.roleIdeas.auditor,
  x=>x.roleIdeas.brian.idea=x.roleIdeas.researcher.idea,
  x=>x.roleIdeas.designer.evidenceRefs=['unknown'],
  x=>x.roleIdeas.qa.acceptance='',
  x=>x.roleIdeas.developer.ownerApproved=true,
  x=>x.ownerApproved=true,x=>x.copiedAssets=true,x=>delete x.constraints]){
  const f=fixture();change(f);const r=evaluateCreativeReview(context(),f);
  assert.equal(r.ok,false);assert.equal(r.ownerApproved,false);assert.equal(r.implementationAuthorized,false);
 }
});
test('missing or duplicated references, competitors, options or accessibility refuse the draft',()=>{
 for(const change of [
  x=>x.evidence.pop(),x=>x.evidence[1].reference=x.evidence[0].reference,
  x=>x.evidence[0].checkedDate='2026-02-31',x=>x.evidence[0].reference='file:///private/file',
  x=>x.evidence[0].reference='https://user:password@example.invalid/',
  x=>x.competitors.pop(),x=>x.competitors[1].name=x.competitors[0].name,
  x=>x.competitors[1].evidenceRefs=['ref-a'],
  x=>x.designerAlternatives.pop(),x=>x.designerAlternatives[1].concept=x.designerAlternatives[0].concept,
  x=>delete x.designerAlternatives[0].accessibilityPlan,x=>x.designerAlternatives[0].usabilityTest='',
  x=>x.chosenAlternativeId='missing']){
  const f=fixture();change(f);assert.equal(evaluateCreativeReview(context(),f).ok,false);
 }
});
test('creative policy cannot lower role counts or minimums, claim proof, or permit implementation',()=>{
 for(const change of [p=>p.roleIds.pop(),p=>p.minimumDesignerAlternatives=1,
  p=>p.minimumCompetitorComparisons=1,p=>p.allowCopiedAssets=true,
  p=>p.allowImplementation=true,p=>p.allowOwnerApproval=true,
  p=>p.requireAccessibilityAndUsabilityCriteria=false,
  p=>p.claimVerification='verified']){
  const p=structuredClone(policy);change(p);assert.equal(validPolicy(p),false);
  assert.equal(evaluateCreativeReview(context(),fixture(),{creativePolicy:p}).ok,false);
 }
 assert.equal(evaluateCreativeReview(context(),fixture(),{creativePolicy:null}).ok,false);
 assert.equal(evaluateCreativeReview(context(),fixture(),{scopePolicy:null}).ok,false);
 assert.equal(evaluateCreativeReview(context(),fixture(),{ownerApproved:true}).ok,false);
 assert.equal(evaluateCreativeReview(context(),fixture(),null).ok,false);
});
