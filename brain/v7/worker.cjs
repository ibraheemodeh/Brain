'use strict';
const { Worker, parentPort, workerData, isMainThread } = require('node:worker_threads');
const { evaluate } = require('./team.cjs');
if (!isMainThread && workerData?.kind === 'brian-v7-check') {
  parentPort.postMessage(evaluate(workerData.job, workerData.memory));
}
function parallelCheck(job, memory) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { kind: 'brian-v7-check', job, memory } });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', () => reject(Error('No result')));
  });
}
module.exports = { parallelCheck };
