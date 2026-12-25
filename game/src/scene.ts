// Draws the town and everything that was built, the same way by day and by night.
import { clamp, hexLin, INK, LAMP, RUST, vAdd, vMul } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, PropModel, Renderer } from './render.ts';
import type { Struct, StructKind } from './types.ts';
import { STRUCTS } from './data.ts';
import { footprint, MID, SIZE, wallLike } from './world.ts';
import type { World } from './world.ts';
import type { Fx } from './fx.ts';

export type Scene = ReturnType<typeof createScene>;
const DECOR: [string, number, number, number][] = [['crates', 122.6, 130.2, 0.3], ['table_map', 134.4, 129.6, 1.2], ['washing_line', 121.2, 123.4, 1.57], ['bike', 133.2, 126.2, 1.4], ['barrow', 121.4, 121.6, 0.6], ['pallet', 120.4, 127.6, 0.2], ['tyres', 135.8, 124.2, 0], ['w_crate', 123.0, 132.0, 0.7], ['w_ammobox', 134.9, 130.6, 0.2], ['w_lantern', 134.3, 129.4, 0]];
const HOMELY = ['washing_line', 'bike', 'barrow'];   // only at Post 7
const FIRE_HOME = [131.5, 133.6], ROUND_FIRE: [string, number, number, number][] = [['firebarrel', 0, 0, 0], ['bench_log', 1.7, 1.2, 0.9], ['bench_log', -1.9, 1.5, -0.5]];   // the logs go where the fire goes
export const FIRE: V3 = [131.5, 0.9, 133.6];   // where it burns right now: it makes room when somebody builds there
export interface Ghost { kind: StructKind; x: number; z: number; rot: number; hp: number; ghost: number }   // ghost: 1 = fits, 2 = does not fit, 3 = only a trace
// signs no model file has, made of boxes: a frame on the ground for every footprint, a board with stripes for improved buildings
interface SignBox { at: V3; size: V3; col: V3; glow?: number; axes?: [V3, V3, V3] }
const signModel = (boxes: SignBox[]): PropModel => {
  const raw = new ArrayBuffer(boxes.length * 480), f = new Float32Array(raw), b = new Int8Array(raw), u = new Uint8Array(raw), i = new Uint16Array(boxes.length * 36), far: V3 = [0, 0, 0]; let n = 0, m = 0;
  for (const q of boxes) { const ax = q.axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [V3, V3, V3]; for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const p = (a + 1) % 3, r = (a + 2) % 3, nor = vMul(ax[a], s), face = vAdd(q.at, vMul(nor, q.size[a] / 2)); i.set(s > 0 ? [n, n + 1, n + 2, n, n + 2, n + 3] : [n, n + 2, n + 1, n, n + 3, n + 2], m); m += 6;
    for (const [j, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const P = vAdd(face, vAdd(vMul(ax[p], j * q.size[p] / 2), vMul(ax[r], k * q.size[r] / 2))), o = n * 20; for (let c = 0; c < 3; c++) { f[n * 5 + c] = P[c]; b[o + 12 + c] = Math.round(nor[c] * 127); u[o + 16 + c] = Math.round(Math.sqrt(clamp(q.col[c], 0, 1)) * 255); far[c] = Math.max(far[c], Math.abs(P[c]) * (c === 1 ? 1 : 2)); } b[o + 15] = 127; u[o + 19] = Math.round((q.glow || 0) * 255); n++; } } }
  return { size: far, lods: [{ v: u, i }], meta: {} };
};
const frameModel = (w: number, d: number): PropModel => { const white: V3 = [1, 1, 1], t = 0.10, W = w + 0.34, D = d + 0.34, bar = (x: number, z: number, a: number, c: number): SignBox => ({ at: [x, 0.045, z], size: [a, 0.07, c], col: white, glow: 1 }); return signModel([bar(0, D / 2, W + t, t), bar(0, -D / 2, W + t, t), bar(W / 2, 0, t, D - t), bar(-W / 2, 0, t, D - t)]); };
const boardModel = (stripes: number): PropModel => {   // a board on a short post, tipped towards the sky so that it can be read from above
  const c = Math.cos(0.42), s = Math.sin(0.42), X: V3 = [1, 0, 0], Y: V3 = [0, c, s], Z: V3 = [0, -s, c], up: V3 = [0, 0.95, 0], list: SignBox[] = [{ at: [0, 0.45, 0], size: [0.08, 0.9, 0.08], col: hexLin(RUST) }, { at: up, size: [0.84, 0.05, 0.84], col: hexLin(INK), axes: [X, Y, Z] }];
  for (let n = 0; n < stripes; n++) for (const k of [-1, 1]) { const a = k * 0.62, x = vAdd(vMul(X, Math.cos(a)), vMul(Z, Math.sin(a))), z = vAdd(vMul(X, -Math.sin(a)), vMul(Z, Math.cos(a))); list.push({ at: vAdd(up, vAdd(vMul(Y, 0.035), vAdd(vMul(X, k * 0.155), vMul(Z, 0.03 + (n - (stripes - 1) / 2) * 0.30)))), size: [0.42, 0.03, 0.12], col: hexLin(LAMP), glow: 0.10, axes: [x, Y, z] }); } return signModel(list);
};
export function createScene(R: Renderer, pack: ModelPack, w: World, fx: Fx) {
  const has = (n: string): boolean => R.propId[n] !== undefined, amber = hexLin(LAMP), items = w.items.map(i => ({ ...i, id: R.propId[i.m], sin: Math.sin(i.yaw), cos: Math.cos(i.yaw) })).filter(i => i.id !== undefined);
  const id = (...names: string[]): number => { for (const n of names) if (R.propId[n] !== undefined) return R.propId[n]; return -1; };
  if (!has('mark_lvl2')) { R.addProp('mark_lvl2', boardModel(1)); R.addProp('mark_lvl3', boardModel(2)); for (const d of Object.values(STRUCTS)) if (!has('mark_' + d.w + 'x' + d.d)) R.addProp('mark_' + d.w + 'x' + d.d, frameModel(d.w, d.d)); }
  let shine = 1, ear: ((n: number, x: number, z: number, yaw: number, s: number) => void) | null = null;   // ear: somebody only wants to know what would be drawn (world.ts, for walking and shooting)
  const put = (n: number, x: number, y: number, z: number, yaw: number, s = 1, ghost = 0, glow = 1, fade = 1): void => { if (n >= 0 && ear) ear(n, x, z, yaw, s); else if (n >= 0) R.prop(n, x, y, z, Math.sin(yaw), Math.cos(yaw), s, fade, ghost, shine, shine, shine, glow); };
  const rooms: Partial<Record<StructKind, V3>> = {}; for (const k of Object.keys(STRUCTS) as StructKind[]) { const m = pack.props[k] && pack.props[k].meta as { room?: V3[] } | undefined; if (m && m.room) rooms[k] = m.room[0]; }
  const turretYaw = new Map<number, number>(), lampYaw = new Map<number, number>(), recoil = new Map<number, number>(); let flick = 1;
  const near = new Set<number>(), wl = (x: number, z: number): boolean => { if (near.has(z * SIZE + x)) return true; const s = w.structAt(x, z); return !!s && wallLike(s.kind); };   // near = walls that are only planned: ghosts join up with each other
  const outward = (x: number, z: number): number => Math.abs(x - MID) > Math.abs(z - MID) ? (x > MID ? Math.PI / 2 : -Math.PI / 2) : (z > MID ? 0 : Math.PI);
  const hash = (x: number, z: number): number => ((Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 7) % 97;
  // which way a wall piece runs: like its neighbours
  const wallDraw = (kind: 'wall' | 'steel', x: number, z: number, hp: number, rot: number, ghost: number): void => {
    const max = STRUCTS[kind].hp, k = hp / max, lvl = k > 0.66 ? 0 : k > 0.30 ? 1 : 2, set = kind === 'wall' ? 'abc' : 'ab', v = set[hash(x, z) % set.length], a = wl(x - 1, z) || wl(x + 1, z), b = wl(x, z - 1) || wl(x, z + 1), cx = x + 0.5, cz = z + 0.5, along = a && !b ? true : b && !a ? false : !(rot & 1), corner = a && b, model = id(kind + '_' + v + lvl, kind + '_a0');
    if (!corner) put(model, cx, 0, cz, along ? (cz > MID ? 0 : Math.PI) : (cx > MID ? Math.PI / 2 : -Math.PI / 2), 1, ghost);
    else if (lvl < 2 && has(kind + '_half')) { const h = id(kind + '_half'); put(id(kind + '_post', 'wall_post'), cx, 0, cz, 0, 1, ghost); if (wl(x + 1, z)) put(h, cx, 0, cz, 0, 1, ghost); if (wl(x - 1, z)) put(h, cx, 0, cz, Math.PI, 1, ghost); if (wl(x, z + 1)) put(h, cx, 0, cz, -Math.PI / 2, 1, ghost); if (wl(x, z - 1)) put(h, cx, 0, cz, Math.PI / 2, 1, ghost); }
    else { put(id(kind + '_post', 'wall_post'), cx, 0, cz, 0, 1, ghost); put(model, cx, 0, cz, cz > MID ? 0 : Math.PI, 0.98, ghost); if (!ghost) put(model, cx, 0, cz, cx > MID ? Math.PI / 2 : -Math.PI / 2, 0.98, ghost); }
  };
  const structDraw = (kind: StructKind, x: number, z: number, rot: number, hp: number, ghost: number, sid: number, on: boolean, open: boolean, grown: number): void => {
    if (kind === 'wall' || kind === 'steel') { wallDraw(kind, x, z, hp, rot, ghost); return; }
    const d = STRUCTS[kind], [fw, fd] = footprint(kind, rot), cx = x + fw / 2, cz = z + fd / 2, k = hp / d.hp, turn = rot * Math.PI / 2;
    if (kind === 'gate') { const yaw = rot & 1 ? (cx > MID ? Math.PI / 2 : -Math.PI / 2) : (cz > MID ? 0 : Math.PI); put(open ? id('gate_open', 'gate_0') : id('gate_' + (k > 0.66 ? 0 : k > 0.3 ? 1 : 2), 'gate_0'), cx, 0, cz, yaw, 1, ghost); return; }
    if (kind === 'spikes' || kind === 'wire') { put(id(kind + '_' + (k > 0.5 ? 0 : 1), kind + '_0'), cx, 0, cz, (hash(x, z) & 1) * Math.PI / 2 * (kind === 'wire' ? 0 : 1) + (rot & 1 ? Math.PI / 2 : 0), 1, ghost); return; }
    if (kind === 'turret') { const y = turretYaw.get(sid) ?? outward(cx, cz), rc = recoil.get(sid) ?? 0; put(id('turret_base'), cx, 0, cz, outward(cx, cz), 1, ghost); put(id('turret_head'), cx - Math.sin(y) * rc * 0.05, 0, cz - Math.cos(y) * rc * 0.05, y, 1, ghost, on ? 1 : 0); return; }
    if (kind === 'lamp') { const y = lampYaw.get(sid) ?? outward(cx, cz); put(id('lamp_pole'), cx, 0, cz, 0, 1, ghost); put(id('lamp_head'), cx, 0, cz, y, 1, ghost, on ? 1.4 : 0); return; }
    if (kind === 'farm') { put(id('farm_' + grown, 'farm_0'), cx, 0, cz, turn, 1, ghost); return; }
    const other = kind === 'hq' && w.place ? w.place.hq : null; if (other) { put(k < 0.5 ? id(other + '_hurt', other, 'hq') : id(other, 'hq'), cx, 0, cz, 0, 1, ghost); return; } const hurt = k < 0.5 && has(kind + '_hurt'); put(hurt ? id(kind + '_hurt') : id(kind, kind === 'armoury' ? 'gen' : kind), cx, 0, cz, turn, 1, ghost, kind === 'gen' ? (on ? 1 : 0.1) : 1);
  };
  // things that do not stand there: what is in the hand, what will go up again. Walls among them look at each other
  const ghosts = (list: Ghost[]): void => { near.clear(); for (const g of list) if (wallLike(g.kind)) { const [fw, fd] = footprint(g.kind, g.rot); for (let j = 0; j < fd; j++) for (let i = 0; i < fw; i++) near.add((g.z + j) * SIZE + g.x + i); } for (const g of list) structDraw(g.kind, g.x, g.z, g.rot, g.hp, g.ghost, -1, false, false, 1); near.clear(); };
  const frame = (kind: StructKind, x: number, z: number, rot: number, c: V3, glow: number): void => { const d = STRUCTS[kind], [fw, fd] = footprint(kind, rot), n = R.propId['mark_' + d.w + 'x' + d.d], q = rot & 1; if (n !== undefined) R.prop(n, x + fw / 2, 0, z + fd / 2, q, 1 - q, 1, 1, 0, c[0], c[1], c[2], glow); };
  // the fire and the things around it stand on free ground, whatever gets built
  const roomy = (x: number, z: number, r: number): boolean => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => { const c = w.at(x + a, z + b); return !w.blocked(c) && !w.flatStruct(c); });
  let laid = -1, decor: { id: number; m: string; x: number; z: number; yaw: number }[] = [], fireOn = true;
  const settle = (): void => {
    if (laid === w.version.n) return; laid = w.version.n; let at: number[] | null = roomy(FIRE_HOME[0], FIRE_HOME[1], 0.8) ? FIRE_HOME : null; for (let r = 1.5; r < 15 && !at; r += 1.5) for (let k = 0; k < 12 && !at; k++) { const a = k / 12 * 6.283 + 0.4, x = FIRE_HOME[0] + Math.cos(a) * r, z = FIRE_HOME[1] + Math.sin(a) * r; if (roomy(x, z, 0.8)) at = [x, z]; } fireOn = !!at && (!w.place || !!w.place.hq); if (at) { FIRE[0] = at[0]; FIRE[2] = at[1]; }
    decor = []; for (const [m, x, z, yaw] of [...(!w.place ? DECOR : w.place.hq ? DECOR.filter(q => !HOMELY.includes(q[0])) : []), ...(at && (!w.place || w.place.hq) ? ROUND_FIRE.map(([n, a, b, y]) => [n, at![0] + a, at![1] + b, y] as [string, number, number, number]) : [])]) { const n = R.propId[m], g = pack.props[m]; if (n !== undefined && roomy(x, z, g ? Math.min(0.9, Math.max(g.size[0], g.size[2]) * 0.33) : 0.3)) decor.push({ id: n, m, x, z, yaw }); }
  };
  // hide = pieces in the hand, only a trace of them is left. lit = brighter ones, by id. fallen = show what will stand where the rubble lies
  const skip = new Set<string>();   // models that are not drawn now, for the films
  const draw = (o: { night: number; time: number; power: Set<number>; open: Set<number>; day: number; hour: number; broken?: { kind: StructKind; x: number; y: number; rot: number }[]; eye: V3; far: number; hide?: Set<number> | null; lit?: Map<number, number> | null; fallen?: boolean }): void => {
    settle(); const f2 = o.far * o.far, high = o.eye[1] > 110; for (const i of items) { if (skip.size && skip.has(i.m)) continue; if (high && i.h < 0.1 && i.m[0] !== 'r' && i.m !== 'water' && i.m !== 'hall_roof') continue; const dx = i.x - o.eye[0], dz = i.z - o.eye[2]; if (dx * dx + dz * dz < f2) R.prop(i.id, i.x, 0, i.z, i.sin, i.cos, i.s); }   // from high above leaves and manholes are smaller than a dot, the lines on the road are not
    const trace: Ghost[] = []; for (const s of w.structs) if (s.hp > 0) { if (o.hide && o.hide.has(s.id)) { trace.push({ kind: s.kind, x: s.x, z: s.y, rot: s.rot, hp: s.hp, ghost: 3 }); continue; } shine = o.lit && o.lit.get(s.id) || 1; structDraw(s.kind, s.x, s.y, s.rot, s.hp, 0, s.id, o.power.has(s.id), o.open.has(s.id), Math.min(2, Math.floor(((o.day + s.id * 0.37 + (o.hour - 7) / 12) % 3)))); shine = 1; if (s.lvl && s.lvl > 1 && !high) { const [fw, fd] = footprint(s.kind, s.rot); put(R.propId['mark_lvl' + s.lvl] ?? -1, s.x + (fw > 1 ? 0.45 : 0.1), 0, s.y + fd + 0.18, 0, fw * fd > 2 ? 1 : 0.7); } }
    for (const b of o.broken || []) { const [fw, fd] = footprint(b.kind, b.rot), big = fw * fd > 2; put(b.kind === 'steel' ? id('steel_down', 'wall_down') : b.kind === 'drum' ? id('drum_burnt') : b.kind === 'tower' ? id('tower_down', 'rubble') : b.kind === 'gen' ? id('gen_broken', 'rubble') : big && !wallLike(b.kind) ? id('rubble') : id('wall_down'), b.x + fw / 2, 0, b.y + fd / 2, hash(b.x, b.y), 1); if (b.kind === 'gate') for (const q of [-1, 1]) put(id('wall_down'), b.x + fw / 2 + (b.rot & 1 ? 0 : q), 0, b.y + fd / 2 + (b.rot & 1 ? q : 0), q, 1); if (o.fallen) trace.push({ kind: b.kind, x: b.x, z: b.y, rot: b.rot, hp: STRUCTS[b.kind].hp, ghost: 3 }); }
    if (trace.length) ghosts(trace);
    for (const q of decor) { const lamp = q.m === 'w_lantern'; put(q.id, q.x, lamp ? 0.78 : 0, q.z, q.yaw); if (lamp && o.night > 0.02) R.light(q.x, 1.1, q.z, 5, amber[0] * 0.9 * o.night, amber[1] * 0.75 * o.night, amber[2] * 0.55 * o.night); }
    // a lamp in every building one can walk into
    if (o.night > 0.02) for (const s of w.structs) { const at = s.hp > 0 && rooms[s.kind]; if (!at || Math.abs(s.x - o.eye[0]) > 60 || Math.abs(s.y - o.eye[2]) > 60) continue; const [fw, fd] = footprint(s.kind, s.rot), a = s.rot * Math.PI / 2, sn = Math.sin(a), cs = Math.cos(a), k = o.night * (s.hp < STRUCTS[s.kind].hp * 0.5 ? 0.35 : 1); R.light(s.x + fw / 2 + at[0] * cs + at[2] * sn, 2.1, s.y + fd / 2 + at[2] * cs - at[0] * sn, 4.6, amber[0] * 1.1 * k, amber[1] * 0.95 * k, amber[2] * 0.75 * k); }
    // our own lights: the window, the fire and the lantern
    flick += (0.8 + 0.35 * Math.sin(o.time * 11) * Math.sin(o.time * 7.3) - flick) * 0.2; const k = o.night; if (k > 0.02) { R.light(MID, 2.0, MID + 4.4, 11, amber[0] * 1.5 * k, amber[1] * 1.3 * k, amber[2] * 1.0 * k); if (fireOn) R.light(FIRE[0], FIRE[1] + 0.5, FIRE[2], 9, 2.1 * flick * k, 0.85 * flick * k, 0.22 * flick * k); }
  };
  const flameTick = (dt: number): void => { settle(); if (fireOn && has('firebarrel') && Math.random() < dt * 22) fx.flame(FIRE[0], FIRE[2], 0.16, fireY); }; const fireY = pack.props.firebarrel && pack.props.firebarrel.meta && (pack.props.firebarrel.meta as any).flame ? (pack.props.firebarrel.meta as any).flame[1] - 0.12 : 0.72;
  const byNo: string[] = []; for (const n in R.propId) byNo[R.propId[n]] = n;
  w.wear({ model: n => pack.props[n] || null, decor: () => { settle(); return decor.map((q): [string, number, number, number] => [q.m, q.x, q.z, q.yaw]); }, pieces: (s, open, tell) => { ear = (n, x, z, yaw, k) => { const m = pack.props[byNo[n]]; if (m) tell(m, x, z, yaw, k); }; structDraw(s.kind, s.x, s.y, s.rot, s.hp, 0, s.id, false, open, 0); ear = null; } });
  return { skip, draw, structDraw, wallDraw, ghosts, frame, settle, flameTick, put, id, has, turretYaw, lampYaw, recoil, outward, meta: (n: string): Record<string, any> => (pack.props[n] ? pack.props[n].meta || {} : {}), clampLevel: (v: number) => clamp(v, 0, 2) };
}
