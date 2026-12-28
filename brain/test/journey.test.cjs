'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { journey } = require('../v8/journey.cjs');

function fixture() {
  const spec = [['start', 'edit', 'review'], ['review', 'save', 'done']];
  return { states: ['start', 'review', 'done'], start: 'start', goals: ['done'],
    spec, forbidden: [['start', 'save']], candidate: structuredClone(spec),
    traces: [[['save', 'start'], ['edit', 'review'], ['save', 'done']]] };
}
const issues = (j) => Object.values(journey(j)).flatMap((role) => role.issues);

test('valid journey keeps QA independent from the candidate and developer context blind to expected outcomes', () => {
  const j = fixture();
  assert.deepEqual(issues(j), []);
  const { architect, developer, qa } = journey(j);
  assert.equal('spec' in developer.context, false);
  assert.equal('traces' in developer.context, false);
  assert.equal('candidate' in architect.context, false);
  assert.equal('candidate' in qa.context, false);
  assert.equal(qa.externalTruthVerified, false);
  j.spec[0][2] = 'other';
  architect.context.spec[0][2] = 'changed';
  assert.equal(qa.context.spec[0][2], 'review');
  const other = fixture();
  other.candidate = [];
  assert.deepEqual(journey(other).qa, qa);
});

const probes = [
  ['architect', 'UNREACHABLE_STATE', (j) => j.states.push('ghost')],
  ['architect', 'NO_PATH_TO_GOAL', (j) => {
    j.states.push('trap');
    j.spec.push(['review', 'quit', 'trap'], ['trap', 'retry', 'trap']);
  }],
  ['developer', 'WRONG_DESTINATION', (j) => j.candidate[1][2] = 'start'],
  ['developer', 'MISSING_TRANSITION', (j) => j.candidate.pop()],
  ['developer', 'FORBIDDEN_TRANSITION', (j) => j.candidate.push(['start', 'save', 'done'])],
  ['developer', 'EXTRA_TRANSITION', (j) => j.candidate.push(['review', 'discard', 'start'])],
  ['qa', 'FORBIDDEN_ACTION_SUCCEEDED', (j) => j.traces[0][0][1] = 'done'],
  ['qa', 'OBSERVATION_MISMATCH', (j) => j.traces[0][2][1] = 'start'],
  ['qa', 'MISSING_NEGATIVE_COVERAGE', (j) => j.traces[0].shift()],
  ['qa', 'MISSING_POSITIVE_COVERAGE', (j) => j.traces[0].splice(1)],
];
for (const [role, issue, change] of probes) test('journey probe ' + issue, () => {
  const j = fixture();
  change(j);
  assert.ok(journey(j)[role].issues.includes(issue));
});

test('all 63 nonempty graphs on two nonterminal states and one goal agree with simple path enumeration', () => {
  const j = fixture();
  const possible = j.states.slice(0, 2).flatMap((s) => j.states.map((t) => [s, t, t]));
  for (let mask = 1; mask < 64; mask++) {
    j.spec = possible.filter((_, i) => mask & (1 << i));
    function shortest(from, to) {
      if (from === to) return [];
      const edge = (u, v) => j.spec.some(([s,, t]) => s === u && t === v);
      if (edge(from, to)) return [to];
      const via = j.states.find((s) => edge(from, s) && edge(s, to));
      return via ? [via, to] : null;
    }
    const { routes, deadEnds, unreachable } = journey(j).architect;
    const expected = j.states.map((state) => ({
      state, fromStart: shortest('start', state), toGoal: shortest(state, 'done'),
    }));
    assert.deepEqual(routes, expected);
    assert.deepEqual(new Set(deadEnds), new Set(expected.filter((r) => r.fromStart && !r.toGoal).map((r) => r.state)));
    assert.deepEqual(unreachable, expected.filter((r) => !r.fromStart).map((r) => r.state));
  }
});

test('completing both branches and a retry cycle covers every edge and negative action', () => {
  const j = fixture();
  j.spec.push(['start', 'سريع', 'done'], ['review', 'retry', 'start']);
  j.candidate = j.spec.slice().reverse();
  j.traces.push([['edit', 'review'], ['retry', 'start'], ['سريع', 'done']]);
  assert.deepEqual(issues(j), []);
  const { architect, qa } = journey(j);
  assert.deepEqual(architect.alternatives, [['edit', 'save'], ['سريع']]);
  assert.equal(qa.verifiedTransitions, 4);
  assert.equal(qa.verifiedNegatives, 1);
});

test('a shorter failing path wins independently of candidate and trace ordering', () => {
  const j = fixture();
  j.candidate[1][2] = 'start';
  j.candidate.push(['start', 'save', 'done']);
  j.traces[0][2][1] = 'start';
  j.traces.push([['save', 'done']]);
  const { developer, qa } = journey(j);
  assert.deepEqual(developer.counterexample.actions, ['save']);
  assert.deepEqual(qa.counterexample.actions, ['save']);
  assert.equal(qa.counterexample.index, 1);
  assert.equal(qa.failures.length, 2);
  assert.equal(developer.differences.length, 2);
});

test('a divergent trace cannot claim coverage for later actions, and an extra observed action is not a negative', () => {
  const j = fixture();
  j.traces[0][0][0] = 'arbitrary';
  const { qa } = journey(j);
  assert.ok(qa.issues.includes('UNSPECIFIED_ACTION'));
  assert.equal(qa.verifiedTransitions, 0);
  assert.equal(qa.verifiedNegatives, 0);
});

test('partial paths, ambiguous transitions, undeclared states and conflicting rules fail closed', () => {
  const j = fixture();
  j.traces.push([['edit', 'review']]);
  j.spec.push(j.spec[0], ['done', 'retry', 'start'], ['unknown', 'leave', 'done']);
  j.candidate.push(['start', 'edit', 'unknown']);
  j.forbidden.push(['review', 'save']);
  const found = issues(j);
  for (const code of ['INCOMPLETE_TRACE', 'DUPLICATE_SPEC_TRANSITION', 'NONTERMINAL_GOAL',
    'UNKNOWN_SPEC_STATE', 'DUPLICATE_CANDIDATE_TRANSITION', 'UNKNOWN_CANDIDATE_STATE',
    'CONFLICTING_NEGATIVE_SPEC']) assert.ok(found.includes(code), code);
  const noNegatives = fixture();
  noNegatives.forbidden = [];
  assert.ok(issues(noNegatives).includes('MISSING_NEGATIVE_SPEC'));
});

test('bounded strict input excludes extra data, sparse arrays and malformed tuples', () => {
  for (const patch of [{ paid: true }, { traces: [new Array(1)] }, { traces: [[['save']]] },
    { traces: Array(129).fill([['edit', 'review']]) }, { spec: [] }, { goals: ['start'] },
    { states: ['start', 'review', 'done', 'done'] }, { candidate: [['start', ' ', 'done']] }])
    assert.throws(() => journey({ ...fixture(), ...patch }), /Invalid journey/);
});
