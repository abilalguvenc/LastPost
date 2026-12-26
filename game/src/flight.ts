// The helicopters that fetch everybody at the end of act 1, and two short films: the flight into the trap and the way out to sea. The film at the start of act 1 is in opening.ts and uses the helpers of this file.
import { clamp, lerp, makeRng, smooth } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, PropModel, Renderer } from './render.ts';
import type { World } from './world.ts';
import { MID, SIZE } from './world.ts';
import type { Scene } from './scene.ts';
import type { Fx } from './fx.ts';
import type { Person } from './types.ts';
import { envAt } from './sky.ts';
import { advance, drawPuppet, hold, makePuppet, personPuppet, play } from './puppet.ts';
import type { Puppet } from './puppet.ts';

export interface FilmDeps { R: Renderer; pack: ModelPack; w: World; scene: Scene; fx: Fx; people: Person[]; helis: number; seed: number; sound(name: string, x: number, y: number, z: number, loud?: number): void; loop(name: string, loud: number): void; music?(name: string): void; shake?: number }   // shake: how much the player wants the camera to shake, 0.8 as long as nobody has touched it
export interface Film { tick(dt: number): void; draw(): void; readonly caption: string; readonly done: boolean; readonly black: number; readonly title?: [string, string] | null }   // title: a small line and a big one over the picture
export interface HeliSpot { x: number; z: number; yaw: number }
type FlCall = (name: string, x: number, y: number, z: number, loud?: number) => void;

// ---------- where they can land ----------
const flTall = 17;   // above every roof and tree of the town
export function heliSpots(w: World, many: number, free: (x: number, z: number) => boolean): HeliSpot[] {
  // ground one can walk to from the post, without what was built
  const reach = new Uint8Array(SIZE * SIZE), queue: number[] = []; for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { const c = w.at(MID + i, MID + j); if (!w.town[c] && !reach[c]) { reach[c] = 1; queue.push(c); } }
  for (let q = 0; q < queue.length; q++) for (const o of [1, -1, SIZE, -SIZE]) { const c = queue[q] + o; if (c > 0 && c < SIZE * SIZE && !reach[c] && !w.town[c]) { reach[c] = 1; queue.push(c); } }
  const open = (x: number, z: number): boolean => x > 4 && z > 4 && x < SIZE - 4 && z < SIZE - 4 && !w.town[w.at(x, z)] && !!reach[w.at(x, z)] && free(x, z);
  const round = (x: number, z: number, r: number): boolean => { for (let j = -r; j <= r + 0.01; j += r / Math.ceil(r)) for (let i = -r; i <= r + 0.01; i += r / Math.ceil(r)) if (i * i + j * j <= r * r + 0.01 && !open(x + i, z + j)) return false; for (let k = 0; k < 90; k++) { const a = k * 0.0698132; if (!open(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return true; };
  const out: HeliSpot[] = [], hard = (x: number, z: number): boolean => { const k = w.at(x, z) * 4; return w.ground[k] > 100 || w.ground[k + 2] > 100; };
  const turn = (x: number, z: number): number => { let best = 0, top = -1; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a); let n = Math.cos(a - Math.atan2(MID - x, MID - z)) * 0.4; for (const d of [-7, -6, -5, 5, 6]) for (const e of [-0.8, 0.8]) if (open(x + s * d + c * e, z + c * d - s * e)) n++; if (n > top) { top = n; best = a; } } return best; };   // the tail stands where nothing is
  for (const [r, from, to, gap] of [[4.6, 16, 42, 15], [4.6, 16, 55, 13], [4.6, 16, 75, 13], [4.6, 14, 75, 11], [3.9, 14, 90, 11], [3.2, 12, 105, 9.5], [2.2, 10, 112, 8], [1.1, 8, 116, 7.5]]) {
    if (out.length >= many) break; const list: { x: number; z: number; q: number }[] = [];
    for (let z = MID - to; z <= MID + to; z += 1) for (let x = MID - to; x <= MID + to; x += 1) { const d = Math.hypot(x - MID, z - MID); if (d < from || d > to || w.town[w.at(x, z)]) continue; list.push({ x, z, q: d + (hard(x, z) ? 0 : 14) }); } list.sort((a, b) => a.q - b.q || a.z - b.z || a.x - b.x);
    for (const p of list) { if (out.length >= many) break; if (out.some(o => Math.hypot(o.x - p.x, o.z - p.z) < gap) || !round(p.x, p.z, r)) continue; out.push({ x: p.x, z: p.z, yaw: turn(p.x, p.z) }); }
  }
  for (let k = 0; out.length < many; k++) { const a = k * 2.4, r = 24 + k * 3; out.push({ x: MID + Math.sin(a) * r, z: MID + Math.cos(a) * r, yaw: a + Math.PI }); }
  return out.sort((a, b) => Math.hypot(a.x - MID, a.z - MID) - Math.hypot(b.x - MID, b.z - MID));
}

// ---------- one machine ----------
export const flMeta = (pack: ModelPack, n: string): Record<string, any> => (pack.props[n] && pack.props[n].meta) || {};
export const flAt = (p: { x: number; y: number; z: number; yaw: number }, o: ArrayLike<number>): V3 => { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); return [p.x + o[0] * c + o[2] * s, p.y + o[1], p.z + o[2] * c - o[0] * s]; };
interface FlPose { x: number; y: number; z: number; yaw: number }
export function flHeli(R: Renderer, pack: ModelPack, p: FlPose, spin: number, dive = false): void {
  const id = R.propId[dive && R.propId.heli_dive !== undefined ? 'heli_dive' : 'heli']; if (id === undefined) return; R.prop(id, p.x, p.y, p.z, Math.sin(p.yaw), Math.cos(p.yaw)); const rot = R.propId.heli_rotor, at = flMeta(pack, dive ? 'heli_dive' : 'heli').rotor || flMeta(pack, 'heli').rotor;
  if (rot !== undefined) { const h = pack.props.heli_rotor.size[1] < 1 ? pack.props.heli ? pack.props.heli.size[1] : 3 : 0, q = flAt(p, Array.isArray(at) ? at : [0, h, 0]); for (const a of [0, 0.35]) R.prop(rot, q[0], q[1], q[2], Math.sin(spin + a), Math.cos(spin + a), 1, a ? 0.45 : 1); }
}
// loose dust and grass that the rotor blows away
const flWash = (fx: Fx, p: FlPose, rnd: () => number, dt: number): void => { const k = clamp(1 - p.y / 13, 0, 1); if (rnd() < dt * 26 * k) { const a = rnd() * 6.283, r = 3 + rnd() * 3.5; fx.dust(p.x + Math.cos(a) * r, 0.05, p.z + Math.sin(a) * r, 0.5 + k * 0.5); } };
const flFlare = (R: Renderer, x: number, z: number, t: number, k: number): void => { if (k <= 0.01) return; const f = 0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 17); R.light(x, 0.6, z, 13, 3.4 * f * k, 0.5 * f * k, 0.3 * f * k); R.particle(x, 0.22, z, 0.2 * f, 6 * k, 1.2 * k, 0.7 * k, 3, 0, k, 1, 0.3); for (let i = 0; i < 12; i++) { const u = (t * 0.28 + i / 12) % 1; R.particle(x + u * u * 2.4 + Math.sin(i * 2.1 + t) * 0.12 * u, 0.3 + u * 4.4, z + u * 0.9, 0.18 + u * 0.8, 0.75, 0.13, 0.10, 1, i, (1 - u) * 0.42 * k, 1, i / 12); } };

