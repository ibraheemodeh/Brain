'use strict';
const { DatabaseSync } = require('node:sqlite');
const { hash, text } = require('./evidence.cjs');
const { grade, skills } = require('./team.cjs');
function open(file) {
  const db = new DatabaseSync(file);
  db.exec(
    'PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS brian7 (scope TEXT, kind TEXT, fingerprint TEXT, payload TEXT, PRIMARY KEY(scope,kind,fingerprint))',
  );
  function append(scope, kind, value) {
    db.prepare('INSERT OR IGNORE INTO brian7 VALUES(?,?,?,?)').run(
      scope,
      kind,
      hash(value),
      JSON.stringify(value),
    );
  }
  function load(scope, kind, n = 25) {
    return db
      .prepare('SELECT payload FROM brian7 WHERE scope=? AND kind=? ORDER BY rowid DESC LIMIT ?')
      .all(scope, kind, n)
      .map((r) => JSON.parse(r.payload));
  }
  function scope(j) {
    if (!text(j.project) || !text(j.revision)) throw Error('Missing scope');
    return hash([j.project, j.revision]);
  }
  function record(j, out) {
    if (out.plan.digest !== hash(j)) throw Error('Mismatched report');
    const key = scope(j);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const { owner, issue } of out.blockers)
        append(key, 'errors', { role: owner, issue, task: hash(j.task) });
      for (const x of out.reports.qa?.counterexamples || [])
        append(key, 'regression', { input: x.input, oracle: hash(j.oracle) });
      if (!out.blockers.length)
        append(key, 'experience', {
          contract: out.plan.digest,
          evidence: hash(out.reports),
          status: 'CHECKS_ONLY',
        });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function note(j) {
    const key = scope(j);
    if (j.kind === 'performance') {
      if (!Object.hasOwn(skills, j.role) || !text(j.reference)) throw Error('Incomplete grade');
      const outcome = grade(j.metrics);
      append(key, 'performance', { role: j.role, reference: j.reference, metrics: j.metrics, ...outcome });
      return outcome;
    }
    if (!['owner', 'project'].includes(j.kind) || !text(j.note) || j.note.length > 500)
      throw Error('Invalid note');
    append(key, j.kind, { note: j.note });
    return { stored: true, executionAuthority: false };
  }
  function recall(j) {
    const key = scope(j);
    return {
      owner: load(key, 'owner'),
      project: load(key, 'project'),
      warnings: load(key, 'errors'),
      experience: load(key, 'experience'),
      performance: load(key, 'performance'),
      regressions: load(key, 'regression', 500)
        .filter((r) => j.oracle && r.oracle === hash(j.oracle))
        .map((r) => r.input),
    };
  }
  return { record, note, recall, close: () => db.close() };
}
module.exports = { open };
