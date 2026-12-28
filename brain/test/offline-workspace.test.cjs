'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {open}=require('../v3/engine.cjs');
const {FIELDS}=require('../team/program-tree.cjs');
const {workspaceReview}=require('../core/offline-workspace.cjs');
const source='dc6b1df9b561ce6ef808ab02834c0ddac0926ddc';
const identity={repository:'ibraheemodeh/Brain',branch:'main',activeImport:source,
 observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095'};
const reviewers=['researcher','architect','developer','designer','qa','auditor','documentation'];
const all=[...reviewers,'brian'];
const request={...identity,targetProjectId:'fixture-alpha'};
function setup(t,kind='synthetic-unlocked'){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'brain-workspace-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const d of ['projects','projects/fixture-alpha','projects/fixture-beta','jobs'])fs.mkdirSync(path.join(root,d));
 const marker={schema:'brain-offline-sandbox-v1',purpose:'synthetic-local-review-only',identity,
  projects:[{id:'fixture-alpha',relativePath:'projects/fixture-alpha',kind},
   {id:'fixture-beta',relativePath:'projects/fixture-beta',kind:'synthetic-unlocked'}]};
 const file=path.join(root,'.brain-offline-sandbox.json');
 fs.writeFileSync(file,JSON.stringify(marker));
 return {root,marker,file};
}
async function actual(t,opts={}){
 const env=setup(t,opts.kind);
 const scope=workspaceReview(env.root,'scope',{identity:request});assert.equal(scope.ok,true);
 const db=open(path.join(env.root,'jobs'));
 let job;
 try{
  const q=db.enqueue({task:(opts.prefix??scope.taskPrefix)+(opts.task??'Synthetic maintenance review fixture task'),
   source,scope:'brain',model:'fixture'});
  const tree=Object.fromEntries(FIELDS.map(k=>[k,'Synthetic plan for '+k]));
  tree.exclusionsAndLocks=opts.kind==='synthetic-locked-game'?'Preserve exact supplied locked flow. No visual restyle.':'Synthetic unlocked fixture only.';
  const calls=[];
  job=await db.work({id:q.id,source,connect:async()=>({identity:'fixture',generate:async(prompt,role)=>{
   calls.push(role); const value={decision:'OK',summary:'Synthetic '+role+' proposal',note:'fixture only'};
   if(prompt.includes('Include "tree"'))value.tree=tree;
   if(role.startsWith('review:'))value.reviewVersion=JSON.parse(prompt.split('\n').at(-1)).reviewVersion;
   return {text:JSON.stringify(value),tokens:1};
  }})});
  assert.equal(calls.length,15);
 }finally{db.close();}
 assert.equal(job.status,'PROPOSAL');
 const packet={identity:request,jobId:job.id};
 return {...env,scope,job,packet};
}
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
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
test('actual V3 SQLite fixture, CLI scope/plan/draft/review with no database or target mutation',async t=>{
 const e=await actual(t),db=path.join(e.root,'jobs','work.sqlite'),before=sha(db);
 const invoke=(mode,packet)=>spawnSync(process.execPath,[path.join(__dirname,'../bin/workspace-review.cjs'),mode,'--sandbox',e.root],
  {input:JSON.stringify(packet),encoding:'utf8'});
 const scope=JSON.parse(invoke('scope',{identity:request}).stdout);assert.equal(scope.workspaceVersion,e.scope.workspaceVersion);
 const plan=JSON.parse(invoke('plan',e.packet).stdout);assert.equal(plan.ok,true);
 const creative=design(plan),draft=JSON.parse(invoke('draft',{...e.packet,creative}).stdout);assert.equal(draft.ok,true);
 const packet={...e.packet,creative,reviews:combined(draft.version)};
 const child=invoke('review',packet),r=JSON.parse(child.stdout);assert.equal(child.status,0);assert.equal(r.status,'FIXTURE_ONLY');
 assert.match(r.workspaceDecisionVersion,/^sha256:[a-f0-9]{64}$/);
 for(const k of ['ownerReviewReady','ownerApproved','implementationAuthorized','releaseAuthorized','operationalExecutionEnabled','remoteWritesEnabled','legacyAuthorityGranted','readyForOwnerPresentation'])assert.equal(r[k],false);
 assert.equal(sha(db),before);assert.deepEqual(fs.readdirSync(path.join(e.root,'projects/fixture-alpha')),[]);
 assert.notEqual(invoke('approve',packet).status,0);assert.notEqual(invoke('review',{...packet,ownerApproved:true}).status,0);
});
test('admission identity, archive provenance, unknown project and cross-project job mismatch all refuse',async t=>{
 const e=await actual(t);
 for(const bad of [{...request,repository:'ibraheemodeh/fattet-l3bet'},{...request,activeImport:identity.observedArchiveHead},
  {...request,observedArchiveHead:source},{...request,targetProjectId:'fixture-nope'},
  {...request,targetProjectId:'../fixture-alpha'},{...request,targetProjectId:'fixture-beta'},
  {...request,approved:true}]){
  assert.equal(workspaceReview(e.root,'plan',{...e.packet,identity:bad}).ok,false);
 }
 assert.equal(workspaceReview(e.root,'plan',{...e.packet,jobId:'../../work.sqlite'}).ok,false);
 e.marker.projects.push({...e.marker.projects[0]});fs.writeFileSync(e.file,JSON.stringify(e.marker));
 assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);
});
test('changes to prior admitted registry invalidate task and no generic historical V3 fixture is accepted',async t=>{
 const e=await actual(t);e.marker.projects[1].kind='synthetic-locked-game';fs.writeFileSync(e.file,JSON.stringify(e.marker));
 assert.equal(workspaceReview(e.root,'plan',e.packet).reason,'JOB_NOT_BOUND_TO_ADMITTED_TARGET');
 const g=await actual(t,{prefix:''});assert.equal(workspaceReview(g.root,'plan',g.packet).ok,false);
});
test('missing role contributions, stale exact plan and stale combined reviews refuse',async t=>{
 const e=await actual(t),p=workspaceReview(e.root,'plan',e.packet),c=design(p);
 const d=workspaceReview(e.root,'draft',{...e.packet,creative:c});assert.equal(d.ok,true);
 const r=combined(d.version);
 delete r.qa;assert.equal(workspaceReview(e.root,'review',{...e.packet,creative:c,reviews:r}).ok,false);
 const altered=structuredClone(c);delete altered.submission.roleIdeas.designer;
 assert.equal(workspaceReview(e.root,'draft',{...e.packet,creative:altered}).ok,false);
 const changed=structuredClone(c);changed.reconciliation.rationale+=' additional edit';
 assert.equal(workspaceReview(e.root,'review',{...e.packet,creative:changed,reviews:combined(d.version)}).ok,false);
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path.join(e.root,'jobs/work.sqlite'));
 try{const j=structuredClone(e.job);j.outputs.brian.tree.completeModuleTree+=' stale change';
  db.prepare('UPDATE jobs SET body=? WHERE id=?').run(JSON.stringify(j),j.id);
 }finally{db.close();}
 assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);
});
test('registered locked-game fixture cannot claim unlocked design; unchanged locked review is structural only',async t=>{
 const e=await actual(t,{kind:'synthetic-locked-game'}),p=workspaceReview(e.root,'plan',e.packet);
 assert.equal(workspaceReview(e.root,'draft',{...e.packet,creative:design(p)}).reason,'PROJECT_LOCK_POLICY_MISMATCH');
 const c=nonvisual(p,{locked:true,applicable:true});
 const d=workspaceReview(e.root,'draft',{...e.packet,creative:c});assert.equal(d.ok,true);
 const r=workspaceReview(e.root,'review',{...e.packet,creative:c,reviews:combined(d.version)});assert.equal(r.status,'FIXTURE_ONLY');
 assert.equal(r.ownerApproved,false);
});
test('symlink, hard link, active journal, relative directory, and unknown modes fail closed',async t=>{
 const e=await actual(t),f=path.join(e.root,'jobs/work.sqlite');
 fs.writeFileSync(f+'-journal','unclean');
 assert.equal(workspaceReview(e.root,'plan',e.packet).reason,'ACTIVE_OR_UNCLEAN_JOB_JOURNAL');fs.unlinkSync(f+'-journal');
 fs.linkSync(f,f+'.copy');assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);fs.unlinkSync(f+'.copy');
 fs.renameSync(f,f+'.copy');fs.symlinkSync(f+'.copy',f);
 assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);fs.unlinkSync(f);fs.renameSync(f+'.copy',f);
 fs.renameSync(path.join(e.root,'projects/fixture-alpha'),path.join(e.root,'projects/original'));
 fs.symlinkSync(path.join(e.root,'projects/original'),path.join(e.root,'projects/fixture-alpha'));
 assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);
 assert.equal(workspaceReview('.', 'scope',{identity:request}).ok,false);
 assert.equal(workspaceReview(e.root,'execute',e.packet).ok,false);
});
test('stored forged owner approval and synthetic nonfixture identity cannot create standalone authority',async t=>{
 const e=await actual(t),{DatabaseSync}=require('node:sqlite'),f=path.join(e.root,'jobs/work.sqlite');
 for(const mutate of [j=>j.ownerApproved=true,j=>j.ownerReview.ownerApproved=true,j=>j.model='some-local-model',j=>j.identity='different-fixture']){
  const db=new DatabaseSync(f);
  try{const j=structuredClone(e.job);mutate(j);db.prepare('UPDATE jobs SET body=? WHERE id=?').run(JSON.stringify(j),j.id);}
  finally{db.close();}
  assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);
 }
});
test('dangling journal link refuses, unadmitted registries or escaping path declarations fail',async t=>{
 const e=await actual(t);const f=path.join(e.root,'jobs/work.sqlite-wal');
 fs.symlinkSync(path.join(e.root,'jobs/nonexistent'),f);
 assert.equal(workspaceReview(e.root,'plan',e.packet).reason,'ACTIVE_OR_UNCLEAN_JOB_JOURNAL');
 fs.unlinkSync(f);e.marker.projects[0].relativePath='projects/../fixture-alpha';fs.writeFileSync(e.file,JSON.stringify(e.marker));
 assert.equal(workspaceReview(e.root,'plan',e.packet).ok,false);
});

