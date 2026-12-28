'use strict';
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { review } = require('./local.cjs');
async function runGGUF(job, report, file, digest) {
  if (
    !job.synthetic ||
    job.privateData !== false ||
    job.paid !== false ||
    !file?.endsWith('.gguf') ||
    !fs.statSync(file).isFile() ||
    !/^[a-f0-9]{64}$/.test(digest)
  )
    throw Error('Local file and digest required');
  const h = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  if (h.digest('hex') !== digest) throw Error('Wrong local model');
  const { getLlama, LlamaCompletion } = await import('node-llama-cpp');
  const llama = await getLlama({ gpu: false, build: 'never' });
  const field = { type: 'string', minLength: 3, maxLength: 160 };
  const grammar = await llama.createGrammarForJsonSchema({
    type: 'object',
    properties: {
      decision: { enum: ['REVIEW', 'BLOCK'] },
      reason: field,
      evidence: field,
      next: field,
    },
    required: ['decision', 'reason', 'evidence', 'next'],
    additionalProperties: false,
  });
  const model = await llama.loadModel({ modelPath: file });
  try {
    const send = async (name, pin, prompt) => {
      // Fresh context per role. Use a plain completion to support local instruction models.
      const context = await model.createContext({ contextSize: 4096, threads: 4 });
      try {
        const completion = new LlamaCompletion({ contextSequence: context.getSequence() });
        let input = prompt + '\nGive short concrete answers. Return only the JSON object.\n';
        if (model.fileInfo.metadata.general?.architecture === 'qwen3') {
          input = [
            ...model.tokenize('<|im_start|>user\n', true),
            ...model.tokenize(input),
            ...model.tokenize('<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n', true),
          ];
        }
        if ((Array.isArray(input) ? input.length : model.tokenize(input).length) > 3500)
          throw Error('Task exceeds local context');
        const output = await completion.generateCompletion(input, {
          grammar,
          temperature: 0,
          maxTokens: 512,
          signal: AbortSignal.timeout(120000),
        });
        return JSON.parse(output);
      } finally {
        await context.dispose();
      }
    };
    return await review(job, report, { default: { name: 'local-gguf', digest } }, send);
  } finally {
    await model.dispose();
  }
}
module.exports = { runGGUF };
