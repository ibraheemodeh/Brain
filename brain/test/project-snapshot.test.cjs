'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createHash}=require('node:crypto');
const {verifyPin,reviewProject}=require('../core/project-snapshot.cjs');
const {spawnSync}=require('node:child_process');
const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'brain-snapshot-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'source'));fs.mkdirSync(path.join(root,'evidence'));
 const data='Synthetic test-only content';
 const file=path.join(root,'source/sample.txt');fs.writeFileSync(file,data);
 const manifest=path.join(root,'evidence/manifest.json');
 const policy={sourcePath:'source',manifestPath:'evidence/manifest.json',files:1,bytes:Buffer.byteLength(data),
  projectId:'test-only',projectRepository:'fixture/only',snapshotId:'fixture-only',manifestSha256:null};
 function setManifest(m){const raw=JSON.stringify(m);fs.writeFileSync(manifest,raw);policy.manifestSha256=sha(raw);}
 setManifest({'sample.txt':{bytes:Buffer.byteLength(data),sha256:sha(data)}});
 return {root,data,file,manifest,policy,setManifest};
}
test('allowlisted synthetic content verified without reading or exporting unlisted files',t=>{
 const f=fixture(t);fs.writeFileSync(path.join(f.root,'source/unlisted.txt'),'not part of evidence');
 const r=verifyPin(f.root,f.policy);assert.equal(r.verifiedFiles,1);assert.equal(r.localPinnedSourceVerified,true);
 assert.equal(r.sourceContentsReturned,false);assert.equal(JSON.stringify(r).includes(f.data),false);
 fs.writeFileSync(f.file,'X'.repeat(f.data.length));
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'SOURCE_HASH_MISMATCH'});
});
test('manifest drift, size mismatch, wrong count and wrong total fail closed',t=>{
 const f=fixture(t);fs.appendFileSync(f.manifest,' ');
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'STALE_OR_CHANGED_MANIFEST'});
 f.setManifest({'sample.txt':{bytes:1,sha256:sha('X')}});
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'UNSAFE_FILE_OR_SIZE_MISMATCH'});
 f.setManifest({'sample.txt':{bytes:f.data.length,sha256:sha(f.data)}});
 assert.throws(()=>verifyPin(f.root,{...f.policy,files:2}),{message:'MANIFEST_COUNT_MISMATCH'});
 assert.throws(()=>verifyPin(f.root,{...f.policy,bytes:1}),{message:'MANIFEST_TOTAL_MISMATCH'});
});
test('manifest traversal, extra grants, archive paths and links rejected',t=>{
 const f=fixture(t),entry={bytes:f.data.length,sha256:sha(f.data)};
 for(const name of ['../sample.txt','/tmp/sample.txt','archive/sample.txt','.git/config','a\\b','a//b']){
  f.setManifest({[name]:entry});assert.throws(()=>verifyPin(f.root,f.policy),{message:'INVALID_MANIFEST_ENTRY'});
 }
 f.setManifest({'sample.txt':{...entry,execute:true}});
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'INVALID_MANIFEST_ENTRY'});
 f.setManifest({'sample.txt':entry});
 fs.renameSync(f.file,f.file+'.copy');fs.symlinkSync(f.file+'.copy',f.file);
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'UNSAFE_FILE_OR_SIZE_MISMATCH'});
 fs.unlinkSync(f.file);fs.linkSync(f.file+'.copy',f.file);
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'UNSAFE_FILE_OR_SIZE_MISMATCH'});
});
test('directory symlink, manifest symlink and invalid workspace rejected',t=>{
 const f=fixture(t);fs.renameSync(path.join(f.root,'source'),path.join(f.root,'original'));
 fs.symlinkSync(path.join(f.root,'original'),path.join(f.root,'source'));
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'INVALID_OR_NONCANONICAL_DIRECTORY'});
 fs.unlinkSync(path.join(f.root,'source'));fs.renameSync(path.join(f.root,'original'),path.join(f.root,'source'));
 fs.renameSync(f.manifest,f.manifest+'.copy');fs.symlinkSync(f.manifest+'.copy',f.manifest);
 assert.throws(()=>verifyPin(f.root,f.policy),{message:'UNSAFE_FILE_OR_SIZE_MISMATCH'});
 assert.throws(()=>verifyPin('.',f.policy),{message:'EXPLICIT_CANONICAL_WORKSPACE_REQUIRED'});
});
const baseIdentity={brainRepository:'ibraheemodeh/Brain',activeImport:'dc6b1df9b561ce6ef808ab02834c0ddac0926ddc',
 observedArchiveHead:'2597ab18dcff69fa5b99489597fabdc557a59095',projectId:'synthetic-project',
 projectRepository:'example-owner/example-project',snapshotId:'synthetic-frozen-1'};
