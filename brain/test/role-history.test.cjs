'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {roleHistory}=require('../v3/role-history.cjs');
const {stats}=require('../v3/engine.cjs');
const manifest=require('../team/roles.json');
function fixture(overrides={}){
 return {workflowVersion:manifest.workflowVersion,mode:'team',round:1,
  events:[],outputs:{},reviews:{},history:[],reviewHistory:[],...overrides};
}
test('role history has exactly eight declared roles and seven planned final reviews',()=>{
 const v=roleHistory(fixture());assert.equal(v.roles.length,8);
 assert.equal(v.roles.filter(r=>r.planned.finalReview).length,7);
 assert.equal(v.liveActivityVerified,false);assert.equal(v.decisionEvidence,'persisted-output-not-owner-approval');
 assert.equal(v.plannedEvidence,'workflow-dependencies-not-observed-handoffs');
 const qa=v.roles.find(r=>r.role==='qa');assert.deepEqual(qa.planned.dependsOn,['researcher','architect','developer','designer']);
 assert.deepEqual(qa.recorded,[]);assert.deepEqual(qa.decisions,[]);
});
test('history projects real retries, interrupted starts, and separate review decisions without leaking content',()=>{
 const pin0='sha256:'+'a'.repeat(64),pin1='sha256:'+'b'.repeat(64);
 const j=fixture({task:'SECRET-TASK',scope:'SECRET-SCOPE',history:[{qa:{decision:'OK',summary:'SECRET-SUMMARY'}}],
  reviewHistory:[{version:pin0,reviews:{qa:{decision:'BLOCK',reviewVersion:pin0,note:'SECRET-NOTE'}}}],
  outputs:{qa:{decision:'OK',summary:'SECRET-OUTPUT'}},reviewCandidateVersion:pin1,
  reviews:{qa:{decision:'OK',reviewVersion:pin1}},events:[
   {role:'qa',round:0,startMs:1,endMs:2,state:'FAILED',failure:'SECRET-FAILURE'},
   {role:'qa',round:0,startMs:3,endMs:4,state:'DONE',tokens:1},
   {role:'review:qa',round:0,startMs:5,endMs:6,state:'DONE'},
   {role:'qa',round:1,startMs:7,state:'INTERRUPTED'},
   {role:'qa',round:1,startMs:8,endMs:9,state:'DONE'},
   {role:'review:qa',round:1,startMs:10,endMs:11,state:'DONE'},
   {role:'SECRET-ROLE',round:1,startMs:12,endMs:13,state:'DONE'}]});
 const before=JSON.stringify(j),v=roleHistory(j),qa=v.roles.find(r=>r.role==='qa');
 assert.deepEqual(qa.recorded.map(e=>[e.round,e.phase,e.state]),[[0,'proposal','FAILED'],[0,'proposal','DONE'],[0,'final-review','DONE'],[1,'proposal','INTERRUPTED'],[1,'proposal','DONE'],[1,'final-review','DONE']]);
 assert.deepEqual(qa.decisions.map(d=>[d.round,d.phase,d.decision]),[[0,'proposal','OK'],[0,'final-review','BLOCK'],[1,'proposal','OK'],[1,'final-review','OK']]);
 assert.ok(qa.decisions.every(d=>d.evidence==='persisted-output-with-matching-done-record'));assert.deepEqual(qa.issues,[]);
 assert.equal(qa.recorded.find(e=>e.state==='INTERRUPTED').endMs,null);assert.equal(v.liveActivityVerified,false);
 const serialized=JSON.stringify(v);assert.ok(!serialized.includes('SECRET'));assert.ok(!serialized.includes(pin0));assert.ok(!serialized.includes(pin1));assert.equal(JSON.stringify(j),before);
});
test('contradictory outputs, malformed timestamps, ambiguous DONE and stale review versions do not become decisions',()=>{
 const current='sha256:'+'a'.repeat(64),stale='sha256:'+'b'.repeat(64);
 const j=fixture({round:0,source:'old',outputs:{researcher:{decision:'OK'},architect:{decision:'OK'},qa:{decision:'OK'},documentation:{decision:'OK'}},
  reviewCandidateVersion:current,reviews:{qa:{decision:'OK',reviewVersion:stale}},events:[
   {role:'researcher',round:0,startMs:1,endMs:2,state:'STARTED'},
   {role:'researcher',round:0,startMs:3,endMs:null,state:'INTERRUPTED'},
   {role:'architect',round:0,startMs:4,endMs:5,state:'DONE'},
   {role:'architect',round:0,startMs:6,endMs:7,state:'DONE'},
   {role:'qa',round:0,startMs:8,endMs:9,state:'DONE'},
   {role:'review:qa',round:0,startMs:10,endMs:11,state:'DONE'},
   {role:'designer',round:0,startMs:12,state:'STARTED'},
   {role:'documentation',round:0,startMs:13,endMs:14,state:'DONE'},
   {role:'documentation',round:0,startMs:15,endMs:16,state:'STARTED'}]});
 const v=roleHistory(j,'new'),get=id=>v.roles.find(r=>r.role===id);
 assert.equal(v.sourcePinMatch,false);assert.equal(v.liveActivityVerified,false);
 assert.deepEqual(get('researcher').recorded,[]);assert.deepEqual(get('researcher').decisions,[]);
 assert.equal(get('researcher').issues[0].reason,'MALFORMED_ATTEMPT_RECORD');
 assert.deepEqual(get('documentation').recorded.map(e=>e.state),['DONE']);
 assert.deepEqual(get('documentation').decisions,[]);assert.equal(get('documentation').issues[0].reason,'MALFORMED_ATTEMPT_RECORD');
 assert.deepEqual(get('architect').decisions,[]);assert.equal(get('architect').issues[0].reason,'NO_UNAMBIGUOUS_DONE_EVENT');
 assert.deepEqual(get('qa').decisions.map(d=>d.phase),['proposal']);assert.equal(get('qa').issues[0].reason,'REVIEW_VERSION_MISMATCH');
 assert.equal(get('designer').recorded[0].state,'STARTED');assert.equal(get('designer').recorded[0].endMs,null);
});
test('solo and legacy jobs do not invent specialist activity, malformed events do not appear complete',()=>{
 const solo=roleHistory(fixture({mode:'solo',round:0,events:[{role:'qa',round:0,startMs:1,endMs:2,state:'DONE'},{role:'brian',round:0,startMs:3,state:'DONE'}]}));
 assert.deepEqual(solo.roles.map(r=>r.role),['brian']);assert.equal(solo.roles[0].planned.finalReview,false);
 assert.deepEqual(solo.roles[0].recorded,[]);
 assert.equal(roleHistory(fixture({workflowVersion:'old-version'})),null);
});
test('stats exposes redacted role history without changing authorization flags',()=>{
 const j=fixture({id:'fixture',source:'a'.repeat(40),status:'QUEUED',model:'fixture'});
 const v=stats(j);
 assert.equal(v.roleHistory.roles.length,8);
 assert.equal(v.ownerApproved,false);assert.equal(v.implementationAuthorized,false);assert.equal(v.releaseAuthorized,false);
});
