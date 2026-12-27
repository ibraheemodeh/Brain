'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {POLICY,hash,validate,enqueue,inspectForReview}=require('../core/local-lesson-candidates.cjs');
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'private-learning-'));fs.chmodSync(dir,0o700);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const bytes={activeCatalog:Buffer.from(JSON.stringify({schemaVersion:1,lessons:[{id:'BL-001',signature:'historical-rule'}]})),sourceManifest:Buffer.from('synthetic source manifest'),archive:Buffer.from('synthetic witness bundle'),validationOutput:Buffer.from('local exercise 2 passed')};
 const context={policy:POLICY,sourceManifestSha256:hash(bytes.sourceManifest),activeCatalogSha256:hash(bytes.activeCatalog)};
 const evidence=(type,b)=>({type,sha256:hash(b),bytes:b.length});
 const candidate={schemaVersion:1,id:'LOCAL-QA-CANDIDATE-v1',signature:'unique-case-count',title:'Count unique cases',failure:'Repeated checks inflate totals',rootCause:'Counted executions',prevention:'Deduplicate stable obligations',reuseCheck:'Are repeated tests excluded?',source:{boundary:'local-synthetic-qa',manifestSha256:context.sourceManifestSha256,policy:POLICY},evidence:{archive:evidence('local-offline-archive',bytes.archive),validationOutput:evidence('local-validation-output',bytes.validationOutput)},exercise:{kind:'local-independent-synthetic-check',passed:2,failed:0,outputSha256:hash(bytes.validationOutput)},limitations:['Evidence integrity only; human review pending.']};
 return {dir,bytes,context,candidate};
}
test('saved candidate reopens as pending only; original catalog unchanged',t=>{
 const f=fixture(t),before=Buffer.from(f.bytes.activeCatalog);const r=enqueue(f.dir,f.candidate,f.context,f.bytes);
 assert.equal(r.status,'PENDING_HUMAN_TEAM_REVIEW');
 assert.deepEqual(inspectForReview(f.dir,f.candidate.id,r.candidateSha256,f.context,f.bytes),r);
 assert.deepEqual(f.bytes.activeCatalog,before);
 assert.equal(fs.readdirSync(f.dir).length,1);
});
test('duplicate ID and duplicate signature and duplicate archive refuse',t=>{
 const f=fixture(t);enqueue(f.dir,f.candidate,f.context,f.bytes);
 assert.throws(()=>enqueue(f.dir,f.candidate,f.context,f.bytes),/Duplicate/);
 const c=structuredClone(f.candidate);c.id='LOCAL-QA-SECOND-v1';assert.throws(()=>enqueue(f.dir,c,f.context,f.bytes),/Duplicate/);
 c.signature='new-distinct-signature';assert.throws(()=>enqueue(f.dir,c,f.context,f.bytes),/Duplicate/);
});
test('historical active ID and signature refuse',t=>{
 const f=fixture(t);f.candidate.id='BL-001';assert.throws(()=>validate(f.candidate,f.context,f.bytes),/ID/);
 f.candidate.id='LOCAL-QA-CANDIDATE-v1';f.candidate.signature='historical-rule';assert.throws(()=>validate(f.candidate,f.context,f.bytes),/Historical/);
});
test('stale source, catalog, review identity refused',t=>{
 const f=fixture(t);const r=enqueue(f.dir,f.candidate,f.context,f.bytes);
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,'0'.repeat(64),f.context,f.bytes),/Stale/);
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,r.candidateSha256,{...f.context,sourceManifestSha256:'0'.repeat(64)},f.bytes),/Stale/);
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,r.candidateSha256,{...f.context,activeCatalogSha256:'0'.repeat(64)},f.bytes),/Stale/);
});
test('tampered evidence and wrong type/length refuse',t=>{
 const f=fixture(t);const r=enqueue(f.dir,f.candidate,f.context,f.bytes);
 const changed=Buffer.from(f.bytes.archive);changed[0]^=1;
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,r.candidateSha256,f.context,{...f.bytes,archive:changed}),/hash mismatch/);
 f.candidate.evidence.archive.type='remote-ci';assert.throws(()=>validate(f.candidate,f.context,f.bytes),/type/);
});
test('tampered stored record refuses rather than rebuilding',t=>{
 const f=fixture(t);const r=enqueue(f.dir,f.candidate,f.context,f.bytes);
 const p=path.join(f.dir,fs.readdirSync(f.dir)[0]);const bad=JSON.parse(fs.readFileSync(p));bad.candidate.title='Changed';fs.writeFileSync(p,JSON.stringify(bad));
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,r.candidateSha256,f.context,f.bytes),/Corrupt/);
});
test('fabricated external CI/approval fields and invalid exercise disallowed',t=>{
 const f=fixture(t);assert.throws(()=>validate({...f.candidate,approved:true},f.context,f.bytes),/schema/);
 assert.throws(()=>validate({...f.candidate,ciRun:'fabricated'},f.context,f.bytes),/schema/);
 f.candidate.exercise.failed=1;assert.throws(()=>validate(f.candidate,f.context,f.bytes),/exercise/);
});
test('queue lock fails closed without touching existing record',t=>{
 const f=fixture(t);fs.writeFileSync(path.join(f.dir,'queue.lock'),'lock');
 assert.throws(()=>enqueue(f.dir,f.candidate,f.context,f.bytes),/locked/);
 assert.equal(fs.readFileSync(path.join(f.dir,'queue.lock'),'utf8'),'lock');
});
test('no source policy bypass',t=>{
 const f=fixture(t);f.candidate.source.boundary='production';assert.throws(()=>validate(f.candidate,f.context,f.bytes),/source boundary/);
});
test('rehashed stored content still fails retained review identity',t=>{
 const f=fixture(t);const r=enqueue(f.dir,f.candidate,f.context,f.bytes);
 const p=path.join(f.dir,fs.readdirSync(f.dir)[0]);const changed=JSON.parse(fs.readFileSync(p));changed.candidate.title='Rehashed change';
 const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
 changed.candidateSha256=hash(Buffer.from(canonical(changed.candidate)));fs.writeFileSync(p,JSON.stringify(changed));
 assert.throws(()=>inspectForReview(f.dir,f.candidate.id,r.candidateSha256,f.context,f.bytes),/Stale/);
});
test('source manifest bytes must match trusted source even if candidate claims current',t=>{
 const f=fixture(t);assert.throws(()=>validate(f.candidate,f.context,{...f.bytes,sourceManifest:Buffer.from('other source bytes')}),/hash mismatch/);
});
