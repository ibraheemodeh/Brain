'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open,stats}=require('../v3/engine.cjs');
const {connect}=require('../v3/provider.cjs');
const source='a'.repeat(40);
const tasks=['تحسين واجهة تسجيل الدخول','اختبار طباعة التقرير','إصلاح خطأ في المزامنة','مراجعة صلاحيات المستخدم',
 'توثيق خطة التراجع','Compare offline alternatives','Review API architecture','Check mobile accessibility',
 'Verify report totals','Urgent outage in queue processing'];
const cases=[
 ['clean'],['duplicate'],['early','researcher'],['design','designer','layout'],
 ['testing','qa','test-case'],['final-doc','review:documentation','record'],
 ['final-code','review:developer','implementation'],['final-ux','review:designer','layout'],
 ['ambiguous','review:qa'],['unresolved','auditor']
];
test('100 isolated routing scenarios retain every final review and unresolved veto',async t=>{
 const counts=[];
 for(const [label,role,issue] of cases){
  let count=0;
  for(const task of tasks){
   const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brian-measure-'));
   const db=open(dir);
   try{
    const q=()=>db.enqueue({task,source,model:'fixture'});
    const j=q();if(label==='duplicate')assert.equal(q().id,j.id);
    let first=true;
    const provider=await connect('fixture');
    const job=await db.work({source,connect:async()=>({identity:'fixture',generate:async(p,r)=>{
     count++;
     const reply=await provider.generate(p,r);
     if(role===r&&(first||label==='unresolved')){
      first=false;
      const data=JSON.parse(reply.text);
      data.decision='BLOCK';data.summary='Scoped test objection';
      if(issue)data.issue=issue;
      return {text:JSON.stringify(data)};
     }
     return reply;
    }})});
    assert.equal(job.status,label==='unresolved'?'BLOCKED':'PROPOSAL');
    assert.equal(job.ownerApproved,false);
    assert.equal(stats(job).reviewStatus,label==='unresolved'?'NOT_READY':'FIXTURE_ONLY');
    assert.equal(job.events.filter(e=>e.role.startsWith('review:')).length,
     label==='unresolved'?0:role?.startsWith('review:')?14:7);
   }finally{db.close();fs.rmSync(dir,{recursive:true,force:true});}
  }
  counts.push(count);
 }
 t.diagnostic('Calls per ten tasks: '+JSON.stringify(counts)+' total '+counts.reduce((a,b)=>a+b,0));
 assert.deepEqual(counts,[150,150,160,160,160,240,270,270,300,180]);
});
