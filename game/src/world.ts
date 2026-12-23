// The town, the things you build, and the map the crowd follows. One cell = one metre, 256 x 256.
import { clamp, makeRng } from './math.ts';
import type { V3 } from './math.ts';
import { STRUCTS } from './data.ts';
import type { Struct, StructKind } from './types.ts';

export const SIZE = 256, MID = 128, ZONE = 26, FAR_DIST = 1 << 28;
export interface TownItem { m: string; x: number; z: number; yaw: number; s: number; h: number }
export interface RayHit { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; kind: 'none' | 'ground' | 'town' | 'struct'; id: number }
export type SizeInfo = (name: string) => { size: V3; solid: [number, number] | null } | null;
export type World = ReturnType<typeof createWorld>;
const THIN = new Set(['tree_a', 'tree_b', 'tree_c', 'pine', 'power_pole', 'street_lamp', 'fence_iron', 'sign_road', 'sign_town', 'bicycle', 'gate_post']);   // bullets pass
export const footprint = (kind: StructKind, rot: number): [number, number] => { const d = STRUCTS[kind]; return rot & 1 ? [d.d, d.w] : [d.w, d.d]; };
export const wallLike = (k: StructKind): boolean => k === 'wall' || k === 'steel' || k === 'gate';

export function createWorld(seed: number, info: SizeInfo) {
  const N = SIZE * SIZE, town = new Uint8Array(N), top = new Float32Array(N), cell = new Int16Array(N).fill(-1), over = new Int16Array(N).fill(-1), items: TownItem[] = [], ground = new Uint8Array(N * 4), rnd = makeRng(seed ^ 0x51ed);
  // town: 0 free, 1 solid, 2 solid but bullets pass, 3 outside the map.   cell: solid structure, over: flat structure (spikes, wire, garden)
  const list: (Struct | null)[] = []; let structs: Struct[] = []; const slotOf = new Map<number, number>();
  const at = (x: number, z: number): number => (z | 0) * SIZE + (x | 0);

  // ---------- roads and ground ----------
  const roadsX = [68, 142, 204], roadsZ = [52, 112, 188];   // streets along x at these z, streets along z at these x
  const nearRoad = (x: number, z: number): number => { let d = 99; for (const r of roadsX) d = Math.min(d, Math.abs(z - r)); for (const r of roadsZ) d = Math.min(d, Math.abs(x - r)); return d; };
  const court = (x: number, z: number): boolean => x > 115 && x < 142 && z > 118 && z < 139;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const k = (z * SIZE + x) * 4, d = nearRoad(x + 0.5, z + 0.5), c = court(x + 0.5, z + 0.5); ground[k] = d < 4.5 ? 255 : 0; ground[k + 2] = (d >= 4.5 && d < 6.5) || (c && d >= 4.5) ? 255 : 0; ground[k + 1] = d < 6.5 || c ? 0 : 215; const e = Math.hypot(x - MID, z - MID); if (e > 121) town[z * SIZE + x] = 3; }

  // ---------- town ----------
  const inZone = (x: number, z: number, m = 4): boolean => Math.abs(x - MID) < ZONE + m && Math.abs(z - MID) < ZONE + m;
  const cells = (x: number, z: number, w: number, d: number, yaw: number, pad = 0): number[] => { const s = Math.sin(yaw), c = Math.cos(yaw), hw = w / 2 + pad, hd = d / 2 + pad, r = Math.hypot(hw, hd) + 1, out: number[] = []; for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) continue; const a = i + 0.5 - x, b = j + 0.5 - z, u = a * c - b * s, v = a * s + b * c; if (Math.abs(u) <= hw && Math.abs(v) <= hd) out.push(j * SIZE + i); } return out; };
  const put = (m: string, x: number, z: number, yaw: number, o: { road?: boolean; pad?: number; s?: number; zone?: boolean } = {}): boolean => {
    const f = info(m); if (!f) return false; const s = o.s ?? 1, w = f.size[0] * s, d = f.size[2] * s, use = cells(x, z, w * 0.98, d * 0.98, yaw, o.pad ?? 0.5); if (!use.length) return false;
    for (const c of use) { if (town[c]) return false; const i = c % SIZE, j = (c / SIZE) | 0; if (!o.zone && inZone(i, j)) return false; if (!o.road && nearRoad(i + 0.5, j + 0.5) < 6.2) return false; }
    if (f.solid) { let hit = cells(x, z, f.solid[0] * s, f.solid[1] * s, yaw); if (!hit.length) hit = [at(x, z)]; for (const c of hit) { town[c] = THIN.has(m) ? 2 : 1; top[c] = f.size[1] * s; } }
    items.push({ m, x, z, yaw, s, h: f.size[1] * s }); return true;
  };
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const big = (m: string, x: number, z: number, yaw: number): void => { for (let k = 0; k < 40; k++) if (put(m, x + (rnd() - 0.5) * k * 0.8, z + (rnd() - 0.5) * k * 0.8, yaw, { pad: 1 })) return; };
  big('school', 74, 186, Math.PI / 2); big('garage_hall', 206, 172, -Math.PI / 2); big('chapel', 88, 86, Math.PI / 2); big('water_tower', 210, 90, 0); big('pub', 97, 154, Math.PI); big('silo', 34, 120, 0); big('ruin_a', 166, 118, Math.PI / 2); big('ruin_b', 126, 172, 0);
  const homes = ['house_a', 'house_b', 'house_c', 'house_d', 'terrace', 'house_a', 'house_b', 'shopfront_a', 'house_c', 'shopfront_b', 'ruin_a', 'house_d', 'pub'];
  const row = (alongX: boolean, road: number, side: 1 | -1): void => { let p = 16 + rnd() * 6; while (p < 240) { const m = pick(homes), f = info(m); if (!f) { p += 10; continue; } const w = f.size[0], d = f.size[2], q = road + side * (6.6 + d / 2 + 0.4 + rnd() * 2.4), yaw = alongX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2); put(m, alongX ? p + w / 2 : q, alongX ? q : p + w / 2, yaw, { pad: 0.6 }); p += w + 1.6 + rnd() * 5; } };
  for (const r of roadsX) { row(true, r, 1); row(true, r, -1); } for (const r of roadsZ) { row(false, r, 1); row(false, r, -1); }
  const cars = ['car_a', 'car_b', 'car_c', 'car_wreck', 'van', 'car_a', 'car_b', 'bus', 'tractor', 'ambulance', 'army_truck', 'car_c'];
  for (let k = 0; k < 46; k++) { const along = rnd() < 0.5, r = along ? pick(roadsX) : pick(roadsZ), p = 20 + rnd() * 216, off = (rnd() < 0.5 ? -1 : 1) * (2.6 + rnd() * 1.6), yaw = (along ? Math.PI / 2 : 0) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() < 0.25 ? (rnd() - 0.5) * 1.5 : (rnd() - 0.5) * 0.16); put(pick(cars), along ? p : r + off, along ? r + off : p, yaw, { road: true, pad: 0.4 }); }
  for (const [m, x, z, y] of [['bus', 164, 145, 1.35], ['car_b', 92, 139, 1.8], ['car_a', 115, 92, 0.3], ['army_truck', 109, 166, 3.0], ['barrier', 160, 139, 1.5], ['sign_town', 158, 149, 1.57], ['phone_box', 121, 95.5, 1.57], ['bus_shelter', 104.6, 98, 1.57]] as [string, number, number, number][]) put(m, x, z, y, { road: true, pad: 0.1 });
  for (const r of roadsX) for (let x = 14; x < 244; x += 23) { put('street_lamp', x, r - 5.6, 0, { road: true, pad: 0 }); if (x % 2) put('power_pole', x + 9, r + 6.9, Math.PI / 2, { pad: 0, road: true }); }
  for (const r of roadsZ) for (let z = 14; z < 244; z += 25) put('street_lamp', r + 5.6, z, -Math.PI / 2, { road: true, pad: 0 });
  for (let k = 0; k < 230; k++) { const x = 14 + rnd() * 228, z = 14 + rnd() * 228; put(pick(['tree_a', 'tree_b', 'tree_c', 'pine', 'tree_a', 'tree_c', 'bush', 'stump', 'haystack']), x, z, rnd() * 6.28, { pad: 0.2, s: 0.85 + rnd() * 0.35 }); }
  for (let k = 0; k < 120; k++) { const along = rnd() < 0.5, x = Math.round(16 + rnd() * 224), z = Math.round(16 + rnd() * 224), m = pick(['hedge', 'fence_wood', 'wall_brick', 'fence_wood', 'hedge']); for (let i = 0; i < 3 + rnd() * 4; i++) put(m, along ? x + i * 2 : x, along ? z : z + i * 2, along ? 0 : Math.PI / 2, { pad: 0 }); }
  for (let k = 0; k < 170; k++) put(pick(['dustbins', 'bin', 'bench', 'bicycle', 'suitcase', 'pram', 'cones', 'tyres_pile', 'skip', 'sign_road', 'post_box', 'shed', 'dustbins']), 14 + rnd() * 228, 14 + rnd() * 228, rnd() * 6.28, { pad: 0.1, road: rnd() < 0.55 });
  const flat = (m: string, x: number, z: number, yaw: number, s = 1): void => { if (info(m)) items.push({ m, x, z, yaw, s, h: 0.02 }); };
  for (const r of roadsX) for (let x = 12; x < 246; x += 5) if (!roadsZ.some(q => Math.abs(q - x) < 7)) flat('road_dash', x, r, Math.PI / 2);
  for (const r of roadsZ) for (let z = 12; z < 246; z += 5) if (!roadsX.some(q => Math.abs(q - z) < 7)) flat('road_dash', r, z, 0);
  for (const [x, z, y] of [[104.5, 142, 1.57], [119.5, 142, 1.57], [112, 134.5, 0], [112, 149.5, 0]]) flat('road_stop', x, z, y);
  for (let k = 0; k < 90; k++) flat('leaves', 20 + rnd() * 216, 20 + rnd() * 216, rnd() * 6.28, 0.7 + rnd() * 0.8); for (let k = 0; k < 14; k++) flat('manhole', pick(roadsZ) + 1.4, 20 + rnd() * 216, rnd() * 6);
  // soft dark ground next to everything solid
  const shadeGround = (): void => { const a = new Float32Array(N), b = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = town[i] === 1 || cell[i] >= 0 ? 1 : 0; for (let p = 0; p < 2; p++) { for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) { const i = z * SIZE + x; b[i] = (a[i] * 2 + a[i - 1] + a[i + 1] + a[i - SIZE] + a[i + SIZE]) / 6; } a.set(b); } for (let i = 0; i < N; i++) ground[i * 4 + 3] = clamp(a[i] * 300, 0, 255); };

  // ---------- things you build ----------
  const wipe = (): void => { cell.fill(-1); over.fill(-1); list.length = 0; slotOf.clear(); };
  const stamp = (s: Struct): void => { const d = STRUCTS[s.kind], [w, h] = footprint(s.kind, s.rot), k = list.length; list.push(s); slotOf.set(s.id, k); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(s.x + i, s.y + j); if (d.solid && !(s.kind === 'hq' && !s.rot && i < 4 && j > 3)) { cell[c] = k; top[c] = d.h; } else over[c] = k; } };
  const sync = (all: Struct[]): void => { structs = all; wipe(); for (const s of all) if (s.hp > 0) stamp(s); shadeGround(); version.n++; };
  const version = { n: 0 };
  const canPlace = (kind: StructKind, x: number, z: number, rot: number): string | null => {
    const [w, h] = footprint(kind, rot); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = x + i, b = z + j; if (Math.abs(a + 0.5 - MID) > ZONE || Math.abs(b + 0.5 - MID) > ZONE) return 'Too far from the post.'; const c = at(a, b); if (town[c]) return 'Something is in the way.'; if (cell[c] >= 0 || over[c] >= 0) { const q = cell[c] >= 0 ? list[cell[c]] : null; if (kind === 'steel' && q && q.kind === 'wall') continue;   /* steel takes the place of a barricade */ return 'There is already something here.'; } } return null;
  };
  const lift = (id: number): void => { const k = slotOf.get(id); if (k === undefined) return; const s = list[k]; if (s) { const [w, h] = footprint(s.kind, s.rot); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(s.x + i, s.y + j); if (cell[c] === k) { cell[c] = -1; top[c] = 0; } if (over[c] === k) over[c] = -1; } } list[k] = null; slotOf.delete(id); version.n++; };
  const structAt = (x: number, z: number): Struct | null => { const c = at(x, z), k = cell[c] >= 0 ? cell[c] : over[c]; return k >= 0 ? list[k] : null; };
  const solidStruct = (c: number): Struct | null => cell[c] >= 0 ? list[cell[c]] : null;
  const flatStruct = (c: number): Struct | null => over[c] >= 0 ? list[over[c]] : null;
  const byId = (id: number): Struct | null => { const k = slotOf.get(id); return k === undefined ? null : list[k]; };
  const middle = (s: Struct): [number, number] => { const [w, h] = footprint(s.kind, s.rot); return [s.x + w / 2, s.y + h / 2]; };

  // ---------- the map of ways: how far is it from every cell to the nearest person, through or around walls ----------
  const STEP = [10, 10, 10, 10, 14, 14, 14, 14], OX = [1, -1, 0, 0, 1, 1, -1, -1], OZ = [0, 0, 1, -1, 1, -1, 1, -1];
  let dist = new Int32Array(N).fill(FAR_DIST), next = new Int32Array(N).fill(FAR_DIST); const head = new Int32Array(1024), eNext = new Int32Array(N * 6), eCell = new Int32Array(N * 6); let pool = 0, live = 0, d0 = 0, busy = false; const pen = new Int32Array(N);
  const wallCost = (s: Struct): number => 45 + Math.min(420, s.hp * 0.42);
  const startFlow = (goals: { x: number; z: number; d: number }[]): void => { next.fill(FAR_DIST); head.fill(-1); pool = live = d0 = 0; for (let i = 0; i < N; i++) { const k = cell[i]; pen[i] = k >= 0 && list[k] ? wallCost(list[k]!) : 0; } for (const g of goals) { const c = at(clamp(g.x, 1, SIZE - 2), clamp(g.z, 1, SIZE - 2)); if (g.d < next[c]) { next[c] = g.d; eCell[pool] = c; eNext[pool] = head[g.d & 1023]; head[g.d & 1023] = pool++; live++; } } busy = true; };
  // works off part of the map so that no picture is late. Returns true when a new map is ready
  const flowWork = (amount: number): boolean => {
    if (!busy) return false; let done = 0;
    while (live > 0) {
      const e = head[d0 & 1023]; if (e < 0) { d0++; continue; } head[d0 & 1023] = eNext[e]; live--; const c = eCell[e]; if (next[c] !== d0) continue; if (++done > amount) { eNext[e] = head[d0 & 1023]; head[d0 & 1023] = e; live++; return false; }
      const cx = c % SIZE, cz = (c / SIZE) | 0, here = pen[c];
      for (let k = 0; k < 8; k++) { const x = cx + OX[k], z = cz + OZ[k]; if (x < 1 || z < 1 || x > SIZE - 2 || z > SIZE - 2) continue; const m = z * SIZE + x; if (town[m]) continue; if (k > 3) { const a = cz * SIZE + x, b = z * SIZE + cx; if (here || pen[m] || town[a] || town[b] || pen[a] || pen[b]) continue; } const nd = d0 + STEP[k] + here; if (nd < next[m] && pool < eCell.length) { next[m] = nd; eCell[pool] = m; eNext[pool] = head[nd & 1023]; head[nd & 1023] = pool++; live++; } }
    }
    const t = dist; dist = next; next = t; busy = false; return true;
  };
  const flowNow = (goals: { x: number; z: number; d: number }[]): void => { startFlow(goals); flowWork(1e9); };
  const flowDist = (c: number): number => dist[c];
  // the direction downhill from a point, smooth between cells. Returns the index of the best neighbour, or -1
  const flowDir = (x: number, z: number, out: Float32Array): number => {
    const cx = x | 0, cz = z | 0, c = cz * SIZE + cx, d = dist[c]; if (d >= FAR_DIST || d === 0) { out[0] = out[1] = 0; return -1; } let best = -1, bd = d; for (let k = 0; k < 8; k++) { const m = (cz + OZ[k]) * SIZE + cx + OX[k]; if (dist[m] < bd && !(k > 3 && (town[cz * SIZE + cx + OX[k]] || town[(cz + OZ[k]) * SIZE + cx]))) { bd = dist[m]; best = k; } } if (best < 0) { out[0] = out[1] = 0; return -1; }
    const tx = cx + OX[best] + 0.5 - x, tz = cz + OZ[best] + 0.5 - z, l = Math.sqrt(tx * tx + tz * tz) || 1; out[0] = tx / l; out[1] = tz / l; return (cz + OZ[best]) * SIZE + cx + OX[best];
  };
  // short ways for our own people: around everything solid (they may use gates)
  const path = (x0: number, z0: number, x1: number, z1: number): [number, number][] | null => {
    const R = 44, ox = MID - R, W2 = R * 2, inb = (x: number, z: number): boolean => x >= ox && z >= ox && x < ox + W2 && z < ox + W2; const a = [x0 | 0, z0 | 0], b = [x1 | 0, z1 | 0]; if (!inb(a[0], a[1]) || !inb(b[0], b[1])) return null; const from = new Int32Array(W2 * W2).fill(-2), id = (x: number, z: number): number => (z - ox) * W2 + x - ox, q = [id(b[0], b[1])]; from[q[0]] = -1;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W2 + ox, z = ((c / W2) | 0) + ox; if (x === a[0] && z === a[1]) { const out: [number, number][] = []; let k = c; while (from[k] >= 0) { k = from[k]; out.push([k % W2 + ox + 0.5, ((k / W2) | 0) + ox + 0.5]); } return out; } for (let k = 0; k < 8; k++) { const nx = x + OX[k], nz = z + OZ[k]; if (!inb(nx, nz)) continue; const n = id(nx, nz); if (from[n] !== -2) continue; const free = (u: number, v: number): boolean => { const m = v * SIZE + u, s = solidStruct(m); return !town[m] && (!s || s.kind === 'gate') || (u === a[0] && v === a[1]); }; if (!free(nx, nz) || (k > 3 && (!free(nx, z) || !free(x, nz)))) continue; from[n] = c; q.push(n); } } return null;
  };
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

  // ---------- straight lines ----------
  const hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, kind: 'none', id: -1 };
  const ray = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, sight = false): RayHit => {
    let cx = Math.floor(ox), cz = Math.floor(oz); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) < 1e-9 ? 1e9 : Math.abs(1 / dx), iz = Math.abs(dz) < 1e-9 ? 1e9 : Math.abs(1 / dz); let tx = (dx > 0 ? cx + 1 - ox : ox - cx) * ix, tz = (dz > 0 ? cz + 1 - oz : oz - cz) * iz, t = 0, nx = 0, nz = 0; const tg = dy < -1e-6 ? -oy / dy : 1e9, set = (k: RayHit['kind'], id: number, tt: number, a: number, b: number, c: number): RayHit => { hit.kind = k; hit.id = id; hit.t = tt; hit.x = ox + dx * tt; hit.y = oy + dy * tt; hit.z = oz + dz * tt; hit.nx = a; hit.ny = b; hit.nz = c; return hit; };
    for (let n = 0; n < 420 && t < max; n++) {
      if (cx < 0 || cz < 0 || cx >= SIZE || cz >= SIZE) break; const c = cz * SIZE + cx, te = Math.min(tx, tz, max), k = town[c], s = cell[c] >= 0 ? list[cell[c]] : null;
      if (k === 1 || s) { let h = top[c], low = 0; if (s && s.kind === 'tower') { low = 3.1; h = 4.2; } if (s && s.kind === 'lamp') { h = sight ? 0 : 1; } const y0 = oy + dy * t, y1 = oy + dy * te; if (y0 < h && y0 > low && t > 0.001) return set(s ? 'struct' : 'town', s ? s.id : -1, t, nx, 0, nz); if (y0 >= h && y1 < h && !(s && wallLike(s.kind) && oy + dy * (t + te) * 0.5 >= h)) { const tt = (h - oy) / dy; return set(s ? 'struct' : 'town', s ? s.id : -1, tt, 0, 1, 0); } if (y0 <= low && y1 > low && low > 0) { const tt = (low - oy) / dy; return set('struct', s!.id, tt, 0, -1, 0); } }
      if (te >= tg) return tg <= max ? set('ground', -1, tg, 0, 1, 0) : set('none', -1, max, 0, 0, 0);
      if (tx < tz) { t = tx; tx += ix; cx += sx; nx = -sx; nz = 0; } else { t = tz; tz += iz; cz += sz; nx = 0; nz = -sz; }
    }
    return tg <= max ? set('ground', -1, tg, 0, 1, 0) : set('none', -1, max, 0, 0, 0);
  };
  const sees = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; const h = ray(x0, y0, z0, dx / l, dy / l, dz / l, l - 0.05, true); return h.kind === 'none'; };
  // flat test for walking straight at somebody
  const clear = (x0: number, z0: number, x1: number, z1: number): boolean => { const dx = x1 - x0, dz = z1 - z0, l = Math.max(Math.abs(dx), Math.abs(dz)), n = Math.ceil(l * 1.5); for (let i = 1; i < n; i++) { const c = at(x0 + dx * i / n, z0 + dz * i / n); if (town[c] || cell[c] >= 0) return false; } return true; };
  const blocked = (c: number): boolean => town[c] !== 0 || cell[c] >= 0;
  const topAt = (x: number, z: number): number => { const c = at(x, z); return town[c] || cell[c] >= 0 ? top[c] : 0; };
  return { town, top, cell, over, items, ground, sync, stamp, lift, canPlace, structAt, solidStruct, flatStruct, byId, middle, at, startFlow, flowWork, flowNow, flowDist, flowDir, path, openings, ray, sees, clear, blocked, topAt, version, shadeGround, get list() { return list; }, get structs() { return structs; }, isBusy: () => busy, inZone, nearRoad };
}

