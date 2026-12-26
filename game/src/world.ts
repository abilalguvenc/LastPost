// The town, the things you build, and the map the crowd follows. One cell = one metre, 256 x 256.
import { clamp, makeRng } from './math.ts';
import type { V3 } from './math.ts';
import { PLACE_ORDER, SITES, STRUCTS } from './data.ts';
import type { PlaceDef, PlaceId, Struct, StructKind } from './types.ts';
import { createSolids, cutShape, soArm, soBox, soShape, soWall, STEP_UP } from './solid.ts';
import type { Solids, SolidShape, SolidThing } from './solid.ts';
import type { PropModel } from './render.ts';

export const SIZE = 256, MID = 128, ZONE = 26, FAR_DIST = 1 << 28;
export interface TownItem { m: string; x: number; z: number; yaw: number; s: number; h: number; y?: number }   // y = how high it hangs, only for what is drawn and not touched
export interface RayHit { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; kind: 'none' | 'ground' | 'town' | 'struct'; id: number }
export type SizeInfo = (name: string) => { size: V3; solid: [number, number] | null } | null;
// what the pictures are made of (scene.ts knows), so that people and bullets meet the same things. pieces: every model a structure is drawn with
export interface Looks { model: (name: string) => PropModel | null; decor: () => [string, number, number, number][]; pieces: (s: Struct, open: boolean, tell: (m: PropModel, x: number, z: number, yaw: number, s: number) => void) => void }
export type World = ReturnType<typeof createWorld>;
const THIN = new Set(['tree_a', 'tree_b', 'tree_c', 'pine', 'power_pole', 'street_lamp', 'fence_iron', 'sign_road', 'sign_town', 'bicycle', 'gate_post', 'cape_fence', 'flood_mast', 'cape_pipes']);   // bullets pass
export const footprint = (kind: StructKind, rot: number): [number, number] => { const d = STRUCTS[kind]; return rot & 1 ? [d.d, d.w] : [d.w, d.d]; };
export const wallLike = (k: StructKind): boolean => k === 'wall' || k === 'steel' || k === 'gate';
// one can stand on whole cells of this: barricades, roofs, the tower. On everything else only where it really is
const cellFloor = (k: StructKind): boolean => { const d = STRUCTS[k]; return k === 'wall' || k === 'steel' || (d.solid && d.h > 1.75 && d.h < 5 && d.w * d.d > 1); };
// The roofs of the posts as they are drawn, in metres from the middle of the post, so that nobody floats, sinks or walks on air up there. tools/test-roofs.mjs compares every number with the triangles of the models
// y: how high one stands. up: there is a way up. on: what one can stand on (x0, z0, x1, z1, how high), whatever is more than a step above y is in the way. spots: where our people stand, clear of the edge and of what lies there
// hurt: how it looks with less than half of its strength. sunk: beyond this x and z the roof hangs down, so much per square metre
export interface HqRoof { y: number; up: boolean; on: number[][]; spots: [number, number][]; hurt?: { on: number[][]; sunk?: number[] } }
const wdSofa = [[-2.78, -1.93, -0.83, -1.07, 4.15], [-3.72, -1.57, -3.28, -1.13, 4.3], [-3.45, -2.75, -1.65, -2.35, 7.2], [-0.7, -1.5, 0.05, -0.65, 4.3], [-1.15, -0.72, -0.75, -0.28, 4.1], [-1.08, -2.73, -0.32, -2.08, 3.77], [0.18, -2.58, 0.52, -2.18, 7.7]], wdPort = [[-3.95, -2.95, 3.95, 2.93, 2.68], [-3.7, -2.7, 3.7, 2.72, 2.55], [-3.65, -2.7, 2.07, -0.15, 3.98], [2.4, -2.35, 3.3, -1.45, 3.28]];
export const HQ_ROOFS: Record<string, HqRoof> = {
  hq: { y: 3.6, up: true, on: [[-3.97, -2.95, 0.72, 0.65, 3.6], [0.57, -2.66, 3.97, 3.04, 3.6], ...wdSofa, [-0.42, -0.42, 0.68, 0.42, 4.7], [-3.65, 0.16, -0.72, 0.5, 3.86]], spots: [[1.1, 2.55], [2.3, 2.55], [3.5, 2.55], [3.55, 1.2], [3.55, 0], [3.55, -1.2], [3.4, -2.25], [2.2, -2.25], [1.2, -1], [-3.5, -0.5], [-2.4, -0.4], [1.05, 1.3], [1.05, 0.15]], hurt: { on: [[-3.97, -2.95, 0.72, 0.65, 3.6], [0.72, -2.66, 3.97, 1.8, 3.6], [0.95, 1.8, 3.6, 2.75, 3.6], ...wdSofa, [-0.85, -0.3, 0.35, 0.55, 4.7], [-2.7, 0.16, -0.85, 0.5, 3.86]], sunk: [-2, 1.85, 0.31] } },
  bunker: { y: 2.72, up: true, on: [[-3.82, -2.88, 3.8, 2.64, 2.72], [-3.65, -2.75, -2.05, -2.35, 3.08], [2.05, -2.75, 3.65, -2.35, 3.08], [-3.65, 2.15, -2.05, 2.55, 3.08], [2.05, 2.15, 3.65, 2.55, 3.08], [-3.1, -1.45, -2.6, -0.95, 3.01], [-3.1, 0.05, -2.6, 0.75, 2.99], [2.4, -1.25, 3.1, -0.55, 2.84]], spots: [[-3.1, 1.8], [-1.9, 1.8], [-0.65, 2.1], [0.65, 2.1], [1.9, 1.8], [3.1, 1.8], [3.3, 0.4], [3.3, -2], [2.1, -2], [0.9, -2.4], [-0.3, -2.4], [-1.6, -2.3], [-2.9, -2]], hurt: { on: [[-3.82, -2.88, 3.8, 2.64, 2.72], [-3.65, -2.75, -2.05, -2.35, 3.08], [-3.65, 2.12, -2.05, 2.55, 3.08], [-3.1, -1.4, -2.6, -0.95, 3.01], [-3.1, 0.05, -2.6, 0.75, 2.99], [2.4, -1.25, 3.1, -0.55, 2.84]], sunk: [1.7, 0.5, 0.135] } },
  harbour: { y: 2.55, up: true, on: wdPort, spots: [[-3.3, 2.3], [-2, 2.3], [-0.7, 2.3], [0.7, 2.3], [2, 2.3], [3.3, 2.3], [3.3, 1], [3.3, -0.3], [-3.3, 1], [-2, 0.9], [-0.7, 0.9], [0.7, 0.9], [2, 0.9]] },
  convoy: { y: 3, up: false, on: [[-3.55, -0.05, -1.88, 2.5, 3], [1.93, -0.05, 3.55, 2.5, 3]], spots: [], hurt: { on: [[-3.3, -0.05, -1.72, 2.5, 3], [1.93, -0.05, 3.55, 2.5, 3]] } },
  control_room: { y: 3, up: true, on: [[-3.95, -2.95, 3.95, 2.95, 3], [3.15, 2.2, 3.95, 2.95, 4.7]], hurt: { on: [[-3.95, -2.95, 3.95, 2.95, 3], [3.2, 2.2, 3.7, 2.7, 3.35]] }, spots: [[-3.3, 1.75], [-2, 2.3], [-0.7, 2.3], [0.7, 2.3], [2, 2.3], [2.8, 1.4], [3.3, 0.3], [3.3, -0.8], [3.3, -2.3], [1.2, -2.3], [-1.2, -2.3], [-3.3, -2.3], [-3.3, 0]] },
};

