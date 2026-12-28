'use strict';
const fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path');
function serve(db, port = 8788) {
  const page = fs.readFileSync(path.join(__dirname, 'dashboard.html'));
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'",
    );
    const host = '127.0.0.1:' + server.address().port;
    if (
      req.method !== 'GET' ||
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    ) {
      res.writeHead(403);
      return res.end();
    }
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' });
      return res.end(page);
    }
    const match = req.url.match(/^\/report\/(1|7|30)$/);
    if (!match) {
      res.writeHead(404);
      return res.end();
    }
    try {
      const json = JSON.stringify(db.report(Number(match[1])));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(json);
    } catch {
      res.writeHead(503);
      res.end();
    }
  });
  return server.listen(port, '127.0.0.1');
}
module.exports = { serve };
