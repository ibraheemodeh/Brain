'use strict';
// Reproducible synthetic example, no input or target project. The ordinary
// workspace admission and built-in fixture provider are used without mocks.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open,stats}=require('../v3/engine.cjs');
const {connect}=require('../v3/provider.cjs');
const {workspaceReview}=require('../core/offline-workspace.cjs');
function sample(){
 return {
  references:['first','second'].map(id=>({id,date:'2026-01-03',claim:'range',value:'integer'})),
  modules:[{id:'queue',needs:['priority']},{id:'priority',needs:[]}],
  screens:['desktop','mobile'].map(device=>({device,keyboard:true,states:['ready','empty','loading','error','offline']})),
  rules:[{through:4,result:'normal'},{through:10000,result:'urgent'}],
  cases:[0,4,5,10000].map(input=>({input,expected:input<5?'normal':'urgent'})),
  constraints:{lockedChange:false,paid:false,privateData:false}
 };
}
async function demo(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'brian-example-')));
 const identity={repository:'ibraheemodeh/Brain',branch:'main',
  activeImport:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',
  observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095'};
 const id='fixture-example',relativePath='projects/'+id;
 const request={identity:{...identity,targetProjectId:id}};
 let db;
 try{
  fs.mkdirSync(path.join(root,relativePath),{recursive:true});
  const jobs=path.join(root,'jobs');fs.mkdirSync(jobs);
  fs.writeFileSync(path.join(root,'.brain-offline-sandbox.json'),JSON.stringify({
   schema:'brain-offline-sandbox-v1',purpose:'synthetic-local-review-only',identity,
   projects:[{id,relativePath,kind:'synthetic-unlocked'}]}));
  const scope=workspaceReview(root,'scope',request);
  if(!scope.ok)throw Error('Admission failed');
  const source=identity.activeImport;
  const task=scope.taskPrefix+'اختبار قواعد أولوية الطابور';
  const changed=sample();
  changed.rules[0].through=7;
  changed.cases=[0,7,8,10000].map(input=>({input,expected:input<=7?'normal':'urgent'}));
  const report=[];
  for(const spec of [sample(),changed,sample()]){
   db=open(jobs);
   const q=db.enqueue({task,model:'fixture',source,scope:'brain',spec});
   const j=await db.work({source,id:q.id,connect});
   const view=stats(j),experience=db.experience(j.id);
   db.close();db=null;
   const plan=workspaceReview(root,'plan',{...request,jobId:j.id});
   report.push({status:j.status,lead:view.routing.lead,calls:j.events.length,
    issue:experience.sample.findings.qa,verifiedByReplay:experience.reproducedFixes.map(x=>x.input),
    reviews:view.finalReviews,planAccepted:plan.ok,ownerApproved:plan.ownerApproved});
  }
  return report;
 }finally{db?.close();fs.rmSync(root,{recursive:true,force:true});}
}
if(require.main===module)demo().then(report=>console.log(JSON.stringify(report,null,2)))
 .catch(()=>{console.error('Fixture demonstration failed');process.exitCode=1;});
module.exports={sample,demo};
