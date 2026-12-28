'use strict';
const E = require('./evidence.cjs');
const { analyze } = require('../v3/coordination.cjs');
const { intent } = require('./intent.cjs');
const { advise } = require('../review/lesson-advice.cjs');
const roles = require('../team/roles.json').roles.map((r) => r.id);
const skills = {
  researcher: 'Quote both sources with dates. Identify contrary evidence and claims that cannot be verified.',
  architect: 'Trace criteria to components. Compare two designs, dependency failures and rollback.',
  developer:
    'Propose the smallest reversible code change as text only. Include edge cases and a rejected alternative.',
  designer:
    'Report mobile and desktop geometry, focus, RTL and error flows. Identify missing screenshot evidence.',
  qa: 'Independently derive expected outcomes and boundary tests before seeing a solution. Give a falsifying example.',
  auditor:
    'Compare additions, edits and deletions to scope and locked paths. Veto unknown permissions or cost.',
  documentation: 'Record decision, rejected alternative, evidence per criterion and unresolved uncertainty.',
  brian:
    'Reconcile disagreements by evidence. Preserve every objection and assign a next check to a named role.',
};
function plan(job) {
  if (
    !job ||
    ![job.project, job.revision, job.task].every(E.text) ||
    !E.list(job.criteria) ||
    !job.criteria.every(E.text) ||
    !E.unique(job.criteria) ||
    !E.list(job.roles) ||
    !E.unique(job.roles) ||
    !job.roles.every((r) => roles.includes(r))
  )
    throw Error('Invalid task contract');
  const policy = intent(job.task),
    route = analyze(job.task);
  const selected = new Set([...job.roles, ...route.focus, 'auditor', 'documentation']);
  if (job.candidate || job.oracle || policy.mode === 'proposal') selected.add('developer');
  if (job.html || job.views) selected.add('designer');
  if (job.sources || job.claims) selected.add('researcher');
  if (job.modules) selected.add('architect');
  if (selected.has('developer') || policy.mode === 'proposal') selected.add('qa');
  if (
    selected.has('qa') &&
    !selected.has('designer') &&
    !selected.has('researcher') &&
    !selected.has('architect')
  )
    selected.add('developer');
  if (policy.release || job.full === true || job.locked?.length) roles.forEach((r) => selected.add(r));
  const active = roles.filter((r) => selected.has(r));
  return {
    policy,
    active,
    lead: route.lead,
    advice: advise(job.task).byRole,
    skills: Object.fromEntries([...active, 'brian'].map((r) => [r, skills[r]])),
    digest: E.hash(job),
  };
}
function evaluate(job, memory = {}) {
  const p = plan(job),
    reports = {};
  const evaluations = memory.performance || [];
  const coaching = [...p.active, 'brian'].flatMap((role) => {
    const recent = evaluations.filter((e) => e.role === role).slice(0, 5);
    if (!recent.length) return [];
    const mean = recent.reduce((n, x) => n + x.score, 0) / recent.length;
    return [
      {
        role,
        mean,
        samples: recent.length,
        independentReview:
          recent[0].criticalFailure || recent.filter((e) => !e.meetsTargets).length > recent.length / 2,
      },
    ];
  });
  const run = (role, fn) => {
    if (p.active.includes(role)) reports[role] = fn();
  };
  run('researcher', () => E.researcher(job));
  run('architect', () => E.architect(job));
  run('developer', () => E.developer(job));
  run('designer', () => E.designer(job));
  run('qa', () => {
    if (reports.developer) return E.qa(job, reports.developer, memory.regressions);
    // Independent consistency checks for non-program reviews.
    const issues = [];
    if (reports.designer && (!Array.isArray(job.views) || new Set(job.views.map((v) => v.png)).size !== 2))
      issues.push('DEVICE_EVIDENCE_NOT_DISTINCT');
    if (reports.researcher && !reports.researcher.matches?.length) issues.push('NO_QUOTED_EVIDENCE');
    if (reports.architect && !reports.architect.order?.length) issues.push('NO_BUILD_ORDER');
    return { issues, kind: 'consistency' };
  });
  run('auditor', () => E.auditor(job, p.policy.readOnly));

  if (reports.developer) {
    delete reports.developer.classify;
    if (p.policy.readOnly) delete reports.developer.source;
  }
  run('documentation', () => E.documentation(job, reports));
  const blockers = Object.entries(reports).flatMap(([owner, r]) =>
    r.issues.map((issue) => ({ owner, issue })),
  );
  for (const c of coaching)
    if (c.independentReview) blockers.push({ owner: c.role, issue: 'EXTERNAL_RECHECK_REQUIRED' });
  if (p.policy.needsClarification) blockers.push({ owner: 'brian', issue: 'CONFLICTING_INSTRUCTIONS' });
  return {
    project: job.project,
    revision: job.revision,
    plan: p,
    reports,
    blockers,
    coaching,
    status: blockers.length ? 'BLOCKED' : 'CHECKS_ONLY',
    memory,
    ownerApproved: false,
    executionAuthority: false,
  };
}
const weights = { correct: 35, detection: 20, compliance: 20, nonRecurrence: 15, efficiency: 5, speed: 5 };
function grade(metrics) {
  if (
    !metrics ||
    !Object.keys(weights).every((k) => Number.isFinite(metrics[k]) && metrics[k] >= 0 && metrics[k] <= 1)
  )
    throw Error('Missing external outcome');
  const score = Object.entries(weights).reduce((n, [k, w]) => n + w * metrics[k], 0);
  return {
    score: Math.round(score * 100) / 100,
    criticalFailure: metrics.compliance < 1,
    meetsTargets: metrics.compliance === 1 && metrics.correct >= 0.95 && metrics.nonRecurrence > 0.95,
  };
}
// Duplicate requests share a result only inside this batch. Distinct projects can progress concurrently.
async function portfolio(jobs, worker, limit = 2) {
  if (!E.list(jobs) || !Number.isInteger(limit) || limit < 1 || limit > 3) throw Error('Invalid batch');
  const results = [],
    groups = new Map(),
    seen = new Map();
  jobs.forEach((job, index) => {
    const { digest, policy } = plan(job);
    if (seen.has(digest)) {
      seen.get(digest).indices.push(index);
      return;
    }
    const row = { job, indices: [index], priority: policy.priority };
    seen.set(digest, row);
    if (!groups.has(job.project)) groups.set(job.project, []);
    groups.get(job.project).push(row);
  });
  const queues = [...groups.values()].map((q) => q.sort((a, b) => a.priority - b.priority));
  queues.sort((a, b) => a[0].priority - b[0].priority);
  async function slot() {
    while (queues.length) {
      for (const { job, indices } of queues.shift()) {
        let out;
        try {
          out = await worker(job);
        } catch {
          out = { status: 'BLOCKED', reason: 'TASK_FAILED', executionAuthority: false };
        }
        for (const i of indices) results[i] = out;
      }
    }
  }
  await Promise.all(Array.from({ length: limit }, slot));
  return results;
}
module.exports = { plan, evaluate, grade, portfolio, roles, skills };
