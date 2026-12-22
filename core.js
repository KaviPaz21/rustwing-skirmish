/* Rustwing Skirmish: rules shared by the server and the browser.
   Everything here is deterministic, so the browser can predict its own pilot. */
(function (root) {
'use strict';

const TICK = 60, DT = 1 / TICK;
const B = { L: 1, R: 2, UP: 4, DOWN: 8, DASH: 16, FIRE: 32, THROW: 64, RELOAD: 128, SWAP: 256, USE: 512, MELEE: 1024, NEXT: 2048 };

// rate, rel and life are in ticks (60 per second); speeds are pixels per second.
const WEAPONS = [
  { n: 'Pepperbox',       dmg: 17, rate: 11, mag: 12, res: -1,  rel: 60,  spd: 1700, spr: .02,  life: 60, pel: 1, kick: 3,  len: 40 },
  { n: 'Rattler',         dmg: 9,  rate: 4,  mag: 36, res: 144, rel: 75,  spd: 1750, spr: .075, life: 45, pel: 1, kick: 2,  len: 46 },
  { n: 'Cog Rifle',       dmg: 14, rate: 7,  mag: 30, res: 120, rel: 90,  spd: 2100, spr: .03,  life: 60, pel: 1, kick: 3,  len: 56 },
  { n: 'Gritblaster',     dmg: 10, rate: 46, mag: 6,  res: 24,  rel: 105, spd: 1600, spr: .16,  life: 20, pel: 9, kick: 11, len: 54 },
  { n: 'Longbill',        dmg: 82, rate: 68, mag: 5,  res: 15,  rel: 130, spd: 3600, spr: .002, life: 60, pel: 1, kick: 12, len: 74, zoom: 1 },
  { n: 'Kettle Launcher', dmg: 95, rate: 55, mag: 3,  res: 9,   rel: 130, spd: 900,  spr: .01,  life: 150, pel: 1, kick: 10, len: 60, boom: 150 },
  { n: 'Furnace',         dmg: 5,  rate: 3,  mag: 100, res: 200, rel: 110, spd: 620, spr: .13,  life: 32, pel: 1, kick: 1,  len: 54, flame: 1, r: 13 },
  { n: 'Arc Lance',       dmg: 58, rate: 50, mag: 6,  res: 18,  rel: 115, spd: 0,    spr: 0,    life: 1,  pel: 1, kick: 8,  len: 62, beam: 1250 },
  { n: 'Hailstorm',       dmg: 9,  rate: 3,  mag: 120, res: 120, rel: 160, spd: 1900, spr: .065, life: 55, pel: 1, kick: 2,  len: 64, spin: 32, heavy: 1 },
  { n: 'Skipjack',        dmg: 36, rate: 24, mag: 8,  res: 32,  rel: 100, spd: 1050, spr: .01,  life: 130, pel: 1, kick: 6,  len: 50, bounce: 5, r: 9 },
  { n: 'Hornet Rack',     dmg: 19, rate: 9,  mag: 16, res: 48,  rel: 115, spd: 780,  spr: .22,  life: 120, pel: 1, kick: 3,  len: 52, homing: 5.2, r: 5 },
];
const THROWS = [
  { n: 'Frag grenade',   dmg: 105, boom: 170, fuse: 120, spd: 880 },
  { n: 'Proximity mine', dmg: 110, boom: 160, spd: 520, arm: 48, sense: 92 },
  { n: 'Fire flask',     dmg: 24,  boom: 60,  spd: 840 },
];
const CHASSIS = ['Pip', 'Brack', 'Tansy', 'Corvin', 'Gourd', 'Vesper'];

/* ---------- numbers ---------- */
function rng(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/* ---------- map building ---------- */
function chaikin(p, n) {
  while (n--) {
    const o = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 14) { o.push(a); continue; }
      o.push([a[0] * .78 + b[0] * .22, a[1] * .78 + b[1] * .22], [a[0] * .22 + b[0] * .78, a[1] * .22 + b[1] * .78]);
    }
    p = o;
  }
  return p.map(q => [Math.round(q[0]), Math.round(q[1])]);
}
function builder(W, H) {
  const m = { W, H, polys: [], plats: [], hazards: [], items: [], lamps: [], props: [] };
  let seed = 7;
  const api = {
    m,
    rock(pts, mat) { m.polys.push({ mat: mat || 'rock', pts: chaikin(pts, 2) }); return api; },
    hard(pts, mat) { m.polys.push({ mat: mat || 'metal', pts }); return api; },
    box(x, y, w, h, mat) {
      const c = Math.min(6, w / 4, h / 4);
      return api.hard([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]], mat);
    },
    isle(x, y, w, h, mat) { // a floating rock: flat enough on top to run on, ragged below
      const r = rng(seed++ * 977), p = [];
      const n = Math.max(3, Math.round(w / 90));
      for (let i = 0; i <= n; i++) p.push([x + w * i / n, y + (i === 0 || i === n ? 12 : (r() - .5) * 14)]);
      for (let i = n; i >= 0; i--) {
        const t = i / n, d = 4 * t * (1 - t);
        p.push([x + w * (.06 + .88 * t), y + 26 + h * (.25 + .75 * d) * (.7 + r() * .5)]);
      }
      return api.rock(p, mat);
    },
    plat(x, y, w) { m.plats.push([x, x + w, y]); return api; },
    item(k, x, y) { m.items.push({ k, x, y }); return api; },
    lamp(x, y, c, r) { m.lamps.push([x, y, c, r || 220]); return api; },
    prop(t, x, y, s) { m.props.push([t, x, y, s || 1]); return api; },
    hazard(t, x, y, w, h) { m.hazards.push({ t, x, y, w, h }); return api; },
    both(f) { // mirror left to right
      const cut = [m.polys.length, m.plats.length, m.items.length, m.lamps.length, m.props.length];
      f(api);
      m.polys.slice(cut[0]).forEach(p => m.polys.push({ mat: p.mat, pts: p.pts.map(q => [W - q[0], q[1]]).reverse() }));
      m.plats.slice(cut[1]).forEach(p => m.plats.push([W - p[1], W - p[0], p[2]]));
      m.items.slice(cut[2]).forEach(p => m.items.push({ k: p.k, x: W - p.x, y: p.y }));
      m.lamps.slice(cut[3]).forEach(p => m.lamps.push([W - p[0], p[1], p[2], p[3]]));
      m.props.slice(cut[4]).forEach(p => m.props.push([p[0], W - p[1], p[2], p[3]]));
      return api;
    },
    walls(mat) {
      return api.box(-200, -400, 240, H + 800, mat).box(W - 40, -400, 240, H + 800, mat);
    },
  };
  return api;
}

