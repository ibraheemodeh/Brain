'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process'),{digest:d}=require('../v8/studio.cjs');
const {roster}=require('../v8/roles.cjs'),{textKey}=require('../v8/portable-lab.cjs');
const {catalog,openQueue}=require('../v8/idle-learning.cjs');
const now=Date.now(),scope={project:'fictional-idle-lab',revision:'r1',purpose:'offline-skill-lab',synthetic:true,privateData:false,paid:false};
function fixture(){
 const exercises=roster.map(role=>({id:role+'-practice',role,topic:catalog[role].topic,engine:{artifact:d('synthetic weights'),runtime:d('synthetic runtime'),
  prompt:d(role+' template'),settings:d('synthetic settings'),quant:'q4'},receipt:{
  url:catalog[role].url,method:'manual-public-review',retrievedBy:'librarian',retrievedAt:now-1000,
  contentDigest:d('synthetic reference '+role),public:true,privateData:false,paid:false
 },cases:[0,1].map(i=>({id:role+'-case-'+i,source:d('held-out origin '+role+i),role,
    family:role+'-reserved',questionKey:textKey('held-out synthetic prompt '+role+i),expected:i?'BLOCK':'ALLOW'}))}));
 const policy={scope,maxRequests:8,maxPending:2,cooldownMs:60_000,exercises};
 const state={scope,online:true,observedAt:now,roles:roster.map(role=>({role,status:'idle'}))};
 return {policy,state};
}
function using(fn,{policy,state}=fixture()){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'idle-test-')),file=path.join(dir,'lab.idle.sqlite');
 let queue;
 try{queue=openQueue(file,policy,true);fn({queue,policy,state,file,dir})}
 finally{queue?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
const fresh=(s,t)=>({...s,observedAt:t});
const nominate=(q,s,role,t=now)=>q.nominate({role,exercise:role+'-practice'},fresh(s,t),t);
function reviewed(n,p){
 const e=p.exercises.find(x=>x.id===n.exercise),role=n.role;
 const body={id:'example-'+e.id,family:e.id,source:e.receipt.contentDigest,role,author:role,
    question:'What is the label on the fictional '+role+' cupboard?',answer:'The example label is blue.'};
 const subject=d({scope,body}),evidence={check:'independent-label-check',source:body.source,subject,outcome:'PASS'};
 const dataset={scope,examples:[{...body,review:{by:'observer',kind:'external-observer',decision:'VERIFIED',subject,evidence}}]};
 const holdout=p.exercises.flatMap(x=>x.cases).map(({expected,...x})=>x);
 const mp={scope,rows:[{id:body.id,role,family:body.family,source:body.source,questionKey:textKey(body.question),
    answerKey:textKey(body.answer),subject,witness:d(evidence),reviewer:'observer',licensed:'owner-created-synthetic',verified:true}],
    holdout,reviewers:['observer']};
 const measure=(first,time)=>({nomination:n.nomination,rubric:n.rubric,engineFingerprint:n.engineFingerprint,observer:'observer',observedAt:time,
    choices:e.cases.map((c,i)=>({id:c.id,choice:i?'BLOCK':first}))});
 const request={nomination:n.nomination,before:measure('BLOCK',now+1),after:measure('ALLOW',now+2),dataset};
 const review={scope,nomination:n.nomination,reviewer:'observer',subject,approved:true,vetoes:[],evidence:d(request),memoryPin:d(mp)};
 return {request,review,mp};
}
test('all eight role-specific nominations are eligible separately',()=>using(({queue:q,policy,state})=>{
 for(const role of roster.slice(0,2)){const n=nominate(q,state,role);a.equal(n.topic,catalog[role].topic);a.equal(n.source.url,catalog[role].url);a.equal(n.executed,false)}
 a.throws(()=>nominate(q,state,roster[2]),/Budget/);
 a.equal(q.status().rows.length,2);
}));
test('eight separately scoped exercises accepted and none automatically credited',()=>{
 for(const role of roster)using(({queue:q,state})=>{
 const n=nominate(q,state,role);a.equal(n.role,role);a.equal(n.status,'NOMINATED');a.equal(n.executionAuthority,false);
 });
});
for(const [name,mut] of Object.entries({
 'busy':s=>s.roles[0].status='busy','unknown':s=>s.roles[0].status='unknown',
 'offline':s=>s.online=false,'stale':s=>s.observedAt=now-60_001,
 'future snapshot':s=>s.observedAt=now+1,'missing role':s=>s.roles.pop(),
 'duplicate role':s=>s.roles[1].role=s.roles[0].role,'scope mismatch':s=>s.scope={...scope,revision:'other'}
}))test('nomination refuses '+name,()=>using(({queue:q,state:s})=>{
 mut(s);a.throws(()=>q.nominate({role:roster[0],exercise:roster[0]+'-practice'},s,now));a.equal(q.status().rows.length,0)
}));
for(const [name,mut] of Object.entries({
 'missing source':p=>delete p.exercises[0].receipt,
 'url alias':p=>p.exercises[0].receipt.url+='?redirect=other',
 'arbitrary URL':p=>p.exercises[0].receipt.url='https://example.invalid/',
 'role-topic mismatch':p=>p.exercises[0].topic='arbitrary',
 'paid':p=>p.exercises[0].receipt.paid=true,
 'private':p=>p.exercises[0].receipt.privateData=true,
 'no provenance':p=>p.exercises[0].receipt.method='model-guess',
 'instruction field':p=>p.exercises[0].receipt.command='not-a-command',
 'no budget':p=>p.maxRequests=0,
 'missing engine identity':p=>delete p.exercises[0].engine,
 'same case reused under different exercise':p=>p.exercises.push({...p.exercises[0],id:'practice-repeat'}),
 'cross-role case id reused':p=>p.exercises[1].cases[0].id=p.exercises[0].cases[0].id,
 'cross-role normalized duplicate question':p=>p.exercises[1].cases[0].questionKey=p.exercises[0].cases[0].questionKey,
 'cross-role holdout content fingerprint reused':p=>p.exercises[1].cases[0].source=p.exercises[0].cases[0].source,
 'cross-role holdout family reused':p=>p.exercises[1].cases[0].family=p.exercises[0].cases[0].family,
 'future holdout source reused as study source':p=>p.exercises[1].receipt.contentDigest=p.exercises[0].cases[0].source,
 'future holdout family reused as study identifier':p=>p.exercises[1].id=p.exercises[0].cases[0].family
}))test('unacceptable policy: '+name,()=>{
 const f=fixture();mut(f.policy);a.throws(()=>using(()=>{},f));
});
test('stale allowed source refused and cross-role nominations refused',()=>{
 const f=fixture();f.policy.exercises[0].receipt.retrievedAt=now-31*86400000;
 using(({queue:q,state:s})=>{
   a.throws(()=>nominate(q,s,roster[0]));
   a.throws(()=>q.nominate({role:roster[0],exercise:roster[1]+'-practice'},s,now));
 },f);
});
test('durable deduplication across queue reopening, rejected changed policy',()=>using(({queue:q,state:s,policy:p,file})=>{
 const first=nominate(q,s,'qa');const other=openQueue(file,p);
 try{const replay=nominate(other,s,'qa');a.equal(replay.nomination,first.nomination);a.equal(replay.stored,false);a.equal(other.status().rows.length,1)}finally{other.close()}
 a.throws(()=>openQueue(file,{...p,maxRequests:7}));
}));
test('role pending and cooldown prevent overlapping or rapid repeated study',()=>{
 const f=fixture(),e=f.policy.exercises.find(x=>x.role==='qa');f.policy.maxPending=8;
 f.policy.exercises.push({...e,id:'qa-practice-next',cases:e.cases.map((c,i)=>({...c,id:'qa-next-'+i,source:d('other reserved '+i),family:'qa-next-reserved',questionKey:textKey('different question '+i)}))});
 using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa');
 const next=()=>({role:'qa',exercise:'qa-practice-next'});
 a.throws(()=>q.nominate(next(),s,now),/Overlapping/);
 const {request,review,mp}=reviewed(n,p),t=now+3;
 q.review(request,fresh(s,t),review,mp,t);
 a.throws(()=>q.nominate(next(),fresh(s,t),t),/cooldown/);
 const n2=q.nominate(next(),fresh(s,now+60_000),now+60_000);
 a.ok(n2.stored);const d2=reviewed(n2,p);
 d2.request.before.observedAt=n2.created;d2.request.after.observedAt=n2.created+1;
 d2.review.evidence=d(d2.request);
 a.equal(q.review(d2.request,fresh(s,n2.created+2),d2.review,d2.mp,n2.created+2).status,'VERIFIED_CANDIDATE_ONLY');
 },f)
});
test('lifetime request budget persists after verified review',()=>{
 const f=fixture();f.policy.maxRequests=1;
 using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p);
 q.review(request,fresh(s,now+3),review,mp,now+3);a.throws(()=>nominate(q,s,'developer'),/Budget/);
 },f)
});
test('objective gain review bound to portable memory, is idempotent, no active import or grade',()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p),t=now+3,prior=d(mp),raw=d(request.dataset);
 const result=q.review(request,fresh(s,t),review,mp,t);
 a.equal(result.status,'VERIFIED_CANDIDATE_ONLY');a.equal(result.beforeCorrect,1);a.equal(result.afterCorrect,2);
 a.equal(result.activeImport,false);a.equal(result.credited,false);a.equal(result.independentTruthVerified,false);
 a.equal(q.review(request,fresh(s,t),review,mp,t).stored,false);a.equal(d(mp),prior);a.equal(d(request.dataset),raw);
 a.equal(q.status().rows.length,1);
}));
test('failure or no improvement not credited, even with independently pinned dossier',()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p);
 request.after.choices[1].choice='ALLOW';review.evidence=d(request);
 const r=q.review(request,fresh(s,now+3),review,mp,now+3);a.equal(r.status,'NOT_IMPROVED');a.equal(r.credited,false);
}));
for(const [name,mut] of Object.entries({
 'owner denies':(r,o)=>o.approved=false,
 'outstanding specialist veto':(r,o)=>o.vetoes=['architect'],
 'self evaluation':(r,o)=>{o.reviewer='qa';r.before.observer=r.after.observer='qa';o.evidence=d(r)},
 'substituted review':(r,o)=>o.evidence=d('different'),
 'no independent source reviewer':(r,o)=>o.reviewer='librarian',
 'same observation time':(r,o)=>{r.after.observedAt=r.before.observedAt;o.evidence=d(r)},
 'changed model configuration on posttest':(r,o)=>{r.after.engineFingerprint=d('different model config');o.evidence=d(r)},
 'same different configuration both times':(r,o)=>{r.before.engineFingerprint=r.after.engineFingerprint=d('different model config');o.evidence=d(r)},
 'different rubric':(r,o)=>{r.after.rubric=d('new');o.evidence=d(r)},
 'missing cases':(r,o)=>{r.after.choices.pop();o.evidence=d(r)},
 'future exercise omitted from global reserve':(r,o,m)=>{m.holdout=m.holdout.filter(c=>c.role==='qa');o.memoryPin=d(m)},
 'future exercise moved to training':(r,o,m)=>{
   const c=m.holdout.find(c=>c.role==='developer');m.holdout=m.holdout.filter(x=>x.id!==c.id);
   const body={id:'extra',family:c.family,source:c.source,role:c.role,author:c.role,question:'An alternate synthetic prompt',answer:'An answer.'};
   const subject=d({scope,body}),evidence={check:'fake-independent',source:c.source,subject,outcome:'PASS'};
   r.dataset.examples.push({...body,review:{by:'observer',kind:'external-observer',decision:'VERIFIED',subject,evidence}});
   m.rows.push({id:body.id,role:body.role,family:body.family,source:body.source,questionKey:textKey(body.question),answerKey:textKey(body.answer),subject,witness:d(evidence),reviewer:'observer',licensed:'owner-created-synthetic',verified:true});
   m.holdout=m.holdout.filter(x=>x.family!==c.family);o.memoryPin=d(m);o.evidence=d(r);
 },
 'unreserved oracle':(r,o,m)=>{m.holdout[0].source=d('other');o.memoryPin=d(m)},
 'relabelled memory policy':(r,o,m)=>m.holdout.reverse(),
 'unreviewed lesson':(r,o,m)=>{m.rows[0].verified=false;o.memoryPin=d(m)}
}))test('review refuses '+name,()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p);mut(request,review,mp);
 a.throws(()=>q.review(request,fresh(s,now+3),review,mp,now+3));a.equal(q.status().rows[0].review,null);
}));
test('policy cannot be mutated after queue opens',()=>using(({queue:q,state:s,policy:p})=>{
 p.exercises[0].receipt.url='https://example.invalid/';
 const n=nominate(q,s,roster[0]);a.equal(n.source.url,catalog[roster[0]].url);
}));
for(const removeFuture of [false,true])test('future reserved normalized question used as training '+(removeFuture?'with hidden reserve omitted':'with full reserve included'),()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p),t=now+3;
 // Different ID, source, family and role; identical normalized problem text to a future exercise.
 const ex=request.dataset.examples[0];ex.question='  HELD-OUT synthetic prompt developer0  '.trim().replaceAll(' ','  ');
 const {review:prior,...body}=ex,subject=d({scope,body});
 prior.subject=subject;prior.evidence.subject=subject;
 mp.rows[0].questionKey=textKey(ex.question);mp.rows[0].subject=subject;mp.rows[0].witness=d(prior.evidence);
 a.equal(mp.rows[0].questionKey,p.exercises.find(e=>e.role==='developer').cases[0].questionKey);
 if(removeFuture)mp.holdout=mp.holdout.filter(c=>c.role==='qa');
 review.subject=subject;review.memoryPin=d(mp);review.evidence=d(request);
 a.throws(()=>q.review(request,fresh(s,t),review,mp,t));
 a.equal(q.status().rows[0].review,null);
}));
test('returned structures cannot mutate internal frozen policy, persisted nomination or completed review',()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),original=structuredClone(n),originalPin=q.status().policyPin;
 n.source.contentDigest=d('poisoned');n.source.url='https://example.invalid/';n.scope.project='other';n.engineFingerprint=d('alternate engine');
 const report=q.status();report.scope.revision='changed';report.rows[0].nomination.scope.project='other';
 report.rows[0].nomination.source.contentDigest=d('changed again');report.rows.length=0;
 const again=q.status();a.equal(again.policyPin,originalPin);a.equal(d(again.scope),d(p.scope));
 a.equal(again.rows[0].nomination.source.contentDigest,original.source.contentDigest);
 const replay=nominate(q,s,'qa');a.equal(replay.source.url,original.source.url);
 const bad=structuredClone(original);bad.scope.project='other-project';
 const {request,review,mp}=reviewed(original,p);const t=now+3;
 const out=q.review(request,fresh(s,t),review,mp,t);a.equal(out.status,'VERIFIED_CANDIDATE_ONLY');
 out.subject=d('fake');const report2=q.status();report2.rows[0].review.beforeCorrect=99;
 a.equal(q.status().rows[0].review.beforeCorrect,1);a.equal(q.status().rows[0].review.subject,review.subject);
 a.equal(q.review(request,fresh(s,t),review,mp,t).stored,false);
}));
test('stored nomination tampering cannot be replayed, reported or reviewed as frozen evidence',()=>using(({queue:q,state:s,policy:p,file})=>{
 const n=nominate(q,s,'qa'),db=new (require('node:sqlite').DatabaseSync)(file);
 const row=db.prepare('SELECT body FROM nominations WHERE id=?').get(n.nomination);
 const body=JSON.parse(row.body);body.source.contentDigest=d('poison');
 db.prepare('UPDATE nominations SET body=? WHERE id=?').run(JSON.stringify(body),n.nomination);db.close();
 a.throws(()=>q.status(),/frozen/);a.throws(()=>nominate(q,s,'qa'),/frozen/);
 const {request,review,mp}=reviewed(n,p);a.throws(()=>q.review(request,fresh(s,now+3),review,mp,now+3),/frozen/);
}));
test('non-queue SQLite rejected without alteration',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'idle-reject-')),file=path.join(dir,'regular.idle.sqlite');
 try{
  const db=new (require('node:sqlite').DatabaseSync)(file);
  db.exec('CREATE TABLE legacy(x); INSERT INTO legacy VALUES(1)');db.close();
  const before=fs.readFileSync(file),{policy}=fixture();
  a.throws(()=>openQueue(file,policy));a.deepEqual(fs.readFileSync(file),before);
  a.throws(()=>openQueue(file,policy,true));a.deepEqual(fs.readFileSync(file),before);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('completed conflicting review refused and old result retained',()=>using(({queue:q,state:s,policy:p})=>{
 const n=nominate(q,s,'qa'),{request,review,mp}=reviewed(n,p),t=now+4;
 q.review(request,fresh(s,t),review,mp,t);
 request.after.observedAt=now+3;review.evidence=d(request);
 a.throws(()=>q.review(request,fresh(s,t),review,mp,t),/Conflicting/);
 a.equal(q.status().rows[0].review.status,'VERIFIED_CANDIDATE_ONLY');
}));
test('real CLI initializes, nominates, reviews and reports separate lab queue only',()=>{
 const {policy,state}=fixture(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'idle-cli-'));
 try{
 const db=path.join(dir,'test.idle.sqlite'),forbidden=path.join(dir,'regular.sqlite');
 const env={...process.env,BRIAN_DB:forbidden,BRIAN_IDLE_DB:db};
 for(const [k,value] of Object.entries({BRIAN_IDLE_POLICY:policy,BRIAN_IDLE_STATE:state})){
  env[k]=path.join(dir,k+'.json');fs.writeFileSync(env[k],JSON.stringify(value));
 }
 const call=(mode,req)=>spawnSync(process.execPath,[path.join(__dirname,'../v8/cli.cjs'),'idle-learning',mode],
   {encoding:'utf8',cwd:dir,env,input:JSON.stringify(req??{})});
 a.equal(call('init').status,0);a.equal(call('init').status,1);
 const n=call('nominate',{role:'qa',exercise:'qa-practice'});a.equal(n.status,0,n.stderr);
 const nominated=JSON.parse(n.stdout),{request,review,mp}=reviewed(nominated,policy);
 request.before.observedAt=nominated.created;request.after.observedAt=nominated.created+1;review.evidence=d(request);
 for(const [k,value] of Object.entries({BRIAN_IDLE_REVIEW_POLICY:review,BRIAN_MEMORY_POLICY:mp})){
  env[k]=path.join(dir,k+'.json');fs.writeFileSync(env[k],JSON.stringify(value));
 }
 const result=call('review',request);a.equal(result.status,0,result.stderr);
 a.equal(JSON.parse(result.stdout).status,'VERIFIED_CANDIDATE_ONLY');
 a.equal(JSON.parse(call('status').stdout).rows.length,1);
 a.equal(fs.existsSync(forbidden),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
