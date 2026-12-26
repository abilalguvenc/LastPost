// Playing together: small helpers to pack numbers tightly, and wires that pass sounds and effects on to the friend's computer.
import type { Audio2, Sfx } from './types.ts';
import type { Fx } from './fx.ts';
import type { V3 } from './math.ts';

export interface BinOut { readonly n: number; u8(v: number): void; u16(v: number): void; u32(v: number): void; f32(v: number): void; setU16(at: number, v: number): void; done(): Uint8Array; clear(): void }
export function binOut(size = 4096): BinOut {
  let b = new Uint8Array(size), d = new DataView(b.buffer), n = 0; const room = (k: number): void => { if (n + k <= b.length) return; const c = new Uint8Array(Math.max(b.length * 2, n + k)); c.set(b); b = c; d = new DataView(b.buffer); };
  return { get n() { return n; }, u8(v) { room(1); b[n++] = v < 0 ? 0 : v > 255 ? 255 : v; }, u16(v) { room(2); d.setUint16(n, v < 0 ? 0 : v > 65535 ? 65535 : v); n += 2; }, u32(v) { room(4); d.setUint32(n, v >>> 0); n += 4; }, f32(v) { room(4); d.setFloat32(n, v); n += 4; }, setU16(at, v) { d.setUint16(at, v); }, done: () => b.slice(0, n), clear() { n = 0; } };
}
export interface BinIn { readonly left: number; u8(): number; u16(): number; u32(): number; f32(): number }
export function binIn(b: Uint8Array): BinIn { const d = new DataView(b.buffer, b.byteOffset, b.byteLength); let n = 0; return { get left() { return b.length - n; }, u8: () => b[n++] ?? 0, u16: () => { n += 2; return n > b.length ? 0 : d.getUint16(n - 2); }, u32: () => { n += 4; return n > b.length ? 0 : d.getUint32(n - 4); }, f32: () => { n += 4; return n > b.length ? 0 : d.getFloat32(n - 4); } }; }   // half a packet ends in zeros

// The first byte of a quick packet says what it is. 1 and 2 belong to the line itself
export const PK_CROWD = 10, PK_PEOPLE = 11, PK_FX = 12, PK_PLAYER = 20, PK_CURSOR = 21, PK_SHOT = 22, PK_NEW = 30, PK_DEAD = 31;
// players = everybody who plays, the host is number 0. to = one friend only, without it all of them. Friends are only connected to the host, who passes on what the others need
export interface Player { no: number; id: number; name: string }   // id = the person they control
export interface NightLink { role: 'host' | 'guest'; no: number; players: Player[]; tell(message: Record<string, unknown>, to?: number): void; bulk(b: Uint8Array, to?: number): void; fast(b: Uint8Array, to?: number): void; full(to: number): boolean }   // full: more waits on the quick line than it can carry right now

