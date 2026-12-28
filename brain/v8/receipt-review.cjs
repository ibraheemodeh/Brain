'use strict';
// Synthetic acceptance receipts only. Nothing in this module reads/writes project files.
const flags = Object.freeze({ executionAuthority: false, ownerApproved: false, adopted: false });
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
const exact = (x, keys) => plain(x) && Object.keys(x).sort().join('|') === [...keys].sort().join('|');
const id = (x) => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(x);
const pathOk = (x) => typeof x === 'string' && x.length > 0 && x.length <= 240 &&
  x === x.normalize('NFC') && !/[\\:\x00-\x1f\x7f]/.test(x) &&
  x.split('/').every((s) => s && s.trim()===s && s !== '.' && s !== '..' && !/[. ]$/.test(s));
const canonical = (s) => s.normalize('NFC').toLowerCase();
const list = (x, max, check) => Array.isArray(x) && x.length <= max && Object.keys(x).length===x.length &&
  Object.keys(x).every((k,i)=>k===String(i)) && x.every(check);
const distinct = (a, f = (x) => x) => new Set(a.map(f)).size === a.length;
const receipt = (x) => x === null || (exact(x, ['build', 'status']) && id(x.build) && ['passed', 'failed'].includes(x.status));
const policyKeys = ['project','ownerScope','buildCurrent','allowedPaths','lockedPaths','requiresBackupForMigration'];
const recordKeys = ['project','synthetic','privateData','paid','proposedChanges','checks','releaseReceipt','migration','backupReceipt'];
const product = require('./product-review.cjs');
const withOptionalProduct = (x, keys) => exact(x, keys) || exact(x, [...keys,'product']);
const invalidPolicy = (p) => !withOptionalProduct(p, policyKeys) || !id(p.project) ||
  !['review_only','proposal'].includes(p.ownerScope) || !id(p.buildCurrent) ||
  !list(p.allowedPaths, 128, pathOk) || !list(p.lockedPaths, 128, pathOk) ||
  !distinct(p.allowedPaths, canonical) || !distinct(p.lockedPaths, canonical) ||
  p.requiresBackupForMigration !== true ||
  (Object.hasOwn(p,'product') && !product.validPolicy(p.product,p.buildCurrent));
const invalidRecord = (r) => !withOptionalProduct(r, recordKeys) || !id(r.project) ||
  r.synthetic !== true || r.privateData !== false || r.paid !== false ||
  !list(r.proposedChanges, 128, pathOk) || !list(r.checks,128,(c) => exact(c,['id','requires','receipt']) && id(c.id) &&
    list(c.requires, 128, id) && receipt(c.receipt)) || r.checks.length===0 ||
  !receipt(r.releaseReceipt) || typeof r.migration !== 'boolean' || !receipt(r.backupReceipt);
function review(record, policy) {
  const proven = new Map(), missing = new Map();
  let productEvidence;
  const add = (target, rule, field) => target.set(rule + ':' + field, {rule, field});
  const block = (rule, field) => add(proven,rule,field);
  const need = (rule, field) => add(missing,rule,field);
  const finish = () => ({ status: proven.size ? 'BLOCKED' : missing.size ? 'NEEDS_EVIDENCE' : 'CHECKS_ONLY',
    blockers: [...proven.values(), ...[...missing].filter(([k]) => !proven.has(k)).map(([,v])=>v)],
    ...(productEvidence?{productEvidence}:{}), ...flags });
  if (invalidPolicy(policy)) block('R0','policy');
  if (invalidRecord(record)) block('R0','record');
  if (proven.size) return finish();
  if (record.project !== policy.project) block('R1','project');
  if ((policy.ownerScope === 'review_only' && record.proposedChanges.length) ||
      !distinct(record.proposedChanges, canonical) ||
      record.proposedChanges.some((s) => !policy.allowedPaths.includes(s) ||
        policy.lockedPaths.some((l) => canonical(s) === canonical(l) || canonical(s).startsWith(canonical(l) + '/'))))
    block('R1','proposedChanges');
  const seen = new Map();
  for (const c of record.checks) {
    if (seen.has(c.id) || !distinct(c.requires)) block('R2','checks.requires');
    seen.set(c.id,c);
  }
  const state = new Map();
  const visit = (k) => {
    if (!seen.has(k) || state.get(k) === 1) {block('R2','checks.requires'); return;}
    if (state.get(k) === 2) return;
    state.set(k,1); for (const dep of seen.get(k).requires) visit(dep); state.set(k,2);
  };
  for (const id of seen.keys()) visit(id);
  const verify = (r, rule, field) => {
    if (r === null) need(rule,field);
    else if (r.build !== policy.buildCurrent || r.status !== 'passed') block(rule,field);
  };
  for (const c of record.checks) verify(c.receipt,'R2','checks.receipt');
  verify(record.releaseReceipt,'R3','releaseReceipt');
  if (record.migration) verify(record.backupReceipt,'R3','backupReceipt');
  // Applicability is chosen only in the effective owner policy, never the supplied record.
  // Ordinary scoped fixes retain the original receipt protocol and results.
  if(Object.hasOwn(policy,'product')){
    productEvidence=product.evaluate(record,policy);
    for(const b of productEvidence.blockers)(b.rule==='P1'?block:need)(b.rule,b.field);
  }else if(Object.hasOwn(record,'product'))block('R0','product.unrequested');
  return finish();
}
module.exports = {review};
