'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {review}=require('../v8/receipt-review.cjs');
const {subjectDigest,reviewDigest,roles}=require('../v8/product-review.cjs');
const {fixture}=require('../v8/lab-fixture.cjs');
const {bindingFor,runExperimental,PIN}=require('../v8/gguf-council.cjs');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const old='a'.repeat(64),current='b'.repeat(64);
const purpose='Original transport puzzle with meaningful routing choices and fair recoverability';
const productPolicy=()=>({
 baselineBuild:old,purpose,
 constraints:[{id:'preserve',statement:'Keep the approved baseline isolated and avoid paid shortcuts'}],
 criteria:[
  {id:'alternate',mode:'positive',action:'Choose east or west terminal with a distinct future state',baselineExpected:'same state',expected:'distinct states',mechanisms:[{axis:'routing',action:'Send a coach toward either available terminal'},{axis:'resource-allocation',action:'Reserve a scarce junction time slot'}]},
  {id:'fairness',mode:'positive',action:'Recognize a solvable choice using visible queue preview',baselineExpected:false,expected:true,mechanisms:[{axis:'constraints',action:'Inspect queue previews before dispatch'},{axis:'recovery',action:'Release a reserved slot before commitment'}]},
  {id:'invalid',mode:'negative',action:'Try dispatch into a full terminal with conflicting route',baselineExpected:false,expected:false,mechanisms:[]}
 ]
});
const tags=['alternate','fairness','invalid'];
function productEvidence(policy){
 const comparators=[
  {id:'ref-a',name:'Fictional Loop Comparator',kind:'provided-fixture',reference:'provided:loop',observation:'The supplied fiction documents a passenger loop',judgment:'Branching terminal choices could improve planning depth',limitation:'Not externally researched or played'},
  {id:'ref-b',name:'Fictional Grid Comparator',kind:'provided-fixture',reference:'provided:grid',observation:'The supplied fiction documents fixed exits',judgment:'Use a different recoverable routing mechanism',limitation:'Not externally researched or played'}
 ];
 const concepts=[
  {id:'A',name:'Two terminals',benefit:'Different dispatch choices change future boarding',tradeoff:'Preview must reveal capacity limits',comparators:['ref-a','ref-b'],mechanics:[
   {axis:'routing',criterion:'alternate',action:'Send a coach toward either available terminal',consequence:'distinct states'},
   {axis:'constraints',criterion:'fairness',action:'Inspect queue previews before dispatch',consequence:true}
  ]},
  {id:'B',name:'Reservation junctions',benefit:'Plan reservations with known resource contention',tradeoff:'Requires an explicit reservation indicator',comparators:['ref-b'],mechanics:[
   {axis:'resource-allocation',criterion:'alternate',action:'Reserve a scarce junction time slot',consequence:'distinct states'},
   {axis:'recovery',criterion:'fairness',action:'Release a reserved slot before commitment',consequence:true}
  ]}
 ];
 return {intent:{purpose:policy.purpose,constraints:['preserve']},comparators,concepts,
  choice:{concept:'A',reason:'Choose terminal routing for its immediate visible consequences'},
  // These are synthetic declared receipt examples, not an actual browser playtest.
  observations:policy.criteria.map(c=>({criterion:c.id,
   before:{build:old,kind:'actual-interaction',trace:'fixture baseline capture '+c.id,action:c.action,observed:c.baselineExpected},
   after:{build:current,kind:'actual-interaction',trace:'fixture candidate capture '+c.id,action:c.action,observed:c.expected}})),
  reviews:[],reconciliation:null};
}
function bind(r,p){
 const subj=subjectDigest(r,p);
 r.product.reviews=roles.map(role=>({role,subjectDigest:subj,decision:'OK',
  refs:role==='researcher'?['ref-a','ref-b']:role==='auditor'?['preserve']:['alternate','fairness','invalid'],
  summary:'Synthetic independent critique for '+role,limitation:'Supplied record only; no reviewer authentication'}));
 r.product.reconciliation={subjectDigest:subj,reviewDigest:reviewDigest(r.product.reviews),chosenConcept:r.product.choice.concept,
 decision:'OK',rationale:'Retain route choice through measured distinctions and all declared independent reviews'};
}
function caseData(){
 const p={project:'transport-fixture',ownerScope:'proposal',buildCurrent:current,allowedPaths:['src/demo.js','approved/a.js'],lockedPaths:['approved'],requiresBackupForMigration:true,product:productPolicy()};
 const r={project:p.project,synthetic:true,privateData:false,paid:false,proposedChanges:['src/demo.js'],
 checks:[{id:'software',requires:[],receipt:{build:current,status:'passed'}}],
 releaseReceipt:{build:current,status:'passed'},migration:false,backupReceipt:null,product:productEvidence(p.product)};
 bind(r,p);return {r,p};
}
const noAuthority=o=>{for(const k of ['ownerApproved','executionAuthority','adopted'])assert.equal(o[k],false)};
test('previous primitive candidate passes old software receipt; mandatory product contract rejects observed same behavior',()=>{
 const {r,p}=caseData();
 r.product.observations[0].after.observed='same state';
 r.product.observations[1].after.observed=false;
 bind(r,p);
 const {product:untrustedRecord,...oldR}=r,{product:requiredContract,...oldP}=p;
 assert.equal(review(oldR,oldP).status,'CHECKS_ONLY');
 const o=review(r,p);assert.equal(o.status,'BLOCKED');noAuthority(o);
 assert.ok(o.blockers.some(b=>b.field==='product.observation.alternate.after.mismatch'));
 assert.ok(o.blockers.some(b=>b.field==='product.observation.fairness.after.mismatch'));
});
test('complete, coherent, exact build-bound product receipts clear consistency only, never originality or approval',()=>{
 const {r,p}=caseData(),o=review(r,p);assert.equal(o.status,'CHECKS_ONLY');
 assert.equal(o.productEvidence.originalityVerified,false);assert.equal(o.productEvidence.externalTruthVerified,false);
 assert.equal(o.productEvidence.reviewersAuthenticated,false);noAuthority(o);
});
test('cannot downgrade owner-required evidence to unit tests, a simulation or a generic passed receipt',()=>{
 for(const kind of ['unit-test','simulation','unknown']){
  const {r,p}=caseData();r.product.observations[0].after.kind=kind;bind(r,p);
  const o=review(r,p);assert.equal(o.status,'NEEDS_EVIDENCE');
  assert.ok(o.blockers.some(b=>b.field.endsWith('.actualInteraction')));
 }
 const {r,p}=caseData();delete r.product;assert.equal(review(r,p).status,'NEEDS_EVIDENCE');
 const x=caseData();delete x.p.product;assert.equal(review(x.r,x.p).status,'BLOCKED');
});
test('cosmetic or duplicate concepts fail even after recomputing all supplied review pins',()=>{
 for(const mutate of [
  x=>{x.concepts[1].mechanics[0].axis='routing';x.concepts[1].mechanics[1].axis='constraints'},
  x=>{x.concepts[1].mechanics[0].action=x.concepts[0].mechanics[0].action;x.concepts[1].mechanics[0].consequence=x.concepts[0].mechanics[0].consequence;x.concepts[1].mechanics[1].action=x.concepts[0].mechanics[1].action;x.concepts[1].mechanics[1].consequence=x.concepts[0].mechanics[1].consequence},
  x=>x.concepts[1].mechanics[0].axis='color',
  x=>x.concepts[0].mechanics[0].criterion='invented'
 ]){
  const {r,p}=caseData();mutate(r.product);bind(r,p);
  assert.equal(review(r,p).status,'BLOCKED');
 }
 const {r,p}=caseData();r.product.concepts.pop();bind(r,p);
 assert.equal(review(r,p).status,'NEEDS_EVIDENCE');
});
test('negative scenario, intent, build or scope mismatches win over green software counts',()=>{
 for(const mutate of [
  (r,p)=>r.product.observations[2].after.observed=true,
  (r,p)=>r.product.intent.purpose='Just add menus, keep gameplay identical',
  (r,p)=>r.product.intent.constraints=['different-scope'],
  (r,p)=>r.product.observations[0].after.build=old,
  (r,p)=>r.product.observations[0].after.trace=r.product.observations[0].before.trace,
  (r,p)=>r.proposedChanges.push('approved/a.js'),
  (r,p)=>p.ownerScope='review_only'
 ]){
  const {r,p}=caseData();mutate(r,p);bind(r,p);assert.equal(review(r,p).status,'BLOCKED');
 }
});
test('missing comparator evidence is unknown, not observed merit; copied references/judgment are rejected',()=>{
 const {r,p}=caseData();r.product.comparators[0].kind='unknown';r.product.comparators[0].reference=null;bind(r,p);
 assert.equal(review(r,p).status,'NEEDS_EVIDENCE');
 for(const mutate of [x=>x.comparators[0].reference=x.comparators[1].reference,x=>x.comparators[0].judgment=x.comparators[0].observation]){
  const a=caseData();mutate(a.r.product);bind(a.r,a.p);assert.equal(review(a.r,a.p).status,'BLOCKED');
 }
});
test('falsifying critique survives Brian OK; missing reviewer requires evidence; stale or edited records blocked',()=>{
 const x=caseData();x.r.product.reviews.find(r=>r.role==='qa').decision='BLOCK';
 x.r.product.reconciliation.reviewDigest=reviewDigest(x.r.product.reviews);
 assert.equal(review(x.r,x.p).status,'BLOCKED');
 const y=caseData();y.r.product.reviews.pop();y.r.product.reconciliation.reviewDigest=reviewDigest(y.r.product.reviews);
 assert.equal(review(y.r,y.p).status,'NEEDS_EVIDENCE');
 for(const mutate of [r=>r.product.concepts[1].tradeoff+=' changed',r=>r.product.reviews[0].summary+=' edited',r=>r.product.reconciliation.chosenConcept='B',r=>r.releaseReceipt.build=old]){
  const {r,p}=caseData();mutate(r);assert.equal(review(r,p).status,'BLOCKED');
 }
});
test('owner contract cannot reduce product review to cosmetic-only or omit negative case',()=>{
 for(const mutate of [
  p=>p.product.criteria.pop(),
  p=>p.product.criteria[0].baselineExpected=p.product.criteria[0].expected,
  p=>p.product.baselineBuild=p.buildCurrent,
  p=>p.product.baselineBuild='unknown',
  p=>p.product.constraints=[]
 ]){
  const {r,p}=caseData();mutate(p);assert.equal(review(r,p).status,'BLOCKED');
 }
});
test('existing receipt-check CLI exercises owner product contract and refuses missing observed interaction',t=>{
 const {r,p}=caseData(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'product-gate-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'owner.json');fs.writeFileSync(file,JSON.stringify(p));
 const cli=path.resolve(__dirname,'../v8/cli.cjs'),run=r=>spawnSync(process.execPath,[cli,'receipt-check'],
  {input:JSON.stringify(r),encoding:'utf8',env:{...process.env,BRIAN_RECEIPT_POLICY:file}});
 const clean=run(r);assert.equal(clean.status,0);assert.equal(JSON.parse(clean.stdout).status,'CHECKS_ONLY');
 r.product.observations[2].after=null;bind(r,p);const unproved=run(r);
 assert.equal(unproved.status,2);assert.equal(JSON.parse(unproved.stdout).status,'NEEDS_EVIDENCE');
});
test('existing GGUF director preflight never loads the model when required product evidence is missing',async()=>{
 const f=fixture();
 f.receiptPolicy.buildCurrent=current;f.job.revision=current;
 for(const c of f.receipt.checks)c.receipt.build=current;
 f.receipt.releaseReceipt.build=current;f.receipt.backupReceipt.build=current;
 f.receiptPolicy.product=productPolicy();
 const output=await runExperimental(f.job,f.policy,f.receipt,f.receiptPolicy,{
  pin:PIN,binding:bindingFor(f.job,f.policy,f.receipt,f.receiptPolicy),createEngine:async()=>assert.fail('No model on missing proof')
 });
 assert.equal(output.status,'NEEDS_EVIDENCE');
 assert.equal(output.attempts.length,0);assert.ok(output.preflight.blockers.some(x=>x.field==='product.record'));
 noAuthority(output);
});
test('relabelled color menu mechanics and shared captures no longer satisfy pinned mechanical contract',()=>{
 const {r,p}=caseData();
 for(const [i,c] of r.product.concepts.entries()){
  c.name='Cosmetic menu '+i;
  for(const [j,m] of c.mechanics.entries())m.action='Click recolored menu tile '+i+j;
 }
 for(const o of r.product.observations){o.before.trace='shared baseline capture';o.after.trace='shared candidate capture'}
 bind(r,p);const result=review(r,p);
 assert.equal(result.status,'BLOCKED');
 assert.ok(result.blockers.some(b=>b.field==='product.alternatives.mechanicContract'));
 assert.ok(result.blockers.some(b=>b.field.endsWith('.reusedTrace')));
});

function directorFixture(){
 const f=fixture();
 f.receiptPolicy.buildCurrent=current;f.job.revision=current;
 for(const c of f.receipt.checks)c.receipt.build=current;
 f.receipt.releaseReceipt.build=current;f.receipt.backupReceipt.build=current;
 f.receiptPolicy.product=productPolicy();f.receipt.product=productEvidence(f.receiptPolicy.product);
 bind(f.receipt,f.receiptPolicy);
 f.policy.productReview={buildCurrent:current,contract:f.receiptPolicy.product};
 f.job.productMode='major-redesign';f.job.productReceipt=f.receipt;
 return f;
}
test('major redesign intake cannot bypass normal V8 prepare/council gate; narrow jobs retain old mode',async()=>{
 const {prepare,council}=require('../v8/director.cjs');
 const f=directorFixture();const ok=prepare(f.job,f.policy);assert.equal(ok.status,'CHECKS_ONLY');
 assert.equal(ok.productAcceptance.status,'CHECKS_ONLY');
 const unmarked=structuredClone(f.job);delete unmarked.productMode;assert.equal(prepare(unmarked,f.policy).status,'BLOCKED');
 const absent=structuredClone(f.job);delete absent.productReceipt;
 assert.equal(prepare(absent,f.policy).status,'NEEDS_EVIDENCE');
 assert.equal((await council(absent,f.policy,null,async()=>assert.fail('No model on missing product'))).status,'NEEDS_EVIDENCE');
 const noPolicy=structuredClone(f.policy);delete noPolicy.productReview;
 assert.equal(prepare(f.job,noPolicy).status,'NEEDS_EVIDENCE');
 const ordinary=fixture();assert.equal(prepare(ordinary.job,ordinary.policy).status,'CHECKS_ONLY');
 assert.equal(prepare(ordinary.job,ordinary.policy).productAcceptance,undefined);
});
test('normal director and GGUF packets receive only role-specific product context',async()=>{
 const {council}=require('../v8/director.cjs'),{packet}=require('../v7/local.cjs');
 const f=directorFixture();f.policy.models={default:{}};f.policy.models.default=[{name:'qwen3:4b',digest:PIN}];
 let seen=[];
 const result=await council(f.job,f.policy,null,async(name,pin,prompt)=>{
  const role=prompt.split('\n')[1].match(/Role: ([a-z]+)\./)[1],data=JSON.parse(prompt.split('\n').at(-1));
  seen.push({role,data,prompt});
  return {decision:'REVIEW',reason:'Synthetic role-specific record review',evidence:purpose,next:'Replay the required interaction'};
 });
 assert.equal(result.status,'ADVISORY_ONLY');assert.equal(seen.length,8);
 const qa=seen.find(x=>x.role==='qa'),dev=seen.find(x=>x.role==='developer'),research=seen.find(x=>x.role==='researcher');
 assert.equal(qa.data.productContext.purpose,purpose);assert.ok(qa.data.productContext.observations);
 assert.equal(qa.data.productContext.concepts,undefined);
 assert.equal(qa.data.candidate,undefined);
 assert.equal(dev.data.productContext.observations,undefined);
 assert.equal(dev.data.oracle,undefined);
 assert.ok(research.data.productContext.comparators);
 for(const x of seen.filter(x=>x.role!=='brian')){assert.equal(x.data.opinions,undefined);assert.equal(x.data.productContext.reviews,undefined)}
 // The existing typed GGUF bridge retains product context without changing V3 historical prompts.
 const {packetForLab}=require('../v8/gguf-council.cjs');
 assert.match(packetForLab(qa.prompt).instruction,/productContext/);
 assert.match(packetForLab(dev.prompt).instruction,/selected interaction mechanism/);
 const g=directorFixture();
 const mockSeen=[];
 const output=await runExperimental(g.job,g.policy,g.receipt,g.receiptPolicy,{
  pin:PIN,binding:bindingFor(g.job,g.policy,g.receipt,g.receiptPolicy),
  createEngine:async()=>({ask:async p=>{mockSeen.push(p);return 'REVIEW|'+Object.keys(p.choices)[0]+'|Consistent supplied record|Replay the interaction'},close:async()=>{}})
 });
 assert.equal(output.status,'ADVISORY_ONLY');assert.equal(mockSeen.length,8);
 assert.ok(mockSeen.every(x=>x.instruction.includes('productContext')));
});
test('Google Play canonical package citation allowed, arbitrary query and credentials refuse',()=>{
 const a=caseData();a.r.product.comparators[0].reference='https://play.google.com/store/apps/details?id=com.example.game';
 a.r.product.comparators[0].kind='publisher-description';bind(a.r,a.p);
 assert.equal(review(a.r,a.p).status,'CHECKS_ONLY');
 for(const url of ['https://play.google.com/store/apps/details?id=com.example.game&secret=redacted','https://elsewhere.example/store/apps/details?id=com.example.game','https://play.google.com/store/apps/details?id=wrong','https://user:secret@play.google.com/store/apps/details?id=com.example.game']){
  const f=caseData();f.r.product.comparators[0].reference=url;bind(f.r,f.p);assert.equal(review(f.r,f.p).status,'BLOCKED');
 }
});

test('numeric compare/experiment and typed witness cannot reuse product proof for different patch',()=>{
 const {compare,experiment}=require('../v8/director.cjs'),{startTrial}=require('../v8/typed-review.cjs');
 const f=directorFixture();assert.equal(compare(f.job,{candidate:f.job.candidate},f.policy).reason,'PRODUCT_NEW_BUILD_REQUIRED');
 assert.equal(experiment(f.job,f.policy).outcome,'NO_ELIGIBLE_CHANGE');
 assert.throws(()=>startTrial(f.job,f.policy,'2026-01-01'),/product receipt protocol/);
});

test('obvious declared full product redesign cannot pass by omitting both explicit intake fields; narrow exclusion is not expanded',()=>{
 const {prepare}=require('../v8/director.cjs');
 for(const task of ['Request a major product redesign','اعادة تصميم جوهرية للمنتج','بدي لعبه كامله مش مجرد تعديل','جرب على اللعبه وخليه يطورها بالكامل وطورها بالكامل']){
  const f=fixture();f.job.task=task;assert.notEqual(prepare(f.job,f.policy).status,'CHECKS_ONLY');
 }
 for(const task of ['Check scope without a major redesign','اصلح خطا صغير باللعبه بدون اعاده تصميم كامله','طور زر التحكم بالكامل']){
  const f=fixture();f.job.task=task;const output=prepare(f.job,f.policy);assert.equal(output.productAcceptance,undefined);
 }
});

test('asynchronous director uses one immutable product and owner-policy snapshot across every role',async()=>{
 const {council}=require('../v8/director.cjs');
 const f=directorFixture();f.policy.models={default:[{name:'qwen3:4b',digest:PIN}]};
 const originalReason=f.receipt.product.choice.reason,seen=[];
 const result=await council(f.job,f.policy,null,async(name,digest,prompt)=>{
  const data=JSON.parse(prompt.split('\n').at(-1));seen.push(data);
  if(seen.length===1){
   f.policy.productReview.contract.purpose='Changed external purpose after QA';
   f.job.productReceipt.product.choice.reason='Changed external choice after QA';
   await Promise.resolve();
  }
  return {decision:'REVIEW',reason:'Synthetic snapshot review',evidence:purpose,next:'Replay the interaction'};
 });
 assert.equal(result.status,'ADVISORY_ONLY');assert.equal(seen.length,8);
 assert.ok(seen.every(x=>x.productContext.purpose===purpose));
 assert.ok(seen.filter(x=>x.productContext.choice).every(x=>x.productContext.choice.reason===originalReason));
 assert.equal(result.productAcceptance.contract.purpose,purpose);
});
