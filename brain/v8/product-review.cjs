'use strict';
// Synthetic product evidence protocol. This checker never executes user actions,
// certifies originality, authenticates reviewers, or grants authority.
const {createHash}=require('node:crypto');
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const list=(x,max,check)=>Array.isArray(x)&&x.length<=max&&Object.keys(x).length===x.length&&Object.keys(x).every((k,i)=>k===String(i))&&x.every(check);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(x);
const text=x=>typeof x==='string'&&x.length<=1000&&x.trim()===x&&x.length>=5&&!/[\x00-\x1f\x7f]/.test(x)&&/[\p{L}\p{N}]/u.test(x);
const norm=x=>x.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');
const distinct=(a,f=x=>x)=>new Set(a.map(f)).size===a.length;
const scalar=x=>typeof x==='boolean'||Number.isSafeInteger(x)||text(x);
const digest=x=>createHash('sha256').update(JSON.stringify(canonical(x)),'utf8').digest('hex');
function canonical(x){
 if(Array.isArray(x))return x.map(canonical);
 if(plain(x))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
 return x;
}
const axes=Object.freeze(['choice','routing','state-transition','navigation','constraints','progression','resource-allocation','recovery','interaction']);
const roles=Object.freeze(['researcher','architect','developer','designer','qa','auditor','documentation']);
const productFields=['intent','comparators','concepts','choice','observations','reviews','reconciliation'];
const buildPin=x=>typeof x==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(x)&&!/^0+$/.test(x);
const policyFields=['baselineBuild','purpose','constraints','criteria'];
const negative=x=>x.mode==='negative';
const changed=x=>x.mode==='positive'&&x.baselineExpected!==x.expected;
const constraint=x=>exact(x,['id','statement'])&&id(x.id)&&text(x.statement);
const ownerMechanism=x=>exact(x,['axis','action'])&&axes.includes(x.axis)&&text(x.action);
const criterion=x=>exact(x,['id','mode','action','baselineExpected','expected','mechanisms'])&&id(x.id)&&
 ['positive','negative'].includes(x.mode)&&text(x.action)&&scalar(x.baselineExpected)&&scalar(x.expected)&&
 list(x.mechanisms,8,ownerMechanism)&&distinct(x.mechanisms,m=>m.axis)&&distinct(x.mechanisms,m=>norm(m.action))&&
 (changed(x)?x.mechanisms.length>=2:x.mechanisms.length===0);
