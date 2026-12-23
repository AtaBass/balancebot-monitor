// Local, read-only fixtures. No robot connection or commands.
const http = require('node:http');
const started = Date.now();
const { frame } = require('../src/services/telemetry/demoFrame');
http
  .createServer((req, res) => {
    if (req.method !== 'GET' || !['/api', '/durum'].includes(req.url)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify(frame(req.url === '/api', Date.now() - started)));
  })
  .listen(8787, '127.0.0.1', () =>
    console.log('Simülasyon http://127.0.0.1:8787/durum · /api'),
  );