const FX_WIRE = ['blood', 'muzzle', 'tracer', 'chips', 'breakWall', 'dust', 'boom', 'burstHead', 'splat', 'shakeAt'] as const, FX_WHAT = ['wood', 'metal', 'ground', 'stone'] as const;
const SFX_WIRE: Sfx[] = ['pistol', 'shotgun', 'smg', 'rifle', 'guardShot', 'turret', 'dry', 'magOut', 'magIn', 'pump', 'shove', 'hitFlesh', 'headshot', 'hitWood', 'hitMetal', 'hitGround', 'growl', 'attack', 'die', 'crierScream', 'vaulterScreech', 'vaulterLand', 'gasserGurgle', 'gasserBurst', 'wreckerRoar', 'wreckerStep', 'wreckerSmash', 'wallHit', 'steelHit', 'wallBreak', 'explosion', 'glass', 'fireStart', 'clockRing', 'hurt', 'down', 'heal', 'step', 'stepMud', 'jump', 'land', 'heli_hit', 'heli_crash', 'truck_start', 'ship_horn', 'ship_start', 'raider_shout', 'raider_hurt', 'raider_flee', 'bullet_crack', 'ricochet', 'part_up', 'chapter', 'nightfall', 'sunrise', 'radioOn', 'hordeCry', 'railAlarm', 'generatorStop', 'dog', 'click', 'paper', 'stamp', 'deny', 'hammer', 'place', 'coins', 'radio', 'radio_call', 'rammerBellow', 'rammerCharge', 'rammerHit', 'spitterCough', 'spitLand', 'tarRattle', 'tarLand', 'gunClean', 'mortar', 'shell', 'lift_door'];
export interface Wire { a: Audio2; fx: Fx; mute: boolean; flush(send: (b: Uint8Array) => void): void }
// the host plays everything as usual, and what happens out in the world is noted for the friend. Sounds without a place are in the host's own head and stay there
export function wire(a: Audio2, fx: Fx): Wire {
  let out = binOut(2048); const packets: Uint8Array[] = [], W = { mute: false } as Wire, begin = (k: number): boolean => { if (W.mute || packets.length > 8) return false; if (out.n > 1080) { packets.push(out.done()); out = binOut(2048); } if (!out.n) out.u8(PK_FX); out.u8(k); return true; };
  W.a = { ...a, play(name, at, gain = 1, rate = 1) { a.play(name, at, gain, rate); const n = SFX_WIRE.indexOf(name); if (at && n >= 0 && begin(100)) { out.u8(n); out.f32(at.x); out.f32(at.y); out.f32(at.z); out.u8(gain * 80); out.u8(rate * 80); } } };
  const nums = (k: number, ...v: number[]): void => { if (begin(k)) for (const q of v) out.f32(q); };
  W.fx = Object.create(fx, {
    blood: { value: (x: number, y: number, z: number, dx: number, dz: number, k: number) => { fx.blood(x, y, z, dx, dz, k); nums(0, x, y, z, dx, dz, k); } },
    muzzle: { value: (x: number, y: number, z: number, dx: number, dy: number, dz: number, size: number, own: boolean) => { fx.muzzle(x, y, z, dx, dy, dz, size, own); if (!own) nums(1, x, y, z, dx, dy, dz, size); } },
    tracer: { value: (p: V3, d: V3, len: number, own: boolean) => { fx.tracer(p, d, len, own); if (!own) nums(2, p[0], p[1], p[2], d[0], d[1], d[2], len); } },
    chips: { value: (x: number, y: number, z: number, nx: number, ny: number, nz: number, what: 'wood' | 'metal' | 'ground' | 'stone') => { fx.chips(x, y, z, nx, ny, nz, what); nums(3, x, y, z, nx, ny, nz, FX_WHAT.indexOf(what)); } },
    breakWall: { value: (x: number, z: number, steel: boolean) => { fx.breakWall(x, z, steel); nums(4, x, z, steel ? 1 : 0); } }, dust: { value: (x: number, y: number, z: number, k: number) => { fx.dust(x, y, z, k); nums(5, x, y, z, k); } }, boom: { value: (x: number, y: number, z: number, r: number) => { fx.boom(x, y, z, r); nums(6, x, y, z, r); } },
    shakeAt: { value: (x: number, z: number, k: number) => { fx.shakeAt(x, z, k); nums(9, x, z, k); } }, shake: { get: () => fx.shake, set: (v: number) => { fx.shake = v; } }, count: { get: () => fx.count },
  }) as Fx;
  W.flush = send => { if (out.n) { packets.push(out.done()); out = binOut(2048); } for (const p of packets) send(p); packets.length = 0; }; return W;
}
// the friend's computer plays the notes
const FX_COUNT = [6, 7, 7, 7, 3, 4, 4, 5, 4, 3];
export function unwire(b: BinIn, a: Audio2, fx: Fx, stain: (x: number, z: number, r: number) => void): void {
  while (b.left > 1) {
    const k = b.u8(); if (k === 100) { const name = SFX_WIRE[b.u8()], x = b.f32(), y = b.f32(), z = b.f32(), g = b.u8() / 80, r = b.u8() / 80; if (name) a.play(name, { x, y, z }, g, r); continue; } const c = FX_COUNT[k]; if (!c || b.left < c * 4) return; const v: number[] = []; for (let i = 0; i < c; i++) v.push(b.f32());
    if (k === 0) { fx.blood(v[0], v[1], v[2], v[3], v[4], v[5]); if (Math.random() < 0.4) stain(v[0] + v[3] * 0.6 + (Math.random() - 0.5) * 0.6, v[2] + v[4] * 0.6 + (Math.random() - 0.5) * 0.6, 0.22 + Math.random() * 0.25); } else if (k === 1) fx.muzzle(v[0], v[1], v[2], v[3], v[4], v[5], v[6], false); else if (k === 2) fx.tracer([v[0], v[1], v[2]], [v[3], v[4], v[5]], v[6], false); else if (k === 3) fx.chips(v[0], v[1], v[2], v[3], v[4], v[5], FX_WHAT[v[6]] || 'wood'); else if (k === 4) fx.breakWall(v[0], v[1], v[2] > 0); else if (k === 5) fx.dust(v[0], v[1], v[2], v[3]); else if (k === 6) fx.boom(v[0], v[1], v[2], v[3]); else if (k === 7) fx.burstHead(v[0], v[1], v[2], v[3], v[4]); else if (k === 8) fx.splat(v[0], v[1], v[2], v[3]); else if (k === 9) fx.shakeAt(v[0], v[1], v[2]);
  }
}
void FX_WIRE;
