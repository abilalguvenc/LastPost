// small headless night for checking single cases. No browser, no drawing.
import { setPriority } from 'node:os'; import { readFileSync } from 'node:fs'; try { setPriority(19); } catch {}
const N = new URL('../../src/', import.meta.url).href;
const [{ unpack }, W, { createNight }, eco, { createFx }, data] = await Promise.all([import(N + 'pack.ts'), import(N + 'world.ts'), import(N + 'night.ts'), import(N + 'economy.ts'), import(N + 'fx.ts'), import(N + 'data.ts')]);
const F = {}; for (const f of ['people', 'infected', 'specials']) F[f] = JSON.parse(readFileSync(new URL('../../assets/models/' + f + '.json', import.meta.url), 'utf8'));
export const pack = unpack(F), MID = W.MID, STRUCTS = data.STRUCTS, WEAPONS = data.WEAPONS;
const noop = () => undefined; const charId = {}; Object.keys(pack.chars).forEach((k, i) => { charId[k] = i; });
export function make({ day = 1, seed = 4242, diff = 'normal', prep = null, crowd = 0, quietDirector = false, length } = {}) {
  const R = new Proxy({ charId, propId: {}, getQuality: () => ({ particles: 0 }), basis: () => ({ r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] }), size: () => [1600, 900] }, { get: (o, k) => k in o ? o[k] : noop });
  const log = [], cur = { t: 0 }, a = new Proxy({ play: (n, p, v) => { log.push([cur.t, 'snd', n]); } }, { get: (o, k) => k in o ? o[k] : noop }), ui = new Proxy({ say: (x, k) => { log.push([cur.t, 'say', x]); } }, { get: (o, k) => k in o ? o[k] : noop });
  const s = eco.newGame(seed, diff); s.day = day; s.phase = 'night'; s.structs = W.startingBase(() => s.nextId++); if (prep) prep(s);
  const w = W.createWorld(s.town, () => null); w.sync(s.structs); const scene = { meta: () => ({}), id: () => -1, lampYaw: new Map(), turretYaw: new Map(), recoil: new Map(), outward: (x, z) => Math.atan2(x - MID, z - MID), draw: noop, flameTick: noop };
  const set = { sensitivity: 1, fov: 80, shake: 1 }, fx = createFx(R, w), n = createNight({ R, pack, w, a, ui, s, set: () => set, crowd: crowd || data.START[diff].crowd, scene, fx, length });
  const inp = { mx: 0, my: 0, keys: new Set(), pressed: new Set(), fire: false, fireNow: false, aim: false, wheel: 0 };
  const tick = (k = 1, f = null) => { for (let i = 0; i < k; i++) { cur.t += 1 / 30; if (f) f(i, n, inp); n.update(1 / 30 + 1e-9, inp); } };
  if (quietDirector) n.dir.step = () => [];
  return { n, s, w, R, a, ui, scene, fx, inp, tick, log, cur };
}
