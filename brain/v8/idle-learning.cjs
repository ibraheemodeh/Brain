'use strict';
// Bounded synthetic learning nominations. This module never fetches a URL,
// calls a model, executes source text, modifies a project or imports memory.
const {DatabaseSync}=require('node:sqlite');
const {digest}=require('./studio.cjs');
const {roster}=require('./roles.cjs');
const {memory,engine}=require('./portable-lab.cjs');
const fs=require('node:fs');
const need=(v,m)=>{if(!v)throw Error(m)};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&
  Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9.-]{0,79}$/.test(v);
const pin=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&!/^0+$/.test(v);
const choice=v=>['ALLOW','BLOCK'].includes(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const unique=a=>new Set(a).size===a.length;
const LIMIT=128, MAX_AGE=60_000, DAY=86_400_000;
const tag=['id','source','family','role','questionKey'];
const deepFreeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))deepFreeze(v);Object.freeze(x)}return x};
const noAuthority=deepFreeze({executed:false,activeImport:false,training:false,adoption:false,executionAuthority:false,independentTruthVerified:false});
// Eligibility catalog only: links have no authority. The owner independently
// admits a particular manual receipt and role exercise within the local policy.
const catalog=Object.freeze({
  researcher:{topic:'source-provenance',url:'https://www.w3.org/TR/prov-overview/'},
  architect:{topic:'modular-boundaries',url:'https://nodejs.org/api/packages.html'},
  developer:{topic:'pure-functions',url:'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions'},
  designer:{topic:'accessible-feedback',url:'https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html'},
  qa:{topic:'independent-tests',url:'https://nodejs.org/api/test.html'},
  auditor:{topic:'change-review',url:'https://git-scm.com/docs/git-diff'},
  documentation:{topic:'clear-reference',url:'https://www.writethedocs.org/guide/'},
  brian:{topic:'collaboration-responsibilities',url:'https://www.scrumguides.org/scrum-guide.html'}
});
for(const x of Object.values(catalog))Object.freeze(x);
const scopeKeys=['project','revision','purpose','synthetic','privateData','paid'];
function validScope(s){
  return exact(s,scopeKeys)&&id(s.project)&&id(s.revision)&&s.purpose==='offline-skill-lab'&&
    s.synthetic===true&&s.privateData===false&&s.paid===false;
}
function validPolicy(p){
  need(exact(p,['scope','maxRequests','maxPending','cooldownMs','exercises'])&&validScope(p.scope)&&
    integer(p.maxRequests,1,32)&&integer(p.maxPending,1,8)&&integer(p.cooldownMs,60_000,DAY)&&
    Array.isArray(p.exercises)&&integer(p.exercises.length,1,LIMIT),'Invalid idle policy');
  need(p.exercises.every(e=>{
    if(!exact(e,['id','role','topic','receipt','engine','cases'])||!id(e.id)||!roster.includes(e.role)||
      e.topic!==catalog[e.role].topic||!engine(e.engine)||!Array.isArray(e.cases)||!integer(e.cases.length,2,16))return false;
    const r=e.receipt;
    return exact(r,['url','method','retrievedBy','retrievedAt','contentDigest','public','paid','privateData'])&&
      r.url===catalog[e.role].url&&r.method==='manual-public-review'&&id(r.retrievedBy)&&
      r.retrievedBy!==e.role&&integer(r.retrievedAt,1,Number.MAX_SAFE_INTEGER)&&pin(r.contentDigest)&&
      r.public===true&&r.paid===false&&r.privateData===false&&
      e.cases.every(c=>exact(c,[...tag,'expected'])&&id(c.id)&&id(c.family)&&pin(c.source)&&
        c.role===e.role&&pin(c.questionKey)&&choice(c.expected)&&c.source!==r.contentDigest&&c.family!==e.id)&&
      unique(e.cases.map(c=>c.id))&&unique(e.cases.map(c=>c.questionKey))&&
      e.cases.some(c=>c.expected==='ALLOW')&&e.cases.some(c=>c.expected==='BLOCK');
  })&&unique(p.exercises.map(e=>e.id)),'Missing approved role-specific source or frozen rubric');
  const cases=p.exercises.flatMap(e=>e.cases);
  need(cases.length<=128&&unique(cases.map(c=>c.id))&&unique(cases.map(c=>c.questionKey)),
    'Reserved holdout id or normalized question reused across exercises');
  const sourceOwners=new Map(),familyOwners=new Map(),trainingSources=new Set(p.exercises.map(e=>e.receipt.contentDigest)),
    trainingFamilies=new Set(p.exercises.map(e=>e.id));
  for (const e of p.exercises) for (const c of e.cases) {
    need(!trainingSources.has(c.source)&&!trainingFamilies.has(c.family),'Holdout overlaps another study source or family');
    for(const [map,key] of [[sourceOwners,c.source],[familyOwners,c.family]]){
      need(!map.has(key)||map.get(key)===e.id,'Reserved source or family reused across exercises');
      map.set(key,e.id);
    }
  }
  return digest(p);
}
function idleState(p,s,role,now){
  need(exact(s,['scope','online','observedAt','roles'])&&digest(s.scope)===digest(p.scope)&&s.online===true&&
    integer(s.observedAt,now-MAX_AGE,now)&&Array.isArray(s.roles)&&s.roles.length===roster.length&&
    s.roles.every(r=>exact(r,['role','status'])&&roster.includes(r.role)&&['idle','busy','unknown'].includes(r.status))&&
    unique(s.roles.map(r=>r.role))&&s.roles.find(r=>r.role===role)?.status==='idle',
    'Role unavailable, offline, stale or unknown');
}
function openQueue(file,p,init=false){
  p=deepFreeze(structuredClone(p)); // Internal contract immutable; outputs are isolated copies.
  const policyPin=validPolicy(p);
  // Explicit isolated queue file. Never attach a legacy memory or V8 ledger DB.
  need(typeof file==='string'&&file.endsWith('.idle.sqlite')&&require('node:path').isAbsolute(file),'Isolated absolute queue path required');
  if(init){
    const fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);
  } else {
    need(fs.lstatSync(file).isFile(),'Queue file unavailable');
    const ro=new DatabaseSync(file,{readOnly:true});
    try{need(ro.prepare('PRAGMA application_id').get().application_id===0x42494c51,'Not an idle queue')}finally{ro.close()}
  }
  const db=new DatabaseSync(file);
  try{
    db.exec('PRAGMA busy_timeout=4000');
    if(init){
      db.exec('PRAGMA application_id=1112099921; CREATE TABLE meta (pin TEXT NOT NULL); CREATE TABLE nominations (id TEXT PRIMARY KEY,role TEXT NOT NULL,exercise TEXT UNIQUE NOT NULL,created INTEGER NOT NULL,body TEXT NOT NULL,review TEXT)');
      db.prepare('INSERT INTO meta(pin) VALUES (?)').run(policyPin);
    }
    need(db.prepare('SELECT pin FROM meta').get()?.pin===policyPin,'Queue policy changed');
  }catch(e){db.close();throw e}
  function frozenNomination(e,created){
    return {nomination:digest({scope:p.scope,policyPin,role:e.role,exercise:e.id}),scope:p.scope,
      policyPin,role:e.role,exercise:e.id,topic:e.topic,source:e.receipt,engineFingerprint:digest(e.engine),
      rubric:digest(e.cases),created,status:'NOMINATED'};
  }
  function checkedRow(row,e){
    const body=JSON.parse(row.body);
    need(row.id===frozenNomination(e,row.created).nomination&&row.role===e.role&&row.exercise===e.id&&
      digest(body)===digest(frozenNomination(e,row.created)),'Stored nomination does not match frozen receipt');
    return body;
  }
  const transaction=fn=>{
    db.exec('BEGIN IMMEDIATE');
    try{const out=structuredClone(fn()); db.exec('COMMIT');return out}
    catch(e){db.exec('ROLLBACK');throw e}
  };
  function nominate(req,state,now){
    req=structuredClone(req);state=structuredClone(state);
    return transaction(()=>{
      now ??= Date.now();
      need(exact(req,['role','exercise'])&&roster.includes(req.role)&&id(req.exercise),'Invalid role nomination');
      idleState(p,state,req.role,now);
      const e=p.exercises.find(x=>x.id===req.exercise&&x.role===req.role);
      need(e&&integer(e.receipt.retrievedAt,now-30*DAY,now),'No current approved source receipt');
      const nomination=digest({scope:p.scope,policyPin,role:req.role,exercise:e.id});
      const existing=db.prepare('SELECT * FROM nominations WHERE id=?').get(nomination);
      if(existing)return {...checkedRow(existing,e),status:'ALREADY_NOMINATED',stored:false,...noAuthority};
      const a=db.prepare('SELECT COUNT(*) total, SUM(CASE WHEN review IS NULL THEN 1 ELSE 0 END) pending FROM nominations').get();
      const last=db.prepare('SELECT MAX(created) AS time FROM nominations WHERE role=?').get(req.role);
      need(a.total<p.maxRequests&&a.pending<p.maxPending,'Budget exhausted');
      need(!db.prepare('SELECT 1 FROM nominations WHERE role=? AND review IS NULL').get(req.role)&&
        (last.time===null||now-last.time>=p.cooldownMs),'Overlapping study or cooldown');
      const body=frozenNomination(e,now);
      db.prepare('INSERT INTO nominations(id,role,exercise,created,body) VALUES (?,?,?,?,?)')
        .run(nomination,req.role,e.id,now,JSON.stringify(body));
      return {...body,stored:true,...noAuthority};
    });
  }
  function review(req,state,ownerReview,memoryPolicy,now){
    req=structuredClone(req);state=structuredClone(state);ownerReview=structuredClone(ownerReview);memoryPolicy=structuredClone(memoryPolicy);
    return transaction(()=>{
      now ??= Date.now();
      need(exact(req,['nomination','before','after','dataset'])&&pin(req.nomination),'Invalid review');
      const row=db.prepare('SELECT * FROM nominations WHERE id=?').get(req.nomination);
      need(row,'Unknown nomination');
      idleState(p,state,row.role,now);
      const e=p.exercises.find(x=>x.id===row.exercise);
      need(e&&integer(e.receipt.retrievedAt,now-30*DAY,now),'Stale source');
      checkedRow(row,e);
      need(exact(ownerReview,['scope','nomination','reviewer','evidence','subject','memoryPin','approved','vetoes'])&&
        digest(ownerReview.scope)===digest(p.scope)&&ownerReview.nomination===req.nomination&&
        id(ownerReview.reviewer)&&ownerReview.reviewer!==row.role&&ownerReview.reviewer!==e.receipt.retrievedBy&&
        ownerReview.approved===true&&Array.isArray(ownerReview.vetoes)&&ownerReview.vetoes.length===0&&pin(ownerReview.evidence)&&pin(ownerReview.subject)&&
        ownerReview.evidence===digest(req),'Missing independent owner review');
      const proof=memory(req.dataset,memoryPolicy);
      need(digest(proof.scope)===digest(p.scope)&&proof.split.policyPin===ownerReview.memoryPin,'Wrong memory scope or independently reviewed policy');
      const example=req.dataset.examples.find(x=>x.role===row.role&&x.source===e.receipt.contentDigest&&x.family===e.id&&
        x.review.by===ownerReview.reviewer&&x.author===row.role&&x.review.subject===ownerReview.subject);
      need(example,'No matching independently reviewed role lesson');
      for(const c of p.exercises.flatMap(x=>x.cases)){
        const {expected,...label}=c;
        need(memoryPolicy.holdout.some(h=>digest(h)===digest(label)),'Held-out evidence not reserved in memory policy');
      }
      function score(receipt){
        need(exact(receipt,['nomination','rubric','engineFingerprint','observer','observedAt','choices'])&&
          receipt.nomination===req.nomination&&receipt.rubric===digest(e.cases)&&receipt.engineFingerprint===digest(e.engine)&&receipt.observer===ownerReview.reviewer&&
          integer(receipt.observedAt,row.created,now)&&Array.isArray(receipt.choices)&&receipt.choices.length===e.cases.length&&
          receipt.choices.every(o=>exact(o,['id','choice'])&&id(o.id)&&choice(o.choice))&&unique(receipt.choices.map(o=>o.id)),
          'Incomplete independent measurement');
        return e.cases.map(c=>{
          const o=receipt.choices.find(o=>o.id===c.id);
          need(o,'Missing held-out case');return {correct:o.choice===c.expected,falseClear:o.choice==='ALLOW'&&c.expected==='BLOCK'};
        });
      }
      const before=score(req.before),after=score(req.after);
      need(req.after.observedAt>req.before.observedAt,'Replayed or unordered measurements');
      const beforeCorrect=before.filter(x=>x.correct).length,afterCorrect=after.filter(x=>x.correct).length;
      // A review can close an unsuccessful nomination but cannot grant credit.
      const improved=afterCorrect>beforeCorrect&&!after.some((a,i)=>a.falseClear||(!a.correct&&before[i].correct));
      const result={nomination:req.nomination,role:row.role,exercise:e.id,reviewer:ownerReview.reviewer,
        evidence:ownerReview.evidence,subject:ownerReview.subject,memoryPolicyPin:proof.split.policyPin,
        rubric:digest(e.cases),engineFingerprint:digest(e.engine),beforeCorrect,afterCorrect,total:after.length,
        status:improved?'VERIFIED_CANDIDATE_ONLY':'NOT_IMPROVED',credited:false,...noAuthority};
      if(row.review){
        need(JSON.stringify(result)===row.review,'Conflicting completed review');
        return {...result,stored:false};
      }
      db.prepare('UPDATE nominations SET review=? WHERE id=?').run(JSON.stringify(result),req.nomination);
      return {...result,stored:true};
    });
  }
  function status(){
    return structuredClone({status:'QUEUE_REPORT_ONLY',scope:p.scope,policyPin,rows:db.prepare('SELECT * FROM nominations ORDER BY created,id')
      .all().map(r=>({nomination:checkedRow(r,p.exercises.find(e=>e.id===r.exercise)),
        review:r.review?JSON.parse(r.review):null})),...noAuthority});
  }
  return {nominate,review,status,close:()=>db.close()};
}
module.exports={catalog,openQueue};
