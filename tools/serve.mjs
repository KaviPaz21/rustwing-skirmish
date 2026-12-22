// Runs the built game on this computer: npm start, then open http://localhost:8080
import http from 'http'; import fs from 'fs'; import path from 'path';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', glb: 'model/gltf-binary', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json', mp3: 'audio/mpeg', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const root = path.resolve('public');
http.createServer((q, a) => {
  const file = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root)) { a.writeHead(403); return a.end(); }
  fs.readFile(file, (err, data) => { if (err) { a.writeHead(404); return a.end('Not found'); } a.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' }); a.end(data); });
}).listen(8080, () => console.log('Open http://localhost:8080'));