export function createHelis(R: Renderer, pack: ModelPack, w: World, fx: Fx, spots: HeliSpot[], sound: FlCall) {
  const rnd = makeRng(9127), IN = 9, GAP = 2.4, n = spots.length, down = spots.map(() => false), now: FlPose[] = spots.map(s => ({ x: s.x - Math.sin(s.yaw) * 190, y: 60, z: s.z - Math.cos(s.yaw) * 190, yaw: s.yaw })), away = spots.length ? Math.atan2(spots.reduce((a, s) => a + Math.sin(s.yaw), 0.01), spots.reduce((a, s) => a + Math.cos(s.yaw), 0)) : 0;
  let t = -1, off = -1, time = 0, spin = 0; const gone = (): boolean => off >= 8;
  const place = (k: number): void => {
    const s = spots[k], p = now[k], u = t < 0 ? -1 : t - k * GAP; let x = s.x, z = s.z, y = 0, yaw = s.yaw;
    if (u < IN) { const d = 170 * Math.pow(1 - clamp(u / 6.4, 0, 1), 1.9), h = flTall + 24 * (1 - smooth(0, 5.5, u)); x -= Math.sin(yaw) * d; z -= Math.cos(yaw) * d; y = h * (1 - smooth(5.6, IN, u)); const f = clamp(y / 8, 0, 1); x += Math.sin(time * 0.9 + k) * 0.35 * f; y += Math.sin(time * 1.3 + k * 2) * 0.25 * f; }
    else if (off >= 0) { const v = Math.max(0, off - 0.15 * k); y = 19 * smooth(0, 3, v) + 14 * smooth(3, 8, v); let turnBy = away - s.yaw; turnBy = Math.atan2(Math.sin(turnBy), Math.cos(turnBy)); yaw = s.yaw + turnBy * smooth(1.6, 4.4, v); const d = v > 2.4 ? (v - 2.4) * (v - 2.4) * 4.6 : 0; x += Math.sin(away) * d; z += Math.cos(away) * d; }
    p.x = x; p.y = Math.max(0, y); p.z = z; p.yaw = yaw; const was = down[k]; down[k] = u >= IN && off < 0; if (down[k] && !was) { sound('land', x, 0, z, 1); for (let i = 0; i < 5; i++) fx.dust(x + (rnd() - 0.5) * 5, 0.05, z + (rnd() - 0.5) * 5, 1); }
  };
  const flying = (k: number): boolean => t >= k * GAP && !gone();
  return {
    down, get gone(): boolean { return gone(); },
    call(): void { if (t < 0) t = 0; }, leave(): void { if (off < 0) { t = Math.max(t, (n - 1) * GAP + IN); off = 0; } },
    at: (k: number): FlPose => now[k] || { x: MID, y: 0, z: MID, yaw: 0 },
    door(k: number): [number, number] { const s = spots[k]; if (!s) return [MID, MID]; let best: [number, number] = [s.x, s.z], low = 1e9; for (const e of [-2.6, 2.6]) { const q = flAt({ ...s, y: 0 }, [e, 0, 0.6]); let c = Math.hypot(q[0] - MID, q[2] - MID); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (w.blocked(w.at(q[0] + i * 0.6, q[2] + j * 0.6))) c += 25; if (c < low) { low = c; best = [q[0], q[2]]; } } return best; },
    // for the sound: the machine that is heard most from here, and how loud its rotor is, 0 to 1
    hum(ex: number, ez: number): { x: number; y: number; z: number; loud: number } | null { let best: FlPose | null = null, low = 1e9; for (let k = 0; k < n; k++) if (flying(k)) { const p = now[k], l = Math.hypot(p.x - ex, p.y, p.z - ez); if (l < low) { low = l; best = p; } } return best ? { x: best.x, y: best.y + 2, z: best.z, loud: clamp(1.2 - low / 150, 0.05, 1) * (off < 0 && down.every(Boolean) ? 0.6 : 1) } : null; },
    tick(dt: number): void {
      time += dt; spin = (spin + dt * 27) % 6283.18; if (t < 0 || gone()) return; t += dt; if (off >= 0) off += dt;
      for (let k = 0; k < n; k++) if (flying(k)) { place(k); const p = now[k]; flWash(fx, p, rnd, dt * (down[k] ? 0.12 : 1)); }
    },
    draw(): void {
      if (t < 0 || gone()) return;
      for (let k = 0; k < n; k++) {
        const s = spots[k], u = t - k * GAP; flFlare(R, s.x + 3.7 * Math.cos(s.yaw), s.z - 3.7 * Math.sin(s.yaw), time + k, off >= 0 ? 1 - smooth(0, 3, off) : smooth(-2, -0.5, u)); if (!flying(k)) continue;
        const p = now[k]; flHeli(R, pack, p, spin + k); const nose = flAt(p, [0, 0.7, 3.4]), aim: V3 = off >= 0 || down[k] ? [p.x + Math.sin(p.yaw) * 22, 0, p.z + Math.cos(p.yaw) * 22] : [s.x, 0, s.z], v: V3 = [aim[0] - nose[0], Math.min(-0.4, aim[1] - nose[1]), aim[2] - nose[2]]; if (p.y < 6 && !down[k] && off < 0) { v[0] = Math.sin(p.yaw) * 9; v[2] = Math.cos(p.yaw) * 9; v[1] = -3 - p.y; } const l = Math.hypot(v[0], v[1], v[2]) || 1, d: V3 = [v[0] / l, v[1] / l, v[2] / l];
        R.light(nose[0], nose[1], nose[2], Math.min(60, l + 14), 5, 4.7, 3.9, d[0], d[1], d[2], 0.94, 0.985); R.beam(nose, d, Math.min(44, l), Math.min(44, l) * 0.22, [0.05, 0.05, 0.043]); if (Math.sin(time * 7 + k) > 0.6) { const q = flAt(p, [0, 0.4, 0]); R.light(q[0], q[1], q[2], 7, 1.6, 0.15, 0.1); }
      }
    },
  };
}

