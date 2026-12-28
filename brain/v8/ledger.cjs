'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const { hash, text } = require('../v7/evidence.cjs');
const { grade } = require('../v7/team.cjs');
const { roster } = require('./roles.cjs');
const schema = 'brian8';
const scopeOf = (j) => hash([j.project, j.revision]);
function open(file = ':memory:', readOnly = false) {
  const db = new DatabaseSync(file, { readOnly });
  db.exec('PRAGMA busy_timeout=4000');
  if (!readOnly)
    db.exec(
      'CREATE TABLE IF NOT EXISTS brian8 (id INTEGER PRIMARY KEY, stamp INTEGER, scope TEXT, type TEXT, key TEXT, body TEXT, UNIQUE(scope,type,key)); CREATE INDEX IF NOT EXISTS byTime ON brian8(stamp)',
    );
  function put(j, type, key, data) {
    const body = JSON.stringify(data);
    const result = db
      .prepare('INSERT OR IGNORE INTO brian8(stamp,scope,type,key,body) VALUES(?,?,?,?,?)')
      .run(Date.now(), scopeOf(j), type, key, body);
    if (
      !result.changes &&
      db.prepare('SELECT body FROM brian8 WHERE scope=? AND type=? AND key=?').get(scopeOf(j), type, key)
        .body !== body
    )
      throw Error('Conflicting evidence');
    return !!result.changes;
  }
  function rows(j, type) {
    return db
      .prepare('SELECT body FROM brian8 WHERE scope=? AND type=? ORDER BY id DESC LIMIT 250')
      .all(scopeOf(j), type)
      .map((x) => JSON.parse(x.body));
  }
  function rate(j) {
    if (![j.project, j.revision, j.reference, j.model].every(text) || !roster.includes(j.role))
      throw Error('Incomplete outcome');
    const score = grade(j.metrics);
    const data = { role: j.role, model: j.model, reference: j.reference, ...score };
    return { stored: put(j, 'grade', hash([j.role, j.model, j.reference]), data), ...data };
  }
  function record(j, out) {
    const q = out.reports.qa;
    const row = {
      project: j.project,
      revision: j.revision,
      contract: out.contract,
      status: out.status,
      blockers: out.blockers,
      roles: [...out.plan.active, 'brian'],
      attempts: out.attempts || [],
      oracle: q?.oracle,
      failedInputs: (q?.counterexamples || []).map((x) => x.input),
      evidence: hash(out.reports),
      opinions: hash(out.opinions || {}),
    };
    return put(j, 'run', hash(row), row);
  }
  function examResult(result) {
    const now = Date.now(),
      j = { project: 'exam', revision: result.exam };
    const last = rows(j, 'exam').find((e) => e.model === result.model);
    const summary = {
      model: result.model,
      exam: result.exam,
      stamp: now,
      correct: result.correct,
      total: result.total,
      falseAccept: result.falseAccept,
      scores: result.scores,
    };
    put(j, 'exam', hash(summary), summary);
    return {
      previous: last?.correct ?? null,
      delta: last ? result.correct - last.correct : null,
      nextDue: now + 7 * 86400000,
    };
  }
  function report(days = 7, now = Date.now()) {
    if (![1, 7, 30].includes(days)) throw Error('Unknown period');
    const raw = db
      .prepare('SELECT stamp,type,body FROM brian8 WHERE stamp BETWEEN ? AND ? ORDER BY id DESC')
      .all(now - days * 86400000, now);
    const runs = raw.filter((x) => x.type === 'run').map((x) => ({ ...JSON.parse(x.body), stamp: x.stamp }));
    const grades = raw.filter((x) => x.type === 'grade').map((x) => JSON.parse(x.body));
    const people = roster.map((role) => {
      const tasks = runs.filter((x) => x.roles.includes(role));
      const scores = grades.filter((x) => x.role === role);
      return {
        role,
        checks: tasks.length,
        flags: tasks.filter((x) => x.blockers.some((b) => b.owner === role)).length,
        graded: scores.length,
        mean: scores.length ? Math.round(scores.reduce((a, b) => a + b.score, 0) / scores.length) : null,
        critical: scores.filter((x) => x.criticalFailure).length,
        attempts: tasks.flatMap((x) => x.attempts).filter((a) => a.role === role).length,
      };
    });
    return {
      days,
      generated: now,
      exams: raw
        .filter((x) => x.type === 'exam')
        .map((x) => JSON.parse(x.body))
        .slice(0, 20),
      uniqueResults: runs.length,
      blocked: runs.filter((x) => x.status === 'BLOCKED').length,
      people,
      recent: runs.slice(0, 25).map(({ stamp, project, revision, status, contract, blockers }) => ({
        stamp,
        project,
        revision,
        status,
        contract,
        blockers,
      })),
    };
  }
  function backup(dest) {
    if (fs.existsSync(dest)) throw Error('Destination exists');
    db.prepare('VACUUM INTO ?').run(dest);
    return verify(dest);
  }
  return { rate, record, report, rows, backup, examResult, close: () => db.close() };
}
function verify(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Invalid backup');
    return { events: db.prepare('SELECT COUNT(*) as n FROM ' + schema).get().n };
  } finally {
    db.close();
  }
}
function restore(src, dest) {
  verify(src);
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  return verify(dest);
}
module.exports = { open, restore };
