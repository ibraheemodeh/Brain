'use strict';
// Bounded, offline, advisory cross-role review of two game design alternatives.
// Reading a policy, evidence, or picture is NOT proof of its real-world provenance.
const { journey } = require('./journey.cjs');
const { audit, digest } = require('./studio.cjs');
const { inspectPng } = require('./visual-review.cjs');
const id = s => typeof s === 'string' && /^[\p{L}\p{N}_.-]{1,64}$/u.test(s);
const words = s => typeof s === 'string' && s.trim() === s && s.length <= 1000 && (s.match(/[\p{L}\p{N}]/gu)||[]).length >= 6 && !/[\x00-\x1f]/.test(s);
const exact = (o,ks) => o && Object.getPrototypeOf(o) === Object.prototype && Object.keys(o).length === ks.length && ks.every(k=>Object.hasOwn(o,k));
const arr = (x,f,min,max) => Array.isArray(x) && x.length >= min && x.length <= max && [...x].every(f);
const unique = xs => new Set(xs).size === xs.length;
const pin = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
const number = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000;
const pair = (s,a) => JSON.stringify([s,a]);
const triple = v => arr(v,id,3,3);
const wordList = v => arr(v,words,1,16) && unique(v);
const insist = (x,label) => { if(!x) throw Error('Invalid mechanics '+label); };
function policy(p) {
  insist(exact(p,['project','goal','constraints','synthetic','privateData','paid','controls','winScore','requiredEvent','concepts']), 'policy');
  insist(id(p.project)&&words(p.goal)&&wordList(p.constraints)&&p.synthetic===true&&p.privateData===false&&p.paid===false&&
    arr(p.controls,id,2,32)&&unique(p.controls)&&number(p.winScore)&&p.winScore>0&&id(p.requiredEvent)&&
    arr(p.concepts,c=>exact(c,['id','start','states','spec','forbidden','events'])&&id(c.id)&&id(c.start)&&
      arr(c.states,s=>exact(s,['id','score','budget'])&&id(s.id)&&number(s.score)&&number(s.budget),3,64)&&
      unique(c.states.map(s=>s.id))&&arr(c.spec,triple,2,256)&&arr(c.forbidden,e=>arr(e,id,2,2),1,128)&&
      arr(c.events,e=>exact(e,['role','from','action','to','event'])&&e.role==='designer'&&[e.from,e.action,e.to,e.event].every(id),1,128),2,2)&&
    unique(p.concepts.map(c=>c.id)), 'policy values');
}
function input(x) {
  const steps = t=>arr(t,e=>exact(e,['action','state','score','budget'])&&id(e.action)&&id(e.state)&&number(e.score)&&number(e.budget),1,128);
  insist(exact(x,['project','goal','constraints','policyDigest','concepts','sources','chosen','rationale','visual','reviews'])&&
    id(x.project)&&words(x.goal)&&wordList(x.constraints)&&pin(x.policyDigest)&&id(x.chosen)&&words(x.rationale)&&pin(x.visual)&&
    arr(x.sources,s=>exact(s,['id','product','publisher','kind','body','quote','locator'])&&id(s.id)&&
      words(s.product)&&words(s.publisher)&&['publisher-description','observed-session'].includes(s.kind)&&
      typeof s.body==='string'&&s.body.length<=12000&&words(s.quote)&&words(s.locator),0,16)&&
    arr(x.concepts,c=>exact(c,['id','mechanic','tradeoff','prediction','evidence','candidate','traces'])&&id(c.id)&&
      words(c.mechanic)&&words(c.tradeoff)&&exact(c.prediction,['actions','outcome'])&&arr(c.prediction.actions,id,1,128)&&['win','loss'].includes(c.prediction.outcome)&&arr(c.evidence,e=>exact(e,['source','application','limitation'])&&id(e.source)&&words(e.application)&&words(e.limitation),0,16)&&
      arr(c.candidate,triple,0,512)&&arr(c.traces,steps,0,128),2,2)&&
    arr(x.reviews,r=>exact(r,['role','reviewer','subject','decision','reason'])&&
      ['researcher','architect','developer','designer','qa','auditor','documentation'].includes(r.role)&&id(r.reviewer)&&pin(r.subject)&&
      ['OK','BLOCK'].includes(r.decision)&&words(r.reason),0,32), 'packet');
}
function mechanics(x,p) {
  policy(p); input(x);
  const issues=[], flag=(owner,issue,concept=null)=>issues.push({owner,issue,concept});
  if(x.policyDigest!==digest(p)||x.project!==p.project||x.goal!==p.goal||
    digest([...x.constraints].sort())!==digest([...p.constraints].sort())) flag('brian','BRIEF_MISMATCH');
  const ids=p.concepts.map(c=>c.id);
  if(!unique(x.concepts.map(c=>c.id))||!x.concepts.every(c=>ids.includes(c.id))||!ids.includes(x.chosen)) flag('brian','CONCEPT_MISMATCH');
  const src=new Map(x.sources.map(s=>[s.id,s]));
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  if(src.size!==x.sources.length||x.sources.some(s=>!s.body.includes(s.quote))) flag('researcher','UNSUPPORTED_SOURCE');
  // Alias checks supplement (not replace) independent source verification.
  // Keep punctuation significant in locators and prose; compare the complete
  // body together with its quotation, not a short quotation by itself.
  const evidenceText=s=>s.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu,'').replace(/\s+/gu,' ').trim();
  const locators=x.sources.map(s=>evidenceText(s.locator));
  const excerpts=x.sources.map(s=>JSON.stringify([evidenceText(s.body),evidenceText(s.quote)]));
  if(!unique(locators)) flag('researcher','DUPLICATE_SOURCE_LOCATOR');
  if(!unique(excerpts)) flag('researcher','DUPLICATE_SOURCE_EXCERPT');
  const analyses=[],graphs=[];
  if(!unique(x.concepts.map(d=>norm(d.mechanic)))||!unique(x.concepts.map(d=>norm(d.tradeoff)))) flag('documentation','COPIED_CONCEPT_RECORD');
  for(const c of p.concepts) {
    const d=x.concepts.find(a=>a.id===c.id); if(!d) continue;
    const refs=d.evidence.map(r=>src.get(r.source));
    if(refs.length<2 || refs.some(s=>!s) || !unique(refs.filter(Boolean).map(s=>s.id)) ||
       new Set(refs.filter(Boolean).map(s=>norm(s.product))).size<2 ||
       new Set(refs.filter(Boolean).map(s=>norm(s.publisher))).size<2 ||
       !unique(d.evidence.map(r=>norm(r.application)))) flag('researcher','INSUFFICIENT_COMPARISON',c.id);
    const states=new Map(c.states.map(s=>[s.id,s]));
    const result=s=>s.score>=p.winScore?'win':s.budget===0?'loss':'open';
    const terminal=c.states.filter(s=>result(s)!=='open').map(s=>s.id);
    const win=c.states.filter(s=>result(s)==='win').map(s=>s.id);
    const loss=c.states.filter(s=>result(s)==='loss').map(s=>s.id);
    insist(states.has(c.start)&&result(states.get(c.start))==='open'&&win.length&&loss.length,'initial and terminal conditions');
    const T=new Map(c.spec.map(([f,a,t])=>[pair(f,a),t]));
    const moves=new Map(c.states.map(s=>[s.id,new Map()]));
    for(const [f,a,t] of c.spec) {
      if(!states.has(f)||!states.has(t)||!p.controls.includes(a)) {flag('architect','UNKNOWN_SPEC_REFERENCE',c.id);continue;}
      moves.get(f).set(a,t);
    }
    if(c.forbidden.some(([f,a])=>!states.has(f)||!p.controls.includes(a))) flag('architect','UNKNOWN_NEGATIVE_REFERENCE',c.id);
    const native=journey({states:[...states.keys()],start:c.start,goals:terminal,spec:c.spec,forbidden:c.forbidden,
      candidate:d.candidate,traces:d.traces.map(tr=>tr.map(e=>[e.action,e.state]))});
    for(const [role,r] of Object.entries(native)) for(const name of r.issues) flag(role,name,c.id);
    // Every named event must belong to the immutable design contract and match an exact edge.
    const required=new Set();
    for(const e of c.events){
      const k=pair(e.from,e.action);
      if(e.event!==p.requiredEvent||T.get(k)!==e.to||required.has(k)) flag('designer','INVALID_MILESTONE',c.id);
      else required.add(k);
    }
    // BFS in graph with all required-event edges removed: a reachable win is an actual bypass.
    const paths=new Map([[c.start,[]]]);
    for(const [state,path] of paths) for(const [a,to] of moves.get(state)) {
      if(!required.has(pair(state,a))&&!paths.has(to)) paths.set(to,[...path,a]);
    }
    const bypass=win.find(s=>paths.has(s));
    if(bypass) flag('designer','WIN_WITHOUT_REQUIRED_MILESTONE',c.id);
    const witnesses=new Map();
    for(const tr of d.traces){
      let here=c.start,valid=true;
      for(const e of tr){
        const expected=T.get(pair(here,e.action))??(c.forbidden.some(([f,a])=>f===here&&a===e.action)?here:null);
        const s=states.get(e.state);
        if(!s||expected!==s.id||s.budget!==e.budget||s.score!==e.score){valid=false;flag('qa','OBSERVATION_MISMATCH',c.id);break;}
        here=s.id;
      }
      if(valid&&terminal.includes(here)&&!witnesses.has(here)) witnesses.set(here,tr.map(e=>e.action));
    }
    if(terminal.some(s=>!witnesses.has(s))) flag('qa','MISSING_TERMINAL_WITNESS',c.id);
    let at=c.start;
    for(const a of d.prediction.actions) { at=moves.get(at)?.get(a); if(!at) break; }
    if(!at||result(states.get(at))!==d.prediction.outcome) flag('designer','PREDICTION_NOT_WITNESSED',c.id);
    analyses.push({id:c.id,win,loss,terminalWitnesses:Object.fromEntries(witnesses),bypass:bypass?paths.get(bypass):null});
    graphs.push({start:c.start,moves,out:s=>result(states.get(s))});
  }
  // Same controls from the same start; names of states, captions and skin never count.
  // Require genuinely different terminal outcomes, not a made-up label or a longer animation.
  let distinction=null;
  if(graphs.length===2){
    const [a,b]=graphs; const paths=new Map([[pair(a.start,b.start),[]]]);
    for(const [key,path] of paths){
      const [s,t]=JSON.parse(key),left=a.out(s),right=b.out(t);
      if(left!=='open'&&right!=='open'&&left!==right){distinction={actions:path,first:left,second:right};break;}
      for(const [action,n] of a.moves.get(s)){
        const m=b.moves.get(t)?.get(action);
        if(m&&!paths.has(pair(n,m))) paths.set(pair(n,m),[...path,action]);
      }
    }
  }
  if(!distinction) flag('designer','NO_SHARED_DECISION_DIFFERENCE');
  // Reject an isomorphic reskin or swapped controls: refine observable futures on
  // both graphs together, without looking at action or state names. Duplicate
  // buttons to equivalent destinations do not create a new strategic branch.
  if(graphs.length===2){
    const refs=graphs.flatMap((g,i)=>[...g.moves.keys()].map(s=>[i,s]));
    let cls=new Map(refs.map(([i,s])=>[pair(i,s),graphs[i].out(s)]));
    for(let pass=0;pass<refs.length;pass++){
      const sigs=new Map(),next=new Map();
      for(const [i,s] of refs){
        const successors=new Set([...graphs[i].moves.get(s).values()].map(t=>cls.get(pair(i,t))));
        const sig=JSON.stringify([cls.get(pair(i,s)),[...successors].sort()]);
        if(!sigs.has(sig)) sigs.set(sig,sigs.size);
        next.set(pair(i,s),sigs.get(sig));
      }
      const stable=sigs.size===new Set(cls.values()).size; cls=next; if(stable)break;
    }
    if(cls.get(pair(0,graphs[0].start))===cls.get(pair(1,graphs[1].start)))flag('designer','EQUIVALENT_CHOICE_STRUCTURE');
  }
  const [first,second]=x.concepts;
  if(JSON.stringify(first.prediction.actions)!==JSON.stringify(second.prediction.actions)||first.prediction.outcome===second.prediction.outcome)
    flag('designer','MISSING_MATCHED_HYPOTHESIS');
  const {reviews,...draft}=x;
  const subject=digest({policy:p,draft,analyses,distinction});
  for(const item of audit(reviews,subject).issues) flag('auditor',item);
  return {status:issues.length?'BLOCKED':'CHECKS_ONLY',subject,analyses,distinction,blockers:issues,
    handoffs:{
      researcher:x.concepts.map(c=>({concept:c.id,evidence:c.evidence.map(e=>({...e,kind:src.get(e.source)?.kind??null}))})),
      architect:p.concepts.map(c=>({concept:c.id,states:c.states.length,contractEdges:c.spec.length,requiredEvent:p.requiredEvent})),
      developer:x.concepts.map(c=>({concept:c.id,candidateEdges:c.candidate.length,checkedAgainstFrozenTable:true})),
      designer:x.concepts.map(c=>({concept:c.id,mechanic:c.mechanic,prediction:c.prediction})),
      qa:analyses.map(c=>({concept:c.id,witnesses:c.terminalWitnesses,externalPlayVerified:false})),
      auditor:{reviewCount:reviews.length,verifiedReviewerIdentity:false},
      documentation:{chosen:x.chosen,rejected:ids.filter(i=>i!==x.chosen),rationale:x.rationale,tradeoffs:x.concepts.map(c=>[c.id,c.tradeoff])},
      brian:{blockedRoles:[...new Set(issues.map(i=>i.owner))],requiresOwner:true}
    },
    ownerApproved:false,executionAuthority:false,modelUsed:false,independentAuthorshipVerified:false,
    externalTruthVerified:false,originalityVerified:false,playerSessionVerified:false};
}
async function presentMechanics(x,p,file) {
  const r=mechanics(x,p); if(r.blockers.length)return r;
  if(!file){r.status='NEEDS_EVIDENCE';r.blockers.push({owner:'designer',issue:'PNG_REQUIRED'});return r;}
  r.image=await inspectPng(file,x.visual);r.status='WAITING_FOR_OWNER';return r;
}
module.exports={mechanics,presentMechanics};
