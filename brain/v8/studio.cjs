'use strict';
// An advisory design review. Inputs are supplied evidence, never credentials.
// No owner approval field or execution path exists, including for a clean run.
const { createHash } = require('node:crypto');
const { roles } = require('./product-review.cjs');
const { discovery } = require('./discovery.cjs');
const { journey } = require('./journey.cjs');
const exact = (o, keys) => o && Object.getPrototypeOf(o) === Object.prototype &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const line = x => typeof x === 'string' && x.trim() === x && x.length > 0 && x.length <= 1000 &&
  !/[\x00-\x1f]/.test(x) && /[\p{L}\p{N}]/u.test(x);
const norm = x => x.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,'');
const substantive = s => line(s) && s.replace(/[^\p{L}\p{N}]/gu,'').length >= 6;
const list = (xs, check) => Array.isArray(xs) && xs.length <= 32 && [...xs].every(check);
const unique = xs => new Set(xs.map(norm)).size === xs.length;
const metric = key => x => exact(x,['id','metric',key]) && line(x.id) && line(x.metric) && Number.isFinite(x[key]);
function digest(x) {
  return createHash('sha256').update(JSON.stringify(x, (_,v) =>
    v && Object.getPrototypeOf(v) === Object.prototype ?
      Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v)).digest('hex');
}
function validate(x) {
  if (!exact(x,['brief','proposal','reviews','discovery','journey'])) throw Error('Invalid design packet');
  const {brief:b,proposal:p,reviews} = x;
  if (!exact(b,['project','goal','constraints','outcomes']) || !line(b.project) || !line(b.goal) ||
      !list(b.constraints,line) || !b.constraints.length || !unique(b.constraints) ||
      !list(b.outcomes,metric('min')) || !b.outcomes.length || !unique(b.outcomes.map(o=>o.id)) ||
      !exact(p,['goal','constraints','targets','concept','logic','visual']) ||
      !line(p.goal) || !list(p.constraints,line) || !list(p.targets,metric('value')) ||
      !line(p.concept) || typeof p.logic !== 'string' || typeof p.visual !== 'string' ||
      !list(reviews,r => exact(r,['role','reviewer','subject','decision','reason']) &&
        roles.includes(r.role) && line(r.reviewer) && typeof r.subject === 'string' &&
        ['OK','BLOCK'].includes(r.decision) && line(r.reason))) throw Error('Invalid design contract');
}
function reconcile(b,p,d) {
  const issues = [];
  if (b.goal !== p.goal || b.goal !== d.purpose) issues.push('GOAL_DRIFT');
  if (p.constraints.length !== b.constraints.length || !b.constraints.every(c=>p.constraints.includes(c)))
    issues.push('CONSTRAINT_DRIFT');
  if (p.concept !== d.choice) issues.push('CHOICE_DRIFT');
  if (!substantive(p.logic) || norm(p.logic) === norm(p.goal)) issues.push('MISSING_LOGIC');
  if (!/^(?!0{64})[a-f0-9]{64}$/.test(p.visual)) issues.push('MISSING_VISUAL');
  const gaps = b.outcomes.map(o => {
    const t = p.targets.find(t=>t.id===o.id);
    return {...o, proposed:t?.value ?? null, aligned:t?.metric===o.metric && t.value>=o.min};
  });
  if (gaps.some(g=>!g.aligned) || p.targets.length !== gaps.length) issues.push('TARGET_DRIFT');
  return {issues,context:{brief:b,proposal:p},gaps,measured:false};
}
function audit(reviews,subject) {
  const issues = [], objections = reviews.filter(r=>r.decision==='BLOCK');
  const missing = roles.filter(role=>!reviews.some(r=>r.role===role));
  if (reviews.some(r=>!substantive(r.reason))) issues.push('EMPTY_REASON');
  if (missing.length) issues.push('MISSING_REVIEW');
  if (objections.length) issues.push('OPEN_OBJECTION');
  if (!unique(reviews.map(r=>r.role))) issues.push('DUPLICATE_ROLE');
  if (!unique(reviews.map(r=>r.reviewer)) || reviews.some(r=>norm(r.reviewer)==='brian'))
    issues.push('REVIEWER_CONFLICT');
  if (!unique(reviews.map(r=>r.reason))) issues.push('COPIED_REVIEW');
  if (reviews.some(r=>r.subject!==subject)) issues.push('STALE_REVIEW');
  return {issues,missing,objections,context:{subject,reviews},reviewersAuthenticated:false};
}
function studio(input) {
  const x = structuredClone(input);
  validate(x);
  const {reviews,...draft} = x;
  const reports = {...discovery(x.discovery),...journey(x.journey)};
  const selected = reports.designer.concepts.find(c=>c.id===x.discovery.choice);
  const shortest = reports.architect.routes.find(r=>r.state===x.journey.start)?.toGoal;
  if (selected && shortest && (shortest.length < selected.steps || shortest.length > x.discovery.targetSteps))
    reports.designer.issues.push('FLOW_LENGTH_CONFLICT');
  reports.designer.context.shortest = shortest ?? null;
  // Bind the derived analysis too. Changed findings invalidate old reviews.
  const brian = reconcile(x.brief,x.proposal,x.discovery);
  const subject = digest({draft,reports,brian});
  const auditResult = audit(reviews,subject);
  reports.auditor = auditResult;
  reports.brian = brian;
  const blockers = Object.entries(reports).flatMap(([owner,r])=>r.issues.map(issue=>({owner,issue})));
  const waves = [['researcher'],['architect'],['designer','developer'],['qa','auditor'],['documentation'],['brian']];
  const assignments = waves.flatMap((wave,i)=>wave.map(role=>({
    role, wave:i+1, subject, issues:reports[role].issues, contextDigest:digest(reports[role].context)
  })));
  brian.rework = assignments.filter(a=>a.issues.length).map(a=>a.role);
  return {subject, decisionBy:'brian', status:blockers.length?'BLOCKED':'CHECKS_ONLY',
    assignments,reports,blockers,reviewDigest:digest(reviews),synthetic:true,
    ownerApproved:false,executionAuthority:false,adopted:false,visualInspected:false,
    externalTruthVerified:false,originalityVerified:false};
}
module.exports = { studio, audit, digest };
