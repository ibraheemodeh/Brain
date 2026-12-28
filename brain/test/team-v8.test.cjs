'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { prepare, council, compare, experiment, rank } = require('../v8/director.cjs');
const { open, restore } = require('../v8/ledger.cjs');
const demo = require('../v7/demo.json'),
  policy = require('../v8/demo-policy.json');
const sample = () => structuredClone(demo);
const fail = {
  ...demo,
  candidate: [
    [5, 0],
    [10000, 1],
  ],
};
const first = { name: 'first', digest: 'a'.repeat(64) },
  second = { name: 'second', digest: 'b'.repeat(64) };
const cfg = { ...policy, models: { default: [first, second] } };
const ok = {
  decision: 'REVIEW',
  reason: 'matches the example',
  evidence: 'urgent at five',
  next: 'verify at six',
};
const good = { correct: 1, detection: 1, compliance: 1, nonRecurrence: 1, efficiency: 1, speed: 1 };
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brian-v8-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function blocked(j, reason, p = policy) {
  assert.ok(
    prepare(j, p).blockers.some((b) => b.issue === reason),
    reason,
  );
}
test('all roles have specific work and only QA sees oracle before model discussion', async () => {
  const r = prepare(demo, policy);
  assert.equal(r.brief.assignments.length, 8);
  assert.equal(r.status, 'CHECKS_ONLY');
  const prompts = [];
  await council(demo, cfg, null, async (a, b, p) => {
    prompts.push(p);
    return ok;
  });
  assert.equal(prompts.length, 8);
  assert.match(prompts[0], /Role: qa/);
  assert.doesNotMatch(prompts[0], /classify|candidate/);
  assert.doesNotMatch(prompts[3], /"oracle":/);
  assert.match(prompts[7], /opinions/);
});
test('same publisher across hosts and stale source', () => {
  const j = sample();
  for (const s of j.sources) s.publisher = 'same';
  blocked(j, 'SHARED_PUBLISHER');
  blocked(demo, 'STALE_REFERENCE', { ...policy, since: '2026-01-01' });
});
test('5 is not corroborated by 50', () => {
  const j = sample();
  j.sources[0].body = 'threshold 50';
  j.claims[0].citations[0].quote = 'threshold 50';
  blocked(j, 'PARTIAL_VALUE');
});
test('architect traces transitive impact and build waves', () => {
  const a = prepare({ ...demo, changedModules: ['priority'] }, policy).reports.architect;
  assert.deepEqual(a.affected, ['priority', 'queue']);
  assert.deepEqual(a.retest, demo.criteria);
  assert.deepEqual(a.waves, [['priority'], ['queue']]);
  blocked({ ...demo, changedModules: ['bad'] }, 'UNKNOWN_CHANGE');
});
test('developer emits bounded python. Read-only omits both sources', () => {
  const d = prepare(demo, policy).reports.developer;
  assert.match(d.python, /if x <= 4: return 0/);
  const read = prepare(demo, { ...policy, readOnly: true }).reports.developer;
  assert.equal(read.source, undefined);
  assert.equal(read.python, undefined);
});
test('RTL and dual picture evidence', () => {
  const j = sample();
  j.views[0].png = j.views[1].png;
  blocked(j, 'REUSED_IMAGE');
  blocked({ ...j, rtl: true, html: '<div></div>' }, 'RTL_MISSING');
});
test('QA boundary probes include both sides of the failing threshold', () => {
  const q = prepare(fail, policy).reports.qa;
  assert.equal(q.failed, 1);
  assert.equal(q.tested, 20001);
  assert.deepEqual(
    q.boundaries.filter((t) => t.actual !== t.expected),
    [{ input: 5, expected: 1, actual: 0 }],
  );
});
test('owner project and file scope are separate from task assertions', () => {
  const j = { ...demo, after: { file: first.digest }, allowed: ['file'] };
  blocked(j, 'OWNER_SCOPE');
  blocked(j, 'LOCKED', { ...policy, locked: ['file'] });
  blocked(j, 'OWNER_READ_ONLY', { ...policy, readOnly: true });
  assert.throws(() => prepare(j, { ...policy, project: 'other' }));
  assert.throws(() => prepare(j, { ...policy, grant: true }));
});
test('case-only alias flagged and additions distinguished', () => {
  const j = {
    ...demo,
    before: { File: first.digest },
    after: { file: second.digest },
    allowed: ['file', 'File'],
  };
  blocked(j, 'AMBIGUOUS_PATH');
  assert.deepEqual(
    prepare(j, policy).reports.auditor.diff.map((x) => x.action),
    ['delete', 'add'],
  );
});
test('documentation rejects duplicating decision and binds reports', () => {
  blocked({ ...demo, decision: demo.alternative }, 'IDENTICAL_ALTERNATIVE');
  const d = prepare(demo, policy).reports.documentation;
  assert.equal(d.evidence.length, 6);
  assert.equal(d.trace[0].proven, false);
});
test('fallback on outage and insufficient evidence without erasing attempts', async () => {
  const out = await council(demo, cfg, null, async (name, pin, p) => {
    if (name === 'first' && p.includes('Role: qa.')) throw Error('not available');
    if (name === 'first' && p.includes('Role: designer.')) return { ...ok, evidence: 'invented' };
    return ok;
  });
  assert.equal(out.attempts.length, 10);
  assert.equal(out.status, 'ADVISORY_ONLY');
  assert.equal(out.opinions.qa.model, second.digest);
  assert.equal(out.executionAuthority, false);
  assert.equal(out.ownerApproved, false);
});
test('no shopping for votes, veto cannot be removed by Brian', async () => {
  const out = await council(demo, cfg, null, async (n, d, p) =>
    p.includes('Role: qa.') ? { ...ok, decision: 'BLOCK' } : ok,
  );
  assert.equal(out.attempts.length, 8);
  assert.equal(out.status, 'BLOCKED');
  assert.equal(out.opinions.brian.decision, 'REVIEW');
  assert.equal(out.blockers[0].owner, 'qa');
});
test('missing role evidence and private model jobs stop', async () => {
  const out = await council(demo, cfg, null, async () => ({}));
  assert.equal(out.blockers.length, 8);
  await assert.rejects(council({ ...demo, privateData: true }, cfg, null, async () => ok));
  const r = await council(fail, cfg, null, async () => ok);
  assert.equal(r.attempts.length, 0);
});
test('model quality is role specific and poor compliance pauses that specialist only', async (t) => {
  const db = open();
  t.after(() => db.close());
  for (let i = 0; i < 3; i++)
    db.rate({ ...demo, reference: 'verified' + i, model: second.digest, role: 'qa', metrics: good });
  db.rate({
    ...demo,
    reference: 'audit',
    model: first.digest,
    role: 'developer',
    metrics: { ...good, compliance: 0 },
  });
  const r = await council(demo, cfg, db, async () => ok);
  assert.equal(r.opinions.qa.model, second.digest);
  assert.equal(r.opinions.researcher.model, first.digest);
  assert.equal(r.opinions.developer.model, second.digest);
  assert.ok(r.routes.developer.some((x) => x.paused && x.digest === first.digest));
  assert.ok(!r.attempts.some((x) => x.role === 'developer' && x.digest === first.digest));
  assert.throws(() => rank([first, first], [], 'qa'));
});
test('exact replays are counted once. New versions cannot see prior errors', (t) => {
  const db = open();
  t.after(() => db.close());
  const r = prepare(fail, policy, db);
  assert.equal(db.record(fail, r), true);
  assert.equal(db.record(fail, r), false);
  assert.equal(db.report(1).uniqueResults, 1);
  const c = prepare(demo, policy, db);
  assert.deepEqual(c.reports.qa.replayed, [{ input: 5, expected: 1, actual: 1 }]);
  assert.equal(prepare({ ...demo, revision: '2' }, policy, db).reports.qa.replayed.length, 0);
  assert.equal(db.report().people[0].mean, null);
});
test('retained grade cannot be rewritten. Restore refuses to overwrite', (t) => {
  const dir = temp(t),
    db = open(path.join(dir, 'one.db'));
  t.after(() => db.close());
  const grade = { ...demo, reference: '1', role: 'qa', model: first.digest, metrics: good };
  db.rate(grade);
  assert.throws(() => db.rate({ ...grade, metrics: { ...good, speed: 0 } }));
  const snap = path.join(dir, 'backup.db'),
    dest = path.join(dir, 'restored.db');
  db.backup(snap);
  assert.throws(() => db.backup(snap));
  restore(snap, dest);
  assert.throws(() => restore(snap, dest));
  const restored = open(dest, true);
  assert.deepEqual(restored.rows(demo, 'grade'), db.rows(demo, 'grade'));
  restored.close();
});
test('isolated improvement never promotes or alters original and rejects changing the oracle', () => {
  const original = JSON.stringify(fail),
    r = experiment(fail, policy);
  assert.equal(r.outcome, 'REVIEW_CANDIDATE');
  assert.equal(r.failedBefore, 1);
  assert.equal(r.failedAfter, 0);
  assert.equal(r.adopted, false);
  assert.equal(JSON.stringify(fail), original);
  assert.throws(() => compare(fail, { oracle: [] }, policy));
  assert.equal(compare(demo, { candidate: fail.candidate }, policy).outcome, 'REJECT');
  assert.equal(experiment(fail, { ...policy, readOnly: true }).outcome, 'NO_ELIGIBLE_CHANGE');
});
test('parallel check worker can return a full serializable report', async (t) => {
  const db = open();
  t.after(() => db.close());
  const worker = require('../v8/worker.cjs');
  const result = await Promise.all([demo, fail].map((x) => worker.checkInWorker(x, policy, db)));
  assert.deepEqual(
    result.map((r) => r.status),
    ['CHECKS_ONLY', 'BLOCKED'],
  );
});
test('balanced examination flags an always yes respondent', async () => {
  const out = await require('../v8/exam.cjs').exam(async () => 'A');
  assert.equal(out.correct, 8);
  assert.equal(out.falseAccept, 8);
  assert.equal(out.adoption, false);
});
test('local dashboard reads rolling reports, rejects writes', async (t) => {
  const db = open(),
    server = require('../v8/server.cjs').serve(db, 0);
  await require('node:events').once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const report = await (await fetch(url + '/report/7')).json();
  assert.equal(report.people.length, 8);
  assert.equal((await fetch(url + '/report/7', { method: 'POST' })).status, 403);
  assert.equal((await fetch(url + '/report/8')).status, 404);
});
test('exam comparison keeps model and test versions separate from grades', async (t) => {
  const db = open();
  t.after(() => db.close());
  const r = { model: first.digest, ...(await require('../v8/exam.cjs').exam(async () => 'A')) };
  assert.equal(db.examResult(r).delta, null);
  assert.equal(db.examResult({ ...r, correct: 12 }).delta, 4);
  assert.equal(db.examResult({ ...r, model: second.digest }).previous, null);
  assert.equal(db.report().exams.length, 3);
  assert.equal(db.report().people[0].graded, 0);
});
test('a broken service cannot erase a veto or exhaust the fallback loop', async () => {
  const r = await council(demo, cfg, null, async () => ({ decision: 'BLOCK' }));
  assert.equal(r.status, 'BLOCKED');
  assert.equal(r.attempts.length, 8);
  assert.equal(r.blockers.length, 8);
});
test('same manifest can never grant edits in a read-only owner policy', () => {
  const r = prepare(
    { ...demo, allowed: ['file'], after: { file: first.digest } },
    { ...policy, allowed: ['file'], readOnly: true },
  );
  assert.equal(r.status, 'BLOCKED');
  assert.ok(r.blockers.some((x) => x.issue === 'OWNER_READ_ONLY'));
  assert.equal(r.plan.policy.readOnly, true);
});
test('auditor receives the effective owner policy even if a task tries to widen it', async () => {
  const j = { ...demo, allowed: ['allowed.md', 'outside.md'] };
  const result = await council(
    j,
    { ...cfg, allowed: ['allowed.md'], locked: ['frozen'] },
    null,
    async (n, d, p) => {
      if (p.includes('Role: auditor.')) {
        assert.match(p, /frozen/);
        assert.doesNotMatch(p, /outside.md/);
      }
      return ok;
    },
  );
  assert.equal(result.status, 'ADVISORY_ONLY');
});
test('an invalid research claim returns a blocker and a malformed lock list is refused', () => {
  const j = sample();
  j.claims[0].citations = null;
  blocked(j, 'INVALID_CLAIM');
  assert.throws(() => prepare({ ...demo, locked: 'a' }, policy));
});
test('paired exam rejects test drift and ignores self-reported success', async () => {
  const { paired, exam } = require('../v8/exam.cjs');
  const a = { ...(await exam(async () => 'A')), model: first.digest };
  const b = { ...(await exam(async () => 'A', true)), model: first.digest };
  for (const observation of b.observations) observation.correct = true;
  const result = paired(a, b);
  assert.equal(result.inconsistent, 16);
  assert.equal(result.bothCorrect, 0);
  assert.equal(result.falseAcceptEither, 8);
  assert.throws(() => paired(a, a));
  assert.throws(() => paired(a, { ...b, model: second.digest }));
});
test('disposable drill detects, repairs, replays, protects and reopens evidence', async () => {
  const { exercise } = require('../v8/drill.cjs');
  const proof = await exercise(async () => ({ views: demo.views }));
  assert.equal(proof.status, 'CHECKS_ONLY');
  assert.equal(proof.trial.failedBefore, 1);
  assert.equal(proof.trial.failedAfter, 0);
  assert.equal(proof.trial.adopted, false);
  assert.equal(proof.restoredResults, 2);
});
