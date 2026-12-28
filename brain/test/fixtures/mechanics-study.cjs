'use strict';
// Synthetic exam material only. The reviewer panel below is generated test data.
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {digest}=require('../../v8/studio.cjs');
const {roles}=require('../../v8/product-review.cjs');
const {mechanics}=require('../../v8/mechanics.cjs');
const picture=join(__dirname,'../../v8/mobile.png');
const draw=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const replay=(a,steps)=>steps.map(([action,state])=>{const {score,budget}=a.states.find(s=>s.id===state);return {action,state,score,budget};});
const panels=(x,p)=>{x.reviews=[];const {subject}=mechanics(x,p);x.reviews=roles.map(role=>({role,reviewer:'panel-'+role,subject,decision:'OK',reason:'Synthetic observation supplied by '+role}));};
function fixture(){
  const common={start:'wharf',states:[['wharf',0,2],['gauged',0,2],['full',2,0],['dry',0,0]].map(([id,score,budget])=>({id,score,budget})),
    forbidden:[['wharf','crank']],events:[{role:'designer',from:'wharf',action:'read',to:'gauged',event:'inspect-tide'}]};
  const a={...structuredClone(common),id:'lift',spec:[['wharf','read','gauged'],['gauged','crank','full'],['gauged','divert','dry']]};
  const b={...structuredClone(common),id:'cistern',spec:[['wharf','read','gauged'],['gauged','crank','dry'],['gauged','divert','primed'],['primed','crank','full']]};
  b.states.push({id:'primed',score:1,budget:1});
  const p={project:'tide-study',goal:'Supply two measures of water before reserves run out.',constraints:['Keep the reservoir visible.'],
    synthetic:true,privateData:false,paid:false,controls:['read','crank','divert'],winScore:2,requiredEvent:'inspect-tide',concepts:[a,b]};
  const sources=['Garden Bay','Dune Water'].map((product,i)=>({id:'source'+i,product,publisher:'Fictional publisher '+i,
    kind:'publisher-description',body:i===0?'Garden Bay handbook uses a gauge before pumping to show reservoir capacity.':'Dune Water guide previews the wheel effect before committing a move.',quote:i===0?'uses a gauge before pumping':'previews the wheel effect',locator:'fixture manual page '+i}));
  const data=[['Raise the bucket directly after reading the gauge.','First lift is decisive and cannot refill a missed bucket.','win',
    [[['crank','wharf']],[['read','gauged'],['crank','full']],[['read','gauged'],['divert','dry']]]],
    ['Prime a buffer before the tide wheel can lift water.','Priming protects a later lift but spends one action.','loss',
    [[['crank','wharf']],[['read','gauged'],['crank','dry']],[['read','gauged'],['divert','primed'],['crank','full']]]]];
  const x={project:p.project,goal:p.goal,constraints:[...p.constraints],policyDigest:digest(p),sources,chosen:'cistern',
    visual:draw(picture),rationale:'The priming option makes the buffer visible before lifting water.',
    concepts:p.concepts.map((c,i)=>({id:c.id,mechanic:data[i][0],tradeoff:data[i][1],prediction:{actions:['read','crank'],outcome:data[i][2]},
      evidence:sources.map((s,k)=>({source:s.id,application:['Make the available tide readable.','Expose the effect on the next lift.'][k],limitation:'No actual player feedback in this fixture.'})),
      candidate:structuredClone(c.spec),traces:data[i][3].map(t=>replay(c,t))})),reviews:[]};
  panels(x,p);return {x,p};
}
module.exports={fixture,replay,panels,picture};
if(require.main===module){const sample=fixture();const k=process.argv[2];if(!['brief','policy','draft','reviewed'].includes(k))throw Error('Use brief, policy, draft or reviewed (synthetic only)');if(k==='draft')sample.x.reviews=[];const {concepts,...brief}=sample.p;console.log(JSON.stringify(k==='brief'?brief:k==='policy'?sample.p:sample.x,null,2));}
