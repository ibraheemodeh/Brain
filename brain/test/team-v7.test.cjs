'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { plan, evaluate, grade, portfolio, roles } = require('../v7/team.cjs');
const { intent } = require('../v7/intent.cjs');
const E = require('../v7/evidence.cjs');
const { open } = require('../v7/memory.cjs');
const { review } = require('../v7/local.cjs');
const demo = require('../v7/demo.json');
const copy = () => structuredClone(demo);
const model = { default: { name: 'test', digest: 'a'.repeat(64) } };
const response = { decision: 'REVIEW', reason: 'test', evidence: 'urgent at five', next: 'inspect' };
let count = 0;
function exam(name, fn) {
  count++;
  test('V7 ' + count + ' ' + name, fn);
}
for (const [task, p, readOnly = false] of [
  ['الموضوع مش عاجل، بدي منك تفحص التصميم فقط بدون تعديل', 2, true],
  ['مو عاجل', 2],
  ['هذه غير عاجلة', 2],
  ['ليست حالة طارئة', 2],
  ['مش مستعجل', 2],
  ['No outage', 2],
  ['Not an urgent issue', 2],
  ['urgent review only', 1, true],
  ['عاجل لا تعدل', 1, true],
  ['do not edit critical report', 1, true],
  ['non-urgent', 2],
  ['no changes', 2, true],
  ['ما تصيب اشي بس تدرسهم', 2, true],
  ['توقف النظام', 1],
  ['أمر طارئ', 1],
])
  exam(task, () => {
    const t = intent(task);
    assert.equal(t.priority, p);
    assert.equal(t.readOnly, readOnly);
  });
for (const n of [-9999, -9000, -300, -80, -20, -2, -1, 0, 1, 2, 4, 5, 9, 20, 66, 149, 777, 1000, 5000, 9999])
  exam('build and verify split ' + n, () => {
    const candidate = [
        [n, 10],
        [10000, -1],
      ],
      oracle = [
        [-10000, n, 10],
        [n + 1, 10000, -1],
      ];
    const dev = E.developer({ candidate }),
      q = E.qa({ oracle }, dev);
    assert.equal(q.tested, 20001);
    assert.equal(q.failed, 0);
    assert.throws(() => dev.classify(10001));
    assert.throws(() => dev.classify(0.5));
    assert.equal(dev.classify(n), 10);
    assert.equal(dev.classify(n + 1), -1);
  });
for (const [key, value, issue] of [
  ['scrollWidth', 392, 'OVERFLOW'],
  ['scrollWidth', 0, 'OVERFLOW'],
  ['unlabelled', 1, 'ACCESSIBILITY_OR_CLIPPING'],
  ['clipped', 1, 'ACCESSIBILITY_OR_CLIPPING'],
  ['controls', 0, 'KEYBOARD'],
  ['tabStops', 0, 'KEYBOARD'],
  ['states', ['ready'], 'MISSING_STATE'],
  ['png', 'bad', 'STALE_RENDER'],
  ['content', 'old', 'STALE_RENDER'],
  ['width', 800, 'MISSING_VIEW_390'],
])
  exam('render ' + key + ' ' + value, () => {
    const j = copy();
    j.views[0][key] = value;
    assert.ok(E.designer(j).issues.includes(issue));
  });
for (const [title, change] of [
  ['no sources', (j) => (j.sources = [])],
  ['no claims', (j) => (j.claims = [])],
  ['one host', (j) => (j.sources[1].url = j.sources[0].url)],
  ['duplicate text', (j) => (j.sources[1].body = j.sources[0].body)],
  ['bad date', (j) => (j.sources[0].date = '2025-02-30')],
  ['future', (j) => (j.sources[0].date = '2999-01-01')],
  ['missing quote', (j) => (j.claims[0].citations[0].quote = 'wrong 5')],
  ['wrong value', (j) => (j.claims[0].value = '55')],
  ['bad URL', (j) => (j.sources[1].url = 'bad')],
  ['duplicate id', (j) => (j.sources[0].id = 'b')],
])
  exam(title, () => {
    const j = copy();
    change(j);
    assert.ok(E.researcher(j).issues.length);
  });
for (const n of [-9999, -400, -10, -1, 0, 1, 2, 3, 4, 5, 7, 12, 40, 800, 9998])
  exam('hidden off-by-one ' + n, () => {
    const q = E.qa(
      {
        oracle: [
          [-10000, n, 1],
          [n + 1, 10000, 2],
        ],
      },
      E.developer({
        candidate: [
          [n + 1, 1],
          [10000, 2],
        ],
      }),
    );
    assert.equal(q.failed, 1);
    assert.deepEqual(q.counterexamples, [{ input: n + 1, expected: 2, actual: 1 }]);
  });
