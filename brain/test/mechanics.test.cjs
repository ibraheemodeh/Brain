'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
const {digest,studio}=require('../v8/studio.cjs');
const {mechanics,presentMechanics}=require('../v8/mechanics.cjs');
const {journey}=require('../v8/journey.cjs');
const {fixture,replay,panels,picture}=require('./fixtures/mechanics-study.cjs');
const codes=r=>r.blockers.map(b=>b.issue);
test('old form lane cannot accept a new concept ID or model an intended losing terminal as a success-only flow',()=>{
  const {x,p}=fixture();const form=require('../v8/field-exam.cjs').project(0);form.discovery.choice=x.chosen;
  assert.ok(codes(studio(form)).includes('INVALID_CHOICE'));
  const c=p.concepts[0],d=x.concepts[0];
  const r=journey({states:c.states.map(s=>s.id),start:c.start,goals:['full'],spec:c.spec,forbidden:c.forbidden,
    candidate:d.candidate,traces:d.traces.map(t=>t.map(e=>[e.action,e.state]))});
  assert.ok(r.architect.issues.includes('NO_PATH_TO_GOAL'));
});
test('new path returns a winning versus losing shared-input witness and traced intentional loss; no authority',async()=>{
  const {x,p}=fixture(),r=mechanics(x,p);assert.deepEqual(r.blockers,[]);assert.equal(r.status,'CHECKS_ONLY');
  assert.deepEqual(r.distinction,{actions:['read','crank'],first:'win',second:'loss'});
  assert.deepEqual(r.analyses[1].terminalWitnesses.dry,['read','crank']);
  assert.equal(Object.keys(r.handoffs).length,8);
  assert.equal((await presentMechanics(x,p)).status,'NEEDS_EVIDENCE');
  assert.equal(r.ownerApproved||r.executionAuthority||r.modelUsed||r.originalityVerified,false);
});
test('extra long successful path bypassing the required interaction is blocked with shortest concrete witness',()=>{
  const {x,p}=fixture(),c=p.concepts[0],d=x.concepts[0];
  c.states.push({id:'hidden',score:1,budget:1});c.spec.push(['wharf','divert','hidden'],['hidden','crank','full']);
  d.candidate=structuredClone(c.spec);d.traces.push(replay(c,[['divert','hidden'],['crank','full']]));
  x.policyDigest=digest(p);panels(x,p);const r=mechanics(x,p);
  assert.ok(codes(r).includes('WIN_WITHOUT_REQUIRED_MILESTONE'));assert.deepEqual(r.analyses[0].bypass,['divert','crank']);
});
test('a numeric-looking loss with remaining budget remains a dead end, not an intentional terminal',()=>{
  const {x,p}=fixture();p.concepts[0].states.find(s=>s.id==='dry').budget=1;
  p.concepts[0].states.push({id:'genuineLoss',score:0,budget:0});
  p.concepts[0].spec.push(['gauged','read','genuineLoss']);x.policyDigest=digest(p);
  assert.ok(codes(mechanics(x,p)).includes('NO_PATH_TO_GOAL'));
});
test('unexpected resource observations and missing terminal replays block even if candidate edges match',()=>{
  const {x,p}=fixture();x.concepts[1].traces[1][1].budget=1;
  const c=codes(mechanics(x,p));assert.ok(c.includes('OBSERVATION_MISMATCH'));assert.ok(c.includes('MISSING_TERMINAL_WITNESS'));
});
test('cosmetic swaps of button labels, pictures or state IDs cannot prove a distinct design',()=>{
  const {x,p}=fixture(),c=p.concepts[1];
  c.states=c.states.filter(s=>s.id!=='primed');c.spec=[['wharf','read','gauged'],['gauged','crank','dry'],['gauged','divert','full']];
  x.concepts[1].candidate=structuredClone(c.spec);x.concepts[1].traces[2]=replay(c,[['read','gauged'],['divert','full']]);
  c.states.find(s=>s.id==='gauged').id='tideKnown';for(const edge of c.spec) for(let i=0;i<edge.length;i++) if(edge[i]==='gauged')edge[i]='tideKnown';
  c.events[0].to='tideKnown';x.concepts[1].candidate=structuredClone(c.spec);
  for(const tr of x.concepts[1].traces)for(const obs of tr)if(obs.state==='gauged')obs.state='tideKnown';
  x.policyDigest=digest(p);panels(x,p);const r=mechanics(x,p);
  assert.ok(r.distinction);assert.ok(codes(r).includes('EQUIVALENT_CHOICE_STRUCTURE'));
});
test('false predictions, noncomparable predictions and superficial copied design records are rejected',()=>{
  const {x,p}=fixture();x.concepts[1].prediction={actions:['read','divert'],outcome:'win'};
  x.concepts[1].tradeoff=x.concepts[0].tradeoff;const c=codes(mechanics(x,p));
  for(const issue of ['PREDICTION_NOT_WITNESSED','MISSING_MATCHED_HYPOTHESIS','COPIED_CONCEPT_RECORD'])assert.ok(c.includes(issue));
});
test('candidate-only state changes, loss reclassification or forged approval cannot replace frozen policy',()=>{
  const {x,p}=fixture();x.concepts[1].candidate[1][2]='full';assert.ok(codes(mechanics(x,p)).includes('WRONG_DESTINATION'));
  p.winScore=1;assert.ok(codes(mechanics(x,p)).includes('BRIEF_MISMATCH'));
  assert.throws(()=>mechanics({...x,ownerApproved:true},p));
});
test('a single missing source, copied publisher, changed source or stale specialist vote holds handoff',()=>{
  const {x,p}=fixture();x.sources[0].publisher=x.sources[1].publisher;x.sources[0].quote='Absent quotation';x.concepts[0].evidence.pop();
  const c=codes(mechanics(x,p));for(const issue of ['UNSUPPORTED_SOURCE','INSUFFICIENT_COMPARISON','STALE_REVIEW'])assert.ok(c.includes(issue));
  const y=fixture();y.x.reviews[2].decision='BLOCK';assert.ok(codes(mechanics(y.x,y.p)).includes('OPEN_OBJECTION'));
});
test('wrong screenshot or no supplied bytes do not count as reviewed artwork',async()=>{
  const {x,p}=fixture();const none=await presentMechanics(x,p);assert.equal(none.status,'NEEDS_EVIDENCE');
  await assert.rejects(presentMechanics(x,p,join(__dirname,'../v8/desktop.png')),/Wrong design image/);
});
test('legacy form study still accepts its existing unmodified review schema',()=>{const trial=require('../v8/field-exam.cjs').project(0);
  assert.equal(studio(trial).status,'BLOCKED');assert.equal(Object.hasOwn(studio(trial),'handoffs'),false);});
