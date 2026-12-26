// The page behind look-film.mjs: plays a film of the story with a fixed time step and saves pictures.
import { createRenderer, QUALITY } from '../src/render.ts';
import { unpack } from '../src/pack.ts';
import { createWorld, MID, startingBase } from '../src/world.ts';
import { createFx } from '../src/fx.ts';
import { createScene } from '../src/scene.ts';
import { createHelis, flightFilm, heliSpots, sailFilm } from '../src/flight.ts';
import { openingFilm } from '../src/opening.ts';
import { newGame } from '../src/economy.ts';
import { envAt } from '../src/sky.ts';
import { getPlaceFilm } from './look-film-places.ts';
declare const FILES: Record<string, any>, GLSL: string, ASK: any;
const filmPost = (p: string, body: string): Promise<Response> => fetch(p, { method: 'POST', body });
addEventListener('error', e => filmPost('/error', e.message + ' ' + e.lineno)); addEventListener('unhandledrejection', e => filmPost('/error', String((e.reason && e.reason.stack) || e.reason)));
(async () => {
  const cv = document.querySelector('canvas')!, R = createRenderer(cv, GLSL), pack = unpack(FILES); R.load(pack); R.quality(QUALITY.high); R.resize(1280, 720); const seed = ASK.seed;
  const size = (n: string): any => { const p = pack.props[n]; if (!p) return null; const s = p.meta && p.meta.solid; return { size: p.size, solid: Array.isArray(s) ? [s[0], s[1]] : s === null ? null : p.size[1] > 0.5 ? [p.size[0] * 0.9, p.size[2] * 0.9] : null }; };
  if (ASK.film === 'spots') { const rows: any[] = []; let worst = 99, few = 0, near = 99, far = 0, ms = 0; for (let s = 1; s <= 200; s++) { const w = createWorld(s * 7919, size); let id = 1; w.sync(startingBase(() => id++)); const free = (x: number, z: number): boolean => { const c = w.at(x, z); return !w.blocked(c) && !w.flatStruct(c) && !(!seed && Math.abs(x - MID) < 26 && Math.abs(z - MID) < 26); }, a = performance.now(), l = heliSpots(w, ASK.helis, free); ms = Math.max(ms, performance.now() - a); if (l.length !== ASK.helis) few++; let gap = 99, hit = 0; for (const p of l) { const d = Math.hypot(p.x - MID, p.z - MID); near = Math.min(near, d); far = Math.max(far, d); for (const q of l) if (p !== q) gap = Math.min(gap, Math.hypot(p.x - q.x, p.z - q.z)); for (let i = 0; i < 40; i++) for (const r of [1.5, 3, 4.5]) if (!free(p.x + Math.cos(i * 0.157) * r, p.z + Math.sin(i * 0.157) * r)) hit++; } worst = Math.min(worst, gap); if (hit || gap < 13) rows.push([s, gap, hit]); } await filmPost('/result', JSON.stringify({ few, worst, near, far, ms, rows })); return; }
  const open = ASK.film === 'opening', post = ASK.film === 'helis' || open, place = post || !seed ? null : getPlaceFilm(ASK.film === 'sail' ? 'port' : 'checkpoint', seed), w = createWorld(seed, size, place), fx = createFx(R, w), scene = createScene(R, pack, w, fx); if (post) { let id = 1; w.sync(startingBase(() => id++)); } R.ground(w.ground); const heard: Record<string, number> = {}, sound = (n: string): void => { heard[n] = (heard[n] || 0) + 1; };
  let tick: (dt: number) => void, draw: () => void, words = (): string => '', over = (): boolean => false, t = 0; const nextAt = ASK.every, said: string[] = [];
  let dark = (): number => 0;
  if (post && !open) { const spots = heliSpots(w, ASK.helis, (x, z) => { const c = w.at(x, z); return !w.blocked(c) && !w.flatStruct(c); }), h = createHelis(R, pack, w, fx, spots, sound); h.call(); said.push(JSON.stringify(spots)); let e: [number, number, number] = [MID + 1, 9, MID + 6]; tick = dt => { h.tick(dt); fx.step(dt, e[0], e[2]); if (t > 15 && h.down.every(Boolean)) h.leave(); }; over = () => h.gone; words = () => JSON.stringify(h.down) + h.door(0); draw = () => { const s = spots[0], p = h.at(0), l = Math.hypot(s.x - MID, s.z - MID); e = [s.x - (MID - s.x) / l * 17 + 4, 4.5, s.z - (MID - s.z) / l * 17]; R.begin({ eye: e, at: [p.y > 15 ? s.x : p.x, Math.min(p.y, 14) * 0.6 + 2, p.y > 15 ? s.z : p.z], fov: 1, near: 0.1, far: 260 }, envAt(30.1), t, [s.x, 0, s.z]); scene.draw({ night: 0.4, time: t, power: new Set(), open: new Set(), day: 10, hour: 30, eye: e, far: 200 }); h.draw(); const b = R.basis(); fx.draw(b.r, b.u); R.end(); }; }
  else { const f = (open ? openingFilm : ASK.film === 'sail' ? sailFilm : flightFilm)({ R, pack, w, scene, fx, people: open ? newGame(seed, (['hard', 'normal', 'easy'] as const)[ASK.helis % 3]).people : [], helis: ASK.helis, seed, sound, loop: sound }); tick = f.tick; draw = f.draw; words = () => f.caption + (f.title ? '  [' + f.title.join(' / ') + ']' : ''); over = () => f.done; dark = () => f.black; }
  let want = 0, worstMs = 0; for (let i = 0; i < 1800 && !over(); i++) {
    tick(1 / 30); t += 1 / 30; const shot = t >= want && t >= ASK.from; if (shot || i % 6 === 0) { const a = performance.now(); draw(); worstMs = Math.max(worstMs, performance.now() - a); }
    if (shot) { want = Math.max(want, ASK.from) + nextAt; const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d')!; draw(); g.drawImage(cv, 0, 0, 640, 360); g.fillStyle = 'rgba(0,0,0,' + Math.max(0, dark()) + ')'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(t.toFixed(1) + '  ' + words(), 10, 350); await filmPost('/shot?' + t.toFixed(1).padStart(4, '0'), c.toDataURL('image/png')); }
  }
  await filmPost('/result', JSON.stringify({ gpu: R.gpu, seconds: t, worstMs, heard, said, gl: R.gl.getError(), marks: w.place && w.place.marks, big: w.items.filter(i => /tower|truck|van|beacon|wreck|ship|gangway/.test(i.m)).map(i => i.m + ' ' + i.x.toFixed(0) + ',' + i.z.toFixed(0)) }));
})();
