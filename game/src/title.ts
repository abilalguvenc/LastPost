// The picture behind the menu: the post at night, seen from the dark street.
import { clamp, lerp, MOSS, smooth } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, Renderer } from './render.ts';
import { MID } from './world.ts';
import type { World } from './world.ts';
import type { Scene } from './scene.ts';
import type { Fx } from './fx.ts';
import { envAt } from './sky.ts';
import { advance, drawPuppet, hold, makePuppet, play } from './puppet.ts';
import { createSwarm } from './swarm.ts';
void MOSS;

export function createTitle(R: Renderer, pack: ModelPack, w: World, scene: Scene, fx: Fx) {
  const none = (): void => {}, swarm = createSwarm(w, pack, R, { pool: none, bite: none, throwPrey: none, wallHit: none, hit: none, died: none, call: none, burst: none, smash: none, sound: none }, 77); let acc = 0, t = 0;
  for (const [x, z] of [[117, 148], [119.5, 145.5], [121.5, 148], [115.6, 144.4], [123.8, 144.6], [126, 147.6], [120, 142.2], [125.2, 141.4], [128.8, 144.4], [132, 147.4], [133.4, 141.6], [136, 145.2], [130, 150.6], [135, 150], [139.5, 147.6]]) if (!w.blocked(w.at(x, z))) swarm.spawn(0, x, z, true);
  const folk = [[138.5, 134.6, 3.4, 0.2, 'aim'], [139.4, 135.5, 3.4, 0.5, 'idle'], [124.4, 136.5, 0, 0.1, 'aim'], [130.2, 133.0, 0, 0.9, 'warm'], [132.6, 134.9, 0, -2.6, 'sit'], [128.0, 132.4, 0, 0.0, 'idle2']].map(([x, z, y, a, c], i) => { const p = makePuppet(pack, R, i * 7 + 1); play(p, String(c)); hold(p, c === 'aim' || c === 'idle' ? 'gun' : null); return { p, x: Number(x), z: Number(z), y: Number(y), a: Number(a) }; });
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
