'use strict';
const { hash, text } = require('../v7/evidence.cjs');
const { evaluate, roles } = require('../v7/team.cjs');
// Preserve mathematical operators in decisions (e.g. > and >=).
const label = s => typeof s === 'string' ? s.normalize('NFKC').toLowerCase()
  .replace(/\p{Cf}/gu,'').replace(/\s+/gu,' ').trim().replace(/[.!?؟]+$/gu,'').trim() : '';
function rootRTL(html) {
  // Only accept an explicit direction on the root of the admitted HTML fragment.
  const root = html.replace(/^\s*(?:(?:<!--[\s\S]*?-->|<!doctype html>)\s*)*/i,'')
    .match(/^<[a-z][\w:-]*((?:[^>"']|"[^"]*"|'[^']*')*)>/i);
  if (!root) return false;
  const attrs = [...root[1].matchAll(/\s+([^\s=/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)];
  const dirs = attrs.filter(m=>m[1].toLowerCase()==='dir');
  return dirs.length===1 && /^(?:"rtl"|'rtl'|rtl)$/i.test(dirs[0][2]);
}
const roster = [...roles, 'brian'];
const next = {
  researcher: 'Verify the exact claim and obtain two independent sources.',
  architect: 'Repair the dependency graph and identify affected modules.',
  developer: 'Compare the proposed rule with the failing input. Submit a new candidate.',
  designer: 'Render both layouts again and check focus, labels and clipping.',
  qa: 'Retest the counterexample and both neighbours against the frozen oracle.',
  auditor: 'Reconcile the changed paths with the owner scope.',
  documentation: 'Rebuild the decision record with a distinct alternative and rollback.',
  brian: 'Resolve conflicting requirements and retain open objections.',
};
function inspect(job, policy = {}, history = []) {
  if (job.locked !== undefined && !Array.isArray(job.locked)) throw Error('Invalid lock list');
  const j = { ...job, locked: [...new Set([...(job.locked || []), ...(policy.locked || [])])] };
  const out = evaluate(j),
    { reports, plan } = out;
  const add = (role, issue) => {
    if (!out.blockers.some((x) => x.owner === role && x.issue === issue)) {
      out.blockers.push({ owner: role, issue });
      if (reports[role]) reports[role].issues.push(issue);
    }
  };
  if (policy.readOnly && reports.auditor.changes?.length) add('auditor', 'OWNER_READ_ONLY');
  if (policy.allowed && reports.auditor.changes?.some((f) => !policy.allowed.includes(f)))
    add('auditor', 'OWNER_SCOPE');
  if (new Set(job.criteria.map(label)).size !== job.criteria.length) add('brian','DUPLICATE_GOAL');
  const r = reports.researcher;
  const recordPartial=(c,ref)=>{
    const escaped=c.value.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
    if(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','u').test(ref.quote))return;
    add('researcher','PARTIAL_VALUE');
    const bound=(s)=>s.length>240?{text:s.slice(0,240),truncated:true}:{text:s,truncated:false};
    r.partialValuesTotal=(r.partialValuesTotal??0)+1;
    const witnesses=r.partialValues??=[];
    if(witnesses.length<16)witnesses.push({claim:bound(c.key),sourceId:bound(ref.id),expected:bound(c.value),quote:bound(ref.quote)});
  };
  if (r && r.matches && !r.issues.length) {
    r.coverage = job.claims.map((c) => {
      const ids = r.matches.filter((m) => m.claim === c.key).map((m) => m.id);
      const sources = job.sources.filter((s) => ids.includes(s.id));
      const dates = sources.map((s) => s.date).sort();
      const publishers = new Set(
        sources.map(
          (s) => label(s.publisher).replace(/[^\p{L}\p{N}]/gu,'') || new URL(s.url).hostname.replace(/^www\./, ''),
        ),
      );
      if (publishers.size < 2) add('researcher', 'SHARED_PUBLISHER');
      if (policy.since && dates[0] < policy.since) add('researcher', 'STALE_REFERENCE');
      for (const ref of c.citations) recordPartial(c,ref);
      return { claim: c.key, sources: ids, oldest: dates[0], externalTruthVerified: false };
    });
  }else if(r&&Array.isArray(r.matches)&&r.matches.length){
    // An unrelated bad citation must not hide a proven partial-value match.
    // Revisit only quotations for which the v7 matcher provides exact source evidence.
    const matches=new Set(r.matches.map(m=>JSON.stringify([m.claim,m.id,m.offset,m.digest])));
    const sources=new Map();
    for(const s of job.sources)if(s&&text(s.id)&&text(s.body)){
      const row={body:s.body,digest:hash(s.body)};
      if(!sources.has(s.id))sources.set(s.id,[]);
      sources.get(s.id).push(row);
    }
    for(const c of job.claims){
      if(!c||!text(c.key)||!text(c.value)||!Array.isArray(c.citations)||c.citations.length<1||c.citations.length>128)continue;
      for(const ref of c.citations){
        if(!ref||!text(ref.id)||!text(ref.quote)||!ref.quote.includes(c.value))continue;
        if((sources.get(ref.id)||[]).some(s=>{
          const offset=s.body.indexOf(ref.quote);
          return offset>=0&&matches.has(JSON.stringify([c.key,ref.id,offset,s.digest]));
        }))recordPartial(c,ref);
      }
    }
  }
  const a = reports.architect;
  if (a?.order?.length) {
    for (const m of job.modules) {
      if (new Set(m.needs).size !== m.needs.length) add('architect','DUPLICATE_DEPENDENCY');
      if (Array.isArray(m.covers) && m.covers.some(goal=>!job.criteria.includes(goal)))
        add('architect','UNKNOWN_COVERAGE');
    }
    const levels = new Map(),
      impact = new Set(job.changedModules || []);
    for (const id of impact) if (!a.order.includes(id)) add('architect', 'UNKNOWN_CHANGE');
    for (const id of a.order) {
      const m = job.modules.find((m) => m.id === id);
      levels.set(id, 1 + Math.max(0, ...m.needs.map((x) => levels.get(x))));
      if (m.needs.some((n) => impact.has(n))) impact.add(id);
    }
    a.waves = Array.from({ length: Math.max(...levels.values()) }, (_, i) =>
      a.order.filter((id) => levels.get(id) === i + 1),
    );
    a.affected = a.order.filter((id) => impact.has(id));
    a.retest = a.trace.filter((t) => t.owners.some((id) => impact.has(id))).map((t) => t.goal);
  }
  const dev = reports.developer;
  if (dev?.build) {
    const cuts = job.candidate;
    dev.redundant = cuts.flatMap((row, i) => (row[1] === cuts[i + 1]?.[1] ? [row[0]] : []));
    if (policy.readOnly) delete dev.source;
    if (dev.source) {
      dev.python = [
        'def classify(x):',
        '    if type(x) is not int or abs(x) > 10000: raise ValueError()',
        ...cuts.map(([n, v]) => '    if x <= ' + n + ': return ' + v),
      ].join('\n');
      dev.pythonDigest = hash(dev.python);
    }
  }
  const d = reports.designer;
  if (d?.renderEvidence) {
    if (new Set(job.views.map((v) => v.png)).size !== 2) add('designer', 'REUSED_IMAGE');
    if (job.rtl === true && !rootRTL(job.html)) add('designer', 'RTL_MISSING');
    d.perDevice = job.views.map((v) => ({
      width: v.width,
      overhang: v.scrollWidth - v.width,
      focusGap: v.controls - v.tabStops,
    }));
    if (job.views.some((v) => v.tabStops < 0 || v.scrollWidth < 1)) add('designer', 'INVALID_METRICS');
  }
  const qa = reports.qa;
  if (qa?.tested) {
    const probes = new Set(
      job.oracle
        .flatMap(([lo, hi]) => [lo - 1, lo, lo + 1, hi - 1, hi, hi + 1])
        .filter((n) => Math.abs(n) <= 10000),
    );
    const check = (n) => ({
      input: n,
      expected: job.oracle.find(([lo, hi]) => lo <= n && n <= hi)[2],
      actual: job.candidate.find(([hi]) => hi >= n)[1],
    });
    qa.boundaries = [...probes].sort((a, b) => a - b).map(check);
    qa.replayed = [
      ...new Set(history.filter((x) => x.oracle === qa.oracle).flatMap((x) => x.failedInputs)),
    ].map(check);
    qa.caughtMutations = job.oracle
      .slice(1)
      .filter(([lo, , v], i) => v !== job.oracle[i][2] && probes.has(lo)).length;
  }
  const audit = reports.auditor;
  if (audit.changes) {
    const paths = [...new Set([...Object.keys(job.before), ...Object.keys(job.after)])];
    if (new Set(paths.map((x) => x.normalize('NFC').toLowerCase())).size !== paths.length)
      add('auditor', 'AMBIGUOUS_PATH');
    audit.diff = audit.changes.map((path) => ({
      path,
      action: !Object.hasOwn(job.before, path) ? 'add' : !Object.hasOwn(job.after, path) ? 'delete' : 'edit',
    }));
  }
  if (Object.hasOwn(job,'journey')) {
    if (!job.full || job.synthetic !== true || job.privateData !== false || job.paid !== false)
      throw Error('Journey requires full synthetic review');
    const analysis = require('./journey.cjs').journey(job.journey);
    for (const [role,result] of Object.entries(analysis)) {
      if (!reports[role]) throw Error('Journey requires all reviewers');
      reports[role].journey = result;
      for (const issue of result.issues) add(role,issue);
    }
  }
  const doc = reports.documentation;
  if (text(job.decision) && label(job.decision) === label(job.alternative))
    add('documentation', 'IDENTICAL_ALTERNATIVE');
  if (text(job.decision) && label(job.decision) === label(job.rollback))
    add('documentation','IDENTICAL_ROLLBACK');
  doc.evidence = Object.entries(reports)
    .filter(([id]) => id !== 'documentation')
    .map(([id, v]) => ({ role: id, digest: hash(v), issues: [...v.issues] }));
  doc.trace = job.criteria.map((goal) => ({
    goal,
    modules: a?.trace?.find((t) => t.goal === goal)?.owners || [],
    proven: false,
  }));
  out.contract = hash({ job, policy });
  out.status = out.blockers.length ? 'BLOCKED' : 'CHECKS_ONLY';
  return out;
}
module.exports = { inspect, roster, next };
