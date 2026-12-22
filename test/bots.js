// Plays every map with bots only and reports kills, falls, stuck pilots and cost per tick.
const RW = require('../shared/room.js');
let bad = 0;
for (const d of RW.MAPS) for (const mode of ['ffa', 'team']) {
  const kinds = {}; let falls = 0, bytes = 0, snaps = 0;
  const r = new RW.Room('TEST', { map: d.id, mode, bots: 11, skill: 2, mins: 3, goal: 100 }, (id, m) => { if (m.t === 's') { bytes += JSON.stringify(m).length; snaps++; for (const e of m.e) if (e[0] === 'k') { kinds[e[3]] = (kinds[e[3]] || 0) + 1; if (e[1] === e[2] || !e[2]) falls++; } } });
  const me = r.add('Tester', 0); r.start(); const t0 = process.hrtime.bigint(); let n = 0, still = 0;
  const seen = new Set();
  while (r.phase === 'play' && n < 60 * 180) { r.step(); n++; if (n % 2 === 0) r.snapshot(); if (n % 60 === 0) for (const p of r.players.values()) if (p.bot && p.alive) { if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) bad++; if (RW.solid(r.map, p.x, p.y)) bad++; if (p.ai.stuck > 6) still++; seen.add((p.x / 200 | 0) + ',' + (p.y / 200 | 0)); } }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(d.id.padEnd(11), mode.padEnd(5), 'sec', (n / 60).toFixed(0), 'kills', Object.values(kinds).reduce((a, b) => a + b, 0), 'own/fall', falls, 'stuck', still, 'areas', seen.size, 'ms/tick', (ms / n).toFixed(3), 'KB/s', (bytes / snaps * 30 / 1024).toFixed(0), JSON.stringify(kinds));
}
console.log(bad ? 'BAD STATES ' + bad : 'ok'); process.exit(bad ? 1 : 0);