function registered(t){
 const f=fixture(t),identity={...baseIdentity,manifestSha256:f.policy.manifestSha256};
 const registration={schema:'brain-local-project-snapshot-v1',...identity,
  manifestPath:f.policy.manifestPath,sourcePath:f.policy.sourcePath,files:f.policy.files,bytes:f.policy.bytes};
 const relative='private-registration.json',full=path.join(f.root,relative);
 function save(){const raw=JSON.stringify(registration);fs.writeFileSync(full,raw);return sha(raw);}
 const pin=save();
 return {...f,identity,registration,relative,full,pin,save};
}
test('private pinned generic registration, exact plan/review and source bytes unchanged',t=>{
 const f=registered(t),before=sha(fs.readFileSync(f.file));
 const invoke=(mode,packet)=>spawnSync(process.execPath,[path.join(__dirname,'../bin/project-snapshot.cjs'),mode,
  '--workspace',f.root,'--registration',f.relative,'--registration-sha256',f.pin],{input:JSON.stringify(packet),encoding:'utf8'});
 const v=invoke('verify',{identity:f.identity});assert.equal(v.status,0);
 const verified=JSON.parse(v.stdout);assert.equal(verified.evidence.verifiedFiles,1);assert.equal(verified.ownerApproved,false);
 const goal='Synthetic registered local evidence review';
 const p=JSON.parse(invoke('plan',{identity:f.identity,goal}).stdout);assert.equal(p.ok,true);
 const packet={identity:f.identity,goal,planVersion:p.planVersion,manualFinding:'Synthetic digest only finding'};
 const r=JSON.parse(invoke('review',packet).stdout);assert.equal(r.status,'UNAUTHENTICATED_MANUAL_EVIDENCE_REVIEW');
 for(const k of ['ownerAuthenticated','ownerApproved','implementationAuthorized','operationalExecutionEnabled','gitHeadVerified','modelExecutionEnabled'])assert.equal(r[k],false);
 assert.equal(r.review.creativeTeamReviewCompleted,false);
 assert.notEqual(invoke('review',{...packet,goal:goal+' Changed'}).status,0);
 assert.notEqual(invoke('review',{...packet,ownerApproved:true}).status,0);
 assert.equal(sha(fs.readFileSync(f.file)),before);
});
test('unknown project/repo/head/hash/extra grants and changed registration fail closed',t=>{
 const f=registered(t),id=f.identity;
 for(const changed of [{projectId:'another'},{projectRepository:'ibraheemodeh/fattet-l3bet'},
  {activeImport:id.observedArchiveHead},{observedArchiveHead:id.activeImport},{manifestSha256:'a'.repeat(64)},
  {snapshotId:'later'},{execute:true}]){
  const r=reviewProject(f.root,'verify',{identity:{...id,...changed}},f.relative,f.pin);
  assert.equal(r.reason,'PROJECT_IDENTITY_OR_SNAPSHOT_MISMATCH');assert.equal(r.ownerApproved,false);
 }
 assert.equal(reviewProject(f.root,'verify',{identity:id,ownerApproved:true},f.relative,f.pin).ok,false);
 f.registration.files=2;const newPin=f.save();
 assert.equal(reviewProject(f.root,'verify',{identity:id},f.relative,f.pin).reason,'STALE_OR_CHANGED_REGISTRATION');
 assert.equal(reviewProject(f.root,'verify',{identity:id},f.relative,newPin).ok,false);
 f.registration.execute=true;const badPin=f.save();
 assert.equal(reviewProject(f.root,'verify',{identity:id},f.relative,badPin).reason,'INVALID_PRIVATE_REGISTRATION');
});
test('private registration cannot be within target, point at archive, escape or grant historical repo authority',t=>{
 const f=registered(t);
 for(const [key,value] of [['sourcePath','../source'],['sourcePath','archive/legacy-fattet'],
  ['projectRepository','ibraheemodeh/fattet-l3bet'],['projectRepository','IBRAHEEMODEH/BRAIN'],
  ['manifestPath','source/sample.txt']]){
  const original=f.registration[key];f.registration[key]=value;const pin=f.save();
  assert.equal(reviewProject(f.root,'verify',{identity:f.identity},f.relative,pin).reason,'INVALID_PRIVATE_REGISTRATION');
  f.registration[key]=original;f.save();
 }
 assert.equal(reviewProject(f.root,'verify',{identity:f.identity},'../private-registration.json',f.pin).ok,false);
});
test('public subprocess has no approve or execute mode',()=>{
 for(const mode of ['approve','execute']){
  const r=spawnSync(process.execPath,[path.join(__dirname,'../bin/project-snapshot.cjs'),mode,'--workspace','/tmp',
   '--registration','private.json','--registration-sha256','a'.repeat(64)],
   {input:'{}',encoding:'utf8'});assert.notEqual(r.status,0);
 }
});
