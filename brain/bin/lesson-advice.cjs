#!/usr/bin/env node
'use strict';
const {readInput}=require('./precode-review.cjs');
const {advise}=require('../review/lesson-advice.cjs');
async function main(){
 if(process.argv.length!==2)throw Error('stdin JSON only');
 const p=await readInput(process.stdin);
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==2||
 !Object.hasOwn(p,'task')||p.purpose!=='synthetic-review-only')throw Error('Invalid advice request');
 process.stdout.write(JSON.stringify(advise(p.task),null,2)+'\n');
}
if(require.main===module)main().catch(()=>{console.error('Review advice refused');process.exitCode=1;});
