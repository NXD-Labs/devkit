import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const root = resolve('dist/devkit/browser');
const basePath = process.env.DEVKIT_BASE_PATH ?? '/devkit/';
const port = Number(process.env.DEVKIT_PORT ?? 4200);
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml',
};

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (!pathname.startsWith(basePath)) throw new Error('Path outside the application');
    const relative = pathname.slice(basePath.length);
    const path = resolve(root, relative.endsWith('/') || !relative ? relative + 'index.html' : relative);
    if (!path.startsWith(root + sep) || !(await stat(path)).isFile()) throw new Error('File not found');
    response.setHeader('Content-Type', mime[extname(path)] ?? 'application/octet-stream');
    createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`DevKit · http://127.0.0.1:${port}${basePath}`));