const MAPS = [
  { id: 'quarry', name: 'Gullet Quarry', theme: 'quarry', blurb: 'Sunset canyon with a tunnel under the mesa', make() {
    const b = builder(3200, 1700);
    b.walls('rock');
    b.rock([[-60, 1400], [300, 1385], [520, 1450], [760, 1450], [900, 1340], [1130, 1335], [1300, 1480], [1900, 1480], [2070, 1335], [2300, 1340], [2440, 1450], [2680, 1450], [2900, 1385], [3260, 1400], [3260, 1900], [-60, 1900]]);
    b.rock([[1230, 1160], [1390, 1085], [1810, 1085], [1970, 1160], [1890, 1270], [1700, 1310], [1500, 1310], [1310, 1270]]);
    b.isle(1370, 720, 460, 120);
    b.both(b => b
      .rock([[-60, 720], [200, 730], [350, 800], [310, 890], [140, 950], [-60, 980]])
      .rock([[-60, 330], [120, 340], [190, 390], [120, 470], [-60, 500]])
      .isle(640, 1060, 400, 130).isle(520, 600, 320, 100).isle(1010, 430, 250, 90).isle(960, 820, 220, 80)
      .plat(360, 1230, 210).plat(1080, 1210, 130).plat(850, 640, 170)
      .item('hp', 130, 680).item('w', 840, 1010).item('w', 660, 550).item('ar', 120, 290)
      .item('nade', 1130, 380).item('mine', 420, 1190).item('w', 1070, 1290).item('fuel', 1070, 770)
      .prop('crane', 780, 1060).prop('cart', 620, 1450).prop('cactus', 330, 1385).prop('cactus', 1120, 432, .8).prop('sign', 250, 735)
      .lamp(730, 1010, '#ffb35a', 190).lamp(1360, 1330, '#ff9a4a', 260));
    b.item('rage', 1600, 1400).item('w', 1600, 670).item('hp', 1600, 1040).item('flask', 1480, 1440).item('ar', 1600, 200);
    b.plat(1500, 400, 200);
    return b.m;
  } },
  { id: 'foundry', name: 'Foundry Nine', theme: 'foundry', blurb: 'Tight halls above a river of molten metal', make() {
    const b = builder(3000, 1760);
    b.walls('metal').box(-100, -300, 3200, 380);
    b.hazard('melt', 700, 1640, 1600, 200);
    b.box(-60, 1520, 780, 500).box(2280, 1520, 780, 500).box(680, 1715, 1640, 300);
    b.both(b => b
      .box(40, 1180, 420, 44).box(620, 1180, 330, 44).box(420, 860, 44, 200).box(40, 820, 260, 44)
      .box(420, 820, 520, 44).box(40, 460, 420, 44).box(640, 460, 44, 220).box(640, 440, 420, 44).box(1080, 700, 180, 44)
      .hard([[720, 1524], [900, 1524], [960, 1600], [960, 1800], [716, 1800]])
      .hard([[250, 1521], [390, 1420], [470, 1420], [470, 1521]])
      .plat(1010, 1340, 170).plat(300, 1000, 120).plat(940, 1010, 150).plat(470, 1360, 150).plat(300, 640, 200)
      .item('hp', 120, 1130).item('w', 780, 1130).item('ar', 100, 780).item('w', 700, 770).item('mine', 560, 1470)
      .item('w', 200, 420).item('nade', 860, 400).item('w', 1090, 1300).item('flask', 1170, 660)
      .prop('tank', 140, 1520).prop('tank', 560, 820, .8).prop('gauge', 760, 1040).prop('gauge', 220, 640).prop('chain', 1000, 80).prop('chain', 560, 80)
      .lamp(560, 900, '#ffd08a', 240).lamp(220, 520, '#ff9d5c', 230).lamp(250, 1260, '#ffd08a', 250).lamp(860, 520, '#ff9d5c', 240));
    b.box(1300, 1200, 400, 60).box(1380, 380, 240, 44).box(1470, 760, 60, 240).plat(1330, 1000, 340).plat(1260, 560, 480);
    b.item('rage', 1500, 1160).item('hp', 1500, 330).item('fuel', 1500, 710).item('w', 1400, 960);
    b.lamp(1500, 460, '#ffd08a', 300).lamp(1500, 1620, '#ff5a1e', 620).lamp(1000, 1640, '#ff5a1e', 420).lamp(2000, 1640, '#ff5a1e', 420);
    return b.m;
  } },
  { id: 'cloudwreck', name: 'Cloudwreck', theme: 'cloud', blurb: 'A broken airship over open sky. Mind the drop', make() {
    const b = builder(3600, 1900);
    b.hazard('void', -400, 1860, 4400, 400);
    // the airship: hull, deck, cabin
    b.hard([[1120, 1110], [1250, 1110], [1250, 1150], [1330, 1290], [2240, 1290], [2400, 1150], [2400, 1090], [2520, 1070], [2450, 1230], [2300, 1360], [1290, 1360], [1170, 1230]], 'wood');
    b.box(1420, 1070, 330, 34, 'wood').box(1900, 1070, 340, 34, 'wood').box(1960, 860, 300, 34, 'wood').box(2230, 860, 34, 120, 'wood');
    b.rock([[1380, 470], [1560, 400], [1950, 385], [2240, 430], [2330, 500], [2200, 570], [1900, 610], [1560, 590]], 'cloth');
    b.plat(1560, 860, 260).plat(1750, 1072, 150).plat(1000, 960, 160).plat(2560, 930, 170);
    b.isle(180, 1250, 620, 220).isle(120, 800, 380, 130).isle(640, 620, 330, 110).isle(230, 400, 260, 90).isle(860, 1500, 420, 130);
    b.isle(2800, 1300, 620, 220).isle(3050, 860, 400, 130).isle(2640, 600, 300, 100).isle(3120, 420, 260, 90).isle(2320, 1560, 440, 130).isle(1680, 1620, 300, 100);
    b.isle(1020, 260, 260, 90).isle(2400, 240, 240, 80);
    b.plat(560, 1010, 150).plat(2820, 1080, 150).plat(980, 780, 140).plat(1330, 1530, 200).plat(2060, 1500, 160);
    b.item('w', 480, 1200).item('hp', 260, 1200).item('w', 3100, 1250).item('hp', 3320, 1250).item('ar', 300, 750).item('ar', 3250, 810)
      .item('w', 800, 570).item('w', 2790, 550).item('nade', 360, 350).item('nade', 3250, 370).item('mine', 1070, 1450).item('mine', 2540, 1510)
      .item('rage', 1830, 1240).item('w', 1830, 340).item('flask', 1580, 1020).item('w', 2100, 820).item('hp', 1830, 1570)
      .item('fuel', 1150, 210).item('fuel', 2520, 190).item('w', 1450, 1240);
    b.prop('tree', 330, 1255, 1.1).prop('tree', 3270, 1305, 1.1).prop('tree', 760, 625, .8).prop('tree', 3300, 862, .9).prop('sign', 620, 1255).prop('flag', 1160, 1110).prop('flag', 2300, 435).prop('mast', 1480, 1070).prop('mast', 2160, 1070);
    b.lamp(1500, 1140, '#ffd999', 230).lamp(2060, 1140, '#ffd999', 230).lamp(2110, 900, '#ffd999', 180);
    return b.m;
  } },
  { id: 'glowcap', name: 'Glowcap Hollow', theme: 'glow', blurb: 'Dark caverns lit by giant fungus', make() {
    const b = builder(3000, 1800);
    b.walls('rock');
    b.rock([[-60, -300], [3060, -300], [3060, 260], [2700, 230], [2500, 330], [2250, 200], [1900, 170], [1700, 270], [1480, 250], [1200, 150], [900, 190], [720, 320], [480, 240], [300, 260], [-60, 300]]);
    b.rock([[-60, 1580], [240, 1570], [420, 1500], [700, 1510], [880, 1620], [1250, 1640], [1400, 1560], [1640, 1560], [1800, 1650], [2150, 1640], [2300, 1520], [2600, 1510], [2760, 1580], [3060, 1570], [3060, 2000], [-60, 2000]]);
    b.rock([[-60, 1060], [260, 1070], [420, 1130], [640, 1120], [700, 1180], [600, 1260], [300, 1270], [-60, 1330]]);
    b.rock([[3060, 1040], [2740, 1050], [2560, 1120], [2360, 1110], [2300, 1170], [2400, 1250], [2700, 1260], [3060, 1320]]);
    b.rock([[1180, 1160], [1330, 1110], [1520, 1150], [1720, 1100], [1840, 1150], [1780, 1260], [1580, 1330], [1360, 1320], [1220, 1250]]);
    b.rock([[1420, 560], [1540, 540], [1600, 640], [1590, 820], [1540, 910], [1450, 900], [1400, 780]]);
    b.rock([[-60, 620], [180, 640], [300, 700], [220, 780], [-60, 820]]).rock([[3060, 600], [2800, 630], [2700, 700], [2780, 770], [3060, 810]]);
    b.isle(520, 800, 380, 120).isle(2120, 790, 380, 120).isle(960, 520, 260, 100).isle(1840, 500, 260, 100).isle(480, 480, 220, 80).isle(2330, 500, 220, 80);
    b.plat(860, 1390, 230).plat(1950, 1390, 230).plat(960, 980, 200).plat(1860, 960, 200).plat(1240, 760, 140).plat(1620, 760, 140).plat(320, 930, 150).plat(2540, 920, 150).plat(1400, 440, 200);
    b.item('hp', 160, 1020).item('hp', 2860, 1000).item('w', 520, 1080).item('w', 2480, 1070).item('w', 1500, 1500).item('rage', 1500, 1090)
      .item('ar', 130, 580).item('ar', 2880, 560).item('w', 700, 750).item('w', 2310, 740).item('nade', 1090, 470).item('nade', 1970, 450)
      .item('mine', 560, 1450).item('mine', 2450, 1460).item('flask', 970, 1350).item('w', 2060, 1350).item('fuel', 1500, 400).item('hp', 1060, 940).item('w', 180, 1530).item('w', 2800, 1530);
    [[170, 1575, 1.3], [780, 1555, .9], [1520, 1560, 1.4], [2480, 1512, 1.2], [2880, 1572, .8], [90, 1062, .8], [560, 1122, .7], [2660, 1085, 1], [1300, 1118, .7], [640, 805, .8], [2400, 795, .7], [1060, 525, .6], [2920, 612, .6]].forEach((q, i) => b.prop(i % 2 ? 'shroomB' : 'shroomA', q[0], q[1], q[2]));
    [[170, 1440, '#46e6c8'], [1520, 1410, '#46e6c8'], [2480, 1390, '#46e6c8'], [780, 1470, '#d86bff'], [560, 1060, '#d86bff'], [640, 720, '#46e6c8'], [2660, 990, '#d86bff'], [1500, 420, '#8be04e'], [2400, 720, '#d86bff'], [1060, 460, '#46e6c8'], [2900, 540, '#46e6c8'], [100, 980, '#d86bff']].forEach(q => b.lamp(q[0], q[1], q[2], 330));
    b.prop('crystal', 330, 1520).prop('crystal', 2230, 1560).prop('crystal', 1740, 1108, .8).prop('crystal', 230, 672, .8);
    return b.m;
  } },
  { id: 'frostline', name: 'Frostline Relay', theme: 'frost', blurb: 'Slippery ice around an abandoned signal post', slick: 1, make() {
    const b = builder(3400, 1700);
    b.walls('ice');
    b.rock([[-60, 1350], [280, 1360], [470, 1430], [760, 1440], [980, 1370], [1180, 1370], [1230, 1500], [1400, 1560], [1980, 1560], [2160, 1500], [2220, 1370], [2420, 1370], [2640, 1440], [2930, 1430], [3120, 1360], [3460, 1350], [3460, 1900], [-60, 1900]], 'ice');
    // relay station
    b.box(1260, 1230, 380, 40).box(1760, 1230, 380, 40).box(1260, 940, 40, 170).box(2100, 940, 40, 170).box(1260, 910, 330, 40).box(1810, 910, 330, 40).box(1660, 620, 80, 180);
    b.plat(1590, 912, 220).plat(1640, 1232, 120).plat(1540, 700, 320).plat(1500, 1400, 400);
    b.both(b => b
      .rock([[-60, 880], [220, 890], [380, 950], [330, 1040], [120, 1090], [-60, 1120]], 'ice')
      .isle(560, 1130, 360, 120, 'ice').isle(480, 690, 340, 110, 'ice').isle(940, 860, 230, 90, 'ice').isle(1010, 480, 300, 100, 'ice').isle(140, 440, 260, 90, 'ice')
      .plat(340, 1220, 150).plat(980, 1140, 170).plat(850, 620, 110)
      .item('hp', 140, 840).item('w', 740, 1080).item('ar', 640, 640).item('w', 1160, 430).item('nade', 270, 390).item('w', 620, 1390)
      .item('mine', 1060, 1320).item('fuel', 1050, 810).item('hp', 1360, 1190).item('w', 1350, 870)
      .prop('pine', 180, 1355, 1.2).prop('pine', 330, 1375, .8).prop('pine', 700, 1135, .8).prop('pine', 560, 695, .9).prop('pine', 2, 885, 1).prop('icicle', 1120, 580)
      .lamp(1450, 1010, '#9fe8ff', 260).lamp(1300, 1330, '#ffcf8a', 220));
    b.prop('dish', 1700, 620, 1.2);
    b.item('rage', 1700, 1510).item('w', 1700, 570).item('flask', 1700, 1360);
    b.lamp(1700, 1010, '#ffcf8a', 300);
    return b.m;
  } },
];

