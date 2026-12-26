// The film at the very start of act 1: the army leaves, the lights go out, and a voice on the radio asks for ten nights.
import { clamp, lerp, makeRng, smooth } from './math.ts';
import type { V3 } from './math.ts';
import { MID } from './world.ts';
import { FIRE } from './scene.ts';
import { envAt } from './sky.ts';
import { advance, drawPuppet, hold, makePuppet, play } from './puppet.ts';
import type { Puppet } from './puppet.ts';
import type { Struct } from './types.ts';
import { flAt, flCast, flFolk, flGlow, flHeli, flLift, flLineAt, flSkip } from './flight.ts';
import type { Film, FilmDeps, FlLine, FlShot } from './flight.ts';

const OP_LANE = 145.4, OP_WEST = -Math.PI / 2;   // the lane past the station, and the way the army takes on it. In front of the station it is free in every town, farther west something may be parked there
interface OpPose { x: number; y?: number; z: number; yaw: number; clip: string; held?: string | null; rate?: number }

/** What one hears and reads: the names of the people of this game are in it. */
export function openingLines(names: string[]): FlLine[] {
  const l = names.slice(0, 6), who = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '';
  return [
    [0.5, 5.8, 'For nineteen days the army held this town. Then the trucks left.'], [6.0, 11.5, 'The last one was full. ' + (who ? who + ' stayed behind.' : 'We stayed behind.')],
    [11.8, 17.4, 'That night the lights went out, one after the other. Then the infected came.'], [17.9, 23.2, 'We took the old petrol station at the crossroads and put up a wall.'],
    [23.4, 29.3, 'Radio: Copper flight to all posts. Our helicopters fetch everybody, one post a night.'], [29.5, 34.4, 'Radio: Post 7, you are the tenth. Hold out for ten nights.'],
    [35.0, 38.8, 'Ten nights. And the wall is full of holes.'],
  ];
}

