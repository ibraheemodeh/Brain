'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {open}=require('../v3/engine.cjs');
const {FIELDS,candidatePacket,reviewPacket}=require('../team/program-tree.cjs');
const {inspectPlan,buildPrecodeDraft,evaluatePrecodeGate}=require('../team/precode-review-gate.cjs');
const source='dc6b1df9b561ce6ef808ab02834c0ddac0926ddc';
const context=()=>({projectId:'brain',repository:'ibraheemodeh/Brain',branch:'main',
 sourceSha:source,intent:'offline-review'});
const reviewers=['researcher','architect','developer','designer','qa','auditor','documentation'];
const all=[...reviewers,'brian'];
async function actualFixture(t,{locked=false,model='fixture'}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'precode-fixture-'));
 const db=open(dir);
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
 const tree=Object.fromEntries(FIELDS.map(k=>[k,'Synthetic plan for '+k]));
 tree.exclusionsAndLocks=locked?'Preserve exact supplied locked flow. No visual restyle.':
  'Synthetic unlocked Brain task; no protected game source changes.';
 db.enqueue({task:'Synthetic pre-code maintenance review only',source,scope:'brain',model});
 const calls=[];
 const job=await db.work({source,connect:async()=>({
  identity:model==='fixture'?'fixture':'synthetic-nonfixture-shape',generate:async(prompt,role)=>{
   calls.push(role);const value={decision:'OK',summary:'Synthetic '+role+' proposal',note:'fixture-only note'};
   if(prompt.includes('Include "tree"'))value.tree=tree;
   if(role.startsWith('review:'))value.reviewVersion=JSON.parse(prompt.split('\n').at(-1)).reviewVersion;
   return {text:JSON.stringify(value),tokens:1};
  }
 })});
 assert.equal(job.status,'PROPOSAL');assert.equal(calls.length,15);
 assert.equal(Object.keys(job.ownerReview.reviews).length,7);
 return job;
}
function design(plan){
 const evidence=[
  {id:'ref-a',reference:'provided:synthetic-a',checkedDate:'2026-12-27',
   observation:'Fictional comparison A uses queue layout',limitations:'Fixture only, not real source verification'},
  {id:'ref-b',reference:'provided:synthetic-b',checkedDate:'2026-12-27',
   observation:'Fictional comparison B uses chronological view',limitations:'Fixture only, not real source verification'}];
 const roleIdeas=Object.fromEntries(all.map((k,i)=>[k,{idea:k+' distinct synthetic improvement '+i,
   rationale:'Synthetic user benefit rationale',tradeoff:'Potential additional interaction',
   acceptance:'Measure completion and error rate',evidenceRefs:['ref-a']}]));
 const submission={userGoal:'Choose an original maintenance review interaction',
  constraints:'Synthetic task only, keep all existing game locks untouched',
  evidence,roleIdeas,copiedAssets:false,decisionRationale:'Prefer queue flow to reduce task switching',
  competitors:[
   {name:'Fictional A',dimension:'Task overview',strength:'Compact queue view',gap:'Limited context explanation',
    originalOpportunity:'Separate context from active action',evidenceRefs:['ref-a']},
   {name:'Fictional B',dimension:'Checklist recovery',strength:'Chronological entries',gap:'Long navigation depth',
    originalOpportunity:'Restore focus after interrupted actions',evidenceRefs:['ref-b']}],
  designerAlternatives:[
   {id:'queue-view',concept:'Original queue with staged detail preview',
    userBenefit:'Reduce context switching across tasks',tradeoff:'Less visible historical detail',
    accessibilityPlan:'Keyboard focus order and screen reader labels',usabilityTest:'Measure task completion and focus order',
    distinctFromReference:'New preview behavior rather than copied layout',evidenceRefs:['ref-a']},
   {id:'timeline-view',concept:'Original chronological context workflow',
    userBenefit:'Show sequence of checkpoints',tradeoff:'Requires vertical navigation',
    accessibilityPlan:'Semantic timeline labels and responsive RTL',usabilityTest:'Measure search time and missed events',
    distinctFromReference:'Chronological grouping with distinct navigation',evidenceRefs:['ref-b']}],
  chosenAlternativeId:'queue-view'};
 return {binding:plan.binding,applicability:{mode:'design-change',reason:'This synthetic task explicitly compares two flows',
  lockStatus:'unlocked',lockStatement:plan.plan.tree.exclusionsAndLocks,protectedEvidenceRefs:[],
  protectedBaselineVersion:null,preservationPlan:null,changesProtectedFlow:false,alternativesApplicable:true},
  submission,materialAxes:[
   {id:'queue-view',layoutStructure:'Master detail queue with pinned context panel',
    interactionSequence:'Select task then inspect detail then return focus to queue',materialDifference:'Persistent queue context distinguishes this layout',
    visualOnly:false,evidenceRefs:['ref-a']},
   {id:'timeline-view',layoutStructure:'Single chronological timeline with grouped events',
    interactionSequence:'Navigate ordered events then expand checkpoint then continue sequence',materialDifference:'Timeline navigation rather than master detail',
    visualOnly:false,evidenceRefs:['ref-b']}],
  technicalAlternatives:[],roleAlternatives:Object.fromEntries(all.map(k=>[k,{
   alternative:k+' alternate proposed approach',whyNotChosen:'Less suitable than primary idea under stated constraints',
   evidenceRefs:['plan']} ])),reconciliation:{chosenAlternativeId:'queue-view',
   rationale:'Reconcile all role contributions and prefer queue navigation subject to review',
   roleDispositions:Object.fromEntries(all.map(k=>[k,{decision:k==='developer'?'deferred':'adopted',
    reason:'Reconcile '+k+' contribution and explain its particular tradeoff explicitly',evidenceRefs:['plan']}]))}};
}
function nonvisual(plan,{locked=false,applicable=true}={}){
 const x=design(plan),a=x.applicability,s=x.submission;
 a.mode=locked?'locked-unchanged':'non-design';
 a.reason=locked?'Preserve the approved flow unchanged; no visual alternative is applicable.':
   'Technical-only regression work; visual comparison is not applicable.';
 a.alternativesApplicable=applicable;
 if(locked){
  a.lockStatus='locked-unchanged';a.protectedEvidenceRefs=['lock-doc'];a.protectedBaselineVersion='a'.repeat(40);
  a.preservationPlan='Keep exact protected flow, reject any changed rules and require separate authenticated consent.';
 }
 s.evidence=locked?[{id:'lock-doc',reference:'provided:synthetic-lock',checkedDate:'2026-12-27',
  observation:'Synthetic declared locked baseline for this negative test',limitations:'Not an authenticated owner approval'}]:[];
 s.competitors=[];s.designerAlternatives=[];x.materialAxes=[];
 for(const role of all)s.roleIdeas[role].evidenceRefs=['plan'];
 s.chosenAlternativeId=applicable?'safe-check':null;
 s.decisionRationale='Preserve all visual behavior and select technical work only when relevant.';
 x.reconciliation.chosenAlternativeId=s.chosenAlternativeId;
 x.technicalAlternatives=applicable?[
  {id:'safe-check',approach:'Add a scoped assertion-only validation',benefit:'Detect regression without changing flow',
   tradeoff:'Requires test fixture work',acceptance:'Prove unchanged approved behavior',evidenceRefs:['plan']},
  {id:'compare-log',approach:'Compare existing exact recorded output offline',benefit:'Reuse historical evidence',
   tradeoff:'May lack a fresh runtime observation',acceptance:'Report any missing actual runtime evidence',evidenceRefs:['plan']}
 ]:[];
 return x;
}
const combined=(version)=>Object.fromEntries(reviewers.map(role=>[role,{decision:'OK',reviewVersion:version,
 summary:'Synthetic combined review for '+role,evidenceRefs:['plan'],limitations:'Fixture review is not authentic owner approval'}]));