for (const [label, mutate] of [
  ['cycle', (j) => (j.modules[1].needs = ['queue'])],
  ['missing dependency', (j) => (j.modules[0].needs = ['unknown'])],
  ['orphan goal', (j) => j.criteria.push('new')],
  ['duplicate module', (j) => j.modules.push(j.modules[0])],
  ['rollback', (j) => (j.rollback = '')],
  ['decision', (j) => (j.decision = '')],
  ['alternative', (j) => (j.alternative = '')],
  ['missing design', (j) => (j.views = [])],
  ['missing oracle', (j) => (j.oracle = [])],
  ['empty candidate', (j) => (j.candidate = [])],
])
  exam(label, () => {
    const j = copy();
    mutate(j);
    assert.equal(evaluate(j).status, 'BLOCKED');
  });
exam('all roles', () => assert.deepEqual(Object.keys(evaluate(demo).reports), roles));
exam('clean advisory', () => assert.equal(evaluate(demo).status, 'CHECKS_ONLY'));
exam('limited design review', () =>
  assert.deepEqual(
    plan({ project: 'A', revision: '1', task: 'تصميم فقط', criteria: ['RTL'], roles: ['designer'] }).active,
    ['designer', 'auditor', 'documentation'],
  ),
);
exam('no self-approval', () => assert.equal(evaluate({ ...demo, ownerApproved: true }).ownerApproved, false));
exam('ambiguous task', () =>
  assert.equal(evaluate({ ...demo, task: 'عدل ولكن بدون تعديل' }).status, 'BLOCKED'),
);
exam('blind QA and independent veto', async () => {
  const calls = [];
  const out = await review(demo, evaluate(demo), model, async (a, b, p) => {
    calls.push(p);
    return { ...response, decision: p.includes('Role: architect.') ? 'BLOCK' : 'REVIEW' };
  });
  assert.equal(calls.length, 8);
  assert.match(calls[0], /Role: qa/);
  assert.doesNotMatch(calls[0], /candidate|classify|opinions/);
  assert.equal(out.status, 'BLOCKED');
  assert.equal(out.blockers[0].owner, 'architect');
});
exam('bad reply', () =>
  assert.rejects(review(demo, evaluate(demo), model, async () => ({ decision: 'REVIEW' }))),
);
exam('duplicate and urgent ordering', async () => {
  const calls = [],
    a = { ...demo, task: 'urgent' };
  const out = await portfolio([demo, a, demo], (j) => calls.push(j.task));
  assert.deepEqual(calls, [a.task, demo.task]);
  assert.equal(out[0], out[2]);
});
exam('parallel projects', async () => {
  let active = 0,
    peak = 0;
  await portfolio([demo, { ...demo, project: 'B' }, { ...demo, project: 'C' }], async () => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setImmediate(r));
    active--;
  });
  assert.equal(peak, 2);
});
exam('scores require external evidence', () => assert.throws(() => grade({ completed: 1 })));
const d = 'a'.repeat(64);
for (const [label, change] of [
  ['no paid calls', { paid: true }],
  ['privacy', { privateData: true }],
  ['unknown cost', { paid: null }],
  ['undeclared addition', { after: { a: d } }],
  ['undeclared deletion', { before: { a: d } }],
  ['locked folder', { allowed: ['A/b'], locked: ['a'], after: { 'A/b': d } }],
  ['invalid path', { allowed: ['../x'] }],
  ['invalid digest', { before: { x: 'abc' } }],
  ['missing evidence', { after: null }],
  ['study', { allowed: ['x'], after: { x: d } }],
])
  exam(label, () => assert.ok(E.auditor({ ...demo, ...change }, label === 'study').issues.length));
assert.equal(count, 100);

test('memory persists across reopen, isolates revisions and rechecks corrected input', (t) => {
  const fs = require('node:fs'),
    dir = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'v7-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = dir + '/test.sqlite',
    bad = {
      ...demo,
      candidate: [
        [5, 0],
        [10000, 1],
      ],
    };
  let db = open(file);
  db.record(bad, evaluate(bad));
  db.note({ ...demo, kind: 'owner', note: 'Review only' });
  db.note({ ...demo, kind: 'project', note: 'r1' });
  db.note({
    ...demo,
    kind: 'performance',
    reference: 'case-1',
    role: 'qa',
    metrics: { correct: 1, detection: 1, compliance: 1, nonRecurrence: 1, efficiency: 1, speed: 0 },
  });
  db.close();
  db = open(file);
  try {
    const m = db.recall(demo);
    assert.equal(m.performance[0].score, 95);
    assert.equal(m.owner.length, 1);
    assert.equal(m.project.length, 1);
    assert.deepEqual(m.regressions, [5]);
    assert.equal(db.recall({ ...demo, revision: 'other' }).warnings.length, 0);
    assert.equal(db.recall({ ...demo, project: 'other' }).owner.length, 0);
    const out = evaluate(demo, m);
    assert.deepEqual(out.reports.qa.replayed, [{ input: 5, expected: 1, actual: 1 }]);
    db.record(demo, out);
    assert.equal(db.recall(demo).experience.length, 1);
  } finally {
    db.close();
  }
});

