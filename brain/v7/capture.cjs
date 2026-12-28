'use strict';
const { createHash } = require('node:crypto');
const { hash, text } = require('./evidence.cjs');
async function capture(html) {
  if (
    !text(html) ||
    Buffer.byteLength(html) > 100000 ||
    /<(?:script|iframe|object|embed|base|meta|link)\b/i.test(html)
  )
    throw Error('Static synthetic markup only');
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BRIAN_CHROMIUM
      ? { executablePath: process.env.BRIAN_CHROMIUM }
      : require('node:fs').existsSync('/usr/lib/chromium/chromium')
        ? { executablePath: '/usr/bin/chromium' }
        : {}),
  });
  const views = [],
    images = [];
  try {
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        javaScriptEnabled: false,
        offline: true,
        serviceWorkers: 'block',
      });
      await page.route('**/*', (route) => route.abort());
      const csp =
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'\">";
      await page.setContent('<!doctype html>' + csp + html, { timeout: 6000 });
      const metrics = await page.evaluate(() => {
        const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
        const controls = [
          ...document.querySelectorAll('button,input,select,textarea,a[href],[role=button]'),
        ].filter((e) => visible(e) && !e.disabled);
        return {
          scrollWidth: document.documentElement.scrollWidth,
          controls: controls.length,
          tabStops: controls.filter((e) => e.tabIndex >= 0 && !e.closest('[inert]')).length,
          unlabelled: controls.filter(
            (e) =>
              !(
                e.innerText?.trim() ||
                e.getAttribute('aria-label')?.trim() ||
                e.labels?.[0]?.innerText?.trim()
              ),
          ).length,
          clipped: controls.filter((e) => {
            const r = e.getBoundingClientRect();
            return r.left < 0 || r.right > innerWidth || e.scrollWidth > e.clientWidth + 1;
          }).length,
          states: [...document.querySelectorAll('[data-state]')].filter(visible).map((e) => e.dataset.state),
        };
      });
      const png = await page.screenshot({ animations: 'disabled', timeout: 6000 });
      views.push({
        width,
        content: hash(html),
        png: createHash('sha256').update(png).digest('hex'),
        ...metrics,
      });
      images.push({ width, base64: png.toString('base64') });
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return { views, images };
}
module.exports = { capture };
