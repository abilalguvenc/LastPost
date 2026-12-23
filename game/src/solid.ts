// What one sees is what stops one. Out of every model this cuts an outline for walking and keeps all its triangles for bullets.
import type { PropModel } from './render.ts';

export const STEP_UP = 0.38, BODY_R = 0.28, NODE_M = 4;   // feet go over what is at most this much higher. BODY_R = half as wide as a person. NODE_M = points per metre of the fine map
const SO_SIZE = 256, SO_LOW = 0.35, SO_HIGH = 1.65, SO_G = 0.1, SO_FAR = 0.6, SO_RIM = 0.65, SO_M = SO_SIZE * NODE_M;
// f: distance in metres to the outline of everything between knee and head, one number every 10 cm, below 0 = inside. tri: three corners per triangle, box: a tree of boxes over them
export interface SolidShape { edge: Float32Array; f: Float32Array | null; x0: number; z0: number; nx: number; nz: number; tri: Float32Array; lo: number[]; hi: number[]; box: Float32Array | null; leaves: number }
// one model at one place. id = the structure it belongs to, -1 = it belongs to the town. fix: its floor is whole cells (walls, roofs, the tower), the world looks after that. low: a barricade
export interface SolidThing { sh: SolidShape; x: number; z: number; sin: number; cos: number; s: number; top: number; id: number; walk: boolean; shot: boolean; fix: boolean; low: boolean; mark: number }

const soCorners = (m: PropModel): Float32Array => { const l = m.lods[0], v = new Float32Array(l.v.buffer, l.v.byteOffset, l.v.byteLength >> 2), t = new Float32Array(l.i.length * 3); for (let k = 0, o = 0; k < l.i.length; k++) { const a = l.i[k] * 5; t[o++] = v[a]; t[o++] = v[a + 1]; t[o++] = v[a + 2]; } return t; };

