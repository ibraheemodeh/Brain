'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open,latest}=require('../v3/engine.cjs');
const {connect}=require('../v3/provider.cjs');
const {FIELDS,normalizeTree,candidatePacket,reviewPacket}=require('../team/program-tree.cjs');
const exampleTree=()=>Object.fromEntries(FIELDS.map(k=>[k,'Specific example '+k]));
const source='1'.repeat(40);
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'v3-'));
 const db=open(dir);
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
 const add=(opts={})=>db.enqueue({source,task:'private task',model:'fixture',...opts});
 return {db,dir,add};
}
const reply=(role,decision='OK')=>({text:JSON.stringify({decision,summary:role,note:'note-'+role}),tokens:2});
const fake=generate=>async()=>({identity:'test',generate:async(p,r)=>{
 const response=await generate(p,r);
 try{const x=JSON.parse(response.text);
  if(p.includes('Include "tree"')&&!Object.hasOwn(x,'tree'))x.tree=exampleTree();
  if(r.startsWith('review:')&&!Object.hasOwn(x,'reviewVersion'))x.reviewVersion=JSON.parse(p.split('\n').at(-1)).reviewVersion;
  return {...response,text:JSON.stringify(x)};
 }catch{return response;}
}});
test('eight initial roles, seven final digest reviews and redacted dashboard',async t=>{
 const {db,dir,add}=setup(t);add();
 let peak=0,n=0;
 const j=await db.work({source,connect:fake(async(p,r)=>{
  if(r==='qa')assert.ok(p.includes('"developer","OK"'));
  if(r==='brian')assert.ok(p.includes('"auditor","OK"'));
  peak=Math.max(peak,++n);await new Promise(resolve=>setImmediate(resolve));n--;return reply(r);
 })});
 assert.equal(j.status,'PROPOSAL');assert.equal(peak,3);assert.equal(j.ownerApproved,false);
 const view=latest(dir);assert.equal(view.roles.length,8);assert.equal(view.tokens,30);assert.equal(j.ownerReview.status,'FIXTURE_ONLY');assert.equal(Object.keys(j.ownerReview.reviews).length,7);
 assert.ok(!JSON.stringify(view).includes('private task'));
});
test('pause and reopen without repeating completed roles',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 const first=await db.work({source,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 const second=open(dir);
 try{
 const j=await second.work({source,id,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.attempts['0-developer'],1);assert.equal(j.attempts['0-designer'],2);
 }finally{second.close();}
});
test('repeated failed provider stops after three attempts',async t=>{
 const {db,add}=setup(t);const {id}=add();
 for(let n=0;n<3;n++)await db.work({source,id,connect:fake(async()=>{throw Error('offline');})});
 assert.equal(db.get(id).status,'BLOCKED');await assert.rejects(db.work({source,id,connect}));
});
test('a dissenting auditor cannot be overridden by Brian',async t=>{
 const {db,add}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>reply(r,r==='auditor'?'BLOCK':'OK'))});
 assert.equal(j.status,'BLOCKED');assert.equal(j.round,2);assert.equal(j.events.length,18);
 assert.ok(j.events.every(e=>!['documentation','brian'].includes(e.role)));
 assert.equal(j.events.filter(e=>e.role==='auditor').length,3);
 assert.equal(j.ownerReview,null);assert.equal(j.implementationAuthorized,false);
});
test('correction round conveys conflict and preserves history',async t=>{
 const {db,add}=setup(t);add();let once=true;
 const j=await db.work({source,connect:fake(async(p,r)=>{
 if(r==='qa'&&once){once=false;return reply('missing-data','BLOCK');}
 if(r==='architect'&&!once)assert.ok(p.includes('missing-data'));
 return reply(r);
 })});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.history[0].qa.decision,'BLOCK');
});
test('priority, solo, empty queue and SHA drift',async t=>{
 const {db,add}=setup(t);add();const j=add({priority:0,mode:'solo'});
 const a=await db.work({source,connect});assert.equal(j.id,a.id);assert.equal(a.events.length,1);
 await db.work({source,connect});assert.equal(await db.work({source,connect}),null);
});
test('previous note is role and project scoped',async t=>{
 const {db,add}=setup(t);
 for(const scope of ['one','one','two']){
  add({scope});const j=await db.work({source,connect:fake(async(p,r)=>reply(r))});
  assert.equal(j.status,'PROPOSAL');
  if(scope==='two')assert.deepEqual(j.memory,{});
  else if(db.all().length===2)assert.equal(j.memory.qa,'note-qa');
 }
});
test('exclusive worker lock guards simultaneous runs',async t=>{
 const {db,add}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>{
 if(r==='architect')await assert.rejects(db.work({source,connect}),/locked/);
 return reply(r);
 })});assert.equal(j.status,'PROPOSAL');
});
test('local adapter checks digest, endpoint, counters and remote tags',async()=>{
 const mock=async(url,opts)=>{
  assert.ok(url.startsWith('http://127.0.0.1:11434/api/'));assert.equal(opts.redirect,'error');
  if(url.endsWith('tags'))return {ok:true,text:async()=>JSON.stringify({models:[{name:'test:1',size:20,digest:'f'.repeat(64)}]})};
  return {ok:true,text:async()=>JSON.stringify({model:'test:1',done:true,prompt_eval_count:7,eval_count:3,response:reply('qa').text})};
 };
 const p=await connect('test:1',mock);assert.equal((await p.generate('abc')).tokens,10);
 await assert.rejects(connect('test:cloud',mock));await assert.rejects(connect('missing',mock));
});
test('process exit during handoff releases lock and next worker resumes',async t=>{
 const {add,db,dir}=setup(t);const {id}=add();
 const child=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'fixtures/v3-crash.cjs'),dir],{cwd:path.join(__dirname,'../..'),timeout:8000});
 assert.equal(child.status,17);assert.equal(db.get(id).status,'RUNNING');
 const j=await db.work({source,connect});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.attempts['0-architect'],1);
 assert.equal(j.events.filter(e=>e.state==='INTERRUPTED').length,1);
});

