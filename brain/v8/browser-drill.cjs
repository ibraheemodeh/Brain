'use strict';
// Optional local QA command. Neither project files nor input supplied on stdin
// enter Chromium. The browser gets only a fixture number and a fault toggle.
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { project } = require('./field-exam.cjs');
const { journey } = require('./journey.cjs');

// Handwritten example UIs independent of the examiner's transition tables.
function mount({ index, broken }, root = document) {
  const apps = [
    {
      start: 'free', actions: ['reserve', 'collect'],
      next(state, action) {
        if (state === 'free' && action === 'reserve') return 'held';
        if ((state === 'held' || broken) && action === 'collect') return 'collected';
        return state;
      },
    },
    {
      start: 'draft', actions: ['edit', 'preview', 'revise', 'publish'],
      next(state, action) {
        if (state === 'draft' && action === 'edit') return 'edited';
        if (state === 'edited' && action === 'preview') return 'preview';
        if (state === 'preview' && action === 'revise') return broken ? 'draft' : 'edited';
        if (state === 'preview' && action === 'publish') return 'published';
        return state;
      },
    },
    {
      start: 'idle', actions: ['plan', 'check', 'detour', 'return', 'inspect', 'revise', 'dispatch'],
      next(state, action) {
        if (state === 'idle' && action === 'plan') return 'planned';
        if (state === 'planned' && action === 'check') return 'checked';
        if (state === 'planned' && action === 'detour') return 'diverted';
        if (state === 'diverted' && action === 'return') return 'planned';
        if (state === 'diverted' && action === 'inspect') return 'checked';
        if (state === 'checked' && action === 'revise') return 'planned';
        if ((state === 'checked' || (broken && state === 'diverted')) && action === 'dispatch') return 'sent';
        return state;
      },
    },
  ];
  const app = apps[index];
  const status = root.createElement('output');
  status.textContent = app.start;
  root.body.replaceChildren(status);
  for (const action of app.actions) {
    const button = root.createElement('button');
    button.textContent = action;
    button.addEventListener('click', () => { status.textContent = app.next(status.textContent, action); });
    root.body.append(button);
  }
}

async function browserView(page, index, broken) {
  await page.evaluate(mount, { index, broken });
  const status = page.getByRole('status');
  await status.waitFor({ state: 'visible' });
  return {
    async read() {
      assert.ok(await status.isVisible());
      return status.innerText();
    },
    click: action => page.getByRole('button', { name: action, exact: true }).click(),
  };
}

// Explicit Node-only test double. No rendering, browser or visibility checks.
function simulatedView(index, broken) {
  const nodes = [];
  mount({ index, broken }, {
    createElement: tag => Object.assign(new EventTarget(), { tag }),
    body: {
      replaceChildren: node => nodes.splice(0, nodes.length, node),
      append: node => nodes.push(node),
    },
  });
  return {
    read: () => nodes.find(n => n.tag === 'output').textContent,
    click: action => {
      const matches = nodes.filter(n => n.tag === 'button' && n.textContent === action);
      assert.equal(matches.length, 1);
      matches[0].dispatchEvent(new Event('click'));
    },
  };
}

async function exercise(view, index, broken) {
  const { brief, journey: specification } = project(index);
  const traces = [];
  for (const script of specification.traces) {
    const ui = await view(index, broken);
    assert.equal(await ui.read(), specification.start);
    const trace = [];
    for (const [action] of script) {
      await ui.click(action);
      trace.push([action, await ui.read()]);
    }
    traces.push(trace);
  }
  // The supplied candidate table stays clean, even when the actual UI is
  // faulty. Only the observations collected above can flag that regression.
  const { architect, developer, qa } = journey({ ...specification, traces });
  assert.deepEqual([...architect.issues, ...developer.issues], []);
  if (broken) {
    const expected = [
      ['FORBIDDEN_ACTION_SUCCEEDED', ['collect']],
      ['OBSERVATION_MISMATCH', ['edit', 'preview', 'revise']],
      ['FORBIDDEN_ACTION_SUCCEEDED', ['plan', 'detour', 'dispatch']],
    ][index];
    assert.deepEqual([qa.counterexample?.issue, qa.counterexample?.actions], expected);
  } else {
    assert.deepEqual(qa.issues, []);
    assert.equal(qa.verifiedTransitions, specification.spec.length);
    assert.equal(qa.verifiedNegatives, specification.forbidden.length);
  }
  return { project: brief.project, broken, traces, clicks: traces.flat().length,
    verifiedTransitions: qa.verifiedTransitions, verifiedNegatives: qa.verifiedNegatives,
    issues: qa.issues, counterexample: qa.counterexample };
}

async function browserDrill() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true,
    ...(existsSync('/usr/lib/chromium/chromium') ? { executablePath: '/usr/bin/chromium' } : {}) });
  const rows = [];
  let requests = 0;
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const page = await browser.newPage({ viewport, offline: true, serviceWorkers: 'block' });
      page.setDefaultTimeout(5000);
      await page.route('**/*', (route) => { requests++; return route.abort(); });
      await page.setContent(`<!doctype html>
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'">
        <style>output{display:block;padding:12px}button{min-height:48px;margin:4px;padding:10px}</style><body></body>`);
      for (const index of [0, 1, 2]) {
        for (const broken of [false, true]) rows.push({ viewport, ...await exercise(browserView.bind(null, page), index, broken) });
      }
      await page.close();
    }
    assert.equal(requests, 0);
    return { ...summary(rows), browserExecuted: true, chromium: browser.version(),
      playwright: require('playwright/package.json').version, routedRequests: requests };
  } finally {
    await browser.close();
  }
}
function summary(rows) {
  return { synthetic: true, clicks: rows.reduce((sum, r) => sum + r.clicks, 0),
    controls: rows.filter(r => !r.broken).length, detected: rows.filter(r => r.counterexample).length,
    ownerApproved: false, executionAuthority: false, adopted: false, rows };
}
async function simulation() {
  const rows = [];
  for (const index of [0, 1, 2]) {
    for (const broken of [false, true]) rows.push(await exercise(simulatedView, index, broken));
  }
  return { ...summary(rows), browserExecuted: false, engine: 'Node EventTarget simulation', rendered: false };
}
module.exports = { browserDrill, simulation, mount };
if (require.main === module) {
  if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== '--simulate'))
    throw Error('Usage: node brain/v8/browser-drill.cjs [--simulate]');
  const run = process.argv[2] === '--simulate' ? simulation : browserDrill;
  run().then(report => console.log(JSON.stringify(report, null, 2))).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