// what is already standing on the first morning: the post, a ring with holes, a garden, a lamp
export function startingBase(nextId: () => number): Struct[] {
  const out: Struct[] = [], add = (kind: StructKind, x: number, y: number, rot: 0 | 1 | 2 | 3 = 0, part = 1): void => { out.push({ id: nextId(), kind, x, y, rot, hp: Math.round(STRUCTS[kind].hp * part) }); };
  add('hq', 124, 125); const x0 = 114, x1 = 142, z0 = 116, z1 = 138, gap = (x: number, y: number): boolean => (y === z0 && x > 120 && x < 125) || (x === x1 && y > 120 && y < 124) || (x === x0 && y > 129 && y < 133) || (y === z1 && x > 135 && x < 139);
  for (let x = x0; x <= x1; x++) for (const y of [z0, z1]) if (!gap(x, y) && !(y === z1 && x >= 126 && x <= 128)) add('wall', x, y, 0, x % 7 === 3 ? 0.45 : 1);
  for (let y = z0 + 1; y < z1; y++) for (const x of [x0, x1]) if (!gap(x, y)) add('wall', x, y, 1, y % 6 === 2 ? 0.5 : 1);
  add('gate', 126, z1); add('farm', 117, 119); add('tower', 138, 134); add('gen', 134, 121); add('lamp', 129, 136); add('drum', 131, 143); return out;
}
