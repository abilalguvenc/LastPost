// Raiders: hostile survivors with guns. They fight by day, from cover to cover, against the player and the people around him.
import { angleDiff, clamp, lerp, vNorm } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, Renderer } from './render.ts';
import type { World } from './world.ts';
import type { Prey } from './swarm.ts';
import { BODY_R, STEP_UP } from './solid.ts';
import { advance, drawPuppet, ended, hold, play, raiderPuppet } from './puppet.ts';
import type { Puppet } from './puppet.ts';

// shot: only the picture of a bullet. infected and wound are not needed: with them the raiders shoot the infected that come close to them
export interface RaiderDeps {
  R: Renderer; pack: ModelPack; w: World; rnd: () => number; preys: () => Prey[]; hurt(key: number, damage: number, x: number, z: number): void; sound(name: string, x: number, y: number, z: number, loud?: number): void; shot(from: V3, to: V3, hit: boolean): void; noise(x: number, z: number, loud: number): void; say(text: string): void;
  infected?(x: number, z: number, range: number): { id: number; x: number; y: number; z: number } | null; wound?(id: number, damage: number, dx: number, dz: number): void;
}
export interface Raider extends Prey { id: number; hp: number; yaw: number; state: string }
export type Raiders = ReturnType<typeof createRaiders>;
type RaiderJob = 'gunner' | 'rusher' | 'leader';
// cx, cz = the place behind the cover, sx, sz = where he steps out to, low = he kneels there, bare = there was no cover, flank = how long somebody has looked at him there, adv = he goes closer and counts for the two who may
interface RaiderBody extends Raider {
  job: RaiderJob; pup: Puppet; px: number; py: number; pz: number; t: number; way: [number, number][]; cx: number; cz: number; sx: number; sz: number; low: boolean; bare: boolean; prey: number; seenT: Map<number, number>; met: Map<number, number>; aware: number; wake: number; look: number; bursts: number; mag: number; shotT: number; run: number; flank: number; adv: boolean; count: number; heard: number; lost: number; late: number; still: number; fell: string; tx: number; tz: number; tyaw: number; age: number; out: number; beast: number; hidden: number; bad: number; moving: number; fresh: boolean; shy: number;
}
export const RAIDER_KEY = 100000;
const RAIDER_STATES = ['guard', 'run', 'cover', 'kneel', 'step', 'aim', 'fire', 'back', 'reload', 'hurt', 'flee', 'dead', 'gone'], RAIDER_EYE = 1.42, RAIDER_SIGHT = 45, RAIDER_RAISE = 0.5, RAIDER_GONE = 60;
// what they carry: seconds between shots, shots in one go and the breath after it, balls, magazine, reload, how sure the hand is, how much every metre takes away, the farthest shot, how near they want to be
const RAIDER_GUNS: Record<RaiderJob, { gun: string; gap: number; run: number; rest: number; balls: number; mag: number; load: number; sure: number; drop: number; range: number; near: number }> = {
  gunner: { gun: 'rifle', gap: 0.13, run: 3, rest: 0.65, balls: 1, mag: 18, load: 2.3, sure: 0.48, drop: 0.0095, range: 60, near: 19 }, rusher: { gun: 'shotgun', gap: 1.05, run: 1, rest: 1.05, balls: 5, mag: 5, load: 2.8, sure: 0.72, drop: 0.027, range: 24, near: 7 }, leader: { gun: 'rifle', gap: 0.62, run: 1, rest: 0.62, balls: 1, mag: 8, load: 2.4, sure: 0.66, drop: 0.007, range: 70, near: 30 } };

