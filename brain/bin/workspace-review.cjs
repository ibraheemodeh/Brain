#!/usr/bin/env node
'use strict';
const {workspaceReview}=require('../core/offline-workspace.cjs');
const {readInput}=require('./precode-review.cjs');
async function main(){
 const [mode,flag,root,...other]=process.argv.slice(2);
 if(!['scope','plan','draft','review'].includes(mode)||flag!=='--sandbox'||!root||other.length)
  throw Error('Only scope, plan, draft or review --sandbox <absolute directory> with stdin JSON');
 const result=workspaceReview(root,mode,await readInput(process.stdin));
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 if(!result.ok)process.exitCode=1;
}
if(require.main===module)main().catch(()=>{console.error('Offline workspace review refused');process.exitCode=1;});