// The outline: cut every triangle between knee and head, look at it from above, measure how far every point of a grid is from it
export function cutShape(tri: Float32Array): SolidShape {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < tri.length; k += 3) for (let q = 0; q < 3; q++) { const v = tri[k + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
  const sh: SolidShape = { edge: new Float32Array(0), f: null, x0: 0, z0: 0, nx: 0, nz: 0, tri, lo, hi, box: null, leaves: 0 }, edges: number[] = [], faces: number[][] = []; let A = new Float64Array(24), B = new Float64Array(24), x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  const clip = (n: number, h: number, up: number): number => { let m = 0; for (let i = 0; i < n; i++) { const a = i * 3, b = (i + 1) % n * 3, p = (A[a + 1] - h) * up, q = (A[b + 1] - h) * up; if (p >= 0) { B[m * 3] = A[a]; B[m * 3 + 1] = A[a + 1]; B[m * 3 + 2] = A[a + 2]; m++; } if ((p >= 0) !== (q >= 0)) { const u = p / (p - q); B[m * 3] = A[a] + (A[b] - A[a]) * u; B[m * 3 + 1] = h; B[m * 3 + 2] = A[a + 2] + (A[b + 2] - A[a + 2]) * u; m++; } } const t = A; A = B; B = t; return m; };
  for (let k = 0; k < tri.length; k += 9) {
    const a = tri[k + 1], b = tri[k + 4], c = tri[k + 7], l = Math.min(a, b, c), h = Math.max(a, b, c); if (h < SO_LOW || l > SO_HIGH) continue; for (let q = 0; q < 9; q++) A[q] = tri[k + q]; let n = 3; if (l < SO_LOW) n = clip(n, SO_LOW, 1); if (n && h > SO_HIGH) n = clip(n, SO_HIGH, -1); if (n < 2) continue;
    let area = 0, ax = 0, bx = 0, az = 0, bz = 0; for (let i = 0; i < n; i++) { const p = i * 3, q = (i + 1) % n * 3; area += A[p] * A[q + 2] - A[q] * A[p + 2]; if (A[p] < A[ax]) ax = p; if (A[p] > A[bx]) bx = p; if (A[p + 2] < A[az + 2]) az = p; if (A[p + 2] > A[bz + 2]) bz = p; }
    x0 = Math.min(x0, A[ax]); x1 = Math.max(x1, A[bx]); z0 = Math.min(z0, A[az + 2]); z1 = Math.max(z1, A[bz + 2]);
    if (Math.abs(area) < 4e-4) { const [p, q] = A[bx] - A[ax] > A[bz + 2] - A[az + 2] ? [ax, bx] : [az, bz]; edges.push(A[p], A[p + 2], A[q], A[q + 2]); continue; }   // upright: from above only a line
    for (let i = 0; i < n; i++) { const p = i * 3, q = (i + 1) % n * 3; edges.push(A[p], A[p + 2], A[q], A[q + 2]); } if (Math.abs(area) > 0.01) { const f: number[] = [area]; for (let i = 0; i < n; i++) f.push(A[i * 3], A[i * 3 + 2]); faces.push(f); }
  }
  if (!edges.length) return sh; x0 -= SO_RIM; z0 -= SO_RIM; const nx = Math.ceil((x1 + SO_RIM - x0) / SO_G) + 1, nz = Math.ceil((z1 + SO_RIM - z0) / SO_G) + 1, N = nx * nz, d = new Float32Array(N).fill(1e9), who = new Int32Array(N).fill(-1), full = new Uint8Array(N);
  const E = sh.edge = Float32Array.from(edges), far2 = (s: number, x: number, z: number): number => { const ax = E[s], az = E[s + 1], ux = E[s + 2] - ax, uz = E[s + 3] - az, l = ux * ux + uz * uz; let t = l > 1e-12 ? ((x - ax) * ux + (z - az) * uz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const p = ax + ux * t - x, q = az + uz * t - z; return p * p + q * q; };
  // exact next to every edge ...
  for (let s = 0; s < E.length; s += 4) { const i0 = Math.max(0, Math.ceil((Math.min(E[s], E[s + 2]) - x0) / SO_G - 1.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(E[s], E[s + 2]) - x0) / SO_G + 1.5)), j0 = Math.max(0, Math.ceil((Math.min(E[s + 1], E[s + 3]) - z0) / SO_G - 1.5)), j1 = Math.min(nz - 1, Math.floor((Math.max(E[s + 1], E[s + 3]) - z0) / SO_G + 1.5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * nx + i, q = far2(s, x0 + i * SO_G, z0 + j * SO_G); if (q < d[c]) { d[c] = q; who[c] = s; } } }
  // ... and handed on from point to point, always with the edge it was measured from
  const ask = (c: number, n: number, i: number, j: number): void => { const s = who[n]; if (s < 0 || s === who[c]) return; const q = far2(s, x0 + i * SO_G, z0 + j * SO_G); if (q < d[c]) { d[c] = q; who[c] = s; } };
  for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const c = j * nx + i; if (i) ask(c, c - 1, i, j); if (j) { ask(c, c - nx, i, j); if (i) ask(c, c - nx - 1, i, j); if (i < nx - 1) ask(c, c - nx + 1, i, j); } } for (let i = nx - 2; i >= 0; i--) ask(j * nx + i, j * nx + i + 1, i, j); }
  for (let j = nz - 1; j >= 0; j--) { for (let i = nx - 1; i >= 0; i--) { const c = j * nx + i; if (i < nx - 1) ask(c, c + 1, i, j); if (j < nz - 1) { ask(c, c + nx, i, j); if (i) ask(c, c + nx - 1, i, j); if (i < nx - 1) ask(c, c + nx + 1, i, j); } } for (let i = 1; i < nx; i++) ask(j * nx + i, j * nx + i - 1, i, j); }
  for (let c = 0; c < N; c++) d[c] = Math.sqrt(d[c]);
  for (const f of faces) { const n = (f.length - 1) / 2, sg = Math.sign(f[0]); let a = 1e9, b = -1e9, e = 1e9, g = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, f[1 + i * 2]); b = Math.max(b, f[1 + i * 2]); e = Math.min(e, f[2 + i * 2]); g = Math.max(g, f[2 + i * 2]); } for (let j = Math.ceil((e - z0) / SO_G); j <= (g - z0) / SO_G; j++) for (let i = Math.ceil((a - x0) / SO_G); i <= (b - x0) / SO_G; i++) { const x = x0 + i * SO_G, z = z0 + j * SO_G; let on = true; for (let k = 0; k < n && on; k++) { const p = 1 + k * 2, q = 1 + (k + 1) % n * 2; if (((f[q] - f[p]) * (z - f[p + 1]) - (f[q + 1] - f[p + 1]) * (x - f[p])) * sg < 0) on = false; } if (on) full[j * nx + i] = 1; } }
  // outside is where somebody can walk in from the edge. The rooms behind closed walls belong to the walls
  const out = new Uint8Array(N), todo: number[] = [], D4 = [1, -1, nx, -nx], edge = (c: number, n: number): boolean => { const i = c % nx; return n < 0 || n >= N || (n === c + 1 && i === nx - 1) || (n === c - 1 && !i); }; for (let i = 0; i < nx; i++) for (const c of [i, N - 1 - i]) if (!out[c]) { out[c] = 1; todo.push(c); } for (let j = 0; j < nz; j++) for (const c of [j * nx, j * nx + nx - 1]) if (!out[c]) { out[c] = 1; todo.push(c); }
  for (let h = 0; h < todo.length; h++) for (const o of D4) { const c = todo[h], n = c + o; if (edge(c, n) || out[n] || full[n] || d[n] < 0.26) continue; out[n] = 1; todo.push(n); }
  for (let r = 0, from = 0; r < 4; r++) { const to = todo.length; for (let h = from; h < to; h++) for (const o of D4) { const c = todo[h], n = c + o; if (edge(c, n) || out[n] || full[n] || d[c] + d[n] <= SO_G) continue; out[n] = 1; todo.push(n); } from = to; }
  // inside: how deep, so that whoever gets in is pushed out the short way
  const W2 = SO_G * Math.SQRT2; for (let c = 0; c < N; c++) d[c] = out[c] ? -d[c] : 1e3;
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const c = j * nx + i; if (!out[c]) d[c] = Math.min(d[c], d[c - 1] + SO_G, d[c - nx] + SO_G, d[c - nx - 1] + W2, d[c - nx + 1] + W2); } for (let j = nz - 2; j > 0; j--) for (let i = nx - 2; i > 0; i--) { const c = j * nx + i; if (!out[c]) d[c] = Math.min(d[c], d[c + 1] + SO_G, d[c + nx] + SO_G, d[c + nx + 1] + W2, d[c + nx - 1] + W2); }
  for (let c = 0; c < N; c++) d[c] = -d[c]; sh.f = d; sh.x0 = x0; sh.z0 = z0; sh.nx = nx; sh.nz = nz; return sh;
}