const NAV = 40;
const cache = {};
function getMap(id) {
  if (cache[id]) return cache[id];
  const def = MAPS.find(m => m.id === id) || MAPS[0];
  const m = def.make();
  Object.assign(m, { id: def.id, name: def.name, theme: def.theme, slick: def.slick || 0 });
  for (const p of m.polys) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const q of p.pts) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }
    p.bb = [a, b, c, d];
  }
  buildNav(m);
  m.items = m.items.map(it => { const s = snap(m, it.x, it.y); return { k: it.k, x: s[0], y: s[1] }; });
  m.spawns = findSpawns(m);
  return cache[id] = m;
}

/* ---------- collision ---------- */
function inside(poly, x, y) {
  const p = poly.pts; let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function solid(m, x, y) {
  for (const p of m.polys) if (x >= p.bb[0] && x <= p.bb[2] && y >= p.bb[1] && y <= p.bb[3] && inside(p, x, y)) return true;
  return false;
}
const hit = { nx: 0, ny: 0, d: 0 };
function pushOut(poly, x, y, r) { // fills hit; true when the circle overlaps
  const bb = poly.bb;
  if (x + r < bb[0] || x - r > bb[2] || y + r < bb[1] || y - r > bb[3]) return false;
  const p = poly.pts; let best = 1e18, bx = 0, by = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[i + 1 === n ? 0 : i + 1];
    const ex = b[0] - a[0], ey = b[1] - a[1], l = ex * ex + ey * ey;
    let t = l ? ((x - a[0]) * ex + (y - a[1]) * ey) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a[0] + ex * t, qy = a[1] + ey * t, dd = (x - qx) * (x - qx) + (y - qy) * (y - qy);
    if (dd < best) { best = dd; bx = qx; by = qy; }
  }
  const inn = inside(poly, x, y), d = Math.sqrt(best);
  if (!inn && d >= r) return false;
  let nx = x - bx, ny = y - by;
  if (d < 1e-6) { nx = 0; ny = -1; } else { nx /= d; ny /= d; }
  if (inn) { nx = -nx; ny = -ny; hit.d = r + d; } else hit.d = r - d;
  hit.nx = nx; hit.ny = ny;
  return true;
}
function ray(m, x1, y1, x2, y2) { // first wall crossed, or null
  const dx = x2 - x1, dy = y2 - y1;
  const ax = Math.min(x1, x2), ay = Math.min(y1, y2), bx = Math.max(x1, x2), by = Math.max(y1, y2);
  let best = 2, nx = 0, ny = 0;
  for (const poly of m.polys) {
    const bb = poly.bb;
    if (bx < bb[0] || ax > bb[2] || by < bb[1] || ay > bb[3]) continue;
    const p = poly.pts;
    for (let i = 0, n = p.length; i < n; i++) {
      const a = p[i], b = p[i + 1 === n ? 0 : i + 1];
      const ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
      if (den === 0) continue;
      const wx = a[0] - x1, wy = a[1] - y1;
      const t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
      if (t >= 0 && t < best && t <= 1 && u >= 0 && u <= 1) {
        best = t; const l = Math.sqrt(ex * ex + ey * ey); nx = ey / l; ny = -ex / l;
        if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
      }
    }
  }
  return best > 1 ? null : { t: best, x: x1 + dx * best, y: y1 + dy * best, nx, ny };
}
const sees = (m, x1, y1, x2, y2) => !ray(m, x1, y1, x2, y2);
function floorAt(m, x, y, max) { // y of the first floor under a point
  const h = ray(m, x, y, x, y + (max || 2000)); let f = h ? h.y : y + (max || 2000), ok = !!h;
  for (const p of m.plats) if (x >= p[0] && x <= p[1] && p[2] >= y && p[2] < f) { f = p[2]; ok = true; }
  return ok ? f : null;
}

