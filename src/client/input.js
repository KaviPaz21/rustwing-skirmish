// Keys and mouse. "IGI classic" keeps the layout of the 2000 PC game: arrows to move, right mouse for the next weapon, right Ctrl, right Shift, Enter.
import { B, WEAPONS, WKEYS, WID } from '../shared/player.js';
const ROWS = [
  // action, what it does, classic keys, modern keys
  ['f', 'Move forward', ['ArrowUp', 'KeyW'], ['KeyW', 'ArrowUp']], ['b', 'Move back', ['ArrowDown', 'KeyS'], ['KeyS', 'ArrowDown']], ['l', 'Step left', ['ArrowLeft', 'KeyA'], ['KeyA', 'ArrowLeft']], ['r', 'Step right', ['ArrowRight', 'KeyD'], ['KeyD', 'ArrowRight']],
  ['fire', 'Fire', ['Mouse0'], ['Mouse0']], ['aim', 'Aim down the sights or scope', ['Mouse1'], ['Mouse2']], ['aimt', 'Switch aiming on and off', ['Backspace'], ['KeyZ']], ['next', 'Next weapon', ['Mouse2'], []], ['prev', 'Previous weapon', ['KeyO'], ['KeyO']],
  ['reload', 'Reload', ['Enter', 'KeyR'], ['KeyR']], ['crouch', 'Crouch', ['ControlRight', 'KeyX'], ['KeyC', 'ControlRight']], ['jump', 'Jump', ['Numpad0', 'Insert', 'KeyV'], ['Space']], ['sprint', 'Sprint', ['ShiftLeft'], ['ShiftLeft']], ['walk', 'Walk quietly', ['AltRight', 'KeyZ'], ['AltLeft']],
  ['use', 'Use, open or hack', ['ShiftRight', 'KeyF'], ['KeyF']], ['leanl', 'Peek left', ['Numpad1', 'KeyQ'], ['KeyQ']], ['leanr', 'Peek right', ['Numpad3', 'End', 'KeyE'], ['KeyE']], ['bino', 'Binoculars', ['Space'], ['KeyB']], ['zin', 'Zoom in', ['PageUp'], ['PageUp']], ['zout', 'Zoom out', ['PageDown'], ['PageDown']],
  ['map', 'Map computer', ['KeyC', 'KeyM'], ['KeyM']], ['heal', 'Use a medipack', ['Digit9', 'KeyH'], ['Digit9', 'KeyH']], ['nade', 'Grenade in hand', ['KeyG'], ['KeyG']], ['board', 'Scores', ['Tab'], ['Tab']], ['chat', 'Message', ['KeyT'], ['KeyT']],
];
const NAME = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', ControlRight: 'Right Ctrl', ShiftRight: 'Right Shift', ShiftLeft: 'Left Shift', AltRight: 'Right Alt', AltLeft: 'Left Alt', PageUp: 'Page Up', PageDown: 'Page Down', Numpad0: 'Numpad 0', Numpad1: 'Numpad 1', Numpad3: 'Numpad 3', Insert: 'Ins' };
export const keyName = c => NAME[c] || c.replace(/^Key|^Digit/, '');
export const rows = preset => ROWS.map(r => [r[0], r[1], preset === 'modern' ? r[3] : r[2]]).filter(r => r[2].length);
const BIT = { f: B.F, b: B.B, l: B.L, r: B.R, fire: B.FIRE, aim: B.AIM, reload: B.RELOAD, crouch: B.CROUCH, jump: B.JUMP, sprint: B.SPRINT, walk: B.WALK, use: B.USE, leanl: B.LEANL, leanr: B.LEANR, heal: B.HEAL };

export class Input {
  constructor(cfg) { this.cfg = cfg; this.down = new Set(); this.on = {}; this.aimed = this.low = false; this.live = false; this.calm = 0; this.bind(); document.addEventListener('pointerlockchange', () => { this.calm = performance.now() + 120; }); addEventListener('blur', () => this.clear()); addEventListener('keydown', e => this.key(e, e.code, true)); addEventListener('keyup', e => this.key(e, e.code, false)); addEventListener('mousedown', e => this.key(e, 'Mouse' + e.button, true)); addEventListener('mouseup', e => this.key(e, 'Mouse' + e.button, false)); addEventListener('contextmenu', e => { if (this.live) e.preventDefault(); }); addEventListener('wheel', e => { if (this.live) { this.act('wheel', e.deltaY > 0 ? 1 : -1); } }, { passive: true }); addEventListener('mousemove', e => { if (this.live && document.pointerLockElement && performance.now() > this.calm && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) this.on.look?.(e.movementX, e.movementY); }); }
  bind() { this.map = new Map(); for (const [a, , k] of rows(this.cfg.preset)) for (const c of k) this.map.set(c, a); this.clear(); }
  clear() { this.down.clear(); this.aimed = false; this.low = false; }
  act(a, v) { this.on[a]?.(v); this.on.any?.(a, v); }
  key(e, code, dn) {
    if (!this.live) { if (!dn) this.down.delete(code); return; } if (e.target?.tagName === 'INPUT') return; const a = this.map.get(code), dig = /^Digit[1-8]$/.test(code); if (a || dig || /^(Alt|Control|F1$|F3$|Slash|Quote)/.test(code)) e.preventDefault?.(); if (e.repeat) return;
    if (!dn) { this.down.delete(code); return; } this.down.add(code); if (dig) { this.act('cls', +code[5]); return; } if (!a) return; if (a === 'aimt') this.aimed = !this.aimed; else if (a === 'aim') this.aimed = false; if (a === 'crouch' && this.cfg.crouch) this.low = !this.low; if (a === 'jump' || a === 'sprint') this.low = false; if (!(a in BIT) || a === 'fire') this.act(a);
  }
  held(a) { for (const c of this.down) if (this.map.get(c) === a) return true; return false; }
  bits() { let b = 0; for (const c of this.down) { const a = this.map.get(c); if (a === 'crouch' && this.cfg.crouch) continue; b |= BIT[a] || 0; } if (this.aimed) b |= B.AIM; if (this.low) b |= B.CROUCH; return b; }
  // which weapon a class key or a step through the list lands on
  pick(me, cls) { const has = k => me.ws[k] && (!WEAPONS[k].throw || me.ws[k].m > 0), L = WKEYS.filter(k => WEAPONS[k].cls === cls && has(k)); if (!L.length) return -1; return WID[L[(L.indexOf(me.wep) + 1) % L.length]]; }
  cycle(me, d) { const L = WKEYS.filter(k => me.ws[k] && (!WEAPONS[k].throw || me.ws[k].m > 0)); return WID[L[(L.indexOf(me.wep) + d + L.length) % L.length]]; }
}
