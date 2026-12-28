'use strict';
// Offline design study. Never fetch links, execute lesson content, or promote a memory.
const { hash } = require('../v7/evidence.cjs');
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const allowed = (x,fields) => record(x) && Object.keys(x).every(key => fields.includes(key));
const fields = ['purpose','asOf','targetSteps','sources','choice','requirePreview','visual',
  'decision','rollback','lessons','synthetic','privateData','paid'];
const clean = (x, min = 5, max = 500) => typeof x === 'string' && x.trim().length >= min &&
  x.length <= max && /[\p{L}\p{N}]/u.test(x) && !/[\x00-\x1f\x7f]/.test(x);
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const steps = n => Number.isInteger(n) && n > 0 && n <= 100;
function hostname(url) {
  if (!clean(url) || !/^https:\/\//.test(url)) return null;
  try {
    const u = new URL(url);
    if (u.username || u.password || u.hash || u.search || !u.hostname.includes('.')) return null;
    return u.hostname.replace(/^www\./,'').replace(/\.$/,'');
  } catch { return null; }
}
// Demand one unambiguous count with a unit. A year, decimal, or version number
// next to a different count cannot witness the supplied value.
function countIn(quote) {
  const counts = [...quote.normalize('NFKC').replace(/[٠-٩]/g, n => String(n.charCodeAt(0)-1632))
    .matchAll(/(?<![\p{L}\p{N}.,+\-٫])(\d+)\s+(?:steps?|actions?|خطوة|خطوات)(?![\p{L}\p{N}])/giu)];
  return counts.length === 1 ? Number(counts[0][1]) : null;
}
function supported(s,offset) {
  if (offset < 0 || countIn(s.quote) !== s.steps) return false;
  // Check the original boundaries too. The quote may start inside a decimal
  // or end before the rest of a word, even though it is a literal substring.
  const prefix = s.body.slice(0,offset).normalize('NFKC');
  const suffix = s.body.slice(offset+s.quote.length).normalize('NFKC');
  const quote = s.quote.normalize('NFKC');
  if (/^[\p{N}]/u.test(quote) && /[\p{L}\p{N}\p{Cf}.,+\-−٫]$/u.test(prefix)) return false;
  if (/\p{L}$/u.test(quote) && /^[\p{L}\p{N}\p{Cf}]/u.test(suffix)) return false;
  return true;
}
function compare(input, purpose, budget) {
  const issues = new Set(), rows = [], seen = new Set();
  if (!allowed(input,fields) || (Object.hasOwn(input,'paid') && input.paid !== false) ||
      (Object.hasOwn(input,'privateData') && input.privateData !== false) ||
      (Object.hasOwn(input,'synthetic') && input.synthetic !== true)) issues.add('INVALID_DISCOVERY_SCOPE');
  if (!purpose) issues.add('MISSING_PURPOSE');
  if (!budget) issues.add('INVALID_TARGET');
  if (!date(input.asOf)) issues.add('INVALID_AS_OF');
  const sources = Array.isArray(input.sources) ? input.sources : [];
  if (sources.length < 2 || sources.length > 16) issues.add('SOURCE_COUNT');
  for (const [index,s] of sources.slice(0,16).entries()) {
    const host = hostname(s?.url);
    if (!host || !allowed(s,['id','product','publisher','url','date','body','quote','steps','limitation']) ||
        ![s.id,s.product,s.publisher].every(x => clean(x,1,100)) ||
        !clean(s.body,5,12000) || !clean(s.quote) || !clean(s.limitation) || !steps(s.steps)) {
      issues.add('INVALID_SOURCE_' + index);
      continue;
    }
    const offset = s.body.indexOf(s.quote);
    if (!supported(s,offset)) issues.add('UNSUPPORTED_COUNT_' + index);
    if (!date(s.date) || !date(input.asOf) || s.date > input.asOf) issues.add('INVALID_DATE_' + index);
    for (const [key,value] of Object.entries({id:s.id,product:s.product,publisher:s.publisher,host,body:s.body})) {
      const token = key + ':' + normalize(value);
      if (seen.has(token)) issues.add('DUPLICATE_' + key.toUpperCase());
      seen.add(token);
    }
    rows.push({id:s.id,product:s.product,publisher:s.publisher,url:s.url,date:date(s.date)?s.date:null,quote:s.quote,
      offset,bodyDigest:hash(s.body),steps:s.steps,limitation:s.limitation});
  }
  let opportunity = null;
  if (!issues.size) {
    const best = Math.min(...rows.map(r => r.steps));
    opportunity = {purpose, targetSteps:budget, bestReported:best,
      leaders:rows.filter(r => r.steps === best).map(r => r.id),
      comparisons:rows.map(r => ({source:r.id,stepsOverTarget:r.steps-budget,stepsOverBest:r.steps-best})),
      hypothesis:best > budget ? 'Reduce actions below the shortest supplied path without increasing wrong commits.'
        : 'A shorter path alone may offer no advantage. Compare recovery errors at equal action budgets.',
      falsifier:'Repeat the same task from the same starting state. Count completed actions and incorrect commits separately.'};
  }
  return {issues:[...issues],context:{purpose,asOf:date(input.asOf)?input.asOf:null,targetSteps:budget,
      sources:rows.map(r => ({id:r.id,sourceDigest:hash(r)}))},
    rows,opportunity,externalTruthVerified:false,limitation:'Supplied descriptions only. Comparable starting states and publisher independence require human verification.'};
}

function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(pair => {
    const v = parseInt(pair,16)/255;
    return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
  });
  return .2126*r + .7152*g + .0722*b;
}
function layout(visual,issues) {
  const v = visual === undefined ? {foreground:'#123248',background:'#ffffff',width:360,targetSize:48} : visual;
  if (!allowed(v,['foreground','background','width','targetSize']) || ![v.foreground,v.background].every(x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)) ||
      ![v.width,v.targetSize].every(x => Number.isInteger(x) && x > 0 && x <= 10000)) {
    issues.push('INVALID_VISUAL');
    return null;
  }
  const [lo,hi] = [v.foreground,v.background].map(luminance).sort((a,b)=>a-b);
  const contrast = (hi+.05)/(lo+.05);
  // Study thresholds in CSS pixels, with two 16px gutters and an 8px control gap.
  const available = v.width - 32;
  if (contrast < 4.5) issues.push('TEXT_CONTRAST');
  if (v.targetSize < 44 || v.targetSize > available) issues.push('CONTROL_FIT');
  return {foreground:v.foreground,background:v.background,width:v.width,targetSize:v.targetSize,
    contrast,available,arrangement:available >= v.targetSize*2+8 ? 'inline' : 'stacked',
    origin:visual === undefined ? 'proposed defaults' : 'supplied design tokens',
    check:'At 200% zoom verify wrapped labels, visible focus and logical reading order in RTL and LTR.'};
}
function design(input,purpose,budget,opportunity) {
  const issues = [];
  const visual = layout(input.visual,issues);
  if (input.requirePreview !== undefined && typeof input.requirePreview !== 'boolean') issues.push('INVALID_PREVIEW');
  const requirePreview = input.requirePreview === true;
  const concepts = [
    {id:'guided',risk:'many-steps',preview:true,actions:['select','inspect effects','confirm'],
      hierarchy:'Show the proposed change beside the current value. Place confirmation after the differences in focus order.',
      benefit:'Catch a wrong choice before it changes state.',tradeoff:'Every successful edit needs an extra action.',
      recovery:'Cancel from preview and restore focus to the previous choice without changing saved data.'},
    {id:'direct',risk:'no-preview',preview:false,actions:['select','apply'],
      hierarchy:'Keep the primary action next to the selection. Announce the new state and expose a persistent Undo control.',
      benefit:'Avoid a review screen on repeated edits.',tradeoff:'A wrong choice takes effect before the user can inspect it.',
      recovery:'Restore the prior value on Undo and announce the reversal. Exclude irreversible actions.'}
  ].map(c => ({...c,steps:c.actions.length,stepsOverTarget:budget ? c.actions.length-budget : null,
    stepsSavedVsBest:opportunity ? opportunity.bestReported-c.actions.length : null,
    againstSources:opportunity ? opportunity.comparisons.map(r => ({
      source:r.source,actionsSaved:r.stepsOverTarget + budget - c.actions.length,
    })) : [],
    conflicts:[...(!budget || c.actions.length > budget ? ['STEP_BUDGET'] : []),
      ...(requirePreview && !c.preview ? ['PREVIEW_REQUIRED'] : [])]}));
  const chosen = concepts.find(c => c.id === input.choice);
  if (!chosen) issues.push('INVALID_CHOICE');
  else issues.push(...chosen.conflicts);
  return {issues,context:{purpose,targetSteps:budget,requirePreview,opportunity,visual,choice:chosen?.id ?? null},concepts,visual,
    selected:chosen?.id ?? null,feasibleFlows:concepts.filter(c => !c.conflicts.length).map(c => c.id),
    fallback:'Keep the draft on failure or offline. Disable duplicate submissions while pending. Offer retry and announce errors.',
    rendered:false,usabilityVerified:false,originalityVerified:false};
}
function document(input,designer,researcher) {
  const issues = new Set(), linked = [], ids = new Set(), evidence = new Set();
  const chosen = designer.concepts.find(c => c.id === designer.selected);
  const rejected = designer.concepts.find(c => c.id !== designer.selected);
  const decision = clean(input.decision) ? input.decision : null;
  const rollback = clean(input.rollback) ? input.rollback : null;
  if (!decision || !rollback || normalize(decision) === normalize(rollback)) issues.add('INVALID_DECISION_RECORD');
  const lessons = Array.isArray(input.lessons) ? input.lessons : [];
  if (lessons.length > 64) issues.add('TOO_MANY_LESSONS');
  for (const [index,l] of lessons.slice(0,64).entries()) {
    if (!allowed(l,['id','trigger','failure','remedy','test','evidence']) ||
        !clean(l.id,1,100) || !designer.concepts.some(c => c.risk === l.trigger) ||
        ![l.failure,l.remedy,l.test,l.evidence].every(x=>clean(x)) ||
        new Set([l.failure,l.remedy,l.test,l.evidence].map(normalize)).size !== 4) {
      issues.add('INVALID_LESSON_' + index);
      continue;
    }
    if (ids.has(normalize(l.id)) || evidence.has(normalize(l.evidence))) {
      issues.add('DUPLICATE_LESSON_EVIDENCE');
      continue;
    }
    ids.add(normalize(l.id)); evidence.add(normalize(l.evidence));
    if (chosen?.risk === l.trigger) linked.push({id:l.id,choice:chosen.id,trigger:l.trigger,
      failure:l.failure,remedy:l.remedy,retest:l.test,evidence:l.evidence,verified:false});
  }
  if (!linked.length) issues.add('NO_RELEVANT_LESSON');
  return {issues:[...issues],context:{purpose:researcher.context.purpose,choice:designer.selected,
    risk:chosen?.risk ?? null,sources:researcher.context.sources,decision,rollback,
    lessonRefs:linked.map(l => ({id:l.id,digest:hash(l)}))},
    decision,rollback,linked,alternative:chosen ? {id:rejected.id,benefit:rejected.benefit,
      tradeoff:rejected.tradeoff,extraActions:rejected.steps-chosen.steps,conflicts:rejected.conflicts} : null,
    open:[...researcher.issues,...designer.issues,...issues],
    limitation:'Candidate lessons only. Replay cited regressions before adoption.',adopted:false};
}
function discovery(input) {
  if (!record(input)) input = {};
  const purpose = clean(input.purpose) ? input.purpose : null;
  const budget = steps(input.targetSteps) ? input.targetSteps : null;
  const researcher = compare(input,purpose,budget);
  const designer = design(input,purpose,budget,researcher.opportunity);
  return {researcher,designer,documentation:document(input,designer,researcher)};
}
function discoveryFixture() {
  return {
    purpose:'Route a maintenance request to a queue without accidental reassignment.',
    asOf:'2026-01-12',targetSteps:3,choice:'guided',
    sources:['Orchard','Harbor'].map((product,i) => {
      const quote = product+' routes requests in '+(4+i)+' steps.';
      return {id:'ref-'+i,product,publisher:product+' Lab',url:'https://'+product.toLowerCase()+'.example/route',
        date:'2026-01-10',body:'Synthetic manual. '+quote,quote,steps:4+i,limitation:'No observed error rate.'};
    }),
    decision:'Inspect destination before changing the queue.',rollback:'Restore the prior queue from the saved assignment.',
    lessons:[
      {id:'L1',trigger:'many-steps',failure:'Repeated entry lost the draft.',remedy:'Keep the selection on Back.',
        test:'Go back from review and verify the same destination.',evidence:'fixture/back-01'},
      {id:'L2',trigger:'no-preview',failure:'A wrong queue was applied immediately.',remedy:'Keep Undo available.',
        test:'Undo a transfer and compare both queues.',evidence:'fixture/undo-02'}
    ]
  };
}
module.exports = {discovery,discoveryFixture};
