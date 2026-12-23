// Draws the town and everything that was built, the same way by day and by night.
import { clamp, hexLin, LAMP } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, Renderer } from './render.ts';
import type { Struct, StructKind } from './types.ts';
import { STRUCTS } from './data.ts';
import { footprint, MID, wallLike } from './world.ts';
import type { World } from './world.ts';
import type { Fx } from './fx.ts';

export type Scene = ReturnType<typeof createScene>;
const DECOR: [string, number, number, number][] = [['firebarrel', 131.5, 133.6, 0], ['crates', 122.6, 130.2, 0.3], ['table_map', 134.4, 129.6, 1.2], ['bench_log', 133.2, 134.8, 0.9], ['bench_log', 129.6, 135.1, -0.5], ['washing_line', 121.2, 123.4, 1.57], ['bike', 133.2, 126.2, 1.4], ['barrow', 121.4, 121.6, 0.6], ['pallet', 120.4, 127.6, 0.2], ['tyres', 135.8, 124.2, 0], ['w_crate', 123.0, 132.0, 0.7], ['w_ammobox', 134.9, 130.6, 0.2], ['w_lantern', 134.3, 129.4, 0]];
export const FIRE: V3 = [131.5, 0.9, 133.6];
export function createScene(R: Renderer, pack: ModelPack, w: World, fx: Fx) {
  const has = (n: string): boolean => R.propId[n] !== undefined, amber = hexLin(LAMP), items = w.items.map(i => ({ ...i, id: R.propId[i.m], sin: Math.sin(i.yaw), cos: Math.cos(i.yaw) })).filter(i => i.id !== undefined);
  const id = (...names: string[]): number => { for (const n of names) if (R.propId[n] !== undefined) return R.propId[n]; return -1; };
  const put = (n: number, x: number, y: number, z: number, yaw: number, s = 1, ghost = 0, glow = 1, fade = 1): void => { if (n >= 0) R.prop(n, x, y, z, Math.sin(yaw), Math.cos(yaw), s, fade, ghost, 1, 1, 1, glow); };
  const turretYaw = new Map<number, number>(), lampYaw = new Map<number, number>(), recoil = new Map<number, number>(); let flick = 1;
  const wl = (x: number, z: number): boolean => { const s = w.structAt(x, z); return !!s && wallLike(s.kind); };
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
    const hurt = k < 0.5 && has(kind + '_hurt'); put(hurt ? id(kind + '_hurt') : id(kind), cx, 0, cz, turn, 1, ghost, kind === 'gen' ? (on ? 1 : 0.1) : 1);
  };
  const draw = (o: { night: number; time: number; power: Set<number>; open: Set<number>; day: number; hour: number; broken?: { kind: StructKind; x: number; y: number; rot: number }[]; eye: V3; far: number }): void => {
    const f2 = o.far * o.far; for (const i of items) { const dx = i.x - o.eye[0], dz = i.z - o.eye[2]; if (dx * dx + dz * dz < f2) R.prop(i.id, i.x, 0, i.z, i.sin, i.cos, i.s); }
    for (const s of w.structs) if (s.hp > 0) structDraw(s.kind, s.x, s.y, s.rot, s.hp, 0, s.id, o.power.has(s.id), o.open.has(s.id), Math.min(2, Math.floor(((o.day + s.id * 0.37 + (o.hour - 7) / 12) % 3))));
    for (const b of o.broken || []) { const [fw, fd] = footprint(b.kind, b.rot), big = fw * fd > 2; put(b.kind === 'steel' ? id('steel_down', 'wall_down') : b.kind === 'drum' ? id('drum_burnt') : b.kind === 'tower' ? id('tower_down', 'rubble') : b.kind === 'gen' ? id('gen_broken', 'rubble') : big && !wallLike(b.kind) ? id('rubble') : id('wall_down'), b.x + fw / 2, 0, b.y + fd / 2, hash(b.x, b.y), 1); if (b.kind === 'gate') for (const q of [-1, 1]) put(id('wall_down'), b.x + fw / 2 + (b.rot & 1 ? 0 : q), 0, b.y + fd / 2 + (b.rot & 1 ? q : 0), q, 1); }
    for (const [m, x, z, yaw] of DECOR) { const n = R.propId[m]; if (n !== undefined && !w.blocked(w.at(x, z)) && !w.flatStruct(w.at(x, z))) { const lamp = m === 'w_lantern'; put(n, x, lamp ? 0.78 : 0, z, yaw); if (lamp && o.night > 0.02) R.light(x, 1.1, z, 5, amber[0] * 0.9 * o.night, amber[1] * 0.75 * o.night, amber[2] * 0.55 * o.night); } }
    // our own lights: the window, the fire and the lantern
    flick += (0.8 + 0.35 * Math.sin(o.time * 11) * Math.sin(o.time * 7.3) - flick) * 0.2; const k = o.night; if (k > 0.02) { R.light(MID, 2.0, MID + 4.4, 11, amber[0] * 1.5 * k, amber[1] * 1.3 * k, amber[2] * 1.0 * k); R.light(FIRE[0], FIRE[1] + 0.5, FIRE[2], 9, 2.1 * flick * k, 0.85 * flick * k, 0.22 * flick * k); }
  };
  const flameTick = (dt: number): void => { if (has('firebarrel') && Math.random() < dt * 22) fx.flame(FIRE[0], FIRE[2], 0.16, fireY); }; const fireY = pack.props.firebarrel && pack.props.firebarrel.meta && (pack.props.firebarrel.meta as any).flame ? (pack.props.firebarrel.meta as any).flame[1] - 0.12 : 0.72;
  return { draw, structDraw, wallDraw, flameTick, put, id, has, turretYaw, lampYaw, recoil, outward, meta: (n: string): Record<string, any> => (pack.props[n] ? pack.props[n].meta || {} : {}), clampLevel: (v: number) => clamp(v, 0, 2) };
}