test('admitted offline plan returns task-specific advisory without changing databases, role contracts or authority',async t=>{
 const e=await actual(t,{task:'Synthetic Windows path collision review fixture'});
 const db=path.join(e.root,'jobs','work.sqlite'),before=sha(db);
 const child=spawnSync(process.execPath,[path.join(__dirname,'../bin/workspace-review.cjs'),'plan','--sandbox',e.root],{input:JSON.stringify(e.packet),encoding:'utf8'});
 assert.equal(child.status,0);
 const plan=JSON.parse(child.stdout);assert.equal(plan.ok,true);
 assert.equal(plan.reviewAdvice.status,'REVIEW_ADVICE_ONLY');
 assert.deepEqual(plan.reviewAdvice.matched.map(x=>x.id),['QA-NATIVE-FINAL-PATH-BOUNDARY-v1']);
 assert.deepEqual(plan.reviewAdvice.byRole.developer,['QA-NATIVE-FINAL-PATH-BOUNDARY-v1']);
 assert.deepEqual(plan.reviewAdvice.byRole.qa,['QA-NATIVE-FINAL-PATH-BOUNDARY-v1']);
 assert.deepEqual(plan.reviewAdvice.byRole.designer,[]);
 assert.equal(plan.reviewAdvice.executionAuthority,false);
 assert.equal(plan.implementationAuthorized,false);assert.equal(plan.ownerApproved,false);
 const creative=design(plan);
 const draft=workspaceReview(e.root,'draft',{...e.packet,creative});
 assert.equal(draft.ok,true);assert.equal(Object.hasOwn(draft,'reviewAdvice'),false);
 const review=workspaceReview(e.root,'review',{...e.packet,creative,reviews:combined(draft.version)});
 assert.equal(review.ok,true);assert.equal(review.status,'FIXTURE_ONLY');
 assert.equal(review.ownerApproved,false);assert.equal(review.implementationAuthorized,false);
 assert.equal(sha(db),before);assert.deepEqual(fs.readdirSync(path.join(e.root,'projects/fixture-alpha')),[]);
});
