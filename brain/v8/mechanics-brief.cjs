'use strict';
// Brief-only assignment dispatch. Never include other proposals, answer keys or reviews.
const {digest}=require('./studio.cjs');
const roles={
  researcher:{upstream:'Owner brief, independently obtained sources.',produce:'For at least two independent products, report source kind, locator, exact observation or quote, its limit and a testable application.',withhold:'Do not propose the finished game or imply store descriptions are player sessions.'},
  designer:{upstream:'Owner brief. After first pass request the independent researcher evidence only.',produce:'Invent two product-specific mechanisms, not visual skins. Predict opposed outcomes for a shared action sequence and explain both tradeoffs. Later supply an original visual with the chosen mechanism.',withhold:'Do not use a prior finished concept or claim a digest proves that the artwork fits.'},
  architect:{upstream:'Owner brief and designer proposals. Freeze rules before candidate implementation.',produce:'Write a separate small transition model per concept. Name controls, independent numeric state readings, required milestone edges, reachable win and intentional budget-exhaustion loss.',withhold:'Do not derive the reference states from a developer candidate.'},
  developer:{upstream:'Owner brief and frozen design specification, after architecture review.',produce:'Build the design-time transition table for each proposed mechanism independently; identify at least one wrong move and keep terminal outcomes explicit.',withhold:'Do not inspect independent QA traces or change the frozen rules to match the table.'},
  qa:{upstream:'Owner brief and separately supplied frozen architecture; not the developer table.',produce:'Record from-start action traces and independent observed state, score and remaining budget. Cover wins, loss, refusal and each authored transition. Mark synthetic observations as such.',withhold:'Do not use candidate outputs as the expected oracle or claim real player sessions without observing them.'},
  auditor:{upstream:'Frozen subject and seven separate review records.',produce:'Check stale evidence, copied opinions, missing roles, grounded consequence difference, incorrect claims and unresolved objections.',withhold:'Do not waive a specialist veto, certify authorship or approve for the owner.'},
  documentation:{upstream:'Owner brief, proposed mechanisms, their measured consequences and research limitations.',produce:'Record which concept was preferred, rejected alternative, realized tradeoffs, evidence refs, reproducible study and outstanding owner decision.',withhold:'Do not record inferred originality, real-world validation, or adoption.'},
  brian:{upstream:'Owner brief, independent role handoffs and objections.',produce:'Reconcile one final recommendation, list weakest decision and exact blocker owner, and present the picture for owner review without authorizing implementation.',withhold:'Do not generate the designer solution or quietly replace missing specialist evidence.'}
};
function brief(x,role){
 const exact=['project','goal','constraints','controls','winScore','requiredEvent','synthetic','privateData','paid'];
 const id=s=>typeof s==='string'&&/^[\p{L}\p{N}_.-]{1,64}$/u.test(s);
 const words=s=>typeof s==='string'&&s.length<=1000&&s.trim()===s&&!/[\u0000-\u001f]/.test(s)&&(s.match(/[\p{L}\p{N}]/gu)||[]).length>=6;
 const list=(v,fn,min,max)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&[...v].every(fn)&&new Set(v).size===v.length;
 if(!Object.hasOwn(roles,role)||!x||Object.getPrototypeOf(x)!==Object.prototype||Object.keys(x).length!==exact.length||
   !exact.every(k=>Object.hasOwn(x,k))||!id(x.project)||!words(x.goal)||!list(x.constraints,words,1,16)||
   !list(x.controls,id,2,32)||!Number.isSafeInteger(x.winScore)||x.winScore<1||x.winScore>100000||!id(x.requiredEvent)||
   x.synthetic!==true||x.privateData!==false||x.paid!==false) throw Error('Invalid role-only synthetic brief');
 return {role,briefDigest:digest(x),brief:structuredClone(x),assignment:{...roles[role]},modelInvoked:false,executionAuthority:false};
}
module.exports={brief};
