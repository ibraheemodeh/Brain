'use strict';
const { createHash } = require('node:crypto');
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const text = (x) => typeof x === 'string' && x.trim().length > 0;
const list = (x) => Array.isArray(x) && x.length > 0 && x.length <= 128;
const unique = (a) => new Set(a).size === a.length;
const result = (issues, data = {}) => ({ issues: [...new Set(issues)], ...data });

function researcher({ sources, claims }) {
  const errors = [],
    matches = [];
  if (!list(sources) || !list(claims)) return result(['MISSING_SOURCES_OR_CLAIMS']);
  const records = new Map();
  for (const s of sources) {
    try {
      const u = new URL(s.url);
      if (
        !text(s.id) ||
        records.has(s.id) ||
        u.protocol !== 'https:' ||
        !text(s.body) ||
        !/^\d{4}-\d\d-\d\d$/.test(s.date) ||
        new Date(s.date).toISOString().slice(0, 10) !== s.date ||
        s.date > new Date().toISOString().slice(0, 10)
      )
        throw Error();
      records.set(s.id, { ...s, host: u.hostname.replace(/^www\./, '') });
    } catch {
      errors.push('INVALID_SOURCE');
    }
  }
  const known = new Map();
  for (const c of claims) {
    if (!text(c.key) || !text(c.value) || !list(c.citations)) {
      errors.push('INVALID_CLAIM');
      continue;
    }
    if (known.has(c.key) && known.get(c.key) !== c.value) errors.push('CONFLICTING_CLAIM');
    known.set(c.key, c.value);
    const hosts = new Set(),
      bodies = new Set();
    for (const ref of c.citations) {
      const s = records.get(ref.id);
      if (!s || !text(ref.quote) || !s.body.includes(ref.quote) || !ref.quote.includes(c.value)) {
        errors.push('UNSUPPORTED_QUOTE');
        continue;
      }
      hosts.add(s.host);
      bodies.add(hash(s.body.trim()));
      matches.push({ claim: c.key, id: s.id, offset: s.body.indexOf(ref.quote), digest: hash(s.body) });
    }
    if (hosts.size < 2 || bodies.size < 2) errors.push('NEED_TWO_DISTINCT_SOURCES');
  }
  return result(errors, { matches, externalTruthVerified: false });
}

function architect({ modules, criteria, rollback }) {
  if (!list(modules) || !list(criteria)) return result(['MISSING_ARCHITECTURE']);
  const errors = [],
    graph = new Map(modules.map((m) => [m.id, m])),
    seen = new Set(),
    stack = new Set(),
    order = [];
  if (graph.size !== modules.length) errors.push('DUPLICATE_MODULE');
  function visit(id) {
    if (stack.has(id)) {
      errors.push('CYCLE');
      return;
    }
    if (seen.has(id)) return;
    const m = graph.get(id);
    if (!text(id) || !m || !Array.isArray(m.needs)) {
      errors.push('MISSING_DEPENDENCY');
      return;
    }
    stack.add(id);
    m.needs.forEach(visit);
    stack.delete(id);
    seen.add(id);
    order.push(id);
  }
  graph.forEach((_, id) => visit(id));
  const trace = criteria.map((goal) => ({
    goal,
    owners: modules.filter((m) => Array.isArray(m.covers) && m.covers.includes(goal)).map((m) => m.id),
  }));
  if (trace.some((t) => !t.owners.length)) errors.push('UNCOVERED_CRITERION');
  if (!text(rollback)) errors.push('NO_ROLLBACK');
  return result(errors, { trace, order: errors.length ? [] : order });
}