// a plain box: for whatever has no model, and for the barricades, which have to be smooth to walk along
export const soBox = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Float32Array => { const p = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], out: number[] = []; for (const [a, b, c, d] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) out.push(...p[a], ...p[b], ...p[c], ...p[a], ...p[c], ...p[d]); return Float32Array.from(out); };
// trunks and poles say themselves how thick they are. Parts that hang far outside of that and do not touch the ground are leaves, wires and arms: nobody bumps into them and no bullet stops there
export const soBare = (T: Float32Array, hw: number, hd: number): Float32Array => {
  const n = T.length / 9, id = new Map<number, number>(), up: number[] = [], own = new Int32Array(n), top = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) { const k = t * 9 + v * 3, q = (Math.round(T[k] * 200 + 8192) * 16384 + Math.round(T[k + 1] * 200 + 8192)) * 16384 + Math.round(T[k + 2] * 200 + 8192); let i = id.get(q); if (i === undefined) { id.set(q, i = up.length); up.push(i); } if (v) up[top(i)] = top(own[t]); else own[t] = i; }
  const far = new Uint8Array(up.length), low = new Float32Array(up.length).fill(9), out: number[] = []; for (let k = 0; k < n * 9; k += 3) { const r = top(own[k / 9 | 0]); if (Math.abs(T[k]) > hw + 0.6 || Math.abs(T[k + 2]) > hd + 0.6) far[r] = 1; if (T[k + 1] < low[r]) low[r] = T[k + 1]; }
  for (let t = 0; t < n; t++) { const r = top(own[t]); if (!far[r] || low[r] < 0.3) for (let q = 0; q < 9; q++) out.push(T[t * 9 + q]); } return Float32Array.from(out);
};
const soKnown = new WeakMap<PropModel, SolidShape>();
export const soShape = (m: PropModel): SolidShape => { let s = soKnown.get(m); if (!s) { const q = m.meta && m.meta.solid, t = soCorners(m); s = cutShape(Array.isArray(q) && Math.max(q[0], q[1]) <= 1 ? soBare(t, q[0] / 2, q[1] / 2) : t); soKnown.set(m, s); } return s; };

// A barricade to walk along: a smooth block, nearly always equally deep, whatever it is made of, otherwise one catches on every joint. Struts may stick out a hand's breadth.
// Where the boards of a broken one hang out further, the block swells and falls again to both sides, so that one slides around it
const soBlocks = new WeakMap<PropModel, SolidShape>();
export const soWall = (m: PropModel): SolidShape => {
  let s = soBlocks.get(m); if (s) return s; const e = soShape(m).edge, far = [new Array<number>(10).fill(0), new Array<number>(10).fill(0)], t: number[] = [];   // how far every tenth of it sticks out to the front and to the back
  for (let k = 0; k < e.length; k += 4) { const n = Math.ceil(Math.hypot(e[k + 2] - e[k], e[k + 3] - e[k + 1]) / 0.03) + 1; for (let q = 0; q <= n; q++) { const i = Math.floor((e[k] + (e[k + 2] - e[k]) * q / n + 0.5) * 10), z = e[k + 1] + (e[k + 3] - e[k + 1]) * q / n, l = far[z < 0 ? 0 : 1]; if (i >= 0 && i < 10 && Math.abs(z) > l[i]) l[i] = Math.abs(z); } }
  far.forEach((l, back) => {
    const usual = back ? 0.17 : 0.27, way = back ? 1 : -1, line: [number, number][] = [[-0.55, 0]]; for (let i = -9.5; i < 10; i++) { const x = i / 10; let d = Math.abs(x) < 0.56 ? usual : 0; for (let q = 0; q < 10; q++) { const v = l[q] - 0.09, p = v - 0.7 * Math.max(0, Math.abs(x - q / 10 + 0.45) - 0.05); if (v > usual + 0.01 && p > usual && p > d) d = p; } if (d) line.push([x, d * way]); }
    line.push([0.55, 0]); for (let i = 1; i < line.length; i++) { const [x0, z0] = line[i - 1], [x1, z1] = line[i]; t.push(x0, 0, z0, x1, 0, z1, x1, 2, z1, x0, 0, z0, x1, 2, z1, x0, 2, z0); }
  }); s = cutShape(Float32Array.from(t)); soBlocks.set(m, s); return s;
};
let soArmShape: SolidShape | null = null;
export const soArm = (): SolidShape => soArmShape ||= cutShape(soBox(-0.16, 0.55, 0, 2, -0.16, 0.16));

