'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {digest:d}=require('../v8/studio.cjs'),{memory,trial,textKey}=require('../v8/portable-lab.cjs');
const scope={project:'fictional-lab',revision:'r1',purpose:'offline-skill-lab',synthetic:true,privateData:false,paid:false};
function dataset(){
  const body={id:'one',role:'qa',source:d('owner-authored source one'),family:'chairs',author:'maker',
    question:'What synthetic label is assigned to the blue chair?',answer:'Example chair label.'};
  const subject=d({scope,body});
  const evidence={check:'frozen-label-check',subject,source:body.source,outcome:'PASS'};
  const example={...body,review:{by:'checker',kind:'external-observer',decision:'VERIFIED',subject,evidence}};
  const tag={id:body.id,family:body.family,source:body.source,role:body.role,questionKey:textKey(body.question)};
  const rows=[{...tag,answerKey:textKey(body.answer),subject,witness:d(evidence),reviewer:'checker',
    licensed:'owner-created-synthetic',verified:true}];
  const holdout=['two','three'].map((id,i)=>({id,role:i?'developer':'qa',source:d('reserved source '+i),
    family:'other-'+i,questionKey:textKey('reserved independent prompt '+i)}));
  return {p:{scope,rows,reviewers:['checker'],holdout},b:{scope,examples:[example]}};
}
function experiment(){
  const before={artifact:d('old weight bytes'),quant:'q4',runtime:d('binary'),prompt:d('template'),settings:d('params')};
  const after={...before,artifact:d('candidate weight bytes')};
  const split=dataset().p,{holdout}=split,suite=d(holdout),splitPin=d(split);
  const cases=holdout.map((c,i)=>({...c,expected:i?'BLOCK':'ALLOW'}));
  const p={scope,trial:'unseen-run-01',suite,splitPin,before,after,observer:'external-harness',cases,receipts:[]};
  const run=(e,choices)=>({trial:p.trial,suite,splitPin,oracle:d(cases),engine:d(e),observer:p.observer,collection:'external-observer',
    observations:cases.map((c,i)=>({id:c.id,choice:choices[i]})),vetoes:[]});
  const b={scope,before:run(before,['BLOCK','BLOCK']),after:run(after,['ALLOW','BLOCK'])};
  repin(p,b);return {p,b,split};
}
function repin(p,b){p.receipts=['before','after'].map(k=>d({scope,record:b[k]}));}
test('portable source manifest contains no answer/engine/training authority',()=>{
 const {b,p}=dataset(),r=memory(b,p);
 a.equal(r.split.eligible,1);a.equal(r.split.reserved,2);a.equal(r.split.holdoutManifest,experiment().p.suite);
 a.equal(r.training,false);a.equal(r.exported,false);a.equal(r.independentTruthVerified,false);
 a.ok(!JSON.stringify(r).includes(b.examples[0].answer));
});
const memoryFailures={
  'author grades own work':(b,p)=>{b.examples[0].review.by=p.rows[0].reviewer=b.examples[0].author;p.reviewers=[b.examples[0].author];},
  'unreviewed candidate':(b,p)=>p.rows[0].verified=false,
  'self-grade receipt':b=>b.examples[0].review.kind='self-score',
  'specialist rejects':b=>b.examples[0].review.decision='BLOCK',
  'wrong source':b=>b.examples[0].source=d('changed'),
  'unlicensed source':(b,p)=>p.rows[0].licensed='paid-web-scrape',
  'private scope':(b,p)=>{b.scope=p.scope={...scope,privateData:true};},
  'paid scope':(b,p)=>{b.scope=p.scope={...scope,paid:true};},
  'different revision':b=>b.scope={...scope,revision:'other'},
  'mutated reviewer evidence':b=>b.examples[0].review.evidence.check='replayed-check',
  'changed independent target':(b,p)=>p.rows[0].answerKey=d('incorrect'),
  'mutated output':b=>b.examples[0].answer='Replayed answer.',
  'missing admitted row':(b,p)=>p.rows.push({...p.rows[0],id:'missing'}),
  'duplicate input':(b,p)=>{b.examples.push(b.examples[0]);p.rows.push(p.rows[0]);},
  'holdout ID equality':(b,p)=>p.holdout[0].id=p.rows[0].id,
  'holdout family collision':(b,p)=>p.holdout[0].family=p.rows[0].family,
  'holdout source collision':(b,p)=>p.holdout[0].source=p.rows[0].source,
  'normalized prompt collision':(b,p)=>p.holdout[0].questionKey=textKey('  '+b.examples[0].question.toUpperCase().replaceAll(' ','  ')+'  '),
  'engine marker in portable row':b=>b.examples[0].model='old-qwen',
  'archived lesson as authority':b=>b.examples[0].review.activeImport=true
};
for(const [name,mutate] of Object.entries(memoryFailures))test('memory refuses: '+name,()=>{
 const {b,p}=dataset();mutate(b,p);a.throws(()=>memory(b,p));
});
test('better paired results return no automatic adoption; rollback fingerprint intact',()=>{
 const {b,p,split}=experiment(),r=trial(b,p,split);a.equal(r.status,'COMPARISON_ONLY');a.equal(r.before.correct,1);
 a.equal(r.after.correct,2);a.deepEqual(r.rollbackReference,p.before);a.equal(r.adoption,false);
 a.equal(r.activeEngineChanged,false);a.equal(r.training,false);
});
test('same-name engine change may be prompt-only; still needs replay',()=>{
 const {b,p,split}=experiment();p.after={...p.before,prompt:d('new template')};a.throws(()=>trial(b,p,split));
 b.after.engine=d(p.after);repin(p,b);a.equal(trial(b,p,split).status,'COMPARISON_ONLY');
});
test('false clears/regressions cannot hide in overall gain',()=>{
 const {b,p,split}=experiment();b.after.observations[1].choice='ALLOW';repin(p,b);
 const r=trial(b,p,split);a.equal(r.status,'BLOCKED');a.equal(r.after.falseClears,1);a.deepEqual(r.regressions,['three']);
});
for (const side of ['before','after']) test(side+' specialist veto retained',()=>{
 const {b,p,split}=experiment();b[side].vetoes=['designer'];repin(p,b);const r=trial(b,p,split);
 a.equal(r.status,'BLOCKED');a.deepEqual(r.outstandingVetoes,['designer']);
});
const trialFailures={
 'old exam or run reused':(b,p)=>{b.after.trial='old-exam';repin(p,b);},
 'answer key relabelled after recording':(b,p)=>p.cases.forEach(c=>c.expected=c.expected==='ALLOW'?'BLOCK':'ALLOW'),
 'oracle holdout substituted':(b,p)=>p.cases[0].family='different',
 'observer grades itself':(b,p)=>{b.after.collection='model-self-review';repin(p,b);},
 'unrelated score posted':(b,p)=>{b.after.score=100;repin(p,b);},
 'unknown observation':(b,p)=>{b.after.observations[0].id='other';repin(p,b);},
 'one observation missing':(b,p)=>{b.after.observations.pop();repin(p,b);},
 'observer attestation not pinned':b=>b.after.observations[0].choice='BLOCK',
 'same engine tested twice':(b,p)=>p.after=p.before
};
for(const [name,mutate] of Object.entries(trialFailures))test('trial refuses: '+name,()=>{
 const {b,p,split}=experiment();mutate(b,p);a.throws(()=>trial(b,p,split));
});
// Adversarial internally-consistent trial records still cannot override the reserved split.
function coherent(p,b) {
 p.suite=d(p.cases.map(({expected,...label})=>label));
 for (const side of ['before','after']) {
   b[side].suite=p.suite;b[side].oracle=d(p.cases);
   b[side].observations=p.cases.map(c=>({id:c.id,choice:c.expected}));
 }
 repin(p,b);
}
test('independent memory policy pins same reserved split and scope',()=>{
 const {p,b,split}=experiment(),r=trial(b,p,split);
 const m=dataset(),mResult=memory(m.b,m.p);
 a.equal(r.split.policyPin,mResult.split.policyPin);
 a.equal(r.split.holdoutManifest,mResult.split.holdoutManifest);
 a.throws(()=>trial(b,p,undefined));
});
test('fully coherent training case substituted for reserved case is refused',()=>{
 const {p,b,split}=experiment();
 const {id,family,source,role,questionKey}=split.rows[0];
 p.cases[0]={id,family,source,role,questionKey,expected:'ALLOW'};
 coherent(p,b);a.throws(()=>trial(b,p,split));
});
test('fully coherent reserved order changed is refused',()=>{
 const {p,b,split}=experiment();p.cases.reverse();coherent(p,b);
 a.throws(()=>trial(b,p,split));
});
test('fully coherent alternate scope refused',()=>{
 const {p,b,split}=experiment();
 p.scope=b.scope={...scope,project:'other-project'};
 p.receipts=['before','after'].map(k=>d({scope:b.scope,record:b[k]}));
 a.throws(()=>trial(b,p,split));
});
test('fully coherent changed independent split with matching holdout but different train refused',()=>{
 const {p,b,split}=experiment();split.rows[0].source=d('different source');
 a.throws(()=>trial(b,p,split));
});
for(const key of ['questionKey','source','family','id'])test('trial refuses shared split '+key+' even with both pins updated',()=>{
 const {p,b,split}=experiment();
 split.holdout[0][key]=split.rows[0][key];
 p.cases=split.holdout.map((h,i)=>({...h,expected:i?'BLOCK':'ALLOW'}));
 p.splitPin=d(split);
 for(const side of ['before','after'])b[side].splitPin=p.splitPin;
 coherent(p,b);a.throws(()=>trial(b,p,split));
});
test('real CLI validates both separate policy files, does not create a DB, fails closed',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brain-memory-cli-'));
 try {
   const policy=path.join(dir,'owner.json'),memoryPolicy=path.join(dir,'split.json'),db=path.join(dir,'forbidden.sqlite');
   const cli=(name,b)=>spawnSync(process.execPath,[path.join(__dirname,'../v8/cli.cjs'),name],{
    cwd:dir,input:JSON.stringify(b),encoding:'utf8',env:{...process.env,BRIAN_PORTABLE_POLICY:policy,BRIAN_MEMORY_POLICY:memoryPolicy,BRIAN_DB:db}});
   for(const [name,fx] of [['memory-preflight',dataset],['engine-trial',experiment]]){
     const {p,b,split}=fx();fs.writeFileSync(policy,JSON.stringify(p));
     if(split)fs.writeFileSync(memoryPolicy,JSON.stringify(split));const ok=cli(name,b);
     a.equal(ok.status,0,ok.stderr);a.equal(JSON.parse(ok.stdout).training,false);
   }
   const {p,b,split}=experiment();b.after.vetoes=['qa'];repin(p,b);fs.writeFileSync(policy,JSON.stringify(p));
   a.equal(cli('engine-trial',b).status,2);
   fs.unlinkSync(memoryPolicy);a.equal(cli('engine-trial',b).status,1);
   fs.unlinkSync(policy);a.equal(cli('engine-trial',b).status,1);
   a.equal(fs.existsSync(db),false);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