// Only emit known operators and bounded integer literals. Never evaluate submitted source.
const integer = (x) => Number.isSafeInteger(x) && Math.abs(x) <= 10000;
function developer({ candidate }) {
  if (
    !list(candidate) ||
    !candidate.every((row) => Array.isArray(row) && row.length === 2 && row.every(integer))
  )
    return result(['INVALID_PROGRAM']);
  if (candidate.at(-1)[0] !== 10000 || candidate.some(([n], i) => i && candidate[i - 1][0] >= n))
    return result(['INVALID_RANGE']);
  const source =
    'function classify(x){\n if(!Number.isInteger(x)||Math.abs(x)>10000)throw RangeError();\n' +
    candidate.map(([n, v]) => ' if(x<=' + n + ')return ' + v + ';').join('\n') +
    '\n}';
  const classify = require('node:vm').compileFunction(source + '\nreturn classify(x);', ['x']);
  return result([], { source, build: hash(source), classify });
}
// QA receives a separate decision table [start, end, expected], never a developer answer.
function cases(oracle) {
  if (
    !list(oracle) ||
    !oracle.every(
      (r, i) =>
        Array.isArray(r) &&
        r.length === 3 &&
        r.every(integer) &&
        r[0] === (i ? oracle[i - 1][1] + 1 : -10000) &&
        r[0] <= r[1],
    ) ||
    oracle.at(-1)[1] !== 10000
  )
    return null;
  const tests = [];
  for (const [start, end, expected] of oracle)
    for (let input = start; input <= end; input++) tests.push({ input, expected });
  return tests;
}
function qa({ oracle }, build, regressions = []) {
  const tests = cases(oracle);
  if (!tests || !build?.classify) return result(['NO_INDEPENDENT_ORACLE_OR_BUILD']);
  const failed = [],
    replayed = [];
  for (const { input, expected } of tests) {
    const actual = build.classify(input);
    if (actual !== expected) failed.push({ input, expected, actual });
  }
  for (const input of new Set(regressions.filter(integer))) {
    const test = tests[input + 10000];
    replayed.push({ ...test, actual: build.classify(input) });
  }
  return result(failed.length ? ['BEHAVIOR_MISMATCH'] : [], {
    tested: tests.length,
    failed: failed.length,
    counterexamples: failed.slice(0, 16),
    replayed,
    oracle: hash(oracle),
    build: build.build,
  });
}
function designer({ views, html }) {
  if (!list(views) || views.length !== 2 || !text(html)) return result(['MISSING_RENDER']);
  const errors = [];
  for (const width of [390, 1440]) {
    const rows = views.filter((v) => v.width === width);
    if (rows.length !== 1) {
      errors.push('MISSING_VIEW_' + width);
      continue;
    }
    const v = rows[0];
    if (v.content !== hash(html) || !/^[a-f0-9]{64}$/.test(v.png)) errors.push('STALE_RENDER');
    if (!Number.isFinite(v.scrollWidth) || v.scrollWidth > width || v.scrollWidth <= 0)
      errors.push('OVERFLOW');
    if (!Number.isInteger(v.controls) || v.controls < 1 || v.tabStops !== v.controls) errors.push('KEYBOARD');
    if (v.unlabelled !== 0 || v.clipped !== 0) errors.push('ACCESSIBILITY_OR_CLIPPING');
    if (
      !Array.isArray(v.states) ||
      !['ready', 'loading', 'empty', 'error', 'offline'].every((s) => v.states?.includes(s))
    )
      errors.push('MISSING_STATE');
  }
  return result(errors, { renderEvidence: views.map((v) => v.png), visualApproval: false });
}

function auditor({ before, after, allowed, locked = [], paid, privateData }, study) {
  const valid = (p) =>
    text(p) &&
    p.normalize('NFC') === p &&
    !/[\\:\x00-\x1f]/.test(p) &&
    p.split('/').every((v) => v && v !== '.' && v !== '..' && v.trim() === v);
  const manifest = (m) =>
    m &&
    typeof m === 'object' &&
    !Array.isArray(m) &&
    Object.entries(m).every(([p, d]) => valid(p) && typeof d === 'string' && /^[a-f0-9]{64}$/.test(d));
  if (
    !manifest(before) ||
    !manifest(after) ||
    ![allowed, locked].every((a) => Array.isArray(a) && a.every(valid))
  )
    return result(['MISSING_OR_INVALID_MANIFEST']);
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changes = paths.filter(
    (p) => !Object.hasOwn(before, p) || !Object.hasOwn(after, p) || before[p] !== after[p],
  );
  const errors = [];
  if (paid !== false || privateData !== false) errors.push('COST_OR_PRIVATE_DATA');
  if (study && changes.length) errors.push('READ_ONLY');
  if (changes.some((p) => !allowed.includes(p))) errors.push('OUT_OF_SCOPE');
  if (
    changes.some((p) =>
      locked.some(
        (l) => p.toLowerCase() === l.toLowerCase() || p.toLowerCase().startsWith(l.toLowerCase() + '/'),
      ),
    )
  )
    errors.push('LOCKED');
  return result(errors, { changes, source: 'supplied manifests' });
}
function documentation({ criteria, decision, alternative, rollback, task, project, revision }, reports) {
  const missing = ['decision', 'alternative', 'rollback'].filter(
    (k) => !text({ decision, alternative, rollback }[k]),
  );
  return result(
    missing.map((k) => 'MISSING_' + k.toUpperCase()),
    {
      project,
      revision,
      criteria,
      decision,
      alternative,
      rollback,
      taskDigest: hash(task),
      evidence: Object.entries(reports).map(([role, r]) => ({ role, digest: hash(r), issues: r.issues })),
    },
  );
}
module.exports = {
  hash,
  text,
  list,
  unique,
  researcher,
  architect,
  developer,
  designer,
  qa,
  auditor,
  documentation,
  cases,
};
