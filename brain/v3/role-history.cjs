'use strict';
// Read-only structured projection. It deliberately omits prompts, summaries,
// notes, task text, project scope, provider identity and arbitrary strings.
// A persisted STARTED record is not a heartbeat or a claim of live activity.
const manifest=require('../team/roles.json');
const {carry}=require('./coordination.cjs');
const roles=[...manifest.roles.map(r=>r.id),'brian'];
const phases=new Set(['STARTED','DONE','FAILED','INTERRUPTED']);
const nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const roundValid=v=>nonnegative(v)&&v<=manifest.maxCorrectionRounds;
const own=(obj,key)=>obj&&typeof obj==='object'&&Object.hasOwn(obj,key)?obj[key]:null;
const digestValid=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
function roleHistory(j,currentSource=j?.source){
 if(!j||j.workflowVersion!==manifest.workflowVersion||!['team','solo'].includes(j.mode)||!roundValid(j.round))return null;
 const allowed=j.mode==='solo'?['brian']:roles;
 const stages=j.mode==='solo'?[['brian']]:manifest.stages;
 const result=allowed.map(role=>{
  const recorded=[],malformedGroups=new Set();
  for(const e of Array.isArray(j.events)?j.events:[]){
   if(!e||!roundValid(e.round)||e.round>j.round)continue;
   const review=e.role==='review:'+role&&j.mode==='team'&&role!=='brian';
   if(e.role!==role&&!review)continue;
   const phase=review?'final-review':'proposal';
   const end=nonnegative(e.endMs)&&e.endMs>=e.startMs?e.endMs:null;
   if(!phases.has(e.state)||!nonnegative(e.startMs)||
      ((e.state==='DONE'||e.state==='FAILED')&&end===null)||
      ((e.state==='STARTED'||e.state==='INTERRUPTED')&&Object.hasOwn(e,'endMs'))){
    // A malformed attempt still invalidates decision proof in its known
    // role/round/phase group; it must not disappear from the consistency check.
    malformedGroups.add(e.round+'-'+phase);continue;
   }
   recorded.push({round:e.round,phase,state:e.state,startMs:e.startMs,endMs:end});
  }
  const decisions=[],issues=[];
  function recordDecision(round,phase,container,pin=null){
   const output=own(container,role);
   if(output===null||output===undefined)return;
   // A carried report has its one real decision in its original round.
   // The engine checks the archived evidence before exposing final metrics.
   if(phase==='proposal'&&round>0){
    try{
     if(carry(j,round).includes(role)&&JSON.stringify(output)===JSON.stringify(j.history[round-1][role]))return;
    }catch{/* malformed input stays subject to the normal evidence check */}
   }
   const d=own(output,'decision');
   const events=recorded.filter(e=>e.round===round&&e.phase===phase);
   const issue=reason=>issues.push({round,phase,reason});
   if(malformedGroups.has(round+'-'+phase)){issue('MALFORMED_ATTEMPT_RECORD');return;}
   if(!['OK','BLOCK'].includes(d)){issue('INVALID_DECISION');return;}
   // The output and the event are distinct persisted records. Only expose
   // a decision with exactly one valid DONE record, last in its attempt list.
   if(events.filter(e=>e.state==='DONE').length!==1||events.at(-1)?.state!=='DONE'){
    issue('NO_UNAMBIGUOUS_DONE_EVENT');return;
   }
   if(phase==='final-review'&&(!digestValid(pin)||own(output,'reviewVersion')!==pin)){
    issue('REVIEW_VERSION_MISMATCH');return;
   }
   decisions.push({round,phase,decision:d,evidence:'persisted-output-with-matching-done-record'});
  }
  for(let r=0;r<j.round;r++){
   recordDecision(r,'proposal',own(j.history,r));
   if(j.mode==='team'&&role!=='brian'){
    const archive=own(j.reviewHistory,r);
    recordDecision(r,'final-review',own(archive,'reviews'),own(archive,'version'));
   }
  }
  recordDecision(j.round,'proposal',j.outputs);
  if(j.mode==='team'&&role!=='brian')recordDecision(j.round,'final-review',j.reviews,j.reviewCandidateVersion);
  const stage=stages.findIndex(group=>group.includes(role));
  return {role,recorded,decisions,issues,planned:{stage:stage+1,dependsOn:stages.slice(0,stage).flat(),
   finalReview:j.mode==='team'&&role!=='brian'}};
 });
 return {version:1,evidence:'persisted-job-records',decisionEvidence:'persisted-output-not-owner-approval',plannedEvidence:'workflow-dependencies-not-observed-handoffs',
  sourcePinMatch:typeof j.source==='string'&&typeof currentSource==='string'?j.source===currentSource:null,
  liveActivityVerified:false,roles:result};
}
module.exports={roleHistory};
