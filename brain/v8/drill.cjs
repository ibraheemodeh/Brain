'use strict';
// Disposable maintenance-priority project. Never run project-supplied source.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { manifest } = require('../v7/manifest.cjs');
const { capture } = require('../v7/capture.cjs');
const { prepare, experiment } = require('./director.cjs');
const { open } = require('./ledger.cjs');
const { developer } = require('../v7/evidence.cjs');
const baseline = require('../v7/demo.json');
const policy = {
  project: 'maintenance-lab',
  allowed: ['priority.js'],
  locked: ['approved'],
  readOnly: false,
};
async function exercise(render = capture) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brian8-drill-'));
  const db = open();
  try {
    const folder = (name) => path.join(root, name);
    const version = (name, table) => {
      const dir = folder(name);
      fs.mkdirSync(path.join(dir, 'approved'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'approved', 'limits.txt'), 'Routine below 5, urgent from 5');
      fs.writeFileSync(path.join(dir, 'priority.js'), developer({ candidate: table }).source);
      return manifest(dir);
    };
    const before = version('stable', baseline.candidate);
    const candidate = [
      [5, 0],
      [10000, 1],
    ];
    const after = version('proposed', candidate);
    const { views } = await render(baseline.html);
    const job = {
      ...baseline,
      views,
      rtl: true,
      project: policy.project,
      changedModules: ['priority'],
      allowed: policy.allowed,
      candidate,
      before,
      after,
    };
    const broken = prepare(job, policy, db);
    db.record(job, broken);
    const trial = experiment(job, policy, db);
    if (!trial.candidate) throw Error('Did not find a bounded fix');
    const corrected = { ...job, candidate: trial.candidate, after: version('fixed', trial.candidate) };
    const replay = prepare(corrected, policy, db);
    db.record(corrected, replay);
    fs.writeFileSync(path.join(folder('proposed'), 'approved', 'limits.txt'), 'unreviewed replacement');
    const protectedJob = {
      ...corrected,
      after: manifest(folder('proposed')),
      allowed: ['priority.js', 'approved/limits.txt'],
    };
    const lock = prepare(protectedJob, policy, db);
    const snapshot = folder('snapshot.sqlite');
    db.backup(snapshot);
    const restored = open(snapshot, true);
    let history;
    try {
      history = restored.report().uniqueResults;
    } finally {
      restored.close();
    }
    const passed =
      broken.reports.qa.failed === 1 &&
      trial.outcome === 'REVIEW_CANDIDATE' &&
      !trial.adopted &&
      replay.reports.qa.failed === 0 &&
      replay.reports.qa.replayed.some((c) => c.input === 5 && c.actual === 1) &&
      replay.status === 'CHECKS_ONLY' &&
      lock.blockers.some((b) => b.issue === 'LOCKED') &&
      history === 2 &&
      JSON.stringify(manifest(folder('stable'))) === JSON.stringify(before);
    return {
      status: passed ? 'CHECKS_ONLY' : 'BLOCKED',
      exercise: 'synthetic',
      regression: broken.reports.qa.counterexamples,
      trial,
      replayed: replay.reports.qa.replayed,
      protectedChange: lock.blockers,
      restoredResults: history,
      executionAuthority: false,
    };
  } finally {
    db.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}
module.exports = { exercise };
if (require.main === module)
  exercise()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      if (result.status === 'BLOCKED') process.exitCode = 2;
    })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