/* ---------- navigation grid for bots, spawns and items ---------- */
const HR = 16, HO = 14; // pilot: two circles of radius HR, HO above and below the centre
function buildNav(m) {
  const w = Math.ceil(m.W / NAV), h = Math.ceil(m.H / NAV), free = new Uint8Array(w * h), low = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i * NAV + NAV / 2, y = j * NAV + NAV / 2;
    let ok = 1;
    for (const p of m.polys) if (pushOut(p, x, y - HO, HR + 2) || pushOut(p, x, y + HO, HR + 2)) { ok = 0; break; }
    if (ok) for (const z of m.hazards) if (x > z.x - 10 && x < z.x + z.w + 10 && y + 90 > z.y) { ok = 0; break; }
    free[j * w + i] = ok;
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (free[j * w + i]) {
    const y = j * NAV + NAV / 2, f = floorAt(m, i * NAV + NAV / 2, y, 1200);
    low[j * w + i] = f === null ? 30 : Math.min(30, Math.floor((f - y) / NAV));
  }
  // keep only the biggest connected region, so nothing spawns in a sealed pocket
  const seen = new Int32Array(w * h); let id = 0, best = 0, bestN = 0;
  for (let s = 0; s < free.length; s++) if (free[s] && !seen[s]) {
    const st = [s]; seen[s] = ++id; let n = 0;
    while (st.length) {
      const c = st.pop(), cx = c % w; n++;
      for (const d of [c - w, c + w, cx ? c - 1 : -1, cx < w - 1 ? c + 1 : -1]) if (d >= 0 && d < free.length && free[d] && !seen[d]) { seen[d] = id; st.push(d); }
    }
    if (n > bestN) { bestN = n; best = id; }
  }
  for (let s = 0; s < free.length; s++) if (seen[s] !== best) free[s] = 0;
  m.nav = { w, h, free, low };
}
function navCell(m, x, y) { // nearest open cell
  const n = m.nav, ci = clamp(Math.floor(x / NAV), 0, n.w - 1), cj = clamp(Math.floor(y / NAV), 0, n.h - 1);
  if (n.free[cj * n.w + ci]) return cj * n.w + ci;
  let best = -1, bd = 1e9;
  for (let r = 1; r < 14 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= n.w || j >= n.h || !n.free[j * n.w + i]) continue;
    const d = (i - ci) * (i - ci) + (j - cj) * (j - cj); if (d < bd) { bd = d; best = j * n.w + i; }
  }
  return best;
}
function snap(m, x, y) {
  const c = navCell(m, x, y); if (c < 0) return [x, y];
  const cx = (c % m.nav.w) * NAV + NAV / 2, cy = Math.floor(c / m.nav.w) * NAV + NAV / 2;
  const px = Math.abs(cx - x) < NAV ? x : cx, f = floorAt(m, px, cy, 700);
  return [Math.round(px), Math.round((f === null ? cy + 20 : f) - 20)];
}
function findSpawns(m) {
  const n = m.nav, out = [], r = rng(4242), idx = [];
  for (let c = 0; c < n.free.length; c++) if (n.free[c] && n.low[c] <= 1 && c >= n.w) idx.push(c);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
  for (const c of idx) {
    const x = (c % n.w) * NAV + NAV / 2, y = Math.floor(c / n.w) * NAV + NAV / 2;
    if (out.every(s => Math.hypot(s[0] - x, s[1] - y) > 270)) out.push([x, y]);
    if (out.length >= 26) break;
  }
  return out;
}
function findPath(m, x1, y1, x2, y2) {
  const n = m.nav, w = n.w, s = navCell(m, x1, y1), g = navCell(m, x2, y2);
  if (s < 0 || g < 0) return null;
  const gx = g % w, gy = (g / w) | 0, G = new Float32Array(w * n.h).fill(1e9), from = new Int32Array(w * n.h).fill(-1), done = new Uint8Array(w * n.h);
  const heap = [[0, s]]; G[s] = 0;
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  while (heap.length) {
    const c = pop()[1]; if (done[c]) continue; done[c] = 1; if (c === g) break;
    const cx = c % w, cy = (c / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= n.h) continue;
      const k = ny * w + nx; if (!n.free[k] || done[k]) continue;
      if (dx && dy && (!n.free[cy * w + nx] || !n.free[ny * w + cx])) continue;
      const cost = (dx && dy ? 1.41 : 1) + (dy < 0 ? .9 : 0) + Math.min(n.low[k], 12) * .09;
      if (G[c] + cost < G[k]) { G[k] = G[c] + cost; from[k] = c; push([G[k] + Math.hypot(nx - gx, ny - gy), k]); }
    }
  }
  if (from[g] < 0 && g !== s) return null;
  const path = []; for (let c = g; c >= 0 && c !== s; c = from[c]) path.push([(c % w) * NAV + NAV / 2, ((c / w) | 0) * NAV + NAV / 2]);
  return path.reverse();
}

