// Starts a real server, connects real sockets and checks joining, teams, prediction and bad input.
const { spawn } = require('child_process'), WebSocket = require('ws'), path = require('path'), RW = require('../shared/room.js');
const PORT = 3177, url = `ws://localhost:${PORT}/ws`, wait = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (c, t) => { console.log((c ? 'pass ' : 'FAIL ') + t); if (!c) fails++; };
function client(hello, lag) {
  const c = { snaps: 0, ev: [], room: null, w: new WebSocket(url), me: RW.resetPilot({}, 0, 0), pend: [], seq: 0, worst: 0, off: 0, n: 0 };
  c.w.on('open', () => c.w.send(JSON.stringify(hello))); c.w.on('error', () => {}); c.w.on('close', () => c.closed = true);
  const take = m => {
    if (m.t === 'hi') { c.id = m.id; c.code = m.code; } if (m.t === 'err') c.err = m.m; if (m.t === 'room') c.room = m; if (m.t === 'pi') c.send({ t: 'po', v: m.v }); if (m.t === 'start') { c.map = RW.getMap(m.map); c.started = true; } if (m.t === 'end') c.ended = m;
    if (m.t === 's') { c.snaps++; c.last = m; c.ev.push(...m.e); const p = c.me, ox = p.x, oy = p.y, knocked = m.e.some(e => e[0] === 'x' || e[0] === 'd' || e[0] === 'r'); RW.PF.forEach((k, i) => p[k] = m.me[i]); c.pend = c.pend.filter(i => i[0] > m.a); const live = m.p.find(q => q[0] === c.id)[8] & 1; if (live && !m.c[1]) { for (const i of c.pend) RW.stepPilot(p, i[1], i[2], c.map, null); if (c.live && !knocked && m.c[0] < c.clock0 - 120) { const d = Math.hypot(ox - p.x, oy - p.y); c.worst = Math.max(c.worst, d); c.n++; if (d > 3) c.off++; } } if (m.c[1]) c.clock0 = m.c[0]; c.live = live && !m.c[1]; }
  };
  c.w.on('message', d => lag ? setTimeout(() => take(JSON.parse(d)), lag) : take(JSON.parse(d)));
  c.send = m => { const s = JSON.stringify(m); const go = () => { if (c.w.readyState === 1) c.w.send(s); }; lag ? setTimeout(go, lag) : go(); };
  c.play = f => { let t = performance.now(), out = []; c.timer = setInterval(() => { while (t < performance.now()) { t += 1000 / 60; const i = [++c.seq, f(c.seq), Math.sin(c.seq / 40) * 3, c.last ? c.last.k : 0]; c.pend.push(i); out.push(i); if (c.live) RW.stepPilot(c.me, i[1], i[2], c.map, null); } if (out.length > 1) { c.send({ t: 'i', a: out }); out = []; } }, 8); };
  c.stop = () => { clearInterval(c.timer); c.w.close(); }; return c;
}
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT }, stdio: 'inherit' }); await wait(700);
  try {
    const a = client({ t: 'create', name: 'Ada', ch: 1, o: { map: 'foundry', mode: 'team', bots: 2, skill: 2, mins: 5 } }, 60); await wait(500); ok(/^[A-Z]{4}$/.test(a.code), 'creating a room gives a four-letter code');
    const b = client({ t: 'join', code: a.code.toLowerCase(), name: '<b>Bo</b>', ch: 9 }, 40), c = client({ t: 'join', code: a.code, name: 'Cy', ch: 2 }), bad = client({ t: 'join', code: 'ZZZZ', name: 'x' }); await wait(500);
    ok(b.code === a.code && c.code === a.code, 'two more people join with the code'); ok(!!bad.err, 'an unknown code is refused'); ok(a.room.ps.length === 3 && !a.room.ps.some(p => /[<>]/.test(p[1])), 'everyone is listed, with names cleaned');
    b.send({ t: 'opt', o: { map: 'quarry' } }); b.send({ t: 'start' }); await wait(200); ok(!a.started && a.room.opt.map === 'foundry', 'only the host can change rules or start');
    a.send({ t: 'team', v: 0 }); b.send({ t: 'team', v: 1 }); c.send({ t: 'team', v: 1 }); await wait(250); a.send({ t: 'start' }); await wait(400); ok(a.started && b.started && c.started, 'the match starts for all three');
    ok(b.room.ps.length === 5 && b.room.ps.find(p => p[0] === b.id)[2] === 1, 'two bots fill in and chosen teams are kept');
    for (const x of [null, 5, '[]', '{', '{"t":"i","a":[[1e9,"x",null]]}', '{"t":"i","a":{}}', '{"t":"opt","o":null}', '{"t":"chat","v":{}}', '{"t":"i","a":[[5,1.5,1e400,{}]]}', '{"t":"__proto__"}']) c.w.send(String(x));
    const B = RW.B; a.play(i => (i % 160 < 80 ? B.R : B.L) | (i % 50 < 28 ? B.UP : 0) | (i % 120 === 5 ? B.DASH : 0) | (i % 9 < 6 ? B.FIRE : 0)); b.play(i => (i % 220 < 110 ? B.L : B.R) | (i % 70 < 30 ? B.UP : 0) | B.FIRE); c.play(i => (i % 30 < 15 ? B.UP : 0) | (i % 200 === 0 ? B.THROW : 0) | B.R);
    await wait(14000); console.log('     snapshots', a.snaps, b.snaps, 'corrections over 3px: a', a.off + '/' + a.n, 'b', b.off + '/' + b.n, 'worst', a.worst.toFixed(1), b.worst.toFixed(1), 'pings', a.room.ps.map(p => p[7]).join());
    ok(a.snaps > 400, 'snapshots arrive about 30 times a second'); ok(a.off / a.n < .06 && b.off / b.n < .06, 'the browser predicts its own pilot correctly at 80 to 120 ms ping'); ok(b.ev.some(e => e[0] === 's' && e[1] === a.id), "one player's shots reach the others"); for (let i = 0; i < 60 && !a.ev.some(e => e[0] === 'd'); i++) await wait(500); ok(a.ev.some(e => e[0] === 'd'), 'hits are dealt');
    a.stop(); await wait(300); ok(b.room.host === b.id && !b.room.ps.some(p => p[1] === 'Ada'), 'when the host leaves, someone else becomes host'); const q = client({ t: 'quick', name: 'Q' }), r = client({ t: 'quick', name: 'R' }); await wait(1500); ok(q.code && q.code === r.code && q.started && r.started, 'quick match puts strangers in one running room');
    const flood = client({ t: 'join', code: b.code, name: 'F' }); await wait(200); for (let i = 0; i < 400; i++) flood.w.send('{}'); await wait(300); ok(flood.closed, 'a flooding client is cut off');
    b.stop(); c.stop(); q.stop(); r.stop(); await wait(400); const s = await (await fetch(`http://localhost:${PORT}/api/status`)).json(); ok(s.rooms === 0, 'empty rooms are closed'); ok((await fetch(`http://localhost:${PORT}/../package.json`)).status === 404 && (await fetch(`http://localhost:${PORT}/server.js`)).status === 404, 'only the game files are served');
  } finally { srv.kill(); }
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
