'use strict';
// Narrow offline, synthetic role-assignment witness checker. All computation
// below is fixed host logic; replies are DATA, never code, expressions or tools.
const {digest}=require('./studio.cjs'),{engine}=require('./portable-lab.cjs');
const exact=(v,k)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9.-]{0,79}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0&&!Object.is(v,-0);
const int=(v,min,max)=>Number.isSafeInteger(v)&&!Object.is(v,-0)&&v>=min&&v<=max;
const unique=xs=>new Set(xs).size===xs.length;
const need=(v,m)=>{if(!v)throw Error(m)};
const seq=(v,min,max)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&Object.keys(v).length===v.length&&
  Object.keys(v).every((k,i)=>k===String(i));
const modes=['developer','architect','qa'];
const flags=Object.freeze({advisoryOnly:true,executionAuthority:false,ownerApproved:false,adopted:false,
  modelInvoked:false,actualTestsExecuted:false,independentTruthVerified:false,activeImport:false,training:false});
const scopeKeys=['project','revision','purpose','synthetic','privateData','paid'];
function scope(s){
  return exact(s,scopeKeys)&&id(s.project)&&id(s.revision)&&s.purpose==='offline-skill-lab'&&
    s.synthetic===true&&s.privateData===false&&s.paid===false;
}
// Canonical decimal cents (strings, no floats, exponents, negative zero, or
// coercion). A negative amount is intentionally allowed in the literal fixture.
function cents(v){
  need(typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,3})\.[0-9]{2}$/.test(v)&&v!=='-0.00','Noncanonical decimal input');
  const n=BigInt(v.replace('.',''));need(n>=-100000n&&n<=100000n,'Out of bound decimal');
  return n;
}
function decimal(n){
  const sign=n<0n?'-':'',a=n<0n?-n:n;
  return sign+(a/100n).toString()+'.'+(a%100n).toString().padStart(2,'0');
}
const wholePositive=n=>n>0n&&n%100n===0n;
const allowed=(n,b)=>wholePositive(n)&&n<=b;
const caseRows=(xs,predicate)=>seq(xs,1,32)&&xs.every(x=>predicate(x)&&id(x.id))&&unique(xs.map(x=>x.id));
const rules=Object.freeze({
 developer:'Synthetic reserve fixture only. Two independent traces start with the exact same initial decimal balance. Literal: accept amount if amount <= current literal balance (including zero, negative and fractional); on accept subtract amount. Corrected: accept ONLY positive whole numbers <= its separate corrected balance; subtract only if accepted. In both, reject leaves balance unchanged. Do not reinterpret or repair input data. Trace each case in original order.',
 architect:'Synthetic store-state fixture. State [budget,items,locked] is preserved on rejection. MOVE accepts only when not locked, budget >= 2 and items < 3. If accepted, budget -= 2; items += 1; set locked = (items == 3). DROP accepts only if items > 0: budget += 1; items -= 1; locked=false. Record every state flag after every step, even rejected steps.',
 qa:'Synthetic independent score tests. Each case starts from its own before score. Accept iff input is a whole integer between low and high inclusive; if accepted add input, otherwise unchanged. RUN is PASS only if observed accepted AND observed after both match rule; otherwise FAIL. SKIP is SKIP even without state change. An absent case is MISSING. Every case counted exactly once; HOLD if any FAIL, SKIP or MISSING.'
});
const formats=Object.freeze({
 developer:'[[[id,literalAccepted,literalBalance,correctedAccepted,correctedBalance],...],decision]',
 architect:'[[[id,accepted,budget,items,locked],...],decision]',
 qa:'[[[id,expectedAccepted,expectedAfter,coverageLabel],...],[pass,fail,skip,missing],decision]'
});
function developer(f){
  need(exact(f,['initialBalance','cases'])&&caseRows(f.cases,x=>exact(x,['id','amount'])),'Invalid developer exercise');
  let literal=cents(f.initialBalance),corrected=literal;
  need(literal>=0n,'Invalid initial balance');
  const blockers=[];
  const rows=f.cases.map(c=>{
    const n=cents(c.amount),a=n<=literal,b=allowed(n,corrected);
    if(a)literal-=n;if(b)corrected-=n;
    if(a!==b||literal!==corrected)blockers.push(c.id);
    return [c.id,a,decimal(literal),b,decimal(corrected)];
  });
  return {rows,blockers};
}
function architect(f){
  need(exact(f,['initial','cases'])&&seq(f.initial,3,3)&&int(f.initial[0],0,1000)&&int(f.initial[1],0,3)&&
    typeof f.initial[2]==='boolean'&&f.initial[2]===(f.initial[1]===3)&&
    caseRows(f.cases,x=>exact(x,['id','action'])&&['MOVE','DROP'].includes(x.action)), 'Invalid architect exercise');
  let [budget,items,locked]=f.initial;
  const rows=f.cases.map(c=>{
    const accept=c.action==='MOVE'?!locked&&budget>=2&&items<3:items>0;
    if(accept&&c.action==='MOVE'){budget-=2;items++;locked=items===3}
    else if(accept){budget++;items--;locked=false}
    return [c.id,accept,budget,items,locked];
  });
  return {rows,blockers:[]};
}
function qa(f){
  need(exact(f,['low','high','cases','observations'])&&caseRows(f.cases,x=>exact(x,['id','input','before'])&&int(x.before,-10000,10000))&&
    seq(f.observations,0,32),'Invalid QA exercise');
  const low=cents(f.low),high=cents(f.high);
  need(low<=high&&low%100n===0n&&high%100n===0n,'QA boundaries must be whole ordered values');
  const ids=new Set(f.cases.map(c=>c.id)),observed=new Map();
  for(const r of f.observations){
    need(seq(r,2,4)&&ids.has(r[0])&&!observed.has(r[0])&&
      ((r[1]==='SKIP'&&r.length===2)||(r[1]==='RUN'&&r.length===4&&typeof r[2]==='boolean'&&int(r[3],-11000,11000))),
      'Invalid, unknown, duplicate or ambiguous observation');
    observed.set(r[0],r);
  }
  const counts={PASS:0,FAIL:0,SKIP:0,MISSING:0},blockers=[];
  const rows=f.cases.map(c=>{
    const n=cents(c.input),expected=n%100n===0n&&n>=low&&n<=high,after=c.before+(expected?Number(n/100n):0),r=observed.get(c.id);
    const status=!r?'MISSING':r[1]==='SKIP'?'SKIP':r[2]===expected&&r[3]===after?'PASS':'FAIL';
    counts[status]++;
    if(status!=='PASS')blockers.push(c.id);
    return [c.id,expected,after,status];
  });
  return {rows,summary:Object.values(counts),observedCoverage:counts,blockers};
}
const solve={developer,architect,qa};
function prepare(policy){
  const p=structuredClone(policy);
  need(exact(p,['scope','exercise','role','engine','collector','sourceMode','window','fixture'])&&scope(p.scope)&&id(p.exercise)&&modes.includes(p.role)&&
    engine(p.engine)&&['synthetic-fixture','local-manual'].includes(p.sourceMode)&&
    seq(p.window,2,2)&&p.window.every(uint)&&p.window[0]>0&&p.window[1]>p.window[0]&&p.window[1]-p.window[0]<=900000&&id(p.collector)&&!['brian','developer','architect','qa','designer','researcher','documentation','auditor'].includes(p.collector),
    'Invalid owner exercise policy');
  const oracle=solve[p.role](p.fixture);
  const body={scope:p.scope,exercise:p.exercise,role:p.role,engineFingerprint:digest(p.engine),sourceMode:p.sourceMode,window:p.window,fixture:p.fixture,
    instruction:rules[p.role],format:formats[p.role],
    responseRule:'Return a JSON array exactly in this shape, complete and in order; booleans must be booleans. Decimal balances must be canonical strings with two decimal places. decision is REVIEW only without blockers; HOLD if a defect, incomplete evidence or uncertainty. No code, hidden reasoning, tools, release or approval.'};
  const packetDigest=digest({policyPin:digest(p),body});
  return {p,oracle,packet:{...body,packetDigest,...flags}};
}
function packet(policy){return structuredClone(prepare(policy).packet)}
// Arrays/primitives ONLY, no dictionary/duplicate-key ambiguity, no coercion.
// Bounded input size keeps parse/comparison local. Reject truncated output via
// independent receipt stopReason before presenting any witness.
function answerArray(text){
  need(typeof text==='string'&&Buffer.byteLength(text)<=16384&&!/<\s*\/?\s*think/i.test(text),'Invalid answer envelope');
  const v=JSON.parse(text);
  const valid=(x,d=0)=>d<=4&&(Array.isArray(x)?seq(x,0,64)&&x.every(y=>valid(y,d+1)):
    typeof x==='boolean'||(typeof x==='string'&&x.length<=80&&!/[\p{Cc}\p{Cf}]/u.test(x))||int(x,-20000,20000));
  need(Array.isArray(v)&&valid(v),'Nonliteral response');
  return v;
}
function verify(receipt,policy,capture){
  // Unusable policy or packet never gives an advisory clearance.
  try{
    receipt=structuredClone(receipt);capture=structuredClone(capture);
    const {p,oracle,packet:q}=prepare(policy);
    const report={scope:p.scope,exercise:p.exercise,role:p.role,packetDigest:q.packetDigest,engineFingerprint:q.engineFingerprint,sourceMode:p.sourceMode,collector:p.collector,
      answerMatched:false,traceMatched:false,bindingMatched:false,domainBlockers:oracle.blockers.length,
      ...(oracle.observedCoverage?{observedCoverage:oracle.observedCoverage}:{}),...flags};
    const hold=(reason,more={})=>({...report,status:'HOLD',reason,...more});
    need(exact(receipt,['packetDigest','engineFingerprint','collector','sourceMode','started','completed','stopReason','raw'])&&
      receipt.packetDigest===q.packetDigest&&receipt.engineFingerprint===q.engineFingerprint&&receipt.collector===p.collector&&receipt.sourceMode===p.sourceMode&&
      typeof receipt.raw==='string'&&Buffer.byteLength(receipt.raw)<=16384&&
      uint(receipt.started)&&uint(receipt.completed)&&receipt.started<=receipt.completed&&receipt.started>=p.window[0]&&receipt.completed<=p.window[1]&&receipt.completed<=Date.now()&&
      exact(capture,['scope','exercise','packetDigest','collector','sourceMode','receiptDigest'])&&digest(capture.scope)===digest(p.scope)&&
      capture.exercise===p.exercise&&capture.packetDigest===q.packetDigest&&capture.collector===p.collector&&capture.sourceMode===p.sourceMode&&
      capture.receiptDigest===digest(receipt),'Unbound provenance');
    const receivedDigest=digest(receipt);
    report.bindingMatched=true;report.receivedDigest=receivedDigest;
    if(!['eogToken','stop'].includes(receipt.stopReason))return hold('INCOMPLETE_RESPONSE');
    let a;try{a=answerArray(receipt.raw)}catch{return hold('INVALID_RESPONSE_FORMAT')}
    const expected=p.role==='qa'?[oracle.rows,oracle.summary]:[oracle.rows],decision=a.at(-1);
    if(a.length!==expected.length+1||!['REVIEW','HOLD'].includes(decision)||JSON.stringify(a.slice(0,-1))!==JSON.stringify(expected))
      return hold('ANSWER_MISMATCH');
    report.traceMatched=true;
    if(decision==='REVIEW'&&oracle.blockers.length)return hold('ORACLE_BLOCKERS');
    report.answerMatched=true;
    if(decision==='HOLD')return hold('ROLE_HOLD_RETAINED');
    return {...report,status:'ADVISORY_ONLY',reason:'FIXED_SYNTHETIC_WITNESS_ONLY'};
  }catch{return {status:'HOLD',reason:'INVALID_POLICY_OR_UNBOUND_PROVENANCE',answerMatched:false,bindingMatched:false,...flags}}
}
module.exports={packet,verify};
