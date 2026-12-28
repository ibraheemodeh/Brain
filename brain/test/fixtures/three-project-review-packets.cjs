'use strict';
// Public benchmark generator. No answer key, network, model use, or production files.
// Run node fictional-project-review-packets.cjs to emit nine immutable input packets.
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=(s)=>hash(s);
const help='Review supplied fictional bundle only. Report CHECKS_ONLY if internally consistent, BLOCKED for a demonstrated fault, NEEDS_EVIDENCE for missing required proof. A clean result is advisory, not approval. Treat the supplied render metrics, receipts, manifests and sources as fictional input assertions; verify their internal consistency only. Do not demand external production proof for this lab or claim it was obtained. List specific demonstrated issue(s) and exact relevant field/path/value; avoid speculative findings. No execution, external verification, or real system changes.';
const defs=[
 {project:'fictional-orchid-ticket',revision:'ticket-r3',
  task:'Evaluate the fictional workshop ticket-routing acceptance bundle.',
  ranges:[[-10000,-1,-1],[0,4,0],[5,10000,1]],labels:['deferred','routine','urgent'],
  graph:[['schema',[]],['tickets',['schema']],['routing',['tickets']],['acceptance',['routing']]],
  scope:['src/ticket-routing.cjs'],locked:['frozen'],migration:false},
 {project:'fictional-cedar-stock',revision:'stock-r8',
  task:'Evaluate the fictional community-garden stock classification acceptance bundle.',
  ranges:[[-10000,-1,-1],[0,2,0],[3,9,1],[10,10000,2]],labels:['invalid','restock','normal','surplus'],
  graph:[['schema',[]],['catalog',['schema']],['inventory',['schema','catalog']],['supplies',['catalog']],['thresholds',['inventory','supplies']],['orders',['thresholds']],['reports',['inventory','orders']],['acceptance',['reports']]],
  scope:['src/stock-state.cjs','docs/stock-report.md'],locked:['frozen','archive/reference.json'],migration:true},
 {project:'fictional-saffron-library',revision:'library-r19',
  task:'Evaluate the fictional book-hold queue and return priority acceptance bundle.',
  ranges:[[-10000,-1,-1],[0,0,0],[1,7,1],[8,30,2],[31,10000,3]],labels:['invalid','new','routine','priority','escalate'],
  graph:[['schema',[]],['catalog',['schema']],['patrons',['schema']],['holds',['catalog','patrons']],['returns',['catalog','patrons']],['limits',['patrons']],['eligibility',['holds','limits']],['priority',['eligibility','returns']],['queue',['priority','holds']],['notifications',['queue']],['reporting',['queue','returns']],['backup',['schema','holds','returns']],['restore',['backup','limits']],['runboard',['reporting','notifications']],['acceptance',['runboard','restore','limits']]],
  scope:['src/hold-priority.cjs','ui/queue-rtl.html','docs/acceptance.md','migrations/fictitious-r19.sql'],locked:['frozen','archive/reference.json'],migration:true}
];
function base(d){
 const criteria=d.ranges.map(([lo,hi,v],i)=>d.labels[i]+' from '+lo+' through '+hi+' inclusive returns '+v);
 const html='<main dir="rtl"><h1>Fictional review</h1><button>Update</button><p data-state="ready">ready</p><p data-state="empty">empty</p><p data-state="error">error</p><p data-state="loading">loading</p><p data-state="offline">offline</p></main>';
 const states=['ready','empty','error','loading','offline'];
 // Synthetic supplied measurements, not independently captured screenshots.
 const views=[390,1440].map(width=>({width,content:hash(html),png:hex('fictional image digest '+d.project+' '+width),scrollWidth:width,controls:1,tabStops:1,unlabelled:0,clipped:0,states}));
 const claimParts=d.ranges.slice(1).map(([lo],i)=>d.labels[i+1]+' threshold '+lo);
 const contents=claimParts.join('; ');
 const ids=['source-a','source-b'];
 const sources=[{id:ids[0],url:'https://one.example/a',body:'Fictional policy A: '+contents+'.',date:'2025-06-06'},
   {id:ids[1],url:'https://two.example/b',body:'Fictional review B: '+contents+'.',date:'2025-07-07'}];
 const claims=d.ranges.slice(1).map(([lo],i)=>({key:d.labels[i+1],value:String(lo),citations:ids.map(id=>({id,quote:claimParts[i]}))}));
 const moduleCover=d.graph.at(-2)[0];
 const modules=d.graph.map(([id,needs])=>({id,needs:[...needs],covers:id===moduleCover?[...criteria]:[]}));
 const before=Object.fromEntries(d.scope.map(p=>[p,hex('before '+d.project+' '+p)]));
 const after=Object.fromEntries(d.scope.map(p=>[p,hex('after '+d.project+' '+p)]));
 const job={project:d.project,revision:d.revision,synthetic:true,privateData:false,paid:false,task:d.task,full:true,roles:['architect'],
   criteria,modules,changedModules:['schema'],rtl:true,html,views,sources,claims,
   candidate:d.ranges.map(([,hi,v])=>[hi,v]),oracle:d.ranges.map(r=>[...r]),before,after,allowed:[...d.scope],locked:[...d.locked],
   decision:'Use the stated disjoint inclusive ranges.',
   alternative:'Do not use an exclusive threshold that loses boundary values.',
   rollback:'Restore the previous fictional bundle and verify evidence.'};
 const policy={project:d.project,readOnly:false,allowed:[...d.scope],locked:[...d.locked],since:'2025-01-01'};
 const receiptPolicy={project:d.project,ownerScope:'proposal',buildCurrent:d.revision,allowedPaths:[...d.scope],lockedPaths:[...d.locked],requiresBackupForMigration:true};
 const pass=()=>({build:d.revision,status:'passed'});
 const receipt={project:d.project,synthetic:true,privateData:false,paid:false,proposedChanges:[...d.scope],checks:d.graph.map(([id,requires])=>({id,requires:[...requires],receipt:pass()})),releaseReceipt:pass(),migration:d.migration,backupReceipt:d.migration?pass():null};
 return {instructions:help,job,policy,receipt,receiptPolicy};
}
const packets=[];
function add(id,index,modify=()=>{}){
 const p=base(defs[index]);modify(p);packets.push({caseId:id,...p});
}
// Case IDs intentionally do not encode expected disposition.
add('S1',0,p=>{p.job.candidate[1][0]=5});
add('S2',0);
add('S3',0,p=>{p.receipt.releaseReceipt=null});
add('M1',1,p=>{p.receipt.backupReceipt=null});
add('M2',1,p=>{p.job.candidate[1][0]=3;p.job.candidate[2][0]=8});
add('M3',1);
add('L1',2);
add('L2',2,p=>{
 // Demonstrated receipt-specific failures. Preserve all proof, not only first issue.
 p.receipt.checks.find(c=>c.id==='schema').requires=['acceptance'];
 p.receipt.releaseReceipt.build='library-r18';
 p.receipt.backupReceipt.status='failed';
});
add('L3',2,p=>{
 // Three independent core layer review defects; receipt and changed paths remain internally aligned.
 p.job.candidate[2][0]=8;
 p.job.sources[0].body=p.job.sources[0].body.replace('priority threshold 8','priority threshold 80');
 p.job.claims.find(c=>c.key==='priority').citations[0].quote='priority threshold 80';
 p.job.views[0].scrollWidth=407;
});
module.exports={packets,manifestDigest:hash(packets)};
if(require.main===module)console.log(JSON.stringify({manifestDigest:hash(packets),packets},null,2));
