#!/usr/bin/env node
'use strict';
// No arguments can activate a model, arbitrary project, filesystem path,
// network lookup, or command. This status is not permission or verification.
const {validatePolicy,resolveOfflineScope,historicalImportReference}=require('../core/standalone-scope.cjs');
const {validPolicy}=require('../team/creative-review.cjs');
const packaged=require('../policy/standalone-scope.json');
function main(args=process.argv.slice(2)){
 if(!Array.isArray(args)||args.length!==1||args[0]!=='check')
  throw Error('Only standalone-review.cjs check is available in this offline candidate');
 if(!validatePolicy().ok||!validPolicy())throw Error('Offline review policy mismatch');
 const b=packaged.operationalBaseline;
 const binding=resolveOfflineScope({projectId:b.projectId,repository:b.repository,
  branch:b.branch,sourceSha:b.observedImportHead,intent:'offline-review'});
 if(!binding.ok)throw Error('Offline scope unavailable');
 const result={status:'OFFLINE_POLICY_CHECK_ONLY',binding,historical:historicalImportReference(),
  creativePolicyValidated:true,legacyExecutorWired:false,
  ownerApproved:false,implementationAuthorized:false,releaseAuthorized:false};
 process.stdout.write(JSON.stringify(result,null,2)+'\n');return result;
}
if(require.main===module){
 try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={main};