// ---------- what both films share ----------
export interface FlShot { from: number; to: number; cam(u: number, s: number): { eye: V3; at: V3; fov?: number }; free?: boolean; focus?(u: number): V3 }   // u from 0 to 1, s = seconds. free = the camera may be anywhere, it sits in a machine or over the sea
export type FlLine = [number, number, string];
export const flSkip = (scene: Scene): Set<string> | null => { const k = (scene as unknown as { skip?: Set<string> }).skip; return k instanceof Set ? k : null; };   // names of models the scene leaves out
// lifts a camera over whatever stands where it wants to be: the same lift for a whole shot, so that nothing jumps
export function flLift(w: World, pack: ModelPack, shots: FlShot[]): number[] {
  const big = w.items.filter(i => i.h > 1.2).map(i => ({ x: i.x, z: i.z, h: i.h, r: (pack.props[i.m] ? Math.max(pack.props[i.m].size[0], pack.props[i.m].size[2]) * 0.5 * i.s : 1) + 0.9 }));
  return shots.map(q => { if (q.free) return 0; let up = 0; for (let k = 0; k <= 16; k++) { const c = q.cam(k / 16, k / 16 * (q.to - q.from)), f = Math.hypot(c.at[0] - c.eye[0], c.at[2] - c.eye[2]) || 1; for (const d of [0, 3, 6, 9]) { const x = c.eye[0] + (c.at[0] - c.eye[0]) / f * d, z = c.eye[2] + (c.at[2] - c.eye[2]) / f * d, y = c.eye[1] + (c.at[1] - c.eye[1]) / f * d; for (const i of big) if (Math.hypot(i.x - x, i.z - z) < i.r && y + up < i.h + 0.7) up = i.h + 0.7 - y; } } return up; });
}
export const flCast = (pack: ModelPack, start: string[], not: string[] = []): ModelPack | null => { const l = Object.entries(pack.chars).filter(([n]) => start.some(s => n.startsWith(s)) && !not.includes(n)); return l.length ? { ...pack, chars: Object.fromEntries(l) } : null; };
export const flFolk = (d: FilmDeps, many: number): Puppet[] => { const out: Puppet[] = []; if (!Object.keys(d.pack.chars).length) return out; for (let i = 0; i < many; i++) out.push(d.people[i] ? personPuppet(d.pack, d.R, d.people[i]) : makePuppet(d.pack, d.R, d.seed % 50 + i * 5 + 1)); return out; };
export const flLineAt = (l: FlLine[], t: number): string => { for (const [a, b, s] of l) if (t >= a && t < b) return s; return ''; };
export const flGlow = (R: Renderer, x: number, y: number, z: number, k: number, size: number, c: V3): void => { R.particle(x, y, z, size, c[0] * k, c[1] * k, c[2] * k, 3, 0, 1, 1, 0.5); };