test('actual V3 SQLite fixture output is bound to exact task/tree and all eight creative roles with seven combined reviews',async t=>{
 const job=await actualFixture(t);const p=inspectPlan(context(),job);assert.equal(p.ok,true);
 assert.equal(p.binding.planVersion,candidatePacket(job).version);
 const d=buildPrecodeDraft(context(),job,design(p));assert.equal(d.ok,true);
 assert.equal(d.content.plan.task,job.task);assert.equal(d.content.binding.taskDigest,p.binding.taskDigest);
 assert.equal(Object.keys(d.content.creative.reconciliation.roleDispositions).length,8);
 assert.equal(d.ownerApproved,false);
 const result=evaluatePrecodeGate(context(),job,design(p),combined(d.version));
 assert.equal(result.ok,true);assert.equal(result.status,'FIXTURE_ONLY');
 assert.match(result.ownerDecisionVersion,/^sha256:[a-f0-9]{64}$/);
 for(const key of ['ownerReviewReady','readyForOwnerPresentation','ownerApproved','implementationAuthorized','releaseAuthorized','operationalExecutionEnabled'])
  assert.equal(result[key],false);
});
test('technical-only real fixture needs no competitor citations, may use exact local plan and reasoned options',async t=>{
 const job=await actualFixture(t),p=inspectPlan(context(),job);
 const s=nonvisual(p);const d=buildPrecodeDraft(context(),job,s);assert.equal(d.ok,true);
 assert.equal(d.content.creative.submission.evidence.length,0);
 assert.equal(d.content.creative.submission.competitors.length,0);
 assert.equal(d.content.creative.technicalAlternatives.length,2);
 const noAlt=nonvisual(p,{applicable:false});
 for(const role of all){noAlt.roleAlternatives[role].alternative=null;
  noAlt.roleAlternatives[role].whyNotChosen=role+' finds no distinct alternative within this constrained task';}
 assert.equal(buildPrecodeDraft(context(),job,noAlt).ok,true);
 for(const mutate of [v=>v.technicalAlternatives.pop(),v=>v.submission.competitors.push({name:'invented'}),
  v=>v.submission.designerAlternatives.push({concept:'unrequested redesign'}),
  v=>v.submission.roleIdeas.qa.evidenceRefs=['fabricated'],v=>v.applicability.reason='']){
  const bad=nonvisual(p);mutate(bad);assert.equal(buildPrecodeDraft(context(),job,bad).ok,false);
 }
});
test('declared locked unchanged flow requires pinned evidence and exact lock text, forbids visual restyle',async t=>{
 const job=await actualFixture(t,{locked:true}),p=inspectPlan(context(),job);
 const q=nonvisual(p,{locked:true,applicable:false});assert.equal(buildPrecodeDraft(context(),job,q).ok,true);
 for(const mutate of [v=>v.applicability.mode='design-change',v=>v.applicability.changesProtectedFlow=true,
  v=>v.applicability.protectedEvidenceRefs=[],v=>v.applicability.protectedBaselineVersion='0'.repeat(40),
  v=>v.applicability.lockStatement='Different lock statement',v=>v.applicability.preservationPlan='',
  v=>v.submission.designerAlternatives.push({concept:'unrequested visual redesign'})]){
  const bad=nonvisual(p,{locked:true,applicable:false});mutate(bad);
  assert.equal(buildPrecodeDraft(context(),job,bad).ok,false);
 }
});
test('wrong repo, old and new archive-only SHA, missing old review, stale cached plan, forged approvals and solo all block',async t=>{
 const job=await actualFixture(t);
 for(const c of [{...context(),repository:'ibraheemodeh/fattet-l3bet'},
  {...context(),sourceSha:'2597ab18dcff69fa5b99489597fabdc557a59095'},
  {...context(),projectId:'another-project'}])assert.equal(inspectPlan(c,job).ok,false);
 for(const mutate of [j=>j.source='b'.repeat(40),j=>j.scope='another',
  j=>delete j.reviews.qa,j=>j.outputs.brian.tree.completeModuleTree+=' edited',
  j=>j.ownerReview.content.tree.completeModuleTree+=' cached edited',
  j=>j.ownerReview.status='APPROVED',j=>j.ownerReview.approved=true,
  j=>j.reviewCandidateVersion='sha256:'+'0'.repeat(64),
  j=>j.ownerApproved=true,j=>j.outputs.designer.authorized=true,
  j=>j.mode='solo',j=>j.status='PAUSED']){
   const bad=structuredClone(job);mutate(bad);assert.equal(inspectPlan(context(),bad).ok,false);
 }
});
test('material axes and every role alternative, including Brian reconciliation, are mandatory',async t=>{
 const job=await actualFixture(t),p=inspectPlan(context(),job);
 for(const mutate of [v=>v.materialAxes[1].layoutStructure=v.materialAxes[0].layoutStructure,
  v=>v.materialAxes[1].interactionSequence=v.materialAxes[0].interactionSequence,
  v=>v.materialAxes[1].visualOnly=true,v=>delete v.roleAlternatives.auditor,
  v=>v.roleAlternatives.designer.alternative=v.submission.roleIdeas.designer.idea,
  v=>v.roleAlternatives.designer.alternative=v.roleAlternatives.researcher.alternative,
  v=>v.roleAlternatives.qa.alternative=null,
  v=>delete v.reconciliation.roleDispositions.documentation,
  v=>v.reconciliation.roleDispositions.brian.decision='rejected',
  v=>v.reconciliation.roleDispositions.qa.reason=v.reconciliation.roleDispositions.auditor.reason,
  v=>v.reconciliation.chosenAlternativeId='timeline-view',
  v=>v.submission.competitors.pop(),v=>v.submission.copiedAssets=true]){
  const bad=design(p);mutate(bad);assert.equal(buildPrecodeDraft(context(),job,bad).ok,false);
 }
});
test('task or plan edit and role, evidence, alternative or reconciliation edit invalidates combined reviews',async t=>{
 const job=await actualFixture(t),p=inspectPlan(context(),job);
 const c=design(p),d=buildPrecodeDraft(context(),job,c),old=combined(d.version);
 for(const mutate of [v=>v.submission.roleIdeas.qa.idea+=' changed',v=>v.submission.evidence[0].observation+=' revised',
  v=>v.submission.designerAlternatives[0].tradeoff+=' changed',v=>v.materialAxes[0].materialDifference+=' changed',
  v=>v.roleAlternatives.researcher.whyNotChosen+=' changed',v=>v.reconciliation.rationale+=' changed']){
  const edit=design(p);mutate(edit);
  const n=buildPrecodeDraft(context(),job,edit);assert.equal(n.ok,true);assert.notEqual(n.version,d.version);
  assert.equal(evaluatePrecodeGate(context(),job,edit,old).ok,false);
 }
 const modified=structuredClone(job);modified.task+=' newly scoped task';
 const newPacket=candidatePacket(modified);
 for(const role of reviewers)modified.reviews[role].reviewVersion=newPacket.version;
 modified.reviewCandidateVersion=newPacket.version;modified.ownerReview=reviewPacket(modified);
 const next=inspectPlan(context(),modified);
 assert.equal(next.ok,true);assert.notEqual(next.binding.taskDigest,p.binding.taskDigest);
 assert.equal(buildPrecodeDraft(context(),modified,c).ok,false);
});
test('missing or BLOCK combined review refuses; editing review metadata changes owner-decision version',async t=>{
 const job=await actualFixture(t),p=inspectPlan(context(),job),s=design(p),d=buildPrecodeDraft(context(),job,s);
 const r=combined(d.version),full=evaluatePrecodeGate(context(),job,s,r);assert.equal(full.ok,true);
 for(const mutate of [v=>delete v.qa,v=>v.auditor.decision='BLOCK',
  v=>v.designer.reviewVersion='sha256:'+'0'.repeat(64),
  v=>v.brian={decision:'OK'},v=>v.developer.evidenceRefs=['unknown'],v=>v.qa.approved=true]){
  const bad=combined(d.version);mutate(bad);assert.equal(evaluatePrecodeGate(context(),job,s,bad).ok,false);
 }
 r.researcher.summary+=' changed review note';
 const changed=evaluatePrecodeGate(context(),job,s,r);assert.equal(changed.ok,true);
 assert.equal(changed.proposalVersion,full.proposalVersion);assert.notEqual(changed.ownerDecisionVersion,full.ownerDecisionVersion);
});
test('synthetic nonfixture-shaped completed job can only be presented for authentic decision, not approved or verified',async t=>{
 const job=await actualFixture(t,{model:'local-test'}),p=inspectPlan(context(),job),s=design(p),d=buildPrecodeDraft(context(),job,s);
 const result=evaluatePrecodeGate(context(),job,s,combined(d.version));
 assert.equal(result.status,'PENDING_AUTHENTIC_OWNER_DECISION');assert.equal(result.readyForOwnerPresentation,true);
 assert.equal(result.reviewEvidenceAuthenticated,false);assert.equal(result.ownerReviewReady,false);
 assert.equal(result.ownerApproved,false);assert.equal(result.implementationAuthorized,false);
});
test('real stdin-only CLI plan/draft/review accepts exact artifact; no approval or arbitrary path command',async t=>{
 const job=await actualFixture(t),cli=path.join(__dirname,'../bin/precode-review.cjs');
 function invoke(flag,packet){
  const r=spawnSync(process.execPath,[cli,flag],{input:JSON.stringify(packet),encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
 }
 const p=invoke('--plan',{context:context(),job}),s=design(p);
 const d=invoke('--draft',{context:context(),job,creative:s});
 const r=invoke('--review',{context:context(),job,creative:s,reviews:combined(d.version)});
 assert.equal(r.status,'FIXTURE_ONLY');
 for(const flag of ['--approve','--execute','--file']){
  const refused=spawnSync(process.execPath,[cli,flag],{input:'{}',encoding:'utf8',timeout:5000});
  assert.equal(refused.status,1);
 }
 const denied=spawnSync(process.execPath,[cli,'--review'],{input:JSON.stringify({context:context(),job,creative:s,reviews:{}}),encoding:'utf8',timeout:5000});
 assert.equal(denied.status,1);assert.equal(JSON.parse(denied.stdout).ok,false);
});
