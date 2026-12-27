'use strict';
const keys=['id','signature','title','failure','rootCause','prevention','reuseCheck'];
function shape(x,k){return x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===k.slice().sort().join('|')}
function validateDrafts(bundle,active){
 if(!shape(bundle,['schemaVersion','status','drafts'])||bundle.schemaVersion!==1||bundle.status!=='DRAFT_REVIEW_ONLY'||!Array.isArray(bundle.drafts)||!bundle.drafts.length||bundle.drafts.length>100)throw Error('Invalid draft bundle');
 if(!active||active.schemaVersion!==1||!Array.isArray(active.lessons))throw Error('Invalid active catalog');
 const ids=new Set(),sigs=new Set();
 for(const a of active.lessons){if(!/^BL-[0-9]{3}$/.test(a?.id)||typeof a.signature!=='string'||ids.has(a.id)||sigs.has(a.signature))throw Error('Invalid active identity');ids.add(a.id);sigs.add(a.signature)}
 for(const d of bundle.drafts){if(!shape(d,keys)||!/^([A-Z][A-Z0-9-]{5,95})-v[1-9][0-9]*$/.test(d.id)||/^BL-/.test(d.id)||!/^[a-z][a-z0-9-]{5,100}$/.test(d.signature)||keys.some(k=>typeof d[k]!=='string'||!d[k].trim()||d[k]!==d[k].trim()||d[k].length>1500||/[\x00-\x1f\x7f]/.test(d[k])))throw Error('Invalid draft');
 if(ids.has(d.id)||sigs.has(d.signature))throw Error('Duplicate identity');ids.add(d.id);sigs.add(d.signature)}
 return Object.freeze({status:'DRAFT_REVIEW_ONLY',count:bundle.drafts.length,activeImport:false,executionAuthority:false});
}
module.exports={validateDrafts};
