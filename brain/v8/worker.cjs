'use strict';
const { Worker, parentPort, workerData, isMainThread } = require('node:worker_threads');
if (!isMainThread && workerData?.kind === 'v8-check') {
  const { job, policy, runs } = workerData;
  parentPort.postMessage(require('./director.cjs').prepare(job, policy, { rows: () => runs }));
}
function checkInWorker(job, policy, db) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: { kind: 'v8-check', job, policy, runs: db.rows(job, 'run') },
    });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', () => reject(Error('Missing report')));
  });
}
module.exports = { checkInWorker };
