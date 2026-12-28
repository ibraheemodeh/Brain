'use strict';
const { text } = require('../v7/evidence.cjs');
const { packet, generate } = require('../v7/local.cjs');
const { localName } = require('../adapters/local-registry.cjs');
const { inspect, next } = require('./roles.cjs');
const { plan } = require('../v7/team.cjs');
const products=require('./product-review.cjs');
const receipts=require('./receipt-review.cjs');
function policyFor(policy, project) {
  if (
    !policy ||
    policy.project !== project ||
    !Array.isArray(policy.locked) ||
    !policy.locked.every(text) ||
    !Array.isArray(policy.allowed) ||
    !policy.allowed.every(text) ||
    typeof policy.readOnly !== 'boolean' ||
    Object.keys(policy).some(
      (k) => !['project', 'readOnly', 'locked', 'allowed', 'since', 'models','productReview'].includes(k),
    ) ||
    (Object.hasOwn(policy,'productReview')&&(!policy.productReview||
      Object.keys(policy.productReview).sort().join()!=='buildCurrent,contract'||
      !products.validPolicy(policy.productReview.contract,policy.productReview.buildCurrent))) ||
    (policy.since !== undefined &&
      (!/^\d{4}-\d\d-\d\d$/.test(policy.since) ||
        new Date(policy.since).toISOString().slice(0, 10) !== policy.since))
  )
    throw Error('Owner contract mismatch');
  return policy;
}
function rank(candidates, grades, role) {
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 5)
    throw Error('Missing role candidates');
  const seen = new Set();
  return candidates
    .map((m) => {
      if (
        !localName(m.name) ||
        !/^[a-f0-9]{64}$/.test(m.digest) ||
        /^0+$/.test(m.digest) ||
        seen.has(m.digest)
      )
        throw Error('Invalid or duplicate pin');
      seen.add(m.digest);
      const recent = grades.filter((x) => x.role === role && x.model === m.digest).slice(0, 5);
      const mean = recent.length ? recent.reduce((n, x) => n + x.score, 0) / recent.length : null;
      const paused =
        !!recent[0]?.criticalFailure ||
        (recent.length >= 3 && recent.filter((x) => !x.meetsTargets).length > recent.length / 2);
      return { name: m.name, digest: m.digest, samples: recent.length, mean, paused };
    })
    .sort(
      (a, b) =>
        Number(a.paused) - Number(b.paused) ||
        (b.samples >= 3 ? b.mean : -1) - (a.samples >= 3 ? a.mean : -1),
    );
}
function briefing(j, out, runs) {
  const assignments = [];
  for (const role of [...out.plan.active, 'brian']) {
    const past = runs.flatMap((r) => r.blockers.filter((x) => x.owner === role).map((x) => x.issue));
    const issues = out.blockers.filter((x) => x.owner === role).map((x) => x.issue);
    assignments.push({
      role,
      task: out.plan.skills[role]+(out.productAcceptance?' '+products.coaching[role]:''),
      issues,
      prior: [...new Set(past)].slice(0, 6),
      repeat: issues.filter((i) => past.includes(i)),
      next: issues.length ? next[role] : null,
    });
  }
  return {
    project: j.project,
    goal: j.task,
    priority: out.plan.policy.priority,
    criteria: j.criteria,
    assignments,
    reviewOrder: [
      'qa',
      'researcher',
      'architect',
      'developer',
      'designer',
      'auditor',
      'documentation',
      'brian',
    ].filter((r) => r === 'brian' || out.plan.active.includes(r)),
  };
}
function prepare(j, policy, db) {
  plan(j);
  policyFor(policy, j.project);
  const runs = db?.rows(j, 'run') || [];
  const out = inspect(j, policy, runs);
  if (policy.readOnly) out.plan.policy.readOnly = true;
  // Explicit major redesign is set by the scoped intake, not inferred as authority
  // from free text. An owner-required gate cannot be suppressed by the candidate.
  if(Object.hasOwn(policy,'productReview')||Object.hasOwn(j,'productMode')||Object.hasOwn(j,'productReceipt')||products.explicitMajorRequest(j.task)){
    const local=[];
    const add=(issue,field,kind='BLOCKED')=>local.push({owner:'brian',issue,field,kind});
    if(j.productMode!=='major-redesign')add('PRODUCT_SCOPE_REQUIRED','productMode');
    if(j.synthetic!==true||j.privateData!==false||j.paid!==false||j.full!==true)
      add('PRODUCT_FULL_SYNTHETIC_REQUIRED','job');
    if(!policy.productReview)add('PRODUCT_OWNER_POLICY_REQUIRED','policy','NEEDS_EVIDENCE');
    if(!j.productReceipt)add('PRODUCT_RECEIPT_REQUIRED','receipt','NEEDS_EVIDENCE');
    let result;
    if(policy.productReview&&j.productReceipt){
      const effective={project:j.project,ownerScope:(policy.readOnly||out.plan.policy.readOnly)?'review_only':'proposal',
        buildCurrent:policy.productReview.buildCurrent,allowedPaths:policy.allowed,
        lockedPaths:[...new Set([...policy.locked,...(j.locked||[])])],requiresBackupForMigration:true,
        product:policy.productReview.contract};
      if(j.revision!==effective.buildCurrent)add('PRODUCT_BUILD_MISMATCH','revision');
      result=receipts.review(j.productReceipt,effective);
      for(const b of result.blockers)add('PRODUCT_'+b.rule,b.field,b.rule==='P2'?'NEEDS_EVIDENCE':result.status);
      if(!result.blockers.some(b=>b.rule==='R0')){
        const changes=out.reports.auditor?.changes;
        if(!Array.isArray(changes)||JSON.stringify([...changes].sort())!==JSON.stringify([...j.productReceipt.proposedChanges].sort()))
          add('PRODUCT_MANIFEST_MISMATCH','proposedChanges');
      }
    }
    if(local.length){
      const previouslyBlocked=out.blockers.length>0;
      out.blockers.push(...local.map(({kind,...v})=>v));
      out.status=previouslyBlocked||local.some(x=>x.kind==='BLOCKED')?'BLOCKED':'NEEDS_EVIDENCE';
    }
    // A post-build receipt can never replace the pre-design owner handoff.
    out.designGate={status:'STUDIO_REQUIRED',implementationAllowed:false,
      required:['comparators','logic','concept PNG','independent reviews','explicit owner approval'],
      reviewCommand:'studio',receiptIsApproval:false};
    out.productAcceptance={status:local.length?out.status:'CHECKS_ONLY',receipt:result??null,
      ...(local.length?{}:{contract:structuredClone(policy.productReview.contract)}),originalityVerified:false,executionAuthority:false};
  }
  out.brief = briefing(j, out, runs);
  out.memory = {
    warnings: out.brief.assignments.flatMap((a) => a.prior.map((issue) => ({ role: a.role, issue }))),
  };
  out.executionAuthority = false;
  out.ownerApproved = false;
  return out;
}
async function council(j, policy, db, send = generate) {
  // Freeze one private snapshot before any asynchronous provider/reviewer callback.
  // A caller can retain references to both inputs; no later role may see edits
  // after an earlier role reviewed the original contract.
  [j,policy]=[j,policy].map(x=>structuredClone(x));
  if (j.synthetic !== true || j.privateData !== false || j.paid !== false) throw Error('Synthetic only');
  const out = prepare(j, policy, db);
  if(out.productAcceptance&&out.blockers.length)
    return {...out,opinions:{},attempts:[],routes:{},inference:'SKIPPED_ON_FAILED_PRODUCT_CHECKS'};
  const grades = db?.rows(j, 'grade') || [];
  const routes = Object.fromEntries(
    out.brief.reviewOrder.map((role) => [
      role,
      rank(policy.models?.[role] ?? policy.models?.default, grades, role),
    ]),
  );
  out.opinions = {};
  out.attempts = [];
  out.routes = routes;
  if (out.blockers.length) {
    out.inference = 'SKIPPED_ON_FAILED_CHECKS';
    return out;
  }
  for (const role of out.brief.reviewOrder) {
    const p = packet(
      {
        ...j,
        locked: [...new Set([...(j.locked || []), ...policy.locked])],
        allowed: j.allowed.filter((path) => policy.allowed.includes(path)),
      },
      out,
      role,
      out.opinions,
    );
    for (const m of routes[role]) {
      if (m.paused) continue;
      const event = { role, digest: m.digest, state: 'PENDING' };
      out.attempts.push(event);
      let r;
      try {
        r = await send(m.name, m.digest, p.prompt);
      } catch {
        event.state = 'UNAVAILABLE';
        continue;
      }
      const valid =
        r &&
        Object.keys(r).sort().join() === 'decision,evidence,next,reason' &&
        [r.reason, r.evidence, r.next].every((x) => text(x) && x.length <= 700);
      // A veto survives even if poorly worded. Never retry it away.
      if (r?.decision === 'BLOCK') {
        event.state = 'VETO';
        out.blockers.push({ owner: role, issue: 'MODEL_OBJECTION' });
        if (valid) out.opinions[role] = { ...r, input: p.digest, model: m.digest };
        break;
      }
      if (
        !valid ||
        r.decision !== 'REVIEW' ||
        r.next.trim().length < 7 ||
        r.reason.trim() === r.evidence.trim() ||
        r.evidence.trim().length < 5 ||
        /^[a-f0-9]{16,}$/i.test(r.evidence.trim()) ||
        !p.record.includes(r.evidence.trim())
      ) {
        event.state = 'INSUFFICIENT_EVIDENCE';
        continue;
      }
      event.state = 'REVIEWED';
      out.opinions[role] = { ...r, input: p.digest, model: m.digest };
      break;
    }
    if (!out.opinions[role] && !out.blockers.some((x) => x.owner === role))
      out.blockers.push({ owner: role, issue: 'NO_QUALIFIED_RESPONSE' });
  }
  out.status = out.blockers.length ? 'BLOCKED' : 'ADVISORY_ONLY';
  out.brief = briefing(j, out, db?.rows(j, 'run') || []);
  out.distinctModels = new Set(Object.values(out.opinions).map((x) => x.model)).size;
  return out;
}
// Compare a single proposed change. The challenger cannot replace the oracle or remove criteria.
function compare(j, patch, policy, db) {
  const permitted = ['candidate', 'modules', 'decision', 'alternative', 'rollback', 'html', 'views'];
  if (!patch || !Object.keys(patch).length || Object.keys(patch).some((k) => !permitted.includes(k)))
    throw Error('Invalid change scope');
  const base = prepare(j, policy, db);
  // A product candidate cannot silently reuse before/after observations to claim
  // acceptance of a different patch on the same build. Require a new owner-bound
  // product record and build identity rather than this numeric compare helper.
  if(base.productAcceptance)return {outcome:'REJECT',reason:'PRODUCT_NEW_BUILD_REQUIRED',adopted:false,executionAuthority:false};
  if (policy.readOnly || base.plan.policy.readOnly) throw Error('Read only');
  const trial = prepare({ ...j, ...patch }, policy, db);
  const keys = (o) => o.blockers.map((x) => x.owner + '/' + x.issue);
  const introduced = keys(trial).filter((k) => !keys(base).includes(k));
  const fixed = keys(base).filter((k) => !keys(trial).includes(k));
  const measured = trial.reports.qa?.tested === 20001 && base.reports.qa?.oracle === trial.reports.qa?.oracle;
  const outcome =
    introduced.length || trial.blockers.length
      ? 'REJECT'
      : fixed.length && measured
        ? 'REVIEW_CANDIDATE'
        : 'NO_PROVEN_GAIN';
  return {
    outcome,
    fixed,
    introduced,
    baseline: base.contract,
    trial: trial.contract,
    failedBefore: base.reports.qa?.failed,
    failedAfter: trial.reports.qa?.failed,
    adopted: false,
    executionAuthority: false,
  };
}

