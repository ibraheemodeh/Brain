'use strict';
// Deterministic review advice only; no models, project files, writes or authority.
const {createHash}=require('node:crypto');
const drafts=require('./lesson-drafts.json');
const active=require('../memory/lessons.json');
const {validateDrafts}=require('./validate-lesson-drafts.cjs');
const roleIds=[...require('../team/roles.json').roles.map(r=>r.id),'brian'];
const rules=[
 {id:'DESIGN-EVIDENCE-DRIVEN-MOTION-v1',roles:['designer','qa'],groups:[
  ['animation','motion','movement','animate','status indicator','dashboard','حركه','تحريك','انيميشن','مؤشر الحاله','لوحه'],
  ['stale','duplicate','live','report','event','heartbeat','activity','قديم','مكرر','لحظي','تقرير','حدث','نشاط','تحديث']]},
 {id:'QA-NEGATIVE-BOUNDARY-WITNESS-v1',roles:['qa'],groups:[
  ['negative','rejection','reject','invalid','رفض','سلبي','تالف','خاطئ'],
  ['guard','boundary','earlier','control','assertion','حاجز','حد','سابق','توكيد','ضابط']]},
 {id:'QA-COVERAGE-UNION-v1',roles:['qa','documentation'],groups:[
  ['coverage','count','counts','obligations','تغطيه','عدد','عداد','التزامات'],
  ['duplicate','repeated','skip','skips','unique','deduplicate','مكرر','تكرار','تخطي','فريده','فريد']]},
 {id:'QA-DURABLE-RUN-EVIDENCE-v1',roles:['qa','auditor','documentation'],groups:[
  ['log','logs','ci run','test','tests','سجل','سجلات','اختبار','اختبارات'],
  ['footer','exit','completion','durable','missing log','نهايه','اكتمال','خروج','مفقود','دائم']]},
 {id:'QA-ORTHOGONAL-LIFECYCLE-POLICY-v1',roles:['architect','developer','qa'],groups:[
  ['dependency','dependencies','injected','injection','ownership','shared resource','تبعيه','تبعيات','حقن','ملكيه','مورد مشترك'],
  ['side effect','side effects','dispose','disposal','cleanup','synthetic','mode','اثر جانبي','اثار جانبيه','اغلاق','تنظيف','وهمي','نمط']]},
 {id:'QA-TOOLCHAIN-ENTRY-PREFLIGHT-v1',roles:['developer','qa'],groups:[
  ['toolchain','runner','bootstrap','hook','plugin','ادوات','مشغل','تهيئه','اضافه'],
  ['preflight','readiness','ready','entry','lockfile','جاهزيه','دخول','قفل']]},
 {id:'QA-NATIVE-FINAL-PATH-BOUNDARY-v1',roles:['developer','qa'],groups:[
  ['path','paths','destination','pathname','مسار','مسارات','وجهه'],
  ['windows','native','file path length','threshold','collision','ويندوز','اصلي','طول المسار','عتبه','تصادم']]},
 {id:'QA-MIXED-CLOCK-ASYNC-CONTINUATION-v1',roles:['developer','qa'],groups:[
  ['async','asynchronous','scheduler','native io','غير متزامن','متزامن','مجدول','جدوله','طابور'],
  ['fake clock','controlled clock','clock','pump','timeout','yield','ساعه','مؤقت','مهله','انتظار']]}
];
function words(value){
 return (value.normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/gu,'')
  .replace(/[أإآ]/gu,'ا').replace(/ى/gu,'ي').replace(/ة/gu,'ه')
  .match(/[\p{L}\p{N}]+/gu)||[]).map(w=>w.replace(/^ال(?=.{3})/u,''));
}
const phrase=(tokens,value)=>{
 const terms=words(value);
 return terms.length>0&&tokens.some((_,i)=>terms.every((w,j)=>tokens[i+j]===w));
};
validateDrafts(drafts,active);
const byId=new Map(drafts.drafts.map(d=>[d.id,d]));
if(rules.length!==byId.size||new Set(rules.map(r=>r.id)).size!==rules.length||
 rules.some(r=>!byId.has(r.id)||r.roles.some(x=>!roleIds.includes(x)||x==='brian')||
  new Set(r.roles).size!==r.roles.length||r.groups.length!==2||
  r.groups.some(g=>!g.length||g.some(s=>!words(s).length))))throw Error('Invalid review advice map');
const version='sha256:'+createHash('sha256').update(JSON.stringify({policy:'review-advice-v1',rules,drafts})).digest('hex');
function advise(task){
 if(typeof task!=='string'||!task.trim()||Buffer.byteLength(task)>8192)
  throw Error('Invalid synthetic review task');
 const tokens=words(task);
 const selected=rules.filter(r=>r.groups.every(g=>g.some(t=>phrase(tokens,t))));
 const suggestions=selected.map(r=>{const d=byId.get(r.id);return {id:d.id,title:d.title,reuseCheck:d.reuseCheck,roles:[...r.roles]};});
 const byRole=Object.fromEntries(roleIds.map(role=>[role,suggestions.filter(s=>role==='brian'||s.roles.includes(role)).map(s=>s.id)]));
 return {status:'REVIEW_ADVICE_ONLY',version,matched:suggestions,byRole,activeImport:false,executionAuthority:false,
  note:'Lexical relevance suggestions only; verify applicability and evidence independently. No recommendation is approval or a verified outcome.'};
}
module.exports={advise};