test('research precedes architecture and every specialist reviews exact final tree',async t=>{
 const {db,add}=setup(t);add({model:'local-test'});const calls=[];
 const j=await db.work({source,connect:fake(async(p,r)=>{
  calls.push(r);
  if(r==='architect')assert.ok(p.includes('"researcher","OK"'));
  if(r==='developer'||r==='designer')assert.ok(p.includes('architectDraft'));
  if(r.startsWith('review:')){const input=JSON.parse(p.split('\n').at(-1));assert.deepEqual(input.proposal.tree,exampleTree());assert.deepEqual(input.proposal.draft,exampleTree());assert.equal(Object.keys(input.proposal.reports).length,8);assert.equal(input.reviewVersion,'sha256:'+require('node:crypto').createHash('sha256').update(JSON.stringify(input.proposal),'utf8').digest('hex'));}
  return reply(r);
 })});
 assert.equal(j.status,'PROPOSAL');assert.deepEqual(calls.slice(0,2),['researcher','architect']);assert.equal(calls[7],'brian');
 assert.equal(j.ownerReview.status,'PENDING_EXPLICIT_OWNER_APPROVAL');
 assert.equal(j.ownerReview.ownerApproved,false);assert.equal(j.ownerReview.implementationAuthorized,false);assert.equal(j.ownerReview.releaseAuthorized,false);
 assert.equal(Object.keys(j.ownerReview.reviews).length,7);
 assert.ok(Object.values(j.ownerReview.reviews).every(x=>x.reviewVersion===j.ownerReview.version));
 const altered=structuredClone(j);altered.outputs.brian.tree.completeModuleTree+=' altered';
 assert.notEqual(candidatePacket(altered).version,j.ownerReview.version);assert.equal(reviewPacket(altered),null);
 const missing=structuredClone(j);delete missing.reviews.qa;assert.equal(reviewPacket(missing),null);
 const missingRole=structuredClone(j);delete missingRole.outputs.researcher;assert.equal(reviewPacket(missingRole),null);
});
test('missing architect tree never reaches Brian or owner review',async t=>{
 const {db,add}=setup(t);const {id}=add();
 const j=await db.work({source,id,connect:fake(async(p,r)=>r==='architect'?{text:JSON.stringify({decision:'OK',summary:'incomplete',note:'',tree:{purposeAndScope:'partial'}})}:reply(r))});
 assert.equal(j.status,'PAUSED');assert.equal(j.outputs.architect,undefined);assert.equal(j.outputs.brian,undefined);assert.equal(j.ownerReview,undefined);
 assert.throws(()=>normalizeTree({...exampleTree(),unexpected:'bad'}));
});
test('wrong review digest fails closed and cannot manufacture approval',async t=>{
 const {db,add}=setup(t);const {id}=add();
 const j=await db.work({source,id,connect:fake(async(p,r)=>r==='review:qa'?{text:JSON.stringify({decision:'OK',summary:'wrong',note:'',reviewVersion:'sha256:'+'0'.repeat(64)})}:reply(r))});
 assert.equal(j.status,'PAUSED');assert.equal(j.reviews.qa,undefined);assert.equal(j.ownerReview,undefined);assert.equal(j.ownerApproved,false);
});
test('final review objection forces a new version and all seven new reviews',async t=>{
 const {db,add}=setup(t);add();let reject=true;
 const j=await db.work({source,connect:fake(async(p,r)=>{if(r==='review:qa'&&reject){reject=false;return reply('review conflict','BLOCK');}return reply(r);})});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.round,1);assert.equal(j.reviewHistory[0].reviews.qa.decision,'BLOCK');
 assert.notEqual(j.reviewHistory[0].version,j.ownerReview.version);
 assert.ok(Object.values(j.ownerReview.reviews).every(x=>x.reviewVersion===j.ownerReview.version));
 assert.equal(j.ownerReview.implementationAuthorized,false);
});
test('solo remains draft-only and cannot create owner approval packet',async t=>{
 const {db,dir,add}=setup(t);add({mode:'solo'});
 const j=await db.work({source,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.ownerReview,null);assert.equal(latest(dir).reviewStatus,'DRAFT_ONLY');assert.equal(latest(dir).implementationAuthorized,false);
});

test('parallel peers and interrupted retries share one exact stage handoff and task contract',async t=>{
 const {db,add}=setup(t); const {id}=add();
 const inputs=new Map();
 let calls=0;
 const capture=(p,r)=>{
  const value=JSON.parse(p.split('\n').at(-1));
  if(!inputs.has(r))inputs.set(r,[]);
  inputs.get(r).push(value);return value;
 };
 const first=await db.work({source,id,connect:fake(async(p,r)=>{
  capture(p,r);
  if(r==='designer')return {text:'invalid'};
  return reply(r);
 })});
 assert.equal(first.status,'PAUSED');
 const j=await db.work({source,id,connect:fake(async(p,r)=>{
  capture(p,r);calls++;return reply(r);
 })});
 assert.equal(j.status,'PROPOSAL');
 const dev=inputs.get('developer')[0],design=inputs.get('designer');
 assert.deepEqual(dev,design[0]);assert.deepEqual(design[0],design[1]);
 assert.deepEqual(dev.priorReports.map(x=>x[0]),['researcher','architect']);
 assert.deepEqual(inputs.get('qa')[0],inputs.get('auditor')[0]);
 assert.deepEqual(inputs.get('qa')[0].priorReports.map(x=>x[0]),['researcher','architect','developer','designer']);
 assert.deepEqual(inputs.get('brian')[0].priorReports.map(x=>x[0]),['researcher','architect','developer','designer','qa','auditor','documentation']);
 assert.equal(inputs.get('developer').length,1);
 assert.equal(calls,12); // five remaining initial roles and seven final reviews
 for(const [role,items] of inputs)for(const packet of items){
  const version=role.startsWith('review:')?packet.taskContractVersion:packet.taskContract.version;
  assert.equal(version,j.taskContractVersion);
  if(!role.startsWith('review:')){
   assert.equal(packet.taskContract.content.source,source);
   assert.equal(packet.taskContract.content.task,'private task');
   assert.equal(packet.taskContract.content.jobId,id);
   assert.equal(packet.historicalNoteNotAuthority,undefined);
  }else assert.equal(packet.reviewVersion,j.ownerReview.version);
 }
 assert.ok(j.events.every(e=>e.taskContractVersion===j.taskContractVersion&&/^sha256:[a-f0-9]{64}$/.test(e.handoffVersion)));
 assert.equal(j.implementationAuthorized,false);
});
test('correction objections ordered by workflow and one task contract survives all rounds',async t=>{
 const {db,add}=setup(t);add();
 let round=0;const contracts=new Set(),feedback=[];
 const j=await db.work({source,connect:fake(async(p,r)=>{
  const packet=JSON.parse(p.split('\n').at(-1));
  if(!r.startsWith('review:')){
   contracts.add(packet.taskContract.version);
   round=packet.round;
   if(r==='researcher')feedback.push(packet.correctionObjections);
  }
  if(!round&&r==='developer'){await new Promise(resolve=>setImmediate(resolve));return reply('dev conflict','BLOCK');}
  if(!round&&r==='designer')return reply('design conflict','BLOCK');
  return reply(r);
 })});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.round,1);
 assert.equal(contracts.size,1);
 assert.deepEqual(feedback[1],[['developer','dev conflict'],['designer','design conflict']]);
 assert.equal(j.ownerReview.implementationAuthorized,false);
});
function mutateFixture(dir,id,fn){
 const sqlite=new (require('node:sqlite').DatabaseSync)(path.join(dir,'work.sqlite'));
 try{
  const job=JSON.parse(sqlite.prepare('SELECT body FROM jobs WHERE id=?').get(id).body);
  fn(job);sqlite.prepare('UPDATE jobs SET body=? WHERE id=?').run(JSON.stringify(job),id);
 }finally{sqlite.close();}
}
test('changed task contract blocks before provider connection',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 mutateFixture(dir,id,j=>{j.task+=' altered';});let calls=0;
 const j=await db.work({source,id,connect:async()=>{calls++;throw Error('must not connect');}});
 assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TASK_CONTRACT_MISMATCH');assert.equal(calls,0);assert.equal(j.ownerReview,null);
});
test('changed completed report cannot be reused after pause',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 const first=await db.work({source,id,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 mutateFixture(dir,id,j=>{j.outputs.developer.summary='manually changed';});
 let calls=0;
 const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
 assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(j.ownerReview,null);assert.equal(calls,0);
});
test('same run resumes final peer reviews without stale or duplicated review evidence',async t=>{
 const {db,add}=setup(t);const {id}=add();
 const first=await db.work({source,id,connect:fake(async(p,r)=>r==='review:architect'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 const j=await db.work({source,id,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.events.length,16);
 assert.equal(j.attempts['0-review:researcher'],1);assert.equal(j.attempts['0-review:architect'],2);
 assert.equal(Object.keys(j.ownerReview.reviews).length,7);
 assert.ok(j.events.filter(e=>e.role.startsWith('review:')).every(e=>e.handoffVersion===j.ownerReview.version));
 assert.equal(j.ownerReview.ownerApproved,false);
});

test('stale FAILED proposal handoff cannot be retried',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 const first=await db.work({source,id,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 mutateFixture(dir,id,j=>{j.events.find(e=>e.role==='designer').handoffVersion='sha256:'+'0'.repeat(64);});
 let calls=0;
 const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
 assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(calls,0);
});
test('stale interrupted proposal cannot be retried after STARTED recovery',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 const first=await db.work({source,id,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 mutateFixture(dir,id,j=>{const e=j.events.find(e=>e.role==='designer');e.state='STARTED';
  delete e.endMs;delete e.failure;e.taskContractVersion='sha256:'+'0'.repeat(64);j.status='RUNNING';});
 let calls=0;
 const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
 assert.equal(j.status,'BLOCKED');assert.equal(j.events.find(e=>e.role==='designer').state,'INTERRUPTED');
 assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(calls,0);
});
test('stale FAILED final review cannot be retried against a different candidate digest',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 const first=await db.work({source,id,connect:fake(async(p,r)=>r==='review:architect'?{text:'invalid'}:reply(r))});
 assert.equal(first.status,'PAUSED');
 mutateFixture(dir,id,j=>{j.events.find(e=>e.role==='review:architect').handoffVersion='sha256:'+'0'.repeat(64);});
 let calls=0;
 const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
 assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(j.ownerReview,null);assert.equal(calls,0);
});
test('malformed transition or attempt count mismatch fails closed before reusing group',async t=>{
 for(const mutate of [
  j=>{j.attempts['0-designer']=2;},
  j=>{const e=j.events.find(e=>e.role==='designer');e.state='INTERRUPTED';},
  j=>{const e=j.events.find(e=>e.role==='designer');e.state='DONE';},
  j=>{j.events.find(e=>e.role==='designer').endMs=-1;},
  j=>{j.events.find(e=>e.role==='designer').outputVersion='sha256:'+'1'.repeat(64);}
 ]){
  const {db,dir,add}=setup(t);const {id}=add();
  const first=await db.work({source,id,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
  assert.equal(first.status,'PAUSED');mutateFixture(dir,id,mutate);
  let calls=0;
  const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
  assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(calls,0);
 }
});
test('unknown role keys, extra attempt roles or stale owner authority flags refuse before provider',async t=>{
 for(const mutate of [
  j=>{j.outputs.unknown={decision:'OK',summary:'fake'};},
  j=>{j.reviews.unknown={decision:'OK',summary:'fake'};},
  j=>{j.attempts['0-unknown']=1;},
  j=>{j.ownerApproved=true;},j=>{j.implementationAuthorized=true;},
  j=>{j.releaseAuthorized=true;},j=>{j.ownerReview={ownerApproved:true};}
 ]){
  const {db,dir,add}=setup(t);const {id}=add();
  mutateFixture(dir,id,mutate);let calls=0;
  const j=await db.work({source,id,connect:async()=>{calls++;throw Error('must not connect');}});
  assert.equal(j.status,'BLOCKED');assert.equal(j.lastError,'TEAM_HANDOFF_MISMATCH');assert.equal(calls,0);
  assert.equal(j.ownerApproved,false);assert.equal(j.implementationAuthorized,false);assert.equal(j.releaseAuthorized,false);assert.equal(j.ownerReview,null);
 }
});

test('final readiness requires the seven recorded reviews, even after completion',async t=>{
 const {db,add}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>reply(r))});
 const {stats}=require('../v3/engine.cjs');
 assert.equal(stats(j).reviewStatus,'FIXTURE_ONLY');
 for(const change of [
  x=>{x.events=x.events.filter(e=>e.role!=='review:qa');},
  x=>{x.reviews.qa.summary='different';},
  x=>{x.events.at(-1).handoffVersion='wrong';},
  x=>{x.outputs.developer.note='different';},
  x=>{x.ownerReview=null;},
  x=>{x.ownerApproved=true;},
  x=>{x.attempts['0-review:qa']=2;},
  x=>{x.events.push({...x.events[0]});}
 ]){
  const copy=structuredClone(j);change(copy);
  const view=stats(copy);
  assert.equal(view.reviewStatus,'NOT_READY');assert.equal(view.reviewVersion,null);
  assert.equal(view.blocker,'TEAM_HANDOFF_MISMATCH');
 }
});
test('mismatched archived objection stops a resumed correction before reconnecting',async t=>{
 for(const change of [
  x=>{x.history[0].qa.summary='changed';},
  x=>{x.history=[];},
  x=>{x.feedback=[];},
  x=>{x.events.find(e=>e.round===0&&e.role==='qa').outputVersion='wrong';},
  x=>{x.attempts['0-qa']=2;}
 ]){
  const {db,dir,add}=setup(t);const {id}=add();let veto=true;
  const paused=await db.work({source,id,connect:fake(async(p,r)=>{
   if(r==='qa'&&veto){veto=false;return reply('needs evidence','BLOCK');}
   if(!veto&&r==='researcher')return {text:'unavailable'};
   return reply(r);
  })});
  assert.equal(paused.round,1);assert.equal(paused.status,'PAUSED');
  mutateFixture(dir,id,change);let connections=0;
  const result=await db.work({id,source,connect:async()=>{connections++;throw Error('do not connect');}});
  assert.equal(connections,0);assert.equal(result.status,'BLOCKED');assert.equal(result.ownerReview,null);
 }
});
test('intact archived review and proposal objections resume with seven fresh reviews',async t=>{
 const {db,add}=setup(t);const {id}=add();let round=0;
 const paused=await db.work({source,id,connect:fake(async(p,r)=>{
  if(r==='researcher')round=JSON.parse(p.split('\n').at(-1)).round;
  if(round===0&&r==='review:designer')return reply('review objection','BLOCK');
  if(round===1&&r==='developer')return reply('proposal objection','BLOCK');
  if(round===2&&r==='architect')return {text:'offline'};
  return reply(r);
 })});
 assert.equal(paused.round,2);assert.equal(paused.status,'PAUSED');
 const j=await db.work({source,id,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.status,'PROPOSAL');assert.equal(Object.keys(j.ownerReview.reviews).length,7);
 assert.equal(require('../v3/engine.cjs').stats(j).reviewStatus,'FIXTURE_ONLY');
});
test('overlapping attempts separate elapsed activity from aggregate time and idle gaps',()=>{
 const {stats}=require('../v3/engine.cjs');
 const events=[[10,20],[12,15],[14,22],[22,24],[30,36],[31,31]].map(([startMs,endMs],i)=>
  ({role:'qa',round:0,startMs,endMs,state:i===2?'FAILED':'DONE',tokens:2}));
 const base={mode:'team',round:0,workflowVersion:'program-tree-v3',events,outputs:{},reviews:{}};
 const view=stats(base);
 assert.equal(view.recordedMs,29);assert.equal(view.tokens,12);
 assert.deepEqual(view.timing,{activeMs:20,overlapMs:9,peakConcurrent:3,finished:6,failed:1,interrupted:0,open:0});
 events.push({role:'qa',round:0,state:'INTERRUPTED',startMs:50,tokens:null},
  {role:'qa',round:0,state:'STARTED',startMs:60,tokens:null});
 const next=stats(base);assert.equal(next.timing.activeMs,20);assert.equal(next.timing.open,1);
 assert.equal(next.timing.interrupted,1);assert.equal(next.tokens,null);
});
test('missing or invalid usage cannot become a numeric total or string',()=>{
 const {stats}=require('../v3/engine.cjs');
 const base={mode:'team',round:0,workflowVersion:'program-tree-v3',outputs:{},reviews:{}};
 const e={role:'qa',round:0,startMs:1,endMs:2,state:'DONE'};
 for(const tokens of [undefined,'3',-1,0.5,NaN,Number.MAX_SAFE_INTEGER]){
  assert.equal(stats({...base,events:[{...e,tokens},{...e,tokens:1}]}).tokens,null);
 }
 assert.equal(stats({...base,events:[{...e,tokens:0}]}).tokens,0);
 for(const bad of [{...e,endMs:0},{...e,startMs:-1},{...e,endMs:'2'}]){
  assert.equal(stats({...base,events:[bad]}).timing,null);
 }
});
test('archived final reviewer disagreement cannot be changed or skipped on resume',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();let veto=true;
 const paused=await db.work({source,id,connect:fake(async(p,r)=>{
  if(veto&&r==='review:qa'){veto=false;return reply('missing case','BLOCK');}
  if(!veto&&r==='researcher')return {text:'offline'};
  return reply(r);
 })});
 assert.equal(paused.status,'PAUSED');assert.equal(paused.round,1);
 mutateFixture(dir,id,x=>{delete x.reviewHistory[0].reviews.auditor;});
 let connections=0;
 const result=await db.work({source,id,connect:async()=>{connections++;throw Error('unexpected');}});
 assert.equal(connections,0);assert.equal(result.lastError,'TEAM_HANDOFF_MISMATCH');
});
test('usage summary omits prompts and does not turn an empty run into measured tokens',()=>{
 const {stats}=require('../v3/engine.cjs');
 const j={mode:'team',round:0,workflowVersion:'program-tree-v3',outputs:{},reviews:{},events:[],task:'do-not-display'};
 const v=stats(j);assert.equal(v.tokens,null);assert.equal(v.timing.finished,0);
 assert.equal(v.timing.peakConcurrent,0);assert.equal(JSON.stringify(v).includes(j.task),false);
});

test('active duplicates share one job across connections and queued urgency can only improve',async t=>{
 const {db,dir,add}=setup(t);
 const other=open(dir);t.after(()=>other.close());
 const a=add({priority:3});
 add({task:'another task',priority:1});
 const again=other.enqueue({model:'fixture',task:'private task',priority:0,source});
 assert.equal(again.id,a.id);
 assert.equal(add({priority:2}).priority,0);
 assert.equal(db.all().length,2);
 let n=0;
 const j=await db.work({source,connect:fake(async(p,r)=>{
  if(!n++)assert.equal(add().id,a.id);
  return reply(r);
 })});
 assert.equal(j.id,a.id);assert.equal(j.status,'PROPOSAL');assert.equal(n,15);
 assert.notEqual(add().id,a.id);
});
test('different requests and deliberate reruns remain independent',t=>{
 const {db,add}=setup(t);
 const ids=[{}, {scope:'other'}, {task:'private task '}, {model:'another'}, {source:'2'.repeat(40)},
   {mode:'solo'}, {independent:true}, {independent:true}].map(opts=>add(opts).id);
 assert.equal(new Set(ids).size,8);assert.equal(db.all().length,8);
 assert.throws(()=>add({independent:'yes'}));
});
test('paused duplicate preserves successful peers and retry counters, then resumes exactly once',async t=>{
 const {db,add}=setup(t);const {id}=add();
 const paused=await db.work({id,source,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(paused.status,'PAUSED');
 const same=add();assert.equal(same.id,id);assert.equal(same.status,'PAUSED');
 assert.equal(same.attempts['0-designer'],1);
 assert.equal(await db.work({source,connect}),null);
 const resumed=await db.work({id,source,connect:fake(async(p,r)=>reply(r))});
 assert.equal(resumed.status,'PROPOSAL');assert.equal(resumed.events.length,16);
 assert.equal(resumed.attempts['0-developer'],1);assert.equal(resumed.attempts['0-designer'],2);
});
test('the first veto closes only after all peers finish, then a corrected proposal gets seven fresh reviews',async t=>{
 for(const [role,count] of [['researcher',1],['architect',2],['developer',4],['designer',4],['qa',6],['auditor',6],['documentation',7],['brian',8]]){
  const {db,dir,add}=setup(t);add();let once=true;
  const j=await db.work({source,connect:fake(async(p,r)=>{
   if(r===role&&once){once=false;return reply('correct this','BLOCK');}
   return reply(r);
  })});
  assert.equal(j.status,'PROPOSAL');assert.equal(j.round,1);
  assert.equal(j.events.filter(e=>e.round===0).length,count,role);
  assert.equal(j.events.length,count+15);
  assert.equal(Object.keys(j.history[0]).length,count);
  assert.equal(j.history[0][role].decision,'BLOCK');
  assert.deepEqual(j.feedback,[[role,'correct this']]);
  assert.equal(Object.keys(j.ownerReview.reviews).length,7);
  assert.equal(latest(dir).reviewStatus,'FIXTURE_ONLY');
 }
});
test('persistent research objection cannot trigger downstream work, approval or further retries',async t=>{
 const {db,add}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>reply(r,r==='researcher'?'BLOCK':'OK'))});
 assert.equal(j.status,'BLOCKED');assert.equal(j.round,2);assert.equal(j.events.length,3);
 assert.ok(j.events.every(e=>e.role==='researcher'));assert.equal(j.ownerReview,null);
 assert.equal(j.implementationAuthorized,false);assert.equal(j.releaseAuthorized,false);
});
test('a partial correction archive must include the whole blocking stage',async t=>{
 for(const damage of [j=>{delete j.history[0].designer;},j=>{delete j.history[0].researcher;},
  j=>{j.history[0].qa={decision:'OK',summary:'invalid',note:''};},
  j=>{j.attempts['0-qa']=1;},j=>{j.history[0].developer.decision='OK';}]){
  const {db,dir,add}=setup(t);const {id}=add();let veto=false;
  const paused=await db.work({id,source,connect:fake(async(p,r)=>{
   if(r==='developer'){veto=true;return reply('fix this','BLOCK');}
   if(veto&&r==='researcher')return {text:'offline'};
   return reply(r);
  })});
  assert.equal(paused.status,'PAUSED');assert.equal(Object.keys(paused.history[0]).length,4);
  mutateFixture(dir,id,damage);let calls=0;
  const bad=await db.work({id,source,connect:async()=>{calls++;throw Error('unexpected');}});
  assert.equal(calls,0);assert.equal(bad.status,'BLOCKED');assert.equal(bad.ownerReview,null);
 }
});
test('a free review slot starts the next reviewer while a slower peer is still running',async t=>{
 const {db,add}=setup(t);add();
 let release;const hold=new Promise(resolve=>{release=resolve;});
 const started=[];let active=0,peak=0;
 const work=db.work({source,connect:fake(async(p,r)=>{
  if(!r.startsWith('review:'))return reply(r);
  started.push(r);active++;peak=Math.max(active,peak);
  if(r==='review:researcher')await hold;
  active--;return reply(r);
 })});
 await new Promise(resolve=>setImmediate(resolve));
 const beforeRelease=started.length;release();
 const j=await work;
 assert.equal(beforeRelease,7);assert.equal(started.length,7);assert.equal(new Set(started).size,7);
 assert.ok(peak<=3);assert.equal(j.status,'PROPOSAL');
});
test('review failure waits for in-flight peers and resumes only outstanding reviews',async t=>{
 const {db,add}=setup(t);const {id}=add();let inFlight=0;
 const first=await db.work({source,connect:fake(async(p,r)=>{
  if(r==='review:researcher')return {text:'invalid'};
  if(r.startsWith('review:')){inFlight++;await new Promise(resolve=>setImmediate(resolve));inFlight--;}
  return reply(r);
 })});
 assert.equal(first.status,'PAUSED');assert.equal(inFlight,0);
 assert.equal(Object.keys(first.reviews).length,2);
 const j=await db.work({id,source,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.status,'PROPOSAL');assert.equal(Object.keys(j.ownerReview.reviews).length,7);
 assert.equal(j.events.length,16);assert.equal(j.attempts['0-review:researcher'],2);
 assert.equal(j.attempts['0-review:architect'],1);
});
test('a stale later review stops the entire pool before pending work is dispatched',async t=>{
 const {db,add,dir}=setup(t);const {id}=add();
 await db.work({source,id,connect:fake(async(p,r)=>r==='review:documentation'?{text:'invalid'}:reply(r))});
 mutateFixture(dir,id,x=>{
  x.events=x.events.filter(e=>e.role!=='review:researcher');
  delete x.attempts['0-review:researcher'];delete x.reviews.researcher;
  x.events.find(e=>e.role==='review:documentation').handoffVersion='wrong';
 });
 let calls=0;
 const j=await db.work({source,id,connect:fake(async(p,r)=>{calls++;return reply(r);})});
 assert.equal(j.status,'BLOCKED');assert.equal(calls,0);
});
test('legacy full-round objections remain resumable as originally recorded',async t=>{
 const {db,dir,add}=setup(t);const {id}=add();
 mutateFixture(dir,id,j=>{
  delete j.dispatchPolicy;delete j.independent;
  const legacy={schema:'brain-team-task-contract-v1',jobId:j.id,task:j.task,source:j.source,
    scope:j.scope,workflowVersion:j.workflowVersion,mode:j.mode};
  j.taskContractVersion='sha256:'+require('node:crypto').createHash('sha256').update(JSON.stringify(legacy)).digest('hex');
 });
 let veto=true;
 const first=await db.work({id,source,connect:fake(async(p,r)=>{
  if(r==='researcher'&&veto){veto=false;return reply('need clarification','BLOCK');}
  if(r==='researcher')return {text:'offline'};
  return reply(r);
 })});
 assert.equal(first.status,'PAUSED');assert.equal(Object.keys(first.history[0]).length,8);
 const next=await db.work({id,source,connect:fake(async(p,r)=>reply(r))});
 assert.equal(next.status,'PROPOSAL');assert.equal(latest(dir).reviewStatus,'FIXTURE_ONLY');
});
test('changed dispatch policy or model does not reuse a job with a different contract',async t=>{
 for(const damage of [x=>{x.dispatchPolicy='unrecognized';},x=>{delete x.dispatchPolicy;},
  x=>{x.model='changed';},x=>{x.independent=true;}]){
  const {db,dir,add}=setup(t);const {id}=add();mutateFixture(dir,id,damage);let calls=0;
  const j=await db.work({source,id,connect:async()=>{calls++;throw Error('unexpected');}});
  assert.equal(j.status,'BLOCKED');assert.equal(calls,0);assert.equal(j.ownerReview,null);
 }
});
test('duplicate admission rolls back on corrupt evidence and does not leave a write lock',t=>{
 const {dir,add,db}=setup(t);const {id}=add();mutateFixture(dir,id,x=>{x.ownerApproved=true;});
 assert.throws(()=>add(),/Invalid active job evidence/);
 const other=add({task:'separate valid job'});assert.notEqual(other.id,id);
 assert.equal(db.all().length,2);
});
test('final objections are independent even when one reviewer disagrees immediately',async t=>{
 const {db,add}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>reply(r,r==='review:researcher'?'BLOCK':'OK'))});
 assert.equal(j.status,'BLOCKED');assert.equal(j.ownerReview,null);
 for(let round=0;round<=2;round++){
  const reviews=j.events.filter(e=>e.round===round&&e.role.startsWith('review:'));
  assert.equal(reviews.length,7);assert.equal(new Set(reviews.map(e=>e.role)).size,7);
  assert.equal(new Set(reviews.map(e=>e.handoffVersion)).size,1);
 }
});
test('two blocked peers are both heard and corrections retain their original workflow order',async t=>{
 const {db,add,dir}=setup(t);add();
 const j=await db.work({source,connect:fake(async(p,r)=>{
  if(!r.startsWith('review:')&&JSON.parse(p.split('\n').at(-1)).round===0){
   if(r==='qa'){await new Promise(resolve=>setImmediate(resolve));return reply('qa issue','BLOCK');}
   if(r==='auditor')return reply('audit issue','BLOCK');
  }
  return reply(r);
 })});
 assert.deepEqual(j.feedback,[['qa','qa issue'],['auditor','audit issue']]);
 assert.equal(j.events.length,21);assert.equal(j.status,'PROPOSAL');
 assert.equal(latest(dir).roleHistory.roles.find(r=>r.role==='brian').recorded.length,1);
});
test('measure real calls for six isolated workloads',async t=>{
 for(let trial=0;trial<3;trial++){
  const counts=[];
  for(const [caseName,reject,repeat,times] of [
   ['normal',null,0,1],['duplicate',null,0,2],['research-once','researcher',1,1],
   ['design-once','designer',1,1],['audit-persistent','auditor',3,1],['final-once','review:qa',1,1]
  ]){
   const {db,add}=setup(t);
   for(let i=0;i<times;i++)add();
   let calls=0,vetoes=0,finals=0,completed=[];
   const respond=fake(async(p,r)=>{
    calls++;if(r.startsWith('review:'))finals++;
    return reply(r,r===reject&&vetoes++<repeat?'BLOCK':'OK');
   });
   let j;while((j=await db.work({source,connect:respond}))){
    completed.push(j.status);
    if(j.status==='PROPOSAL')assert.equal(Object.keys(j.ownerReview.reviews).length,7);
    else assert.equal(j.status,'BLOCKED');
    assert.equal(j.implementationAuthorized,false);
   }
   assert.deepEqual(completed,[caseName==='audit-persistent'?'BLOCKED':'PROPOSAL']);
   assert.equal(finals,caseName==='audit-persistent'?0:caseName==='final-once'?14:7);
   counts.push(calls);
  }
  assert.deepEqual(counts,[15,15,16,19,18,30]);
 }
});

test('history prefilter preserves same-contract evidence without parsing unrelated terminal bodies',async t=>{
 const {db,add}=setup(t);
 const prior=add({scope:'target'});await db.work({source,id:prior.id,connect:fake(async(p,r)=>reply(r))});
 const foreign=new Set();
 for(let i=0;i<12;i++){
  const j=add({scope:'other',mode:'solo',independent:true,task:'unrelated archive '+i});
  await db.work({source,id:j.id,connect:fake(async(p,r)=>reply(r))});foreign.add(j.id);
 }
 let reads=0;
 const original=JSON.parse;
 JSON.parse=function(text,...args){
  const value=original(text,...args);
  if(value&&foreign.has(value.id))reads++;
  return value;
 };
 try{
  const q=add({scope:'target'});
  const j=await db.work({source,id:q.id,connect:fake(async(p,r)=>reply(r))});
  assert.equal(j.status,'PROPOSAL');assert.equal(j.memory.qa,'note-qa');
  assert.equal(j.events.filter(e=>e.role.startsWith('review:')).length,7);
  assert.equal(j.ownerApproved,false);t.diagnostic('Unrelated terminal journal bodies parsed: '+reads);
  assert.equal(reads,0);
 }finally{JSON.parse=original;}
});

test('resuming pinned memory never rereads a completed historical job',async t=>{
 const {db,add}=setup(t);
 const prior=add({scope:'target'});await db.work({source,id:prior.id,connect:fake(async(p,r)=>reply(r))});
 const q=add({scope:'target'});const paused=await db.work({source,id:q.id,connect:fake(async(p,r)=>r==='designer'?{text:'invalid'}:reply(r))});
 assert.equal(paused.status,'PAUSED');assert.equal(paused.memory.qa,'note-qa');
 let reads=0;const original=JSON.parse;
 JSON.parse=function(text,...args){const value=original(text,...args);if(value?.id===prior.id)reads++;return value;};
 try{
  const j=await db.work({source,id:q.id,connect:fake(async(p,r)=>reply(r))});
  assert.equal(j.status,'PROPOSAL');assert.deepEqual(j.memory,paused.memory);
  assert.equal(j.attempts['0-developer'],1);assert.equal(j.attempts['0-designer'],2);
  assert.equal(j.events.filter(e=>e.role.startsWith('review:')).length,7);
  t.diagnostic('Completed historical bodies parsed on resume: '+reads);assert.equal(reads,0);
 }finally{JSON.parse=original;}
});

test('filtered history preserves stable ties and excludes a newer different provider identity',async t=>{
 const {db,dir,add}=setup(t);
 async function complete(tag,alternate=false){
  const q=add({scope:'target',priority:2});
  const base=fake(async(p,r)=>reply(tag+'-'+r));
  const route=alternate?async()=>({...await base(),identity:'other-provider'}):base;
  const j=await db.work({source,id:q.id,connect:route});
  assert.equal(j.status,'PROPOSAL');return j;
 }
 const first=await complete('first');
 const second=await complete('second');
 const incompatible=await complete('other',true);
 // The legacy stable sort prefers the first SQL row when updated ties.
 mutateFixture(dir,first.id,j=>{j.created=100;j.updated=200;});
 mutateFixture(dir,second.id,j=>{j.created=100;j.updated=200;});
 mutateFixture(dir,incompatible.id,j=>{j.created=100;j.updated=300;});
 const q=add({scope:'target',priority:2});
 const j=await db.work({source,id:q.id,connect:fake(async(p,r)=>reply(r))});
 assert.equal(j.status,'PROPOSAL');assert.equal(j.memory.qa,'note-first-qa');
 assert.equal(j.events.filter(e=>e.role.startsWith('review:')).length,7);
 assert.equal(j.ownerApproved,false);
});
