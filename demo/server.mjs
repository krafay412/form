import http from 'node:http';
import fs from 'node:fs/promises';

export async function startDemoServer() {
  const assets = new Map(await Promise.all([
    ['/demo', 'index.html', 'text/html'],
    ['/picker', 'picker.html', 'text/html'],
    ['/demo.js', 'demo.js', 'text/javascript'],
    ['/style.css', 'style.css', 'text/css'],
  ].map(async ([route, file, type]) => [route, { body: await fs.readFile(new URL(file, import.meta.url)), type }])));
  const server = http.createServer((request, response) => {
    // No upload or answer endpoint: the whole rehearsal stays in the browser.
    const asset = request.method === 'GET' && assets.get(new URL(request.url, 'http://localhost').pathname);
    if (!asset) { response.writeHead(404); response.end('Not found'); return; }
    response.writeHead(200, {
      'Content-Type': `${asset.type}; charset=utf-8`, 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    });
    response.end(asset.body);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { server, url: `http://127.0.0.1:${server.address().port}/demo` };
}
