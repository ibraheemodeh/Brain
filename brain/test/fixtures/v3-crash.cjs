'use strict';
// Test-only deterministic crash/replay fixture; no production provider.
const db=require('../../v3/engine.cjs').open(process.argv[2]);
db.work({source:'1'.repeat(40),connect:async()=>({identity:'fixture',generate:async(p,r)=>{
 if(r==='developer')process.exit(17);
 return {text:JSON.stringify({decision:'OK',summary:r,note:'',...(r==='architect'?{tree:Object.fromEntries(require('../../team/program-tree.cjs').FIELDS.map(k=>[k,'sample '+k]))}:{})})};
}})});
