'use strict';
// Local-only pending-review index. Bytes are verified, not authenticated.
// No active catalog write, owner approval, publication or model training API.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const POLICY='private-offline-process-learning-v1';
const SHA=/^[a-f0-9]{64}$/;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function must(ok,msg){if(!ok)throw Error(msg);}
function shape(v,keys){must(v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.slice().sort().join('|'),'Unexpected schema fields');}
function str(v,max){must(typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v),'Invalid text');}
function textList(v){must(Array.isArray(v)&&v.length>0&&v.length<=12,'Invalid limitations');v.forEach(x=>str(x,750));}
function canonical(v){if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';return JSON.stringify(v);}
function digest(v){return hash(Buffer.from(canonical(v)));}
function checkBytes(b,h,max){must(Buffer.isBuffer(b)&&b.length>0&&b.length<=max&&SHA.test(h)&&hash(b)===h,'Evidence bytes/hash mismatch');}
function catalog(bytes,expected){
 checkBytes(bytes,expected,4*1024*1024);
 const c=JSON.parse(bytes);must(c.schemaVersion===1&&Array.isArray(c.lessons)&&c.lessons.length<=1000,'Invalid active catalog');
 const ids=new Set(),signatures=new Set();
 for(const l of c.lessons){must(/^BL-[0-9]{3}$/.test(l.id||'')&&!ids.has(l.id)&&typeof l.signature==='string'&&l.signature.trim()===l.signature&&l.signature.length>0&&!signatures.has(l.signature),'Invalid/duplicate active lesson identity');ids.add(l.id);signatures.add(l.signature);}
 return {ids,signatures};
}
function validate(candidate,context,bytes){
 shape(context,['policy','sourceManifestSha256','activeCatalogSha256']);
 must(context.policy===POLICY&&SHA.test(context.sourceManifestSha256)&&SHA.test(context.activeCatalogSha256),'Invalid trusted review context');
 shape(candidate,['schemaVersion','id','signature','title','failure','rootCause','prevention','reuseCheck','source','evidence','exercise','limitations']);
 must(candidate.schemaVersion===1&&typeof candidate.id==='string'&&/^[A-Z][A-Z0-9-]{5,95}-v[1-9][0-9]*$/.test(candidate.id)&&!/^BL-/i.test(candidate.id),'Invalid candidate ID');
 must(typeof candidate.signature==='string'&&/^[a-z][a-z0-9-]{5,100}$/.test(candidate.signature),'Invalid stable signature');
 for(const k of ['title','failure','rootCause','prevention','reuseCheck'])str(candidate[k],1500);
 textList(candidate.limitations);
 shape(candidate.source,['boundary','manifestSha256','policy']);
 must(candidate.source.boundary==='local-synthetic-qa'&&candidate.source.policy===POLICY&&candidate.source.manifestSha256===context.sourceManifestSha256,'Stale or unsupported source boundary');
 shape(bytes,['activeCatalog','sourceManifest','archive','validationOutput']);
 const c=catalog(bytes.activeCatalog,context.activeCatalogSha256);
 must(!c.ids.has(candidate.id)&&!c.signatures.has(candidate.signature),'Historical lesson collision');
 checkBytes(bytes.sourceManifest,context.sourceManifestSha256,4*1024*1024);
 shape(candidate.evidence,['archive','validationOutput']);
 for(const [key,type,max] of [['archive','local-offline-archive',64*1024*1024],['validationOutput','local-validation-output',4*1024*1024]]){
  const e=candidate.evidence[key];shape(e,['type','sha256','bytes']);must(e.type===type&&Number.isSafeInteger(e.bytes)&&e.bytes===bytes[key]?.length,'Wrong evidence type/length');checkBytes(bytes[key],e.sha256,max);
 }
 shape(candidate.exercise,['kind','passed','failed','outputSha256']);
 must(candidate.exercise.kind==='local-independent-synthetic-check'&&Number.isSafeInteger(candidate.exercise.passed)&&candidate.exercise.passed>0&&candidate.exercise.passed<=100000&&candidate.exercise.failed===0&&candidate.exercise.outputSha256===candidate.evidence.validationOutput.sha256,'Invalid claimed exercise');
 // The exercise receipt is a claim for reviewers to verify, not a trusted test runner.
 return {schemaVersion:1,status:'PENDING_HUMAN_TEAM_REVIEW',candidate:JSON.parse(canonical(candidate)),candidateSha256:digest(candidate),activeCatalogSha256:context.activeCatalogSha256,verification:'byte-integrity-only; exercise claim pending independent review'};
}
function rootDir(dir){
 must(typeof dir==='string'&&path.isAbsolute(dir),'Absolute private queue directory required');
 const st=fs.lstatSync(dir);must(st.isDirectory()&&!st.isSymbolicLink(),'Private queue directory required');
 // Caller must allocate a private directory outside the repo and protect it.
 if(process.platform!=='win32')must((st.mode&0o077)===0,'Queue directory must be private');
 return dir;
}
function records(dir){
 const list=[];
 for(const file of fs.readdirSync(dir)){
  if(file==='queue.lock')continue;
  must(/^[a-f0-9]{64}\.json$/.test(file),'Unexpected private queue entry');
  const full=path.join(dir,file),st=fs.lstatSync(full);must(st.isFile()&&!st.isSymbolicLink()&&st.size<=65536,'Unsafe queue entry');
  const r=JSON.parse(fs.readFileSync(full,'utf8'));
  shape(r,['schemaVersion','status','candidate','candidateSha256','activeCatalogSha256','verification']);
  must(r.schemaVersion===1&&r.status==='PENDING_HUMAN_TEAM_REVIEW'&&SHA.test(r.activeCatalogSha256)&&r.verification==='byte-integrity-only; exercise claim pending independent review'&&digest(r.candidate)===r.candidateSha256&&file===hash(Buffer.from(r.candidate.id))+'.json','Corrupt pending record');
  list.push(r);
 }
 return list;
}
function locked(dir,fn){
 rootDir(dir);const lock=path.join(dir,'queue.lock');
 let fd;try{fd=fs.openSync(lock,'wx',0o600);}catch(e){throw Error('Queue locked or unavailable');}
 try{return fn();}finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
function enqueue(dir,candidate,context,bytes){
 const r=validate(candidate,context,bytes);
 return locked(dir,()=>{
  const list=records(dir);
  must(!list.some(x=>x.candidate.id===candidate.id||x.candidate.signature===candidate.signature||x.candidate.evidence.archive.sha256===candidate.evidence.archive.sha256),'Duplicate pending candidate ID/signature/archive');
  const file=path.join(dir,hash(Buffer.from(candidate.id))+'.json');
  // Exclusive create prevents overwriting an existing record. Interrupted writes
  // fail closed on read; manual recovery only, never silently discard.
  const fd=fs.openSync(file,'wx',0o600);
  try{fs.writeFileSync(fd,canonical(r)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  return r;
 });
}
function inspectForReview(dir,id,expectedCandidateSha256,context,bytes){
 must(typeof id==='string'&&SHA.test(expectedCandidateSha256),'Invalid review identity');
 return locked(dir,()=>{
  const r=records(dir).find(x=>x.candidate.id===id);
  must(r&&r.candidateSha256===expectedCandidateSha256&&r.activeCatalogSha256===context.activeCatalogSha256,'Stale review identity/catalog');
  const fresh=validate(r.candidate,context,bytes);
  must(canonical(fresh)===canonical(r),'Stored review receipt changed');
  return fresh; // inspection never changes pending state or active lessons
 });
}
module.exports={POLICY,hash,validate,enqueue,inspectForReview};