// Bounded local experiment. Keep the independently supplied expectation table frozen.
function experiment(j, policy, db) {
  const baseline = prepare(j, policy, db),
    q = baseline.reports.qa;
  if (
    baseline.productAcceptance ||
    baseline.plan.policy.readOnly ||
    !j.synthetic ||
    !q?.failed ||
    baseline.blockers.some((x) => x.issue !== 'BEHAVIOR_MISMATCH')
  )
    return { outcome: 'NO_ELIGIBLE_CHANGE', adopted: false, executionAuthority: false };
  const attempts = [];
  for (let i = 0; i < j.candidate.length - 1 && attempts.length < 12; i++) {
    if (!q.counterexamples.some((c) => Math.abs(c.input - j.candidate[i][0]) <= 1)) continue;
    for (const shift of [-1, 1]) {
      const candidate = structuredClone(j.candidate);
      candidate[i][0] += shift;
      const result = compare(j, { candidate }, policy, db);
      attempts.push({ i, shift, outcome: result.outcome, failed: result.failedAfter ?? null });
      if (result.outcome === 'REVIEW_CANDIDATE')
        return {
          ...result,
          candidate,
          attempts,
          lesson: {
            role: 'qa',
            input: q.counterexamples[0].input,
            oracle: q.oracle,
            verifiedOnlyOnProvidedTable: true,
          },
        };
    }
  }
  return { outcome: 'NO_PROVEN_GAIN', attempts, adopted: false, executionAuthority: false };
}
module.exports = { prepare, council, rank, compare, policyFor, experiment };
