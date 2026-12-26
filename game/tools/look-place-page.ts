// The page behind look-place.mjs: builds a place like the game does and takes pictures of it.
import { createRenderer, QUALITY } from '../src/render.ts';
import { unpack } from '../src/pack.ts';
import { envAt } from '../src/sky.ts';
import { vNorm, vSub } from '../src/math.ts';
import type { V3 } from '../src/math.ts';
import { createWorld, placeBase } from '../src/world.ts';
import { createFx } from '../src/fx.ts';
import { createScene } from '../src/scene.ts';
import { placeMaker } from './place-entry.ts';
declare const FILES: Record<string, any>, ASK: { id: string; seed: number; hour: number; only: boolean; names: boolean; cams: number[][]; parts?: Record<string, number> }, GLSL: string;
const placePost = (p: string, body: string): Promise<Response> => fetch(p, { method: 'POST', body });
addEventListener('error', e => placePost('/error', e.message + ' ' + e.lineno)); addEventListener('unhandledrejection', e => placePost('/error', String((e.reason && e.reason.stack) || e.reason)));
(async () => {
  const cv = document.querySelector('canvas')!, R = createRenderer(cv, GLSL), pack = unpack(FILES); R.load(pack); R.quality(QUALITY.high);
  const missing = new Set<string>(), size = (n: string) => { const p = pack.props[n]; if (!p) { missing.add(n); return null; } const s = p.meta && p.meta.solid; return { size: p.size, solid: Array.isArray(s) ? [s[0], s[1]] as [number, number] : s === null ? null : p.size[1] > 0.5 ? [p.size[0] * 0.9, p.size[2] * 0.9] as [number, number] : null }; };
  const place = placeMaker(ASK.id, ASK.seed), w = createWorld(ASK.seed, size, place), fx = createFx(R, w), scene = createScene(R, pack, w, fx); let no = 1; if (place.hq && !pack.props[place.hq]) missing.add(place.hq); w.sync(placeBase(place, () => no++)); R.ground(w.ground); w.fit();
  const count: Record<string, number> = {}; for (const i of w.items) count[i.m] = (count[i.m] || 0) + 1; const power = new Set(w.structs.filter(q => q.kind === 'lamp' || q.kind === 'gen').map(q => q.id)), info: any[] = [];
  const shoot = async (name: string, eye: V3, at: V3, fov: number, W = 1280, H = 720): Promise<void> => {
    R.resize(W, H); const env = envAt(ASK.hour), high = eye[1] > 60, night = ASK.hour > 19 || ASK.hour < 6 || !!place.dark; if (high) env.fogDensity = 0; if (place.dark && high) Object.assign(env, envAt(12), { fogDensity: 0 });
    for (let n = 0; n < 2; n++) { R.begin({ eye, at, fov, near: high ? 1 : 0.08, far: 700 }, env, 1.7, high ? [128, 0, 128] : at); if (place.dark && !high) { const d = vNorm(vSub(at, eye)); R.setTorch([eye[0] - d[2] * 0.25, eye[1] - 0.25, eye[2] + d[0] * 0.25], d, 1, [2.6, 2.35, 1.8]); }
      scene.draw({ night: night ? 1 : 0, time: 1.7, power, open: new Set(), day: 11, hour: ASK.hour, eye: [eye[0], Math.min(100, eye[1]), eye[2]], far: high ? 900 : 400 }); place.live?.(R, { time: 1.7, dt: 0.02, dark: night && !place.dark ? 1 : 0, part: id => ASK.parts?.[id] ?? 0, steam: fx.steam }); R.end(); }
    await placePost('/shot?' + ASK.id + '_' + name, cv.toDataURL('image/png')); info.push([name, R.stats.draws, Math.round(R.stats.tris)]); await new Promise(r => setTimeout(r, 0));
  };
  if (!ASK.names) {
    if (!ASK.only) {
      await shoot('top', [128, 128, 128.5], [128, 0, 128], 0.68, 1000, 1000); await shoot('map', [128, 380, 128.5], [128, 0, 128], 0.66, 1000, 1000); await shoot('air', [128 - 42, 36, 128 + 58], [128, 0, 122], 0.9);
      if (place.hq) { await shoot('north', [134.5, 1.7, 134], [131, 1.5, 90], 1.15); await shoot('east', [122, 1.7, 121], [170, 1.5, 131], 1.15); await shoot('south', [121, 1.7, 122], [126, 1.5, 170], 1.15); await shoot('west', [134, 1.7, 133.5], [90, 1.5, 126], 1.15); }
      else { const [x, z, a] = place.start; for (let n = 0; n < 4; n++) { const q = a + n * Math.PI / 2; await shoot('start' + n, [x, 1.7, z], [x + Math.sin(q) * 10, 1.6, z + Math.cos(q) * 10], 1.15); } }
    }
    for (let n = 0; n < ASK.cams.length; n++) { const c = ASK.cams[n]; await shoot('cam' + n, [c[0], c[1], c[2]], [c[3], c[4], c[5]], 1.15); }
  }
  await placePost('/result', JSON.stringify({ props: w.items.length, structs: w.structs.length, missing: [...missing], count, shots: info, gl: R.gl.getError() }));
})();
