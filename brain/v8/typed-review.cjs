'use strict';
// Optional local witness protocol. This is not a release gate, model provider or executor.
const {hash}=require('../v7/evidence.cjs');
const {prepare}=require('./director.cjs');
const {classify}=require('./typed-local-witness.cjs');
const roles=['qa','researcher','architect','developer','designer','auditor','documentation','brian'];
const contracts={
  qa:{fields:['oracle'],format:'REVIEW|[input,oracleRowIndex,expectedOutput]'},
  researcher:{fields:['claims','sources'],format:'REVIEW|[claimIndex,citationIndexA,citationIndexB,quoteOffsetA,quoteOffsetB]'},
  architect:{fields:['modules'],format:'REVIEW|[criterionIndex,moduleIndex]'},
  developer:{fields:['candidate'],format:'REVIEW|[input,candidateRowIndex,returnedOutput]'},
  designer:{fields:['views'],format:'REVIEW|[viewIndex,scrollWidthMinusWidth,controlsMinusTabStops]'},
  auditor:{fields:['before','after','allowed','locked','paid','privateData'],format:'REVIEW|[path,action]'},
  documentation:{fields:['modules','decision','alternative','rollback'],format:'REVIEW|[criterionIndex,moduleIndex]'},
  brian:{fields:[],format:'REVIEW|[qualifiedRoleCount,unresolvedCount]'}
};
const flags={experimental:true,executionAuthority:false,ownerApproved:false,adopted:false,externalTruthVerified:false,durableVetoHistory:false};
const own=(x)=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function startTrial(job,policy,asOf){
  // The fixed numeric typed witness format cannot express product acceptance.
  // Major redesign uses the receipt/director protocol instead of silently
  // coercing a product role review into one numeric witness.
  if(job&&(Object.hasOwn(job,'productMode')||Object.hasOwn(job,'productReceipt'))||
     policy&&Object.hasOwn(policy,'productReview'))throw Error('Use product receipt protocol');
  if(!job||job.synthetic!==true||job.privateData!==false||job.paid!==false||job.full!==true)throw Error('Full synthetic review only');
  if(typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||new Date(asOf).toISOString().slice(0,10)!==asOf||asOf>new Date().toISOString().slice(0,10))throw Error('Explicit valid reference date required');
  if(Buffer.byteLength(JSON.stringify({job,policy}))>65536)throw Error('Typed bundle too large');
  [job,policy]=[job,policy].map(x=>structuredClone(x));
  const base=prepare(job,policy,null);
  if(JSON.stringify(base.brief.reviewOrder)!==JSON.stringify(roles))throw Error('Full role set required');
  const binding=hash({job,policy,asOf}),results=Object.create(null);
  const baseBlockers=structuredClone(base.blockers);
  const effective={...policy,asOf,prior:results,requiredRoles:roles.slice(0,-1),blockers:baseBlockers};
  const j={...job,allowed:job.allowed.filter(x=>policy.allowed.includes(x)),locked:[...new Set([...(job.locked||[]),...policy.locked])]};
  function packet(role){
    if(base.status!=='CHECKS_ONLY'||!Object.hasOwn(contracts,role)||Object.hasOwn(results,role))throw Error('Packet unavailable');
    if(role==='brian'&&roles.slice(0,-1).some(r=>!Object.hasOwn(results,r)))throw Error('Specialist reports first');
    const c=contracts[role],data={task:j.task,criteria:j.criteria,...Object.fromEntries(c.fields.map(k=>[k,j[k]]))};
    if(role==='researcher')Object.assign(data,{asOf,since:policy.since??null});
    if(role==='auditor')Object.assign(data,{readOnly:policy.readOnly});
    if(role==='brian')data.prior=Object.fromEntries(roles.slice(0,-1).map(r=>[r,results[r].state]));
    const guidance=role==='qa'?'Oracle rows are inclusive [lower,upper,expected]; choose a boundary input.':role==='developer'?'Candidate rows are [inclusiveUpper,outputCode]; first matching bound wins.':role==='auditor'?'Action is add, delete, edit or unchanged.':role==='researcher'?'Offsets are zero-based UTF-16 indices of exact quotes in the supplied source bodies.':role==='brian'?'Count specialists with VERIFIED_LOCAL_WITNESS and all unresolved specialists.': 'Indices are zero-based; cite a concrete supplied record.';
    const body={role,format:c.format,guidance,rule:'Return BLOCK for any demonstrated problem or missing evidence. A valid witness covers only one local assertion; it never authorizes action.',data};
    return {...structuredClone(body),packetDigest:hash({binding,body}),...flags};
  }
  function submit(role,response){
    if(!own(response)||!Object.hasOwn(contracts,role)||Object.hasOwn(results,role))throw Error('Invalid or duplicate response');
    const q=packet(role);const raw=response.raw;
    // A veto is retained even when its proof or binding is malformed. Never retry it away.
    const veto=typeof raw==='string'&&/^BLOCK(?:\||$)/.test(raw.trim());
    const sameBinding=Object.keys(response).sort().join()==='packetDigest,raw'&&response.packetDigest===q.packetDigest;
    const state=veto?'VETO':sameBinding?classify(raw,role,j,effective):'INSUFFICIENT';
    results[role]={state,packetDigest:q.packetDigest,bindingMatched:sameBinding};
    return {...results[role],...flags};
  }
  function report(){
    const unresolved=roles.filter(r=>results[r]?.state!=='VERIFIED_LOCAL_WITNESS');
    const blocked=base.status!=='CHECKS_ONLY'||Object.values(results).some(r=>r.state!=='VERIFIED_LOCAL_WITNESS');
    return {status:blocked?'BLOCKED':unresolved.length?'NEEDS_EVIDENCE':'LOCAL_WITNESSES_ONLY',binding,baseStatus:base.status,baseBlockers:structuredClone(baseBlockers),roles:structuredClone(results),unresolved,transcriptSupplied:true,...flags};
  }
  return {packet,submit,report};
}
function replay(value,policy){
  if(!own(value)||Object.keys(value).sort().join()!=='asOf,job,responses'||!Array.isArray(value.responses)||value.responses.length>roles.length)throw Error('Invalid typed review input');
  const trial=startTrial(value.job,policy,value.asOf);
  for(const row of value.responses){
    if(!own(row)||Object.keys(row).sort().join()!=='packetDigest,raw,role')throw Error('Invalid response record');
    trial.submit(row.role,{packetDigest:row.packetDigest,raw:row.raw});
  }
  return trial;
}
module.exports={startTrial,replay};
