'use strict';
const manifest=require('../team/roles.json');
const specialists=manifest.roles.map(x=>x.id);
const policy='coordination-v1';
const issues={designer:'layout',developer:'implementation',qa:'test-case',documentation:'record'};
const checks={
 researcher:'Compare two dated, distinct sources. Separate observations from claims requiring verification.',
 architect:'Trace requirements to modules. Check dependency cycles, conflicting constraints and rollback.',
 developer:'Specify the smallest reversible change and boundary inputs. Reproduce failures only on synthetic data.',
 designer:'Trace mobile and desktop journeys. Check focus, accessibility, waiting, empty and failure states.',
 qa:'Give inputs, expected outcomes and a replayable regression case for every discovered discrepancy.',
 auditor:'Challenge unsupported evidence, scope, permissions, privacy, cost and locked changes independently.',
 documentation:'Record source, alternative rejected and reason, correction, verification and remaining uncertainty.',
 brian:'Assign a responsible role to each gap, reconcile conflicting reports and preserve every unresolved veto.'
};
const vocab={
 researcher:['research search compare comparison alternatives sources references بحث ابحث قارن مقارنه بدائل مصادر مراجع'],
 architect:['architecture design-system schema modules dependencies integration بنية بنيه معماري هيكل تكامل ربط تبعيات'],
 developer:['fix repair correct resolve اصلاح اصلح صلح عالج تصليح','bug defect error failure خطا خلل مشكله عطل',
 'code implementation api database sync برمجه كود تنفيذ مزامنه بيانات'],
 designer:['ui ux interface screen layout design واجهه شاشه تصميم تنسيق','mobile phone جوال موبايل هاتف','accessibility اتاحه'],
 qa:['qa test tests check verify testing regression فحص افحص تحقق اختبار اختبر اختبارات'],
 auditor:['privacy permission permissions security audit consent permissions صلاحيات خصوصيه حمايه امان تدقيق'],
 documentation:['record docs document documentation manual guide وثق توثيق دليل شرح']
};
const aliases=new Map(),owners=new Map();
function normalize(s){
 return s.normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f]/gu,'')
  .replace(/[إأآ]/gu,'ا').replace(/ة/gu,'ه').replace(/^ال(?=.{3})/u,'');
}
for(const [role,groups] of Object.entries(vocab))for(const group of groups){
 const words=group.split(' ');owners.set(words[0],role);
 for(const word of words)aliases.set(normalize(word),words[0]);
}
for(const group of ['login الدخول دخول signin','report reports تقرير تقارير','improve enhance تحسين طور تطوير حسن','save حفظ تخزين','invoice فاتوره فواتير']){
 const words=group.split(' ');for(const word of words)aliases.set(normalize(word),words[0]);
}
const workspace=task=>task.match(/^Offline workspace [^\n]+\n/)?.[0]||'';
const ignore=new Set('the a an to for of in on please and from من في عن على عند لو سمحت بدي يرجى تسجيل'.split(' '));
function terms(task){
 const input=task.slice(workspace(task).length);
 const words=(input.match(/[\p{L}\p{M}\p{N}]+/gu)||[]).map(normalize).filter(w=>w&&!ignore.has(w));
 return new Set(words.map(w=>aliases.get(w)||w));
}
function similarity(a,b){
 if(a===b)return 100;
 const x=terms(a),y=terms(b);
 const same=[...x].filter(w=>y.has(w)).length;
 return same<2?0:Math.round(100*same/(x.size+y.size-same));
}
function compatible(a,b){
 return !a.independent&&!b.independent&&a.mode==='team'&&b.mode==='team'&&
  a.source===b.source&&a.scope===b.scope&&a.model===b.model&&a.workflowVersion===b.workflowVersion&&
  typeof b.task==='string'&&workspace(a.task)===workspace(b.task)&&b.dispatchPolicy===policy;
}
function analyze(task){
 const tokens=terms(task),scores=Object.fromEntries(specialists.map(r=>[r,0]));
 for(const w of tokens)if(owners.has(w))scores[owners.get(w)]++;
 const focus=specialists.filter(r=>scores[r]).sort((a,b)=>scores[b]-scores[a]);
 const urgent=require('../v7/intent.cjs').urgent(task);
 const complex=focus.length>=3||tokens.size>=35||scores.auditor>0;
 return {focus,lead:focus[0]||'brian',difficulty:complex?'high':focus.length===2||tokens.size>12?'medium':'low',
  priority:urgent?1:2};
}
// Only a typed, local objection from the owner of that specialty permits reuse.
// Every later stage consumes all earlier reports. One broad objection resets all.
function carry(job,round){
 if(!round||job.dispatchPolicy!==policy)return [];
 const outputs=job.history[round-1],reviews=job.reviewHistory[round-1].reviews;
 const objections=Object.entries({...outputs,...reviews}).filter(([,x])=>x.decision==='BLOCK');
 if(!objections.length||objections.some(([r,x])=>!issues[r]||issues[r]!==x.issue))return [];
 const affected=new Set(objections.map(([r])=>r));
 const start=manifest.stages.findIndex(g=>g.some(r=>affected.has(r)));
 return manifest.stages.slice(0,start+1).flat().filter(r=>!affected.has(r)&&outputs[r]?.decision==='OK');
}
function metrics(job){
 return manifest.stages.flat().map(role=>{
  const events=job.events.filter(e=>e.role===role||e.role==='review:'+role);
  const complete=events.filter(e=>e.state==='DONE');
  const objections=complete.filter(e=>{
   const review=e.role.startsWith('review:');
   const group=e.round===job.round?(review?job.reviews:job.outputs):
    (review?job.reviewHistory[e.round].reviews:job.history[e.round]);
   return group[role]?.decision==='BLOCK';
  }).length;
  const timed=events.filter(e=>['DONE','FAILED'].includes(e.state));
  const duration=timed.reduce((n,e)=>n+e.endMs-e.startMs,0);
  return {role,calls:events.length,completed:complete.length,objections,
   failures:events.filter(e=>e.state==='FAILED').length,interruptions:events.filter(e=>e.state==='INTERRUPTED').length,
   recordedMs:timed.length&&Number.isSafeInteger(duration)&&duration>=0?duration:null,
   reused:Array.from({length:job.round},(_,i)=>carry(job,i+1).includes(role)).filter(Boolean).length};
 });
}
// Derived only from a rechecked terminal journal. Detailed text stays local to
// experience(id). Prompts see only fixed issue categories and checklists.
function experience(job){
 const lessons=[];
 for(let i=0;i<=job.round;i++){
  const reports=i===job.round?job.outputs:job.history[i];
  const reviews=i===job.round?job.reviews:job.reviewHistory[i].reviews;
  for(const [phase,group] of [['proposal',reports],['review',reviews]]){
   for(const [role,x] of Object.entries(group)){
    if(x.decision!=='BLOCK')continue;
    const next=phase==='review'?job.reviews[role]:job.outputs[role];
    const corrected=job.status==='PROPOSAL'&&next?.decision==='OK';
    lessons.push({round:i,role,phase,issue:x.issue||'general',failedProposal:reports[role]?.summary||null,
     objection:x.summary,reportedReason:x.note||null,proposedCorrection:corrected?next.summary:null,
     outcome:corrected?'reviewed-proposal':'unresolved',check:checks[role],
     reviewVersion:corrected?job.reviewCandidateVersion:null});
   }
  }
 }
 return {problem:job.task,outcome:job.status,source:job.source,lessons,metrics:metrics(job),
  proposal:job.status==='PROPOSAL'?job.outputs.brian.summary:null,verifiedSolution:false};
}
function plan(job,others,verified,sampleFor){
 const analysis=analyze(job.task);
 const related=[],lessons=[],history=[],regressions=[];
 const pool=others.filter(x=>x.id!==job.id&&compatible(job,x)).map(x=>({x,score:similarity(job.task,x.task)}))
  .filter(y=>y.score>=60).sort((a,b)=>b.score-a.score||b.x.updated-a.x.updated);
 for(const {x,score} of pool){
  if(['RUNNING','QUEUED','PAUSED'].includes(x.status)){
   if(related.length<3)related.push({id:x.id,score});
   continue;
  }
  if(history.length>=20||job.model!=='fixture'||x.identity!=='fixture'||!verified(x))continue;
  const prior=experience(x);history.push(prior.metrics);
  // Only carry test oracles under the same exact problem and reference set.
  // A changed explicit expected value supersedes the older example.
  if(job.spec&&x.spec&&x.task===job.task&&(x.status==='PROPOSAL'||x.outputs.qa?.decision==='BLOCK')&&
     JSON.stringify(x.spec.references)===JSON.stringify(job.spec.references)&&
     JSON.stringify(x.spec.modules)===JSON.stringify(job.spec.modules)){
   const sample=sampleFor(x);
   const candidates=x.status==='PROPOSAL'?sample.replay:[...sample.replay,...sample.recalled].filter(c=>c.actual!==c.expected);
   for(const c of candidates){
    if(regressions.length>=16||regressions.some(v=>v.input===c.input)||
       job.spec.cases.some(v=>v.input===c.input&&v.expected!==c.expected))continue;
    regressions.push({input:c.input,expected:c.expected,previousActual:c.actual,priorProgram:sample.record.programDigest});
   }
  }
  for(const {role,issue,outcome,check} of prior.lessons){
   if(lessons.length<5&&!lessons.some(z=>z.role===role&&z.issue===issue))
    lessons.push({role,issue,outcome,check});
  }
 }
 // Use protocol reliability only as a tiebreaker after three comparable jobs.
 // An objection is a successful response, never a penalty.
 const reliability=Object.fromEntries(specialists.map(role=>{
  const samples=history.map(group=>group.find(x=>x.role===role)).filter(x=>x.calls);
  const rate=samples.length<3?null:Math.round(100*samples.reduce((n,x)=>n+x.completed/x.calls,0)/samples.length);
  return [role,{samples:samples.length,rate}];
 }));
 const rank=r=>analysis.lead===r?3:analysis.focus.includes(r)?2:lessons.some(z=>z.role===r)?1:0;
 // Availability only. Quality uses independently supplied outcomes in v7.
 const reviewOrder=[...specialists].sort((a,b)=>rank(b)-rank(a)||(reliability[b].rate??100)-(reliability[a].rate??100));
 return {...analysis,related,lessons,reliability,reviewOrder,regressions};
}
module.exports={policy,issues,checks,analyze,similarity,compatible,carry,metrics,experience,plan};
