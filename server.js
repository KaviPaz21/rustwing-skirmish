/* Rustwing Skirmish server: serves the page and runs every online match. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { randomInt } = require('crypto'), { WebSocketServer } = require('ws');
const RW = require('./shared/room.js');
const PORT = process.env.PORT || 3000, MAX_ROOMS = +process.env.MAX_ROOMS || 40;

/* ----- files ----- */
const files = {}, TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
for (const [dir, list] of [['public', ['index.html', 'style.css', 'art.js', 'audio.js', 'game.js', 'ui.js']], ['shared', ['core.js', 'room.js']]]) for (const f of list) files['/' + f] = { body: fs.readFileSync(path.join(__dirname, dir, f)), type: TYPES[path.extname(f)] };
files['/'] = files['/index.html'];
const server = http.createServer((q, s) => {
  const u = q.url.split('?')[0];
  if (u === '/api/status') { s.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return s.end(JSON.stringify({ game: 'rustwing', rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.humans(), 0) })); }
  const f = files[u]; if (!f) { s.writeHead(404, { 'content-type': 'text/plain' }); return s.end('Not found'); }
  s.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); s.end(f.body);
});

/* ----- rooms ----- */
const rooms = new Map(), LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newRoom(opt) {
  if (rooms.size >= MAX_ROOMS) return null; let code; do code = Array.from({ length: 4 }, () => LET[randomInt(LET.length)]).join(''); while (rooms.has(code));
  const socks = new Map(); // player id to socket
  const r = new RW.Room(code, opt, (id, m) => { const w = socks.get(id); if (!w || w.readyState !== 1) return; if (m.t === 's' && w.bufferedAmount > 400000) return w.terminate(); w.send(JSON.stringify(m)); }); // a line this far behind cannot catch up
  r.socks = socks; rooms.set(code, r); return r;
}
function seat(w, r, m) {
  if (!r) return no(w, 'The server is full. Try again in a few minutes.'); if (r.humans() >= 12) return no(w, 'That room is full.');
  const id = r.nextId; r.socks.set(id, w); w.send(JSON.stringify({ t: 'hi', id, code: r.code })); w.room = r; w.pid = id;
  const p = r.add(typeof m.name === 'string' ? m.name : 'Pilot', m.ch, false); if (!p) { r.socks.delete(id); w.room = null; return no(w, 'That room is full.'); } w.pid = p.id; if (p.id !== id) { r.socks.delete(id); r.socks.set(p.id, w); }
}
function no(w, m) { w.send(JSON.stringify({ t: 'err', m })); w.close(); }
function hello(w, m) {
  if (m.t === 'join') { const r = rooms.get(String(m.code || '').toUpperCase().slice(0, 4)); r ? seat(w, r, m) : no(w, 'No room has that code. Check it with your friend.'); }
  else if (m.t === 'create') seat(w, newRoom({ ...(m.o && typeof m.o === 'object' ? m.o : {}), open: 0 }), m);
  else if (m.t === 'quick') { let r = [...rooms.values()].filter(r => r.opt.open && r.humans() < 12).sort((a, b) => b.humans() - a.humans())[0]; if (!r) { r = newRoom({ map: RW.MAPS[randomInt(RW.MAPS.length)].id, bots: 6, mode: 'ffa', mins: 5, goal: 25, open: 1 }); if (r) r.auto = 30; } seat(w, r, m); }
  else w.close();
}
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: false });
wss.on('connection', w => {
  w.alive = true; w.count = 0; w.on('error', () => {}); const late = setTimeout(() => { if (!w.room) w.close(); }, 8000);
  w.on('message', d => {
    if (++w.count > 240) return w.terminate(); // messages per second
    let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object') return;
    if (!w.room) return hello(w, m); if (m.t === 'po') { if (m.v === w.pv && w.pt) { const p = w.room.players.get(w.pid); if (p) p.ping = Math.min(999, Date.now() - w.pt); w.pt = 0; } w.alive = true; return; } w.room.recv(w.pid, m);
  });
  w.on('close', () => { clearTimeout(late); const r = w.room; if (!r) return; r.socks.delete(w.pid); r.remove(w.pid); if (!r.humans()) rooms.delete(r.code); });
});
setInterval(() => { for (const w of wss.clients) w.count = 0; }, 1000).unref();
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } if (w.room && !w.pt) { w.pv = randomInt(1e9); w.pt = Date.now(); w.send(JSON.stringify({ t: 'pi', v: w.pv })); } } }, 3000).unref();
setInterval(() => { for (const w of wss.clients) { if (w.room && w.pt && Date.now() - w.pt > 20000) w.terminate(); } for (const r of rooms.values()) r.roster(); }, 10000).unref();

/* ----- the clock: 60 steps and 30 snapshots a second ----- */
let next = performance.now(), n = 0;
function beat() {
  const now = performance.now(); if (now - next > 250) next = now; // after a stall, carry on rather than sprint
  while (next <= now) {
    next += 1000 / 60; n++;
    for (const r of rooms.values()) try {
      r.step(); if (n % 2 === 0) r.snapshot();
      if (r.auto !== undefined && r.phase === 'lobby' && r.humans() && --r.auto <= 0) { r.start(); const i = RW.MAPS.findIndex(m => m.id === r.opt.map); r.opt.map = RW.MAPS[(i + 1) % RW.MAPS.length].id; r.auto = 60; }
    } catch (e) { console.error('Room', r.code, 'closed after an error:', e); for (const w of r.socks.values()) w.close(); rooms.delete(r.code); }
  }
  setTimeout(beat, Math.max(1, next - performance.now()));
}
beat();
server.listen(PORT, () => console.log('Rustwing Skirmish is running on http://localhost:' + PORT));
