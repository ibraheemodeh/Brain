'use strict';
// Standalone shipped policy has no enable switch. Historical transport/worker
// prototypes are disabled for normal execution. Tests are not owner authority.
const path=require('node:path');
const testRoot=path.resolve(__dirname,'../test');
const mainFile=require.main?.filename;
const relative=mainFile?path.relative(testRoot,mainFile):'';
const fixtureHarness=process.env.NODE_TEST_CONTEXT==='child-v8'&&
 (/^[a-z0-9-]+\.test\.cjs$/.test(relative)||relative==='fixtures/v3-crash.cjs');
const refusal='STANDALONE_LEGACY_EXECUTION_DISABLED';
function denyLegacy(){const e=Error(refusal);e.code=refusal;throw e;}
function historicalFixtureOnly(injected=true){
 if(!fixtureHarness||injected!==true)denyLegacy();
}
function isHistoricalFixtureHarness(){return fixtureHarness;}
module.exports=Object.freeze({denyLegacy,historicalFixtureOnly,isHistoricalFixtureHarness,refusal});
