// Keys and mouse. "Warzone" follows the PC defaults of Call of Duty: Warzone; "IGI classic" keeps the layout of the 2000 PC game.
import { B, WEAPONS, WKEYS, WID } from '../shared/player.js';
const ROWS = [
  // action, what it does, Warzone keys, classic keys
  ['f', 'Move forward', ['KeyW', 'ArrowUp'], ['ArrowUp', 'KeyW']], ['b', 'Move back', ['KeyS', 'ArrowDown'], ['ArrowDown', 'KeyS']], ['l', 'Step left', ['KeyA', 'ArrowLeft'], ['ArrowLeft', 'KeyA']], ['r', 'Step right', ['KeyD', 'ArrowRight'], ['ArrowRight', 'KeyD']],
  ['fire', 'Fire', ['Mouse0'], ['Mouse0']], ['aim', 'Aim down the sights or scope', ['Mouse2'], ['Mouse1']], ['aimt', 'Switch aiming on and off', [], ['Backspace']], ['next', 'Next weapon', [], ['Mouse2']], ['prev', 'Previous weapon', [], ['KeyO']],
  ['reload', 'Reload', ['KeyR'], ['Enter', 'KeyR']], ['sprint', 'Sprint, or hold your breath while aiming', ['ShiftLeft'], ['ShiftLeft']], ['jump', 'Jump, climb over, or stand up', ['Space'], ['Numpad0', 'Insert', 'KeyV']], ['crouch', 'Crouch, or slide while sprinting', ['KeyC'], ['ControlRight', 'KeyX']], ['prone', 'Lie down', ['ControlLeft'], ['ControlLeft']], ['walk', 'Walk quietly', ['AltLeft'], ['AltRight', 'KeyZ']],
  ['melee', 'Knife, without putting the gun away', ['KeyV', 'Mouse3'], ['KeyB']], ['lethal', 'Throw the lethal: grenade or mine', ['KeyE'], ['KeyG']], ['tact', 'Throw the tactical: smoke or flash', ['KeyQ'], ['KeyL']], ['heal', 'Put in an armour plate', ['KeyG'], ['Digit9', 'KeyH']], ['use', 'Use, open or hack', ['KeyF'], ['ShiftRight', 'KeyF']],
  ['bino', 'Binoculars', ['KeyX'], ['Space']], ['zin', 'Zoom in', ['PageUp'], ['PageUp']], ['zout', 'Zoom out', ['PageDown'], ['PageDown']], ['leanl', 'Peek left', ['BracketLeft'], ['Numpad1', 'KeyQ']], ['leanr', 'Peek right', ['BracketRight'], ['Numpad3', 'End', 'KeyE']],
  ['nv', 'Night vision', ['KeyN'], ['KeyN']], ['inspect', 'Look over your weapon', ['KeyI'], ['KeyI']], ['stone', 'Throw a stone to distract', ['KeyT'], ['KeyJ']],
  ['map', 'Map', ['KeyM', 'CapsLock'], ['KeyC', 'KeyM']], ['board', 'Scores', ['Tab'], ['Tab']], ['chat', 'Message', ['Enter'], ['KeyT']],
];
const NAME = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Side button', ControlLeft: 'Left Ctrl', BracketLeft: '[', BracketRight: ']', CapsLock: 'Caps Lock', ControlRight: 'Right Ctrl', ShiftRight: 'Right Shift', ShiftLeft: 'Left Shift', AltRight: 'Right Alt', AltLeft: 'Left Alt', PageUp: 'Page Up', PageDown: 'Page Down', Numpad0: 'Numpad 0', Numpad1: 'Numpad 1', Numpad3: 'Numpad 3', Insert: 'Ins' };
export const keyName = c => NAME[c] || c.replace(/^Key|^Digit/, '');
export const rows = preset => ROWS.map(r => [r[0], r[1], preset === 'classic' ? r[3] : r[2]]).filter(r => r[2].length);
const BIT = { f: B.F, b: B.B, l: B.L, r: B.R, fire: B.FIRE, aim: B.AIM, reload: B.RELOAD, crouch: B.CROUCH, jump: B.JUMP, sprint: B.SPRINT, walk: B.WALK, use: B.USE, leanl: B.LEANL, leanr: B.LEANR, heal: B.HEAL, melee: B.MELEE, lethal: B.LETHAL, tact: B.TACT };

