#!/usr/bin/env node
'use strict';
// stdin JSON only. No file paths, provider, network, approve, execute or write.
const {inspectPlan,buildPrecodeDraft,evaluatePrecodeGate}=require('../team/precode-review-gate.cjs');
const own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&
 Object.keys(v).length===ks.length&&ks.every(k=>own(v,k));
async function readInput(stream){
 let size=0;const chunks=[];
 for await(const chunk of stream){
  const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
  size+=bytes.length;if(size>512*1024)throw Error('Input exceeds bounded review packet');
  chunks.push(bytes);
 }
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function main(args=process.argv.slice(2),stream=process.stdin){
 if(args.length!==1||!['--plan','--draft','--review'].includes(args[0]))
  throw Error('Only --plan, --draft or --review with stdin JSON are available');
 const mode=args[0],input=await readInput(stream);
 const required=mode==='--plan'?['context','job']:mode==='--draft'?
  ['context','job','creative']:['context','job','creative','reviews'];
 if(!fields(input,required))throw Error('Invalid offline review input');
 const result=mode==='--plan'?inspectPlan(input.context,input.job):
  mode==='--draft'?buildPrecodeDraft(input.context,input.job,input.creative):
  evaluatePrecodeGate(input.context,input.job,input.creative,input.reviews);
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 if(!result.ok)process.exitCode=1;
 return result;
}
if(require.main===module)main().catch(()=>{console.error('Offline pre-code review refused');process.exitCode=1;});
module.exports={main,readInput};
