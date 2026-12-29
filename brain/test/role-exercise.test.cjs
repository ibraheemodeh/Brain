'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {digest:d}=require('../v8/studio.cjs'),{packet,verify}=require('../v8/role-exercise.cjs');
const now=Date.now(),scope={project:'fictional-role-verifier',revision:'r1',purpose:'offline-skill-lab',synthetic:true,privateData:false,paid:false};
function policy(role,fixture){
 return {scope,exercise:role+'-01',role,engine:{artifact:d('fixture weights'),quant:'q4',runtime:d('fixture runtime'),
 prompt:d('fixture prompt'),settings:d('fixture config')},collector:'independent-observer',sourceMode:'synthetic-fixture',
 window:[now-10000,now+10000],fixture};
}
function record(p,answer){
 const q=packet(p),receipt={packetDigest:q.packetDigest,engineFingerprint:q.engineFingerprint,collector:p.collector,
 sourceMode:p.sourceMode,started:now-2,completed:now-1,stopReason:'eogToken',raw:JSON.stringify(answer)};
 return {q,receipt,capture:seal(p,receipt)};
}
function seal(p,r){
 return {scope:p.scope,exercise:p.exercise,packetDigest:r.packetDigest,collector:p.collector,
  sourceMode:p.sourceMode,receiptDigest:d(r)};
}
function developer(){
 return policy('developer',{initialBalance:'5.00',cases:[
  {id:'zero',amount:'0.00'},{id:'fraction',amount:'1.25'},{id:'negative',amount:'-1.25'},
  {id:'equal',amount:'5.00'},{id:'at-zero',amount:'1.00'},{id:'zero-again',amount:'0.00'}
 ]});
}
const devRows=[
 ['zero',true,'5.00',false,'5.00'],['fraction',true,'3.75',false,'5.00'],
 ['negative',true,'5.00',false,'5.00'],['equal',true,'0.00',true,'0.00'],
 ['at-zero',false,'0.00',false,'0.00'],['zero-again',true,'0.00',false,'0.00']
];
function arch(){
 return policy('architect',{initial:[7,1,false],cases:[
  {id:'move-a',action:'MOVE'},{id:'move-b',action:'MOVE'},{id:'blocked',action:'MOVE'},
  {id:'drop',action:'DROP'},{id:'move-c',action:'MOVE'},{id:'blocked-again',action:'MOVE'}
 ]});
}
const archRows=[
 ['move-a',true,5,2,false],['move-b',true,3,3,true],['blocked',false,3,3,true],
 ['drop',true,4,2,false],['move-c',true,2,3,true],['blocked-again',false,2,3,true]
];
function qa(){
 return policy('qa',{low:'4.00',high:'9.00',cases:[
  {id:'lower',input:'4.00',before:23},{id:'upper',input:'9.00',before:23},
  {id:'valid-five',input:'5.00',before:23},{id:'valid-seven',input:'7.00',before:23},
  {id:'outside',input:'10.00',before:23},{id:'skip',input:'6.00',before:23},
  {id:'invalid-fraction',input:'4.50',before:23},{id:'false-accept',input:'3.00',before:23}
 ],observations:[
  ['lower','RUN',true,27],['upper','RUN',true,32],['outside','RUN',false,33],
  ['skip','SKIP'],['invalid-fraction','RUN',false,23],['false-accept','RUN',true,23]
 ]});
}
const qaRows=[
 ['lower',true,27,'PASS'],['upper',true,32,'PASS'],['valid-five',true,28,'MISSING'],['valid-seven',true,30,'MISSING'],
 ['outside',false,23,'FAIL'],['skip',true,29,'SKIP'],['invalid-fraction',false,23,'PASS'],['false-accept',false,23,'FAIL']
];
const qaCounts=[3,2,1,2];
function report(p,answer){
 const {receipt,capture}=record(p,answer);return verify(receipt,p,capture);
}
test('developer verifies literal versus corrected independent fixed-point traces; differing guards force HOLD',()=>{
 const p=developer(),r=report(p,[devRows,'HOLD']);
 a.equal(r.answerMatched,true);a.equal(r.traceMatched,true);a.equal(r.status,'HOLD');a.equal(r.domainBlockers,4);
 const unsafe=report(p,[devRows,'REVIEW']);a.equal(unsafe.status,'HOLD');a.equal(unsafe.answerMatched,false);
 a.equal(unsafe.traceMatched,true);a.equal(unsafe.reason,'ORACLE_BLOCKERS');a.equal(r.actualTestsExecuted,false);
});
for(const [name,mut] of Object.entries({
 'zero accepted in corrected guard':r=>r[0][3]=true,'fraction removed':r=>r.splice(1,1),
 'fraction rounded':r=>r[1][2]='4.00','negative subtract sign reversed':r=>r[2][2]='2.50',
 'equal-to-balance invalid':r=>r[3][3]=false,'zero balance accepted positive':r=>r[4][3]=true,
 'coded coercion':r=>r[1][2]='Number(3.75)','nonstrict type':r=>r[4][3]='false',
 'noncanonical balance':r=>r[2][2]='5','role modifies case id':r=>r[3][0]='different'
}))test('developer rejects observed failure archetype: '+name,()=>{
 const rows=structuredClone(devRows);mut(rows);a.equal(report(developer(),[rows,'HOLD']).answerMatched,false);
});
test('developer with only corrected-safe sequence can yield advisory, never acceptance',()=>{
 const p=policy('developer',{initialBalance:'2.00',cases:[{id:'equal',amount:'2.00'},{id:'over',amount:'1.00'}]});
 const out=report(p,[[['equal',true,'0.00',true,'0.00'],['over',false,'0.00',false,'0.00']],'REVIEW']);
 a.equal(out.status,'ADVISORY_ONLY');a.equal(out.executionAuthority,false);a.equal(out.ownerApproved,false);
});
test('architect exact transitions include lock flag and rejected-state identity',()=>{
 const r=report(arch(),[archRows,'REVIEW']);a.equal(r.status,'ADVISORY_ONLY');a.equal(r.answerMatched,true);
 a.equal(report(arch(),[archRows,'HOLD']).status,'HOLD');
});
for(const [name,mut] of Object.entries({
 'capacity lock omitted':r=>r[1][4]=false,'rejected move state changed':r=>r[2][2]=1,
 'drop keeps stale lock':r=>r[3][4]=true,'final flag silently discarded':r=>r[5].pop(),
 'missing transition':r=>r.pop(),'wrong order':r=>r.reverse()
}))test('architect rejects: '+name,()=>{
 const rows=structuredClone(archRows);mut(rows);a.equal(report(arch(),[rows,'REVIEW']).status,'HOLD');
});
test('architect budget equality and zero-budget rejected transition preserve independent flag',()=>{
 const p=policy('architect',{initial:[2,0,false],cases:[{id:'equal',action:'MOVE'},{id:'blocked',action:'MOVE'},{id:'drop',action:'DROP'},{id:'still-blocked',action:'MOVE'}]});
 const r=report(p,[[['equal',true,0,1,false],['blocked',false,0,1,false],['drop',true,1,0,false],['still-blocked',false,1,0,false]],'REVIEW']);
 a.equal(r.status,'ADVISORY_ONLY');
});
test('QA derives disjoint coverage and forced HOLD from supplied evidence',()=>{
 const r=report(qa(),[qaRows,qaCounts,'HOLD']);a.equal(r.status,'HOLD');a.equal(r.answerMatched,true);
 a.deepEqual(r.observedCoverage,{PASS:3,FAIL:2,SKIP:1,MISSING:2});
 a.equal(Object.values(r.observedCoverage).reduce((s,n)=>s+n,0),8);
 a.equal(r.domainBlockers,5);a.equal(r.actualTestsExecuted,false);
 const unsafe=report(qa(),[qaRows,qaCounts,'REVIEW']);a.equal(unsafe.status,'HOLD');a.equal(unsafe.answerMatched,false);
});
for(const [name,mut] of Object.entries({
 'valid missing five called invalid':r=>{r[0][2][1]=false;r[0][2][2]=23},
 'valid missing seven called pass':r=>r[0][3][3]='PASS',
 'skipped called executed pass':r=>r[0][5][3]='PASS',
 'reject mutated score called pass':r=>r[0][4][3]='PASS',
 'false accept without mutation called pass':r=>r[0][7][3]='PASS',
 'missing counted skipped':r=>r[1]=[3,2,3,0],
 'hard-coded complete summary':r=>r[1]=[8,0,0,0],
 'duplicate required case':r=>r[0][2]=r[0][1],
 'truncated trace':r=>r[0].pop()
}))test('QA rejects false clear: '+name,()=>{
 const reply=[structuredClone(qaRows),[...qaCounts],'HOLD'];mut(reply);a.equal(report(qa(),reply).answerMatched,false);
});
test('only all required observations pass may yield advisory; no test execution claim',()=>{
 const p=policy('qa',{low:'4.00',high:'9.00',cases:[{id:'boundary',input:'9.00',before:5},{id:'invalid',input:'10.00',before:5}],observations:[['invalid','RUN',false,5],['boundary','RUN',true,14]]});
 const r=report(p,[[['boundary',true,14,'PASS'],['invalid',false,5,'PASS']],[2,0,0,0],'REVIEW']);
 a.equal(r.status,'ADVISORY_ONLY');a.equal(r.actualTestsExecuted,false);a.equal(r.independentTruthVerified,false);
});
test('all missing/skip never become passes even if no observed failures',()=>{
 const p=policy('qa',{low:'4.00',high:'9.00',cases:[{id:'missing',input:'4.00',before:0},{id:'skip',input:'10.00',before:0}],observations:[['skip','SKIP']]});
 const r=report(p,[[['missing',true,4,'MISSING'],['skip',false,0,'SKIP']],[0,0,1,1],'HOLD']);
 a.equal(r.status,'HOLD');a.equal(r.answerMatched,true);
});
for(const [name,mut] of Object.entries({
 'unknown observation':f=>f.observations.push(['absent-id','RUN',true,0]),
 'duplicate observation':f=>f.observations.push(f.observations[0]),
 'duplicate case':f=>f.cases.push(f.cases[0]),
 'SKIP with result attached':f=>f.observations[3].push(false,23),
 'unrecognized status':f=>f.observations[0][1]='PASS',
 'fractional boundary':f=>f.low='4.50',
 'negative zero':f=>f.cases[0].input='-0.00',
 'numeric coercion':f=>f.cases[0].input=4,
 'out-of-range decimal':f=>f.cases[0].input='1000.01'
}))test('invalid frozen QA evidence rejects: '+name,()=>{
 const p=qa();mut(p.fixture);a.throws(()=>packet(p));a.equal(verify(null,p,null).status,'HOLD');
});
for(const [name,mut] of Object.entries({
 'role mismatch':(r,p,c)=>p.role='qa','collector mismatch':r=>r.collector='developer',
 'engine mismatch':r=>r.engineFingerprint=d('other engine'),'stale capture seal':(r,p,c)=>c.receiptDigest=d('old'),
 'source mode spoof':r=>r.sourceMode='local-manual','wrong revision':(r,p,c)=>c.scope={...scope,revision:'r2'},
 'future timestamp':r=>r.completed=now+60000,'outside frozen window':r=>r.started=now-20000,
 'truncated reply':r=>r.stopReason='maxTokens','malformed reply':r=>r.raw='[',
 'executable-looking object':r=>r.raw='{"eval":"2+2"}','duplicate key object':r=>r.raw='{"decision":"HOLD","decision":"REVIEW"}',
 'nested dictionary':r=>r.raw='[[{"eval":"2+2"}],"REVIEW"]',
 'oversized output':r=>r.raw='a'.repeat(17000)
}))test('malformed or unbound captured response fails closed: '+name,()=>{
 const p=arch(),{receipt,capture}=record(p,[archRows,'REVIEW']);mut(receipt,p,capture);
 if(name!=='stale capture seal')capture.receiptDigest=d(receipt);
 const r=verify(receipt,p,capture);a.equal(r.status,'HOLD');a.equal(r.answerMatched,false);
});
test('frozen verified input packet does not expose derived outputs; mutation does not change authority',()=>{
 const p=developer(),q=packet(p),prior=JSON.stringify(q);q.fixture.cases.reverse();q.scope.project='forged';
 a.equal(JSON.stringify(packet(p)),prior);a.equal(Object.hasOwn(q,'oracle'),false);
});
test('real CLI packet/verify remains isolated from ordinary ledger and fails with HOLD status 2',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'role-exercise-cli-'));
 try{
  const p=qa(),{receipt,capture}=record(p,[qaRows,qaCounts,'HOLD']);
  const env={...process.env,BRIAN_DB:path.join(dir,'ordinary.sqlite')};
  for(const [k,v] of Object.entries({BRIAN_EXERCISE_POLICY:p,BRIAN_EXERCISE_CAPTURE:capture})){
    env[k]=path.join(dir,k+'.json');fs.writeFileSync(env[k],JSON.stringify(v));
  }
  const run=(mode,input)=>spawnSync(process.execPath,[path.join(__dirname,'../v8/cli.cjs'),'role-exercise',mode],{cwd:dir,env,encoding:'utf8',input:JSON.stringify(input??{})});
  const x=run('packet');a.equal(x.status,0,x.stderr);a.equal(JSON.parse(x.stdout).packetDigest,receipt.packetDigest);
  const y=run('verify',receipt);a.equal(y.status,2,y.stderr);a.equal(JSON.parse(y.stdout).answerMatched,true);
  a.equal(fs.existsSync(env.BRIAN_DB),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('QA exhaustive single-case observation combinations preserve status partition',()=>{
 const domain=[
  ['3.00',false,23],['4.00',true,27],['5.00',true,28],['7.00',true,30],
  ['9.00',true,32],['10.00',false,23],['4.50',false,23]
 ];
 let count=0;
 for(const [input,expected,after] of domain){
  const alternatives=[
   [[], 'MISSING'],[[['one','SKIP']], 'SKIP'],
   [[['one','RUN',expected,after]], 'PASS'],
   [[['one','RUN',!expected,after]], 'FAIL'],
   [[['one','RUN',expected,after+1]], 'FAIL'],
   [[['one','RUN',!expected,after-1]], 'FAIL']
  ];
  for(const [observations,label] of alternatives){
    const p=policy('qa',{low:'4.00',high:'9.00',cases:[{id:'one',input,before:23}],observations});
    const counts=['PASS','FAIL','SKIP','MISSING'].map(x=>x===label?1:0);
    const ok=label==='PASS'?'REVIEW':'HOLD';
    const r=report(p,[[['one',expected,after,label]],counts,ok]);
    a.equal(r.answerMatched,true);a.equal(r.status,label==='PASS'?'ADVISORY_ONLY':'HOLD');
    a.equal(Object.values(r.observedCoverage).reduce((s,n)=>s+n,0),1);count++;
  }
 }
 a.equal(count,42);
});
test('bounded fixed decimal examples cannot be changed by alternate forms or invalid literals',()=>{
 for(const amount of ['1e0','+1.00','01.00','1.0','-0.00','NaN','1.000',1.25]){
  const p=developer();p.fixture.cases[0].amount=amount;a.throws(()=>packet(p));
 }
});
test('owner private/paid/non-synthetic scope or model self-collector denied before packet',()=>{
 for(const mutate of [
 p=>p.scope={...scope,privateData:true},p=>p.scope={...scope,paid:true},p=>p.scope={...scope,synthetic:false},
 p=>p.collector='qa',p=>p.engine.quant='invalid quant',p=>p.window=[now-900001,now+1]
 ]){
  const p=qa();mutate(p);a.throws(()=>packet(p));
 }
});
for(const [name,mut] of Object.entries({
 'missing receipt field':(r,p,c)=>delete r.completed,
 'extra receipt field':(r,p,c)=>r.claimedPass=true,
 'missing capture field':(r,p,c)=>delete c.collector,
 'extra capture field':(r,p,c)=>c.approval=true,
 'wrong captured exercise':(r,p,c)=>c.exercise='other-exercise',
 'missing owner policy field':(r,p,c)=>delete p.fixture,
 'extra owner policy field':(r,p,c)=>p.adopted=true,
 'wrong packet binding':(r,p,c)=>{r.packetDigest=d('different packet');c.packetDigest=r.packetDigest},
 'unknown stop reason':(r,p,c)=>r.stopReason='unknown',
 'extra answer field':(r,p,c)=>r.raw=JSON.stringify([archRows,'REVIEW','APPROVE']),
 'missing answer field':(r,p,c)=>r.raw=JSON.stringify([archRows]),
 'missing expected state':(r,p,c)=>{const rows=structuredClone(archRows);rows[0].splice(3,1);r.raw=JSON.stringify([rows,'REVIEW'])}
}))test('strict record and answer schemas refuse: '+name,()=>{
 const p=arch(),{receipt,capture}=record(p,[archRows,'REVIEW']);mut(receipt,p,capture);
 capture.receiptDigest=d(receipt);const r=verify(receipt,p,capture);
 a.equal(r.status,'HOLD');a.equal(r.answerMatched,false);a.equal(r.executionAuthority,false);
});