export function openingFilm(d: FilmDeps): Film {
  const { R, pack, w, scene, fx } = d, rnd = makeRng(d.seed ^ 0x0be9), T = { column: 0, left: 5.9, lamps: 11.6, wall: 17.7, radio: 23.3, fire: 27.9, dawn: 32.8, title: 38.8 }, END = 43, lines = openingLines(d.people.map(p => p.name));
  let t = 0, last = -1, black = 1, shotAt = 0, spin = 0, eye: V3 = [MID, 20, MID];
  // before the people come there is only the station, no wall yet
  const all: Struct[] = w.structs.slice(), bare = all.filter(s => s.kind === 'hq'); let walls: boolean | null = null; const build = (on: boolean): void => { if (walls === on) return; walls = on; w.sync(on ? all : bare, w.off()); R.ground(w.ground); };
  const folk = flFolk(d, clamp(d.people.length || 4, 1, 6)), ease = (u: number): number => smooth(0, 1, u);

  // ---- the army: four trucks in a row in front of the station, one after the other drives off to the west
  const TRUCKS = 4, gone = (u: number): number => u <= 0 ? 0 : u < 3.4 ? 1.25 * u * u : 14.45 + (u - 3.4) * 8.5;
  const truckX = (k: number): number => t < T.left ? 113.4 + k * 11.2 - gone(t - 0.9 - k * 0.75) : 107.5 - (TRUCKS - 1 - k) * 14 - (t - T.left) * 5.4;
  // ---- the people of this game, always the same ones at the same places of one shot
  const pose = (i: number): OpPose => {
    const s = t - shots[shotAt].from, at = shots[shotAt].from;
    if (at === T.column || at === T.left) {
      const p = [[111.4, 143.4], [112.6, 141.6], [113.0, 142.7], [111.2, 140.8], [111.0, 142.5], [109.6, 142.0]][i % 6], look = at === T.left ? OP_WEST : -0.35 - i * 0.12;
      if (at === T.left && i === 1) { const run = clamp(s - 0.2, 0, 2.7); return { x: 111.4 - run * 4.0, z: 143.6 + run * 0.35, yaw: OP_WEST, clip: s > 0.2 && s < 2.9 ? 'run' : 'idle' }; }
      return { x: p[0], z: p[1], yaw: look, clip: i === 0 ? 'wave' : i & 1 ? 'idle' : 'idle2' };
    }
    if (at === T.wall) {
      if (i === 1) { const u = clamp(s / 6, 0, 1), a: [number, number] = [126.4, 132.6], b: [number, number] = [135.0, 135.9]; return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), clip: 'walkSack', held: 'sack' }; }
      return ([{ x: 132.6, z: 136.8, yaw: 0, clip: 'hammer', held: 'hammer' }, null, { x: 139, y: 3.4, z: 135.1, yaw: 0.35, clip: 'idle', held: 'gun' }, { x: 130.6, z: 136.8, yaw: 0, clip: 'hammer', held: 'hammer' }, { x: 134.8, z: 136.8, yaw: 0.2, clip: 'hammer', held: 'hammer' }, { x: 129.4, z: 133.4, yaw: 1.2, clip: 'warm' }] as (OpPose | null)[])[i % 6]!;
    }
    if (at === T.dawn) { const p = [[136.9, 136.6], [133.6, 135.4], [139, 135.1], [131.2, 135.9], [135.2, 133.8], [129.9, 134.2]][i % 6], up = i % 6 === 2; return { x: p[0], y: up ? 3.4 : 0, z: p[1], yaw: Math.PI * (1 - smooth(2.3 + i * 0.12, 3.1 + i * 0.12, s)) + (i % 3 - 1) * 0.2, clip: s > 2.7 + i * 0.15 && !up ? i & 1 ? 'idle' : 'wave' : 'idle', held: up ? 'gun' : null }; }   // they look up at the helicopters and turn round after them
    if (at === T.fire) { const p = [[133.3, 128.7], [134.6, 127.8], [135.9, 128.2], [136.5, 129.5], [136.95, 128.2], [135.3, 127.1]][i % 6]; return { x: p[0], z: p[1], yaw: Math.atan2(134.4 - p[0], 129.7 - p[1]), clip: i % 3 === 1 ? 'idle2' : 'idle' }; }   // all of them have come to the table
    // the radio stands on the table with the map, everybody else sits at the fire and listens
    return ([{ x: 133.3, z: 128.7, yaw: 0.85, clip: 'idle2' }, { x: FIRE[0] - 1.3, z: FIRE[2] - 0.6, yaw: 0.9, clip: 'warm' }, { x: FIRE[0] + 1.1, z: FIRE[2] + 1.3, yaw: -2.6, clip: 'sit' }, { x: FIRE[0] - 0.4, z: FIRE[2] - 1.7, yaw: 0.2, clip: 'idle' }, { x: FIRE[0] - 1.7, z: FIRE[2] + 1.2, yaw: 1.9, clip: 'sit' }, { x: FIRE[0] + 1.6, z: FIRE[2] - 0.7, yaw: -1.4, clip: 'warm' }] as OpPose[])[i % 6];
  };
  const heliZ = (k: number): number => 42 + (t - T.dawn) * 33 - [0, 13, 22][k];   // on the first morning they fly over the post to the south, to somebody else
  const skip = flSkip(scene), parked = w.items.filter(i => i.h > 0.3 && i.x > 60 && i.x < 156 && Math.abs(i.z - OP_LANE) < 3.4 && w.nearRoad(i.x, i.z) < 6.2).map(i => i.m);   // what the town has parked in the lane of the trucks is left out while they drive
  // ---- the street of the lamps: along z at x 52. Where the camera stands depends on what is parked there
  const clear = (x: number, z: number): boolean => !w.blocked(w.at(x, z)) && !w.town[w.at(x, z)], poles = w.items.filter(i => i.m === 'street_lamp' && Math.abs(i.x - 57.6) < 1).map(i => i.z), rows = poles.length > 2 ? poles : [214, 189, 164, 139, 114, 89, 64, 39];
  const camZ = (() => { let best = 150.5, most = -99; for (const z of [139, 114, 164, 89, 189, 64, 214]) { if (!rows.some(q => Math.abs(q - z) < 2)) continue; const e = z + 11.5; let n = 0; for (const d of [6, 10, 15, 21, 28]) for (const x of [49, 50.5, 52, 53.5, 55]) if (w.sees(51.2, 1.6, e, x, 1.2, e - d)) n++; for (let k = 1; k > -9; k--) for (const o of [-0.7, 0, 0.7]) if (!clear(51.2 + o, e + k)) n--; if (n > most + 3) { most = n; best = e; } } return best; })();   // the lamp from which one sees most of the road
  const lamps = rows.filter(z => z < camZ - 3).sort((a, b) => b - a).slice(0, 5), outAt = lamps.map((_, k) => T.lamps + (k ? 3.3 - (k - 1) * 0.6 : 5.3));   // the last one goes out first, the nearest last
  const lampOn = (k: number): number => { if (t >= outAt[k]) return 0; if (k) return 1; const s = t - T.lamps; return s > 3.6 && s < 3.9 || s > 4.3 && s < 4.62 ? 0.04 : s > 3.4 ? 0.75 + 0.25 * Math.sin(t * 47) : 1; };
  // the infected: they stand in the dark at the far end and come nearer whenever the light fails
  const herd: { p: Puppet; x: number; back: number; v: number }[] = [], sick = flCast(pack, Object.keys(pack.chars).filter(n => /^common_/.test(n)), []);
  if (sick) for (let i = 0; i < 26; i++) { const p = makePuppet(sick, R, i * 5 + 2); play(p, i % 3 ? 'run' : 'walk'); p.t = rnd() * p.c.dur; herd.push({ p, x: 48.6 + rnd() * 6.8, back: i * 0.55 + rnd() * 1.2, v: 1 }); }
  const front = (s: number): number => 31 - 1.6 * Math.max(0, s - 2.4) - 8.5 * smooth(3.6, 3.9, s) - 7 * smooth(4.3, 4.62, s) - 7.5 * smooth(5.3, 5.95, s);   // metres from the camera to the first of them

  const shots: FlShot[] = [
    { from: T.column, to: T.left, cam: u => ({ eye: [100.8, 1.3 + u * 0.25, 148.7], at: [122, 2.1, 143.2], fov: 0.76 }) },
    { from: T.left, to: T.lamps, cam: u => ({ eye: [121.4 - ease(u) * 1.8, 1.7 + u * 0.55, 146.6 - u * 0.3], at: [96, 1.6 + u * 0.2, 142.9], fov: 0.62 }) },
    { from: T.lamps, to: T.wall, cam: u => ({ eye: [51.2, 1.6, camZ - u * 0.8], at: [52.4, 4.3, camZ - 24], fov: 0.72 }) },
    { from: T.wall, to: T.radio, free: true, cam: u => ({ eye: [135.4 - ease(u) * 4.2, 1.6 + ease(u) * 1.0, 143.4 + ease(u) * 1.8], at: [130.0 + ease(u) * 3.2, 1.75 + ease(u) * 0.5, 135.4], fov: 0.74 }) },
    { from: T.radio, to: T.fire, free: true, cam: u => ({ eye: [135.9 - u * 0.25, 1.42 - u * 0.06, 127.3 + u * 0.35], at: [133.2, 1.12, 131.4], fov: 0.72 }) },
    { from: T.fire, to: T.dawn, free: true, cam: u => ({ eye: [132.5 + u * 0.35, 1.46 - u * 0.04, 132.5 - u * 0.5], at: [134.95, 1.3, 128.2], fov: 0.62 }) },
    { from: T.dawn, to: END, free: true, cam: (_u, s) => { const k = ease(clamp((s - 2.7) / 6.6, 0, 1)), r = Math.cos(OP_PITCH) * 40, up = smooth(0.3, 1.9, s) * (1 - smooth(2.4, 4.4, s)); return { eye: [lerp(137.2, MID, k), lerp(1.5, Math.sin(OP_PITCH) * 40, k * k * 0.4 + k * 0.6), lerp(147.2, MID + 4 + r, k)], at: [lerp(135.4, MID, k), lerp(2.6, 0.6, k) + up * 5, lerp(134, MID + 4, k)], fov: lerp(0.86, 0.6, k) }; } },   // low at the hole in the wall, up after the helicopters, then to where the camera of the day stands
  ];
  const at = pack.props.army_truck; if (at && R.propId.army_truck_go === undefined) R.addProp('army_truck_go', { ...at, lods: at.lods.map(l => { const f = new Float32Array(l.v.buffer), low = (k: number): boolean => f[k * 5 + 1] < 0.5 && f[k * 5 + 2] < -2.9; return { v: l.v, i: l.i.filter((_: number, q: number) => { const b = q - q % 3; return !(low(l.i[b]) && low(l.i[b + 1]) && low(l.i[b + 2])); }) }; }) });   // the crate that lies on the ground behind a parked truck does not drive along
  const lift = flLift(w, pack, shots), begun = (at: number): boolean => last < at && t >= at;
  const set = (n: number): void => { shotAt = n; fx.clear(); const from = shots[n].from; if (skip) { skip.clear(); if (from < T.lamps) for (const m of parked) skip.add(m); } build(from >= T.wall); for (let i = 0; i < folk.length; i++) { const q = pose(i); play(folk[i], q.clip, true); folk[i].blend = 0; hold(folk[i], q.held || null); folk[i].t = i * 0.63; } if (from === T.radio || from === T.fire) for (let i = 0; i < 40; i++) { scene.flameTick(1 / 20); fx.step(1 / 20, eye[0], eye[2]); } };
  set(0);
  return {
    get caption(): string { return flLineAt(lines, t); }, get done(): boolean { return t >= END; }, get black(): number { return black; }, get title(): [string, string] | null { return t >= T.title && t < END - 0.8 ? ['Act one', 'Ten nights'] : null; },
    tick(dt: number): void {
      if (t >= END) { for (const l of ['truck_loop', 'fire', 'crowdFar', 'crowdNear', 'birds', 'heli_loop', 'heli_far']) d.loop(l, 0); return; }
      last = t || -1; t += dt; spin = (spin + dt * 27) % 6283.18; const q = shots.findIndex(s => t < s.to), n = q < 0 ? shots.length - 1 : q; if (n !== shotAt) set(n); const from = shots[shotAt].from, s = t - from;
      for (let i = 0; i < folk.length; i++) { const o = pose(i); play(folk[i], o.clip); hold(folk[i], o.held || null); advance(folk[i], dt); }
      // what one hears
      d.loop('wind', 0.35); d.loop('truck_loop', t < T.lamps ? 0.85 * smooth(0.6, 2, t) * (1 - smooth(T.left, T.lamps - 0.6, t)) : 0); d.loop('crowdFar', from === T.lamps ? smooth(1.5, 4, s) * 0.9 : 0); d.loop('crowdNear', from === T.lamps ? smooth(3.4, 5.6, s) * 0.9 : 0); d.loop('fire', from === T.radio || from === T.fire ? 0.5 : 0); d.loop('birds', from === T.dawn ? 0.5 * smooth(4, 6, s) : 0);
      const over = heliZ(0) - eye[2], near = from === T.dawn ? clamp(1.1 - Math.hypot(over, 18) / 110, 0, 1) : 0; d.loop('heli_loop', near); d.loop('heli_far', t > T.dawn - 1.2 && t < T.dawn + 8 ? 0.5 * smooth(T.dawn - 1.2, T.dawn, t) * (1 - near) * (1 - smooth(5, 8, t - T.dawn)) : 0);
      for (let k = 0; k < TRUCKS; k++) if (begun(0.7 + k * 0.75)) d.sound('truck_start', truckX(k), 1, OP_LANE, 0.8 - k * 0.15); lamps.forEach((z, k) => { if (begun(outAt[k])) d.sound(k ? 'click' : 'generatorStop', 57, 5, z, k ? 1 : 0.9); });
      if (begun(T.lamps + 3)) d.sound('crierScream', 52, 1.5, camZ - 8, 0.8); if (begun(T.lamps + 4.32) || begun(T.lamps + 5.3)) d.sound('growl', 52, 1.5, camZ - 12, 0.9);
      if (from === T.wall && [0.5, 1.15, 1.8, 2.9, 3.55, 4.2, 5.2].some(a => begun(T.wall + a))) d.sound('hammer', 132, 1, 137, 0.6); if (begun(T.radio + 0.1)) d.sound('copper_open', 134.4, 1, 129.6, 1); if (begun(T.fire + 1.6)) d.sound('copper_tenth', 134.4, 1, 129.6, 1); if (begun(T.title)) d.sound('chapter', eye[0], eye[1], eye[2], 0.8); if (begun(T.dawn - 0.4)) d.music?.('dawn');
      // dust and exhaust of the trucks, the fire in the barrel
      if (t < T.lamps) for (let k = 0; k < TRUCKS; k++) { const x = truckX(k); if (from === T.column && x < 107) continue; /* no cloud right in front of the camera */ if (t > 0.7 + k * 0.75 && rnd() < dt * 3) fx.smoke(x + 3.9, 0.7, OP_LANE + 0.9, 0.22, 0.16); if (t > 1.6 + k * 0.75 && rnd() < dt * 2) fx.dust(x + 3.4, 0.05, OP_LANE + (rnd() - 0.5) * 2.2, 0.4); }
      if (from === T.dawn && s > 1.9 && s < 3.3 && rnd() < dt * 30) fx.dust(128 + rnd() * 16, 0.05, 131 + rnd() * 9, 0.35);
      if (from >= T.radio) scene.flameTick(dt);
      if (from === T.lamps) for (const h of herd) { h.p.rate = 1.15; advance(h.p, dt); }
      const cut = (at: number, a: number, b: number): number => t < at ? smooth(at - a, at - 0.02, t) : 1 - smooth(at, at + b, t);
      black = Math.max(1 - smooth(0, 1.2, t), cut(T.lamps, 0.5, 0.7), cut(T.wall, 0.35, 0.8), cut(T.radio, 0.4, 0.6), cut(T.dawn, 0.5, 1.0), 0.4 * smooth(T.title - 0.3, T.title + 0.7, t) * (1 - smooth(END - 1.4, END - 0.7, t)), smooth(END - 0.6, END - 0.05, t));   // it gets a little darker behind the title
      fx.step(dt, eye[0], eye[2]);
    },
    draw(): void {
      const s = shots[shotAt], u = clamp((t - s.from) / (s.to - s.from), 0, 1), c = s.cam(u, t - s.from), from = s.from; eye = [c.eye[0], c.eye[1] + lift[shotAt], c.eye[2]];
      const clock = from === T.column ? 18.75 + u * 0.1 : from === T.left ? 18.9 + u * 0.15 : from === T.lamps ? 21.5 : from === T.wall ? 17.6 + u * 0.2 : from === T.dawn ? lerp(30.5, 30.99, smooth(0, 0.85, u)) : 22, night = from === T.lamps ? 1 : from === T.radio || from === T.fire ? 1 : from === T.dawn ? 1 - smooth(0.1, 0.6, u) : 0;
      const env = envAt(clock); env.fogDensity *= 0.6; if (from === T.dawn) env.inkFar = lerp(30, 90, u); if (from === T.lamps) { let off = 0; lamps.forEach((_, k) => { off += (1 - lampOn(k)) * (k ? 0.09 : 0.3); }); env.exposure *= 0.94 - off; }   // every lamp that goes out leaves the street darker
      R.begin({ eye, at: [c.at[0], c.at[1] + lift[shotAt] * 0.4, c.at[2]], fov: c.fov || 0.8, near: 0.1, far: 330 }, env, t, [lerp(eye[0], c.at[0], 0.5), 0, lerp(eye[2], c.at[2], 0.5)], from === T.dawn ? 40 : 0); scene.draw({ night, time: t, power: new Set(), open: new Set(), day: 1, hour: clock > 24 ? 7 : clock, eye, far: 240 });
      const truck = R.propId.army_truck_go ?? R.propId.army_truck, box = R.propId.suitcase, radio = R.propId.part_radio;
      if (from < T.lamps) {
        if (truck !== undefined) for (let k = 0; k < TRUCKS; k++) { const x = truckX(k); if (x < 72) continue; const p = { x, y: Math.max(0, Math.sin(t * 11 + k * 2) * 0.012), z: OP_LANE, yaw: OP_WEST }; R.prop(truck, p.x, p.y, p.z, Math.sin(p.yaw), Math.cos(p.yaw)); const on = smooth(0.5 + k * 0.75, 0.8 + k * 0.75, t); if (on < 0.02) continue; for (const e of [-0.86, 0.86]) { const f = flAt(p, [e, 1.02, 3.72]), b = flAt(p, [e * 1.1, 0.95, -3.72]); flGlow(R, f[0], f[1], f[2], on, 0.2, [4, 3.6, 2.6]); flGlow(R, b[0], b[1], b[2], on, 0.13, [3.2, 0.25, 0.15]); } const nose = flAt(p, [0, 1.05, 3.8]); R.light(nose[0], nose[1], nose[2], 20, 3 * on, 2.7 * on, 1.9 * on, -0.985, -0.17, 0, 0.8, 0.95); R.beam(nose, [-0.99, -0.1, 0], 11, 3.2, [0.05 * on, 0.045 * on, 0.032 * on]); }
        if (box !== undefined) for (const [x, z, a] of [[112.4, 143.5, 0.4], [114.2, 142.2, 2.2], [112.0, 142.2, 1.3]]) R.prop(box, x, 0, z, Math.sin(a), Math.cos(a));
      }
      if (from === T.lamps) {
        lamps.forEach((z, k) => { const on = lampOn(k); if (on < 0.02) return; const x = 55.9, y = 5.55; flGlow(R, x, y, z, on, 0.34, [4.4, 3.1, 1.6]); R.light(x, y - 0.1, z, 15, 3.6 * on, 2.5 * on, 1.25 * on, 0, -1, 0, 0.42, 0.85); R.beam([x, y - 0.1, z], [0, -1, 0], 5.4, 3.0, [0.05 * on, 0.036 * on, 0.02 * on]); });
        const m = front(t - T.lamps); if (t > T.lamps + 3.6) for (const h of herd) { const z = camZ - m * h.v - h.back; if (z > camZ - 1.4 || !clear(h.x, z)) continue; drawPuppet(R, h.p, h.x + (51.4 - h.x) * smooth(24, 6, camZ - z) * 0.35, 0, z, Math.sin((51.4 - h.x) * 0.05), Math.cos((51.4 - h.x) * 0.05)); }
      } else for (let i = 0; i < folk.length; i++) { const o = pose(i); drawPuppet(R, folk[i], o.x, o.y || 0, o.z, Math.sin(o.yaw), Math.cos(o.yaw)); }
      if (from >= T.radio && radio !== undefined) { const p = { x: 134.55, y: 0.78, z: 129.8, yaw: from === T.fire ? -0.75 : 2.5 }; R.prop(radio, p.x, p.y, p.z, Math.sin(p.yaw), Math.cos(p.yaw), 0.85); if (from < T.dawn) { const talk = flLineAt(lines, t) ? 0.6 + 0.4 * Math.sin(t * 23) * Math.sin(t * 9.1) : 0.2, g = flAt(p, [0.14, 0.17, 0.12]); flGlow(R, g[0], g[1], g[2], talk, 0.03, [0.6, 5, 1.6]); R.light(g[0], g[1] + 0.1, g[2], 2.2, 0.15 * talk, 0.8 * talk, 0.35 * talk); } }
      if (from === T.dawn) for (let k = 0; k < 3; k++) { const z = heliZ(k); if (z > eye[2] + 30) continue; const p = { x: 133 + [0, -15, 13][k], y: 20 + k * 1.6 + Math.sin(t * 1.3 + k * 2) * 0.3, z, yaw: Math.sin(t * 0.7 + k) * 0.03 }; flHeli(R, pack, p, spin + k); const q = flAt(p, [0, 0.5, 5.6]); flGlow(R, q[0], q[1], q[2], 1, 0.3, [4, 3.7, 2.9]); if (Math.sin(t * 7 + k * 2) > 0.5) { const e = flAt(p, [0, 1.9, -5.8]); flGlow(R, e[0], e[1], e[2], 1, 0.16, [4, 0.4, 0.3]); } }
      const b = R.basis(); fx.draw(b.r, b.u); R.fx.hurt = R.fx.grey = R.fx.black = 0; R.end();
    },
  };
}
const OP_PITCH = 0.72 + 0.28 * smooth(14, 60, 40);   // the camera of the day looks down like this from its first 40 metres: there the film ends
