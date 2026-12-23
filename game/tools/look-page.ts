// The page behind look.mjs: draws the wanted pictures with the real renderer of the game.
import { createRenderer, QUALITY } from '../src/render.ts';
import type { Env } from '../src/render.ts';
import { hexLin, makeRng, vNorm, vSub, INK, NIGHT, MIST, BONE, SIGNAL, LAMP, MOSS, RUST } from '../src/math.ts';
import type { V3 } from '../src/math.ts';
import { unpack } from '../src/pack.ts';
import { envAt } from '../src/sky.ts';
declare const FILES: Record<string, any>, SHOTS: any[], GLSL: string;
const lookPost = (p: string, body: string): Promise<Response> => fetch(p, { method: 'POST', body });
const lookColours: Record<string, string> = { INK, NIGHT, MIST, BONE, SIGNAL, LAMP, MOSS, RUST };
addEventListener('error', e => lookPost('/error', e.message + ' ' + e.lineno)); addEventListener('unhandledrejection', e => lookPost('/error', String((e.reason && e.reason.stack) || e.reason)));
(async () => {
  const cv = document.querySelector('canvas')!, R = createRenderer(cv, GLSL), pack = unpack(FILES); R.load(pack); R.quality(QUALITY.high);
  const g = new Uint8Array(256 * 256 * 4); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const k = (y * 256 + x) * 4, a = Math.abs(x - 128), b = Math.abs(y - 128), road = a < 5 || b < 5, pave = !road && (a < 8 || b < 8); g[k] = road ? 255 : 0; g[k + 2] = pave ? 255 : 0; g[k + 1] = road || pave ? 0 : 200; } R.ground(g);
  const info: any[] = [], rad = Math.PI / 180;
  const figure = (c: any, time: number): void => { const id = R.charId[c.m]; if (id === undefined) throw new Error('no figure called ' + c.m); const m = pack.chars[c.m], names = Object.keys(m.clips), cl = m.clips[c.clip || names[0]]; if (!cl) throw new Error(c.m + ' has no clip ' + c.clip + ', only ' + names.join(', ')); let t = c.t ?? (time / cl.dur); t = cl.loop ? t - Math.floor(t) : Math.min(1, t); let hide = 0; for (const b of c.hide || []) { const k = m.bones.indexOf(b); if (k < 0) throw new Error('no bone ' + b); hide |= 1 << k; } const row = cl.row + t * cl.n, a = (c.yaw || 0) * rad; R.char(id, 128 + (c.x || 0), c.y || 0, 128 + (c.z || 0), c.scale || 1, Math.sin(a), Math.cos(a), 0, 0, Math.min(row, cl.row + cl.n), 0, 0, m.looks[0] + (c.look || 0) % m.looks[1], hide, 0, c.burn || 0, 1); };
  for (const s of SHOTS) {
    R.resize(s.w || 1280, s.h || 720); if (s.quality) R.quality((QUALITY as any)[s.quality]); let eye: V3 = s.eye || [0, 1.6, 4], at: V3 = s.at || [0, 1, 0], fov = s.fov || 40; const env: Env = envAt(s.hour ?? 12), chars: any[] = [...(s.chars || [])], props: any[] = [...(s.props || [])];
    if (s.turn) { const n = s.turn.n || 6, gap = s.turn.gap || 1.3; for (let i = 0; i < n; i++) (s.turn.prop ? props : chars).push({ ...s.turn, yaw: i / n * 360 + (s.turn.yaw || 0), x: (i - (n - 1) / 2) * gap }); }
    if (s.sheet) { const q = s.sheet, m = pack.chars[q.m], clips: string[] = q.clips || Object.keys(m.clips), n = q.frames || 8, gx = q.gap || 1.5, gy = q.rise || 2.3; clips.forEach((c, r) => { for (let i = 0; i < n; i++) chars.push({ ...q, clip: c, t: m.clips[c] && m.clips[c].loop ? i / n : i / (n - 1), x: (i - (n - 1) / 2) * gx, y: (clips.length - 1 - r) * gy, yaw: q.yaw ?? 90 }); }); const H = clips.length * gy, W2 = n * gx, asp = (s.w || 1280) / (s.h || 720); fov = 14; const need = Math.max(H, W2 / asp) * 0.53 / Math.tan(fov * rad / 2); eye = [0, H / 2 - 0.1, need]; at = [0, H / 2 - 0.1, 0]; env.fogDensity = 0; }
    if (s.crowd) { const q = s.crowd, r = makeRng(q.seed || 5), ms: string[] = q.models; for (let i = 0; i < q.n; i++) { const a = r() * 6.283, d = (q.r0 || 0) + (q.r || 20) * Math.sqrt(r()), x = (q.x || 0) + Math.cos(a) * d, z = (q.z || 0) + Math.sin(a) * d, cs: string[] = q.clips || ['run']; chars.push({ m: ms[Math.floor(r() * ms.length)], clip: cs[Math.floor(r() * cs.length)], t: r(), x, z, yaw: Math.atan2((q.tx || 0) - x, (q.tz || 0) - z) / rad, look: Math.floor(r() * 99), scale: 0.94 + r() * 0.12 }); } }
    const E: V3 = [128 + eye[0], eye[1], 128 + eye[2]], A: V3 = [128 + at[0], at[1], 128 + at[2]]; if (s.env) Object.assign(env, s.env);
    const paint = (time: number): void => {
      R.begin({ eye: E, at: A, fov: fov * rad, near: 0.08, far: 400 }, env, time, s.focus ? [128 + s.focus[0], 0, 128 + s.focus[1]] : A);
      if (s.torch) { const d = vNorm(vSub(A, E)); R.setTorch([E[0] - d[2] * 0.25, E[1] - 0.25, E[2] + d[0] * 0.25], d, 1, [2.6, 2.35, 1.8]); }
      for (const l of s.lights || []) { const c = typeof l.color === 'string' ? hexLin(lookColours[l.color] || l.color) : l.color || [1, 0.8, 0.5], k = l.k || 2, d = l.dir ? vNorm(l.dir) : [0, 0, 0]; R.light(128 + l.x, l.y, 128 + l.z, l.r || 10, c[0] * k, c[1] * k, c[2] * k, d[0], d[1], d[2], l.dir ? l.outer ?? 0.8 : -2, l.dir ? l.inner ?? 0.9 : -2); if (l.beam) R.beam([128 + l.x, l.y, 128 + l.z], d as V3, l.beam, l.beam * Math.tan(Math.acos(l.outer ?? 0.8)) * 0.8, [c[0] * 0.05, c[1] * 0.05, c[2] * 0.05]); }
      for (const c of chars) figure(c, time); for (const p of props) { const id = R.propId[p.m]; if (id === undefined) throw new Error('no thing called ' + p.m); const a = (p.yaw || 0) * rad, c = p.tint ? hexLin(p.tint) : [1, 1, 1]; R.prop(id, 128 + (p.x || 0), p.y || 0, 128 + (p.z || 0), Math.sin(a), Math.cos(a), p.scale || 1, 1, p.ghost || 0, c[0], c[1], c[2], p.glow ?? 1); }
      for (const w of s.guns || []) { const b = R.basis(), a = (w.pitch || 0) * rad, off: V3 = w.at || [-0.2, -0.2, 0.45]; void a; const L: V3 = [-b.r[0], -b.r[1], -b.r[2]]; R.setGunFov((w.fov || 54) * rad); R.gun(w.m, new Float32Array([L[0], L[1], L[2], 0, b.u[0], b.u[1], b.u[2], 0, b.f[0], b.f[1], b.f[2], 0, E[0] + L[0] * off[0] + b.u[0] * off[1] + b.f[0] * off[2], E[1] + L[1] * off[0] + b.u[1] * off[1] + b.f[1] * off[2], E[2] + L[2] * off[0] + b.u[2] * off[1] + b.f[2] * off[2], 1])); }
      R.end();
    };
    const T0 = s.time || 1.7; paint(T0); paint(T0); const px = new Uint8Array(4), gl = R.gl; let ms = 0; if (s.measure) { for (let i = 0; i < 10; i++) paint(T0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = performance.now(); for (let i = 0; i < 40; i++) { paint(T0 + i / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } ms = (performance.now() - a) / 40; paint(T0); }
    await lookPost('/shot?' + s.name, cv.toDataURL('image/png')); info.push({ name: s.name, draws: R.stats.draws, triangles: Math.round(R.stats.tris), figures: R.stats.figures, ms: s.measure ? Math.round(ms * 100) / 100 : undefined, gl: gl.getError() }); await new Promise(r => setTimeout(r, 0));
  }
  await lookPost('/result', JSON.stringify({ gpu: R.gpu, shots: info }));
})();
