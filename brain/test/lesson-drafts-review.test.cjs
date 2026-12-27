'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateDrafts}=require('../review/validate-lesson-drafts.cjs');
const d=require('../review/lesson-drafts.json'),a=require('../memory/lessons.json');
const clone=x=>JSON.parse(JSON.stringify(x));
test('six drafts, no activation',()=>{const before=JSON.stringify(a);assert.deepEqual(validateDrafts(d,a),{status:'DRAFT_REVIEW_ONLY',count:6,activeImport:false,executionAuthority:false});assert.equal(JSON.stringify(a),before)});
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
