'use strict';
const { researcher, list, text } = require('./evidence.cjs');
// Explicit public reference acquisition only. No project or model data in the request.
const allowed = new Map([
  ['registry.npmjs.org', /^\/[a-z0-9._-]+\/(?:latest|\d+\.\d+\.\d+)$/i],
  ['pypi.org', /^\/pypi\/[a-z0-9._-]+(?:\/\d+\.\d+\.\d+)?\/json$/i],
  ['nodejs.org', /^\/(?:api|docs\/latest-v\d+\.x\/api)\/[a-z0-9_-]+\.(?:html|json)$/i],
  ['docs.python.org', /^\/3\/(?:library|reference)\/[a-z0-9._-]+\.html$/i],
  ['developer.mozilla.org', /^\/en-US\/docs\/Web\/[a-z0-9_/-]+$/i],
]);
function admit(s) {
  if (!text(s?.id) || !text(s.url) || s.url.length > 300) throw Error('Invalid reference');
  const u = new URL(s.url);
  if (
    u.protocol !== 'https:' ||
    u.href !== s.url ||
    u.username ||
    u.password ||
    u.port ||
    u.search ||
    u.hash ||
    !allowed.get(u.hostname)?.test(u.pathname)
  )
    throw Error('Unapproved public reference');
  return { id: s.id, url: u.href };
}
async function collect({ sources, claims }, request = fetch) {
  if (!list(sources) || sources.length > 6) throw Error('Too many sources');
  const refs = sources.map(admit),
    retrieved = [];
  for (const s of refs) {
    const response = await request(s.url, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (
      !response.ok ||
      !/^application\/json|^text\/(?:plain|html)/i.test(response.headers.get('content-type') || '')
    )
      throw Error('No public text');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      if ((bytes += chunk.length) > 1048576) throw Error('Oversize source');
      chunks.push(chunk);
    }
    retrieved.push({
      ...s,
      date: new Date().toISOString().slice(0, 10),
      body: Buffer.concat(chunks).toString('utf8'),
    });
  }
  const report = researcher({ sources: retrieved, claims });
  return {
    ...report,
    sources: retrieved.map(({ body, ...ref }) => ref),
    status: report.issues.length ? 'BLOCKED' : 'CHECKS_ONLY',
    executionAuthority: false,
  };
}
module.exports = { admit, collect };
