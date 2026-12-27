#!/usr/bin/env node
'use strict';
const {reviewProject}=require('../core/project-snapshot.cjs');
const {readInput}=require('./precode-review.cjs');
async function main(){
 const [mode,flag,root,rflag,registration,hflag,pin,...extra]=process.argv.slice(2);
 if(!['verify','plan','review'].includes(mode)||flag!=='--workspace'||!root||rflag!=='--registration'||!registration||hflag!=='--registration-sha256'||!pin||extra.length)
  throw Error('Only verify, plan, review --workspace <absolute local directory> --registration <relative private JSON> --registration-sha256 <hex pin> and stdin JSON');
 const result=reviewProject(root,mode,await readInput(process.stdin),registration,pin);
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 if(!result.ok)process.exitCode=1;
}
if(require.main===module)main().catch(()=>{console.error('Read-only project snapshot refused');process.exitCode=1;});