export class Input {
  constructor(cfg) { this.cfg = cfg; this.down = new Set(); this.on = {}; this.aimed = this.low = this.flat = false; this.live = false; this.calm = 0; this.near = 0; this.also = new Set(); this.bind(); document.addEventListener('pointerlockchange', () => { this.calm = performance.now() + 120; }); addEventListener('blur', () => this.clear()); addEventListener('keydown', e => this.key(e, e.code, true)); addEventListener('keyup', e => this.key(e, e.code, false)); addEventListener('mousedown', e => this.key(e, 'Mouse' + e.button, true)); addEventListener('mouseup', e => this.key(e, 'Mouse' + e.button, false)); addEventListener('contextmenu', e => { if (this.live) e.preventDefault(); }); addEventListener('wheel', e => { if (this.live) { this.act('wheel', e.deltaY > 0 ? 1 : -1); } }, { passive: true }); addEventListener('mousemove', e => { if (this.live && document.pointerLockElement && performance.now() > this.calm && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) this.on.look?.(e.movementX, e.movementY); }); }
  bind() { this.map = new Map(); for (const [a, , k] of rows(this.cfg.preset)) for (const c of k) this.map.set(c, a); this.clear(); }
  clear() { this.down.clear(); this.also.clear(); this.aimed = false; this.low = this.flat = false; }
  act(a, v) { this.on[a]?.(v); this.on.any?.(a, v); }
  key(e, code, dn) {
    if (!/^Mouse/.test(code) && !this.map.has(code) && /^[a-z]$/i.test(e.key || '')) code = 'Key' + e.key.toUpperCase(); // keyboards that do not report where a key sits
    if (!dn) this.also.delete(code); if (!this.live) { if (!dn) this.down.delete(code); return; } if (e.target?.tagName === 'INPUT') return; const a = this.map.get(code); if (/^Mouse[34]/.test(code)) e.preventDefault?.(); const dig = !a && /^Digit[1-9]$/.test(code); if (a || dig || /^(Alt|Control|F1$|F3$|Slash|Quote|CapsLock)/.test(code)) e.preventDefault?.(); if (e.repeat) return;
    if (!dn) { this.down.delete(code); return; } this.down.add(code); if (this.near && a !== 'use' && (code === 'KeyE' || code === 'Enter' || code === 'NumpadEnter' || (code === 'Mouse0' && this.near === 2))) { this.also.add(code); return; } if (dig) { this.act('cls', +code[5]); return; } if (!a) return; if (a === 'aimt') this.aimed = !this.aimed; else if (a === 'aim') this.aimed = false; if (a === 'prone') { this.flat = !this.flat; this.low = false; } if (a === 'crouch') { if (this.cfg.crouch) this.low = this.flat || !this.low; this.flat = false; } if (a === 'jump' || a === 'sprint') this.low = this.flat = false; if (!(a in BIT) || a === 'fire') this.act(a);
  }
  held(a) { for (const c of this.down) if (this.map.get(c) === a) return true; return false; }
  bits() { let b = 0; for (const c of this.down) { if (this.also.has(c)) { b |= B.USE; continue; } const a = this.map.get(c); if (a === 'crouch' && this.cfg.crouch) continue; b |= BIT[a] || 0; } if (this.aimed) b |= B.AIM; if (this.low) b |= B.CROUCH; if (this.flat) b |= B.PRONE; return b; }
  // which weapon a class key or a step through the list lands on
  pick(me, cls) { const has = k => me.ws[k] && (!WEAPONS[k].throw || me.ws[k].m > 0), L = WKEYS.filter(k => WEAPONS[k].cls === cls && has(k)); if (!L.length) return -1; return WID[L[(L.indexOf(me.wep) + 1) % L.length]]; }
  // guns in the order you carry them, for the number keys
  nth(me, n) { const L = Object.keys(me.ws).filter(k => WEAPONS[k].mag); return L[n - 1] ? WID[L[n - 1]] : -1; }
  cycle(me, d) { const L = this.cfg.preset === 'classic' ? WKEYS.filter(k => me.ws[k] && (!WEAPONS[k].throw || me.ws[k].m > 0)) : Object.keys(me.ws).filter(k => WEAPONS[k].mag); return WID[L[(Math.max(0, L.indexOf(me.wep)) + d + L.length) % L.length]]; }
}
