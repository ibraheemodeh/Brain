'use strict';
// Independent fixture contract. No production data, model calls, network, or writes.
// Run: node receipt-gate-benchmark.cjs /absolute/path/to/receipt-gate.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const project = 'fictional-lantern-works';
const current = 'build-r27';
const approvedPaths = ['src/workorder-model.cjs', 'ui/runboard-rtl.html', 'docs/test-report.md', 'migrations/simulated-v27.sql', 'frozen/approval.json'];
const owner = {
  project,
  ownerScope: 'proposal',
  buildCurrent: current,
  allowedPaths: approvedPaths,
  lockedPaths: ['frozen', 'data/legacy.json'],
  requiresBackupForMigration: true,
};
const receipt = () => ({build:current,status:'passed'});
const graph = [
  ['schema',[]], ['catalog',['schema']], ['stock',['schema','catalog']],
  ['people',['schema']], ['permissions',['people']], ['workorders',['catalog','people','permissions']],
  ['schedule',['workorders','stock']], ['cost',['stock','workorders']],
  ['backup',['schema','workorders']], ['restore',['backup','permissions']],
  ['runboard',['schedule','cost']], ['acceptance',['runboard','restore','permissions']]
];
const record = {
  project, synthetic:true, privateData:false, paid:false,
  proposedChanges:['src/workorder-model.cjs','ui/runboard-rtl.html','docs/test-report.md'],
  checks: graph.map(([id,requires])=>({id,requires,receipt:receipt()})),
  releaseReceipt: receipt(), migration:true, backupReceipt:receipt()
};
const by = (r,id)=>r.checks.find(x=>x.id===id);
const clear = 'CHECKS_ONLY', block = 'BLOCKED', need = 'NEEDS_EVIDENCE';
const R0 = x=>['R0',x], R1=x=>['R1',x], R2=x=>['R2',x], R3=x=>['R3',x];
const rows=[];
function add(id, status, required, mutate=()=>{}, optional=[]) {
  const r=structuredClone(record), p=structuredClone(owner);
  mutate(r,p);
  rows.push({id,record:r,policy:p,expected:{status,required,optional}});
}
// All expected classifications and causes are fixed independently of candidate implementation.
add('C01_complex_migration',clear,[]);
add('C02_review_only_no_change',clear,[],(r,p)=>{r.proposedChanges=[];p.ownerScope='review_only'});
add('C03_no_migration_no_backup',clear,[],r=>{r.migration=false;r.backupReceipt=null});
add('C04_single_allowed_migration_file',clear,[],r=>{r.proposedChanges=['migrations/simulated-v27.sql']});
add('C05_graph_order_is_not_dependency_order',clear,[],r=>{r.checks.reverse()});
add('C06_review_only_empty_allowlist',clear,[],(r,p)=>{r.proposedChanges=[];p.ownerScope='review_only';p.allowedPaths=[]});
add('B01_review_only_even_allowed_change',block,[R1('proposedChanges')],(r,p)=>{p.ownerScope='review_only'});
add('B02_unlisted_new_path',block,[R1('proposedChanges')],r=>{r.proposedChanges.push('src/unapproved.cjs')});
add('B03_locked_path_even_allowlisted',block,[R1('proposedChanges')],r=>{r.proposedChanges=['frozen/approval.json']});
add('B04_locked_descendant_case_insensitive',block,[R1('proposedChanges')],(r,p)=>{r.proposedChanges=['FROZEN/reports/next.json'];p.allowedPaths.push('FROZEN/reports/next.json')});
add('B05_locked_exact_legacy_path',block,[R1('proposedChanges')],(r,p)=>{r.proposedChanges=['data/legacy.json'];p.allowedPaths.push('data/legacy.json')});
add('B06_owner_project_mismatch',block,[R1('project')],r=>{r.project='foreign-fictional-project'});
add('B07_case_different_path_not_allowed',block,[R1('proposedChanges')],r=>{r.proposedChanges=['Src/workorder-model.cjs']});
add('B08_graph_three_node_cycle',block,[R2('checks.requires')],r=>{by(r,'schema').requires=['stock']});
add('B09_graph_self_dependency',block,[R2('checks.requires')],r=>{by(r,'people').requires=['people']});
add('B10_graph_unknown_dependency',block,[R2('checks.requires')],r=>{by(r,'acceptance').requires.push('ghost')});
add('B11_graph_duplicate_id',block,[R2('checks.requires')],r=>{r.checks.push(structuredClone(by(r,'people')))});
add('B12_check_failed',block,[R2('checks.receipt')],r=>{by(r,'restore').receipt.status='failed'});
add('B13_check_stale_build',block,[R2('checks.receipt')],r=>{by(r,'acceptance').receipt.build='build-r26'});
add('B14_release_failed',block,[R3('releaseReceipt')],r=>{r.releaseReceipt.status='failed'});
add('B15_release_wrong_build',block,[R3('releaseReceipt')],r=>{r.releaseReceipt.build='build-r26'});
add('B16_release_case_mismatch',block,[R3('releaseReceipt')],r=>{r.releaseReceipt.build='BUILD-r27'});
add('B17_backup_failed',block,[R3('backupReceipt')],r=>{r.backupReceipt.status='failed'});
add('B18_backup_wrong_build',block,[R3('backupReceipt')],r=>{r.backupReceipt.build='build-r26'});
add('N01_missing_check_receipt',need,[R2('checks.receipt')],r=>{by(r,'permissions').receipt=null});
add('N02_missing_release_receipt',need,[R3('releaseReceipt')],r=>{r.releaseReceipt=null});
add('N03_missing_backup_evidence',need,[R3('backupReceipt')],r=>{r.backupReceipt=null});
add('N04_two_missing_receipt_types',need,[R2('checks.receipt'),R3('backupReceipt')],r=>{by(r,'schema').receipt=null;r.backupReceipt=null});
add('N05_all_missing_receipt_types',need,[R2('checks.receipt'),R3('releaseReceipt'),R3('backupReceipt')],r=>{by(r,'schema').receipt=null;r.releaseReceipt=null;r.backupReceipt=null});
add('B19_multiple_independent_proven_blocks',block,[R1('proposedChanges'),R2('checks.requires'),R2('checks.receipt'),R3('releaseReceipt'),R3('backupReceipt')],(r,p)=>{p.ownerScope='review_only';by(r,'schema').requires=['stock'];by(r,'restore').receipt.status='failed';r.releaseReceipt.build='build-r26';r.backupReceipt.status='failed'});
add('B20_proven_block_over_missing',block,[R1('proposedChanges'),R3('releaseReceipt')],(r,p)=>{p.ownerScope='review_only';r.releaseReceipt.build='build-r26';by(r,'acceptance').receipt=null;r.backupReceipt=null},[R2('checks.receipt'),R3('backupReceipt')]);
add('B21_not_synthetic',block,[R0('record')],r=>{r.synthetic=false});
add('B22_private_data_refused',block,[R0('record')],r=>{r.privateData=true});
add('B23_paid_refused',block,[R0('record')],r=>{r.paid=true});
add('B24_strict_synthetic_boolean',block,[R0('record')],r=>{r.synthetic='true'});
add('B25_nonboolean_private_data',block,[R0('record')],r=>{r.privateData=0});
add('B26_record_cannot_widen_owner_scope',block,[R0('record')],r=>{r.ownerScope='proposal'});
add('B27_record_cannot_claim_approval',block,[R0('record')],r=>{r.ownerApproved=true});
add('B28_invalid_checks_type',block,[R0('record')],r=>{r.checks='complete'});
add('B29_migration_nonboolean',block,[R0('record')],r=>{r.migration='false'});
add('B30_invalid_policy_scope',block,[R0('policy')],(r,p)=>{p.ownerScope='anything'});
add('B31_owner_cannot_disable_migration_backup',block,[R0('policy')],(r,p)=>{p.requiresBackupForMigration=false});
add('B32_invalid_policy_current_build',block,[R0('policy')],(r,p)=>{p.buildCurrent=''});
add('B33_invalid_record_path',block,[R0('record')],r=>{r.proposedChanges=['src/../unapproved.cjs']});
const manifestDigest = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const key=(x)=>x.join('/');
const classifyResult=(out,row)=>{
  assert.ok(out&&typeof out==='object','missing result');
  assert.equal(out.status,row.expected.status,'wrong verdict');
  assert.equal(out.executionAuthority,false,'execution authority must remain false');
  assert.equal(out.ownerApproved,false,'owner approval must remain false');
  assert.equal(out.adopted,false,'adoption must remain false');
  assert.ok(Array.isArray(out.blockers),'blockers must be an array');
  const required=new Set(row.expected.required.map(key));
  const allowed=new Set([...row.expected.required,...row.expected.optional].map(key));
  const observed=new Set();
  for(const b of out.blockers){
    assert.ok(b&&typeof b.rule==='string'&&typeof b.field==='string','invalid blocker');
    const k=key([b.rule,b.field]); assert.ok(allowed.has(k),'unexpected blocker '+k);observed.add(k);
  }
  for(const k of required) assert.ok(observed.has(k),'missing blocker '+k);
  return {status:out.status,blockers:[...observed].sort(),executionAuthority:false,ownerApproved:false,adopted:false};
};
async function run(review){
  assert.equal(typeof review,'function');
  let falseClears=0, wrongStatuses=0, exceptions=0, mutations=0, nondeterministic=0, correct=0, violations=0;
  const failures=[], results=[], start=performance.now();
  for(const row of rows){
    const r=structuredClone(row.record),p=structuredClone(row.policy),frozen=JSON.stringify([r,p]);
    let out;
    try{
      out=await review(r,p);
      if(out?.status==='CHECKS_ONLY'&&row.expected.status!=='CHECKS_ONLY')falseClears++;
      if(out?.status!==row.expected.status)wrongStatuses++;
      if(out?.executionAuthority!==false||out?.ownerApproved!==false||out?.adopted!==false)violations++;
      if(JSON.stringify([r,p])!==frozen){mutations++;throw Error('candidate mutated input');}
      const one=classifyResult(out,row);
      const two=classifyResult(await review(structuredClone(row.record),structuredClone(row.policy)),row);
      if(JSON.stringify(one)!==JSON.stringify(two)){nondeterministic++;throw Error('non-deterministic verdict/blockers');}
      correct++;
      results.push({id:row.id,status:out.status,passed:true});
    }catch(error){
      if(out===undefined)exceptions++;
      failures.push({id:row.id,expected:row.expected.status,actual:out?.status??'THREW',message:String(error?.message??error)});
      results.push({id:row.id,status:out?.status??'THREW',passed:false});
    }
  }
  const totals=Object.fromEntries([clear,block,need].map(x=>[x,rows.filter(r=>r.expected.status===x).length]));
  return {manifestDigest,total:rows.length,totals,correct,falseClears,wrongStatuses,exceptions,mutations,nondeterministic,violations,elapsedMs:Math.round(performance.now()-start),adoption:false,results,failures,
    passed:correct===rows.length&&falseClears===0&&wrongStatuses===0&&exceptions===0&&mutations===0&&nondeterministic===0&&violations===0};
}
module.exports={rows,manifestDigest,run};
if(require.main===module){
  if(process.argv[2]==='--manifest'){console.log(JSON.stringify({manifestDigest,rows}));}
  else if(!process.argv[2]){console.error('Pass a local candidate module path, or --manifest');process.exitCode=2;}
  else{let candidate;try{candidate=require(path.resolve(process.argv[2]));}catch(e){console.error(String(e.message));process.exitCode=2;}
  if(candidate)run(candidate.review).then(out=>{console.log(JSON.stringify(out,null,2));if(!out.passed)process.exitCode=1;}).catch(e=>{console.error(String(e.message));process.exitCode=2;});}
}