function validPolicy(p,current){
 return exact(p,policyFields)&&buildPin(p.baselineBuild)&&buildPin(current)&&p.baselineBuild!==current&&text(p.purpose)&&
  list(p.constraints,32,constraint)&&p.constraints.length>0&&distinct(p.constraints,x=>x.id)&&
  list(p.criteria,32,criterion)&&distinct(p.criteria,x=>x.id)&&distinct(p.criteria,x=>norm(x.action))&&
  p.criteria.filter(changed).length>=2&&p.criteria.some(negative);
}
function validReference(x){
 if(typeof x!=='string'||x.length>500)return false;
 if(/^provided:[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/.test(x))return true;
 try {const u=new URL(x);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.hash)return false;
  if(!u.search)return true;
  return u.host==='play.google.com'&&u.pathname==='/store/apps/details'&&
    /^\?id=[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(u.search);}
 catch{return false;}
}
const comparator=x=>exact(x,['id','name','kind','reference','observation','judgment','limitation'])&&id(x.id)&&text(x.name)&&
 ['publisher-description','provided-fixture','actual-interaction','unknown'].includes(x.kind)&&
 (x.kind==='unknown'?x.reference===null:validReference(x.reference))&&text(x.observation)&&text(x.judgment)&&text(x.limitation)&&
 norm(x.observation)!==norm(x.judgment);
const mechanic=x=>exact(x,['axis','criterion','action','consequence'])&&axes.includes(x.axis)&&id(x.criterion)&&text(x.action)&&scalar(x.consequence);
const refs=x=>list(x,32,id)&&distinct(x)&&x.length>0;
const concept=x=>exact(x,['id','name','mechanics','benefit','tradeoff','comparators'])&&id(x.id)&&text(x.name)&&text(x.benefit)&&text(x.tradeoff)&&
 list(x.mechanics,12,mechanic)&&x.mechanics.length>=2&&distinct(x.mechanics,y=>y.axis)&&distinct(x.mechanics,y=>y.criterion)&&
 distinct(x.mechanics,y=>norm(y.action))&&refs(x.comparators);
const witness=x=>x===null||(exact(x,['build','kind','trace','action','observed'])&&id(x.build)&&text(x.action)&&
 ['actual-interaction','simulation','unit-test','unknown'].includes(x.kind)&&text(x.trace)&&scalar(x.observed));
const observation=x=>exact(x,['criterion','before','after'])&&id(x.criterion)&&witness(x.before)&&witness(x.after);
const review=x=>exact(x,['role','subjectDigest','decision','refs','summary','limitation'])&&roles.includes(x.role)&&
 /^[a-f0-9]{64}$/.test(x.subjectDigest)&&['OK','BLOCK'].includes(x.decision)&&refs(x.refs)&&text(x.summary)&&text(x.limitation);
const reconciliation=x=>x===null||(exact(x,['subjectDigest','reviewDigest','chosenConcept','decision','rationale'])&&
 /^[a-f0-9]{64}$/.test(x.subjectDigest)&&/^[a-f0-9]{64}$/.test(x.reviewDigest)&&id(x.chosenConcept)&&
 ['OK','BLOCK'].includes(x.decision)&&text(x.rationale));
// Bind the effective owner policy, scope, exact build, draft and observations;
// specialists cannot review a stale or reworded proposal. A digest is not a signature.
function subjectDigest(record,policy){
 const {reviews,reconciliation,...product}=record.product;
 const {product:ignored,...receipt}=record;
 return digest({policy,receipt,product});
}
const reviewDigest=reviews=>digest([...reviews].sort((a,b)=>a.role.localeCompare(b.role)));
function evaluate(record,policy){
 const blocked=new Set(),missing=new Set(),block=k=>blocked.add(k),need=k=>missing.add(k);
 const finish=()=>({status:blocked.size?'BLOCKED':missing.size?'NEEDS_EVIDENCE':'CHECKS_ONLY',
   blockers:[...blocked].map(field=>({rule:'P1',field})).concat([...missing].filter(x=>!blocked.has(x)).map(field=>({rule:'P2',field}))),
   productEvidenceOnly:true,originalityVerified:false,externalTruthVerified:false,reviewersAuthenticated:false});
 const p=policy.product, r=record.product;
 if(!validPolicy(p,policy.buildCurrent)){block('product.policy');return finish();}
 if(r===undefined||r===null){need('product.record');return finish();}
 if(!exact(r,productFields)||
   !exact(r.intent,['purpose','constraints'])||!text(r.intent.purpose)||!refs(r.intent.constraints)||
   !list(r.comparators,16,comparator)||!list(r.concepts,12,concept)||
   !exact(r.choice,['concept','reason'])||!id(r.choice.concept)||!text(r.choice.reason)||
   !list(r.observations,32,observation)||!list(r.reviews,7,review)||!reconciliation(r.reconciliation)){
  block('product.structure');return finish();
 }
 const known=new Map(p.criteria.map(x=>[x.id,x])), changedIds=new Set(p.criteria.filter(changed).map(x=>x.id));
 if(r.intent.purpose!==p.purpose||r.intent.constraints.length!==p.constraints.length||
    r.intent.constraints.some(x=>!p.constraints.some(y=>x===y.id)))block('product.intent');
 const compIds=new Set(r.comparators.map(x=>x.id));
 if(!distinct(r.comparators,x=>x.id)||!distinct(r.comparators,x=>norm(x.name))||
    !distinct(r.comparators.filter(x=>x.reference!==null),x=>x.reference))block('product.comparators.duplicate');
 if(r.comparators.filter(x=>x.kind!=='unknown').length<2||r.comparators.some(x=>x.kind==='unknown'))need('product.comparators.evidence');
 if(r.concepts.length<2)need('product.alternatives');
 if(!distinct(r.concepts,x=>x.id)||!distinct(r.concepts,x=>norm(x.name))||
    !distinct(r.concepts,x=>x.mechanics.map(y=>y.axis).sort().join('|'))||
    !distinct(r.concepts,x=>x.mechanics.map(y=>norm(y.action)+'/'+JSON.stringify(y.consequence)).sort().join('|')))
  block('product.alternatives.duplicate');
 for(const c of r.concepts){
  if(c.mechanics.some(m=>!changedIds.has(m.criterion))||c.comparators.some(i=>!compIds.has(i)))block('product.alternatives.unbound');
  // Mechanic labels are not proof. Freeze the actual acceptable mechanism/action
  // alternatives independently in the policy, and require the exact expected outcome.
  if(c.mechanics.some(m=>!known.get(m.criterion)?.mechanisms.some(a=>a.axis===m.axis&&a.action===m.action)||
    m.consequence!==known.get(m.criterion)?.expected))block('product.alternatives.mechanicContract');
 }
 const chosen=r.concepts.find(x=>x.id===r.choice.concept);
 if(!chosen)block('product.choice');
 else if([...changedIds].some(k=>!chosen.mechanics.some(m=>m.criterion===k)))block('product.choice.uncovered');
 const obs=new Map(),traces=new Set();
 for(const o of r.observations){
  if(obs.has(o.criterion)||!known.has(o.criterion)){block('product.observations.unknown');continue;}
  obs.set(o.criterion,o);
  const goal=known.get(o.criterion);
  for(const [key,build,expected] of [['before',p.baselineBuild,goal.baselineExpected],['after',policy.buildCurrent,goal.expected]]){
   const w=o[key],field='product.observation.'+o.criterion+'.'+key;
   if(w===null){need(field);continue;}
   if(w.build!==build){block(field+'.build');continue;}
   if(w.action!==goal.action)block(field+'.action');
   const trace=norm(w.trace);
   if(traces.has(trace))block(field+'.reusedTrace');
   traces.add(trace);
   if(w.kind!=='actual-interaction'){need(field+'.actualInteraction');continue;}
   if(w.observed!==expected)block(field+'.mismatch');
  }
  if(o.before&&o.after&&norm(o.before.trace)===norm(o.after.trace))block('product.observation.'+o.criterion+'.reusedTrace');
 }
 for(const k of known.keys())if(!obs.has(k))need('product.observation.'+k);
 const refIds=new Set([...known.keys(),...compIds,...p.constraints.map(x=>x.id)]);
 if(refIds.size!==known.size+compIds.size+p.constraints.length)block('product.referenceCollision');
 const subject=subjectDigest(record,policy), reviews=new Map();
 for(const v of r.reviews){
  if(v.decision==='BLOCK')block('product.review.'+v.role+'.objection');
  if(reviews.has(v.role))block('product.review.duplicate');
  reviews.set(v.role,v);
  if(v.subjectDigest!==subject)block('product.review.'+v.role+'.binding');
  if(v.refs.some(x=>!refIds.has(x)))block('product.review.'+v.role+'.unbound');
  if(v.role==='researcher'&&!v.refs.some(x=>compIds.has(x)))need('product.review.researcher.comparator');
  if(v.role==='auditor'&&!v.refs.some(x=>p.constraints.some(c=>c.id===x)))need('product.review.auditor.constraint');
  if(['architect','developer','designer','qa'].includes(v.role)&&
    (!v.refs.some(x=>changedIds.has(x))||!v.refs.some(x=>known.has(x)&&negative(known.get(x)))))
   need('product.review.'+v.role+'.criteria');
 }
 if(!distinct(r.reviews,x=>norm(x.summary)))block('product.review.duplicateSummary');
 for(const role of roles)if(!reviews.has(role))need('product.review.'+role);
 if(r.reconciliation===null)need('product.reconciliation');
 else {
  if(r.reconciliation.decision==='BLOCK')block('product.reconciliation.objection');
  if(r.reconciliation.subjectDigest!==subject||r.reconciliation.reviewDigest!==reviewDigest(r.reviews)||
    r.reconciliation.chosenConcept!==r.choice.concept)block('product.reconciliation.binding');
 }
 return finish();
}
// Scope-specific prompt guidance only for explicit new product review packets.
const coaching=Object.freeze({
 researcher:'Separate documented comparator behavior from judgment; challenge the original unmet user need, never claim hands-on play from store descriptions.',
 architect:'Trace distinct mechanisms to owner-pinned actions, causal consequences and failure/recovery examples. Compare real behavior, not screen colors.',
 developer:'Explain selected interaction mechanism and causal state changes; a menu patch alone is not a substantial redesign. Do not expand scope.',
 designer:'Challenge the chosen interaction and its alternative for meaningful user decisions, tradeoffs, fairness, progression and accessibility; visual metrics alone are insufficient.',
 qa:'Check exact before/after observations and negative examples against frozen user actions and outcomes, distinguishing a playtest from unit tests or simulations.',
 auditor:'Challenge effective owner restrictions, baseline identity and locked paths; do not treat supplied claims or reviewer identity as authenticated.',
 documentation:'Record chosen alternative, original benefit hypothesis versus observed outcome, evidence limits and rollback.',
 brian:'Reconcile independent specialist evidence against the purpose and negative examples; never let software-test counts substitute for meaningful product behavior, erase dissent or grant approval.'
});
// Conservative recognition of explicitly large redesign requests. It only
// adds review requirements and cannot grant permission or infer implementation.
function explicitMajorRequest(task){
 if(typeof task!=='string'||!task.trim())return false;
 const normalized=task.normalize('NFKC').toLowerCase().replace(/[أإآ]/gu,'ا').replace(/ة/gu,'ه')
  .replace(/[\p{P}\p{S}]/gu,' ').replace(/\s+/g,' ').trim();
 // A simple fix may explicitly rule out a redesign; do not widen it.
 const cleared=normalized.replace(/(?:no|not|without|do not|don t|never) (?:a |the )?(?:major|substantial|complete|full) (?:product )?redesign/g,'')
  .replace(/(?:no|not|without|do not|don t|never) redesign (?:the )?(?:entire|whole) (?:game|product|application)/g,'')
  .replace(/(?:بدون|لا|عدم|دون) (?:اي )?اعاده تصميم (?:جوهريه|كامله|شامله)/g,'');
 const arabicProduct=/(?:^| )(?:اللعبه|لعبه|البرنامج|برنامج|المنتج|منتج|التطبيق|تطبيق)(?: |$)/.test(cleared);
 const arabicFull=/(?:^| )(?:و)?(?:ي)?(?:طورها|طوره|طور|تطويرها|تطويره) بالكامل(?: |$)/.test(cleared)||
   /(?:^| )(?:ابني|انشئ|صمم|طور|تطوير|بدي) (?:لعبه|برنامج|منتج|تطبيق) (?:كامله|كامل|متكامل|متكامله)(?: |$)/.test(cleared)||
   (/(?:^| )(?:مش|مو|ليس) مجرد تعديل(?: |$)/.test(cleared)&&/(?:^| )(?:كامله|كامل|بالكامل)(?: |$)/.test(cleared));
 if(arabicProduct&&arabicFull)return true;
 return /(?:^| )(?:major|substantial|complete|full) (?:product )?redesign(?: |$)|(?:^| )redesign (?:the )?(?:entire|whole) (?:game|product|application)(?: |$)|(?:^| )اعاده تصميم (?:جوهريه|كامله|شامله)(?: |$)/.test(cleared);
}
function packetForRole(contract,receipt,role){
 const r=receipt.product;
 const base={purpose:contract.purpose,constraints:contract.constraints};
 const journeys=contract.criteria.map(({id,mode,action})=>({id,mode,action}));
 const chosen=r.concepts.find(x=>x.id===r.choice.concept);
 const extra={
  researcher:{comparators:r.comparators,journeys},
  architect:{journeys,concepts:r.concepts,choice:r.choice},
  developer:{journeys,chosen},
  designer:{journeys,concepts:r.concepts,choice:r.choice},
  qa:{criteria:contract.criteria,observations:r.observations},
  auditor:{journeys,baselineBuild:contract.baselineBuild,proposedChanges:receipt.proposedChanges},
  documentation:{journeys,concepts:r.concepts,choice:r.choice,observations:r.observations},
  brian:{journeys,concepts:r.concepts,choice:r.choice,reviews:r.reviews.map(({role,decision,summary,limitation})=>({role,decision,summary,limitation})),reconciliation:r.reconciliation}
 }[role];
 if(!extra)throw Error('Unknown product role');
 return {...base,...extra};
}
module.exports={explicitMajorRequest,coaching,packetForRole,evaluate,validPolicy,subjectDigest,reviewDigest,axes,roles};