test('actual CLI pins independent policy and decoded fixture bytes, without approving their content',async(t)=>{
  const fs=require('node:fs'),dir=fs.mkdtempSync(join(require('node:os').tmpdir(),'mechanics-study-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const {p,x}=fixture(),file=join(dir,'policy.json');fs.writeFileSync(file,JSON.stringify(p));
  const cli=(params,env)=>spawnSync(process.execPath,[join(__dirname,'../v8/cli.cjs'),'mechanics',...params],
    {input:JSON.stringify(x),encoding:'utf8',env:{...process.env,BRIAN_MECHANICS_POLICY:env}});
  assert.equal(cli([],'').status,1);
  const blank=cli([],file);assert.equal(blank.status,2);assert.equal(JSON.parse(blank.stdout).status,'NEEDS_EVIDENCE');
  const shown=cli([picture],file);let decoder;try{decoder=require.resolve('pngjs');}catch{}
  if(!decoder){assert.equal(shown.status,1);return;} // Same safe refusal on an offline installation without optional decoder.
  assert.equal(shown.status,0);const result=JSON.parse(shown.stdout);
  assert.equal(result.status,'WAITING_FOR_OWNER');assert.equal(result.image.contentApproved,false);assert.equal(result.ownerApproved,false);
});

test('pre-review packets share one owner goal but no candidate, answer key or copied concept',()=>{
  const {concepts,...owner}=fixture().p, {brief}=require('../v8/mechanics-brief.cjs');
  const roles=['researcher','architect','designer','developer','qa','auditor','documentation','brian'];
  const out=roles.map(r=>brief(owner,r));assert.equal(new Set(out.map(r=>r.briefDigest)).size,1);
  assert.equal(new Set(out.map(r=>r.assignment.produce)).size,8);
  for(const row of out){assert.deepEqual(row.brief,owner);assert.equal(row.modelInvoked,false);assert.equal(row.executionAuthority,false);}
  assert.match(out[4].assignment.upstream,/not the developer table/);
  assert.throws(()=>brief({...owner,candidate:concepts},'qa'));assert.throws(()=>brief(owner,'toString'));
  const run=spawnSync(process.execPath,[join(__dirname,'../v8/cli.cjs'),'mechanics-brief','designer'],{input:JSON.stringify(owner),encoding:'utf8'});
  assert.equal(run.status,0);assert.equal(JSON.parse(run.stdout).role,'designer');
});

test('source aliases with different metadata but reused normalized locator are rejected',()=>{
  const {x,p}=fixture();
  x.sources[1].locator='FIXTURE  MANUAL PAGE 0';
  panels(x,p);const found=codes(mechanics(x,p));
  assert.ok(found.includes('DUPLICATE_SOURCE_LOCATOR'));
  assert.ok(!found.includes('DUPLICATE_SOURCE_EXCERPT'));
});
test('different source locators do not make an identical normalized body-plus-quote independent',()=>{
  const {x,p}=fixture();const a=x.sources[0],b=x.sources[1];
  b.body=a.body.toUpperCase().replaceAll(' ','  ');
  b.quote=a.quote.toUpperCase().replaceAll(' ','  ');
  panels(x,p);const found=codes(mechanics(x,p));
  assert.ok(found.includes('DUPLICATE_SOURCE_EXCERPT'));
  assert.ok(!found.includes('DUPLICATE_SOURCE_LOCATOR'));
});
test('same short phrase within genuinely different supplied bodies and locators is not rejected as an alias',()=>{
  const {x,p}=fixture();const a=x.sources[0],b=x.sources[1];
  b.body='Dune Water measured that the design '+a.quote+' during a separate mock exercise.';
  b.quote=a.quote;
  panels(x,p);assert.deepEqual(mechanics(x,p).blockers,[]);
});