// The tree of boxes for bullets: triangles sorted so that neighbours lie together, four in a box, two boxes in a bigger one, and so on
const soTree = (s: SolidShape): void => {
  const T = s.tri, n = T.length / 9, big = Math.max(s.hi[0] - s.lo[0], s.hi[1] - s.lo[1], s.hi[2] - s.lo[2], 1e-3), key = new Float64Array(n), wide = (v: number): number => { v = (v | v << 16) & 0x30000ff; v = (v | v << 8) & 0x300f00f; v = (v | v << 4) & 0x30c30c3; return (v | v << 2) & 0x9249249; };
  for (let k = 0; k < n; k++) { let c = 0; for (let q = 0; q < 3; q++) c += wide(((T[k * 9 + q] + T[k * 9 + 3 + q] + T[k * 9 + 6 + q]) / 3 - s.lo[q]) / big * 1023 | 0) * (1 << q); key[k] = c * 65536 + k; } key.sort();
  const t = new Float32Array(n * 9); for (let k = 0; k < n; k++) { const f = key[k] % 65536 * 9; for (let q = 0; q < 9; q++) t[k * 9 + q] = T[f + q]; } s.tri = t; let L = 1; while (L * 4 < n) L *= 2; const b = new Float32Array(L * 12); for (let k = 0; k < L * 2; k++) for (let q = 0; q < 3; q++) { b[k * 6 + q] = 1e9; b[k * 6 + 3 + q] = -1e9; }
  for (let k = 0; k < n; k++) { const o = (L + (k >> 2)) * 6; for (let q = 0; q < 9; q++) { const v = t[k * 9 + q], a = q % 3; if (v < b[o + a]) b[o + a] = v; if (v > b[o + 3 + a]) b[o + 3 + a] = v; } } for (let k = L - 1; k; k--) for (let q = 0; q < 3; q++) { b[k * 6 + q] = Math.min(b[k * 12 + q], b[k * 12 + 6 + q]); b[k * 6 + 3 + q] = Math.max(b[k * 12 + 3 + q], b[k * 12 + 9 + q]); } for (let k = 1; k < L * 2; k++) if (b[k * 6] > 1e8) for (let q = 0; q < 6; q++) b[k * 6 + q] = 1e9;   /* an empty box is far away */ s.box = b; s.leaves = L;
};
const soStack = new Int32Array(64), soHit = { n: 0 };   // n: the triangle that was hit last
// how far a line flies until it meets one of the triangles, or "best" when it meets none before that
const soCast = (s: SolidShape, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, best: number): number => {
  if (!s.box) soTree(s); const b = s.box!, T = s.tri, L = s.leaves, ix = 1 / (Math.abs(dx) < 1e-9 ? 1e-9 : dx), iy = 1 / (Math.abs(dy) < 1e-9 ? 1e-9 : dy), iz = 1 / (Math.abs(dz) < 1e-9 ? 1e-9 : dz); let sp = 0; soStack[sp++] = 1; 
  while (sp) {
     const k = soStack[--sp], o = k * 6, a = (b[o] - ox) * ix, c = (b[o + 3] - ox) * ix, e = (b[o + 1] - oy) * iy, f = (b[o + 4] - oy) * iy, g = (b[o + 2] - oz) * iz, h = (b[o + 5] - oz) * iz, l = Math.max(Math.min(a, c), Math.min(e, f), Math.min(g, h)), u = Math.min(Math.max(a, c), Math.max(e, f), Math.max(g, h)); if (u < 0 || l > u || l > best) continue;
    if (k < L) { soStack[sp++] = k * 2; soStack[sp++] = k * 2 + 1; continue; }
    for (let i = (k - L) * 36, end = Math.min(i + 36, T.length); i < end; i += 9) {  const ax = T[i], ay = T[i + 1], az = T[i + 2], px = T[i + 3] - ax, py = T[i + 4] - ay, pz = T[i + 5] - az, qx = T[i + 6] - ax, qy = T[i + 7] - ay, qz = T[i + 8] - az, cx = dy * qz - dz * qy, cy = dz * qx - dx * qz, cz = dx * qy - dy * qx, det = px * cx + py * cy + pz * cz; if (det > -1e-10 && det < 1e-10) continue; const v = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, m = (tx * cx + ty * cy + tz * cz) * v; if (m < 0 || m > 1) continue; const rx = ty * pz - tz * py, ry = tz * px - tx * pz, rz = tx * py - ty * px, w = (dx * rx + dy * ry + dz * rz) * v; if (w < 0 || m + w > 1) continue; const t = (qx * rx + qy * ry + qz * rz) * v; if (t > 1e-3 && t < best) { best = t; soHit.n = i; } }
  } return best;
};