export function createWorld(seed: number, info: SizeInfo, place: PlaceDef | null = null) {   // place = somewhere else than the town, see places.ts
  const N = SIZE * SIZE, town = new Uint8Array(N), top = new Float32Array(N), cell = new Int16Array(N).fill(-1), over = new Int16Array(N).fill(-1), ring = new Uint8Array(N), items: TownItem[] = [], ground = new Uint8Array(N * 4), rnd = makeRng(seed ^ 0x51ed);
  // town: 0 free, 1 solid, 2 solid but bullets pass, 3 outside the map.   cell: solid structure, over: flat structure (spikes, wire, garden), ring: 1 = barricade or gate
  const list: (Struct | null)[] = []; let structs: Struct[] = []; const slotOf = new Map<number, number>();
  const at = (x: number, z: number): number => (z | 0) * SIZE + (x | 0);

  // ---------- roads and ground ----------
  const roadsX = place ? place.roadsX : [68, 142, 204], roadsZ = place ? place.roadsZ : [52, 112, 188];   // streets along x at these z, streets along z at these x
  const nearRoad = (x: number, z: number): number => { let d = 99; for (const r of roadsX) d = Math.min(d, Math.abs(z - r)); for (const r of roadsZ) d = Math.min(d, Math.abs(x - r)); return d; };
  const court = (x: number, z: number): boolean => !place && x > 115 && x < 142 && z > 118 && z < 139;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const k = (z * SIZE + x) * 4, d = nearRoad(x + 0.5, z + 0.5), c = court(x + 0.5, z + 0.5); ground[k] = d < 4.5 ? 255 : 0; ground[k + 2] = (d >= 4.5 && d < 6.5) || (c && d >= 4.5) ? 255 : 0; ground[k + 1] = d < 6.5 || c ? 0 : 215; const e = Math.hypot(x - MID, z - MID); if (e > 121) town[z * SIZE + x] = 3; }

  // ---------- town ----------
  const inZone = (x: number, z: number, m = 4): boolean => Math.abs(x - MID) < ZONE + m && Math.abs(z - MID) < ZONE + m;
  const cells = (x: number, z: number, w: number, d: number, yaw: number, pad = 0): number[] => { const s = Math.sin(yaw), c = Math.cos(yaw), hw = w / 2 + pad, hd = d / 2 + pad, r = Math.hypot(hw, hd) + 1, out: number[] = []; for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) continue; const a = i + 0.5 - x, b = j + 0.5 - z, u = a * c - b * s, v = a * s + b * c; if (Math.abs(u) <= hw && Math.abs(v) <= hd) out.push(j * SIZE + i); } return out; };
  const put = (m: string, x: number, z: number, yaw: number, o: { road?: boolean; pad?: number; s?: number; zone?: boolean } = {}): boolean => {
    const f = info(m); if (!f) return false; const s = o.s ?? 1, w = f.size[0] * s, d = f.size[2] * s, use = cells(x, z, w * 0.98, d * 0.98, yaw, o.pad ?? 0.5); if (!use.length) return false;
    for (const c of use) { if (town[c] || front[c]) return false; const i = c % SIZE, j = (c / SIZE) | 0; if (!o.zone && inZone(i, j)) return false; if (!o.road && nearRoad(i + 0.5, j + 0.5) < 6.2) return false; }
    if (f.solid) { let hit = cells(x, z, f.solid[0] * s, f.solid[1] * s, yaw); if (!hit.length) hit = [at(x, z)]; for (const c of hit) { town[c] = THIN.has(m) ? 2 : 1; top[c] = f.size[1] * s; } }
    items.push({ m, x, z, yaw, s, h: f.size[1] * s }); return true;
  };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const big = (m: string, x: number, z: number, yaw: number): void => { for (let k = 0; k < 40; k++) if (put(m, x + (rnd() - 0.5) * k * 0.8, z + (rnd() - 0.5) * k * 0.8, yaw, { pad: 1 })) return; };
  // the nine places people are sent to stand first, so every town has them in the same spot. sites = where they ended up
  const front = new Uint8Array(N);   // the ground before their doors and gates, nothing may stand there
  const sites = {} as Record<PlaceId, { x: number; z: number; yaw: number; model: string }>;
  const flat = (m: string, x: number, z: number, yaw: number, s = 1, y = 0): void => { if (info(m)) items.push({ m, x, z, yaw, s, h: 0.02, y }); };
  const blocks: [number, number, number, number, number][] = [];   // ground nobody gets onto although nothing stands there, like water
  if (place) {
    const each = (x0: number, z0: number, x1: number, z1: number, f: (c: number) => void): void => { for (let j = Math.max(0, Math.round(z0)); j < Math.min(SIZE, Math.round(z1)); j++) for (let i = Math.max(0, Math.round(x0)); i < Math.min(SIZE, Math.round(x1)); i++) f(j * SIZE + i); };
    place.build({
      rnd, put, flat, set: (m, x, z, yaw, s = 1) => { const f = info(m); if (!f) return; if (f.solid) { let hit = cells(x, z, f.solid[0] * s, f.solid[1] * s, yaw); if (!hit.length) hit = [at(x, z)]; for (const c of hit) if (town[c] !== 1) { town[c] = THIN.has(m) ? 2 : 1; top[c] = f.size[1] * s; } } items.push({ m, x, z, yaw, s, h: f.size[1] * s }); },
      paint: (x0, z0, x1, z1, kind) => each(x0, z0, x1, z1, c => { ground[c * 4] = kind === 'road' ? 255 : 0; ground[c * 4 + 1] = kind === 'grass' ? 215 : 0; ground[c * 4 + 2] = kind === 'paved' ? 255 : 0; }),
      block: (x0, z0, x1, z1, how) => { blocks.push([x0, z0, x1, z1, how]); each(x0, z0, x1, z1, c => { if (town[c] !== 1) { town[c] = how; top[c] = how === 1 ? 4 : 0.4; } }); },
    });
    // strangers come and go along the streets: nine points far out on them take the part of the nine places
    const ends: [number, number][] = []; for (const r of roadsX) for (const x of [26, 230]) ends.push([x, r]); for (const r of roadsZ) for (const z of [26, 230]) ends.push([r, z]); const good = ends.filter(([x, z]) => !town[at(x, z)] && Math.hypot(x - MID, z - MID) < 116); for (let k = 0; good.length < 1 && k < 400; k++) { const q = k * 2.4, r = 100 - k * 0.15, x = MID + Math.sin(q) * r, z = MID + Math.cos(q) * r; if (!town[at(x, z)]) good.push([x, z]); }
    PLACE_ORDER.forEach((id, k) => { const [x, z] = good[k % Math.max(1, good.length)] ?? [MID, MID + 60]; sites[id] = { x, z, yaw: Math.atan2(MID - x, MID - z), model: '' }; });
  } else {
  for (const id of PLACE_ORDER) { const q = SITES[id], m = q.models.find(n => info(n)) ?? q.models[0], n = items.length; if (q.street) put(m, q.x, q.z, q.yaw, { road: true, pad: 0.2 }); else big(m, q.x, q.z, q.yaw); const it = items.length > n ? items[n] : null; sites[id] = { x: it ? it.x : q.x, z: it ? it.z : q.z, yaw: q.yaw, model: m }; }
  for (const id of PLACE_ORDER) { const q = sites[id], f = info(q.model), k = SITES[id].street ? 0 : 2; if (f) for (const c of cells(q.x + Math.sin(q.yaw) * k, q.z + Math.cos(q.yaw) * k, f.size[0] - 1, f.size[2] + (k ? 4 : 8), q.yaw)) front[c] = 1; }   // 4 m deep, for the roadblock on both sides
  big('chapel', 88, 86, Math.PI / 2); big('water_tower', 210, 90, 0); big('pub', 97, 154, Math.PI); big('silo', 34, 120, 0); big('ruin_a', 166, 118, Math.PI / 2); big('ruin_b', 126, 172, 0);
  const homes = ['house_a', 'house_b', 'house_c', 'house_d', 'terrace', 'house_a', 'house_b', 'shopfront_a', 'house_c', 'shopfront_b', 'ruin_a', 'house_d', 'pub'];
  const row = (alongX: boolean, road: number, side: 1 | -1): void => { let p = 16 + rnd() * 6; while (p < 240) { const m = pick(homes), f = info(m); if (!f) { p += 10; continue; } const w = f.size[0], d = f.size[2], q = road + side * (6.6 + d / 2 + 0.4 + rnd() * 2.4), yaw = alongX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2); put(m, alongX ? p + w / 2 : q, alongX ? q : p + w / 2, yaw, { pad: 0.6 }); p += w + 1.6 + rnd() * 5; } };
  for (const r of roadsX) { row(true, r, 1); row(true, r, -1); } for (const r of roadsZ) { row(false, r, 1); row(false, r, -1); }
  const cars = ['car_a', 'car_b', 'car_c', 'car_wreck', 'van', 'car_a', 'car_b', 'bus', 'tractor', 'ambulance', 'army_truck', 'car_c'];
  for (let k = 0; k < 46; k++) { const along = rnd() < 0.5, r = along ? pick(roadsX) : pick(roadsZ), p = 20 + rnd() * 216, off = (rnd() < 0.5 ? -1 : 1) * (2.6 + rnd() * 1.6), yaw = (along ? Math.PI / 2 : 0) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() < 0.25 ? (rnd() - 0.5) * 1.5 : (rnd() - 0.5) * 0.16); put(pick(cars), along ? p : r + off, along ? r + off : p, yaw, { road: true, pad: 0.4 }); }
  for (const [m, x, z, y] of [['bus', 164, 145, 1.35], ['car_b', 92, 139, 1.8], ['car_a', 115, 92, 0.3], ['army_truck', 109, 166, 3.0], ['barrier', 160, 139, 1.5], ['sign_town', 158, 149, 1.57], ['phone_box', 121, 95.5, 1.57], ['bus_shelter', 104.6, 98, 1.57]] as [string, number, number, number][]) put(m, x, z, y, { road: true, pad: 0.1 });
  for (const r of roadsX) for (let x = 14; x < 244; x += 23) { put('street_lamp', x, r - 5.6, 0, { road: true, pad: 0 }); if (x % 2) put('power_pole', x + 9, r + 6.9, Math.PI / 2, { pad: 0, road: true }); }
  for (const r of roadsZ) for (let z = 14; z < 244; z += 25) put('street_lamp', r + 5.6, z, -Math.PI / 2, { road: true, pad: 0 });
  for (let k = 0; k < 230; k++) { const x = 14 + rnd() * 228, z = 14 + rnd() * 228; put(pick(['tree_a', 'tree_b', 'tree_c', 'pine', 'tree_a', 'tree_c', 'bush', 'stump', 'haystack']), x, z, rnd() * 6.28, { pad: 0.2, s: 0.85 + rnd() * 0.35 }); }
  for (let k = 0; k < 120; k++) { const along = rnd() < 0.5, x = Math.round(16 + rnd() * 224), z = Math.round(16 + rnd() * 224), m = pick(['hedge', 'fence_wood', 'wall_brick', 'fence_wood', 'hedge']); for (let i = 0; i < 3 + rnd() * 4; i++) put(m, along ? x + i * 2 : x + 0.5, along ? z + 0.5 : z + i * 2, along ? 0 : Math.PI / 2, { pad: 0 }); }   // half a metre across: then every piece closes both of its cells
  for (let k = 0; k < 170; k++) put(pick(['dustbins', 'bin', 'bench', 'bicycle', 'suitcase', 'pram', 'cones', 'tyres_pile', 'skip', 'sign_road', 'post_box', 'shed', 'dustbins']), 14 + rnd() * 228, 14 + rnd() * 228, rnd() * 6.28, { pad: 0.1, road: rnd() < 0.55 });
  for (const r of roadsX) for (let x = 12; x < 246; x += 5) if (!roadsZ.some(q => Math.abs(q - x) < 7)) flat('road_dash', x, r, Math.PI / 2);
  for (const r of roadsZ) for (let z = 12; z < 246; z += 5) if (!roadsX.some(q => Math.abs(q - z) < 7)) flat('road_dash', r, z, 0);
  for (const [x, z, y] of [[104.5, 142, 1.57], [119.5, 142, 1.57], [112, 134.5, 0], [112, 149.5, 0]]) flat('road_stop', x, z, y);
  for (let k = 0; k < 90; k++) flat('leaves', 20 + rnd() * 216, 20 + rnd() * 216, rnd() * 6.28, 0.7 + rnd() * 0.8); for (let k = 0; k < 14; k++) flat('manhole', pick(roadsZ) + 1.4, 20 + rnd() * 216, rnd() * 6);
  }
  // soft dark ground next to everything solid
  const shadeGround = (): void => { const a = new Float32Array(N), b = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = town[i] === 1 || cell[i] >= 0 ? 1 : 0; for (let p = 0; p < 2; p++) { for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) { const i = z * SIZE + x; b[i] = (a[i] * 2 + a[i - 1] + a[i + 1] + a[i - SIZE] + a[i + SIZE]) / 6; } a.set(b); } for (let i = 0; i < N; i++) ground[i * 4 + 3] = clamp(a[i] * 300, 0, 255); };

  // ---------- things you build ----------
  const wipe = (): void => { cell.fill(-1); over.fill(-1); ring.fill(0); list.length = 0; slotOf.clear(); };
  const roof: HqRoof = HQ_ROOFS[(place ? place.hq : 'hq') || ''] || { y: STRUCTS.hq.h, up: false, on: [[-4, -3, 4, 3, STRUCTS.hq.h]], spots: [] }, roofNow = (s: Struct): { on: number[][]; sunk?: number[] } => (s.hp < STRUCTS.hq.hp / 2 && roof.hurt) || roof;
  const tall = (k: StructKind): number => k === 'hq' ? roof.y : STRUCTS[k].h;   // where one stands on it
  const stamp = (s: Struct): void => { const d = STRUCTS[s.kind], [w, h] = footprint(s.kind, s.rot), k = list.length; list.push(s); slotOf.set(s.id, k); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(s.x + i, s.y + j); if (d.solid && !(s.kind === 'hq' && !s.rot && i < 4 && j > 3)) { cell[c] = k; top[c] = tall(s.kind); ring[c] = wallLike(s.kind) ? 1 : 0; } else over[c] = k; } };
  let off: string[] = []; const sync = (all: Struct[], gone: string[] = []): void => { off = gone; structs = all; wipe(); for (const s of all) if (s.hp > 0) stamp(s); shadeGround(); version.n++; };
  const version = { n: 0 };
  const canPlace = (kind: StructKind, x: number, z: number, rot: number): string | null => {
    const [w, h] = footprint(kind, rot); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = x + i, b = z + j; if (Math.abs(a + 0.5 - MID) > ZONE || Math.abs(b + 0.5 - MID) > ZONE) return place ? 'Too far out.' : 'Too far from the post.'; const c = at(a, b); if (place && place.only && !place.only.includes(kind)) return 'There is no time to build that here.'; if (town[c]) return 'Something is in the way.'; if (cell[c] >= 0 || over[c] >= 0) { const q = cell[c] >= 0 ? list[cell[c]] : null; if (kind === 'steel' && q && q.kind === 'wall') continue;   /* steel takes the place of a barricade */ return 'There is already something here.'; } } return null;
  };
  const lift = (id: number): void => { const k = slotOf.get(id); if (k === undefined) return; const s = list[k]; if (s) { const [w, h] = footprint(s.kind, s.rot); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(s.x + i, s.y + j); if (cell[c] === k) { cell[c] = -1; top[c] = ring[c] = 0; } if (over[c] === k) over[c] = -1; } } list[k] = null; slotOf.delete(id); version.n++; };
  const structAt = (x: number, z: number): Struct | null => { const c = at(x, z), k = cell[c] >= 0 ? cell[c] : over[c]; return k >= 0 ? list[k] : null; };
  const solidStruct = (c: number): Struct | null => cell[c] >= 0 ? list[cell[c]] : null;
  const flatStruct = (c: number): Struct | null => over[c] >= 0 ? list[over[c]] : null;
  const byId = (id: number): Struct | null => { const k = slotOf.get(id); return k === undefined ? null : list[k]; };
  const middle = (s: Struct): [number, number] => { const [w, h] = footprint(s.kind, s.rot); return [s.x + w / 2, s.y + h / 2]; };

  // ---------- the map of ways: how far is it from every cell to the nearest person, through or around walls ----------
  const STEP = [10, 10, 10, 10, 14, 14, 14, 14], OX = [1, -1, 0, 0, 1, 1, -1, -1], OZ = [0, 0, 1, -1, 1, -1, 1, -1], OW = OZ.map(z => z * SIZE);
  let dist = new Int32Array(N).fill(FAR_DIST), next = new Int32Array(N).fill(FAR_DIST); const head = new Int32Array(1024), eNext = new Int32Array(N * 6), eCell = new Int32Array(N * 6); let pool = 0, live = 0, d0 = 0, busy = false; const pen = new Int32Array(N);
  // for the crowd it costs a little more close to houses, so that they take corners wide, and where many of them are already, so that some go round the other side. throng = how much more in each block of 4 by 4 m
  const throng = new Uint8Array(64 * 64); let hug: Uint8Array | null = null; const hugs = (): Uint8Array => { const h = new Uint8Array(N); for (let z = 4; z < SIZE - 4; z++) for (let x = 4; x < SIZE - 4; x++) if (town[z * SIZE + x] === 1 && top[z * SIZE + x] > 1.4) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = Math.max(Math.abs(i), Math.abs(j)), c = (z + j) * SIZE + x + i; h[c] = Math.max(h[c], q < 2 ? 9 : q < 3 ? 5 : 2); } return h; };
  // pen: what it costs to break through a cell, below zero = nobody gets through
  const wallCost = (s: Struct): number => 45 + Math.min(420, s.hp * 0.42);
  const startFlow = (goals: { x: number; z: number; d: number }[]): void => { hug = hug || hugs(); next.fill(FAR_DIST); head.fill(-1); pool = live = d0 = 0; for (let i = 0; i < N; i++) { const k = cell[i]; pen[i] = town[i] ? -1 : k >= 0 && list[k] ? wallCost(list[k]!) : 0; } for (let i = 0; i < SIZE; i++) pen[i] = pen[N - 1 - i] = pen[i * SIZE] = pen[i * SIZE + SIZE - 1] = -1; for (const g of goals) { const c = at(clamp(g.x, 1, SIZE - 2), clamp(g.z, 1, SIZE - 2)); if (g.d < next[c]) { next[c] = g.d; eCell[pool] = c; eNext[pool] = head[g.d & 1023]; head[g.d & 1023] = pool++; live++; } } busy = true; };
  // works off part of the map so that no picture is late. Returns true when a new map is ready
  const flowWork = (amount: number): boolean => {
    if (!busy) return false; let done = 0;
    while (live > 0) {
      const e = head[d0 & 1023]; if (e < 0) { d0++; continue; } head[d0 & 1023] = eNext[e]; live--; const c = eCell[e]; if (next[c] !== d0) continue; if (++done > amount) { eNext[e] = head[d0 & 1023]; head[d0 & 1023] = e; live++; return false; }
      const here = Math.max(0, pen[c]), more = hug![c] + throng[((c >> 8) >> 2) * 64 + ((c & 255) >> 2)];
      for (let k = 0; k < 8; k++) { const m = c + OX[k] + OW[k], p = pen[m]; if (p < 0 || (k > 3 && (here | p | pen[c + OX[k]] | pen[c + OW[k]]) !== 0)) continue; const nd = d0 + STEP[k] + here + more; if (nd < next[m] && pool < N * 6) { next[m] = nd; eCell[pool] = m; eNext[pool] = head[nd & 1023]; head[nd & 1023] = pool++; live++; } }
    }
    const t = dist; dist = next; next = t; busy = false; return true;
  };
  const flowNow = (goals: { x: number; z: number; d: number }[]): void => { startFlow(goals); flowWork(1e9); };
  const flowDist = (c: number): number => dist[c];
  // the best neighbour of a cell, or -1: nobody gets on from here, or it is the goal
  const flowNext = (c: number): number => { const cx = c % SIZE, cz = (c / SIZE) | 0, d = dist[c]; if (d >= FAR_DIST || d === 0) return -1; let best = -1, bd = d; for (let k = 0; k < 8; k++) { const m = (cz + OZ[k]) * SIZE + cx + OX[k]; if (dist[m] < bd && !(k > 3 && (town[cz * SIZE + cx + OX[k]] || town[(cz + OZ[k]) * SIZE + cx]))) { bd = dist[m]; best = m; } } return best; };
  // the direction downhill from a point, smooth between cells. Returns the index of the best neighbour, or -1
  const flowDir = (x: number, z: number, out: Float32Array): number => {
    const best = flowNext((z | 0) * SIZE + (x | 0)); if (best < 0) { out[0] = out[1] = 0; return -1; } const tx = (best % SIZE) + 0.5 - x, tz = ((best / SIZE) | 0) + 0.5 - z, l = Math.sqrt(tx * tx + tz * tz) || 1; out[0] = tx / l; out[1] = tz / l; return best;
  };
  // short ways for our own people: around everything solid (they may use gates)
  const path = (x0: number, z0: number, x1: number, z1: number): [number, number][] | null => {
    const R = place && !place.hq ? 64 : 44, ox = MID - R, W2 = R * 2, inb = (x: number, z: number): boolean => x >= ox && z >= ox && x < ox + W2 && z < ox + W2; const a = [x0 | 0, z0 | 0], b = [x1 | 0, z1 | 0]; if (!inb(a[0], a[1]) || !inb(b[0], b[1])) return null; const from = new Int32Array(W2 * W2).fill(-2), id = (x: number, z: number): number => (z - ox) * W2 + x - ox, q = [id(b[0], b[1])]; from[q[0]] = -1;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W2 + ox, z = ((c / W2) | 0) + ox; if (x === a[0] && z === a[1]) { const out: [number, number][] = []; let k = c; while (from[k] >= 0) { k = from[k]; out.push([k % W2 + ox + 0.5, ((k / W2) | 0) + ox + 0.5]); } return out; } for (let k = 0; k < 8; k++) { const nx = x + OX[k], nz = z + OZ[k]; if (!inb(nx, nz)) continue; const n = id(nx, nz); if (from[n] !== -2) continue; const free = (u: number, v: number): boolean => { const m = v * SIZE + u, s = solidStruct(m); return !town[m] && (!s || s.kind === 'gate') || (u === a[0] && v === a[1]); }; if (!free(nx, nz) || (k > 3 && (!free(nx, z) || !free(x, nz)))) continue; from[n] = c; q.push(n); } } return null;
  };
  // the way a team takes from the post to a place, along the streets where it can. Points two metres apart, the first one at the gate
  const ways = new Map<PlaceId, [number, number][]>(); let wayFrom: Int32Array | null = null;
  const street = (id: PlaceId): [number, number][] => {
    const old = ways.get(id); if (old) return old;
    if (!wayFrom) {   // once for the whole town: the cheapest way from the crossing to every cell, streets are cheap
      const from = new Int32Array(N).fill(-2), cost = new Float64Array(N).fill(1e12), s0 = at(MID + 0.5, MID + ZONE - 8), heap: [number, number][] = [[0, s0]]; cost[s0] = 0; from[s0] = -1; const near = new Float32Array(N); for (let i = 0; i < N; i++) near[i] = nearRoad(i % SIZE + 0.5, ((i / SIZE) | 0) + 0.5);
      const push = (c: number, i: number): void => { let k = heap.push([c, i]) - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
      const pop = (): [number, number] => { const r = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return r; };
      while (heap.length) { const [c, i] = pop(); if (c > cost[i]) continue; const x = i % SIZE, z = (i / SIZE) | 0; for (let k = 0; k < 8; k++) { const nx = x + OX[k], nz = z + OZ[k]; if (nx < 1 || nz < 1 || nx > SIZE - 2 || nz > SIZE - 2) continue; const m = nz * SIZE + nx; if (town[m] === 3) continue; const d = near[m], q = c + STEP[k] * (town[m] ? 30 : d < 4.6 ? 1 : d < 6.6 ? 1.3 : 3); if (q < cost[m]) { cost[m] = q; from[m] = i; push(q, m); } } }
      wayFrom = from;
    }
    const q = sites[id], out: [number, number][] = [], door = [q.x + Math.sin(q.yaw) * 7, q.z + Math.cos(q.yaw) * 7]; let c = at(clamp(door[0], 2, SIZE - 3), clamp(door[1], 2, SIZE - 3)); if (wayFrom[c] === -2) c = at(q.x, q.z);
    for (let n = 0; c >= 0 && n < 900; n++) { if (n % 2 === 0) out.push([c % SIZE + 0.5, ((c / SIZE) | 0) + 0.5]); c = wayFrom[c]; } out.reverse(); ways.set(id, out); return out;
  };
  // the nearest free ground for a new building, with a metre of air around it
  const room = (kind: StructKind, x0: number, z0: number): { x: number; z: number } | null => { const [fw, fd] = footprint(kind, 0); let best: { x: number; z: number } | null = null, bd = 1e9; for (let z = MID - ZONE + 1; z < MID + ZONE - fd; z++) for (let x = MID - ZONE + 1; x < MID + ZONE - fw; x++) { const d = Math.hypot(x + fw / 2 - x0, z + fd / 2 - z0); if (d >= bd || canPlace(kind, x, z, 0)) continue; let air = true; for (let j = -1; j <= fd && air; j++) for (let i = -1; i <= fw && air; i++) { const c = at(x + i, z + j); if (town[c] || cell[c] >= 0 || over[c] >= 0) air = false; } if (air) { bd = d; best = { x, z }; } } return best; };
  // can the infected simply walk in? Counts the openings and gives one way in
  // yard = the ground inside the ring
  const openings = (): { n: number; places: [number, number][]; way: [number, number][]; yard: Uint8Array } => {
    const block = new Uint8Array(N), places: [number, number][] = [], yard = new Uint8Array(N); let way: [number, number][] = [];
    for (let round = 0; round < 9; round++) {
      const from = new Int32Array(N).fill(-2), q: number[] = []; for (const s of structs) if (s.kind === 'hq' && s.hp > 0) { const [w, h] = footprint('hq', s.rot); for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) { const c = at(s.x + i, s.y + j); if (cell[c] < 0 && from[c] === -2) { from[c] = -1; q.push(c); } } }
      let end = -1; for (let h = 0; h < q.length && end < 0; h++) { const c = q[h], x = c % SIZE, z = (c / SIZE) | 0; if (Math.abs(x - MID) > ZONE + 3 || Math.abs(z - MID) > ZONE + 3) { end = c; break; } for (let k = 0; k < 8; k++) { const nx = x + OX[k], nz = z + OZ[k], n = nz * SIZE + nx; if (from[n] !== -2 || block[n] || town[n] || cell[n] >= 0) continue; if (k > 3 && (cell[z * SIZE + nx] >= 0 || cell[nz * SIZE + x] >= 0 || block[z * SIZE + nx] || block[nz * SIZE + x])) continue; from[n] = c; q.push(n); } }
      if (end < 0) { const a = MID - ZONE - 3, b = MID + ZONE + 3, out = new Uint8Array(N), o: number[] = []; for (let k = a; k <= b; k++) for (const c of [a * SIZE + k, b * SIZE + k, k * SIZE + a, k * SIZE + b]) if (!out[c]) { out[c] = 1; o.push(c); } for (let h = 0; h < o.length; h++) for (const d of [1, -1, SIZE, -SIZE]) { const c = o[h] + d, x = c % SIZE, z = (c / SIZE) | 0; if (x < a || x > b || z < a || z > b || out[c] || cell[c] >= 0) continue; out[c] = 1; o.push(c); } for (let z = a; z <= b; z++) for (let x = a; x <= b; x++) { const c = z * SIZE + x; if (!out[c] && cell[c] < 0) yard[c] = 1; } for (const c of q) yard[c] = 1; break; } const line: number[] = []; for (let c = end; c >= 0; c = from[c]) line.push(c); let best = line[line.length >> 1], bd = 99; for (const c of line) { const x = c % SIZE, z = (c / SIZE) | 0; let m = 99; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const s = solidStruct((z + j) * SIZE + x + i); if (s && wallLike(s.kind)) m = Math.min(m, Math.hypot(i, j)); } if (m < bd) { bd = m; best = c; } }
      // the ring belongs in the middle of the gap, in the row of the wall
      const wallAt = (c: number): boolean => { const s = solidStruct(c); return !!s && wallLike(s.kind); }; let px = best % SIZE + 0.5, pz = ((best / SIZE) | 0) + 0.5, wide = 10;
      for (const c of line) for (const d of [1, SIZE]) { let a = 1, b = 1; while (a < 10 && !wallAt(c - a * d)) a++; while (b < 10 && !wallAt(c + b * d)) b++; if (a > 9 || b > 9 || a + b - 1 >= wide) continue; wide = a + b - 1; const m = (b - a) / 2; best = c + Math.round(m) * d; px = c % SIZE + 0.5 + (d === 1 ? m : 0); pz = ((c / SIZE) | 0) + 0.5 + (d === 1 ? 0 : m); }
      const bx = best % SIZE, bz = (best / SIZE) | 0; places.push([px, pz]); if (!round) way = line.map(c => [c % SIZE + 0.5, ((c / SIZE) | 0) + 0.5]); const r = Math.min(6, bd + 1.6); for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) if (i * i + j * j <= r * r) block[(bz + j) * SIZE + bx + i] = 1; if (bd > 90) break;
    } for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) if (i * i + j * j < 82) yard[(MID + j) * SIZE + MID + i] = 1; return { n: places.length, places, way, yard };
  };

  // ---------- what one really bumps into (solid.ts). Made when the first night begins. Building and the big map of ways stay with whole cells ----------
  let looks: Looks | null = null, fine: Solids | null = null, fitted = -1, beat = 0; const wear = (l: Looks): void => { looks = l; };
  type Piece = [PropModel, number, number, number, number]; interface Worn { s: Struct; key: number; got: Piece[]; near: number; things: SolidThing[] } const worn = new Map<number, Worn>(), decorOn: SolidThing[] = [], boxes = new Map<string, SolidShape>();
  const boxOf = (w: number, d: number, y0: number, y1: number): SolidShape => { const k = [w, d, y0, y1].join(); let b = boxes.get(k); if (!b) boxes.set(k, b = cutShape(soBox(-w / 2, w / 2, y0, y1, -d / 2, d / 2))); return b; }, wallAtCell = (x: number, z: number): boolean => ring[at(x, z)] === 1;
  // puts on what a structure looks like right now. A test without pictures gets plain boxes, one for every cell
  const dress = (s: Struct, open: boolean, key: number): void => {
    const F = fine!, old = worn.get(s.id), wall = s.kind === 'wall' || s.kind === 'steel', got: Piece[] = [], near = wall ? (wallAtCell(s.x + 1, s.y) ? 1 : 0) | (wallAtCell(s.x - 1, s.y) ? 2 : 0) | (wallAtCell(s.x, s.y + 1) ? 4 : 0) | (wallAtCell(s.x, s.y - 1) ? 8 : 0) : 0; if (looks) looks.pieces(s, open, (m, x, z, yaw, k) => got.push([m, x, z, yaw, k]));
    if (old && old.near === near && old.got.length === got.length && got.every((p, i) => { const q = old.got[i]; return p[0] === q[0] && Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 0.12 && Math.abs(p[3] - q[3]) < 0.1; })) { old.key = key; return; }
    if (old) for (const q of old.things) F.drop(q); const things: SolidThing[] = [], o = { id: s.id, top: tall(s.kind) - (s.kind === 'hq' ? 0.2 : 0), fix: cellFloor(s.kind), low: wallLike(s.kind) }; worn.set(s.id, { s, key, got, near, things });
    if (s.kind === 'hq') { const [w, h] = footprint('hq', s.rot); for (const [a, b, c, d, y] of roofNow(s).on) if (y > roof.y + STEP_UP) things.push(F.add(boxOf(c - a, d - b, 0, y), s.x + (w + a + c) / 2, s.y + (h + b + d) / 2, 0, 1, { ...o, top: y, shot: false })); }   // what stands on the roof is in the way up there
    if (!got.length) { const [w, h] = footprint(s.kind, s.rot), low = s.kind === 'tower' ? 3.1 : 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(s.x + i, s.y + j); if (cell[c] < 0 || list[cell[c]] !== s) continue; if (s.kind !== 'gate') things.push(F.add(boxOf(1, 1, 0, tall(s.kind)), s.x + i + 0.5, s.y + j + 0.5, 0, 1, { ...o, shot: !low })); if (low || s.kind === 'gate') things.push(F.add(boxOf(1, 1, low, low ? 4.2 : tall(s.kind)), s.x + i + 0.5, s.y + j + 0.5, 0, 1, { ...o, walk: false })); } return; }
    got.forEach(([m, x, z, yaw, k], i) => things.push(F.add(soShape(m), x, z, yaw, k, { ...o, walk: !o.low && !i })));   // only the first piece stands on the ground, heads turn
    if (s.kind === 'gate') looks!.pieces(s, true, (m, x, z, yaw, k) => { things.push(F.add(soShape(m), x, z, yaw, k, { ...o, shot: false })); });   // it opens for our people
    else if (wall && got.length === 1) things.push(F.add(soWall(got[0][0]), got[0][1], got[0][2], got[0][3], 1, { ...o, shot: false })); else if (wall) { [0, Math.PI, -Math.PI / 2, Math.PI / 2].forEach((yaw, i) => { if (near >> i & 1) things.push(F.add(soArm(), s.x + 0.5, s.y + 0.5, yaw, 1, { ...o, shot: false })); }); for (const [m, x, z, yaw, k] of got) if (m.size[0] > 0.9) things.push(F.add(soWall(m), x, z, yaw, k, { ...o, shot: false })); }   // a corner that is nearly broken shows two crossed pieces
  };
  const things = new Map<TownItem, SolidThing>(), taken = new Set<TownItem>();   // what stands in the town, and what of it was blown up
  // keeps it true: called with every step of the night. gates = the open ones
  const fit = (gates?: Set<number>): Solids => {
    if (!fine) { const F = fine = createSolids({ town, cell, ring }); for (const i of items) { if (i.h < 0.1) continue; const m = looks && looks.model(i.m), f = m ? null : info(i.m); if (m) things.set(i, F.add(soShape(m), i.x, i.z, i.yaw, i.s, { top: i.h })); else if (f && f.solid) things.set(i, F.add(boxOf(f.solid[0], f.solid[1], 0, f.size[1]), i.x, i.z, i.yaw, i.s, { top: i.h })); } for (const [x0, z0, x1, z1, how] of blocks) F.add(boxOf(x1 - x0, z1 - z0, 0, how === 2 ? 0.9 : 4), (x0 + x1) / 2, (z0 + z1) / 2, 0, 1, { top: how === 2 ? 0.9 : 4, walk: true, shot: how !== 2 }); }
    const all = fitted !== version.n; beat++; if (all) { fitted = version.n; for (const [id, q] of worn) if (byId(id) !== q.s || q.s.hp <= 0) { for (const p of q.things) fine.drop(p); worn.delete(id); }
      for (const q of decorOn) fine.drop(q); decorOn.length = 0; if (looks) for (const [n, x, z, yaw] of looks.decor()) { const m = looks.model(n); if (m && m.size[1] > 0.35) decorOn.push(fine.add(soShape(m), x, z, yaw, 1, { top: m.size[1] })); } }   // crates, table, fire: they make room for buildings, so they are asked again every time
    for (const s of list) { if (!s || s.hp <= 0 || !STRUCTS[s.kind].solid) continue; const open = !!gates && gates.has(s.id), key = Math.floor(s.hp / STRUCTS[s.kind].hp * 50) * 2 + (open ? 1 : 0), q = worn.get(s.id); if (all || !q || q.key !== key || (beat % 6 === 0 && q.got.length > 1 && !ring[at(s.x, s.y)])) dress(s, open, key); } return fine;
  };
  // how high one stands on this cell, 0 = its floor is the ground. And the highest floor at a point that is not above y
  const stand = (c: number): number => { const s = cell[c] >= 0 ? list[cell[c]] : null; return s && cellFloor(s.kind) ? top[c] : 0; };
  // the same at one point: the post has a floor only where its roof really is
  const standAt = (x: number, z: number): number => {
    const c = at(x, z), s = cell[c] >= 0 ? list[cell[c]] : null; if (!s || s.kind !== 'hq') return s ? stand(c) : 0; const [fw, fd] = footprint('hq', s.rot), a = x - s.x - fw / 2, b = z - s.y - fd / 2, q = roofNow(s); let h = 0;
    for (const r of q.on) if (a >= r[0] && b >= r[1] && a <= r[2] && b <= r[3]) h = r[4]; return h && q.sunk ? h - Math.max(0, a - q.sunk[0]) * Math.max(0, b - q.sunk[1]) * q.sunk[2] : h;   // the later one lies on top
  };
  const floorOf = (x: number, z: number, y: number): number => { const a = standAt(x, z), b = (fine || fit()).under(x, z, y - STEP_UP); return a <= y && a > b ? a : b; };

  // ---------- straight lines ----------
  const hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, kind: 'none', id: -1 };
  // skip = a structure that does not count, over = the one who shoots holds the gun over the barricades
  const ray = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip = -1, over = false): RayHit => {
    const tg = dy < -1e-6 ? -oy / dy : 1e9, q = (fine || fit()).line(ox, oy, oz, dx, dy, dz, Math.min(max, tg), skip, over); hit.t = q.t; hit.x = ox + dx * q.t; hit.y = oy + dy * q.t; hit.z = oz + dz * q.t; hit.id = -1;
    if (q.hit) { hit.kind = q.id >= 0 ? 'struct' : 'town'; hit.id = q.id; hit.nx = q.nx; hit.ny = q.ny; hit.nz = q.nz; } else { hit.kind = tg <= max ? 'ground' : 'none'; hit.nx = hit.nz = 0; hit.ny = tg <= max ? 1 : 0; } return hit;
  };
  const sees = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = -1, over = false): boolean => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; return ray(x0, y0, z0, dx / l, dy / l, dz / l, l - 0.05, skip, over).kind === 'none'; };
  // flat test for walking straight at somebody
  const clear = (x0: number, z0: number, x1: number, z1: number): boolean => { const dx = x1 - x0, dz = z1 - z0, l = Math.max(Math.abs(dx), Math.abs(dz)), n = Math.ceil(l * 1.5); for (let i = 1; i < n; i++) { const c = at(x0 + dx * i / n, z0 + dz * i / n); if (town[c] || cell[c] >= 0) return false; } return true; };
  const blocked = (c: number): boolean => town[c] !== 0 || cell[c] >= 0;
  const topAt = (x: number, z: number): number => { const c = at(x, z); return town[c] || cell[c] >= 0 ? top[c] : 0; };
  // something big that comes and stays, like a helicopter. This draws nothing
  const park = (x: number, z: number, yaw: number, wide: number, deep: number, high: number): void => { for (const c of cells(x, z, wide, deep, yaw)) { town[c] = 1; top[c] = high; } fit(); fine!.add(boxOf(wide, deep, 0, high), x, z, yaw, 1, { top: high }); version.n++; };
  // A charge went off: the thing is gone for walking, shooting and finding ways. Its neighbours stay closed where they touch it. Every computer does it for itself, null = there is none of these
  const takeOut = (m: string): TownItem | null => {
    const i = items.find(q => q.m === m && !taken.has(q)); if (!i) return null; taken.add(i); fit(); const q = things.get(i), f = info(m); if (q) fine!.drop(q); if (f && f.solid) { const keep = new Set<number>(); for (const o of items) { const g = info(o.m); if (o !== i && !taken.has(o) && g && g.solid && Math.hypot(o.x - i.x, o.z - i.z) < 14) for (const c of cells(o.x, o.z, g.solid[0] * o.s, g.solid[1] * o.s, o.yaw)) keep.add(c); } for (const c of cells(i.x, i.z, f.solid[0] * i.s, f.solid[1] * i.s, i.yaw)) if (!keep.has(c) && town[c]) { town[c] = 0; top[c] = 0; } } version.n++; return i;
  };
  return { tall, roof, standAt, park, takeOut, place, seed, sites, street, room, town, top, cell, over, items, ground, sync, off: (): string[] => off, stamp, lift, canPlace, structAt, solidStruct, flatStruct, byId, middle, at, startFlow, flowWork, flowNow, flowDist, flowNext, throng, flowDir, path, openings, ray, sees, clear, blocked, topAt, ring, wear, fit, stand, floorOf, get fine() { return fine; }, version, shadeGround, get list() { return list; }, get structs() { return structs; }, isBusy: () => busy, inZone, nearRoad };
}

