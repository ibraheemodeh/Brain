'use strict';
// Explicit private registration: read and hash exact already-admitted frozen source.
// This is not a Git checkout authenticator, model/provider, or execution grant.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {digest}=require('./standalone-scope.cjs');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const brainIdentity=Object.freeze({
 brainRepository:'ibraheemodeh/Brain',
 activeImport:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',
 observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095'
});
const identityKeys=['brainRepository','activeImport','observedArchiveHead','projectId','projectRepository','snapshotId','manifestSha256'];
const authority=Object.freeze({ownerAuthenticated:false,ownerApproved:false,implementationAuthorized:false,
 operationalExecutionEnabled:false,releaseAuthorized:false,remoteWritesEnabled:false,
 modelExecutionEnabled:false,legacyAuthorityGranted:false,gitHeadVerified:false});
function check(c,code){if(!c)throw Error(code);}
const sha=b=>createHash('sha256').update(b).digest('hex');
function safeRelative(p){
 return typeof p==='string'&&p.length>0&&p.length<=250&&!path.isAbsolute(p)&&
 !p.includes('\\')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&/^[\w.() +@-]+$/u.test(x))&&
 !p.split('/').some(x=>['.git','archive','legacy-fattet'].includes(x));
}
function directory(p){
 const s=fs.lstatSync(p);
 check(s.isDirectory()&&!s.isSymbolicLink()&&fs.realpathSync(p)===p,'INVALID_OR_NONCANONICAL_DIRECTORY');
}
function boundedFile(root,rel,max,expectedBytes=null,retain=false){
 check(safeRelative(rel),'UNSAFE_MANIFEST_PATH');
 let current=root;
 const parts=rel.split('/');
 for(const part of parts.slice(0,-1)){current=path.join(current,part);directory(current);}
 const f=path.join(root,rel),before=fs.lstatSync(f);
 check(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&fs.realpathSync(f)===f&&before.size<=max&&
  (expectedBytes===null||before.size===expectedBytes),'UNSAFE_FILE_OR_SIZE_MISMATCH');
 const fd=fs.openSync(f,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const started=fs.fstatSync(fd);
  check(started.dev===before.dev&&started.ino===before.ino&&started.size===before.size&&started.nlink===1,'FILE_CHANGED');
  const hash=createHash('sha256'),buffer=Buffer.alloc(65536),chunks=[];
  let n,total=0;
  while((n=fs.readSync(fd,buffer,0,Math.min(buffer.length,max-total+1),null))>0){
   total+=n;check(total<=max,'FILE_TOO_LARGE');hash.update(buffer.subarray(0,n));
   if(retain)chunks.push(Buffer.from(buffer.subarray(0,n)));
  }
  const ended=fs.fstatSync(fd),after=fs.lstatSync(f);
  check(total===started.size&&ended.size===started.size&&ended.mtimeMs===started.mtimeMs&&ended.ctimeMs===started.ctimeMs&&
   after.dev===started.dev&&after.ino===started.ino&&after.size===ended.size&&after.mtimeMs===ended.mtimeMs&&
   after.ctimeMs===ended.ctimeMs&&after.nlink===1,'FILE_CHANGED');
  return {hash:hash.digest('hex'),bytes:total,...(retain?{content:Buffer.concat(chunks)}:{})};
 }finally{fs.closeSync(fd);}
}
// Internal deterministic verification primitive. CLI requires a separate exact private config pin.
function verifyPin(workspace,policy){
 check(typeof workspace==='string'&&path.isAbsolute(workspace)&&workspace===path.normalize(workspace)&&workspace!==path.parse(workspace).root,
  'EXPLICIT_CANONICAL_WORKSPACE_REQUIRED');
 directory(workspace);
 check(safeRelative(policy.sourcePath)&&safeRelative(policy.manifestPath)&&hex(policy.manifestSha256),'INVALID_PIN');
 const manifest=boundedFile(workspace,policy.manifestPath,128*1024,null,true);
 check(manifest.hash===policy.manifestSha256,'STALE_OR_CHANGED_MANIFEST');
 const list=JSON.parse(manifest.content.toString('utf8'));
 check(list&&typeof list==='object'&&!Array.isArray(list)&&Object.keys(list).length===policy.files,'MANIFEST_COUNT_MISMATCH');
 const source=path.join(workspace,policy.sourcePath);directory(source);
 let bytes=0,files=0;
 for(const [rel,d] of Object.entries(list)){
  check(safeRelative(rel)&&exact(d,['bytes','sha256'])&&Number.isSafeInteger(d.bytes)&&d.bytes>=0&&d.bytes<=8*1024*1024&&hex(d.sha256),'INVALID_MANIFEST_ENTRY');
  const actual=boundedFile(source,rel,d.bytes,d.bytes);
  check(actual.hash===d.sha256,'SOURCE_HASH_MISMATCH');
  bytes+=actual.bytes;files++;
 }
 check(bytes===policy.bytes&&files===policy.files,'MANIFEST_TOTAL_MISMATCH');
 check(boundedFile(workspace,policy.manifestPath,128*1024).hash===policy.manifestSha256,'MANIFEST_CHANGED_DURING_CHECK');
 // Only allowlisted paths. Generated cache/unlisted files neither read nor attested.
 return {schema:'brain-verified-local-source-evidence-v1',projectId:policy.projectId,
  projectRepository:policy.projectRepository,snapshotId:policy.snapshotId,
  manifestSha256:policy.manifestSha256,verifiedFiles:files,verifiedBytes:bytes,
  localPinnedSourceVerified:true,allowlistOnly:true,sourceContentsReturned:false};
}
function readRegistration(workspace,relative,registrationSha){
 check(typeof workspace==='string'&&path.isAbsolute(workspace)&&workspace===path.normalize(workspace)&&workspace!==path.parse(workspace).root,
  'EXPLICIT_CANONICAL_WORKSPACE_REQUIRED');
 directory(workspace);
 check(hex(registrationSha)&&safeRelative(relative),'EXPLICIT_PINNED_REGISTRATION_REQUIRED');
 const raw=boundedFile(workspace,relative,16384,null,true);
 check(raw.hash===registrationSha,'STALE_OR_CHANGED_REGISTRATION');
 const p=JSON.parse(raw.content.toString('utf8'));
 check(exact(p,['schema',...identityKeys,'manifestPath','sourcePath','files','bytes'])&&
  p.schema==='brain-local-project-snapshot-v1'&&Object.keys(brainIdentity).every(k=>p[k]===brainIdentity[k])&&
  typeof p.projectId==='string'&&/^[a-z][a-z0-9-]{2,63}$/.test(p.projectId)&&
  typeof p.projectRepository==='string'&&/^[a-zA-Z0-9_.-]{1,100}\/[a-zA-Z0-9_.-]{1,100}$/.test(p.projectRepository)&&
  !['ibraheemodeh/brain','ibraheemodeh/fattet-l3bet'].includes(p.projectRepository.toLowerCase())&&
  typeof p.snapshotId==='string'&&/^[a-zA-Z0-9_.-]{3,100}$/.test(p.snapshotId)&&hex(p.manifestSha256)&&
  safeRelative(p.manifestPath)&&safeRelative(p.sourcePath)&&p.manifestPath!==p.sourcePath&&
  !p.manifestPath.startsWith(p.sourcePath+'/')&&relative!==p.manifestPath&&relative!==p.sourcePath&&
  !relative.startsWith(p.sourcePath+'/')&&Number.isSafeInteger(p.files)&&p.files>=1&&p.files<=4096&&
  Number.isSafeInteger(p.bytes)&&p.bytes>=0&&p.bytes<=64*1024*1024,'INVALID_PRIVATE_REGISTRATION');
 return p;
}
function reviewProject(workspace,mode,packet,registrationPath,registrationSha){
 try{
  const keys=mode==='verify'?['identity']:mode==='plan'?['identity','goal']:
   mode==='review'?['identity','goal','planVersion','manualFinding']:null;
  check(keys&&exact(packet,keys)&&exact(packet.identity,identityKeys),'PROJECT_IDENTITY_OR_SNAPSHOT_MISMATCH');
  const rootPolicy=readRegistration(workspace,registrationPath,registrationSha);
  check(identityKeys.every(k=>packet.identity[k]===rootPolicy[k]),'PROJECT_IDENTITY_OR_SNAPSHOT_MISMATCH');
  if(mode!=='verify')check(typeof packet.goal==='string'&&packet.goal.trim().length>=8&&Buffer.byteLength(packet.goal)<=1500,'INVALID_REVIEW_GOAL');
  if(mode==='review')check(typeof packet.manualFinding==='string'&&packet.manualFinding.trim().length>=8&&
   Buffer.byteLength(packet.manualFinding)<=1500,'INVALID_MANUAL_FINDING');
  const evidence=verifyPin(workspace,rootPolicy);
  check(digest(readRegistration(workspace,registrationPath,registrationSha))===digest(rootPolicy),
   'REGISTRATION_CHANGED_DURING_CHECK');
  const binding={schema:'brain-snapshot-review-binding-v1',identity:packet.identity,evidence,registrationSha256:registrationSha,
   localWorkspaceBinding:digest({absolute:workspace,source:rootPolicy.sourcePath,manifest:rootPolicy.manifestPath})};
  const evidenceVersion=digest(binding);
  const base={ok:true,status:'PINNED_LOCAL_SOURCE_VERIFIED',evidence,evidenceVersion,...authority};
  if(mode==='verify')return base;
  const plan={schema:'brain-readonly-evidence-plan-v1',evidenceVersion,goalDigest:digest(packet.goal),
   purpose:'manual-source-evidence-review-only',contentReviewPerformed:false};
  const planVersion=digest(plan);
  if(mode==='plan')return {...base,status:'READ_ONLY_PLAN_ONLY',plan,planVersion};
  check(packet.planVersion===planVersion,'STALE_OR_MISMATCHED_PLAN');
  const review={schema:'brain-manual-evidence-review-v1',planVersion,evidenceVersion,
   findingDigest:digest(packet.manualFinding),findingAuthenticated:false,creativeTeamReviewCompleted:false,
   contentReviewPerformed:false};
  return {...base,status:'UNAUTHENTICATED_MANUAL_EVIDENCE_REVIEW',planVersion,review,reviewVersion:digest(review)};
 }catch(e){
  const reason=/^[A-Z][A-Z_]{5,80}$/.test(e.message)?e.message:'LOCAL_SNAPSHOT_VERIFICATION_REFUSED';
  return {ok:false,status:'PROJECT_SNAPSHOT_REFUSED',reason,...authority};
 }
}
module.exports={reviewProject,verifyPin};