export interface SolidGrid { town: Uint8Array; cell: Int16Array; ring: Uint8Array }   // the whole cells of the world. ring: 1 = part of a barricade or a gate, nobody gets through that by himself
export type Solids = ReturnType<typeof createSolids>;
export function createSolids(G: SolidGrid) {
  const N = SO_SIZE * SO_SIZE, walkIn: (SolidThing[] | null)[] = new Array(N).fill(null), shotIn: (SolidThing[] | null)[] = new Array(N).fill(null); let shotNo = 0;
  // ---------- where everything stands: every cell knows what reaches into it ----------
  const inCells = (q: SolidThing, a0: number, b0: number, a1: number, b1: number, lists: (SolidThing[] | null)[], exact: boolean): void => {   // the rectangle in the space of the model
    const s = q.s, f = q.sh, xs: number[] = [], zs: number[] = []; for (const a of [a0, a1]) for (const b of [b0, b1]) { xs.push(q.x + (a * q.cos + b * q.sin) * s); zs.push(q.z + (b * q.cos - a * q.sin) * s); }
    for (let j = Math.max(0, Math.floor(Math.min(...zs))); j <= Math.min(SO_SIZE - 1, Math.max(...zs)); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs))); i <= Math.min(SO_SIZE - 1, Math.max(...xs)); i++) {
      const dx = i + 0.5 - q.x, dz = j + 0.5 - q.z, a = (dx * q.cos - dz * q.sin) / s, b = (dx * q.sin + dz * q.cos) / s, oa = Math.max(a0 - a, a - a1, 0), ob = Math.max(b0 - b, b - b1, 0); if (Math.hypot(oa, ob) * s > 0.71) continue; if (exact && !oa && !ob && level(f, a, b) * s > SO_FAR + 0.73) continue; const c = j * SO_SIZE + i; (lists[c] ||= []).push(q);
    }
  };
  const add = (sh: SolidShape, x: number, z: number, yaw: number, s: number, o: { top: number; id?: number; walk?: boolean; shot?: boolean; fix?: boolean; low?: boolean }): SolidThing => {
    const q: SolidThing = { sh, x, z, sin: Math.sin(yaw), cos: Math.cos(yaw), s, top: o.top, id: o.id ?? -1, walk: o.walk !== false && !!sh.f, shot: o.shot !== false, fix: !!o.fix, low: !!o.low, mark: 0 };
    if (q.walk) { inCells(q, sh.x0, sh.z0, sh.x0 + (sh.nx - 1) * SO_G, sh.z0 + (sh.nz - 1) * SO_G, walkIn, true); forget(q); } if (q.shot) inCells(q, sh.lo[0], sh.lo[2], sh.hi[0], sh.hi[2], shotIn, false); return q;
  };
  const drop = (q: SolidThing): void => { const r = (Math.hypot(Math.max(-q.sh.lo[0], q.sh.hi[0]), Math.max(-q.sh.lo[2], q.sh.hi[2])) + 1) * q.s + 1; for (let j = Math.max(0, Math.floor(q.z - r)); j <= Math.min(SO_SIZE - 1, q.z + r); j++) for (let i = Math.max(0, Math.floor(q.x - r)); i <= Math.min(SO_SIZE - 1, q.x + r); i++) for (const l of [walkIn, shotIn]) { const c = j * SO_SIZE + i, k = l[c] ? l[c]!.indexOf(q) : -1; if (k >= 0) { l[c]!.splice(k, 1); if (!l[c]!.length) l[c] = null; } } if (q.walk) forget(q); };

  // ---------- walking ----------
  // the distance to the outline of one shape, smooth between the points of its grid. 9 = far away
  const level = (s: SolidShape, a: number, b: number): number => { const u = (a - s.x0) * 10, v = (b - s.z0) * 10; if (u < 0 || v < 0 || u >= s.nx - 1 || v >= s.nz - 1) return 9; const i = u | 0, j = v | 0, p = u - i, q = v - j, f = s.f!, o = j * s.nx + i; return (f[o] * (1 - p) + f[o + 1] * p) * (1 - q) + (f[o + s.nx] * (1 - p) + f[o + s.nx + 1] * p) * q; };
  const of = (q: SolidThing, x: number, z: number): number => { const a = x - q.x, b = z - q.z; return level(q.sh, (a * q.cos - b * q.sin) / q.s, (a * q.sin + b * q.cos) / q.s) * q.s; };
  let touch: SolidThing | null = null;   // what was nearest in the last question
  // how much room is there around this point for somebody whose feet are at height y? Below 0 = inside something, 9 = plenty
  const near = (x: number, z: number, y: number): number => { touch = null; const l = walkIn[(z | 0) * SO_SIZE + (x | 0)]; let d = 9; if (l) for (let k = 0; k < l.length; k++) { const q = l[k]; if (q.top <= y + STEP_UP) continue; const v = of(q, x, z); if (v < d) { d = v; touch = q; } } return d; };
  const n1 = { x: 0, z: 0 }, away = (q: SolidThing, x: number, z: number): void => { const h = 0.05, a = of(q, x + h, z) - of(q, x - h, z), b = of(q, x, z + h) - of(q, x, z - h), l = Math.hypot(a, b); if (l > 1e-4 && l < 1) { n1.x = a / l; n1.z = b / l; } else { const p = x - q.x, r = z - q.z, m = Math.hypot(p, r) || 1; n1.x = p / m; n1.z = r / m; } };
  // the way the wall runs as a whole: sills and drainpipes should not stop anybody who walks along it
  const n2 = { x: 0, z: 0 }, broad = (x: number, z: number, y: number): void => { let a = 0, b = 0; for (let k = 0; k < 12; k++) { const u = Math.sin(k * 0.5236), v = Math.cos(k * 0.5236), f = Math.min(0.5, near(x + u * 0.45, z + v * 0.45, y)); a += u * f; b += v * f; } const l = Math.hypot(a, b); if (l > 1e-3) { n2.x = a / l; n2.z = b / l; } else { n2.x = n1.x; n2.z = n1.z; } };
  // One step of a body with radius r: along whatever is in the way, never into it. at.vx, at.vz = its speed, what goes into the wall is taken away. at.top = how high the obstacle is, -1 = none
  const at = { x: 0, z: 0, vx: 0, vz: 0, top: -1 }, slide = (x: number, z: number, y: number, r: number, dt: number, people = true): typeof at => {
    at.top = -1; const l = Math.hypot(at.vx, at.vz) * dt; let d0 = near(x, z, y); if (d0 >= r + l) { at.x = x + at.vx * dt; at.z = z + at.vz * dt; return at; } const n = Math.max(1, Math.ceil(l / (r * 0.5))), h = dt / n, ax = x, az = z, ux = at.vx, uz = at.vz, in0 = d0;
    for (let k = 0; k < n; k++) {
      let X = x + at.vx * h, Z = z + at.vz * h, d = near(X, Z, y);
      for (let i = 0; i < 5 && d < r && touch; i++) {
        const q: SolidThing = touch; if (q.top > at.top) at.top = q.top; away(q, X, Z); const nx = n1.x, nz = n1.z, into = at.vx * nx + at.vz * nz;
        if (into < 0 && people) { broad(X, Z, y); const side = -nz * at.vx + nx * at.vz, w = Math.min(0, at.vx * n2.x + at.vz * n2.z), wx = at.vx - w * n2.x, wz = at.vz - w * n2.z, along = -nz * wx + nx * wz, full = Math.hypot(wx, wz), go = Math.abs(along) > full * 0.3 ? Math.sign(along) * Math.max(Math.abs(along), full * 0.8) : side; at.vx = -nz * go; at.vz = nx * go; }
        X += nx * (r - d + 0.001); Z += nz * (r - d + 0.001); d = near(X, Z, y);
      }
      if (d >= r - 0.02 || d >= d0) { x = X; z = Z; d0 = d; } else { at.vx = at.vz = 0; break; }
    }
    if (people && in0 >= r - 0.02) {   // whoever presses into a corner stands still there: never back from where one wants to go, and no faster than one really gets on
      const mx = x - ax, mz = z - az, m = Math.hypot(mx, mz), v = Math.hypot(at.vx, at.vz) * dt; if (mx * ux + mz * uz <= 0) { x = ax; z = az; at.vx = at.vz = 0; } else if (m < v * 0.3 || (m < 0.006 && mx * at.vx + mz * at.vz < 0)) { at.vx = mx / dt; at.vz = mz / dt; }
    }
    at.x = x; at.z = z; return at;
  };
  // is there room for a body with radius r all the way from a to b?
  // crowd: gates and barricades are in the way too, except for somebody within reach
  const open = (x0: number, z0: number, x1: number, z1: number, y: number, r: number, crowd = false): boolean => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, ring = crowd && l > 1.3; for (let t = 0; t < l;) { const X = x0 + dx * t / l, Z = z0 + dz * t / l, d = near(X, Z, y); if (d < r || (ring && G.ring[(Z | 0) * SO_SIZE + (X | 0)])) return false; t += Math.max(0.08, Math.min(d, SO_FAR) - r); } return true; };
  // the highest thing one stands on here, 0 = the ground. Walls, the roof and the tower are not in it
  const under = (x: number, z: number, y: number): number => { const l = walkIn[(z | 0) * SO_SIZE + (x | 0)]; let m = 0; if (l) for (const q of l) if (!q.fix && q.top <= y + STEP_UP && q.top > m && of(q, x, z) < 0.15) m = q.top; return m; };

  // ---------- bullets, thrown things and eyes ----------
  const shot = { t: 0, nx: 0, ny: 0, nz: 0, id: -1, hit: false };
  // the first thing a line meets. Goes from cell to cell and asks only what reaches into them. skip = a structure that is not in its own way, over = whoever shoots holds the gun over the barricades
  const line = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip = -1, over = false): typeof shot => {
    let cx = Math.floor(ox), cz = Math.floor(oz), best = max, got: SolidThing | null = null, tri = 0; const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) < 1e-9 ? 1e9 : Math.abs(1 / dx), iz = Math.abs(dz) < 1e-9 ? 1e9 : Math.abs(1 / dz); let tx = (dx > 0 ? cx + 1 - ox : ox - cx) * ix, tz = (dz > 0 ? cz + 1 - oz : oz - cz) * iz; shotNo++;
    for (let n = 0; n < 520; n++) {
      if (cx < 0 || cz < 0 || cx >= SO_SIZE || cz >= SO_SIZE) break; const l = shotIn[cz * SO_SIZE + cx]; if (l) for (let k = 0; k < l.length; k++) { const q = l[k]; if (q.mark === shotNo) continue; q.mark = shotNo; if (q.id === skip && skip >= 0) continue; const s = 1 / q.s, a = (ox - q.x) * s, b = (oz - q.z) * s, u = dx * s, v = dz * s, t = soCast(q.sh, a * q.cos - b * q.sin, oy * s, a * q.sin + b * q.cos, u * q.cos - v * q.sin, dy * s, u * q.sin + v * q.cos, best); if (t < best && !(over && q.low && oy + dy * t > q.top)) { best = t; got = q; tri = soHit.n; } }
      const t = Math.min(tx, tz); if (t >= best) break; if (tx < tz) { tx += ix; cx += sx; } else { tz += iz; cz += sz; }
    }
    shot.t = best; shot.hit = !!got; if (!got) return shot; const T = got.sh.tri, px = T[tri + 3] - T[tri], py = T[tri + 4] - T[tri + 1], pz = T[tri + 5] - T[tri + 2], qx = T[tri + 6] - T[tri], qy = T[tri + 7] - T[tri + 1], qz = T[tri + 8] - T[tri + 2], a = py * qz - pz * qy, b = pz * qx - px * qz, c = px * qy - py * qx, X = a * got.cos + c * got.sin, Z = c * got.cos - a * got.sin, l = (Math.hypot(X, b, Z) || 1) * (X * dx + b * dy + Z * dz > 0 ? -1 : 1); shot.nx = X / l; shot.ny = b / l; shot.nz = Z / l; shot.id = got.id; return shot;
  };

  // ---------- the fine map: points 25 cm apart, for the crowd close to our people and for everybody who finds a way himself ----------
  const NN = SO_M * SO_M, D8 = [1, -1, SO_M, -SO_M, SO_M + 1, SO_M - 1, 1 - SO_M, -1 - SO_M], BACK = [1, 0, 3, 2, 7, 6, 5, 4], SIDE = [0, 0, 0, 0, SO_M, SO_M, -SO_M, -SO_M], TIGHT = 15;   // TIGHT: nobody gets through where there is less room than this many cm on both sides
  const air = new Uint8Array(NN), xOf = (n: number): number => ((n & 1023) + 0.5) / NODE_M, zOf = (n: number): number => ((n >> 10) + 0.5) / NODE_M, cellOf = (n: number): number => (n >> 12) << 8 | (n & 1023) >> 2, nodeAt = (x: number, z: number): number => (z * NODE_M | 0) * SO_M + (x * NODE_M | 0);
  // the room at a point in cm. Asked once and remembered (plus one) until something changes near it
  const room = (n: number): number => { const v = air[n]; if (v) return v - 1; const d = near(xOf(n), zOf(n), 0), a = d <= 0 ? 0 : d >= 0.6 ? 60 : d * 100 | 0; air[n] = a + 1; return a; };
  const exits = new Map<number, number>(); let asked = false; const forget = (q: SolidThing): void => { exits.clear(); if (!asked) return; const f = q.sh, xs: number[] = [], zs: number[] = []; for (const a of [f.x0, f.x0 + f.nx * SO_G]) for (const b of [f.z0, f.z0 + f.nz * SO_G]) { xs.push(q.x + (a * q.cos + b * q.sin) * q.s); zs.push(q.z + (b * q.cos - a * q.sin) * q.s); } const i0 = Math.max(0, Math.floor(Math.min(...xs) * NODE_M) - 1), i1 = Math.min(SO_M - 1, Math.max(...xs) * NODE_M + 1); for (let j = Math.max(0, Math.floor(Math.min(...zs) * NODE_M) - 1); j <= Math.min(SO_M - 1, Math.max(...zs) * NODE_M + 1); j++) for (let i = i0; i <= i1; i++) air[j * SO_M + i] = 0; };
  // from one point to the next one: straight always, across only where no corner is in the way
  const joined = (n: number, m: number, k: number): boolean => k < 4 || room(n) + room(m) > 36 || room(n + SIDE[k]) >= TIGHT || room(m - SIDE[k]) >= TIGHT;
  // the ground outside of houses that hangs together, in whole cells
  const main = new Uint8Array(N); { const q = [128 * SO_SIZE + 128]; for (let r = 0; G.town[q[0]] && r < 40; r++) q[0]++; main[q[0]] = 1; for (let h = 0; h < q.length; h++) for (const d of [1, -1, SO_SIZE, -SO_SIZE]) { const c = q[h] + d; if (c >= 0 && c < N && !main[c] && !G.town[c]) { main[c] = 1; q.push(c); } } }
  const outside = (c: number): boolean => main[c] === 1 && G.cell[c] < 0;
  // a queue that gives the cheapest first
  const qHead = new Int32Array(1024), qNext = new Int32Array(1 << 17), qNode = new Int32Array(1 << 17); let qn = 0, live = 0, cost = 0;
  const fresh = (): void => { qHead.fill(-1); qn = live = cost = 0; asked = true; }, push = (n: number, v: number): void => { if (qn >= qNode.length) return; const b = v & 1023; qNode[qn] = n; qNext[qn] = qHead[b]; qHead[b] = qn++; live++; }, pop = (): number => { while (qHead[cost & 1023] < 0) cost++; const e = qHead[cost & 1023]; qHead[cost & 1023] = qNext[e]; live--; return qNode[e]; };

  // The way to our people, for the crowd: how far it is from every point around them. v: cost plus one, 20 a metre. to: the next point. Two of them, one is read while the other is made
  interface Chart { v: Uint16Array; to: Uint8Array; list: Int32Array; n: number }
  const blank = (): Chart => ({ v: new Uint16Array(NN), to: new Uint8Array(NN), list: new Int32Array(1 << 16), n: 0 }); let map = blank(), spare = blank();
  const ends: { x: number; z: number; d: number }[] = [], endOf = new Int32Array(N).fill(-1);   // where the big map takes over: whole cells and how far it is from there
  const chart = (people: { x: number; y: number; z: number; more: number; far: number; found: boolean }[]): void => {
    const m = spare; for (let k = 0; k < m.n; k++) m.v[m.list[k]] = 0; m.n = 0; for (const e of ends) endOf[(e.z | 0) * SO_SIZE + (e.x | 0)] = -1; ends.length = 0;
    const set = (n: number, v: number, to: number): void => { if (!m.v[n]) { if (m.n >= m.list.length) return; m.list[m.n++] = n; } m.v[n] = v + 1; m.to[n] = to; push(n, v); };
    // low: over whatever one can climb, when there is no other way in
    for (const p of people) for (let low = 0, first = m.n; low < 2 && !p.found; low++) {
      if (low) { for (let k = first; k < m.n; k++) m.v[m.list[k]] = 0; m.n = first; }   // again from the start: the points of the first try would block the second one
      fresh(); const fits = (n: number): number => G.ring[cellOf(n)] ? -1 : room(n) >= TIGHT ? (room(n) < 26 ? 2 : 0) : low && near(xOf(n), zOf(n), 1.8 - STEP_UP) >= TIGHT / 100 ? 40 : -1;
      for (const r of p.y > STEP_UP ? [1.35] : [0.42, 1.1]) { if (live) break; for (let j = Math.floor((p.z - r) * NODE_M); j <= (p.z + r) * NODE_M; j++) for (let i = Math.floor((p.x - r) * NODE_M); i <= (p.x + r) * NODE_M; i++) { const n = j * SO_M + i, d = Math.hypot(xOf(n) - p.x, zOf(n) - p.z); if (d > r || i < 1 || j < 1 || i > SO_M - 2 || j > SO_M - 2) continue; const v = p.more + Math.round(d * 20); if ((m.v[n] && m.v[n] <= v + 1) || fits(n) < 0 || !open(p.x, p.z, xOf(n), zOf(n), p.y, 0.04)) continue; set(n, v, 9); } }
      while (live) {
        const n = pop(), v = cost; if (m.v[n] !== v + 1) continue; if (v > p.far && (p.found || v > p.far + 900)) break; const c = cellOf(n); if (outside(c)) { p.found = true; const e = endOf[c]; if (e < 0) { endOf[c] = ends.length; ends.push({ x: (c & 255) + 0.5, z: (c >> 8) + 0.5, d: v >> 1 }); } else if (ends[e].d > v >> 1) ends[e].d = v >> 1; }
        const i = n & 1023, j = n >> 10; if (i < 2 || j < 2 || i > SO_M - 3 || j > SO_M - 3) continue; for (let k = 0; k < 8; k++) { const o = n + D8[k], w = v + (k < 4 ? 5 : 7), old = m.v[o]; if (old && old <= w + 1) { if (old <= w) p.found = p.found || outside(cellOf(o)); continue; } const f = fits(o); if (f < 0 || (old && old <= w + f + 1) || (f < 40 && !joined(n, o, k))) continue; set(o, w + f, BACK[k]); }
      }
    } spare = map; map = m;
  };
  // which way is it from here to the nearest of them? Looks about a metre ahead, so nobody walks in steps. Gives how far it is, ten a metre, or -1: this place is not on the map
  const go = { x: 0, z: 0, climb: false, r: 0.15 }, aim = (x: number, z: number, n: number): void => { const a = xOf(n) - x, b = zOf(n) - z, l = Math.hypot(a, b) || 1; go.x = a / l; go.z = b / l; };
  const lead = (x: number, z: number, wide: boolean): number => {
    let n = nodeAt(x, z), v = map.v[n]; if (!v) { if (!wide) return -1; let b = -1; for (const o of D8) { const q = map.v[n + o]; if (q && (!v || q < v) && open(x, z, xOf(n + o), zOf(n + o), 0, 0.01)) { v = q; b = n + o; } } if (b < 0) return -1; n = b; go.climb = room(n) < TIGHT; go.r = 0.15; aim(x, z, n); return v >> 1; }
    let c = n, one = n, least = Math.min(60, room(n)); go.climb = false; for (let s = 0; s < 4; s++) { const k = map.to[c]; if (k > 7) break; c += D8[k]; const a = room(c); if (!s) { one = c; if (a < TIGHT) { go.climb = true; break; } } else if (a < TIGHT) { c -= D8[k]; break; } if (a < least) least = a; }
    go.r = Math.max(TIGHT, Math.min(24, least)) / 100; aim(x, z, c !== one && open(x, z, xOf(c), zOf(c), 0, 0.12) ? c : one); return v >> 1;
  };

  // The shortest way from one point to the first that is good enough. Costs carry the number of the search, so nothing has to be wiped
  const sV = new Int32Array(NN), sTo = new Uint8Array(NN); let sNo = 0;
  const seek = (a: number, done: (n: number) => boolean, guess: (n: number) => number, ring: boolean, cap: number): number[] | null => {
    fresh(); sNo += 100000; if (sNo > 2e9) { sV.fill(0); sNo = 100000; } sV[a] = sNo; sTo[a] = 9; push(a, cost = guess(a));
    for (let k = 0; k < cap && live; k++) {
      const n = pop(), g = sV[n] - sNo; if (g + guess(n) !== cost) continue; if (done(n)) { const out = [n]; let c = n; while (sTo[c] < 8) { c += D8[sTo[c]]; out.push(c); } return out.reverse(); }
      const i = n & 1023, j = n >> 10; if (i < 2 || j < 2 || i > SO_M - 3 || j > SO_M - 3) continue; for (let q = 0; q < 8; q++) { const o = n + D8[q], a2 = room(o); if (a2 < TIGHT || (ring && G.ring[cellOf(o)])) continue; const w = g + (q < 4 ? 5 : 7) + (a2 < 30 ? 3 : 0); if (sV[o] >= sNo && sV[o] - sNo <= w) continue; if (!joined(n, o, q)) continue; sV[o] = sNo + w; sTo[o] = BACK[q]; push(o, w + guess(o)); }
    } return null;
  };
  // the infected who followed somebody in between the houses and lost them there: the way back to open ground. False = there is none
  const leave = (x: number, z: number): boolean => { const a = nodeAt(x, z); let e = exits.get(a); if (e === undefined) { const w = seek(a, n => outside(cellOf(n)), () => 0, true, 5000); if (w) for (let k = 0; k < w.length; k++) exits.set(w[k], w[Math.min(k + 1, w.length - 1)]); else exits.set(a, -1); e = exits.get(a)!; } if (e < 0) return false; let far = e; for (let k = 0; k < 3; k++) far = exits.get(far) ?? far; aim(x, z, open(x, z, xOf(far), zOf(far), 0, 0.12) ? far : e); go.r = 0.15; go.climb = false; return true; };
  // the way of one of our own people, as points with a free line between them. close = how near is near enough, blind = something may stand between the last point and the goal
  const route = (x0: number, z0: number, x1: number, z1: number, close = 0.25, blind = false, most = 16000): [number, number][] | null => {
    let a = -1, bd = 9; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const n = nodeAt(x0, z0) + j * SO_M + i, d = Math.hypot(xOf(n) - x0, zOf(n) - z0); if (d < bd && room(n) >= TIGHT && open(x0, z0, xOf(n), zOf(n), 0, 0.05)) { bd = d; a = n; } } if (a < 0) return null; const gi = nodeAt(x1, z1) & 1023, gj = nodeAt(x1, z1) >> 10, off = Math.ceil(close * NODE_M) * 7;
    const w = seek(a, n => Math.hypot(xOf(n) - x1, zOf(n) - z1) <= close && (blind || open(xOf(n), zOf(n), x1, z1, 0, 0.02)), n => { const p = Math.abs((n & 1023) - gi), q = Math.abs((n >> 10) - gj); return Math.max(0, 5 * Math.max(p, q) + 2 * Math.min(p, q) - off); }, false, most); if (!w) return null;
    const out: [number, number][] = []; let x = x0, z = z0; for (let i = 0; i < w.length - 1;) { let j = i + 1; while (j < w.length - 1) { const t = Math.min(j + 3, w.length - 1); if (!open(x, z, xOf(w[t]), zOf(w[t]), 0, 0.24)) break; j = t; } x = xOf(w[j]); z = zOf(w[j]); out.push([x, z]); i = j; } if (close < 0.5 && open(x, z, x1, z1, 0, 0.24)) out.push([x1, z1]); return out;
  };
  return { add, drop, near, slide, at, open, under, line, chart, ends, lead, go, leave, route, room, nodeAt, charted: (x: number, z: number): boolean => map.v[nodeAt(x, z)] > 0, thingsAt: (x: number, z: number): SolidThing[] => walkIn[(z | 0) * SO_SIZE + (x | 0)] || [], away: (x: number, z: number): { x: number; z: number } => { if (touch) away(touch, x, z); return n1; }, get touch() { return touch; } };
}
