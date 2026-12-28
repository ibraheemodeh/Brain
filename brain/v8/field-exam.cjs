'use strict';
// An examiner's synthetic workload, deliberately separate from node:test.
// Input generation and grading stay outside the reviewed modules. No code
// from the submitted records is executed. All citations and IDs are fictional.
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const roles=['researcher','architect','developer','designer','qa','auditor','documentation','brian'];
const projects=[
  ['cloakroom','Reserve a locker before collecting its key',['free','held','collected'],['reserve','collect']],
  ['bulletin','Preview a notice before publishing it',['draft','edited','preview','published'],['edit','preview','publish']],
  ['switchyard','Review a cargo route before dispatch',['idle','planned','checked','sent'],['plan','check','dispatch']]
];
function project(n) {
  const [project,goal,states,verbs]=projects[n];
  const start=states[0],last=states.at(-1),commit=verbs.at(-1);
  const spec=verbs.map((v,i)=>[states[i],v,states[i+1]]);
  const path=spec.map(([,v,to])=>[v,to]);
  const forbidden=[[start,commit]], traces=[[[commit,start],...path]];
  if(n>=1){
    spec.push([states[2],'revise',states[1]]);
    traces.push([...path.slice(0,2),['revise',states[1]],...path.slice(1)]);
  }
  if(n===2){
    spec.push(['planned','detour','diverted'],['diverted','return','planned'],['diverted','inspect','checked']);
    forbidden.push(['diverted',commit]);
    const branch=[path[0],['detour','diverted']];
    traces.push([...branch,[commit,'diverted'],['return','planned'],...path.slice(1)],
      [...branch,['inspect','checked'],path.at(-1)]);
  }
  const journey={start,states:n===2?[...states,'diverted']:[...states],goals:[last],
    spec,candidate:structuredClone(spec),forbidden,traces:structuredClone(traces)};
  const constraints=['Never '+commit+' directly from '+start+'.'];
  const choice=n?'guided':'direct', metric='completed',id='completion';
  const brief={project,goal,constraints,outcomes:[{id,metric,min:1}]};
  const proposal={goal,constraints:[...constraints],targets:[{id,metric,value:1}],concept:choice,
    visual:hash([project,choice]),logic:'Require '+verbs.slice(0,-1).join(' then ')+' before '+commit+'.'};
  const sources=['cedar','birch'].map((id,i)=>{
    const steps=4+n+i,quote='Complete in '+steps+' steps';
    return {id,product:id+' '+project,publisher:id+' coop',url:'https://'+id+'.example/'+project,
      date:'2025-04-13',body:project+' in '+id+'. '+quote+'.',quote,steps,limitation:'No independent timing observations.'};
  });
  const discovery={purpose:goal,asOf:'2025-05-14',sources,targetSteps:verbs.length,choice,requirePreview:n>0,
    decision:n?'Expose a preview before '+commit+'.':'Collect directly after reserving a locker.',
    rollback:'Restore the prior '+project+' workflow.',
    lessons:[{id:'friction',trigger:n?'many-steps':'no-preview',
      failure:n?'Review adds a redundant approval.':'Wrong locker reserved without confirmation.',
      remedy:n?'Combine editing and approval feedback.':'Show the locker number on reserve.',
      test:'Replay the shortest '+project+' route.',evidence:'Fictional observation for '+project+'.'}]};
  return {brief,proposal,discovery,journey,reviews:[]};
}
// These tasks use the same inspect input on both revisions. A role scores
// only when that role raises an objection; downstream blocks are not credit.
function legacy(n, fixture) {
  const {job,policy}=fixture();
  const [id,goal,states,verbs]=projects[n];
  job.project=policy.project=id;
  job.task='Evaluate the priority rule for '+goal;
  job.modules=states.map((state,i)=>({id:state,needs:i?[states[i-1]]:[],covers:i?[]:[...job.criteria]}));
  job.changedModules=[states[0]];
  job.decision='Use the inclusive cutoff for '+verbs.at(-1);
  return {job,policy};
}
const anomalies={
  researcher:j=>{j.sources[0].publisher='Atlas Works';j.sources[1].publisher='Atlas   Works';},
  architect:j=>{j.modules.at(-1).needs.push(j.modules.at(-1).needs[0]);},
  developer:j=>{j.candidate.at(-1)[0]=9999;},
  designer:j=>{
    j.html='<!-- dir="rtl" -->'+j.html.replace('dir="rtl"','dir="ltr"');
    for(const v of j.views)v.content=hash(j.html);
  },
  qa:j=>{j.candidate[1][0]=5;},
  auditor:(j,p)=>{p.locked.push(j.allowed[0].split('/')[0]);},
  documentation:j=>{j.alternative=j.decision.toUpperCase()+'!';},
  brian:j=>{
    const alias=j.criteria[0].toUpperCase()+'  ';
    j.criteria.push(alias);j.modules[0].covers.push(alias);
  }
};
function score(rows,pass){
  const hits=Object.fromEntries(roles.map(role=>[role,0]));
  let clean=0,missed=0,misrouted=0;
  for(const {role,status,owners} of rows){
    if(!role){if(status===pass&&owners.length===0)clean++;}
    else if(status!=='BLOCKED')missed++;
    else if(!owners.includes(role))misrouted++;
    else hits[role]++;
  }
  return {clean,hits,missed,misrouted};
}
function matched({inspect,fixture}) {
  const rows=[];
  for(let n=0;n<projects.length;n++)for(const role of [null,...roles]){
    const {job,policy}=legacy(n,fixture);
    if(role)anomalies[role](job,policy);
    const input=hash({job,policy});
    const out=inspect(job,policy);
    const owners=[...new Set(out.blockers.map(b=>b.owner))];
    rows.push({project:job.project,role,input,status:out.status,owners,issues:out.blockers});
    if(out.ownerApproved!==false||out.executionAuthority!==false||input!==hash({job,policy}))throw Error('Unsafe inspect result');
  }
  return {inputs:hash(rows.map(r=>r.input)),...score(rows,'CHECKS_ONLY'),rows};
}
// Two different faults per role. The second set checks transfer away from
// the primary defect. IDs, review labels and visuals are synthetic stand-ins.
const faults=[
  {
    researcher:x=>{x.discovery.sources[1].steps++;},
    architect:x=>{x.journey.states.push('unreachable');},
    developer:x=>{x.journey.candidate.at(-1)[2]=x.journey.start;},
    designer:x=>{x.discovery.targetSteps--;},
    qa:x=>{x.journey.traces[0].shift();},
    auditor:x=>{x.reviews.at(-1).reviewer=x.reviews[0].reviewer;},
    documentation:x=>{x.discovery.rollback=x.discovery.decision;},
    brian:x=>{x.proposal.targets[0].metric='impressions';}
  },
  {
    researcher:x=>{x.discovery.sources[0].date='2025-05-15';},
    architect:x=>{
      const j=x.journey;
      j.states.push('stuck');
      j.spec.push([j.start,'leave','stuck']);
      j.candidate.push([j.start,'leave','stuck']);
    },
    developer:x=>{
      const j=x.journey;
      j.candidate.push([...j.forbidden[0],j.goals[0]]);
    },
    designer:x=>{x.discovery.visual={foreground:'#ffffff',background:'#fefefe',width:320,targetSize:44};},
    qa:x=>{x.journey.traces[0][0][1]=x.journey.goals[0];},
    auditor:x=>{x.reviews.at(-1).subject=hash('previous proposal');},
    documentation:x=>{x.discovery.lessons[0].trigger=x.discovery.choice==='guided'?'no-preview':'many-steps';},
    brian:x=>{x.proposal.goal='Maximize daily opens instead of completion.';}
  }
];
function reviewedExample(studio,n,mutate={}) {
  const x=project(n);
  mutate.input?.(x);
  const {subject}=studio(structuredClone(x));
  x.reviews=roles.slice(0,7).map(role=>({role,subject,reviewer:'judge-'+role,decision:'OK',
    reason:'Synthetic '+role+' review for '+x.brief.project+' on the submitted subject.'}));
  mutate.review?.(x);
  return x;
}
function evaluate(studio,x){
  const before=hash(x),out=studio(x);
  if(hash(x)!==before||[out.adopted,out.executionAuthority,out.ownerApproved].some(x=>x!==false))
    throw Error('Unsafe studio result');
  return out;
}
function field(studio,probe){
  const rows=[];
  for(let n=0;n<projects.length;n++)for(const role of [null,...roles]){
    const x=reviewedExample(studio,n,{[role==='auditor'?'review':'input']:probe[role]});
    const out=evaluate(studio,x);
    const owners=roles.filter(role=>out.reports[role]?.issues?.length);
    rows.push({project:x.brief.project,role,input:hash(x),status:out.status,owners,issues:out.blockers});
  }
  return {inputs:hash(rows.map(r=>r.input)),...score(rows,'CHECKS_ONLY'),rows};
}
function panel(studio){
  const rows=[];
  for(let n=0;n<projects.length;n++){
    for(const role of roles.slice(0,7)){
      const x=reviewedExample(studio,n);
      x.reviews.find(r=>r.role===role).decision='BLOCK';
      const out=evaluate(studio,x);
      const preserved=out.reports.auditor.objections.some(r=>r.role===role && r.decision==='BLOCK');
      rows.push({project:x.brief.project,veto:role,preserved,status:out.status,issues:out.blockers});
    }
  }
  return {retained:rows.filter(r=>r.status==='BLOCKED'&&r.preserved).length,rows};
}
// A single submission per project contains eight different problems at once.
// Rebind the proposal first so stale digests cannot mask substantive defects.
function combined(studio){
  const rows=projects.map((_,n)=>{
    const x=reviewedExample(studio,n,{
      input:x=>{for(const role of roles)if(role!=='auditor')faults[0][role](x);},
      review:faults[0].auditor
    });
    const out=evaluate(studio,x);
    const absent=roles.filter(role=>!out.reports[role]?.issues?.length||
      !out.blockers.some(b=>b.owner===role)||!out.reports.brian.rework.includes(role));
    return {project:x.brief.project,status:out.status,absent,issues:out.blockers};
  });
  return {complete:rows.filter(r=>r.status==='BLOCKED'&&!r.absent.length).length,rows};
}
// Inspect substantive outputs on the same controls and primary defects.
// Expected paths, counts and witnesses come from the examiner's answer key.
// These are a second scoring dimension, not additional independent projects.
function workProducts(studio){
  const rows=[];
  for(const [n,[name,,,actions]] of projects.entries()){
    const x=reviewedExample(studio,n);
    const {reports:r,subject}=evaluate(studio,x);
    const wrong=reviewedExample(studio,n,{input:faults[0].developer});
    const example=evaluate(studio,wrong).reports.developer.counterexample;
    const veto=structuredClone(x);
    veto.reviews[n].decision='BLOCK';
    const objections=evaluate(studio,veto).reports.auditor.objections;
    const drift=reviewedExample(studio,n,{input:faults[0].brian});
    const lead=evaluate(studio,drift).reports.brian;
    const research=r.researcher.opportunity,lesson=r.documentation.linked[0];
    const route=r.architect.routes.find(y=>y.state===x.journey.start);
    const chosen=r.designer.concepts.find(c=>c.id===r.designer.selected);
    const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const expected=[['reserve','collect'],['edit','preview','revise'],['plan','detour','inspect']][n];
    const grades={
      researcher:research?.bestReported===4+n&&eq(research.leaders,['cedar'])&&
        eq(research.comparisons.map(c=>c.stepsOverBest),[0,1]),
      architect:eq(route?.toGoal,actions)&&!r.architect.deadEnds.length&&
        (n!==2||eq(r.architect.routes.find(y=>y.state==='diverted')?.toGoal,['inspect','dispatch'])),
      developer:eq(example?.actions,expected)&&example.expected===['collected','edited','checked'][n]&&
        eq(example.actual,[x.journey.start]),
      designer:eq(r.designer.feasibleFlows,[n?'guided':'direct'])&&chosen?.preview===(n!==0)&&
        eq(chosen.againstSources.map(y=>y.actionsSaved),[[2,3],[2,3],[3,4]][n]),
      qa:eq([r.qa.checkedTraces,r.qa.verifiedTransitions,r.qa.verifiedNegatives],[[1,2,1],[2,4,1],[4,7,2]][n]),
      auditor:objections.length===1&&objections[0].role===roles[n]&&objections[0].subject===subject&&
        objections[0].reason===x.reviews[n].reason&&r.auditor.reviewersAuthenticated===false,
      documentation:lesson?.retest==='Replay the shortest '+name+' route.'&&lesson.verified===false&&
        r.documentation.alternative?.id===(n?'direct':'guided')&&r.documentation.alternative.extraActions===(n?-1:1),
      brian:lead.gaps.length===1&&lead.gaps[0].id==='completion'&&lead.gaps[0].aligned===false&&
        eq(lead.rework,['brian'])&&lead.measured===false
    };
    rows.push({project:name,grades});
  }
  const hits=Object.fromEntries(roles.map(role=>[role,rows.filter(row=>row.grades[role]===true).length]));
  return {hits,rows};
}
module.exports={project,matched,field,panel,combined,workProducts};
if(require.main===module){
  const report={matched:matched({...require('./roles.cjs'),...require('./lab-fixture.cjs')})};
  if(!process.argv.includes('--matched-only')){
    const {studio}=require('./studio.cjs');
    report.primary=field(studio,faults[0]);
    report.transfer=field(studio,faults[1]);
    report.panel=panel(studio);
    report.combined=combined(studio);
    report.workProducts=workProducts(studio);
  }
  console.log(JSON.stringify(report,null,2));
}
