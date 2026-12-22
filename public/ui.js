/* Menus, heads-up display and controls. */
(function () {
'use strict';
const RW = window.RW, A = window.Art, S = window.Sound, { B, WEAPONS, THROWS, CHASSIS, MAPS } = RW, $ = id => document.getElementById(id);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
const save = { name: '', ch: 0, fx: 80, mu: 50, view: 860, auto: true, opt: { map: 'quarry', mode: 'ffa', bots: 5, skill: 1, mins: 5, goal: 25, ff: 0 } };
try { const o = JSON.parse(localStorage.getItem('rustwing') || '{}'); Object.assign(save, o, { opt: Object.assign(save.opt, o.opt) }); } catch (e) {}
const keep = () => { try { localStorage.setItem('rustwing', JSON.stringify(save)); } catch (e) {} };
if (!save.name) save.name = 'Pilot' + (100 + Math.floor(Math.random() * 900));

const game = new window.Game($('view')); let net = null, online = false, where = 'home', paused = false, last = null, ending = false;
const G = window.RWGame = { game, get net() { return net; }, get where() { return where; } };
const touch = matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch', touch);

/* ----- screens ----- */
const PANELS = ['home', 'lobby', 'helpBox', 'setBox', 'pause', 'over'];
function show(id) { PANELS.forEach(p => $(p).hidden = p !== id); if (id) $(id).scrollTop = 0; document.body.classList.toggle('play', !id); game.pad.bits = 0; }
function place(w) { where = w; const m = w === 'match'; $('hud').hidden = !m; $('touch').hidden = !(m && touch); $('board').hidden = true; if (w === 'home' || w === 'lobby') show(w); }
function note(t) { $('note').textContent = t || ''; }
let backTo = null; function pop(id) { backTo = PANELS.find(p => !$(p).hidden) || null; show(id); }
document.querySelectorAll('.closer').forEach(b => b.onclick = () => { keep(); show(backTo); });
addEventListener('pointerdown', () => S.init(), true); addEventListener('keydown', () => S.init(), true);
document.addEventListener('click', e => { if (e.target.closest('button')) S.play('click', .7); });

function demo() { const id = MAPS[Math.floor(Math.random() * MAPS.length)].id; if (net) net.close(); game.demo = true; net = null; const l = new window.Local(game, '', 0, { map: id, bots: 7, mode: 'ffa', mins: 20, goal: 100, skill: 1 }, true); net = l; game.attach(l); }
function home(msg) { if (net) net.close(); net = null; paused = ending = false; place('home'); note(msg); demo(); }

/* ----- pilot picker ----- */
function portrait(ch, col, size) { const c = A.cv(size, size), g = c.getContext('2d'), b = A.bird(ch, col); g.translate(size * .5, size * .56); g.scale(size / 64, size / 64); g.lineJoin = g.lineCap = 'round'; A.drawBird(g, b, { x: 0, y: 0, vx: 0, aim: 0, run: 0, og: 1, wing: .3, wep: 0, kick: 0, t: 0, melee: 0 }); return c; }
function birds() { const box = $('birds'); box.textContent = ''; CHASSIS.forEach((n, i) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', save.ch === i); b.append(portrait(i, null, 128), n); b.onclick = () => { save.ch = i; keep(); birds(); if (online && net) net.send({ t: 'ch', v: i }); }; box.append(b); }); }
$('name').value = save.name; $('name').oninput = e => { save.name = e.target.value.trim() || 'Pilot'; keep(); };

/* ----- match settings, shared by solo and online rooms ----- */
let opt = save.opt, host = true;
const RULES = [['mode', 'Mode', [['ffa', 'Free for all'], ['team', 'Two teams']]], ['bots', 'Bots', [[0, '0'], [3, '3'], [5, '5'], [7, '7'], [9, '9'], [11, '11']]], ['skill', 'Bot skill', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']]], ['mins', 'Time limit', [[3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']]], ['goal', 'Kills to win', [[10, '10'], [25, '25'], [50, '50'], [100, '100']]], ['ff', 'Friendly fire', [[0, 'Off'], [1, 'On']]]];
function pick(k, v) { if (!host) return; if (online) net.send({ t: 'opt', o: { [k]: v } }); else { opt[k] = v; keep(); rules(); } }
const thumbs = {};
function rules() {
  const m = $('maps'), o = $('opts'), f = document.activeElement && document.activeElement.dataset.k; m.textContent = o.textContent = '';
  MAPS.forEach(d => { const b = el('button'); b.dataset.k = 'map' + d.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', opt.map === d.id); b.disabled = !host && opt.map !== d.id; const src = thumbs[d.id] || (thumbs[d.id] = A.thumb(RW.getMap(d.id), 300, 112)); b.append(src, el('b', '', d.name), el('span', '', d.blurb)); b.onclick = () => pick('map', d.id); m.append(b); });
  const any = el('button', 'any', 'Pick one for me'); any.dataset.k = 'any'; any.disabled = !host; any.onclick = () => { const o = MAPS.filter(d => d.id !== opt.map); pick('map', o[Math.floor(Math.random() * o.length)].id); }; m.append(any);
  RULES.forEach(([k, n, vs]) => { if (k === 'ff' && opt.mode !== 'team') return; const r = el('div', 'opt'), s = el('div', 'seg'); vs.forEach(([v, t]) => { const b = el('button', opt[k] === v ? 'on' : '', t); b.dataset.k = k + v; b.setAttribute('aria-pressed', opt[k] === v); b.disabled = !host && opt[k] !== v; b.onclick = () => pick(k, v); s.append(b); }); r.append(el('span', '', n), s); o.append(r); });
  if (f) { const b = document.querySelector(`[data-k="${f}"]`); if (b) b.focus(); }
}
function lobby(r) {
  $('codeBox').hidden = $('people').hidden = !online; $('lobTitle').textContent = online ? (host ? 'Your room' : 'Waiting for the host') : 'Set up a match'; $('start').hidden = !host; if (online) $('codeBig').textContent = r.code; rules();
  if (online) { const box = $('plist'); box.textContent = ''; r.ps.forEach(p => { const d = el('div', 'who'), c = portrait(p[3], r.opt.mode === 'team' ? A.TEAM[p[2]] : null, 72); d.append(c, el('b', r.opt.mode === 'team' ? 't' + p[2] : '', p[1]), el('small', '', (p[0] === r.host ? 'Host' : p[7] ? p[7] + ' ms' : ''))); if (p[0] === net.id && r.opt.mode === 'team') { const b = el('button', '', 'Switch team'); b.onclick = () => net.send({ t: 'team', v: p[2] ? 0 : 1 }); d.append(b); } box.append(d); }); }
}

/* ----- starting and leaving ----- */
$('solo').onclick = () => { online = false; host = true; opt = save.opt; place('lobby'); lobby(); };
$('start').onclick = () => { if (online) net.send({ t: 'start' }); else solo(); };
function solo() { if (net) net.close(); game.demo = false; const l = new window.Local(game, save.name, save.ch, opt); net = l; game.attach(l); l.send({ t: 'start' }); }
$('back').onclick = $('quit').onclick = $('overLeave').onclick = () => { online = false; home(); try { history.replaceState(null, '', location.pathname); } catch (e) {} };
$('again').onclick = () => { ending = false; if (online) { if (host) net.send({ t: 'start' }); } else solo(); };
$('resume').onclick = () => { paused = false; if (net) net.paused = false; show(null); };
function pause() { if (where !== 'match' || ending) return; paused = true; if (net.solo) net.paused = true; $('pauseNote').textContent = online ? p2p && host ? 'The match carries on. You are the host, so leaving closes the room.' : 'The match carries on without you.' : 'The match is stopped until you come back.'; show('pause'); }
$('help').onclick = $('pHelp').onclick = () => pop('helpBox'); $('sets').onclick = $('pSets').onclick = () => pop('setBox');
let tryNet = null, p2p = false;
function connect(hello) {
  note('Connecting…'); if (tryNet) tryNet.close(); const Net = !p2p ? window.Online : hello.t === 'create' ? window.PeerHost : window.PeerGuest, n = tryNet = new Net(game, Object.assign({ name: save.name, ch: save.ch }, hello), {
    hi: m => { tryNet = null; if (net) net.close(); online = true; net = n; game.demo = false; game.attach(n); game.playing = false; note(''); try { history.replaceState(null, '', '?room=' + m.code); } catch (e) {} },
    err: t => { if (tryNet === n) tryNet = null; n.close(); if (!online) note(t); }, lost: why => { if (tryNet === n) tryNet = null; if (net === n || !online) { online = false; if (net === n) home(why || 'The connection to the server was lost.'); else note('The server could not be reached.'); } } });
}
$('quick').onclick = () => connect({ t: 'quick' }); $('make').onclick = () => connect({ t: 'create', o: save.opt });
$('joinForm').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length === 4) connect({ t: 'join', code: c }); else note('A room code has four letters.'); };
$('copy').onclick = () => { const u = location.origin + location.pathname + '?room=' + net.code, done = t => { $('copy').textContent = t; setTimeout(() => $('copy').textContent = 'Copy invite link', 1600); }; const fallback = () => { const i = el('input'); i.value = u; $('codeBox').append(i); i.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} i.remove(); done(ok ? 'Copied' : 'Share the code'); }; navigator.clipboard ? navigator.clipboard.writeText(u).then(() => done('Copied'), fallback) : fallback(); };
if (window.RW_SOLO) noServer(); else fetch('api/status').then(r => r.ok ? r.json() : Promise.reject()).then(s => { if (s.game !== 'rustwing') throw 0; invited(); }).catch(noServer);
function invited() { const c = new URLSearchParams(location.search).get('room'); if (c) { $('code').value = c.slice(0, 4).toUpperCase(); note('You have been invited to room ' + $('code').value + '. Press Join with code.'); } }
function noServer() { // on a static host, rooms run in the host's browser instead
  const solo = () => { $('netBox').hidden = true; note('This copy is for solo play only.'); }, add = f => new Promise((ok, no) => { const s = el('script'); s.src = f; s.onload = ok; s.onerror = no; document.head.append(s); });
  if (window.RW_SOLO || !window.RTCPeerConnection) return solo();
  add('lib/peerjs.min.js').then(() => add('p2p.js')).then(() => { p2p = true; $('quick').hidden = true; invited(); }).catch(solo);
}

/* ----- what the match tells us ----- */
game.hooks = {
  load: m => { if (!game.demo) { $('loadName').textContent = RW.getMap(m.map).name; } },
  room: r => { if (game.demo || !net) return; last = r; if (online) { opt = r.opt; host = r.host === net.id; if (r.phase === 'lobby') { if (where !== 'lobby') { ending = false; place('lobby'); } lobby(r); } } if (!$('over').hidden) { final(); $('again').hidden = !host; } },
  start: m => { if (game.demo) return; paused = ending = false; feedClear(); place('match'); show(null); $('hud').classList.toggle('team', m.mode === 'team'); face(); big(RW.getMap(m.map).name, 2.4); shownGun = ''; const c = $('mini'); c.height = game.mini.height; if (touch && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}), () => {}); },
  end: m => { if (game.demo) return; ending = true; S.play('end', .9); S.thrust(false); endMsg = m; const t = endTitle(m); big(t, 1.6); setTimeout(() => { if (!ending || where !== 'match') return; $('overTitle').textContent = t; final(); $('again').hidden = !host; $('again').textContent = online ? 'Start another match' : 'Play again'; show('over'); }, 1500); },
  kill: kill, got: (k, s) => { const t = k === 'w' ? WEAPONS[s].n : { hp: 'Repair kit', ar: 'Armour plate', nade: 'Frag grenades', mine: 'Proximity mines', flask: 'Fire flasks', fuel: 'Endless fuel for 10 seconds', rage: 'Extra damage for 10 seconds' }[k]; tip(t, 1.6); },
  chat: m => { const p = el('p'); p.append(el('b', '', m.n + ' '), m.v); $('lines').append(p); while ($('lines').children.length > 5) $('lines').firstChild.remove(); setTimeout(() => p.remove(), 9000); },
};
let endMsg = null;
function endTitle(m) { if (m.mode === 'team') { const me = game.names.get(game.id); return m.win < 0 ? 'A draw' : me && me.team === m.win ? 'Your team wins' : ['Ember team', 'Tide team'][m.win] + ' wins'; } const w = game.names.get(m.win); return m.win === game.id ? 'You win the skirmish' : (w ? w.name : 'Nobody') + ' wins'; }
function table() {
  const team = game.mode === 'team', ps = [...game.names.values()].sort((a, b) => (team ? a.team - b.team : 0) || b.k - a.k || a.d - b.d), t = el('table'), h = el('tr'); ['Pilot', 'Kills', 'Deaths', 'Best run', 'Ping'].forEach(x => h.append(el('th', '', x))); t.append(h);
  ps.forEach(p => { const r = el('tr', p.id === game.id ? 'me' : ''), n = el('td', team && p.id !== game.id ? 't' + p.team : '', p.name); r.append(n, el('td', '', p.k), el('td', '', p.d), el('td', '', p.best || 0), el('td', '', p.bot ? 'Bot' : p.ping ? p.ping + ' ms' : '–')); t.append(r); }); return t;
}
function final() { $('final').replaceChildren(table()); }
function face() { const p = game.names.get(game.id) || { ch: save.ch, team: 0 }, g = $('face').getContext('2d'); g.clearRect(0, 0, 128, 128); const b = A.bird(p.ch, game.col(p)); g.save(); g.translate(58, 80); g.scale(2.1, 2.1); A.put(g, b.head, 0, 0); g.restore(); }
let bigT = 0, tipT = 0; function big(t, s) { $('big').textContent = t; $('big').classList.add('show'); bigT = performance.now() + s * 1000; } function tip(t, s) { $('small').textContent = t; tipT = performance.now() + s * 1000; }
function feedClear() { $('feed').textContent = ''; $('lines').textContent = ''; }
const small = {}; function pic(how) { const k = String(how); if (!small[k]) { const c = small[k] = A.cv(100, 44), g = c.getContext('2d'); g.translate(50, 22); if (typeof how === 'number') { A.put(g, A.gun(how), 0, 0); } else if (k[0] === 't') { g.scale(1.5, 1.5); A.put(g, A.ammo(+k[1]), 0, 0); } else { g.fillStyle = '#fff3d8'; g.font = '700 24px "Saira Semi Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText({ melee: 'bash', fall: 'fall', melt: 'melted' }[k] || '×', 0, 0); } } const c = A.cv(100, 44); c.getContext('2d').drawImage(small[k], 0, 0); return c; }
function kill(e) {
  if (game.demo) return; const v = game.names.get(e[1]), k = game.names.get(e[2]); if (!v) return; const li = el('li', e[1] === game.id || e[2] === game.id ? 'me' : ''); if (k && k !== v) li.append(el('span', '', k.name)); li.append(pic(e[3])); if (e[4]) li.append(el('small', '', 'headshot')); li.append(el('span', '', v.name)); $('feed').append(li); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => li.remove(), 6000);
  if (e[2] === game.id && e[1] !== game.id) { const n = e[9]; if (n >= 3) big({ 3: 'Three in a row', 4: 'Four in a row', 5: 'Storm warning', 7: 'Unscrewed', 10: 'Sky tyrant' }[n] || n + ' in a row', 1.6); else tip((e[4] ? 'Headshot on ' : 'You took down ') + v.name, 1.8); }
}

/* ----- heads-up display ----- */
const shown = {}; function set(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } } function bar(id, v) { v = Math.round(v * 100) / 100; if (shown[id] !== v) { shown[id] = v; $(id).style.transform = `scaleX(${v})`; } }
let shownGun = '', shownT = '';
function hud() {
  if (where !== 'match' || !game.mine) return; const now = performance.now(), p = game.me, m = game.mine, c = game.info; if (bigT && now > bigT) { bigT = 0; $('big').classList.remove('show'); } if (tipT && now > tipT) { tipT = 0; $('small').textContent = ''; }
  const s = Math.max(0, Math.ceil(c[0] / 60)); set('clock', c[1] > 0 ? String(Math.ceil(c[1] / 60)) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
  if (game.mode === 'team') { set('sA', String(c[2])); set('sB', String(c[3])); } else { const me = game.names.get(game.id), top = Math.max(0, ...[...game.names.values()].filter(q => q.id !== game.id).map(q => q.k)); set('sA', 'You ' + (me ? me.k : 0)); set('sB', 'Best rival ' + top); }
  const hp = game.alive ? m[6] : 0; bar('bHp', hp / 100); set('nHp', String(hp)); $('bHp').style.background = hp > 50 ? '#6fcf4a' : hp > 25 ? '#f0a02e' : '#e8432e'; bar('bAr', m[7] / 100); set('nAr', m[7] ? 'Armour ' + m[7] : 'No armour'); bar('bFu', p.fuel / 100); $('bFu').parentNode.classList.toggle('dry', p.fuel < 20);
  const w = p['s' + p.cur], mag = p['m' + p.cur], res = p['r' + p.cur]; set('ammo', p.rel ? 'Reload' : mag + ' / ' + (res < 0 ? '∞' : res)); const gk = w + '|' + p.s0 + '|' + p.s1; if (gk !== shownGun) { shownGun = gk; const g = $('gunPic').getContext('2d'); g.clearRect(0, 0, 184, 80); g.save(); g.translate(92, 40); g.scale(1.9, 1.9); A.put(g, A.gun(w), 0, 0); g.restore(); const o = p['s' + (p.cur ^ 1)]; set('gunName', WEAPONS[w].n + (o >= 0 ? ' · Q for ' + WEAPONS[o].n : '')); } document.querySelector('.gun').classList.toggle('low', mag < WEAPONS[w].mag * .25);
  const tk = [p.tt, p.t0, p.t1, p.t2].join(); if (tk !== shownT) { shownT = tk; $('throws').replaceChildren(...[0, 1, 2].map(i => { const d = el('div', (i === p.tt && p['t' + i] ? 'on' : '') + (p['t' + i] ? '' : ' none')); d.title = THROWS[i].n; const k = A.cv(64, 64), g = k.getContext('2d'); g.translate(32, 32); g.scale(2.2, 2.2); A.put(g, A.ammo(i), 0, 0); d.append(k, String(p['t' + i])); return d; })); }
  if (!game.alive && !ending) { const k = game.names.get(game.killer); set('small', (k && k.id !== game.id ? k.name + ' got you. ' : '') + 'Back in ' + Math.max(1, Math.ceil(game.wait / 60))); shown.small = null; tipT = now + 100; }
  const gun = game.alive && p.s1 >= 0 && game.picks.find(q => q[1] === 'w' && q[2] !== p.s0 && q[2] !== p.s1 && Math.abs(q[3] - p.x) < 52 && Math.abs(q[4] - p.y) < 56); if (touch) $('tUse').hidden = !gun; else if (gun) tip('Press E to take the ' + WEAPONS[gun[2]].n, .15);
  mini();
}
let miniN = 0; function mini() {
  if (++miniN % 3) return; const c = $('mini'), g = c.getContext('2d'), k = 220 / game.map.W; g.clearRect(0, 0, c.width, c.height); g.globalAlpha = .75; g.drawImage(game.mini, 0, 0); g.globalAlpha = 1;
  for (const q of game.picks) if (q[1] !== 'w') A.dot(g, q[3] * k, q[4] * k, 2.2, A.ICON[q[1]]); for (const s of game.seen) { const mine = s.id === game.id, pal = game.ally(s.id, game.id); if (!mine && !pal && !(game.time - (game.blips.get(s.id) || -9) < 1.6)) continue; A.dot(g, s.x * k, s.y * k, mine ? 5 : 4.2, '#240c24'); A.dot(g, s.x * k, s.y * k, mine ? 3.8 : 3, mine ? '#ffcb52' : pal ? '#8fe06a' : '#ff5a4a'); }
}

/* ----- keyboard and mouse ----- */
const pad = game.pad, KEY = { KeyA: 'L', ArrowLeft: 'L', KeyD: 'R', ArrowRight: 'R', KeyW: 'UP', ArrowUp: 'UP', Space: 'UP', KeyS: 'DOWN', ArrowDown: 'DOWN', ShiftLeft: 'DASH', ShiftRight: 'DASH', KeyR: 'RELOAD', KeyQ: 'SWAP', KeyE: 'USE', KeyF: 'MELEE', KeyG: 'THROW', KeyX: 'NEXT' };
const free = () => where === 'match' && !paused && $('say').hidden && PANELS.every(p => $(p).hidden);
addEventListener('keydown', e => {
  if (where !== 'match') return;
  if (e.code === 'Escape') { if (!$('say').hidden) { $('say').hidden = true; $('say').value = ''; } else if (free()) pause(); else if (!$('pause').hidden) $('resume').onclick(); return; }
  if (e.code === 'Enter' && online && !paused && !ending) { const i = $('say'); if (i.hidden) { i.hidden = false; i.focus(); pad.bits = 0; } else { if (i.value.trim()) net.send({ t: 'chat', v: i.value }); i.value = ''; i.hidden = true; i.blur(); } e.preventDefault(); return; }
  if (!free()) return; if (e.code === 'Tab') { e.preventDefault(); if ($('board').hidden) { $('board').replaceChildren(table()); $('board').hidden = false; } return; }
  const b = B[KEY[e.code]]; if (b) { e.preventDefault(); if (!e.repeat) { pad.bits |= b; pad.tap |= b; } }
});
addEventListener('keyup', e => { if (e.code === 'Tab') $('board').hidden = true; const b = B[KEY[e.code]]; if (b) pad.bits &= ~b; });
addEventListener('blur', () => { pad.bits = 0; if (where === 'match' && net && net.solo && !paused && !ending) pause(); });
const cv = $('view'); addEventListener('mousemove', e => { pad.mx = e.clientX; pad.my = e.clientY; });
cv.addEventListener('mousedown', e => { if (touch || !free()) return; const b = e.button === 0 ? B.FIRE : e.button === 2 ? B.THROW : B.NEXT; pad.bits |= b; pad.tap |= b; e.preventDefault(); });
addEventListener('mouseup', e => { pad.bits &= ~(e.button === 0 ? B.FIRE : e.button === 2 ? B.THROW : B.NEXT); }); addEventListener('contextmenu', e => { if (where === 'match') e.preventDefault(); });
let wheelT = 0; addEventListener('wheel', () => { if (free() && performance.now() - wheelT > 180) { wheelT = performance.now(); pad.tap |= B.SWAP; } }, { passive: true });

/* ----- touch: two sticks that start wherever a thumb lands ----- */
if (touch) {
  const st = {}; pad.aim = 0; const L = $('stL'), R = $('stR');
  const move = (s, x, y) => { let dx = x - s.x, dy = y - s.y; const d = Math.hypot(dx, dy), m = 54; if (d > m) { dx *= m / d; dy *= m / d; } s.n.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; const u = dx / m, v = dy / m; if (s.side) { if (d > 12) pad.aim = Math.atan2(dy, dx); pad.bits = d > 34 ? pad.bits | B.FIRE : pad.bits & ~B.FIRE; } else { pad.bits &= ~(B.L | B.R | B.UP | B.DOWN); if (u < -.3) pad.bits |= B.L; if (u > .3) pad.bits |= B.R; if (v < -.42) pad.bits |= B.UP; if (v > .7) pad.bits |= B.DOWN; if (!st.r && Math.abs(u) > .4) pad.aim = u > 0 ? 0 : Math.PI; } };
  const end = e => { for (const k of ['l', 'r']) if (st[k] && st[k].id === e.pointerId) { const s = st[k]; s.n.style.cssText = ''; s.n.firstElementChild.style.transform = ''; pad.bits &= s.side ? ~B.FIRE : ~(B.L | B.R | B.UP | B.DOWN); delete st[k]; } };
  cv.addEventListener('pointerdown', e => { if (!free()) return; const r = e.clientX > innerWidth / 2, k = r ? 'r' : 'l'; if (st[k]) return; const n = r ? R : L; n.style.left = e.clientX - 68 + 'px'; n.style.top = e.clientY - 68 + 'px'; n.style.right = n.style.bottom = 'auto'; st[k] = { id: e.pointerId, x: e.clientX, y: e.clientY, n, side: r }; });
  addEventListener('pointermove', e => { for (const k of ['l', 'r']) if (st[k] && st[k].id === e.pointerId) move(st[k], e.clientX, e.clientY); }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  document.querySelectorAll('#touch [data-b]').forEach(b => { const v = B[b.dataset.b]; b.addEventListener('pointerdown', e => { e.preventDefault(); pad.bits |= v; pad.tap |= v; }); for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, () => pad.bits &= ~v); }); $('tMenu').onclick = pause;
}

/* ----- settings and help ----- */
$('vFx').value = save.fx; $('vMu').value = save.mu; $('vView').value = save.view; $('vAuto').checked = save.auto;
function apply() { S.set(save.fx / 100, save.mu / 100); game.view = +save.view; game.auto = save.auto; if (!save.auto && game.quality !== 1) { game.quality = 1; game.resize(); } } apply();
$('vFx').oninput = e => { save.fx = +e.target.value; apply(); S.play('hit', 1); }; $('vMu').oninput = e => { save.mu = +e.target.value; apply(); }; $('vView').oninput = e => { save.view = +e.target.value; apply(); }; $('vAuto').onchange = e => { save.auto = e.target.checked; apply(); };
$('full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); };
[['A and D', 'Run'], ['W or Space', 'Jump, then hold for thrusters and glide'], ['S', 'Crouch, or drop through a ledge'], ['Shift', 'Dash'], ['Mouse', 'Aim, left button shoots'], ['Right button or G', 'Throw'], ['X', 'Change grenade, mine or flask'], ['Q or wheel', 'Swap gun'], ['E', 'Take a gun from the ground'], ['R', 'Reload'], ['F', 'Bash with the wrench'], ['Tab', 'Scores'], ['Enter', 'Chat in online rooms'], ['Esc', 'Pause and menu']].forEach(([k, v]) => $('keys').append(el('dt', '', k), el('dd', '', v)));
WEAPONS.forEach((w, i) => { const d = el('div'), c = A.cv(184, 80), g = c.getContext('2d'); g.translate(92, 40); g.scale(1.9, 1.9); A.put(g, A.gun(i), 0, 0); d.append(c, el('b', '', w.n), el('small', '', ['Never runs out', 'Fast and wild', 'Steady all-rounder', 'Best up close', 'One long shot', 'Splash damage', 'Sets pilots alight', 'Goes through pilots', 'Heavy, needs to spin up', 'Blades that bounce', 'Shots that seek'][i])); $('guns').append(d); });

/* ----- run ----- */
let t0 = performance.now();
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, Math.max(0, (t - t0) / 1000)); t0 = t; if (game.on) { game.frame(dt); hud(); } }
birds(); rules(); place('home'); demo(); requestAnimationFrame(loop);
})();