/* ---------- the pilot ---------- */
// Everything the browser predicts for its own pilot. Sent whole in each snapshot.
const PF = ['x', 'y', 'vx', 'vy', 'fuel', 'og', 'jl', 'jd', 'dash', 'dcd', 'cr', 'glide', 'cur', 's0', 's1', 'm0', 'm1', 'r0', 'r1', 'cd', 'rel', 'spin', 'mcd', 'tcd', 'tt', 't0', 't1', 't2', 'prev', 'boost'];
function resetPilot(p, x, y) {
  for (const k of PF) p[k] = 0;
  p.x = x; p.y = y; p.fuel = 100; p.s1 = -1; p.m0 = WEAPONS[0].mag; p.r0 = -1; p.t0 = 2; p.t1 = 1;
  return p;
}
function giveWeapon(p, slot, w, mag, res) {
  p['s' + slot] = w; p['m' + slot] = mag === undefined ? WEAPONS[w].mag : mag; p['r' + slot] = res === undefined ? WEAPONS[w].res : res;
}
function stepPilot(p, b, aim, m, cb) {
  const was = p.prev, edge = b & ~was; p.prev = b;
  const w = WEAPONS[p['s' + p.cur]];
  const dir = (b & B.R ? 1 : 0) - (b & B.L ? 1 : 0);
  const wasG = p.og, slick = m.slick && p.og;
  p.cr = (b & B.DOWN) && p.og ? 1 : 0;

  // run
  let max = p.cr ? 140 : 320; if (w.heavy) max *= p.spin > 4 ? .6 : .85;
  if (p.dash > 0) p.dash--;
  else {
    if (dir) {
      const acc = p.og ? (slick ? 1300 : 3600) : 1700;
      if (dir * p.vx < max) p.vx = dir > 0 ? Math.min(max, p.vx + acc * DT) : Math.max(-max, p.vx - acc * DT);
      else p.vx *= p.og ? .93 : .985;
    } else p.vx *= p.og ? (slick ? .978 : .8) : .975;
    p.vy = Math.min(p.vy + 1500 * DT, 900);
  }
  // jump, thrusters, then wings
  let jumped = 0; p.glide = 0;
  if (p.jd > 0) p.jd--;
  if (p.dcd > 0) p.dcd--;
  if (p.boost > 0) { p.boost--; p.fuel = 100; }
  if (!(b & B.UP)) p.jl = 0;
  if (b & B.UP) {
    if (p.og && edge & B.UP) { p.vy = -430; jumped = 1; if (cb && cb.sfx) cb.sfx('jump'); }
    else if (p.fuel > 0 && !p.jl) {
      p.vy = Math.max(p.vy - 3300 * DT, Math.min(p.vy, -440)); p.fuel -= 42 * DT; p.jd = 20; jumped = 1;
      if (p.fuel <= 0) { p.fuel = 0; p.jl = 1; }
    } else if (!p.og && p.vy > 0) { p.glide = 1; if (p.vy > 135) p.vy -= Math.min(p.vy - 135, 3600 * DT); }
  }
  if (!p.jd) p.fuel = Math.min(100, p.fuel + (p.og ? 62 : p.glide ? 0 : 16) * DT);
  if (edge & B.DASH && !p.dcd && p.fuel >= 25) {
    const up = b & B.UP ? -1 : b & B.DOWN && !p.og ? 1 : 0, dx = dir || (up ? 0 : (Math.cos(aim) >= 0 ? 1 : -1)), l = Math.hypot(dx, up) || 1;
    p.vx = dx / l * 860; p.vy = up / l * 700; p.dash = 9; p.dcd = 45; p.fuel -= 25; p.jd = 20; jumped = 1;
    if (cb && cb.sfx) cb.sfx('dash');
  }

  // move and collide
  const py = p.y;
  p.x += p.vx * DT; p.y += p.vy * DT; p.og = 0;
  const stick = wasG && !jumped && p.vy >= 0; if (stick) p.y += 7;
  for (let it = 0; it < 3; it++) {
    let any = false;
    for (const poly of m.polys) for (let k = 0; k < 2; k++) {
      const oy = k ? HO : p.cr ? 2 : -HO;
      if (!pushOut(poly, p.x, p.y + oy, HR)) continue;
      any = true; p.x += hit.nx * hit.d; p.y += hit.ny * hit.d;
      const vn = p.vx * hit.nx + p.vy * hit.ny;
      if (vn < 0) { p.vx -= hit.nx * vn; p.vy -= hit.ny * vn; }
      if (k && hit.ny < -.55) p.og = 1;
    }
    if (!any) break;
  }
  const feet = HO + HR;
  if (!p.og && p.vy >= 0 && !(b & B.DOWN)) for (const q of m.plats)
    if (p.x > q[0] - 8 && p.x < q[1] + 8 && py + feet <= q[2] + 3 && p.y + feet >= q[2]) { p.y = q[2] - feet; p.vy = 0; p.og = 1; }
  if (stick && !p.og) p.y -= 7;
  if (p.x < 24) { p.x = 24; p.vx = 0; } if (p.x > m.W - 24) { p.x = m.W - 24; p.vx = 0; }
  if (p.y < 30) { p.y = 30; if (p.vy < 0) p.vy = 0; }

  // hands
  if (p.cd > 0) p.cd--; if (p.mcd > 0) p.mcd--; if (p.tcd > 0) p.tcd--;
  if (edge & B.SWAP && p.s1 >= 0) { p.cur ^= 1; p.rel = 0; p.spin = 0; p.cd = Math.max(p.cd, 10); if (cb && cb.sfx) cb.sfx('swap'); }
  if (edge & B.NEXT) for (let i = 1; i < 4; i++) { const t = (p.tt + i) % 3; if (p['t' + t] > 0) { p.tt = t; break; } }
  if (!p['t' + p.tt]) for (let i = 0; i < 3; i++) if (p['t' + i] > 0) { p.tt = i; break; }
  if (edge & B.THROW && p['t' + p.tt] > 0 && !p.tcd) { p['t' + p.tt]--; p.tcd = 30; if (cb && cb.toss) cb.toss(p.tt); }
  if (edge & B.MELEE && !p.mcd) { p.mcd = 32; p.rel = 0; if (cb && cb.melee) cb.melee(); }
  const c = p.cur, g = WEAPONS[p['s' + c]];
  if (p.rel > 0 && --p.rel === 0) {
    const need = g.mag - p['m' + c], got = p['r' + c] < 0 ? need : Math.min(need, p['r' + c]);
    p['m' + c] += got; if (p['r' + c] >= 0) p['r' + c] -= got;
  }
  if ((edge & B.RELOAD || p['m' + c] === 0) && !p.rel && p['m' + c] < g.mag && p['r' + c] !== 0 && (p.cd === 0 || edge & B.RELOAD)) { p.rel = g.rel; if (cb && cb.sfx) cb.sfx('reload'); }
  const pull = (b & B.FIRE) && !p.rel && p['m' + c] > 0 && p.mcd < 14;
  if (g.spin) p.spin = pull ? Math.min(g.spin, p.spin + 1) : Math.max(0, p.spin - 2); else p.spin = 0;
  if (pull && !p.cd && (!g.spin || p.spin >= g.spin)) {
    p['m' + c]--; p.cd = g.rate;
    p.vx -= Math.cos(aim) * g.kick * (p.og ? 2 : 6); p.vy -= Math.sin(aim) * g.kick * (p.og ? 0 : 5);
    if (cb && cb.fire) cb.fire(p['s' + c]);
  }
  if (p['m' + c] === 0 && p['r' + c] === 0 && !p.cd) { // spent gun is dropped
    if (c === 1) { p.s1 = -1; p.cur = 0; } else if (p.s1 >= 0) { giveWeapon(p, 0, p.s1, p.m1, p.r1); p.s1 = -1; } else giveWeapon(p, 0, 0);
  }
}
// Where the barrel ends, pulled back when it would poke through a wall
function muzzle(m, p, aim, w) {
  const ox = p.x, oy = p.y - (p.cr ? 0 : 8), l = WEAPONS[w].len, x = ox + Math.cos(aim) * l, y = oy + Math.sin(aim) * l;
  const h = ray(m, ox, oy, x, y);
  return h ? [ox + (h.x - ox) * .8, oy + (h.y - oy) * .8] : [x, y];
}
// The same shot number gives the same spread on every machine
function shots(w, x, y, aim, pid, seq) {
  const g = WEAPONS[w], r = rng(pid * 7919 + seq * 104729 + w), out = [];
  for (let i = 0; i < g.pel; i++) {
    const a = aim + (r() + r() - 1) * g.spr, s = g.spd * (g.pel > 1 ? .85 + r() * .3 : 1);
    out.push({ key: pid + ':' + seq + ':' + i, w, o: pid, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: g.life, bn: g.bounce || 0, a });
  }
  return out;
}

const RW = { TICK, DT, B, WEAPONS, THROWS, CHASSIS, MAPS, PF, HR, HO, NAV, rng, clamp, wrap, getMap, solid, pushOut, hit, ray, sees, floorAt, findPath, navCell, stepPilot, resetPilot, giveWeapon, muzzle, shots };
root.RW = RW;
if (typeof module !== 'undefined' && module.exports) module.exports = RW;
})(typeof globalThis !== 'undefined' ? globalThis : this);
