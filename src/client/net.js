/* Rooms without a game server. The host's browser runs the match and friends connect
   straight to it. The free PeerJS service only introduces the browsers to each other. */
import { Peer } from 'peerjs'; import { Room } from '../shared/room.js'; import { Ops } from '../campaign/ops.js';
const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ', id = c => 'cinder-ridge-' + c, MAXQ = 400000;
const opts = () => Object.assign({ debug: 0 }, window.CR_PEER);
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => LET[n % LET.length]).join('');

export class PeerHost {
  constructor(game, hello, cb) {
    this.local = true; this.game = game; this.cb = cb; this.hello = hello; this.q = []; this.n = 0; this.links = new Map(); this.hold = true; if (hello.solo) setTimeout(() => { if (!this.done) this.begin(''); }, 0); else this.open(4);
    this.bye = () => this.close(); addEventListener('pagehide', this.bye);
  }
  open(tries) {
    const code = newCode(), p = this.peer = new Peer(id(code), opts());
    p.on('open', () => { if (this.room || this.done) return; this.begin(code); });
    p.on('connection', c => this.guest(c)); p.on('disconnected', () => { if (!this.done && this.room) setTimeout(() => { if (!this.done && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
    p.on('error', e => { if (this.room || this.done) return; p.destroy(); if (e.type === 'unavailable-id' && tries) this.open(tries - 1); else this.cb.err('The room could not be opened. Check your internet connection and try again.'); });
  }
  begin(code) {
    this.code = code; this.room = new (this.hello.o.story !== undefined ? Ops : Room)(code, this.hello.o, (to, m) => {
      if (to === this.id || this.id === undefined) { this.q.push(m); return; } const l = this.links.get(to); if (!l) return;
      const d = l.c.dataChannel; if (!d || d.readyState !== 'open') return; if (d.bufferedAmount > MAXQ) return l.drop(); l.c.send(JSON.stringify(m));
    });
    this.id = this.room.add(this.hello.name, this.hello.team, this.hello.kit).id; this.cb.hi({ id: this.id, code }); this.room.roster(); this.room.step(); this.room.snapshot(); this.flush(); this.last = performance.now(); this.acc = 0;
    this.beat = setInterval(() => this.check(), 3000);
    // a hidden or covered tab stops drawing, so a worker keeps the match going for everyone else
    const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })); this.clock = new Worker(u); this.clock.onmessage = () => { if (performance.now() - this.last > (document.hidden ? 0 : 60)) this.pump(); }; URL.revokeObjectURL(u);
  }
  guest(c) {
    let pid = 0, count = 0, since = performance.now(); const late = setTimeout(() => { if (!pid) c.close(); }, 10000);
    const no = m => { try { c.send(JSON.stringify({ t: 'err', m })); } catch (e) {} setTimeout(() => c.close(), 500); };
    const l = { c, pt: 0, pv: 0, heard: performance.now(), drop: () => { clearTimeout(late); if (pid) { const p = pid; pid = 0; this.links.delete(p); this.room.remove(p); } c.close(); } };
    c.on('close', l.drop); c.on('error', l.drop);
    c.on('data', d => {
      const now = performance.now(); if (now - since > 1000) { since = now; count = 0; } if (++count > 240) return l.drop(); if (typeof d !== 'string' || d.length > 4096) return;
      let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object' || !this.room || this.done) return; l.heard = now;
      if (!pid) {
        if (m.t !== 'join') return; if (this.room.humans() >= 12) return no('That room is full.'); clearTimeout(late); const next = this.room.nextId; this.links.set(next, l); pid = next; c.send(JSON.stringify({ t: 'hi', id: next, code: this.code }));
        if (!this.room.add(typeof m.name === 'string' ? m.name : 'Player', m.team, m.kit)) { this.links.delete(next); pid = 0; return no('That room is full.'); } this.flush(); return;
      }
      if (m.t === 'po') { if (m.v === l.pv && l.pt) { const p = this.room.players.get(pid); if (p) p.ping = Math.min(999, Math.round(now - l.pt)); l.pt = 0; } return; }
      if (m.t === 'in') l.plays = true; this.room.recv(pid, m); this.flush();
    });
  }
  check() { // a browser that is busy loading a map answers late, so only real silence counts
    const now = performance.now(), busy = now - (this.seen || now) > 6000; this.seen = now; for (const l of [...this.links.values()]) { if (busy) l.heard = now; if (now - l.heard > (l.plays ? 15000 : 60000)) { l.drop(); continue; } l.pv = Math.floor(Math.random() * 1e9); l.pt = now; try { l.c.send(JSON.stringify({ t: 'pi', v: l.pv })); } catch (e) {} } if (++this.k % 3 === 0) this.room.roster(); this.flush(); }
  send(m) { if (this.room) { this.room.recv(this.id, m); this.flush(); } }
  flush() { const q = this.q; this.q = []; for (const m of q) this.game.msg(m); }
  pump() { // real time, however fast this screen draws
    if (!this.room || this.done) return; const now = performance.now(); if (this.hold && !this.links.size) { this.last = now; return; } this.acc += Math.min(250, now - this.last) * .06; this.last = now;
    while (this.acc >= 1) { this.acc--; this.room.step(); if (++this.n % 2 === 0) this.room.snapshot(); } this.flush();
  }
  close() { if (this.done) return; this.done = true; removeEventListener('pagehide', this.bye); clearInterval(this.beat); if (this.clock) this.clock.terminate(); for (const l of this.links.values()) l.c.close(); this.peer?.destroy(); }
}
PeerHost.prototype.k = 0;

export class PeerGuest {
  constructor(game, hello, cb) {
    this.game = game; this.cb = cb; const p = this.peer = new Peer(opts()); let c = null;
    const fail = m => { if (this.done) return; if (this.id) { this.close(); cb.lost('The host left, so the room closed.'); } else { this.close(); cb.err(m); } };
    const slow = setTimeout(() => fail('Your two networks would not connect directly. Try another Wi-Fi or mobile data, or let someone else host.'), 20000);
    p.on('open', () => {
      if (c || this.done) return; c = this.c = p.connect(id(hello.code), { reliable: true, serialization: 'raw' });
      c.on('open', () => { this.heard = performance.now(); c.send(JSON.stringify(hello)); });
      c.on('data', d => { if (this.done || typeof d !== 'string') return; this.heard = performance.now(); let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m) return; if (m.t === 'hi') { clearTimeout(slow); this.id = m.id; this.code = hello.code; cb.hi({ id: m.id, code: hello.code }); } else if (m.t === 'err') fail(String(m.m)); else if (m.t === 'pi') this.send({ t: 'po', v: m.v }); else game.msg(m); });
      c.on('close', () => fail('The host closed the room.')); c.on('error', () => fail('The connection to the host failed.'));
    });
    p.on('error', e => { if (e.type === 'peer-unavailable') fail('No room has that code. Check it with your friend, and that they still have the room open.'); else if (!this.id) fail('The room could not be reached. Check your internet connection and try again.'); });
    this.watch = setInterval(() => { const now = performance.now(); if (now - (this.seen || now) > 2500) this.heard = now; this.seen = now; if (this.id && performance.now() - this.heard > 12000) fail(''); }, 1000);
    this.slow = slow; this.bye = () => this.close(); addEventListener('pagehide', this.bye);
  }
  send(m) { const c = this.c; if (c && c.open && !this.done) c.send(JSON.stringify(m)); }
  close() { this.done = true; clearInterval(this.watch); clearTimeout(this.slow); removeEventListener('pagehide', this.bye); if (this.c) this.c.close(); this.peer.destroy(); }
}