// ---------- the flight into the trap ----------
export function flightFilm(d: FilmDeps): Film {
  const { R, pack, w, scene, fx } = d, rnd = makeRng(d.seed ^ 0x7a11), marks: Record<string, [number, number]> = (w.place && w.place.marks) || {}, B = marks.beacon || [MID, MID - 14], W1 = marks.wreck1 || [B[0] + 34, B[1] + 30], W2 = marks.wreck2 || [B[0] - 16, B[1] + 34], skip = flSkip(scene);
  // the way in: from the side where they come down, straight to the light. f = forward, r = to the right of it, seen from above
  let ax = B[0] - (W1[0] + W2[0]) / 2, az = B[1] - (W1[1] + W2[1]) / 2; { const l = Math.hypot(ax, az); if (l < 4) { ax = 0; az = -1; } else { ax /= l; az /= l; } } const yaw0 = Math.atan2(ax, az), on = (far: number, side: number, y: number): V3 => [B[0] + ax * far - az * side, y, B[1] + az * far + ax * side];
  const END = 32, many = clamp(d.helis || 2, 2, 5), form = [[0, 0, 0], [-15, 11, 1.8], [-17, -12, 2.6], [-31, 3, 4], [-33, -20, 5]], tall = R.propId.beacon !== undefined ? pack.props.beacon.size[1] : 9.5;
  let t = 0, spin = 0, last = -1, black = 1, shots: FlShot[] = [], lift: number[] = [], eye: V3 = [MID, 20, MID], shotAt = 0, hum = 0;
  const poses: FlPose[] = Array.from({ length: many }, () => ({ x: 0, y: 0, z: 0, yaw: yaw0 }));
  // who shoots: the tower first, then behind the trucks, or beside the beacon if there is neither
  const guns: { p: V3; body: Puppet | null; foot: V3; yaw: number }[] = [], crew = flCast(pack, ['raider']); { const add = (x: number, y: number, z: number): void => { if (guns.length > 6) return; const g = on(-30, 0, 0), yaw = Math.atan2(g[0] - x, g[2] - z), body = crew ? makePuppet(crew, R, guns.length * 3 + 1) : null; if (body) { play(body, 'aim'); hold(body, 'gun'); } guns.push({ p: [x + Math.sin(yaw) * 0.8, y + 1.45, z + Math.cos(yaw) * 0.8], body, foot: [x, y, z], yaw }); };
    for (const i of w.items) if (i.m === 'watchtower') { const m = flMeta(pack, i.m).muzzle; add(i.x, Array.isArray(m) ? m[1] - 1.5 : i.h * 0.62, i.z); }; for (const i of w.items) if (i.m === 'raider_truck' || i.m === 'raider_van' || i.m === 'army_truck') { const g = on(-30, 0, 0), l = Math.hypot(i.x - g[0], i.z - g[2]) || 1; for (const e of [2.6, 3.6]) { const x = i.x + (i.x - g[0]) / l * e + (e - 3) * 2, z = i.z + (i.z - g[2]) / l * e; if (!w.blocked(w.at(x, z))) { add(x, 0, z); break; } } } for (const [a, b] of [[-3, 3], [-2, -4], [2, 6]]) if (guns.length < 4) { const p = on(a, b, 0); if (!w.blocked(w.at(p[0], p[2]))) add(p[0], 0, p[2]); } if (!guns.length) guns.push({ p: on(0, 2, 2), body: null, foot: on(0, 2, 0), yaw: yaw0 + Math.PI }); }
  const folk = flFolk(d, 6), up = folk.map((_, i) => { const a = -0.5 + i * 0.62; let r = 5.4, x = 0, z = 0; for (; r < 9; r += 0.6) { x = W2[0] - ax * Math.cos(a) * r - az * Math.sin(a) * r; z = W2[1] - az * Math.cos(a) * r + ax * Math.sin(a) * r; if (!w.blocked(w.at(x, z))) break; } return { x, z, yaw: Math.atan2(x - W2[0], z - W2[1]) + (i - 2) * 0.3, t0: 28.1 + i * 0.36 }; });
  const wreck = (i: number): boolean => w.items.some(q => q.m === 'heli_wreck' && Math.hypot(q.x - (i ? W2[0] : W1[0]), q.z - (i ? W2[1] : W1[1])) < 4);
  const T = { out: 0, door: 4.8, ahead: 9.6, low: 14, fire: 17.8, spin: 20.8, hard: 24.4, dark: 26.9, wreck: 28 }, hitAt = 20.1, start = Math.min(-52, -Math.min(100, (() => { let k = 40; for (; k < 128; k += 2) { const p = on(-k, 0, 0); if (Math.hypot(p[0] - MID, p[2] - MID) > 108) break; } return k; })()));
  const seat = flMeta(pack, 'heli'), cabin: V3 = Array.isArray(seat.cabin) ? seat.cabin as V3 : [0, 1.0, 0.4];
  // where every machine is at a moment
  const fly = (): void => {
    const lead = t < T.door ? start + 8 + t * 9.5 : t < T.ahead ? start + (t - T.door) * 11 : t < T.low ? start + 14 + (t - T.ahead) * 7 : t < T.fire ? -44 + (t - T.low) * 5 : -27 + (t - T.fire) * 3.2, high = t < T.door ? 19 : t < T.ahead ? 17.5 : t < T.low ? 18 - (t - T.ahead) * 0.7 : t < T.fire ? 14.4 - (t - T.low) * 0.6 : 12.4;
    for (let k = 0; k < many; k++) { const f = form[k], p = poses[k], c = on(lead + f[0] * (t < T.low ? 1 : 0.75), f[1] * (t < T.low ? 1 : 0.8), high + f[2]); p.x = c[0]; p.y = c[1] + Math.sin(t * 1.1 + k * 1.9) * 0.4; p.z = c[2]; p.yaw = yaw0 + Math.sin(t * 0.6 + k) * 0.03;
      if (k === 0 && t >= hitAt) { const u = t - hitAt, q = smooth(0.2, 4.6, u); if (t >= T.spin) { p.x = lerp(c[0], W1[0], q); p.z = lerp(c[2], W1[1], q); } p.yaw += u * u * 1.0; p.y = Math.max(0.2, 12.4 + Math.sin(u * 5) * 0.5 - Math.max(0, u - 0.4) * Math.max(0, u - 0.4) * 1.05); }
      if (k === 1 && t >= T.hard) { const u = (t - T.hard) / (T.dark - T.hard), q = 1 - (1 - u) * (1 - u); p.x = lerp(W2[0] - ax * 26, W2[0], q); p.z = lerp(W2[1] - az * 26, W2[1], q); p.y = Math.max(0, 11.5 * (1 - u * u * 0.99)); p.yaw = yaw0 + Math.sin(u * 7) * 0.34 * u; }
      if (k > 1 && t > hitAt) { const u = t - hitAt; p.y += u * 2.2; p.yaw += u * 0.12 * (k & 1 ? 1 : -1); const q = u * u * 1.4; p.x += Math.sin(p.yaw) * q; p.z += Math.cos(p.yaw) * q; } }
  };
  const heli = (k: number, at: number): FlPose => { const was = t; t = at; fly(); const p = { ...poses[k] }; t = was; fly(); return p; };
  const near = (k: number, far: number, side: number, y: number): V3 => { const p = poses[k]; return [p.x + ax * far - az * side, p.y + y, p.z + az * far + ax * side]; };
  shots = [
    { from: T.out, to: T.door, cam: u => { const a = heli(0, T.out + (T.door - T.out) * 0.55), q: V3 = [a.x + ax * 21 - az * (16 - u * 5), 14.5 + u * 1.5, a.z + az * 21 + ax * (16 - u * 5)]; return { eye: q, at: near(0, -7, 3, 1.4), fov: 0.78 }; } },
    { from: T.door, to: T.ahead, free: true, cam: (u, s) => { const p = poses[0], e = flAt(p, [cabin[0] - 1.02, cabin[1] + 1.2 + Math.sin(s * 23) * 0.006, cabin[2] + 1.3]); return { eye: e, at: flAt(p, [cabin[0] + 1.6, cabin[1] + 0.05 + u * 0.12, cabin[2] - 0.75 + u * 0.35]), fov: 1.2 }; } },
    { from: T.ahead, to: T.low, cam: u => ({ eye: near(0, -17 + u * 2.5, 6.5 - u * 2, 4.4), at: [lerp(B[0], poses[0].x, 0.35), 9.5, lerp(B[1], poses[0].z, 0.35)], fov: 0.72 }) },
    { from: T.low, to: T.fire, cam: u => ({ eye: on(-6 - u * 1.2, 9, 2.2), at: near(0, 0, 0, 0.3), fov: 0.86 }) },
    { from: T.fire, to: T.spin, cam: (u, s) => { const g = guns[0].p, q = on(-27, 0, 10), l = Math.hypot(g[0] - q[0], g[2] - q[2]) || 1, h = Math.sin(s * 40) * 0.03; return { eye: [g[0] + (g[0] - q[0]) / l * 9 - (q[2] - g[2]) / l * 4.5, g[1] + 2.6 + h, g[2] + (g[2] - q[2]) / l * 9 + (q[0] - g[0]) / l * 4.5], at: [lerp(q[0], g[0], 0.25), lerp(q[1], g[1], 0.2) + h + u, lerp(q[2], g[2], 0.25)], fov: 0.86 }; } },
    { from: T.spin, to: T.hard, cam: (_u, s) => { const a = heli(0, T.spin), m: V3 = [(a.x + W1[0]) / 2, 0, (a.z + W1[1]) / 2], p = poses[0]; return { eye: [m[0] - ax * 27 + az * 10, 9 + s * 0.3, m[2] - az * 27 - ax * 10], at: [p.x, Math.max(3.5, p.y + 0.6), p.z], fov: 0.8 }; } },
    { from: T.hard, to: T.wreck, cam: (_u, s) => { const p = poses[1], j = smooth(1.6, 2.5, s) * 0.16; return { eye: [W2[0] + ax * 15 - az * 9 + Math.sin(s * 61) * j, 2.3 + Math.sin(s * 53) * j, W2[1] + az * 15 + ax * 9], at: [p.x, p.y + 1.4, p.z], fov: 0.82 }; } },
    { from: T.wreck, to: END, cam: u => ({ eye: [W2[0] - ax * (15.5 - u * 1.6) - az * (6 - u * 2), 1.9 + u * 0.5, W2[1] - az * (15.5 - u * 1.6) + ax * (6 - u * 2)], at: [W2[0] - ax * 1.5, 1.7, W2[1] - az * 1.5], fov: 0.66 }) },
  ];
  // the camera of a shot follows the machines, so they have to stand right while the lift is measured
  lift = shots.map(q => { const keep = t; const one = flLift(w, pack, [{ ...q, cam: (u, s) => { t = q.from + s; fly(); return q.cam(u, s); } }])[0]; t = keep; return one; });
  const lines: FlLine[] = [[0.7, 4.6, 'Dawn over the northern woods. Everyone from Post 7 is on board.'], [5, 9.3, 'There is a light ahead. Checkpoint 12 still keeps its beacon burning.'], [9.7, 13.9, 'Checkpoint 12, this is Copper One. Your beacon is lit. We are coming in.'], [14.3, 17.6, 'Checkpoint 12, do you read? Nobody answers.'], [18.3, 20.7, 'Gunfire from the tower. They are shooting at us.'], [20.9, 24.2, 'Copper One is hit. The tail rotor is gone.'], [24.5, 26.8, 'Copper Two is going down. Hold on.'], [28.2, 31.8, 'It was a trap. People kept that light burning, not the infected.']];
  const shoot = (dt: number): void => { for (let i = 0; i < guns.length; i++) if (rnd() < dt * (i ? 5 : 9)) { const g = guns[i], h = poses[rnd() < 0.7 ? 0 : 1], q: V3 = [h.x + (rnd() - 0.5) * 6 - g.p[0], h.y + 1.5 + (rnd() - 0.5) * 4 - g.p[1], h.z + (rnd() - 0.5) * 6 - g.p[2]], l = Math.hypot(q[0], q[1], q[2]) || 1, v: V3 = [q[0] / l, q[1] / l, q[2] / l]; fx.muzzle(g.p[0], g.p[1], g.p[2], v[0], v[1], v[2], 0.5, false); fx.light(g.p[0], g.p[1] + 0.3, g.p[2], 9, [3, 1.8, 0.8], 0.06); fx.tracer(g.p, v, l + 40, false); d.sound('rifle', g.p[0], g.p[1], g.p[2], 0.7); if (rnd() < 0.3) { fx.chips(h.x + (rnd() - 0.5) * 2, h.y + 1, h.z + (rnd() - 0.5) * 3, -v[0], 0.2, -v[2], 'metal'); d.sound('hitMetal', h.x, h.y, h.z, 0.7); } } };
  const burn = (dt: number): void => { if (rnd() < dt * 26) fx.flame(W2[0] - az * 1.6, W2[1] + ax * 1.6, 0.9, 0.7); if (rnd() < dt * 9) fx.smoke(W2[0] - az * 1.6 + (rnd() - 0.5), 2 + rnd(), W2[1] + ax * 1.6 + (rnd() - 0.5), 0.9, 0.07); if (rnd() < dt * 7) fx.smoke(W1[0] + (rnd() - 0.5) * 2, 3 + rnd() * 3, W1[1] + (rnd() - 0.5) * 2, 1.8, 0.05); };
  const begun = (at: number): boolean => last < at && t >= at;
  if (skip) skip.add('heli_wreck');
  return {
    get caption(): string { return flLineAt(lines, t); }, get done(): boolean { return t >= END; }, get black(): number { return black; },
    tick(dt: number): void {
      if (t >= END) { if (skip) skip.delete('heli_wreck'); d.loop('heli_loop', 0); d.loop('fire', 0); return; } last = t || -1; t += dt; spin = (spin + dt * 27) % 6283.18; fly(); scene.flameTick(dt);
      const q = shots.findIndex(s => t < s.to), n = q < 0 ? shots.length - 1 : q; if (n !== shotAt) { shotAt = n; fx.clear(); if (skip) { if (shots[n].from === T.spin) skip.add('power_pole'); else skip.delete('power_pole'); } if (shots[n].from === T.wreck) { if (skip) skip.delete('heli_wreck'); for (let i = 0; i < 90; i++) { burn(1 / 20); fx.step(1 / 20, eye[0], eye[2]); } } }
      hum += ((t < T.dark ? 0.8 : 0) - hum) * Math.min(1, dt * 6); d.loop('heli_loop', hum); d.loop('wind', 0.4); for (const [at, n] of [[9.6, 'copper_beacon'], [14.2, 'copper_read'], [20.8, 'copper_hit'], [24.4, 'copper_down']] as const) if (begun(at)) d.sound(n, eye[0], eye[1], eye[2], 1);
      if (t > T.fire + 0.5 && t < T.dark) shoot(dt); const h = poses[0];
      if (begun(hitAt)) { const s = flAt(h, [0, 1.8, -5.6]); fx.boom(s[0], s[1], s[2], 2); d.sound('heli_hit', s[0], s[1], s[2], 1); } if (t > hitAt && t < T.spin + 4.6) { const s = flAt(h, [0, 1.8, -5]); if (rnd() < dt * 34) fx.smoke(s[0], s[1], s[2], 0.7, 0.05); if (rnd() < dt * 12) fx.chips(s[0], s[1], s[2], 0, 1, 0, 'metal'); }
      if (begun(hitAt + 3.85)) { fx.boom(W1[0], 0.6, W1[1], 5); fx.light(W1[0], 6, W1[1], 40, [5, 2.6, 0.9], 0.6); d.sound('explosion', W1[0], 1, W1[1], 1); }
      if (t > hitAt + 3.85 && t < T.dark) { if (rnd() < dt * 16) fx.smoke(W1[0] + (rnd() - 0.5) * 2, 2 + rnd() * 3, W1[1] + (rnd() - 0.5) * 2, 1.5, 0.05); if (rnd() < dt * 24) fx.flame(W1[0], W1[1], 1.3, 0.6); }
      if (t > T.hard && t < T.dark) { const p = poses[1], s = flAt(p, [0, 2.4, -1]); if (rnd() < dt * 22) fx.smoke(s[0], s[1], s[2], 0.6, 0.07); flWash(fx, p, rnd, dt * 1.6); } if (begun(T.dark - 0.12)) { const p = poses[1]; fx.boom(p.x, 0.4, p.z, 3); fx.shakeAt(eye[0], eye[2], 1); d.sound('heli_crash', p.x, 1, p.z, 1); d.sound('glass', p.x, 1, p.z, 1); }
      if (t >= T.wreck) { burn(dt); d.loop('fire', 0.7); if (begun(28.6) || begun(30)) d.sound('hurt', W2[0], 1, W2[1], 0.5); up.forEach((o, i) => { play(folk[i], t < o.t0 ? 'down' : t < o.t0 + 1.6 ? 'getUp' : i === 1 ? 'hurt' : 'idle'); if (t > o.t0 + 1.6) hold(folk[i], i < 3 ? 'gun' : null); }); } else if (t < T.ahead && t >= T.door) folk.forEach((p, i) => play(p, i === 1 || i === 4 ? 'sitTalk' : 'sit'));
      for (const p of folk) advance(p, dt); for (const g of guns) if (g.body) { play(g.body, t > T.fire + 0.5 ? 'shoot' : 'aim'); advance(g.body, dt); }
      black = Math.max(1 - smooth(0, 1.1, t), t >= T.dark && t < T.wreck ? 1 : 0, t >= T.wreck ? 1 - smooth(T.wreck, T.wreck + 0.9, t) : 0, smooth(END - 0.7, END - 0.05, t)); fx.step(dt, eye[0], eye[2]);
    },
    draw(): void {
      const s = shots[shotAt], u = clamp((t - s.from) / (s.to - s.from), 0, 1), c = s.cam(u, t - s.from), k = fx.shake * 0.12; eye = [c.eye[0] + Math.sin(t * 57) * k, c.eye[1] + lift[shotAt] + Math.sin(t * 71) * k, c.eye[2]]; const env = envAt(30.05 + t * 0.012), inside = s.from === T.door; env.fogDensity *= 0.62;
      const f: V3 = s.free || s.from < T.low ? [poses[0].x, 0, poses[0].z] : [c.at[0], 0, c.at[2]]; R.begin({ eye, at: c.at, fov: c.fov || 0.8, near: 0.08, far: 330 }, env, t, f, 46); scene.draw({ night: 0.35, time: t, power: new Set(), open: new Set(), day: 1, hour: 30, eye, far: 240 });
      const drop = t >= T.wreck; if (!drop) for (let i = 0; i < many; i++) { if (i === 1 && t >= T.dark) continue; const p = poses[i]; if (i === 0 && t > hitAt + 3.9) continue; flHeli(R, pack, p, i === 0 && t > hitAt ? spin * 0.6 : spin + i, i === 0 && t > hitAt + 0.5); const q = flAt(p, [0, 0.5, 3.2]); if (!inside && t < hitAt) flGlow(R, q[0], q[1], q[2], 1, 0.16, [3, 2.8, 2.2]); if (Math.sin(t * 7 + i * 2) > 0.5) { const e = flAt(p, [0, 1.9, -5.8]); flGlow(R, e[0], e[1], e[2], 1, 0.12, [4, 0.4, 0.3]); } }
      if (!drop && t > hitAt + 3.85 && R.propId.heli_wreck !== undefined && (skip || !wreck(0))) { const o = w.items.find(q => q.m === 'heli_wreck' && Math.hypot(q.x - W1[0], q.z - W1[1]) < 4), a = o ? o.yaw : yaw0 + 0.4; R.prop(R.propId.heli_wreck, o ? o.x : W1[0], 0, o ? o.z : W1[1], Math.sin(a), Math.cos(a)); R.light(W1[0], 2, W1[1], 16, 3, 1.3, 0.4); }
      if (inside && !drop) { const p = poses[0], seats = Array.isArray(seat.seats) ? seat.seats as number[][] : [[0.86, 0, -0.14, 0], [0, 0, -0.14, 0.12], [0.86, 0, 1.48, 3.14], [-0.86, 0, -0.14, -0.1]].map(q => [q[0] + cabin[0], cabin[1], q[2], q[3]]); folk.slice(0, seats.length).forEach((o, i) => { const q = flAt(p, seats[i]), a = p.yaw + (seats[i][3] || 0); drawPuppet(R, o, q[0], q[1], q[2], Math.sin(a), Math.cos(a)); }); const l = flAt(p, [cabin[0], cabin[1] + 1, cabin[2]]); R.light(l[0], l[1], l[2], 4, 1.1, 0.72, 0.4); }
      if (drop) { const id = R.propId.heli_wreck; for (const i of [0, 1]) if (id !== undefined && !wreck(i)) { const q = i ? W2 : W1, a = yaw0 + 0.6 * i + 0.4; R.prop(id, q[0], 0, q[1], Math.sin(a), Math.cos(a)); } up.forEach((o, i) => { if (folk[i]) drawPuppet(R, folk[i], o.x, 0, o.z, Math.sin(o.yaw), Math.cos(o.yaw)); }); const z = 0.8 + 0.3 * Math.sin(t * 13) * Math.sin(t * 7.1); R.light(W2[0] - az * 1.6, 1.7, W2[1] + ax * 1.6, 15, 3.4 * z, 1.5 * z, 0.45 * z); }
      else for (const g of guns) if (g.body && t >= T.low) drawPuppet(R, g.body, g.foot[0], g.foot[1], g.foot[2], Math.sin(g.yaw), Math.cos(g.yaw));
      const g = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3); R.light(B[0], tall + 0.4, B[1], 34, 3.6 * g, 1.9 * g, 0.5 * g); flGlow(R, B[0], tall - 0.2, B[1], g, 1.1, [4, 2, 0.5]); flGlow(R, B[0], tall - 0.2, B[1], g, 3.2, [0.8, 0.38, 0.09]); if (rnd() < 0.3 && t < T.wreck) fx.smoke(B[0], tall + 0.6, B[1], 0.4, 0.12);
      const b = R.basis(); fx.draw(b.r, b.u); R.fx.hurt = R.fx.grey = R.fx.black = 0; R.end();
    },
  };
}

