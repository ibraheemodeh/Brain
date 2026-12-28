#!/usr/bin/env node
'use strict';
const { plan, evaluate, portfolio, grade } = require('./team.cjs');
const { review, catalog } = require('./local.cjs');
async function main() {
  const [mode, flag, ...extra] = process.argv.slice(2);
  if (
    extra.length ||
    (flag && flag !== '--remember') ||
    ![
      'plan',
      'check',
      'batch',
      'local',
      'models',
      'note',
      'grade',
      'capture',
      'gguf',
      'diff',
      'research',
    ].includes(mode)
  )
    throw Error('Invalid mode');
  if (mode === 'models') return Object.fromEntries(await catalog());
  const chunks = [];
  let bytes = 0;
  for await (const c of process.stdin) {
    if ((bytes += c.length) > 2097152) throw Error('Input too large');
    chunks.push(c);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString());
  if (mode === 'research') return require('./research.cjs').collect(input);
  if (mode === 'diff') {
    const { manifest } = require('./manifest.cjs');
    const { beforeRoot, afterRoot, job } = input;
    const j = { ...job, before: manifest(beforeRoot), after: manifest(afterRoot) };
    const result = require('./evidence.cjs').auditor(j, require('./intent.cjs').intent(j.task).readOnly);
    return {
      ...result,
      source: 'local snapshots',
      status: result.issues.length ? 'BLOCKED' : 'CHECKS_ONLY',
      executionAuthority: false,
    };
  }
  if (mode === 'plan') return plan(input);
  if (mode === 'grade') return grade(input);
  if (mode === 'capture') return require('./capture.cjs').capture(input.html);
  if (flag) process.umask(0o077);
  const memory = flag ? require('./memory.cjs').open('brian-v7.local.sqlite') : null;
  try {
    if (mode === 'note') {
      if (!memory) throw Error('Use --remember');
      return memory.note(input);
    }
    async function run(job) {
      plan(job);
      const prior = memory?.recall(job);
      let report =
        mode === 'batch' ? await require('./worker.cjs').parallelCheck(job, prior) : evaluate(job, prior);
      if (mode === 'gguf')
        report = await require('./gguf.cjs').runGGUF(
          job,
          report,
          process.env.BRIAN_GGUF,
          process.env.BRIAN_GGUF_SHA256,
        );
      if (mode === 'local') report = await review(job, report, input.models);
      memory?.record(job, report);
      return report;
    }
    return mode === 'batch' ? await portfolio(input, run) : await run(mode === 'local' ? input.job : input);
  } finally {
    memory?.close();
  }
}
main()
  .then((out) => {
    console.log(JSON.stringify(out, null, 2));
    if ([out].flat().some((r) => r.status === 'BLOCKED')) process.exitCode = 2;
  })
  .catch(() => {
    console.error('Brian v7 refused: check input, dependencies, memory or local model pins. No approval.');
    process.exitCode = 1;
  });
