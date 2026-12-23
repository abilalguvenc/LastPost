// The night without a browser, but with every real model: for testing what people, bullets and the crowd bump into.   SRC=../../src (another copy of the source can be named)
import { setPriority } from 'node:os'; import { readFileSync, readdirSync } from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; try { setPriority(19); } catch {}
const src = pathToFileURL(path.resolve(import.meta.dirname, process.env.SRC || '../../src') + '/').href, dir = path.join(import.meta.dirname, '../../assets/models'), files = {}, load = f => import(src + f);
for (const f of readdirSync(dir)) if (f.endsWith('.json')) files[f.slice(0, -5)] = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
export const [{ unpack }, W, { createNight }, eco, { createFx }, data, { createScene }, { makeRng }] = await Promise.all(['pack.ts', 'world.ts', 'night.ts', 'economy.ts', 'fx.ts', 'data.ts', 'scene.ts', 'math.ts'].map(load));
export const pack = unpack(files), names = Object.fromEntries(Object.entries(files).map(([f, q]) => [f, Object.keys(q.props)])), MID = W.MID, STRUCTS = data.STRUCTS;
// the same answer as in main.ts
export const size = n => { const p = pack.props[n]; if (!p) return null; const s = p.meta && p.meta.solid; return { size: p.size, mesh: p, solid: Array.isArray(s) ? [s[0], s[1]] : s === null ? null : p.size[1] > 0.5 ? [p.size[0] * 0.9, p.size[2] * 0.9] : null }; };
// all triangles of the model that is drawn close by, in its own space
export const triangles = (n, lod = 0) => { const p = pack.props[n], l = p.lods[Math.min(lod, p.lods.length - 1)], d = new Float32Array(l.v.buffer, l.v.byteOffset, l.v.byteLength >> 2), out = new Float32Array(l.i.length * 3); for (let k = 0; k < l.i.length; k++) for (let q = 0; q < 3; q++) out[k * 3 + q] = d[l.i[k] * 5 + q]; return out; };
const noop = () => undefined;
export function renderer() { const charId = {}, propId = {}, seen = []; Object.keys(pack.chars).forEach((k, i) => { charId[k] = i; }); const all = Object.keys(pack.props); all.forEach((k, i) => { propId[k] = i; });
  return new Proxy({ charId, propId, seen, prop: (id, x, y, z, s, c, k = 1) => { seen.push([all[id], x, y, z, s, c, k]); }, getQuality: () => ({ particles: 0 }), basis: () => ({ r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] }), size: () => [1600, 900] }, { get: (o, k) => k in o ? o[k] : noop }); }
export function make({ day = 1, seed = 4242, diff = 'normal', prep = null, crowd = 0, quiet = false, length } = {}) {
  const R = renderer(), log = [], cur = { t: 0 }, a = new Proxy({ play: n => { log.push([cur.t, 'snd', n]); } }, { get: (o, k) => k in o ? o[k] : noop }), ui = new Proxy({ say: x => { log.push([cur.t, 'say', x]); } }, { get: (o, k) => k in o ? o[k] : noop });
  const s = eco.newGame(seed, diff); s.day = day; s.phase = 'night'; s.structs = W.startingBase(() => s.nextId++); if (prep) prep(s);
  const w = W.createWorld(s.town, size), fx = createFx(R, w), scene = createScene(R, pack, w, fx); w.sync(s.structs); const set = { sensitivity: 1, fov: 80, shake: 1 }, n = createNight({ R, pack, w, a, ui, s, set: () => set, crowd: crowd || data.START[diff].crowd, scene, fx, length });
  const inp = { mx: 0, my: 0, keys: new Set(), pressed: new Set(), fire: false, fireNow: false, aim: false, wheel: 0 }, tick = (k = 1, f = null) => { for (let i = 0; i < k; i++) { cur.t += 1 / 30; if (f) f(i, n, inp); n.update(1 / 30 + 1e-9, inp); } };
  if (quiet) n.dir.step = () => []; return { n, s, w, R, a, ui, scene, fx, inp, tick, log, cur };
}
// closes the ring of the first morning and puts more things into the yard
export const fullBase = (steel = 0) => s => { const add = (kind, x, y, rot = 0) => { if (!s.structs.some(q => q.x === x && q.y === y && q.kind !== 'gate')) s.structs.push({ id: s.nextId++, kind, x, y, rot, hp: STRUCTS[kind].hp }); }; for (const q of s.structs) q.hp = STRUCTS[q.kind].hp; for (let x = 114; x <= 142; x++) for (const y of [116, 138]) if (!(y === 138 && x >= 126 && x <= 128)) add('wall', x, y, 0); for (let y = 117; y < 138; y++) for (const x of [114, 142]) add('wall', x, y, 1); if (steel) for (const q of s.structs) if (q.kind === 'wall' && q.id % steel === 0) { q.kind = 'steel'; q.hp = STRUCTS.steel.hp; } };
