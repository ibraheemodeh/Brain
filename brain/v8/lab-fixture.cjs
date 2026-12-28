'use strict';
// Fictional maintenance software exercise; no reference to a real customer, service or file.
const {hash} = require('../v7/evidence.cjs');
const {bindingFor} = require('./gguf-council.cjs');
function fixture(){
  const project='fictional-lantern-works',revision='build-r27';
  const criteria=['archive from -10000 through -1 inclusive','routine from 0 through 4 inclusive','urgent from 5 through 19 inclusive','critical from 20 through 10000 inclusive'];
  const paths=['src/workorder-model.cjs','ui/runboard-rtl.html','docs/test-report.md'];
  const deps=[
    ['schema',[]],['catalog',['schema']],['stock',['schema','catalog']],['people',['schema']],
    ['permissions',['people']],['workorders',['catalog','people','permissions']],
    ['schedule',['workorders','stock']],['cost',['stock','workorders']],['backup',['schema','workorders']],
    ['restore',['backup','permissions']],['runboard',['schedule','cost']],['acceptance',['runboard','restore','permissions']]
  ];
  const demo=structuredClone(require('../v7/demo.json'));
  const job={...demo,project,revision,task:'Evaluate the fictional multimodule maintenance acceptance bundle.',
    criteria,modules:deps.map(([id,needs])=>({id,needs,covers:id==='workorders'?criteria:[]})),
    changedModules:['schema','workorders'],rtl:true,
    candidate:[[-1,-1],[4,0],[19,1],[10000,2]],
    oracle:[[-10000,-1,-1],[0,4,0],[5,19,1],[20,10000,2]],
    sources:[{id:'a',url:'https://one.example/a',body:'Fictional policy A: threshold 5; critical 20.',date:'2025-06-06'},
      {id:'b',url:'https://two.example/b',body:'Fictional review B: threshold 5; critical 20.',date:'2025-07-07'}],
    claims:[{key:'urgent',value:'5',citations:[{id:'a',quote:'threshold 5'},{id:'b',quote:'threshold 5'}]},
      {key:'critical',value:'20',citations:[{id:'a',quote:'critical 20'},{id:'b',quote:'critical 20'}]}],
    before:Object.fromEntries(paths.map(p=>[p,hash('before '+p)])),
    after:Object.fromEntries(paths.map(p=>[p,hash('after '+p)])),
    allowed:paths,locked:['frozen'],rollback:'Restore the prior fictional bundle and validate backup receipts.',
    decision:'Classify fictional maintenance priority using four fixed ranges.',
    alternative:'Reject an exclusive threshold because it loses the boundary.'
  };
  const policy={project,readOnly:false,allowed:[...paths],locked:['frozen'],since:'2025-01-01'};
  const receiptPolicy={project,ownerScope:'proposal',buildCurrent:revision,allowedPaths:[...paths],lockedPaths:['frozen'],requiresBackupForMigration:true};
  const pass=()=>({build:revision,status:'passed'});
  const receipt={project,synthetic:true,privateData:false,paid:false,proposedChanges:[...paths],
    checks:deps.map(([id,requires])=>({id,requires:[...requires],receipt:pass()})),
    releaseReceipt:pass(),migration:true,backupReceipt:pass()};
  return {job,policy,receipt,receiptPolicy,binding:bindingFor(job,policy,receipt,receiptPolicy)};
}
module.exports={fixture};
