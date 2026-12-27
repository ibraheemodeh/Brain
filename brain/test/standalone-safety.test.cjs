'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
function temp(t){const d=fs.mkdtempSync(path.join(os.tmpdir(),'standalone-guard-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;}
function trap(t){
 const d=temp(t),f=path.join(d,'trap.cjs'),marker=path.join(d,'unexpected');
 fs.writeFileSync(f,`const fs=require('node:fs'),cp=require('node:child_process');
 const mark=()=>{fs.writeFileSync(${JSON.stringify(marker)},'UNEXPECTED');throw Error('SIDE_EFFECT_TRAP');};
 global.fetch=mark; for(const k of ['execFileSync','spawnSync','spawn','exec','execFile'])cp[k]=mark;
 global.setInterval=mark;`);
 return {f,marker,d};
}
const cmds=[
 ['agent.cjs','--mode','local','--model','dummy','--data','/tmp/unused-guard-test'],
 ['agent.cjs','--mode','fixture','--data','/tmp/unused-guard-test','--watch'],
 ['brain-cycle.cjs','--mode','fixture','--issue','synthetic issue','--target','brain/adapters/github-evidence.cjs','--out','/tmp/unused-guard-test.json'],
 ['local-brain.cjs','--model','dummy','--issue','synthetic issue','--target','brain/adapters/github-evidence.cjs','--out','/tmp/unused-guard-test.json'],
 ['watch.cjs','--hourly'],['watch.cjs','--once'],['scout.cjs'],['proposals.cjs'],
 ['operations.cjs','monitor'],['free-ai-check.cjs'],['owner-reference-audit.cjs'],
 ['owner-preflight.cjs','--game','7'],['owner-revision3-gate.cjs'],['owner-revision4-gate.cjs'],
 ['approved-ui-audit.cjs'],['game-evidence-audit.cjs'],['team.cjs','next'],['team.cjs','add','fixture','test'],
 ['team.cjs','list'],['repair-lab.cjs','--source-sha','a'.repeat(40),'--fixture'],
 ['sandbox-evaluate.cjs','--source-sha','a'.repeat(40),'--self-test'],
 ['sandbox-evaluate.cjs','--source-sha','a'.repeat(40),'--candidate','/candidate.json']
];
test('all direct historical network, scheduler, worker, git and patch CLI routes deny before side effect, even with fake env enable',t=>{
 const {f,marker}=trap(t);
 for(const [name,...args] of cmds){
  const r=spawnSync(process.execPath,['--require',f,path.join(root,'brain/bin',name),...args],
   {cwd:root,env:{...process.env,NODE_TEST_CONTEXT:'child-v8',BRIAN_ENABLE_LIVE:'true',GITHUB_TOKEN:'fake-not-a-credential'},encoding:'utf8',timeout:5000});
  assert.notEqual(r.status,0,name);assert.equal(r.signal,null,name);assert.equal(r.error,undefined,name);
  assert.equal(fs.existsSync(marker),false,name);assert.doesNotMatch(r.stderr,/SIDE_EFFECT_TRAP|fake-not-a-credential/,name);
 }
});
test('programmatic imports in ordinary process refuse injected callbacks, including forged fixture kind and arbitrary applyCandidate root',t=>{
 const d=temp(t),target=path.join(d,'brain/adapters/github-evidence.cjs');fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,"'use strict';\n");
 const source=`const assert=require('node:assert/strict');
 const deny=/STANDALONE_LEGACY_EXECUTION_DISABLED/;
 let calls=0;const cb=()=>{calls++;throw Error('unexpected callback')};
 const sha='a'.repeat(40);const candidate=require('./brain/core/sandbox-evaluate.cjs').selfTestCandidate(sha);
 (async()=>{
 await assert.rejects(require('./brain/adapters/github-live.cjs').auditGithub({fetchImpl:cb}),deny);
 await assert.rejects(require('./brain/adapters/local-registry.cjs').registry(cb),deny);
 assert.throws(()=>require('./brain/adapters/ollama-local.cjs').createLocalModel({model:'dummy',fetchImpl:cb}),deny);
 await assert.rejects(require('./brain/v3/provider.cjs').connect('dummy',cb),deny);
 assert.throws(()=>require('./brain/bin/owner-github-reader.cjs').reader(cb,'','test'),deny);
 assert.throws(()=>require('./brain/core/monitor-loop.cjs').createMonitor({audit:cb}),deny);
 await assert.rejects(require('./brain/core/local-brain.cjs').generateLocalCandidate({provider:{kind:'local-ollama',generate:cb}}),deny);
 await assert.rejects(require('./brain/core/decision-cycle.cjs').runDecisionCycle({provider:{generate:cb},evaluateInDocker:cb}),deny);
 await assert.rejects(require('./brain/core/agent-runner.cjs').runAgentOnce({readSource:cb}),deny);
 await assert.rejects(require('./brain/bin/agent.cjs').runIteration({}, {snapshot:cb}),deny);
 await assert.rejects(require('./brain/bin/operations.cjs').execute(['monitor'],{audit:cb,memory:{}}),deny);
 await assert.rejects(require('./brain/bin/proposals.cjs').main([],{auditGithub:cb}),deny);
 await assert.rejects(require('./brain/bin/owner-preflight.cjs').main(['--game','1'],{verify:cb}),deny);
 assert.throws(()=>require('./brain/core/experiment-gate.cjs').applyCandidate(candidate,process.argv[1],sha),deny);
 assert.throws(()=>require('./brain/core/sandbox-evaluate.cjs').evaluate({root:process.argv[1],sourceSha:sha,candidate,execute:cb}),deny);
 assert.throws(()=>require('./brain/adapters/docker-candidate.cjs').evaluateInDocker({repoRoot:process.argv[1],sourceSha:sha,candidate,run:cb,snapshot:cb}),deny);
 await assert.rejects(require('./brain/core/repair-pipeline.cjs').runFixture({root:process.argv[1],sourceSha:sha,provider:{kind:'fixture',generate:cb},evaluator:cb}),deny);
 assert.equal(calls,0);console.log('PROGRAMMATIC_DENY_PASS');
 })().catch(e=>{console.error(e);process.exit(1);});`;
 const r=spawnSync(process.execPath,['-e',source,d],{cwd:root,env:{...process.env,NODE_TEST_CONTEXT:'child-v8'},encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/PROGRAMMATIC_DENY_PASS/);
 assert.equal(fs.readFileSync(target,'utf8'),"'use strict';\n");
});
test('ordinary process permits only built-in SQLite fixture, no injected callback or nonfixture queue',t=>{
 const d=temp(t);
 const identity={repository:'ibraheemodeh/Brain',branch:'main',activeImport:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095'};
 fs.mkdirSync(path.join(d,'projects/fixture-guard'),{recursive:true});fs.mkdirSync(path.join(d,'jobs'));
 fs.writeFileSync(path.join(d,'.brain-offline-sandbox.json'),JSON.stringify({schema:'brain-offline-sandbox-v1',purpose:'synthetic-local-review-only',identity,projects:[{id:'fixture-guard',relativePath:'projects/fixture-guard',kind:'synthetic-unlocked'}]}));
 const script=`const assert=require('node:assert/strict'),{open}=require('./brain/v3/engine.cjs'),{connect}=require('./brain/v3/provider.cjs');
 const deny=/STANDALONE_LEGACY_EXECUTION_DISABLED/;assert.throws(()=>open(),deny);
 const root=process.argv[1],path=require('node:path'),fs=require('node:fs');
 const registry=JSON.parse(fs.readFileSync(path.join(root,'.brain-offline-sandbox.json')));
 assert.throws(()=>open(root),deny);
 const scope=require('./brain/core/offline-workspace.cjs').workspaceReview(root,'scope',{identity:{...registry.identity,targetProjectId:'fixture-guard'}});
 assert.equal(scope.ok,true);
 const db=open(path.join(root,'jobs')),source=registry.identity.activeImport;let calls=0;
 (async()=>{try{
 assert.throws(()=>db.enqueue({source,task:'synthetic task',scope:'brain',model:'real'}),deny);
 assert.throws(()=>db.enqueue({source,task:'unbound fixture task',scope:'brain',model:'fixture'}),deny);
 const j=db.enqueue({source,task:scope.taskPrefix+'synthetic task',scope:'brain',model:'fixture'});
 await assert.rejects(db.work({id:j.id,source,connect:()=>{calls++;throw Error('unexpected')}}),deny);
 assert.equal(db.get(j.id).status,'QUEUED');assert.equal(calls,0);
 const out=await db.work({id:j.id,source,connect});assert.equal(out.status,'PROPOSAL');
 assert.equal(out.ownerReview.status,'FIXTURE_ONLY');assert.equal(out.ownerApproved,false);
 console.log('FIXTURE_ONLY_PASS');
 }finally{db.close();}})().catch(e=>{console.error(e);process.exit(1);});`;
 const r=spawnSync(process.execPath,['-e',script,d],{cwd:root,env:{...process.env,NODE_TEST_CONTEXT:'child-v8'},encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/FIXTURE_ONLY_PASS/);
});
test('normal dashboard live routes refuse before callback while local overview and pin-only remain available',t=>{
 const {f,marker}=trap(t);
 const script=`const assert=require('node:assert/strict'),{apiResponse}=require('./brain/bin/dashboard-api.cjs');let calls=0;
 const cb=()=>{calls++;throw Error('unexpected callback')};
 const req=url=>({url,method:'GET',headers:{host:'localhost:8765'}});
 (async()=>{for(const uri of ['/api/model','/api/github','/api/owner-uat','/api/worker','/api/overview']){
 let status;const response={setHeader(){},writeHead(s){status=s},end(data){JSON.parse(data)}};
 await apiResponse(req(uri),response,{probe:cb,audit:cb,ownerGate:cb,gameGate:cb});
 assert.equal(status,uri==='/api/overview'||uri==='/api/worker'?200:503);
 }assert.equal(calls,0);console.log('LOCAL_DASHBOARD_PASS');})().catch(e=>{console.error(e);process.exit(1);});`;
 const r=spawnSync(process.execPath,['--require',f,'-e',script],{cwd:root,env:process.env,encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/LOCAL_DASHBOARD_PASS/);assert.equal(fs.existsSync(marker),false);
 for(const args of [['brain/bin/brain.cjs','check'],['brain/bin/tasks.cjs','check'],['brain/bin/owner-reference-audit.cjs','--pin-only'],['brain/bin/operations.cjs','overview']]){
  const q=spawnSync(process.execPath,['--require',f,...args],{cwd:root,env:process.env,encoding:'utf8'});
  assert.equal(q.status,0,q.stderr);assert.equal(fs.existsSync(marker),false);
 }
});
