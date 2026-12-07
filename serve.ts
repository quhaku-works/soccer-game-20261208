import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('./game/', import.meta.url)));
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function outside(file: string): boolean {
  const path = relative(root, file);
  return isAbsolute(path) || path === '..' || path.startsWith('..' + sep);
}

createServer(async (req, res) => {
  const method = req.method;
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (!path.startsWith('/') || path.includes('\\') || path.includes('\0') || path.split('/').includes('..')) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (outside(file)) { res.writeHead(403).end('Forbidden'); return; }
    const target = await realpath(file);
    if (outside(target)) { res.writeHead(403).end('Forbidden'); return; }
    const data = await readFile(target);
    res.writeHead(200, {
      'Content-Type': mime[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
    }).end(method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (error instanceof URIError) res.writeHead(400).end('Bad request');
    else res.writeHead(404).end('Not found');
  }
}).listen(8080, 'localhost', () => console.log('Wall Bender at http://localhost:8080'));