// what is already standing on the first morning: the post, a ring with holes, a garden, a lamp
export function startingBase(nextId: () => number): Struct[] {
  const out: Struct[] = [], add = (kind: StructKind, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, part = 1): void => { out.push({ id: nextId(), kind, x, y, rot, hp: Math.round(STRUCTS[kind].hp * part) }); };
  add('hq', 124, 125); const x0 = 114, x1 = 142, z0 = 116, z1 = 138, gap = (x: number, y: number): boolean => (y === z0 && x > 120 && x < 125) || (x === x1 && y > 120 && y < 124) || (x === x0 && y > 129 && y < 133) || (y === z1 && x > 135 && x < 139);
  for (let x = x0; x <= x1; x++) for (const y of [z0, z1]) if (!gap(x, y) && !(y === z1 && x >= 126 && x <= 128)) add('wall', x, y, 0, x % 7 === 3 ? 0.45 : 1);
  for (let y = z0 + 1; y < z1; y++) for (const x of [x0, x1]) if (!gap(x, y)) add('wall', x, y, 1, y % 6 === 2 ? 0.5 : 1);
  add('gate', 126, z1); add('farm', 117, 119); add('tower', 138, 134); add('gen', 134, 121); add('lamp', 129, 136); add('drum', 131, 143); add('armoury', 118, 130); return out;
}
// what stands at a place of act 2 when we get there: what is defended in the middle, and whatever somebody left behind
export function placeBase(place: PlaceDef, nextId: () => number): Struct[] {
  const out: Struct[] = [], add = (kind: StructKind, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, part = 1): void => { out.push({ id: nextId(), kind, x: Math.round(x), y: Math.round(y), rot, hp: Math.max(1, Math.round(STRUCTS[kind].hp * part)) }); };
  if (place.hq) add('hq', 124, 125, 2); place.base(add); return out;   // turned round: then all of its cells are solid
}
