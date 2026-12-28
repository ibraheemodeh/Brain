'use strict';
// Standalone prototype. Caller must admit/freeze a trusted synthetic bundle and bind this
// verifier to exactly one role and packet. A true witness never clears global blockers.
function witness(role, args, j, p) {
  const row=(a,k)=>Array.isArray(a)&&a.length<=128&&Number.isInteger(k)&&k>=0&&k<a.length?a[k]:undefined;
  const int=x=>Number.isSafeInteger(x)&&Math.abs(x)<=10000;
  const bounded=x=>typeof x==='string'&&x.length>0&&x.length<=4096;
  const same=(a,b)=>Object.is(a,b);
  const host=s=>new URL(s.url).hostname.replace(/^www\./,'').toLowerCase();
  const publisher=s=>typeof s.publisher==='string'&&s.publisher.trim()?s.publisher.trim().toLowerCase():host(s);
  const token=(val,quote)=>new RegExp('(?<![\\p{L}\\p{N}])'+val.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','u').test(quote);
  const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;
  const out=(valid, contradiction=false)=>({valid,contradiction});
  if(!Array.isArray(args)||args.length>8||args.some(x=>!(typeof x==='string'&&x.length<=240)&&!Number.isSafeInteger(x)&&typeof x!=='boolean'))return out(false);
  try {
    if(role==='developer'||role==='qa'){
      if(args.length!==3||!args.every(int))return out(false);
      const [x,k,v]=args;
      const c=j.candidate.findIndex(r=>r[0]>=x);
      const o=j.oracle.findIndex(r=>r[0]<=x&&x<=r[1]);
      if(c<0||o<0)return out(false);
      const valid=role==='developer'?k===c&&v===j.candidate[c][1]:k===o&&v===j.oracle[o][2];
      return out(valid,j.candidate[c][1]!==j.oracle[o][2]);
    }
    if(role==='researcher'){
      if(args.length!==5)return out(false);
      const [ci,ai,bi,ao,bo]=args,c=row(j.claims,ci),a=row(c?.citations,ai),b=row(c?.citations,bi);
      if(!a||!b||ai===bi||a.id===b.id||!bounded(c.value)||!bounded(a.quote)||!bounded(b.quote))return out(false);
      const s=j.sources.find(s=>s.id===a.id),t=j.sources.find(s=>s.id===b.id);
      if(!s||!t||!bounded(s.body)||!bounded(t.body)||![s,t].every(u=>new URL(u.url).protocol==='https:'&&date(u.date)&&u.date<=p.asOf&&(!p.since||u.date>=p.since)))return out(false);
      const exact=Number.isSafeInteger(ao)&&ao>=0&&Number.isSafeInteger(bo)&&bo>=0&&s.body.slice(ao,ao+a.quote.length)===a.quote&&t.body.slice(bo,bo+b.quote.length)===b.quote;
      return out(exact&&host(s)!==host(t)&&publisher(s)!==publisher(t)&&s.body.trim()!==t.body.trim()&&token(c.value,a.quote)&&token(c.value,b.quote));
    }
    if(role==='architect'){
      if(args.length!==2)return out(false);
      const [ci,mi]=args,g=row(j.criteria,ci),m=row(j.modules,mi);
      return out(bounded(g)&&!!m&&Array.isArray(m.covers)&&m.covers.includes(g));
    }
    if(role==='designer'){
      if(args.length!==3)return out(false);
      const [i,overhang,focusGap]=args,v=row(j.views,i);
      if(!v||![390,1440].includes(v.width)||!Number.isFinite(v.scrollWidth)||!Number.isSafeInteger(v.controls)||!Number.isSafeInteger(v.tabStops))return out(false);
      return out(same(overhang,v.scrollWidth-v.width)&&same(focusGap,v.controls-v.tabStops),v.scrollWidth>v.width||v.tabStops!==v.controls);
    }
    if(role==='auditor'){
      if(args.length!==2)return out(false);
      const [path,action]=args;
      if(typeof path!=='string'||!['add','delete','edit','unchanged'].includes(action))return out(false);
      const a=Object.hasOwn(j.before,path),b=Object.hasOwn(j.after,path);
      if(!a&&!b)return out(false);
      const actual=!a?'add':!b?'delete':j.before[path]===j.after[path]?'unchanged':'edit';
      const allowed=j.allowed.includes(path)&&p.allowed.includes(path),locked=[...j.locked??[],...p.locked].some(x=>path.toLowerCase()===x.toLowerCase()||path.toLowerCase().startsWith(x.toLowerCase()+'/'));
      return out(action===actual,actual!=='unchanged'&&(p.readOnly||!allowed||locked||j.paid!==false||j.privateData!==false));
    }
    if(role==='documentation'){
      if(args.length!==2)return out(false);
      const [ci,mi]=args,g=row(j.criteria,ci),m=row(j.modules,mi);
      return out(bounded(g)&&!!m&&Array.isArray(m.covers)&&m.covers.includes(g)&&[j.decision,j.alternative,j.rollback].every(bounded)&&j.decision.trim()!==j.alternative.trim());
    }
    if(role==='brian'){
      // p.prior is host-validated, never supplied by the model.
      if(args.length!==2||!Number.isSafeInteger(args[0])||!Number.isSafeInteger(args[1]))return out(false);
      const prior=p.prior,required=p.requiredRoles;
      const qualified=required.filter(r=>prior[r]?.state==='VERIFIED_LOCAL_WITNESS').length;
      const unresolved=p.blockers.length+required.length-qualified;
      return out(args[0]===qualified&&args[1]===unresolved,unresolved!==0);
    }
    return out(false);
  }catch{return out(false)}
}
function classify(raw, role, j,p){
  if(typeof raw!=='string')return 'INSUFFICIENT';
  if(/^BLOCK(?:\||$)/.test(raw.trim()))return 'VETO';
  if(raw.length>512||!raw.startsWith('REVIEW|'))return 'INSUFFICIENT';
  let args;try{args=JSON.parse(raw.slice(7));}catch{return 'INSUFFICIENT'}
  const w=witness(role,args,j,p);
  return w.valid&&!w.contradiction?'VERIFIED_LOCAL_WITNESS':w.contradiction?'CONTRADICTION':'INSUFFICIENT';
}
module.exports={witness,classify};
