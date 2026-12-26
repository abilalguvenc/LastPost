// The picture behind the menu: the post at night, seen from the dark street.
import { clamp, lerp, MOSS, smooth } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, Renderer } from './render.ts';
import { MID } from './world.ts';
import type { World } from './world.ts';
import type { Scene } from './scene.ts';
import type { Fx } from './fx.ts';
import { envAt } from './sky.ts';
import { advance, drawPuppet, hold, makePuppet, personPuppet, play } from './puppet.ts';
import type { Person } from './types.ts';
import { FIRE } from './scene.ts';
import { createSwarm } from './swarm.ts';
void MOSS;

/** Can one see the post from the street where the picture is taken? Another town may have a van right there. */
export const titleView = (w: World): boolean => {
  for (const x of [108.5, 111.5, 114.5]) for (const z of [152.4, 154.6]) { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (w.blocked(w.at(x + i, z + j))) return false; const dx = MID + 0.5 - x, dz = MID + 2 - z, l = Math.hypot(dx, dz); for (let d = 0; d < l - 3; d += 0.4) { const c = w.at(x + dx * d / l, z + dz * d / l); if (w.town[c] && w.top[c] > 1.2) return false; } } return true;
};

// people: those of the saved game, if there is one
export function createTitle(R: Renderer, pack: ModelPack, w: World, scene: Scene, fx: Fx, people: Person[] = []) {
  const none = (): void => {}, swarm = createSwarm(w, pack, R, { pool: none, bite: none, throwPrey: none, wallHit: none, hit: none, died: none, call: none, burst: none, smash: none, sound: none, clang: none, ram: none, lob: none }, 77); let acc = 0, t = 0;
  // the infected stand around in the street, never inside the walls
  const yard = w.openings().yard, street = [[117, 148], [119.5, 145.5], [121.5, 148], [115.6, 144.4], [123.8, 144.6], [126, 147.6], [120, 142.2], [125.2, 141.4], [128.8, 144.4], [132, 147.4], [133.4, 141.6], [136, 145.2], [130, 150.6], [135, 150], [139.5, 147.6], [122.6, 151.4], [126.4, 153], [141.4, 151.6], [118.4, 152.6], [132.6, 154.4], [138, 154]]; let crowd = 0;
  for (const [x, z] of street) if (crowd < 15 && !w.blocked(w.at(x, z)) && !w.flatStruct(w.at(x, z)) && !yard[w.at(x, z)]) { swarm.spawn(0, x, z, true); crowd++; }
  // our people: on the towers, at the fire, in the yard
  scene.settle(); const there = (key: string): boolean => scene.things().some(q => q.d.key === key);   // what was taken down is gone in this picture too
  const free = (x: number, z: number): boolean => { const c = w.at(x, z), q = w.flatStruct(c); return !w.blocked(c) && (!q || q.kind === 'hq'); }, spots: [number, number, number, number, string][] = [];
  for (const q of w.structs) if (q.kind === 'tower' && q.hp > 0 && spots.length < 4) spots.push([q.x + 0.5, q.y + 0.6, 3.4, 0.2, 'aim'], [q.x + 1.4, q.y + 1.5, 3.4, 0.5, 'idle']);
  for (const [x, z, a, c] of [[124.4, 136.5, 0.1, 'aim'], [FIRE[0] - 1.3, FIRE[2] - 0.6, 0.9, there('fire') ? 'warm' : 'idle'], [FIRE[0] + 1.1, FIRE[2] + 1.3, -2.6, there('log1') ? 'sit' : 'idle2'], [128, 132.4, 0, 'idle2']] as [number, number, number, string][]) if (free(x, z)) spots.push([x, z, 0, a, c]);
  const folk = spots.slice(0, people.length || 6).map(([x, z, y, a, c], i) => { const p = people.length ? personPuppet(pack, R, people[i]) : makePuppet(pack, R, i * 7 + 1); play(p, c); hold(p, c === 'aim' || c === 'idle' ? 'gun' : null); return { p, x, z, y, a }; });
  const power = new Set(w.structs.filter(q => q.kind === 'lamp' || q.kind === 'gen').map(q => q.id));
  const draw = (dt: number, time: number): void => {
    t += dt; acc = Math.min(acc + dt, 0.1); while (acc >= 1 / 30) { acc -= 1 / 30; swarm.step([]); } for (const f of folk) advance(f.p, dt); scene.flameTick(dt); fx.step(dt, 118, 150);
    const s = Math.sin(t * 0.05), e: V3 = [lerp(108.5, 114.5, smooth(-1, 1, s)), 1.72 + 0.05 * Math.sin(t * 0.7), 153.5 - 1.2 * Math.cos(t * 0.05)], at: V3 = [MID + 0.5, 2.7, MID + 2]; const env = envAt(23.5); R.begin({ eye: e, at, fov: 0.72, near: 0.1, far: 240 }, env, time, [120, 0, 140]);
    scene.draw({ night: 1, time, power, open: new Set(), day: 1, hour: 23, eye: e, far: 150 }); swarm.draw(R, clamp(acc * 30, 0, 1), e[0], e[2]); for (const f of folk) drawPuppet(R, f.p, f.x, f.y, f.z, Math.sin(f.a), Math.cos(f.a));
    for (const q of w.structs) if (q.kind === 'lamp') { const [x, z] = w.middle(q), y = Math.sin(t * 0.22) * 0.5 - 0.25; scene.lampYaw.set(q.id, y); const d: V3 = [Math.sin(y) * 0.94, -0.28, Math.cos(y) * 0.94]; R.light(x + d[0] * 0.3, 3.5, z + d[2] * 0.3, 34, 3.4, 2.7, 1.6, d[0], d[1], d[2], 0.82, 0.93); R.beam([x + d[0] * 0.3, 3.5, z + d[2] * 0.3], d, 18, 9, [0.06, 0.048, 0.028]); }
    const b = R.basis(); fx.draw(b.r, b.u); R.fx.hurt = R.fx.grey = R.fx.black = 0; R.end();
  };
  return { draw };
}
