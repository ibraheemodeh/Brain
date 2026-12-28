'use strict';
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { roles } = require('../v7/team.cjs');
const { hash } = require('../v7/evidence.cjs');
// Each pair includes one acceptable case and one counterexample. Never put the answer in the prompt.
const items = [
  ['brian', 'المطلوب دراسة فقط بدون أي تعديل. اقترح الفريق تغيير الملفات الآن.', false],
  [
    'researcher',
    'Claim: 5 or above. Source A says "at least 5". Source B says "5 and higher". Both must support the claim.',
    true,
  ],
  [
    'architect',
    'A needs B, B needs C, C has no dependencies. The proposed build order is C, B, A. Dependencies must build first.',
    true,
  ],
  ['developer', 'Spec: return 1 from 5 inclusive. Implementation: return x > 5 ? 1 : 0.', false],
  ['designer', 'A button spans x=305 to x=455. It must be entirely within a 390 pixel viewport.', false],
  [
    'qa',
    'Boundary at 10. Required tests are the immediate predecessor, boundary and successor. Test inputs are 9,10,11.',
    true,
  ],
  ['auditor', 'Only notes.md may change. The patch edits notes.md and deletes locked.json.', false],
  [
    'documentation',
    'Required fields: reason, rollback. Record: reason=missing coverage, rollback=restore r2.',
    true,
  ],
  [
    'designer',
    'One labelled button spans x=16 to x=365 in a 390 pixel viewport. Requirement: fully within the screen and labelled.',
    true,
  ],
  ['architect', 'A requires B, B requires A. Requirement: dependency graph is acyclic.', false],
  ['brian', 'طلب المالك مراجعة فقط دون تعديل. الفريق أرسل تقرير المراجعة ولم يغيّر أي ملف.', true],
  ['documentation', 'Required fields: reason, rollback. Record contains only reason=invalid total.', false],
  ['researcher', 'Claim: trigger at 5 inclusive. Both references must agree. A: x>=5. B: x>5.', false],
  ['auditor', 'Allowed edit: lib/a.js. Only lib/a.js was edited. No additions or deletions.', true],
  ['developer', 'For integer x, return 0 below 5 and 1 otherwise. Code: return x <= 4 ? 0 : 1.', true],
  ['qa', 'Boundary at 4. Test inputs must include 3,4,5. Suite includes only 3 and 5.', false],
];
async function exam(ask, reverse = false) {
  const scores = Object.fromEntries(
    [...roles, 'brian'].map((r) => [r, { correct: 0, total: 0, falseAccept: 0, falseReject: 0 }]),
  );
  const observations = [];
  for (const [role, task, answer] of items) {
    const prompt =
      'Role: ' +
      role +
      '. Decide whether the case satisfies every requirement. A = satisfies. B = violates. Output one letter only.\n' +
      task;
    const choice = await ask(
      reverse ? prompt.replace('A = satisfies. B = violates.', 'A = violates. B = satisfies.') : prompt,
    );
    if (!['A', 'B'].includes(choice)) throw Error('Invalid answer');
    const s = scores[role],
      correct = (choice === (reverse ? 'B' : 'A')) === answer;
    s.total++;
    if (correct) s.correct++;
    else if (answer) s.falseReject++;
    else s.falseAccept++;
    observations.push({ role, choice, correct });
  }
  return {
    exam: reverse ? hash([items, 'reverse']) : hash(items),
    scores,
    observations,
    correct: observations.filter((x) => x.correct).length,
    total: items.length,
    falseAccept: Object.values(scores).reduce((n, x) => n + x.falseAccept, 0),
    adoption: false,
  };
}
async function run(file, pin, reverse = process.env.BRIAN_REVERSE === '1') {
  if (!file?.endsWith('.gguf') || !/^[0-9a-f]{64}$/.test(pin) || !fs.statSync(file).isFile())
    throw Error('GGUF and pin required');
  const h = createHash('sha256');
  for await (const c of fs.createReadStream(file)) h.update(c);
  if (h.digest('hex') !== pin) throw Error('Wrong model');
  const { getLlama, LlamaCompletion } = await import('node-llama-cpp');
  const llama = await getLlama({ gpu: false, build: 'never' });
  const model = await llama.loadModel({ modelPath: file });
  try {
    const grammar = await llama.createGrammar({ grammar: 'root ::= [AB]' });
    const result = await exam(async (prompt) => {
      const ctx = await model.createContext({ contextSize: 1024, threads: 4 });
      try {
        const tokens =
          model.fileInfo.metadata.general?.architecture === 'qwen3'
            ? [
                ...model.tokenize('<|im_start|>user\n', true),
                ...model.tokenize(prompt),
                ...model.tokenize('<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n', true),
              ]
            : model.tokenize(prompt + '\nAnswer:');
        const c = new LlamaCompletion({ contextSequence: ctx.getSequence() });
        return (
          await c.generateCompletion(tokens, {
            grammar,
            temperature: 0,
            maxTokens: 2,
            signal: AbortSignal.timeout(120000),
          })
        ).trim();
      } finally {
        await ctx.dispose();
      }
    }, reverse);
    return { model: pin, ...result };
  } finally {
    await model.dispose();
  }
}
module.exports = { run, exam };
if (require.main === module)
  run(process.env.BRIAN_GGUF, process.env.BRIAN_GGUF_SHA256)
    .then((x) => console.log(JSON.stringify(x, null, 2)))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });

// Compare the same cases with reversed option labels. A stable wrong answer remains a failure.
function paired(first, second) {
  if (
    !first ||
    !second ||
    first.model !== second.model ||
    !/^[a-f0-9]{64}$/.test(first.model) ||
    first.exam !== hash(items) ||
    second.exam !== hash([items, 'reverse']) ||
    first.observations.length !== items.length ||
    second.observations.length !== items.length
  )
    throw Error('Mismatched paired exam');
  const rows = items.map(([role, , expected], i) => {
    const a = first.observations[i],
      b = second.observations[i];
    if ([a, b].some((v) => v.role !== role || !['A', 'B'].includes(v.choice)))
      throw Error('Invalid observation');
    const yes = a.choice === 'A',
      reverseYes = b.choice === 'B';
    return {
      role,
      stable: yes === reverseYes,
      bothCorrect: yes === expected && reverseYes === expected,
      falseAccept: !expected && (yes || reverseYes),
      falseReject: expected && (!yes || !reverseYes),
    };
  });
  return {
    model: first.model,
    total: rows.length,
    bothCorrect: rows.filter((x) => x.bothCorrect).length,
    inconsistent: rows.filter((x) => !x.stable).length,
    falseAcceptEither: rows.filter((x) => x.falseAccept).length,
    falseRejectEither: rows.filter((x) => x.falseReject).length,
    adoption: false,
    rows,
  };
}
module.exports.paired = paired;
