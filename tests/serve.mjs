// Tiny local server for previews and tests (this computer only)
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize, sep } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
export const serve = port => new Promise(ok => { const s = createServer(async (q, r) => {
  try { const p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'))); if (!p.startsWith(root) || p.includes(sep + '.git')) throw 0; const b = await readFile(p); r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => ok(s)); });
if (process.argv[1] === fileURLToPath(import.meta.url)) { await serve(4173); console.log('http://127.0.0.1:4173/?demo'); }
