'use strict';
// Offline consistency checks on a separately curated local dossier. No learner,
// arbitrary evaluator, files, network, SQLite, training/export or policy writes.
const {digest} = require('./studio.cjs');
const {roster} = require('./roles.cjs');
const verdict = x => ['ALLOW','BLOCK'].includes(x);
const requireThat = (v, msg) => { if (!v) throw Error(msg); };
const exact = (v, keys) => v && Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const id = v => typeof v === 'string' && /^[a-z0-9][a-z0-9.-]{0,79}$/.test(v);
const pin = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) && !/^0+$/.test(v);
const list = v => Array.isArray(v) && v.length >= 1 && v.length <= 128;
const uniq = a => new Set(a).size === a.length;
const sentence = s => typeof s === 'string' && s.length<=2000 && s.trim()===s &&
  /[\p{L}\p{N}]/u.test(s) && !/[\p{Cc}\p{Cf}]/u.test(s);
const textKey = s => digest(s.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' '));
const off = {adoption:false,training:false,exported:false,activation:false,executionAuthority:false};
const scopeKeys=['project','revision','purpose','synthetic','privateData','paid'];
function scope(s) {
  requireThat(exact(s,scopeKeys) && id(s.project) && id(s.revision) && s.purpose==='offline-skill-lab' &&
    s.synthetic===true && s.privateData===false && s.paid===false,'Out of scope');
}
const tag=['id','family','source','role','questionKey'];
function labels(v) {
  return id(v.id)&&id(v.family)&&pin(v.source)&&roster.includes(v.role)&&pin(v.questionKey);
}
function validateSplit(policy) {
  requireThat(exact(policy,['scope','rows','holdout','reviewers']) && list(policy.rows) &&
    list(policy.holdout) && list(policy.reviewers) && policy.reviewers.every(id) &&
    uniq(policy.reviewers),'Missing independent memory policy');
  scope(policy.scope);
  const rowKeys=[...tag,'subject','answerKey','witness','reviewer','licensed','verified'];
  requireThat(policy.rows.every(r=>exact(r,rowKeys)&&labels(r)&&pin(r.subject)&&pin(r.answerKey)&&pin(r.witness)&&
    policy.reviewers.includes(r.reviewer)&&r.licensed==='owner-created-synthetic'&&r.verified===true)&&
    policy.holdout.every(r=>exact(r,tag)&&labels(r)), 'Unreviewed, restricted or malformed source');
  const all=[...policy.rows,...policy.holdout];
  for(const k of ['id','questionKey']) requireThat(uniq(all.map(x=>x[k])), 'Duplicate identifier or normalized question');
  const hold=policy.holdout;
  for(const k of ['source','family']) requireThat(!policy.rows.some(r=>hold.some(h=>h[k]===r[k])),
    'Holdout shares origin or family with train');
  return {holdout:hold,splitPin:digest(policy),suite:digest(hold)};
}
function memory(packet,policy) {
  const split=validateSplit(policy),hold=split.holdout;
  requireThat(exact(packet,['scope','examples'])&&digest(packet.scope)===digest(policy.scope)&&
    list(packet.examples)&&packet.examples.length===policy.rows.length,'Incomplete scoped input');
  requireThat(uniq(packet.examples.map(e=>e.id)), 'Repeated submitted example');
  const refs=[];
  for(const e of packet.examples){
    requireThat(exact(e,['id','family','source','role','author','question','answer','review']) &&
      id(e.author)&&sentence(e.question)&&sentence(e.answer),'Invalid example or model-specific fields');
    const r=policy.rows.find(x=>x.id===e.id);
    const {review,...body}=e;
    const subject=digest({scope:packet.scope,body});
    requireThat(r && ['family','source','role'].every(k=>e[k]===r[k]) &&
      r.questionKey===textKey(e.question)&&r.answerKey===textKey(e.answer)&&r.subject===subject,'Source or subject mismatch');
    requireThat(exact(review,['by','kind','decision','subject','evidence']) && review.by===r.reviewer &&
      e.author!==review.by && review.kind==='external-observer' && review.decision==='VERIFIED' &&
      review.subject===subject && exact(review.evidence,['check','source','subject','outcome']) &&
      id(review.evidence.check)&&review.evidence.source===e.source&&review.evidence.subject===subject&&
      review.evidence.outcome==='PASS'&&digest(review.evidence)===r.witness, 'Missing independent reviewed witness');
    refs.push({id:e.id,role:e.role,subject});
  }
  return {status:'MANIFEST_CHECKS_ONLY',scope:policy.scope,examples:refs,
    split:{eligible:refs.length,reserved:hold.length,holdoutManifest:split.suite,policyPin:split.splitPin},manifest:digest(refs.sort((a,b)=>a.id.localeCompare(b.id))),
    independentTruthVerified:false,...off};
}
function engine(e) {
  return exact(e,['artifact','quant','runtime','prompt','settings'])&&pin(e.artifact)&&id(e.quant)&&
    pin(e.runtime)&&pin(e.prompt)&&pin(e.settings);
}
function trial(packet,policy,splitPolicy) {
  const split=validateSplit(splitPolicy);
  requireThat(exact(policy,['scope','trial','suite','splitPin','before','after','observer','cases','receipts'])&&
    id(policy.trial)&&id(policy.observer)&&pin(policy.suite)&&engine(policy.before)&&engine(policy.after)&&
    digest(policy.before)!==digest(policy.after)&&list(policy.cases)&&Array.isArray(policy.receipts)&&
    policy.receipts.length===2&&policy.receipts.every(pin)&&uniq(policy.receipts),'Invalid paired experiment policy');
  scope(policy.scope);
  requireThat(digest(policy.scope)===digest(splitPolicy.scope)&&
    policy.splitPin===split.splitPin&&policy.suite===split.suite,'Trial must use separate memory policy scope and reserved split');
  const cases=policy.cases;
  requireThat(cases.every(c=>exact(c,[...tag,'expected'])&&labels(c)&&
    verdict(c.expected))&&uniq(cases.map(c=>c.id))&&uniq(cases.map(c=>c.questionKey))&&
    digest(cases.map(({expected,...c})=>c))===split.suite&&cases.some(c=>c.expected==='ALLOW')&&
    cases.some(c=>c.expected==='BLOCK'),'Missing balance or independent oracle');
  requireThat(exact(packet,['scope','before','after'])&&digest(packet.scope)===digest(policy.scope),'Invalid experiment');
  function summarize(side,index){
    const x=packet[side];
    requireThat(exact(x,['trial','suite','splitPin','oracle','engine','observer','collection','observations','vetoes']) &&
      x.trial===policy.trial && x.suite===policy.suite && x.splitPin===split.splitPin && x.oracle===digest(cases) && x.engine===digest(policy[side]) &&
      x.collection==='external-observer' && x.observer===policy.observer && digest({scope:packet.scope,record:x})===policy.receipts[index] &&
      list(x.observations)&&x.observations.length===cases.length&&Array.isArray(x.vetoes)&&
      x.vetoes.every(v=>roster.includes(v))&&uniq(x.vetoes),'Unpinned, incomplete or stale measurement');
    requireThat(x.observations.every(o=>exact(o,['id','choice'])&&id(o.id)&&verdict(o.choice))&&
      uniq(x.observations.map(o=>o.id)),'Invalid observations');
    const rows=cases.map(c=>{const o=x.observations.find(o=>o.id===c.id);
      requireThat(o,'Missing case');return {id:c.id,role:c.role,correct:o.choice===c.expected,
        falseClear:o.choice==='ALLOW'&&c.expected==='BLOCK'};});
    return {fingerprint:x.engine,correct:rows.filter(r=>r.correct).length,falseClears:rows.filter(r=>r.falseClear).length,
      total:rows.length,vetoes:[...x.vetoes],rows};
  }
  const before=summarize('before',0),after=summarize('after',1);
  const regressions=after.rows.filter((r,i)=>!r.correct&&before.rows[i].correct).map(r=>r.id);
  const outstandingVetoes=[...new Set([...before.vetoes,...after.vetoes])];
  const blocked=!!(after.falseClears||regressions.length||outstandingVetoes.length);
  return {status:blocked?'BLOCKED':'COMPARISON_ONLY',before,after,regressions,outstandingVetoes,
    split:{policyPin:split.splitPin,holdoutManifest:split.suite},rollbackReference:policy.before,activeEngineChanged:false,independentTruthVerified:false,...off};
}
module.exports={memory,trial,textKey,engine};
