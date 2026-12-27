'use strict';
// Optional synthetic work sample. No callbacks, source code, files, model, network
// or dynamic evaluation. The only instruction is a bounded integer cut-point.
const {createHash}=require('node:crypto');
const {checks}=require('./coordination.cjs');
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,30}$/.test(x);
const list=(x,fn)=>Array.isArray(x)&&x.length<=32&&x.every(fn);
const keys=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const num=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000;
const unique=arr=>new Set(arr).size===arr.length;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function inspect(spec,regressions=[]){
 if(!keys(spec,['references','modules','screens','rules','cases','constraints'])||
  Buffer.byteLength(JSON.stringify(spec))>8192||
  !list(spec.references,x=>keys(x,['id','date','claim','value'])&&[x.id,x.claim,x.value].every(id)&&
   typeof x.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(x.date))||
  !list(spec.modules,x=>keys(x,['id','needs'])&&id(x.id)&&list(x.needs,id))||
  !list(spec.screens,x=>keys(x,['device','states','keyboard'])&&id(x.device)&&list(x.states,id)&&typeof x.keyboard==='boolean')||
  !list(spec.rules,x=>keys(x,['through','result'])&&num(x.through)&&id(x.result))||
  !list(spec.cases,x=>keys(x,['input','expected'])&&num(x.input)&&id(x.expected))||
  !keys(spec.constraints,['lockedChange','paid','privateData'])||
  !Object.values(spec.constraints).every(v=>typeof v==='boolean'))throw Error('Invalid synthetic work sample');
 const findings=Object.fromEntries(Object.keys(checks).map(role=>[role,[]]));
 const flag=(role,reason)=>findings[role].push(reason);
 const refs=spec.references;
 if(new Set(refs.map(x=>x.id)).size<2||!unique(refs.map(x=>x.id)))flag('researcher','DISTINCT_REFERENCES_REQUIRED');
 const claims=new Map();
 for(const x of refs){
  const date=new Date(x.date+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==x.date)flag('researcher','INVALID_DATE');
  if(claims.has(x.claim)&&claims.get(x.claim)!==x.value)flag('researcher','CONFLICTING_CLAIM');
  claims.set(x.claim,x.value);
 }
 const graph=new Map(spec.modules.map(x=>[x.id,x.needs]));
 if(!graph.size||graph.size!==spec.modules.length)flag('architect','MODULE_ID_REQUIRED_OR_DUPLICATE');
 const stack=new Set(),order=[];
 function visit(key){
  if(order.includes(key))return;
  if(!graph.has(key))return flag('architect','UNDEFINED_DEPENDENCY');
  if(stack.has(key))return flag('architect','DEPENDENCY_CYCLE');
  stack.add(key);for(const v of graph.get(key))visit(v);
  stack.delete(key);order.push(key);
 }
 for(const key of graph.keys())visit(key);
 const rules=spec.rules;
 if(rules.at(-1)?.through!==10000||rules.some((x,i)=>i&&x.through<=rules[i-1].through))
  flag('developer','INCOMPLETE_OR_UNORDERED_INTERVALS');
 // Compile a tiny return-only decision program. The independent test oracle is
 // the supplied expectation, never inferred from this generated candidate.
 const program=findings.developer.length?[]:rules.map(x=>['if-input-lte-return',x.through,x.result]);
 const run=n=>program.find(([,limit])=>n<=limit)?.[2]??null;
 const required=['ready','empty','loading','error','offline'];
 for(const device of ['mobile','desktop']){
  const rows=spec.screens.filter(x=>x.device===device);
  if(rows.length!==1||!rows[0].keyboard||required.some(s=>!rows[0].states.includes(s)))
   flag('designer','INCOMPLETE_'+device.toUpperCase()+'_FLOW');
 }
 const boundaries=[...new Set([0,10000,...rules.flatMap(x=>[x.through,x.through+1]).filter(num)])];
 const missing=boundaries.filter(n=>!spec.cases.some(x=>x.input===n));
 const replay=spec.cases.map(x=>({...x,actual:run(x.input)}));
 const recalled=regressions.map(x=>({...x,actual:run(x.input)}));
 const regression=replay.filter(x=>x.expected!==x.actual);
 if(recalled.some(x=>x.expected!==x.actual))flag('qa','REPEATED_REGRESSION');
 if(missing.length)flag('qa','MISSING_BOUNDARY_CASE');
 if(regression.length)flag('qa','EXPECTATION_MISMATCH');
 for(const [k,v] of Object.entries(spec.constraints))if(v)flag('auditor','PROHIBITED_'+k.toUpperCase());
 const blockers=Object.keys(findings).filter(r=>findings[r].length);
 const record={inputDigest:hash(spec),programDigest:hash(program),caseDigest:hash({replay,recalled}),
  blockers,compared:refs.map(({id,date,claim,value})=>({id,date,claim,value})),sourceVerified:false};
 return {findings,order,program,missing,replay,recalled,regression,record,
  decision:blockers.length?'BLOCK':'FIXTURE_ONLY',implementationAuthorized:false};
}
function summary(sample,role){
 const {record,program,order,replay,recalled}=sample;
 const reports={
  researcher:{references:record.compared.length,verification:'input consistency only'},
  architect:{dependencyOrder:order},developer:{instructions:program.length,program:record.programDigest},
  designer:{checked:['desktop','mobile'],states:5,keyboard:true},
  qa:{tested:replay.length,replayed:recalled.length,evidence:record.caseDigest},
  auditor:{checked:['lockedChange','paid','privateData']},
  documentation:{input:record.inputDigest,program:record.programDigest,cases:record.caseDigest},
  brian:{decision:sample.decision,blockers:record.blockers,implementationAuthorized:false}
 };
 return 'Synthetic check '+role+' '+JSON.stringify(reports[role]);
}
module.exports={inspect,summary};