export function createRaiders(D: RaiderDeps, at: [number, number][], level: number, guest: boolean) {
  const { w, rnd, R } = D, solid = w.fit(), list: RaiderBody[] = [], known = new Map<number, { x: number; y: number; z: number; t: number }>(), pace = new Map<number, { x: number; z: number; v: number }>(), SKILL = clamp(level, 1, 10) - 1; const bareAt = new Map<number, number>(), stay = new Map<number, number>();   // when somebody was last seen from head to foot, and for how long by now: who stands in the open gets hit more and more often
  let time = 0, alarm = false, running = false, shoutT = 0, planned = 0;
  // somebody who stands in something is put next to it
  const freeOf = (x: number, z: number): [number, number] => { for (let r = 0; r < 8; r += 0.5) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (X > 4 && Z > 4 && X < 252 && Z < 252 && solid.near(X, Z, 0) > BODY_R) return [X, Z]; } return [x, z]; };
  at.forEach((p, i) => {
    const id = i + 1, job: RaiderJob = i % 6 === 5 ? 'leader' : i % 3 === 1 ? 'rusher' : 'gunner', [x, z] = freeOf(p[0], p[1]), pup = raiderPuppet(D.pack, R, id); hold(pup, RAIDER_GUNS[job].gun);
    list.push({ id, key: RAIDER_KEY + id, x, y: 0, z, px: x, py: 0, pz: z, alive: true, down: false, you: false, pinnedBy: 0, hp: 150 + (id * 7 % 21), yaw: Math.atan2(128 - x, 128 - z) + (rnd() - 0.5), state: 'guard', job, pup, t: 0, way: [], cx: x, cz: z, sx: x, sz: z, low: false, bare: true, prey: 0, seenT: new Map(), met: new Map(), aware: 0, wake: -1, look: i * 0.05, bursts: 0, mag: RAIDER_GUNS[job].mag, shotT: 0, run: 0, flank: 0, adv: false, count: 0, heard: 0, lost: 0, late: 0, still: 0, fell: '', tx: x, tz: z, tyaw: 0, age: 0, out: 0, beast: 0, hidden: 0, bad: 0, moving: 0, fresh: true, shy: 0 });
  });
  const total = list.length, fights = (r: RaiderBody): boolean => r.alive && r.state !== 'flee', leftNow = (): number => { let n = 0; for (const r of list) if (fights(r)) n++; return n; };
  const targets = (): Prey[] => D.preys().filter(p => p.alive && !p.down && p.key < RAIDER_KEY), preyOf = (key: number): Prey | undefined => targets().find(p => p.key === key), flatTo = (r: { x: number; z: number }, p: { x: number; z: number }): number => Math.hypot(p.x - r.x, p.z - r.z);
  const eyes = (r: RaiderBody, p: Prey): boolean => w.sees(r.x, r.y + (r.state === 'kneel' ? 1.05 : 1.55), r.z, p.x, p.y + 1.45, p.z) || w.sees(r.x, r.y + (r.state === 'kneel' ? 1.05 : 1.55), r.z, p.x, p.y + 0.9, p.z);
  const headOf = (r: RaiderBody): number => r.y + (r.state === 'kneel' ? 0.93 : 1.62), set = (r: RaiderBody, state: string, t: number): void => { r.state = state; r.t = t; };
  const seeing = (r: RaiderBody, p: Prey): void => { if (w.sees(r.x, r.y + RAIDER_EYE, r.z, p.x, p.y + 0.45, p.z)) bareAt.set(p.key, time); r.seenT.set(p.key, time); known.set(p.key, { x: p.x, y: p.y, z: p.z, t: time }); };
  const shout = (r: RaiderBody): void => { shoutT = 5 + rnd() * 6; D.sound('raider_shout', r.x, r.y + 1.6, r.z, 1); };
  // one has noticed somebody and tells the others
  const rouse = (r: RaiderBody, late = 0.35): void => { if (r.wake < 0) r.wake = late; if (!alarm) { alarm = true; shout(r); D.noise(r.x, r.z, 25); D.say('Raiders. Get behind something solid.'); } for (const q of list) if (q !== r && q.alive && q.wake < 0) q.wake = 0.6 + Math.min(3, flatTo(r, q) * 0.05) + rnd() * 1.1; };

  // ---------- where to go ----------
  const hides = (px: number, py: number, pz: number, x: number, y: number, z: number): boolean => !w.sees(px, py + 1.5, pz, x, y, z);
  // a place next to the cover from which one can shoot at the target
  const stepOut = (r: RaiderBody, x: number, z: number, p: { x: number; y: number; z: number }): [number, number] | null => { const ok = (X: number, Z: number): boolean => w.sees(X, RAIDER_EYE, Z, p.x, p.y + 1.35, p.z); if (ok(x, z)) return [x, z]; const a0 = Math.atan2(p.x - x, p.z - z), s = r.id & 1 ? 1 : -1; for (const d of [0.6, 1, 1.5, 2]) for (const q of [1.57, -1.57, 1.05, -1.05, 2.1, -2.1]) { const X = x + Math.sin(a0 + q * s) * d, Z = z + Math.cos(a0 + q * s) * d; if (solid.near(X, Z, 0) > BODY_R && solid.open(x, z, X, Z, 0, 0.2) && ok(X, Z)) return [X, Z]; } return null; };
  const taken = (r: RaiderBody, x: number, z: number): boolean => { for (const q of list) if (q !== r && q.alive && (Math.hypot(q.cx - x, q.cz - z) < 1.7 || (q.state !== 'run' && Math.hypot(q.x - x, q.z - z) < 1.3))) return true; return false; };
  // looks for cover that is hidden from everybody they know of, not too near and not too far from the target, and plans the way there. wish = how far from the target he would like to be
  const plan = (r: RaiderBody, p: { x: number; y: number; z: number }, wish: number, reach: number): boolean => {
    planned++; const now = flatTo(r, p), got: [number, number, number][] = [], foes = [...known.values()].filter(k => time - k.t < 12 && k !== p); let ox = r.x, oz = r.z; if (now - wish > 8) { const k = Math.min(reach * 0.5, (now - wish) * 0.6) / now; ox += (p.x - r.x) * k; oz += (p.z - r.z) * k; }
    for (let j = Math.floor(oz - reach); j <= oz + reach; j++) for (let i = Math.floor(ox - reach); i <= ox + reach; i++) {
      if (i < 6 || j < 6 || i > 249 || j > 249 || Math.hypot(i + 0.5 - ox, j + 0.5 - oz) > reach) continue; for (let k = 0; k < 2; k++) { const x = i + 0.25 + rnd() * 0.5, z = j + 0.25 + rnd() * 0.5, g = solid.near(x, z, 0); if (g < BODY_R + 0.02 || g > 0.62 || !solid.touch || solid.touch.top < 0.9) continue; const d = Math.hypot(p.x - x, p.z - z), go = Math.hypot(r.x - x, r.z - z); if (d < 5 || (go < 2.2 && r.bursts >= 2)) continue; got.push([Math.abs(d - wish) * 1.1 + go * 0.45 + rnd() * 5, x, z]); break; }
    }
    got.sort((a, b) => a[0] - b[0]); let tries = 0, ways = 0;
    for (const [, x, z] of got) { if (++tries > 70 || ways > 3) break; if (taken(r, x, z) || !hides(p.x, p.y, p.z, x, 1, z)) continue; if (tries < 45 && foes.some(f => !hides(f.x, f.y, f.z, x, 1, z))) continue; const s = stepOut(r, x, z, p); if (!s && tries < 55) continue; ways++; const way = solid.route(r.x, r.z, x, z, 0.25, false, 9000); if (!way) continue; r.way = way; r.cx = x; r.cz = z; r.sx = s ? s[0] : x; r.sz = s ? s[1] : z; r.low = !hides(p.x, p.y, p.z, x, 1.5, z); r.bare = false; return true; }
    // nothing to hide behind: never stand still, run somewhere else and shoot from there
    for (let k = 0; k < 14; k++) { const a = rnd() * 6.283, d = 4 + rnd() * 5, x = r.x + Math.sin(a) * d, z = r.z + Math.cos(a) * d, q = Math.hypot(p.x - x, p.z - z); if (x < 6 || z < 6 || x > 249 || z > 249 || q < 6 || (q > now + 3 && now > wish) || solid.near(x, z, 0) < 0.35 || taken(r, x, z)) continue; const way = solid.route(r.x, r.z, x, z, 0.25, false, 4000); if (!way) continue; r.way = way; r.cx = r.sx = x; r.cz = r.sz = z; r.low = false; r.bare = true; return true; } return false;
  };
  // the one he thinks about: near, seen just now, and not always somebody else
  const choose = (r: RaiderBody): { key: number; x: number; y: number; z: number; t: number } | null => { let best = null, bd = 1e9; const live = targets(); for (const p of live) { const k = known.get(p.key); if (!k) continue; const d = flatTo(r, k) + Math.min(30, (time - k.t) * 2) - (r.prey === p.key ? 5 : 0) - ((stay.get(p.key) ?? 0) > 1.8 ? 16 : 0) - (time - (r.seenT.get(p.key) ?? -99) < 1 ? 12 : 0); if (d < bd) { bd = d; best = { key: p.key, x: k.x, y: k.y, z: k.z, t: k.t }; } } if (!best && alarm && live.length) { const p = live.sort((a, b) => flatTo(r, a) - flatTo(r, b))[0]; best = { key: p.key, x: p.x, y: p.y, z: p.z, t: time - 9 }; } if (best) r.prey = best.key; return best; };
  // does somebody stand in the open for everyone to see?
  const simple = (): boolean => { for (const [k, v] of stay) if (v > 1.8 && time - (known.get(k)?.t ?? -9) < 1) return true; return false; };
  const busyNow = (): number => { let n = 0; for (const q of list) if (q.alive && (q.state === 'step' || q.state === 'aim' || q.state === 'fire')) n++; return n; };
  const movers = (): number => { let n = 0; for (const r of list) if (r.alive && r.state === 'run' && r.adv) n++; return n; };
  // on to another place. close = nearer to them
  const relocate = (r: RaiderBody, close: boolean): void => {
    const p = choose(r); if (!p) { set(r, 'cover', 1); return; } const G = RAIDER_GUNS[r.job], d = flatTo(r, p), stale = time - p.t; r.adv = false; if (close || stale > 7) { if (movers() < 2) r.adv = true; else if (!r.bare) { r.bursts = 0; set(r, r.low ? 'kneel' : 'cover', 0.8 + rnd()); return; } }
    const wish = r.adv ? Math.max(stale > 7 ? 6 : G.near, d - (r.job === 'rusher' ? 11 : 8)) : clamp(d, G.near * 0.75, G.near * 1.5); if (plan(r, p, wish, r.adv ? 15 : 13)) { r.bursts = 0; r.flank = 0; r.late = 0; r.still = 0; set(r, 'run', 0); if (r.adv && rnd() < 0.3 && shoutT <= 0) shout(r); } else { r.adv = false; r.bad++; r.bursts = 0; set(r, r.low ? 'kneel' : 'cover', 0.7 + rnd() * 0.6); }
  };
  const turn = (r: RaiderBody, x: number, z: number, dt: number, rate = 9): void => { r.yaw += angleDiff(Math.atan2(x - r.x, z - r.z), r.yaw) * Math.min(1, dt * rate); };
  // along the way like the people of the player. True = there
  const walk = (r: RaiderBody, dt: number, speed: number): boolean => { for (;;) { if (!r.way.length) return true; const [x, z] = r.way[0], dx = x - r.x, dz = z - r.z, l = Math.hypot(dx, dz); if (l < 0.12 || (r.way.length > 1 && l < 0.45 && solid.open(r.x, r.z, r.way[1][0], r.way[1][1], 0, 0.22))) { r.way.shift(); continue; } const st = Math.min(l, speed * dt), X = r.x + dx / l * st, Z = r.z + dz / l * st; if (solid.near(X, Z, 0) < 0.08 && solid.near(X, Z, 0) < solid.near(r.x, r.z, 0)) { r.way = []; r.late = 9; return false; } r.x = X; r.z = Z; if (r.state === 'run' || r.state === 'flee') r.yaw += angleDiff(Math.atan2(dx, dz), r.yaw) * Math.min(1, dt * 11); return false; } };
  const creep = (r: RaiderBody, x: number, z: number, dt: number, speed: number): boolean => { const l = Math.hypot(x - r.x, z - r.z), st = Math.min(l, speed * dt); if (l < 0.08) return true; const X = r.x + (x - r.x) / l * st, Z = r.z + (z - r.z) / l * st; if (solid.near(X, Z, 0) < 0.12 && solid.near(X, Z, 0) < solid.near(r.x, r.z, 0)) return true; r.x = X; r.z = Z; return false; };

  // ---------- shooting ----------
  const muzzle = (r: RaiderBody): V3 => { const s = Math.sin(r.yaw), c = Math.cos(r.yaw), far = Math.max(0.05, Math.min(0.75, w.ray(r.x, r.y + RAIDER_EYE, r.z, s, 0, c, 0.8).t - 0.05)); return [r.x + s * far, r.y + RAIDER_EYE, r.z + c * far]; };
  const crowdOn = (key: number, not: RaiderBody): number => { let n = 0; for (const q of list) if (q !== not && q.alive && q.prey === key && (q.state === 'step' || q.state === 'aim' || q.state === 'fire')) n++; return n; };
  const wide = (o: V3, a: V3, off: number): { to: V3; d: V3; hit: string } => { const s = rnd() < 0.5 ? -1 : 1, l = Math.hypot(a[0] - o[0], a[2] - o[2]) || 1, q = off * s, d = vNorm([a[0] - o[0] - (a[2] - o[2]) / l * q, a[1] - o[1] + (rnd() - 0.35) * off * 0.8, a[2] - o[2] + (a[0] - o[0]) / l * q]), t = w.ray(o[0], o[1], o[2], d[0], d[1], d[2], 90); return { to: [t.x, t.y, t.z], d, hit: t.kind }; };
  const bang = (r: RaiderBody, o: V3): void => { r.count = (r.count + 1) % 1000; play(r.pup, 'shoot', true); D.sound(RAIDER_GUNS[r.job].gun, o[0], o[1], o[2], r.job === 'rusher' ? 0.9 : 0.7); };
  const passes = (o: V3, e: { to: V3; hit: string }, p: { x: number; y: number; z: number }): void => { const far = Math.hypot(p.x - o[0], p.z - o[2]), l = Math.hypot(e.to[0] - o[0], e.to[2] - o[2]); if (l > far - 2 && rnd() < 0.55) D.sound('bullet_crack', p.x, p.y + 1.6, p.z, 0.6); else if (e.hit === 'town' || e.hit === 'struct') { if (rnd() < 0.35) D.sound('ricochet', e.to[0], e.to[1], e.to[2], 0.6); } };
  // One pull of the trigger. The chance falls with the way, with the speed of the target and with what covers it. A bullet really has to have a free line
  const shoot = (r: RaiderBody, p: Prey): void => {
    const G = RAIDER_GUNS[r.job], o = muzzle(r), d = flatTo(r, p), v = pace.get(p.key)?.v ?? 0, parts: [number, number][] = [[1.12, 0.62], [0.55, 0.22], [1.58, 0.16]]; let open = 0; const free = parts.filter(q => { const ok = w.sees(o[0], o[1], o[2], p.x, p.y + q[0], p.z); if (ok) open += q[1]; return ok; });
    if (!r.met.has(p.key)) r.met.set(p.key, r.count); const first = (r.count - r.met.get(p.key)! + 1000) % 1000 < G.run; let hit = (G.sure + SKILL * 0.01 - d * G.drop) / (1 + v * 0.13) * Math.pow(open, 0.75) * (first && (stay.get(p.key) ?? 0) < 2.5 ? 0.25 : 1) * (1 + 0.85 * Math.max(0, (stay.get(p.key) ?? 0) - 1)); hit = free.length ? clamp(hit, 0.03, 0.9) : 0;
    r.mag--; bang(r, o); D.noise(o[0], o[2], 34); let hits = 0; const whole = G.balls > 1 && rnd() < hit; for (let k = 0; k < G.balls; k++) {
      const good = G.balls > 1 ? whole && rnd() < clamp(1.05 - d * 0.035, 0.15, 0.95) : rnd() < hit; if (good) { let pick = free[0]; if (rnd() < 0.3) pick = free[Math.floor(rnd() * free.length)]; hits += 5 + Math.floor(rnd() * 5) - (G.balls > 1 ? 1 : 0); D.shot(o, [p.x + (rnd() - 0.5) * 0.2, p.y + pick[0], p.z + (rnd() - 0.5) * 0.2], true); } else { const e = wide(o, [p.x, p.y + 1.25, p.z], G.balls > 1 ? 0.4 + rnd() * 1.3 : 0.42 + rnd() * (first ? 1.3 : 0.7)); D.shot(o, e.to, false); if (!k) passes(o, e, p); }
    } if (hits) D.hurt(p.key, G.balls > 1 ? Math.max(5, hits) : hits, r.x, r.z);
  };
  // infected that come close go first
  const beastNear = (r: RaiderBody): boolean => { if (!D.infected || !D.wound) return false; const b = D.infected(r.x, r.z, 9); return !!b && w.sees(r.x, r.y + RAIDER_EYE, r.z, b.x, b.y + 1.1, b.z); };
  const beastShot = (r: RaiderBody, dt: number): void => { const b = D.infected!(r.x, r.z, 11); if (!b || r.mag <= 0) { r.beast = 0; r.state = 'back'; return; } turn(r, b.x, b.z, dt, 14); r.shotT -= dt; if (r.shotT > 0 || Math.abs(angleDiff(Math.atan2(b.x - r.x, b.z - r.z), r.yaw)) > 0.25) return; const o = muzzle(r), good = rnd() < 0.7; r.mag--; r.shotT = r.job === 'rusher' ? 0.9 : 0.3; bang(r, o); D.noise(o[0], o[2], 34); const e: V3 = [b.x, b.y + 1.2, b.z]; D.shot(o, good ? e : wide(o, e, 0.6).to, good); if (good) { const l = flatTo(r, b) || 1; D.wound!(b.id, r.job === 'rusher' ? 90 : 38, (b.x - r.x) / l, (b.z - r.z) / l); } };

  // ---------- the end of it ----------
  const falls = (r: RaiderBody, dx: number, dz: number): void => { r.alive = false; r.hp = 0; r.way = []; r.adv = false; r.pinnedBy = 0; r.fell = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw) < 0 ? 'dieBack' : 'die'; set(r, 'dead', 0); play(r.pup, r.fell, true); D.sound('raider_hurt', r.x, r.y + 1.3, r.z, 1); if (!running && leftNow() && list.filter(q => !q.alive).length >= Math.ceil(total * 0.6 - 1e-6)) { D.say('The rest of the raiders are running away.'); rout(); } };
  // from now on they only run
  const rout = (): void => { const f = list.find(fights); if (guest || !f) return; running = true; D.sound('raider_flee', f.x, f.y + 1.6, f.z, 1.2); let k = 0; for (const q of list) if (fights(q)) { q.way = []; q.adv = false; q.out = 0.1 + 0.25 * k++; set(q, 'flee', 0); } };
  // away from everybody, first in one go, and if there is no such way, in short ones
  const escape = (r: RaiderBody): void => {
    const l = D.preys().filter(p => p.alive && p.key < RAIDER_KEY); let ax = 0, az = 0; for (const p of l) { ax += p.x / l.length; az += p.z / l.length; } const a0 = l.length ? Math.atan2(r.x - ax, r.z - az) : r.yaw, room = (x: number, z: number): number => l.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.z - z)), 99);
    if (r.lost < 3) { const q = [0, 0.5, -0.5][r.lost++], a = a0 + q, d = 66, [x, z] = freeOf(clamp(r.x + Math.sin(a) * d, 8, 247), clamp(r.z + Math.cos(a) * d, 8, 247)), way = solid.route(r.x, r.z, x, z, 2.5, true, 45000); if (way && way.length) { r.way = way; return; } }
    let best: [number, number] | null = null, bs = -1e9; for (let k = 0; k < 16; k++) { const a = a0 + k * 0.3927, d = 8 + rnd() * 9, x = clamp(r.x + Math.sin(a) * d, 7, 248), z = clamp(r.z + Math.cos(a) * d, 7, 248), s = room(x, z) + rnd() * 9; if (s > bs && solid.near(x, z, 0) > 0.35) { bs = s; best = [x, z]; } } const way = best && solid.route(r.x, r.z, best[0], best[1], 0.6, false, 9000); if (way) r.way = way; else r.out = 0.4;
  };
  const flees = (r: RaiderBody, dt: number): void => { r.t += dt; r.out -= dt; if (!r.way.length && r.out <= 0) escape(r); if (r.way.length) walk(r, dt, 5); const l = D.preys().filter(p => p.alive && p.key < RAIDER_KEY), d = l.reduce((m, p) => Math.min(m, flatTo(r, p)), 999), rim = r.x < 12 || r.z < 12 || r.x > 244 || r.z > 244, seen = r.t > 6 && d < RAIDER_GONE && l.some(p => w.sees(p.x, p.y + 1.5, p.z, r.x, r.y + 1.3, r.z)); r.hidden = seen ? 0 : r.hidden + dt; if (d > RAIDER_GONE || (rim && d > 25) || (r.t > 12 && r.hidden > 3) || r.t > 60) { r.alive = false; set(r, 'gone', 0); } };

  // ---------- one step of one raider ----------
  const looks = (r: RaiderBody): void => {
    for (const p of targets()) { const d = flatTo(r, p); if (d > (alarm ? 70 : RAIDER_SIGHT)) continue; const front = Math.abs(angleDiff(Math.atan2(p.x - r.x, p.z - r.z), r.yaw)); if (r.wake < 0 && front > 1.35 && d > 9) continue; if (!eyes(r, p)) continue; if (r.wake < 0) { r.aware += 0.2 * (d < 12 ? 4 : d < 25 ? 1.8 : 0.9); if (r.aware < 1) continue; rouse(r); } seeing(r, p); }
  };
  const step = (r: RaiderBody, dt: number): void => {
    r.px = r.x; r.py = r.y; r.pz = r.z; if (!r.alive) return; if ((r.look -= dt) <= 0) { r.look = 0.2; looks(r); if (r.state !== 'flee' && r.state !== 'hurt' && !r.beast && r.mag > 0 && beastNear(r)) { r.beast = 1; r.adv = false; r.way = []; r.shotT = 0.25; set(r, 'fire', 0); } }
    const G = RAIDER_GUNS[r.job], fl = w.floorOf(r.x, r.z, r.y + STEP_UP + 0.02); r.y += clamp(fl - r.y, -6 * dt, 3 * dt);
    if (r.pinnedBy) { if ((r.out += dt) > 3) { r.pinnedBy = 0; r.out = 0; } return; }
    if (r.state === 'flee') { flees(r, dt); return; } if (r.beast) { beastShot(r, dt); return; }
    if (r.wake > 0) r.wake = Math.max(0, r.wake - dt); if (r.state === 'guard') { r.t += dt; if (r.wake === 0) { const c = choose(r); if (c && solid.near(r.x, r.z, 0) < 0.8 && hides(c.x, c.y, c.z, r.x, 1, r.z) && stepOut(r, r.x, r.z, c)) { r.cx = r.x; r.cz = r.z; r.bare = false; r.low = !hides(c.x, c.y, c.z, r.x, 1.5, r.z); set(r, r.low ? 'kneel' : 'cover', 0.4 + rnd() * 2.2); } else relocate(r, r.job === 'rusher'); } else if (r.wake < 0) r.yaw += Math.sin(time * 0.5 + r.id * 2) * dt * 0.18; return; }
    r.t -= dt; const p = preyOf(r.prey), k = known.get(r.prey), fresh = !!p && time - (r.seenT.get(r.prey) ?? -99) < 0.45;
    if (r.state === 'run') { r.late += dt; if (r.mag <= 0 && r.late > 1.5) { r.mag = G.mag; r.heard = 0; D.sound('magIn', r.x, r.y + 1.2, r.z, 0.6); } const near = p && r.adv && r.job === 'rusher' && fresh && flatTo(r, p) < 6; if (near) { r.way = []; r.adv = false; r.bare = true; r.cx = r.sx = r.x; r.cz = r.sz = r.z; set(r, 'aim', RAIDER_RAISE); return; } if (walk(r, dt, r.job === 'rusher' ? 5 : 4.6)) { r.adv = false; r.flank = 0; if (r.bare) set(r, r.mag > 0 ? 'aim' : 'reload', RAIDER_RAISE); else set(r, r.low ? 'kneel' : 'cover', 1 + rnd() * 1.8 + r.shy); r.shy = 0; } else if (r.late > 9) { r.late = 0; r.adv = false; relocate(r, false); } return; }
    if (r.state === 'cover' || r.state === 'kneel' || r.state === 'reload') {
      if (k) turn(r, k.x, k.z, dt, 6); if (r.fresh && r.state !== 'cover' && r.mag <= 0) r.fresh = false; if (r.mag <= 0 && r.state !== 'reload' && !r.heard) { r.heard = 1; D.sound('magOut', r.x, r.y + 1.2, r.z, 0.6); if (!r.low) set(r, 'reload', G.load); else r.t = G.load; } if (r.heard && r.t <= 0) { r.heard = 0; r.mag = G.mag; D.sound('magIn', r.x, r.y + 1.2, r.z, 0.6); set(r, r.low ? 'kneel' : 'cover', 0.2); }
      // somebody has come around the corner
      if (r.heard === 0 && !r.bare && (r.age -= dt) <= 0) { r.age = 0.2; let bad: Prey | null = null; for (const q of targets()) if (flatTo(r, q) < 62 && w.sees(q.x, q.y + 1.5, q.z, r.x, r.y + (r.low ? 0.9 : 1.15), r.z)) bad = q; r.flank = bad ? r.flank + 0.2 : 0; if (bad && r.flank > 0.35) { r.flank = 0; seeing(r, bad); if (flatTo(r, bad) < 14 && r.mag > 1 && r.bursts < 2) { r.prey = bad.key; r.sx = r.x; r.sz = r.z; set(r, 'aim', RAIDER_RAISE); } else { r.bursts = 2; relocate(r, false); } return; } }
      const easy = simple(); if (r.t > (easy && r.mag > 0 && !r.heard ? 1.6 : 0)) return; const c = choose(r); if (!c) { r.t = 1; return; } const d = flatTo(r, c), old = time - c.t; const enough = easy && old < 1 && r.job !== 'rusher' ? 4 : 2;
      if ((r.bare && !r.heard) || old > 7 || r.bursts >= enough || (r.bursts > 0 && r.job === 'rusher' && d > 11) || d > G.range) { const want = old > 7 || d > G.range || (r.job === 'rusher' ? d > 9 : r.job === 'gunner' ? d > G.near + 5 || rnd() < 0.35 : false); relocate(r, want); return; }
      if (busyNow() >= 4 + (level >> 2) + (easy ? 1 : 0) || crowdOn(c.key, r) >= 3 + (level > 5 ? 1 : 0) + ((stay.get(c.key) ?? 0) > 1.8 ? 2 : 0)) { r.t = 0.25 + rnd() * 0.3; return; } const s = stepOut(r, r.x, r.z, c); if (!s) { r.bursts++; r.t = 0.5; return; } r.sx = s[0]; r.sz = s[1]; set(r, 'step', 1.6); return;
    }
    if (r.state === 'step') { if (k) turn(r, k.x, k.z, dt, 9); if (creep(r, r.sx, r.sz, dt, 2.3) || r.t <= 0) set(r, 'aim', RAIDER_RAISE); return; }
    if (r.state === 'aim') { if (k) turn(r, (p && fresh ? p : k).x, (p && fresh ? p : k).z, dt, 11); if (r.t > 0) return; if (!fresh) { const q = targets().find(o => time - (r.seenT.get(o.key) ?? -99) < 0.3); if (q) { r.prey = q.key; r.t = 0.3; return; } if (!k || time - k.t > 2.5) { r.bursts++; set(r, 'back', 1.5); return; } } r.run = 0; r.shotT = 0; r.lost = 0; set(r, 'fire', 1 + rnd() * 1.5); return; }
    if (r.state === 'fire') {
      r.shotT -= dt; const goal = p && fresh ? p : k; if (goal) turn(r, goal.x, goal.z, dt, 10); r.lost = fresh ? 0 : r.lost + dt; if ((r.t <= 0 && r.run === 0) || r.mag <= 0 || !p || r.lost > 0.7) { r.bursts++; r.lost = 0; if (r.bare) { relocate(r, r.job === 'rusher'); } else set(r, 'back', 1.6); return; }
      if (r.shotT <= 0 && goal && Math.abs(angleDiff(Math.atan2(goal.x - r.x, goal.z - r.z), r.yaw)) < 0.2) { shoot(r, p); r.run++; if (r.run >= G.run) { r.run = 0; r.shotT = G.rest * (0.85 + rnd() * 0.4); } else r.shotT = G.gap; } return;
    }
    if (r.state === 'back') { if (k) turn(r, k.x, k.z, dt, 6); if (Math.hypot(r.cx - r.x, r.cz - r.z) > 3) { relocate(r, false); return; } if (creep(r, r.cx, r.cz, dt, 2.8) || r.t <= 0) set(r, r.low ? 'kneel' : 'cover', ((stay.get(r.prey) ?? 0) > 1.8 ? 0.2 : 4.3) + rnd() * ((stay.get(r.prey) ?? 0) > 1.8 ? 0.6 : 3.4) + r.shy); r.shy = 0; return; }
    if (r.state === 'hurt') { if (r.t <= 0) { if (r.heard) { r.heard = 0; } if (r.way.length) set(r, 'run', 0); else if (r.bare) relocate(r, false); else set(r, 'back', 1.6); } return; }
  };

  // ---------- the figures ----------
  const dressed = (r: RaiderBody, dt: number): void => {
    const p = r.pup, v = Math.hypot(r.x - r.px, r.z - r.pz) / Math.max(dt, 1e-4); r.moving = lerp(r.moving, v, Math.min(1, dt * 12)); p.rate = 1; if (r.state === 'gone') return;
    if (r.state === 'dead') { if (!r.fell) r.fell = 'dieBack'; play(p, r.fell); } else if (r.pinnedBy) play(p, 'pinned'); else if (r.state === 'run' || r.state === 'flee') { play(p, r.moving > 0.5 ? 'run' : 'aimDown'); p.rate = clamp(r.moving / 4.4, 0.7, 1.3); } else if (r.state === 'kneel') play(p, p.clips.crouch ? 'crouch' : 'revive'); else if (r.state === 'reload') play(p, 'reload'); else if (r.state === 'hurt') play(p, 'hurt'); else if (r.state === 'fire' && p.clip === 'shoot' && !ended(p)) { /* the shot is still to be seen */ } else if (r.state === 'step' || r.state === 'back') play(p, r.moving > 0.4 ? 'aimWalk' : 'aim'); else if (r.state === 'aim' || r.state === 'fire') play(p, 'aim'); else if (r.state === 'cover') play(p, 'aimDown'); else play(p, r.id % 2 ? 'idle' : 'aimDown'); advance(p, dt);
  };
  // the other computer: between the numbers of the host the figures go on smoothly
  const mirror = (r: RaiderBody, dt: number): void => { r.px = r.x; r.py = r.y; r.pz = r.z; r.age += dt; if (r.state === 'gone') return; const dx = r.tx - r.x, dz = r.tz - r.z, l = Math.hypot(dx, dz); if (l > 4) { r.x = r.px = r.tx; r.z = r.pz = r.tz; } else { const q = 1 - Math.exp(-dt * 11); r.x += dx * q; r.z += dz * q; } r.yaw += angleDiff(r.tyaw, r.yaw) * Math.min(1, dt * 12); };
  // a shot that the host has fired is drawn here. Whether it hit comes from the host as well, through the health of the target
  const echo = (r: RaiderBody): void => { const p = D.preys().find(q => q.key === r.prey), o = muzzle(r), a: V3 = p ? [p.x, p.y + 1.25, p.z] : [r.x + Math.sin(r.yaw) * 30, r.y + 1.2, r.z + Math.cos(r.yaw) * 30], n = RAIDER_GUNS[r.job].balls; play(r.pup, 'shoot', true); D.sound(RAIDER_GUNS[r.job].gun, o[0], o[1], o[2], r.job === 'rusher' ? 0.9 : 0.7); for (let k = 0; k < n; k++) { const e = wide(o, a, 0.3 + rnd() * 0.8); D.shot(o, e.to, false); if (!k && p) passes(o, e, p); } };

  const tick = (dt: number): void => {
    time += dt; shoutT -= dt; if (guest) { for (const r of list) { mirror(r, dt); dressed(r, dt); } return; }
    for (const p of D.preys()) { const q = pace.get(p.key); if (!q) pace.set(p.key, { x: p.x, z: p.z, v: 0 }); else { const v = Math.min(8, Math.hypot(p.x - q.x, p.z - q.z) / Math.max(dt, 1e-4)); q.v += (v - q.v) * Math.min(1, dt * 5); q.x = p.x; q.z = p.z; stay.set(p.key, clamp((stay.get(p.key) ?? 0) + (time - (bareAt.get(p.key) ?? -9) < 0.4 ? (q.v < 1.5 ? dt : dt * 0.3) : -dt * 2), 0, 5)); } if (!p.alive || p.down) known.delete(p.key); }
    for (const r of list) step(r, dt); if (alarm && !running && shoutT <= 0) { const l = list.filter(r => fights(r) && r.state !== 'guard'); if (l.length) shout(l[Math.floor(rnd() * l.length)]); } for (const r of list) dressed(r, dt);
  };
  // al = how far the picture is between the last two steps, from 0 to 1
  const draw = (al = 1): void => { for (const r of list) if (r.state !== 'gone') drawPuppet(R, r.pup, lerp(r.px, r.x, al), lerp(r.py, r.y, al), lerp(r.pz, r.z, al), Math.sin(r.yaw), Math.cos(r.yaw)); };
  // the first living raider a line meets. Walls are not asked: compare t with what world.ray says
  const cast = (o: V3, d: V3, range: number): { id: number; t: number; head: boolean } | null => {
    let best: { id: number; t: number; head: boolean } | null = null, bt = range; const a = d[0] * d[0] + d[2] * d[2];
    for (const r of list) { if (!r.alive) continue; const ex = o[0] - r.x, ez = o[2] - r.z, hy = headOf(r), ey = o[1] - hy, b = ex * d[0] + ey * d[1] + ez * d[2], c = ex * ex + ey * ey + ez * ez - 0.0256, q = b * b - c; if (q > 0) { const t = Math.max(0, -b - Math.sqrt(q)); if (b < 0 && t < bt) { bt = t; best = { id: r.id, t, head: true }; } }
      const B = ex * d[0] + ez * d[2], C = ex * ex + ez * ez - 0.073; let t0 = 0, t1 = range; if (a > 1e-8) { const Q = B * B - a * C; if (Q < 0) continue; const s = Math.sqrt(Q); t0 = (-B - s) / a; t1 = (-B + s) / a; } else if (C > 0) continue; if (t1 < 0) continue; if (t0 < 0) t0 = 0; const top = hy - 0.14; let in0 = t0, in1 = t1; if (Math.abs(d[1]) > 1e-8) { const u = (r.y - o[1]) / d[1], v = (top - o[1]) / d[1]; in0 = Math.max(in0, Math.min(u, v)); in1 = Math.min(in1, Math.max(u, v)); } else if (o[1] < r.y || o[1] > top) continue; if (in0 <= in1 && in0 < bt) { bt = in0; best = { id: r.id, t: in0, head: false }; } } return best;
  };
  // dx, dz = where the bullet flies. True = he died from it
  const hurt = (id: number, damage: number, dx: number, dz: number, head: boolean): boolean => {
    const r = list[id - 1]; if (!r || !r.alive || guest) return false; r.hp -= head ? 999 : damage; if (r.wake < 0 || !alarm) { let best: Prey | null = null, bs = -9; const l = Math.hypot(dx, dz) || 1; for (const p of targets()) { const d = flatTo(r, p) || 1, s = -((p.x - r.x) * dx + (p.z - r.z) * dz) / d / l - d * 0.004; if (s > bs) { bs = s; best = p; } } if (best) known.set(best.key, { x: best.x, y: best.y, z: best.z, t: time }); r.wake = -1; rouse(r, 0.1); }
    if (r.hp <= 0) { falls(r, dx, dz); return true; } if (rnd() < 0.6) D.sound('raider_hurt', r.x, r.y + 1.4, r.z, 0.8); if (r.state !== 'flee' && time > r.still && damage >= 8) { r.still = time + 1.1; r.shy = 1.5 + rnd() * 1.5; r.beast = 0; r.adv = false; if (r.state !== 'guard' && r.state !== 'kneel') set(r, 'hurt', 0.38); } return false;
  };
  // an explosion. Gives how many died from it
  const blast = (x: number, z: number, radius: number, damage: number): number => { let n = 0; for (const r of [...list]) { if (!r.alive) continue; const dx = r.x - x, dz = r.z - z, d = Math.hypot(dx, dz); if (d > radius) continue; const k = (1 - d / radius * 0.75) * (w.sees(x, 0.9, z, r.x, r.y + 1, r.z) ? 1 : 0.35), l = d || 1; if (hurt(r.id, damage * k, dx / l, dz / l, false)) n++; } return n; };
  // y = the height of the eyes of whoever asks
  const near = (x: number, y: number, z: number, range: number): Raider | null => { let best: Raider | null = null, bd = range; for (const r of list) { if (!r.alive) continue; const d = Math.hypot(r.x - x, r.z - z); if (d < bd && (w.sees(x, y, z, r.x, headOf(r) - 0.05, r.z) || w.sees(x, y, z, r.x, headOf(r) - 0.5, r.z))) { bd = d; best = r; } } return best; };
  // nine numbers for everyone: id, x, y, z, yaw, state, health, shots, target
  const write = (): number[] => { const out: number[] = [], c = (v: number): number => Math.round(v * 100) / 100; for (const r of list) out.push(r.id, c(r.x), c(r.y), c(r.z), c(angleDiff(r.yaw, 0)), RAIDER_STATES.indexOf(r.state), Math.max(0, Math.ceil(r.hp)), r.count, r.prey); return out; };
  const read = (l: number[]): void => { for (let i = 0; i + 8 < l.length; i += 9) { const r = list[l[i] - 1]; if (!r) continue; r.tx = l[i + 1]; r.y = l[i + 2]; r.tz = l[i + 3]; r.tyaw = l[i + 4]; const s = RAIDER_STATES[l[i + 5]] || 'guard', was = r.state; r.state = s; r.hp = l[i + 6]; r.prey = l[i + 8]; if (r.fresh) { r.x = r.px = r.tx; r.z = r.pz = r.tz; r.yaw = r.tyaw; r.count = l[i + 7]; r.fresh = false; } r.alive = s !== 'dead' && s !== 'gone'; if (s === 'dead' && was !== 'dead') r.fell = r.id & 1 ? 'die' : 'dieBack'; if (s === 'hurt' && was !== 'hurt') play(r.pup, 'hurt', true); let n = (l[i + 7] - r.count + 1000) % 1000; r.count = l[i + 7]; if (n > 3) n = 1; for (let k = 0; k < n; k++) echo(r); r.age = 0; } };
  return { list: list as Raider[], tick, draw, cast, hurt, blast, near, write, read, rout, get left(): number { return leftNow(); }, get beaten(): boolean { return !leftNow(); }, get plans(): number { return planned; }, hear(x: number, z: number, loud: number): void { if (guest || alarm) return; for (const r of list) if (r.alive && Math.hypot(r.x - x, r.z - z) < loud) { for (const p of targets()) if (Math.hypot(p.x - x, p.z - z) < 6) known.set(p.key, { x: p.x, y: p.y, z: p.z, t: time }); rouse(r, 0.5); return; } } };
}
