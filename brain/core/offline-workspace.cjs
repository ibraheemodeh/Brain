'use strict';
// Read-only local fixture admission, never a sandbox implementation or execution grant.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {digest}=require('./standalone-scope.cjs');
const {advise}=require('../review/lesson-advice.cjs');
const {inspectPlan,buildPrecodeDraft,evaluatePrecodeGate}=require('../team/precode-review-gate.cjs');
const identity=Object.freeze({repository:'ibraheemodeh/Brain',branch:'main',
 activeImport:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',
 observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095'});
const context=Object.freeze({projectId:'brain',repository:identity.repository,branch:identity.branch,
 sourceSha:identity.activeImport,intent:'offline-review'});
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const projectId=v=>typeof v==='string'&&/^fixture-[a-z0-9][a-z0-9-]{0,31}$/.test(v);
const jobId=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const allFalse={ownerReviewReady:false,ownerApproved:false,implementationAuthorized:false,
 releaseAuthorized:false,operationalExecutionEnabled:false,remoteWritesEnabled:false,
 evidenceAuthenticated:false,legacyAuthorityGranted:false};
const refuse=reason=>({ok:false,status:'WORKSPACE_REVIEW_REFUSED',reason,...allFalse});
function check(condition,reason){if(!condition)throw new Error(reason);}
function directory(p){
 const st=fs.lstatSync(p);
 check(st.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync(p)===p,'NONCANONICAL_DIRECTORY');
}
function regular(p,max){
 const st=fs.lstatSync(p);
 check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=max&&fs.realpathSync(p)===p,
  'UNSAFE_OR_OVERSIZED_FILE');
 return st;
}
function read(p,max){
 const before=regular(p,max),fd=fs.openSync(p,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const after=fs.fstatSync(fd);
  check(before.dev===after.dev&&before.ino===after.ino&&after.size<=max&&after.nlink===1,'FILE_CHANGED');
  const content=fs.readFileSync(fd);
  check(content.length===after.size&&content.length<=max,'FILE_CHANGED');
  return content;
 }finally{fs.closeSync(fd);}
}
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
function admission(root,input){
 check(typeof root==='string'&&path.isAbsolute(root)&&root===path.normalize(root)&&root!==path.parse(root).root,
  'EXPLICIT_CANONICAL_SANDBOX_REQUIRED');
 directory(root);
 check(exact(input,['repository','branch','activeImport','observedArchiveHead','targetProjectId'])&&
  Object.keys(identity).every(k=>input[k]===identity[k])&&projectId(input.targetProjectId),'IDENTITY_OR_TARGET_MISMATCH');
 const registry=JSON.parse(read(path.join(root,'.brain-offline-sandbox.json'),16384));
 check(exact(registry,['schema','purpose','identity','projects'])&&registry.schema==='brain-offline-sandbox-v1'&&
  registry.purpose==='synthetic-local-review-only'&&exact(registry.identity,Object.keys(identity))&&
  Object.keys(identity).every(k=>registry.identity[k]===identity[k])&&
  Array.isArray(registry.projects)&&registry.projects.length>0&&registry.projects.length<=16,'INVALID_ADMISSION_RECORD');
 const ids=new Set();
 for(const x of registry.projects){
  check(exact(x,['id','relativePath','kind'])&&projectId(x.id)&&
   x.relativePath==='projects/'+x.id&&['synthetic-unlocked','synthetic-locked-game'].includes(x.kind)&&!ids.has(x.id),
   'INVALID_OR_DUPLICATE_PROJECT_ADMISSION');ids.add(x.id);
 }
 const target=registry.projects.find(x=>x.id===input.targetProjectId);
 check(target,'PROJECT_NOT_ADMITTED');
 directory(path.join(root,'projects'));directory(path.join(root,target.relativePath));
 const binding={schema:'brain-local-workspace-binding-v1',identity,root,
  registryVersion:digest(registry),target};
 const workspaceVersion=digest(binding);
 return {binding,workspaceVersion,taskPrefix:'Offline workspace '+target.id+' '+workspaceVersion+'\n'};
}
function snapshotJob(root,id){
 check(jobId(id),'INVALID_JOB_ID');
 const jobs=path.join(root,'jobs');directory(jobs);
 const f=path.join(jobs,'work.sqlite');
 const present=p=>{try{fs.lstatSync(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
 const journal=()=>['-wal','-shm','-journal'].some(s=>present(f+s)||fs.lstatSync(jobs).isSymbolicLink());
 check(!journal(),'ACTIVE_OR_UNCLEAN_JOB_JOURNAL');
 const before=sha(read(f,16*1024*1024));
 let db,row;
 try{
  db=new DatabaseSync(f,{readOnly:true,enableLoadExtension:false});
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
  const table=db.prepare("SELECT type FROM sqlite_schema WHERE name='jobs'").get();
  check(table?.type==='table','INVALID_V3_JOB_DATABASE');
  row=db.prepare('SELECT body FROM jobs WHERE id=?').get(id);
 }finally{db?.close();}
 check(!journal()&&before===sha(read(f,16*1024*1024)),'JOB_DATABASE_CHANGED');
 check(row&&typeof row.body==='string'&&Buffer.byteLength(row.body)<=256*1024,'UNKNOWN_OR_OVERSIZED_JOB');
 const job=JSON.parse(row.body);
 check(job.id===id&&job.model==='fixture'&&job.identity==='fixture','NONFIXTURE_JOB_REFUSED');
 return {job};
}
function workspaceReview(root,mode,packet){
 try{
  const keys=mode==='scope'?['identity']:mode==='plan'?['identity','jobId']:
   mode==='draft'?['identity','jobId','creative']:
   mode==='review'?['identity','jobId','creative','reviews']:null;
  check(keys&&exact(packet,keys),'UNSUPPORTED_MODE_OR_PACKET');
  const a=admission(root,packet.identity);
  if(mode==='scope')return {ok:true,status:'FIXTURE_WORKSPACE_SCOPE_ONLY',...a,...allFalse};
  const {job}=snapshotJob(root,packet.jobId);
  check(typeof job.task==='string'&&job.task.startsWith(a.taskPrefix)&&
   job.task.slice(a.taskPrefix.length).trim().length>=8,'JOB_NOT_BOUND_TO_ADMITTED_TARGET');
  const p=inspectPlan(context,job);
  if(!p.ok)return refuse(p.reason);
  if(mode!=='plan'){
   const locked=a.binding.target.kind==='synthetic-locked-game';
   const applicability=packet.creative?.applicability;
   check(applicability&&(locked?applicability.mode==='locked-unchanged'&&
    applicability.lockStatus==='locked-unchanged'&&applicability.changesProtectedFlow===false:
    applicability.lockStatus==='unlocked'),'PROJECT_LOCK_POLICY_MISMATCH');
  }
  const result=mode==='plan'?p:mode==='draft'?buildPrecodeDraft(context,job,packet.creative):
   evaluatePrecodeGate(context,job,packet.creative,packet.reviews);
  if(!result.ok)return refuse(result.reason);
  check(admission(root,packet.identity).workspaceVersion===a.workspaceVersion,'ADMISSION_CHANGED');
  return {...result,workspaceVersion:a.workspaceVersion,workspaceBinding:a.binding,
   ...(mode==='plan'?{reviewAdvice:advise(job.task.slice(a.taskPrefix.length))}:{}),
   ...(mode==='review'?{workspaceDecisionVersion:digest({workspace:a.binding,
    ownerDecisionVersion:result.ownerDecisionVersion})}:{}),...allFalse,
    readyForOwnerPresentation:false,fixtureOnly:true};
 }catch(e){
  // Never print paths, SQLite content, or raw input on failure.
  const reason=/^[A-Z][A-Z_]{5,80}$/.test(e.message)?e.message:'LOCAL_ADMISSION_OR_SQLITE_REFUSED';
  return refuse(reason);
 }
}
module.exports={workspaceReview};
