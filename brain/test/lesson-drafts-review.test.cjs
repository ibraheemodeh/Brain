'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateDrafts}=require('../review/validate-lesson-drafts.cjs');
const d=require('../review/lesson-drafts.json'),a=require('../memory/lessons.json');
const clone=x=>JSON.parse(JSON.stringify(x));
test('eight drafts, no activation',()=>{const before=JSON.stringify(a);assert.deepEqual(validateDrafts(d,a),{status:'DRAFT_REVIEW_ONLY',count:8,activeImport:false,executionAuthority:false});assert.equal(JSON.stringify(a),before)});
for(const [name,mutate] of [
 ['duplicate draft ID',x=>x.drafts[1].id=x.drafts[0].id],
 ['duplicate draft signature',x=>x.drafts[1].signature=x.drafts[0].signature],
 ['historical signature',x=>x.drafts[0].signature=a.lessons[0].signature],
 ['historical ID',x=>x.drafts[0].id=a.lessons[0].id],
 ['approval field refused',x=>x.drafts[0].approved=true],
 ['private evidence field refused',x=>x.drafts[0].evidence={}],
 ['active promotion refused',x=>x.status='ACTIVE'],
 ['unknown bundle field',x=>x.provenance='anything'],
 ['empty title',x=>x.drafts[0].title=''],
 ['control character',x=>x.drafts[0].title+='\n'],
 ['empty bundle',x=>x.drafts=[]]
])test(name,()=>{const x=clone(d);mutate(x);assert.throws(()=>validateDrafts(x,a))});
test('invalid active duplicate rejected',()=>{const x=clone(a);x.lessons.push(x.lessons[0]);assert.throws(()=>validateDrafts(d,x))});

for(const approvedDraft of d.drafts)test('review boundary: '+approvedDraft.id,()=>{
 const original=JSON.stringify(a);
 const index=d.drafts.findIndex(v=>v.id===approvedDraft.id);
 assert.equal(index>=0,true);
 assert.equal(a.lessons.some(v=>v.id===approvedDraft.id||v.signature===approvedDraft.signature),false);
 for(const mutate of [
  x=>x.drafts[index].approved=true,
  x=>x.drafts[index].signature=a.lessons[0].signature,
  x=>x.drafts[index].signature=x.drafts[(index+1)%x.drafts.length].signature,
  x=>x.drafts[index].reuseCheck='',
  x=>x.drafts[index].evidence={result:'SUCCESS'}
 ]){
  const candidate=clone(d);mutate(candidate);
  assert.throws(()=>validateDrafts(candidate,a));
 }
 assert.equal(JSON.stringify(a),original);
});
