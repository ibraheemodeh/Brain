'use strict';

// Closed, deterministic transition tables. No programs are executed. A blocked
// action has no candidate edge and must leave the observed state unchanged.
const key = (from, action) => JSON.stringify([from, action]);
const id = (s) => typeof s === 'string' && /^[\p{L}\p{N}_.-]{1,64}$/u.test(s) && s === s.normalize();
function list(value, max, check, min = 1) {
  return Array.isArray(value) && value.length >= min && value.length <= max && [...value].every(check);
}
const tuple = (length) => (value) => list(value, length, id, length);
function validate(j) {
  const fields = ['states', 'start', 'goals', 'spec', 'forbidden', 'candidate', 'traces'];
  if (!j || typeof j !== 'object' || Array.isArray(j) ||
      Object.keys(j).length !== fields.length || !fields.every((k) => Object.hasOwn(j, k)) ||
      !list(j.states, 64, id, 2) || new Set(j.states).size !== j.states.length ||
      !j.states.includes(j.start) || !list(j.goals, 64, (s) => j.states.includes(s) && s !== j.start) ||
      new Set(j.goals).size !== j.goals.length || !list(j.spec, 256, tuple(3)) ||
      !list(j.forbidden, 128, tuple(2), 0) || !list(j.candidate, 512, tuple(3), 0) ||
      !list(j.traces, 128, (trace) => list(trace, 128, tuple(2)), 0))
    throw Error('Invalid journey data');
}

// Breadth-first paths from the start, then from all goals on reversed edges.
// A reverse path is a shortest escape, even in a graph with retry cycles.
function paths(seeds, edges, reverse = false) {
  const graph = new Map();
  for (const [from, action, to] of edges) {
    const source = reverse ? to : from;
    if (!graph.has(source)) graph.set(source, []);
    graph.get(source).push([action, reverse ? from : to]);
  }
  const routes = new Map(seeds.map((s) => [s, []]));
  for (const [state, route] of routes) {
    for (const [action, next] of graph.get(state) || []) {
      if (!routes.has(next)) routes.set(next, reverse ? [action, ...route] : [...route, action]);
    }
  }
  return routes;
}

function architecture(context) {
  const { states, start, goals, spec, forbidden } = context;
  const issues = new Set();
  const allowed = new Map(), denied = new Set(), edges = [];
  for (const [from, action, to] of spec) {
    const k = key(from, action);
    if (!states.includes(from) || !states.includes(to)) issues.add('UNKNOWN_SPEC_STATE');
    else if (goals.includes(from)) issues.add('NONTERMINAL_GOAL');
    else if (allowed.has(k)) issues.add('DUPLICATE_SPEC_TRANSITION');
    else {
      allowed.set(k, to);
      edges.push([from, action, to]);
    }
  }
  if (!forbidden.length) issues.add('MISSING_NEGATIVE_SPEC');
  for (const [from, action] of forbidden) {
    const k = key(from, action);
    if (!states.includes(from)) issues.add('UNKNOWN_SPEC_STATE');
    if (allowed.has(k) || denied.has(k)) issues.add('CONFLICTING_NEGATIVE_SPEC');
    denied.add(k);
  }
  const prefix = paths([start], edges);
  const escape = paths(goals, edges, true);
  const unreachable = states.filter((s) => !prefix.has(s));
  const deadEnds = [...prefix.keys()].filter((s) => !escape.has(s));
  if (unreachable.length) issues.add('UNREACHABLE_STATE');
  if (deadEnds.length) issues.add('NO_PATH_TO_GOAL');
  const routes = states.map((state) => ({
    state, fromStart: prefix.get(state) ?? null, toGoal: escape.get(state) ?? null,
  }));
  // Show an alternative completion for each viable first action, even if
  // multiple branches converge on the very same goal.
  const alternatives = edges.filter(([s,, to]) => s === start && escape.has(to))
    .map(([, action, to]) => [action, ...escape.get(to)]);
  const report = { issues: [...issues], context, unreachable, deadEnds, routes, alternatives,
    consequences:require("./consequence.cjs").consequences(states,goals,edges),
    counterexample: deadEnds.length ? { state: deadEnds[0], actions: prefix.get(deadEnds[0]) } : null };
  return { report, prefix, allowed, denied };
}