// ---------- the ship leaves ----------
// a low hill in the sea, made here because nothing else needs it
const flIsland = (): PropModel => {
  const N = 40, M = 9, W = 150, H = 26, raw = new ArrayBuffer((N + 1) * (M + 1) * 20), f = new Float32Array(raw), b = new Int8Array(raw), u = new Uint8Array(raw), i = new Uint16Array(N * M * 6), ht = (x: number, z: number): number => { const r = Math.hypot(x / W, z / (W * 0.42)), k = Math.max(0, 1 - r * r); return H * k * (0.55 + 0.25 * Math.sin(x * 0.037 + 1) + 0.13 * Math.sin(x * 0.09) + 0.1 * Math.cos(z * 0.11)) - 0.3; }; let m = 0;
  for (let j = 0; j <= M; j++) for (let k = 0; k <= N; k++) { const a = k / N * 6.28319, r = Math.pow(j / M, 0.8), x = Math.cos(a) * W * r, z = Math.sin(a) * W * 0.42 * r, y = ht(x, z), n = j * (N + 1) + k, nx = ht(x - 2, z) - ht(x + 2, z), nz = ht(x, z - 2) - ht(x, z + 2), l = Math.hypot(nx, 4, nz), o = n * 20, low = y < 2.2; f[n * 5] = x; f[n * 5 + 1] = y; f[n * 5 + 2] = z; b[o + 12] = nx / l * 127; b[o + 13] = 4 / l * 127; b[o + 14] = nz / l * 127; b[o + 15] = 127; u[o + 16] = low ? 112 : 66; u[o + 17] = low ? 102 : 82; u[o + 18] = low ? 84 : 58; u[o + 19] = 0; if (j < M && k < N) { i.set([n, n + 1, n + N + 1, n + 1, n + N + 2, n + N + 1], m); m += 6; } }
  return { size: [W * 2, H, W * 0.84], lods: [{ v: u, i }], meta: {} };
};
export function sailFilm(d: FilmDeps): Film {
  const { R, pack, w, scene, fx } = d, rnd = makeRng(d.seed ^ 0x5a11), berth = w.items.find(i => i.m === 'ship'), S = berth ? [berth.x, berth.z] : [161.2, 128], X = S[0], Z = S[1], quay = X - 4.4, skip = flSkip(scene), END = 25, SEA = 900, meta = flMeta(pack, 'ship'), tide = R.propId.water;
  if (skip) { skip.add('ship'); skip.add('gangway'); skip.add('scaffold'); } if (R.propId.fl_island === undefined) R.addProp('fl_island', flIsland()); const isle = R.propId.fl_island;
  const T = { start: 0, rail: 4.6, lines: 7.2, late: 9.8, turn: 15, sea: 20 }, funnel: V3 = Array.isArray(meta.funnel) ? meta.funnel as V3 : [0, 9.3, -12.9], deck: number = typeof meta.deck === 'number' ? meta.deck : Array.isArray(meta.deck) ? meta.deck[1] : 2.4;
  const ship: FlPose = { x: X, y: 0, z: Z, yaw: 0 }; let t = 0, last = -1, black = 1, eye: V3 = [X + 20, 5, Z], shotAt = 0;
  // the way of the ship: s metres along the quay, then round to the east into the morning
  const sail = (): void => { const go = (s: number): void => { const straight = 34, r = 58, a = clamp((s - straight) / r, 0, 1.25); ship.x = X + 1.2 * smooth(0, 14, s) + r * (1 - Math.cos(a)); ship.z = Z + Math.min(s, straight) + r * Math.sin(a); ship.yaw = a; const more = s - straight - 1.25 * r; if (more > 0) { ship.x += Math.sin(a) * more; ship.z += Math.cos(a) * more; } };
    if (t < T.turn) { const u = Math.max(0, t - 8.8); go(u * u * 0.6); } else if (t < T.sea) go(45 + (t - T.turn) * 7); else { ship.x = SEA + (t - T.sea) * 4.6; ship.z = SEA; ship.yaw = Math.PI / 2 - 0.16; } ship.y = t > 8.8 ? Math.sin(t * 1.1) * 0.07 : 0; };
  const folk = flFolk(d, 8), rails: number[][] = Array.isArray(meta.rail) && Array.isArray(meta.rail[0]) ? meta.rail : [[2.9, 5], [2.9, 3.4], [2.9, 1.2], [2.9, -0.6], [-2.9, 4.4], [-2.9, 2.6], [-2.9, 0.4], [-2.9, -1.2]].map(q => [q[0], deck, q[1]]); folk.forEach((p, i) => play(p, i % 4 === 1 ? 'wave' : i % 2 ? 'idle2' : 'idle'));
  // the infected that come too late. Past the office on both sides, then they spread along the edge of the quay
  const herd: { p: Puppet; x: number; z: number; zt: number; to: number; t0: number; v: number }[] = [], sick = flCast(pack, Object.keys(pack.chars).filter(n => /^common_/.test(n)), []); if (sick) for (let i = 0; i < 16; i++) { const z = i < 6 ? Z - 7.4 + i * 0.6 : Z + 8.6 + (i - 6) * 0.6, p = makePuppet(sick, R, i * 5 + 2); play(p, 'run'); p.t = rnd() * p.c.dur; herd.push({ p, x: quay - 18 - rnd() * 11, z, zt: Z - 9 + i * 1.45 + rnd() * 0.6, to: quay - 1.1 - rnd() * 1.6, t0: 8.4 + rnd() * 1.6, v: 5 + rnd() * 1.2 }); }
  const spotX = (h: { x: number; to: number; t0: number; v: number }): number => Math.min(h.to, h.x + Math.max(0, t - h.t0) * h.v), spotZ = (h: { z: number; zt: number }, x: number): number => lerp(h.z, h.zt, smooth(quay - 10, quay - 2.4, x));
  // more water where the map of the port has none
  const own: [number, number][] = []; if (tide !== undefined) { const has = w.items.filter(i => i.m === 'water'), x0 = has.length ? Math.min(...has.map(i => i.x)) : quay + 8.4, z0 = has.length ? has[0].z : Z; for (let j = -14; j <= 14; j++) for (let i = 0; i < 22; i++) { const x = x0 + i * 16, z = z0 + j * 16; if (!has.some(q => Math.abs(q.x - x) < 12 && Math.abs(q.z - z) < 12) && !w.items.some(q => q.h > 0.6 && q.m !== 'ship' && Math.abs(q.x - x) < 8 && Math.abs(q.z - z) < 8)) own.push([x, z]); } }
  const shots: FlShot[] = [
    { from: T.start, to: T.rail, free: true, cam: u => ({ eye: [X + 25 - u * 3, 4.6 + u * 0.8, Z + 23 - u * 5], at: [X, 4.4, Z - 2 + u], fov: 0.82 }) },
    { from: T.rail, to: T.lines, free: true, cam: u => ({ eye: [ship.x + 11 - u * 1.2, deck + 1.9, ship.z + 9 - u * 3], at: [ship.x + 1, deck + 0.9, ship.z + 1.2], fov: 0.74 }) },
    { from: T.lines, to: T.late, cam: u => ({ eye: [quay - 6.5, 2.3, Z + 12.4 - u], at: [quay + 1.2, 2.2 - u * 0.5, Z + 2.4], fov: 0.8 }) },
    { from: T.late, to: T.turn, cam: u => ({ eye: [quay - 9.5 + u * 1.2, 2.7 + u * 0.7, Z - 13.2 + u * 1.6], at: [quay + 3, 2.4, lerp(Z + 2, Z + 9, u)], fov: 0.92 }) },
    { from: T.turn, to: T.sea, free: true, cam: u => ({ eye: [X + 6 + u * 2, 6 + u * 4, Z + 16 + u * 6], at: [ship.x, 4, ship.z], fov: 0.74 }) },
    { from: T.sea, to: END, free: true, cam: u => ({ eye: [SEA - 44 - u * 3, 6.5 + u * 3, SEA + 17], at: [SEA + 60, 7, SEA - 6], fov: 0.72 }) },
  ];
  const lines: FlLine[] = [[0.7, 4.4, 'The engine turns over. After all these days the ship is alive.'], [4.8, 9.4, 'Cast off. Let go of the lines, the bow first.'], [10.1, 14.6, 'They reach the edge of the quay. This time they are too late.'], [15.3, 19.6, 'Behind us the coast goes quiet.'], [20.4, 24.6, 'There is a light on the islands, and somebody there answers the radio.']];
  const begun = (at: number): boolean => last < at && t >= at;
  const puff = (dt: number, k: number): void => { if (rnd() < dt * 22 * k) { const p = flAt(ship, funnel), v = rnd() * rnd(); fx.smoke(p[0] + (rnd() - 0.5) * 0.4 - v * 3.5, p[1] + v * 3.4, p[2] + (rnd() - 0.5) * 0.4 - v * 2.5, 0.5 + k * 0.25 + v * 0.8, 0.09 + v * 0.05); } };
  return {
    get caption(): string { return flLineAt(lines, t); }, get done(): boolean { return t >= END; }, get black(): number { return black; },
    tick(dt: number): void {
      if (t >= END) { d.loop('ship_loop', 0); return; } last = t || -1; t += dt; sail(); const q = shots.findIndex(s => t < s.to), n = q < 0 ? shots.length - 1 : q; if (n !== shotAt) { shotAt = n; fx.clear(); for (let i = 0; i < 60; i++) { puff(1 / 20, 1); fx.step(1 / 20, eye[0], eye[2]); } }
      if (begun(0.5)) d.sound('ship_start', X, 3, Z, 1); if (begun(1.6)) for (let i = 0; i < 14; i++) { const p = flAt(ship, funnel); fx.smoke(p[0] + (rnd() - 0.5), p[1] + rnd(), p[2] + (rnd() - 0.5), 1, 0.05); } if (begun(7.9)) { d.sound('place', quay, 1, Z + 12, 0.8); d.sound('ship_horn', X, 8, Z, 0.9); } if (begun(8.8)) d.sound('place', quay, 1, Z - 12, 0.8); if (begun(20.8)) d.sound('radio', eye[0], eye[1], eye[2], 0.7);
      d.loop('ship_loop', 0.75 * smooth(0.8, 2.5, t) * (1 - smooth(END - 2, END, t))); d.loop('wind', 0.45); d.loop('sea_loop', 0.5); d.loop('birds', t > T.turn ? 0.35 : 0); d.loop('crowdNear', smooth(8.6, 10.5, t) * (1 - smooth(14, 15.4, t)) * 0.8); if (t > 1.4) puff(dt, t < 4 ? 1.4 : 1);
      for (const h of herd) { play(h.p, spotX(h) >= h.to ? (h.p.look & 1 ? 'attack' : 'idle') : 'run'); advance(h.p, dt); } if (t > T.late && t < T.turn && herd.length && rnd() < dt * 2.4) { const h = herd[Math.floor(rnd() * herd.length)]; d.sound('growl', spotX(h), 1.5, h.z, 0.8); } for (const p of folk) advance(p, dt);
      black = Math.max(1 - smooth(0, 1.2, t), smooth(END - 1.6, END - 0.1, t)); fx.step(dt, eye[0], eye[2]);
    },
    draw(): void {
      const s = shots[shotAt], u = clamp((t - s.from) / (s.to - s.from), 0, 1), c = s.cam(u, t - s.from), sea = s.from === T.sea, env = envAt(30.2 + t * 0.011); eye = [c.eye[0], c.eye[1] + Math.sin(t * 0.9) * 0.05, c.eye[2]]; env.fogDensity *= sea ? 0.3 : 0.6;
      R.begin({ eye, at: c.at, fov: c.fov || 0.8, near: 0.1, far: sea ? 620 : 330 }, env, t, sea ? [ship.x, 0, ship.z] : [ship.x - 4, 0, ship.z], 44); if (!sea) scene.draw({ night: 0.4, time: t, power: new Set(), open: new Set(), day: 1, hour: 30, eye, far: 230 });
      if (tide !== undefined) { if (sea) for (let j = -16; j <= 16; j++) for (let i = -4; i < 38; i++) R.prop(tide, SEA + i * 16, 0, SEA + j * 16, 0, 1); else for (const q of own) R.prop(tide, q[0], 0, q[1], 0, 1); }
      const id = R.propId.ship; if (id !== undefined && (skip || t > 8.8)) R.prop(id, ship.x, ship.y, ship.z, Math.sin(ship.yaw), Math.cos(ship.yaw)); rails.slice(0, folk.length).forEach((q, i) => { const p = flAt(ship, q), a = ship.yaw + (q[0] > 0 ? Math.PI / 2 : -Math.PI / 2); drawPuppet(R, folk[i], p[0], p[1], p[2], Math.sin(a), Math.cos(a)); });
      const lamp = flAt(ship, [0, deck + 3.2, -2]); R.light(lamp[0], lamp[1], lamp[2], 12, 1.7, 1.1, 0.5); if (!sea) for (const h of herd) if (t > h.t0) { const x = spotX(h), dz = x < h.to ? (spotZ(h, x + 0.3) - spotZ(h, x)) / 0.3 : 0, n = Math.hypot(1, dz); drawPuppet(R, h.p, x, 0, spotZ(h, x), 1 / n, dz / n); }
      // the lines between ship and quay, until they fall
      if (t < 9.6) for (const [e, z, off] of [[1, 12, 7.8], [-1, -12, 8.7]]) { const k = clamp((t - off) / 0.7, 0, 1); if (k >= 1) continue; const a = flAt(ship, [-3.2, deck + 0.3, z]), b: V3 = [quay - 0.4, 0.5, Z + z + e * 2.2]; for (let i = 0; i < 130; i++) { const v = i / 129, y = lerp(a[1], b[1], v) - Math.sin(v * Math.PI) * (0.35 + k * 2.6); if (y > 0.02) R.particle(lerp(a[0], b[0], v), y, lerp(a[2], b[2], v), 0.035, 0.12, 0.10, 0.075, 6, 0, 1, 1, 0.5); } }
      // white water behind the screw and at the bow
      if (t > 8.8) { const k = smooth(8.8, 12, t); for (let i = 0; i < 110; i++) { const v = ((i * 0.618 + Math.sin(i * 78.2) * 0.2 + 1 + t * 0.32) % 1), side = Math.sin(i * 12.9), p = flAt(ship, [side * (0.8 + v * 4), 0.12, -16.5 - v * 26]); R.particle(p[0], p[1], p[2], 0.45 + v * 1.1, 0.6, 0.66, 0.67, 1, i, Math.min(1, v * 8) * (1 - v) * 0.22 * k, 1, i / 110); } for (let i = 0; i < 20; i++) { const v = (i * 0.618 + t * 0.5) % 1, e = i & 1 ? 1 : -1, p = flAt(ship, [e * (0.6 + v * 4.2), 0.15 + 0.3 * (1 - v), 15 - v * 13]); R.particle(p[0], p[1], p[2], 0.22 + v * 0.35, 0.65, 0.7, 0.7, 1, i, (1 - v) * 0.36 * k, 1, i / 20); } }
      if (sea) { const x = SEA + 330, z = SEA - 46; R.prop(isle, x, 0, z, Math.sin(1.2), Math.cos(1.2)); const g = 0.75 + 0.25 * Math.sin(t * 2.1), y = 24; flGlow(R, x - 50, y, z + 8, g, 1.7, [5, 2.9, 1]); flGlow(R, x - 50, y, z + 8, g, 6.5, [0.7, 0.36, 0.1]); }
      const b = R.basis(); fx.draw(b.r, b.u); R.fx.hurt = R.fx.grey = R.fx.black = 0; R.end();
    },
  };
}