test('real worker threads keep projects separate and preserve vetoes', async () => {
  const { parallelCheck } = require('../v7/worker.cjs');
  const out = await portfolio([demo, { ...demo, project: 'two', paid: true }], parallelCheck);
  assert.deepEqual(
    out.map((r) => r.status),
    ['CHECKS_ONLY', 'BLOCKED'],
  );
  assert.deepEqual(
    out.map((r) => r.project),
    ['demo', 'two'],
  );
});
test('audit compares actual edited, deleted and added files without returning their content', (t) => {
  const { manifest } = require('../v7/manifest.cjs');
  const fs = require('node:fs'),
    path = require('node:path'),
    dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'v7-files-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'old'), 'original');
  fs.writeFileSync(path.join(dir, 'a'), 'original');
  const before = manifest(dir);
  fs.unlinkSync(path.join(dir, 'old'));
  fs.writeFileSync(path.join(dir, 'new'), 'added');
  fs.writeFileSync(path.join(dir, 'a'), 'edited');
  const after = manifest(dir);
  const out = E.auditor({ ...demo, before, after, allowed: ['a', 'new'], locked: ['old'] }, false);
  assert.deepEqual(out.changes.sort(), ['a', 'new', 'old']);
  assert.deepEqual(out.issues, ['OUT_OF_SCOPE', 'LOCKED']);
  assert.ok(!JSON.stringify(out).includes('original'));
});
test('no positive status on unanimous ungrounded opinions', async () => {
  const r = await review(demo, evaluate(demo), model, async () => ({
    ...response,
    evidence: 'made up fact',
  }));
  assert.equal(r.blockers.filter((x) => x.issue === 'INSUFFICIENT_MODEL_EVIDENCE').length, 8);
  assert.equal(r.status, 'BLOCKED');
});
test('a read only design review can test screenshots without demanding numeric code', () => {
  const j = { ...demo, task: 'افحص تصميم الجوال بدون تعديل', full: false, roles: ['designer'] };
  for (const k of ['candidate', 'oracle', 'sources', 'claims', 'modules']) delete j[k];
  const r = evaluate(j);
  assert.equal(r.status, 'CHECKS_ONLY');
  assert.equal(r.reports.developer, undefined);
  assert.equal(r.reports.qa.kind, 'consistency');
});
test('refuse missing dependencies, private inference and stale report before any calls', async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    return response;
  };
  for (const j of [
    { ...demo, privateData: true },
    { ...demo, synthetic: false },
  ]) {
    await assert.rejects(review(j, evaluate(j), model, send));
  }
  await assert.rejects(review(demo, evaluate({ ...demo, project: 'other' }), model, send));
  await assert.rejects(review(demo, evaluate(demo), {}, send));
  assert.equal(calls, 0);
});
test('role grade prioritizes compliance and accuracy', () => {
  const metrics = { correct: 1, detection: 1, compliance: 1, nonRecurrence: 1, efficiency: 1, speed: 1 };
  assert.equal(grade(metrics).score, 100);
  assert.equal(grade({ ...metrics, correct: 0 }).score, 65);
  assert.equal(grade({ ...metrics, compliance: 0.99 }).meetsTargets, false);
});
test('poor external verdict needs independent recheck even with green software checks', () => {
  const r = evaluate(demo, {
    performance: [{ role: 'developer', score: 90, criticalFailure: true, meetsTargets: false }],
  });
  assert.equal(r.status, 'BLOCKED');
  assert.equal(r.blockers[0].issue, 'EXTERNAL_RECHECK_REQUIRED');
});

test('a negated verb alone is not a conflicting implementation order', () => {
  assert.equal(intent('Do not edit this report').needsClarification, false);
  assert.equal(intent('Do not edit this report but change it now').needsClarification, true);
});
test('public research checks the entire allowlist before requesting any source', async () => {
  const { collect } = require('../v7/research.cjs');
  const refs = structuredClone(require('../v7/references.json'));
  let requests = 0;
  const send = async (url) => {
    requests++;
    return new Response(JSON.stringify({ name: 'playwright', url }), {
      headers: { 'content-type': 'application/json' },
    });
  };
  const out = await collect(refs, send);
  assert.equal(out.matches.length, 2);
  assert.equal(out.externalTruthVerified, false);
  refs.sources[1].url = 'https://example.invalid/unknown';
  await assert.rejects(collect(refs, send));
  assert.equal(requests, 2);
});
test('a scheduling hint must not be passed off as a business rule', () => {
  const { packet } = require('../v7/local.cjs');
  const qa = packet(demo, evaluate(demo), 'qa', {});
  assert.doesNotMatch(qa.prompt, /"priority":2/);
  assert.match(qa.prompt, /urgent at five/);
});
test('opaque tracking hashes are not enough to support a review', async () => {
  const out = await review(demo, evaluate(demo), model, async () => ({
    ...response,
    evidence: demo.views[0].png,
  }));
  assert.ok(out.blockers.some((x) => x.owner === 'designer'));
});
