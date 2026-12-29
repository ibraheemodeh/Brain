#!/usr/bin/env node
'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { prepare, council, compare } = require('./director.cjs');
const { open, restore } = require('./ledger.cjs');
const { portfolio } = require('../v7/team.cjs');
const { manifest } = require('../v7/manifest.cjs');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const file = process.env.BRIAN_DB || 'brian-v8.local.sqlite';
async function input() {
  const a = [];
  let n = 0;
  for await (const chunk of process.stdin) {
    if ((n += chunk.length) > 2097152) throw Error('Oversize input');
    a.push(chunk);
  }
  return JSON.parse(Buffer.concat(a).toString());
}
async function main() {
  process.umask(0o077);
  const [mode, param, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error('Unknown argument');
  if (mode === 'restore') return restore(param, file);
  if (mode === 'dashboard') {
    const db = open(file, true);
    const server = require('./server.cjs').serve(db);
    server.once('listening', () => console.log('http://127.0.0.1:' + server.address().port));
    server.once('close', db.close);
    return;
  }
  if (mode === 'role-exercise') {
    const localPolicy=key=>{
      const file=process.env[key];
      if(!file)throw Error('Separate exercise policy required');
      const stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>2097152)throw Error('Invalid local exercise policy');
      return json(file);
    };
    if(!['packet','verify'].includes(param))throw Error('Unknown role exercise mode');
    const policy=localPolicy('BRIAN_EXERCISE_POLICY');
    const lab=require('./role-exercise.cjs');
    if(param==='packet')return lab.packet(policy);
    const result=lab.verify(await input(),policy,localPolicy('BRIAN_EXERCISE_CAPTURE'));
    if(result.status==='HOLD')process.exitCode=2;
    return result;
  }
  if (mode === 'roundtable') {
    const localPolicy=key=>{
      const file=process.env[key];
      if(!file)throw Error('Separate local policy required');
      const stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>2097152)throw Error('Invalid local policy');
      return json(file);
    };
    if(!['init','status','offer','submit'].includes(param))throw Error('Unknown roundtable mode');
    const policy=localPolicy('BRIAN_ROUNDTABLE_POLICY');
    const q=require('./roundtable.cjs').openRoundtable(process.env.BRIAN_ROUNDTABLE_DB,policy,param==='init');
    try{
      if(param==='init'||param==='status')return q.status();
      if(param==='offer')return q.offer(localPolicy('BRIAN_ROUNDTABLE_STATE'));
      const receipt=await input();
      return q.submit(receipt,localPolicy('BRIAN_ROUNDTABLE_CAPTURE'),localPolicy('BRIAN_ROUNDTABLE_STATE'));
    }finally{q.close()}
  }
  if (mode === 'idle-learning') {
    const localPolicy=key=>{
      const file=process.env[key];
      if (!file) throw Error('Separate local policy required');
      const stat=fs.lstatSync(file);
      if (!stat.isFile() || stat.size>2097152) throw Error('Invalid local policy file');
      return json(file);
    };
    if (!['init','status','nominate','review'].includes(param)) throw Error('Unknown idle command');
    const policy=localPolicy('BRIAN_IDLE_POLICY');
    const queue=require('./idle-learning.cjs').openQueue(process.env.BRIAN_IDLE_DB,policy,param==='init');
    try {
      if (param==='init'||param==='status') return queue.status();
      const req=await input(),state=localPolicy('BRIAN_IDLE_STATE');
      if (param==='nominate') return queue.nominate(req,state);
      return queue.review(req,state,localPolicy('BRIAN_IDLE_REVIEW_POLICY'),localPolicy('BRIAN_MEMORY_POLICY'));
    }finally{queue.close()}
  }
  if (mode === 'memory-preflight' || mode === 'engine-trial') {
    if (param || !process.env.BRIAN_PORTABLE_POLICY) throw Error('Separate local policy required');
    const localPolicy=(file)=>{
      if (!file) throw Error('Separate local policy required');
      const stat=fs.lstatSync(file);
      if (!stat.isFile() || stat.size > 2097152) throw Error('Invalid local policy file');
      return json(file);
    };
    const policy=localPolicy(process.env.BRIAN_PORTABLE_POLICY);
    const lab=require('./portable-lab.cjs');
    if (mode==='memory-preflight') return lab.memory(await input(),policy);
    const splitPolicy=localPolicy(process.env.BRIAN_MEMORY_POLICY);
    return lab.trial(await input(),policy,splitPolicy);
  }
  if (mode === 'dual-advice') return require('./dual-advisory.cjs').execute(param);
  if (mode === 'mechanics-brief') return require('./mechanics-brief.cjs').brief(await input(),param);
  if (mode === 'mechanics') {
    if (!process.env.BRIAN_MECHANICS_POLICY) throw Error('Independent frozen synthetic policy required');
    return require('./mechanics.cjs').presentMechanics(await input(),json(process.env.BRIAN_MECHANICS_POLICY),param);
  }
  if (mode === 'studio') return require('./visual-review.cjs').present(await input(),param);
  if (mode === 'paired') {
    const { first, second } = await input();
    return require('./exam.cjs').paired(first, second);
  }
  if (mode === 'exam') {
    const result = await require('./exam.cjs').run(process.env.BRIAN_GGUF, process.env.BRIAN_GGUF_SHA256);
    const db = open(file);
    try {
      return { ...result, history: db.examResult(result) };
    } finally {
      db.close();
    }
  }
  if (mode === 'receipt-check') {
    if (!process.env.BRIAN_RECEIPT_POLICY) throw Error('Explicit synthetic owner receipt policy required');
    return require('./receipt-review.cjs').review(await input(), json(process.env.BRIAN_RECEIPT_POLICY));
  }
  if (mode === 'typed-packet' || mode === 'typed-check') {
    if (!process.env.BRIAN_POLICY) throw Error('Explicit synthetic owner policy required');
    if ((mode === 'typed-packet') !== Boolean(param)) throw Error('Role parameter only for typed-packet');
    const trial=require('./typed-review.cjs').replay(await input(),json(process.env.BRIAN_POLICY));
    return mode==='typed-packet'?trial.packet(param):trial.report();
  }
  if (mode === 'gguf-council' || mode === 'gguf-bind') {
    if (!process.env.BRIAN_RECEIPT_POLICY || !process.env.BRIAN_POLICY)
      throw Error('Explicit synthetic owner policies required');
    const x = await input();
    if (!x || Object.keys(x).sort().join() !== 'job,receipt' ||
        x.job?.synthetic !== true || x.job.privateData !== false || x.job.paid !== false)
      throw Error('Synthetic lab bundle required');
    const policy = json(process.env.BRIAN_POLICY), receiptPolicy = json(process.env.BRIAN_RECEIPT_POLICY);
    const lab = require('./gguf-council.cjs');
    if (mode === 'gguf-bind')
      return lab.bindingFor(x.job, policy, x.receipt, receiptPolicy);
    if (!process.env.BRIAN_LAB_BINDING) throw Error('Exact synthetic bundle binding required');
    return lab.runExperimental(x.job, policy, x.receipt, receiptPolicy, {
      file: process.env.BRIAN_GGUF, pin: process.env.BRIAN_GGUF_SHA256, binding: json(process.env.BRIAN_LAB_BINDING)
    });
  }
  if (mode === 'drill') return require('./drill.cjs').exercise();
  if (mode === 'demo') return prepare(require('../v7/demo.json'), require('./demo-policy.json'));
  if (
    !['check', 'batch', 'snapshot', 'council', 'compare', 'report', 'backup', 'rate', 'experiment'].includes(
      mode,
    )
  )
    throw Error('Unknown command');
  const db = open(file, ['report', 'backup'].includes(mode));
  try {
    if (mode === 'report') return db.report(Number(param || 7));
    if (mode === 'backup') return db.backup(param);
    const value = await input();
    if (mode === 'rate') return db.rate(value);
    const cfg = json(process.env.BRIAN_POLICY || path.join(__dirname, 'demo-policy.json'));
    const policies = Array.isArray(cfg) ? cfg : [cfg];
    function resolve(job) {
      const matches = policies.filter((p) => p.project === job.project);
      if (matches.length !== 1) throw Error('Missing project policy');
      return matches[0];
    }
    if (mode === 'experiment') return require('./director.cjs').experiment(value, resolve(value), db);
    if (mode === 'compare') return compare(value.job, value.patch, resolve(value.job), db);
    const run = async (j) => {
      const p = resolve(j);
      const out =
        mode === 'council'
          ? await council(j, p, db)
          : mode === 'batch'
            ? await require('./worker.cjs').checkInWorker(j, p, db)
            : prepare(j, p, db);
      out.newResult = db.record(j, out);
      return out;
    };
    if (mode === 'batch') return await portfolio(value, run);
    if (mode === 'snapshot')
      return await run({
        ...value.job,
        before: manifest(value.beforeRoot),
        after: manifest(value.afterRoot),
      });
    return await run(value);
  } finally {
    db.close();
  }
}
main()
  .then((x) => {
    if (x === undefined) return;
    console.log(JSON.stringify(x, null, 2));
    if ([x].flat().some((v) => ['BLOCKED','NEEDS_EVIDENCE'].includes(v.status) || v.outcome === 'REJECT')) process.exitCode = 2;
  })
  .catch(() => {
    console.error('Brian v8 refused. Verify command, owner policy, input and local dependencies.');
    process.exitCode = 1;
  });