function development(context, { prefix, allowed, denied }) {
  const issues = new Set(), actual = new Map(), differences = [];
  let counterexample = null;
  function record(issue, k) {
    issues.add(issue);
    const [from, action] = JSON.parse(k);
    const diff = { issue, from, action, expected: allowed.get(k) ?? null, actual: actual.get(k) || [] };
    differences.push(diff);
    const route = prefix.get(from);
    if (route && (!counterexample || route.length + 1 < counterexample.actions.length))
      counterexample = { ...diff, actions: [...route, action] };
  }
  for (const [from, action, to] of context.candidate) {
    const k = key(from, action);
    if (!actual.has(k)) actual.set(k, []);
    actual.get(k).push(to);
  }
  for (const [k, targets] of actual) {
    const [from] = JSON.parse(k);
    if (!context.states.includes(from) || targets.some((s) => !context.states.includes(s)))
      record('UNKNOWN_CANDIDATE_STATE', k);
    if (targets.length !== 1) record('DUPLICATE_CANDIDATE_TRANSITION', k);
    if (denied.has(k)) record('FORBIDDEN_TRANSITION', k);
    else if (!allowed.has(k)) record('EXTRA_TRANSITION', k);
    else if (targets.some((s) => s !== allowed.get(k))) record('WRONG_DESTINATION', k);
  }
  for (const k of allowed.keys()) if (!actual.has(k)) record('MISSING_TRANSITION', k);
  return { context, issues: [...issues], differences, counterexample };
}

// Replay only against the independent contract. Do not derive expected states
// or award coverage for subsequent steps from a divergent observed state.
function replay(context, { allowed, denied }) {
  const { start, goals, traces } = context;
  const covered = new Set(), issues = new Set(), failures = [];
  let counterexample = null;
  for (const [index, trace] of traces.entries()) {
    let state = start, rejected = false;
    for (const [step, [action, observed]] of trace.entries()) {
      const k = key(state, action);
      rejected = denied.has(k);
      const expected = rejected ? state : allowed.get(k);
      if (expected !== observed) {
        const issue = !expected ? 'UNSPECIFIED_ACTION' : rejected ? 'FORBIDDEN_ACTION_SUCCEEDED' : 'OBSERVATION_MISMATCH';
        issues.add(issue);
        const failure = { issue, index, step, state, action, expected: expected ?? null, observed };
        failures.push(failure);
        if (!counterexample || step < counterexample.step)
          counterexample = { ...failure, actions: trace.slice(0, step + 1).map(([a]) => a) };
        break;
      }
      covered.add(k);
      state = expected;
      if (step === trace.length - 1 && !rejected && !goals.includes(state)) {
        issues.add('INCOMPLETE_TRACE');
        failures.push({ issue: 'INCOMPLETE_TRACE', index, step, state });
      }
    }
  }
  const missing = context.spec.filter(([s, a]) => !covered.has(key(s, a)));
  const missingNegative = context.forbidden.filter(([s, a]) => !covered.has(key(s, a)));
  if (missing.length) issues.add('MISSING_POSITIVE_COVERAGE');
  if (missingNegative.length) issues.add('MISSING_NEGATIVE_COVERAGE');
  return { context, issues: [...issues], failures, counterexample, missing, missingNegative,
    checkedTraces: traces.length, verifiedTransitions: context.spec.length - missing.length,
    verifiedNegatives: context.forbidden.length - missingNegative.length, externalTruthVerified: false };
}

function journey(input) {
  validate(input);
  const { states, start, goals, spec, forbidden, candidate, traces } = input;
  const contract = { states, start, goals, spec, forbidden };
  const model = architecture(structuredClone(contract));
  return {
    architect: model.report,
    developer: development(structuredClone({ states, start, goals, candidate }), model),
    qa: replay(structuredClone({ ...contract, traces }), model),
  };
}
module.exports = { journey };
