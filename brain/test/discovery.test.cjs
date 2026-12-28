'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { discovery, discoveryFixture } = require('../v8/discovery.cjs');
function run(patch) {
  const input = discoveryFixture();
  patch(input);
  return discovery(input);
}

test('comparison exposes sources, leaders and falsifiable opportunity without external claims', () => {
  const input = discoveryFixture();
  const before = structuredClone(input);
  const result = discovery(input);
  assert.deepEqual(input, before);
  assert.deepEqual(discovery(input), result);
  for (const role of Object.values(result)) assert.deepEqual(role.issues, []);
  const r = result.researcher;
  assert.equal(r.externalTruthVerified, false);
  assert.deepEqual(r.opportunity.leaders, ['ref-0']);
  assert.equal(r.rows[1].offset, input.sources[1].body.indexOf(input.sources[1].quote));
  assert.deepEqual(r.opportunity.comparisons[1], {source:'ref-1',stepsOverTarget:2,stepsOverBest:1});
  const tied = run(j => {
    const s = j.sources[1];
    s.steps = 4;
    s.body = s.quote = 'تحتاج هذه العملية إلى ٤ خطوات.';
    j.targetSteps = 4;
  }).researcher.opportunity;
  assert.deepEqual(tied.leaders, ['ref-0', 'ref-1']);
  assert.notEqual(tied.hypothesis, r.opportunity.hypothesis);
});

test('source defects withhold the opportunity, retaining objections and independent proposal checks', () => {
  for (const patch of [
    j => { j.sources[0].publisher = 'One, Inc.'; j.sources[1].publisher = 'ONE INC'; },
    j => { j.sources[0].url = 'https://www.harbor.example/page'; },
    j => { j.sources[0].date = '2025-02-29'; },
    j => { j.sources[0].date = '2026-01-13'; },
    j => { j.sources[1].body = 'Different observations.'; },
    j => { j.sources.pop(); },
    ...['40 steps', '1.4 steps', '4 years and 10 steps', '4 steps or 6 steps'].map(quote =>
      j => { j.sources[0].body = j.sources[0].quote = quote; })
  ]) {
    const r = run(patch);
    assert.ok(r.researcher.issues.length);
    assert.equal(r.researcher.opportunity, null);
    assert.ok(r.documentation.open.includes(r.researcher.issues[0]));
    assert.equal(r.designer.concepts.length, 2);
    assert.equal(r.designer.concepts[0].stepsSavedVsBest, null);
  }
});

test('designer separates review-before-commit from undo, exposes impossible combinations', () => {
  const d = run(j => { j.requirePreview = true; j.choice = 'direct'; j.targetSteps = 2; }).designer;
  assert.deepEqual(d.feasibleFlows, []);
  assert.deepEqual(d.issues, ['PREVIEW_REQUIRED']);
  assert.deepEqual(d.concepts[0].conflicts, ['STEP_BUDGET']);
  assert.deepEqual(d.concepts.map(c => c.stepsSavedVsBest), [1,2]);
  assert.notEqual(d.concepts[0].recovery, d.concepts[1].recovery);
  assert.equal(d.rendered, false);
  assert.equal(d.usabilityVerified, false);
  assert.deepEqual(run(j => { j.targetSteps = 2; }).designer.issues, ['STEP_BUDGET']);
});

test('visual reasoning computes contrast and stack boundary from supplied dimensions', () => {
  const check = (width,foreground) => run(j => {
    j.visual = {width,foreground,background:'#ffffff',targetSize:44};
  }).designer;
  assert.equal(check(128,'#000000').visual.contrast, 21);
  assert.equal(check(128,'#000000').visual.arrangement, 'inline');
  assert.equal(check(127,'#000000').visual.arrangement, 'stacked');
  assert.deepEqual(check(76,'#767676').issues, []);
  assert.deepEqual(check(75,'#777777').issues, ['TEXT_CONTRAST','CONTROL_FIT']);
});

test('lesson reuse follows the actual choice and cannot turn supplied evidence into adoption', () => {
  const first = discovery(discoveryFixture()).documentation;
  const next = run(j => { j.choice = 'direct'; }).documentation;
  assert.deepEqual(first.linked.map(l => l.id), ['L1']);
  assert.deepEqual(next.linked.map(l => l.id), ['L2']);
  assert.equal(next.alternative.id, 'guided');
  assert.equal(next.alternative.extraActions, 1);
  assert.equal(next.linked[0].verified, false);
  assert.equal(next.adopted, false);
  assert.match(next.linked[0].retest, /Undo/);
  for (const change of [
    j => { j.rollback = j.decision.toUpperCase()+'.'; },
    j => { j.lessons.shift(); },
    j => { j.lessons[0].evidence = ''; },
    j => { j.lessons[0].test = j.lessons[0].failure; },
    j => { j.lessons[1].evidence = j.lessons[0].evidence; }
  ]) assert.ok(run(change).documentation.issues.length);
});

test('malformed, excessive or absent material fails closed and does not copy unrelated fields', () => {
  for (const data of [null, {}, {sources:[null,{}],lessons:[null],visual:42}]) {
    for (const report of Object.values(discovery(data))) assert.ok(report.issues.length);
  }
  const report = run(j => {
    j.sources = Array(17).fill(j.sources[0]);
    j.lessons = Array(65).fill(j.lessons[0]);
    j.hidden = j.sources[0].extra = j.lessons[0].extra = 'unrelated-field';
  });
  assert.ok(report.researcher.issues.includes('SOURCE_COUNT'));
  assert.ok(report.documentation.issues.includes('TOO_MANY_LESSONS'));
  assert.ok(!JSON.stringify(report).includes('unrelated-field'));
});

test('source, design and lesson context changes stay scoped to the relevant decisions', () => {
  const before = discovery(discoveryFixture());
  const design = run(j => { j.requirePreview = true; });
  const research = run(j => { j.sources[0].body += ' Revised.'; });
  const docs = run(j => { j.lessons[0].remedy = 'Retain a local snapshot.'; });
  assert.notDeepEqual(before.researcher.context, research.researcher.context);
  assert.notDeepEqual(before.designer.context, design.designer.context);
  assert.notDeepEqual(before.documentation.context, docs.documentation.context);
  assert.deepEqual(before.researcher.context, docs.researcher.context);
  assert.deepEqual(before.designer.context, docs.designer.context);
  assert.deepEqual(before.designer.concepts[0].againstSources.map(r => r.actionsSaved), [1,2]);
});

test('a literal excerpt cannot hide the rest of a count or unit in the supplied source', () => {
  for (const body of ['Total 14 steps.', 'Total 8.4 steps.', 'Total ٠٤ steps.', 'Total 4 stepson.']) {
    const report = run(j => { Object.assign(j.sources[0],{body,quote:'4 steps'}); });
    assert.ok(report.researcher.issues.includes('UNSUPPORTED_COUNT_0'), body);
  }
});

test('reject unknown fields and unsafe scope declarations including inside supplied records', () => {
  for (const flags of [{paid:true},{privateData:true},{synthetic:false},{ownerApproved:true},{paid:0}]) {
    assert.ok(run(j => Object.assign(j,flags)).researcher.issues.includes('INVALID_DISCOVERY_SCOPE'));
  }
  assert.deepEqual(run(j => Object.assign(j,{paid:false,privateData:false,synthetic:true})).researcher.issues, []);
  assert.ok(run(j => { j.sources[0].paid = true; }).researcher.issues.length);
  assert.ok(run(j => { j.lessons[0].approved = true; }).documentation.issues.length);
});
