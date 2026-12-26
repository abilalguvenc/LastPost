// The model workshop. Figures are sculpted from soft shapes and get bones, things are built from bevelled pieces.
// Both get baked shading and simpler versions for the distance. See MODELS.md for how to use it.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// ---------- small maths ----------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.sqrt(dot(a, a)), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// rotation as 9 numbers, row by row. Order: turn (y), then pitch (x), then roll (z)
export const euler = ([x, y, z]) => { const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z); return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]; };
export const rot = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const rmul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]); return o; };
export const rinv = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

// ---------- colours ----------
export const COLORS = { INK: '#12161C', NIGHT: '#1C313D', MIST: '#4F7C84', BONE: '#E8DCC0', SIGNAL: '#D63B26', LAMP: '#F4A62A', MOSS: '#6F7F4B', RUST: '#8C4A2F', DENIM: '#3F5872', CLAY: '#B08A63', WOOD: '#8A6240', ASPHALT: '#3A3F42', CONCRETE: '#9A9787', STEEL: '#6C7679', OLIVE: '#5B5F3E', WOOL: '#7A6A58' };
const lin1 = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export const color = c => { if (Array.isArray(c)) return c; const h = COLORS[c] || c, n = parseInt(h.slice(1), 16); if (!Number.isFinite(n) || h.length !== 7) throw new Error('unknown colour ' + c); return [lin1((n >> 16 & 255) / 255), lin1((n >> 8 & 255) / 255), lin1((n & 255) / 255)]; };
export const blend = (a, b, t) => mix(color(a), color(b), t);          // blend('WOOD', 'INK', 0.3)
export const lighter = (c, k) => mix(color(c), color('BONE'), k), darker = (c, k) => mix(color(c), color('INK'), k);
const byte = v => clamp(Math.round(Math.sqrt(clamp(v, 0, 1)) * 255), 0, 255);

// ---------- soft shapes for figures: each has d(x, y, z) = distance to its surface, negative inside ----------
const around = (pts, r) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r); hi[i] = Math.max(hi[i], p[i] + r); } return { lo, hi }; };
const pair = v => Array.isArray(v) ? v : [v, v];
export const capsule = (a, b, ra, rb = ra) => { const q = sub(b, a), l2 = dot(q, q) || 1e-9; return { ...around([a, b], Math.max(ra, rb)), d: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; const t = clamp((px * q[0] + py * q[1] + pz * q[2]) / l2, 0, 1), dx = px - q[0] * t, dy = py - q[1] * t, dz = pz - q[2] * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t); } }; };
export const ball = (c, r) => { const [a, b, e] = Array.isArray(r) ? r : [r, r, r]; return { lo: [c[0] - a, c[1] - b, c[2] - e], hi: [c[0] + a, c[1] + b, c[2] + e], d: (x, y, z) => { const px = (x - c[0]) / a, py = (y - c[1]) / b, pz = (z - c[2]) / e, k0 = Math.sqrt(px * px + py * py + pz * pz), k1 = Math.sqrt(px * px / a / a + py * py / b / b + pz * pz / e / e); return k1 < 1e-6 ? -Math.min(a, b, e) : k0 * (k0 - 1) / k1; } }; };
// a carved limb or trunk from a to b. w = width, dp = depth (one number or [start, end]), mw / md = width and depth in the middle, r = rounding, cut = how much the four long edges are cut off (0 to 1), front = where its depth points
export const slab = (a, b, o) => {
  const L = len(sub(b, a)), ax = norm(sub(b, a)); let fr = o.front || (Math.abs(ax[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]); fr = norm(sub(fr, mul(ax, dot(fr, ax)))); const sd = cross(ax, fr);
  const [w0, w1] = pair(o.w), [d0, d1] = pair(o.dp ?? o.w), mw = o.mw ?? (w0 + w1) / 2, md = o.md ?? (d0 + d1) / 2, r = o.r ?? 0.018, c = o.cut ?? 0.55; const at3 = (p, m, q, t) => p * (1 - t) * (1 - 2 * t) + 4 * m * t * (1 - t) + q * t * (2 * t - 1);
  return { ...around([a, b], Math.max(w0, w1, mw, d0, d1, md) * 0.75), d: (x, y, z) => { const v0 = x - a[0], v1 = y - a[1], v2 = z - a[2], yy = v0 * ax[0] + v1 * ax[1] + v2 * ax[2], t = clamp(yy / L, 0, 1), hx = at3(w0, mw, w1, t) / 2, hz = at3(d0, md, d1, t) / 2; const X = Math.abs(v0 * sd[0] + v1 * sd[1] + v2 * sd[2]), Z = Math.abs(v0 * fr[0] + v1 * fr[1] + v2 * fr[2]); const rr = Math.min(r, hx, hz); const qx = X - hx + rr, qy = Math.abs(yy - L / 2) - L / 2 + rr, qz = Z - hz + rr; const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0); let d = Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - rr; if (c > 0) d = Math.max(d, (X + Z - hx - hz + c * Math.min(hx, hz)) * 0.7071); return d; } };
};
// a carved block. size = [width, height, depth], top = [scale of width, scale of depth] at the upper end
export const block = (c, size, o = {}) => {
  const m = rinv(euler(o.rot || [0, 0, 0])), h = [size[0] / 2, size[1] / 2, size[2] / 2], [tx, tz] = o.top || [1, 1], r = o.r ?? 0.015, cut = o.cut ?? 0;
  return { ...around([c], Math.hypot(h[0] * Math.max(1, tx), h[1], h[2] * Math.max(1, tz)) + 0.005), d: (x, y, z) => { const v = rot(m, [x - c[0], y - c[1], z - c[2]]), t = clamp(v[1] / h[1] * 0.5 + 0.5, 0, 1), hx = h[0] * lerp(1, tx, t), hz = h[2] * lerp(1, tz, t); const rr = Math.min(r, hx, hz, h[1]), qx = Math.abs(v[0]) - hx + rr, qy = Math.abs(v[1]) - h[1] + rr, qz = Math.abs(v[2]) - hz + rr, mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0); let d = Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - rr; if (cut > 0) d = Math.max(d, (Math.abs(v[0]) + Math.abs(v[2]) - hx - hz + cut * Math.min(hx, hz)) * 0.7071); return d; } };
};
export const ring = (c, axis, R, r) => { const n = norm(axis); return { ...around([c], R + r), d: (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], h = dot(p, n), q = Math.sqrt(Math.max(dot(p, p) - h * h, 0)) - R; return Math.sqrt(q * q + h * h) - r; } }; };
export const shape = (lo, hi, d) => ({ lo, hi, d });

// ---------- bones ----------
export const MATS = ['skin', 'top', 'legs', 'hair', 'shoes', 'flesh', 'eyes', 'metal', 'extra', 'extra2', 'bone', 'dark', 'skin2', 'strap', 'under', 'spare'];
const mat34 = (r, t) => ({ r, t }), mm = (a, b) => ({ r: rmul(a.r, b.r), t: add(rot(a.r, b.t), a.t) }), minv = a => { const r = rinv(a.r); return { r, t: mul(rot(r, a.t), -1) }; };
// defs: [name, parent or null, [x, y, z] from the parent joint, bind rotation]. A figure faces +z, its left hand is on +x, y is up.
export function makeRig(defs) {
  const names = defs.map(d => d[0]), idx = Object.fromEntries(names.map((n, i) => [n, i])), parent = defs.map(d => d[1] === null ? -1 : idx[d[1]]);
  const fk = pose => { const w = []; defs.forEach((d, i) => { const p = pose[d[0]], off = [d[2][0] + (p.px || 0), d[2][1] + (p.py || 0), d[2][2] + (p.pz || 0)]; const local = mat34(p.m || euler([p.x || 0, p.y || 0, p.z || 0]), off); w[i] = parent[i] < 0 ? local : mm(w[parent[i]], local); if (p.world) w[i].r = p.world; }); return w; };
  const bindPose = Object.fromEntries(defs.map(d => [d[0], { x: (d[3] || [0, 0, 0])[0], y: (d[3] || [0, 0, 0])[1], z: (d[3] || [0, 0, 0])[2] }])), bind = fk(bindPose), inv = bind.map(minv);
  const rig = { names, idx, parent, defs, clips: {}, rows: [], at: Object.fromEntries(names.map((n, i) => [n, bind[i].t])), dir: n => rot(bind[idx[n]].r, [0, -1, 0]), bindRot: n => bind[idx[n]].r };
  const push = w => { const o = []; w.forEach((m, i) => { const k = mm(m, inv[i]); o.push(k.r[0], k.r[1], k.r[2], k.t[0], k.r[3], k.r[4], k.r[5], k.t[1], k.r[6], k.r[7], k.r[8], k.t[2]); }); rig.rows.push(o); };
  { const o = []; bind.forEach(b => o.push(b.t[0], b.t[1], b.t[2], 1, 0, 0, 0, 0, 0, 0, 0, 0)); rig.rows.push(o); }   // row 0: where the joints are
  const lengthTo = (a, b) => len(sub(bind[idx[a]].t, bind[idx[b]].t));
  // two-bone reach: upper and lower are bone names, end is the joint after them. goal = place for the end joint, pole = direction the knee or elbow points to
  const reach = (pose, upper, lower, end, goal, pole) => {
    const w = fk(pose), i = idx[upper], root = w[i].t, l1 = lengthTo(upper, lower), l2 = lengthTo(lower, end); let to = sub(goal, root); const d = clamp(len(to), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995); to = norm(to);
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca); let pl = norm(sub(pole, mul(to, dot(pole, to)))); const knee = add(root, add(mul(to, l1 * ca), mul(pl, l1 * sa))), tip = add(root, mul(to, d));
    const frame = (dir, fwd) => { const y = mul(dir, -1); let z = norm(sub(fwd, mul(y, dot(fwd, y)))); const x = cross(y, z); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
    const bendDir = rig.kneeForward?.[upper] ?? 1; pose[upper].world = frame(norm(sub(knee, root)), mul(pl, bendDir)); pose[lower].world = frame(norm(sub(tip, knee)), mul(pl, bendDir));
  };
  // clip('run', { dur: 0.6, loop: true, frames: 18, pose(t, P) { P.chest.x = 0.3; ... } })   t runs from 0 to 1. P.<bone> = { x, y, z angles, px, py, pz shift }
  rig.clip = (name, o) => {
    const n = o.frames || Math.max(2, Math.round(o.dur * 30)), row = rig.rows.length;
    for (let i = 0; i <= n; i++) { const P = Object.fromEntries(names.map(b => [b, { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0 }])); P.reach = (u, l, e, goal, pole) => reach(P, u, l, e, goal, pole); P.where = b => fk(P)[idx[b]]; o.pose(o.loop && i === n ? 0 : i / n, P); push(fk(P)); }
    rig.clips[name] = { row, n, dur: o.dur, loop: !!o.loop };
  };
  return rig;
}
// a person of about 1.78 m with slightly big head, hands and boots. s = changes, for example { arm: 1.2, leg: 0.9, shoulder: 1.1, bones: [extra bones] }
export function personRig(s = {}) {
  const a = s.arm ?? 1, l = s.leg ?? 1, w = s.shoulder ?? 1, h = s.hip ?? 1, sp = s.spine ?? 1;
  const rig = makeRig([['hips', null, [0, 0.09 + 0.84 * l, 0]], ['spine', 'hips', [0, 0.10 * sp, 0]], ['chest', 'spine', [0, 0.17 * sp, 0]], ['neck', 'chest', [0, 0.25 * sp, -0.005]], ['head', 'neck', [0, 0.075, 0.01]], ['jaw', 'head', [0, 0.055, 0.02]],
    ['armL', 'chest', [0.19 * w, 0.185 * sp, 0], [0, 0, 0.62]], ['foreL', 'armL', [0, -0.285 * a, 0], [-0.12, 0, 0]], ['handL', 'foreL', [0, -0.255 * a, 0]], ['armR', 'chest', [-0.19 * w, 0.185 * sp, 0], [0, 0, -0.62]], ['foreR', 'armR', [0, -0.285 * a, 0], [-0.12, 0, 0]], ['handR', 'foreR', [0, -0.255 * a, 0]],
    ['legL', 'hips', [0.095 * h, -0.02, 0], [0, 0, 0.07]], ['shinL', 'legL', [0, -0.41 * l, 0]], ['footL', 'shinL', [0, -0.41 * l, 0], [0, 0, -0.07]], ['legR', 'hips', [-0.095 * h, -0.02, 0], [0, 0, -0.07]], ['shinR', 'legR', [0, -0.41 * l, 0]], ['footR', 'shinR', [0, -0.41 * l, 0], [0, 0, 0.07]], ...(s.bones || [])]);
  rig.kneeForward = { legL: 1, legR: 1, armL: -1, armR: -1 }; return rig;
}
// smooth curves through keys [[time, value], ...]: wave() goes round and round (0 to 1), curve() starts and stops
export const curve = (t, keys) => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i], u = (t - a) / (b - a || 1); return lerp(va, vb, u * u * (3 - 2 * u)); } return keys[keys.length - 1][1]; };
export const wave = (t, keys) => { const n = keys.length; t -= Math.floor(t); const P = i => { const k = ((i % n) + n) % n, turn = Math.floor(i / n); return [keys[k][0] + turn, keys[k][1]]; }; let i = 0; while (i < n && P(i)[0] <= t) i++; const p1 = P(i - 1), p2 = P(i), p0 = P(i - 2), p3 = P(i + 1), u = (t - p1[0]) / (p2[0] - p1[0] || 1), m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * (p2[0] - p1[0]), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[1] + (u3 - u2) * m2; };

// ---------- making a mesh from soft shapes ----------
function surface(f, lo, hi, step) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / step) + 5), o = lo.map(v => v - step * 2), [nx, ny, nz] = N, F = new Float32Array(nx * ny * nz), S = [1, nx, nx * ny], B = 4, R = step * B * 0.87 * 1.45;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const c = f(o[0] + (i + 1.5) * step, o[1] + (j + 1.5) * step, o[2] + (k + 1.5) * step), far = Math.abs(c) > R; for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) F[ii + jj * nx + kk * S[2]] = far ? c : f(o[0] + ii * step, o[1] + jj * step, o[2] + kk * step); }
  const id = new Int32Array(F.length).fill(-1), P = [], T = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], C = [0, 1, 2, 3, 4, 5, 6, 7].map(b => (b & 1) + ((b >> 1) & 1) * nx + ((b >> 2) & 1) * S[2]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const g = i + j * nx + k * S[2]; let m = 0; for (let b = 0; b < 8; b++) if (F[g + C[b]] < 0) m |= 1 << b; if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) { if (((m >> a) & 1) === ((m >> b) & 1)) continue; const va = F[g + C[a]], t = va / (va - F[g + C[b]]); x += lerp(a & 1, b & 1, t); y += lerp((a >> 1) & 1, (b >> 1) & 1, t); z += lerp((a >> 2) & 1, (b >> 2) & 1, t); c++; }
    id[g] = P.length; P.push([o[0] + (i + x / c) * step, o[1] + (j + y / c) * step, o[2] + (k + z / c) * step]); const q = [i, j, k];
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3; if (!q[b] || !q[e]) continue; const s0 = F[g] < 0, s1 = F[g + S[a]] < 0; if (s0 === s1) continue; const v = [id[g], id[g - S[b]], id[g - S[b] - S[e]], id[g - S[e]]]; if (v.some(u => u < 0)) continue; if (!s0) v.reverse(); if (len(sub(P[v[0]], P[v[2]])) < len(sub(P[v[1]], P[v[3]]))) T.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]); else T.push([v[0], v[1], v[3]], [v[1], v[2], v[3]]); }
  }
  return { P, T };
}
// removes triangles where they are missed least and keeps the lines between materials. Returns one mesh per target
export function simplify(P, T, targets, weightDiff = () => 0) {
  const n = P.length, pos = P.map(p => p.slice()), Q = Array.from({ length: n }, () => new Float64Array(10)), tris = T.map(t => t.slice()), alive = new Uint8Array(tris.length).fill(1), vt = Array.from({ length: n }, () => new Set()), ver = new Uint32Array(n), dead = new Uint8Array(n);
  const plane = (q, a, b, c, d, w) => { q[0] += w * a * a; q[1] += w * a * b; q[2] += w * a * c; q[3] += w * a * d; q[4] += w * b * b; q[5] += w * b * c; q[6] += w * b * d; q[7] += w * c * c; q[8] += w * c * d; q[9] += w * d * d; };
  const edges = new Map(), ek = (a, b) => a < b ? a * n + b : b * n + a; let live = tris.length;
  tris.forEach((t, i) => { const nn = cross(sub(pos[t[1]], pos[t[0]]), sub(pos[t[2]], pos[t[0]])), area = len(nn) / 2; if (area < 1e-12) { alive[i] = 0; live--; return; } const u = norm(nn), d = -dot(u, pos[t[0]]); for (let e = 0; e < 3; e++) { vt[t[e]].add(i); plane(Q[t[e]], u[0], u[1], u[2], d, area); const k = ek(t[e], t[(e + 1) % 3]); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(i); } });
  for (const [k, ts] of edges) { if (ts.length === 2 && tris[ts[0]][3] === tris[ts[1]][3]) continue; const a = Math.floor(k / n), b = k % n, e = sub(pos[b], pos[a]), l = len(e); for (const i of ts) { const t = tris[i], u = norm(cross(sub(pos[t[1]], pos[t[0]]), sub(pos[t[2]], pos[t[0]]))), m = norm(cross(e, u)), d = -dot(m, pos[a]); plane(Q[a], m[0], m[1], m[2], d, l * l * 3); plane(Q[b], m[0], m[1], m[2], d, l * l * 3); } }
  const heap = [], up = i => { const x = heap[i]; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].c <= x.c) break; heap[i] = heap[p]; i = p; } heap[i] = x; }, down = i => { const x = heap[i], m = heap.length; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && heap[c + 1].c < heap[c].c) c++; if (heap[c].c >= x.c) break; heap[i] = heap[c]; i = c; } heap[i] = x; };
  const err = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const push = (a, b) => { const q = new Float64Array(10); for (let i = 0; i < 10; i++) q[i] = Q[a][i] + Q[b][i]; const A = pos[a], B = pos[b], m = mix(A, B, 0.5); let best = m, c = err(q, ...m); for (const p of [A, B]) { const e = err(q, ...p); if (e < c) { c = e; best = p; } }
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]); if (Math.abs(det) > 1e-14) { const x = -(q[3] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[6] * q[7] - q[5] * q[8]) + q[2] * (q[6] * q[5] - q[4] * q[8])) / det, y = -(q[0] * (q[6] * q[7] - q[8] * q[5]) - q[3] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[8] - q[6] * q[2])) / det, z = -(q[0] * (q[4] * q[8] - q[5] * q[6]) - q[1] * (q[1] * q[8] - q[6] * q[2]) + q[3] * (q[1] * q[5] - q[4] * q[2])) / det; if (len(sub([x, y, z], m)) < len(sub(A, B)) * 1.2) { const e = err(q, x, y, z); if (e < c) { c = e; best = [x, y, z]; } } }
    const l = len(sub(A, B)); heap.push({ c: Math.max(c, 0) * (1 + 5 * weightDiff(A, B)) + l * l * l * 2e-6, a, b, va: ver[a], vb: ver[b], p: best }); up(heap.length - 1); };
  for (const k of edges.keys()) push(Math.floor(k / n), k % n);
  const snaps = [], snap = () => { const map = new Map(), pp = [], tt = []; tris.forEach((t, i) => { if (!alive[i]) return; const r = [0, 1, 2].map(e => { if (!map.has(t[e])) { map.set(t[e], pp.length); pp.push(pos[t[e]].slice()); } return map.get(t[e]); }); tt.push([...r, t[3]]); }); snaps.push({ P: pp, T: tt }); };
  for (const goal of targets) {
    while (live > goal && heap.length) {
      const h = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; down(0); } const { a, b } = h; if (dead[a] || dead[b] || ver[a] !== h.va || ver[b] !== h.vb) continue;
      const na = new Set(), nb = new Set(); for (const i of vt[a]) for (let e = 0; e < 3; e++) na.add(tris[i][e]); for (const i of vt[b]) for (let e = 0; e < 3; e++) nb.add(tris[i][e]); let common = 0; for (const v of na) if (v !== a && v !== b && nb.has(v)) common++; if (common > 2) continue;
      let ok = true; for (const v of [a, b]) for (const i of vt[v]) { const t = tris[i]; if (t.includes(a, 0) && t.slice(0, 3).includes(b) && t.slice(0, 3).includes(a)) continue; const old = [pos[t[0]], pos[t[1]], pos[t[2]]], nw = old.map((p, e) => t[e] === v ? h.p : p), n0 = cross(sub(old[1], old[0]), sub(old[2], old[0])), n1 = cross(sub(nw[1], nw[0]), sub(nw[2], nw[0])); if (dot(norm(n0), norm(n1)) < 0.25 || len(n1) < 1e-9) { ok = false; break; } } if (!ok) continue;
      pos[a] = h.p.slice(); for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i]; for (const i of vt[b]) { const t = tris[i], s = t.slice(0, 3); if (s.includes(a)) { alive[i] = 0; live--; for (const v of s) if (v !== b) vt[v].delete(i); } else { t[s.indexOf(b)] = a; vt[a].add(i); } } vt[b].clear(); dead[b] = 1; ver[a]++;
      const nn = new Set(); for (const i of vt[a]) for (let e = 0; e < 3; e++) if (tris[i][e] !== a) nn.add(tris[i][e]); for (const v of nn) push(a, v);
    }
    snap();
  }
  return snaps;
}
const packVerts = list => { const map = new Map(), order = [], idx = []; for (const v of list) { const k = v.join(','); if (!map.has(k)) { map.set(k, order.length); order.push(v); } idx.push(map.get(k)); } const buf = new ArrayBuffer(order.length * 20), dv = new DataView(buf); order.forEach((v, i) => { const o = i * 20; dv.setFloat32(o, v[0], true); dv.setFloat32(o + 4, v[1], true); dv.setFloat32(o + 8, v[2], true); for (let k = 0; k < 4; k++) dv.setInt8(o + 12 + k, v[3 + k]); for (let k = 0; k < 4; k++) dv.setUint8(o + 16 + k, v[7 + k]); }); return { v: new Uint8Array(buf), i: order.length < 65535 ? new Uint16Array(idx) : new Uint32Array(idx), tris: idx.length / 3 }; };
const q3 = v => Math.round(v * 2000) / 2000, s8 = v => clamp(Math.round(v * 127), -127, 127);

// A figure. add() melts a shape into the body (k = how soft, in metres), cut() takes away, paint() only changes the material inside a shape.
export function figure(rig) {
  const ops = []; const bone = b => { if (!(b in rig.idx)) throw new Error('no bone ' + b); return rig.idx[b]; }, mat = m => { const i = MATS.indexOf(m); if (i < 0) throw new Error('no material ' + m); return i; };
  const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const boxD = (s, x, y, z) => { const a = Math.max(s.lo[0] - x, 0, x - s.hi[0]), b = Math.max(s.lo[1] - y, 0, y - s.hi[1]), c = Math.max(s.lo[2] - z, 0, z - s.hi[2]); return a || b || c ? Math.sqrt(a * a + b * b + c * c) : 0; };
  const field = (x, y, z) => { let d = 1e3; for (const o of ops) { if (o.t === 2) continue; const bd = boxD(o.s, x, y, z); if (o.t === 0) { if (bd >= d + o.k) continue; d = smin(d, bd > 0.15 ? bd : o.s.d(x, y, z), o.k); } else { if (bd > o.k - d) continue; d = -smin(-d, o.s.d(x, y, z), o.k); } } return d; };
  const grad = p => { const e = 0.003; return norm([field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)]); };
  const surf = p => { let best = 1e9, m = 0, tone = 1; for (const o of ops) { if (o.t === 0) { const d = boxD(o.s, ...p) > 0.15 ? 9 : o.s.d(...p); if (d < best - 0.0005) { best = d; m = o.m; tone = o.tone; } } else if (o.t === 1) { if (o.m !== undefined && boxD(o.s, ...p) < 0.02 && Math.abs(o.s.d(...p)) < 0.006) { m = o.m; tone = o.tone; best = Math.min(best, 0); } } else if (boxD(o.s, ...p) === 0 && o.s.d(...p) < 0) { if (o.only === undefined || o.only.includes(m)) { if (o.m !== undefined) m = o.m; tone *= o.tone; } } } return [m, tone]; };
  const skin = p => { const d = new Map(); for (const o of ops) if (o.t === 0) { const e = boxD(o.s, ...p); const v = e > 0.3 ? e : o.s.d(...p); if (v < (d.get(o.b) ?? 1e9)) d.set(o.b, v); } let a = 0, da = 1e9; for (const [b, v] of d) if (v < da) { da = v; a = b; } let b2 = a, db = 1e9; for (const [b, v] of d) if (b !== a && (rig.parent[b] === a || rig.parent[a] === b) && v < db) { db = v; b2 = b; } const w = b2 === a ? 0 : 0.5 * (1 - sstep(0, F.soft, db - da)); return [a, b2, w]; };
  const F = {
    soft: 0.075, field,
    add(s, o) { ops.push({ t: 0, s, k: o.k ?? 0.035, m: mat(o.mat), b: bone(o.bone), tone: o.tone ?? 1 }); return F; },
    cut(s, o = {}) { ops.push({ t: 1, s, k: o.k ?? 0.008, m: o.mat ? mat(o.mat) : undefined, tone: o.tone ?? 1 }); return F; },
    paint(s, o) { ops.push({ t: 2, s, m: o.mat ? mat(o.mat) : undefined, tone: o.tone ?? 1, only: o.only ? o.only.map(mat) : undefined }); return F; },
    // step = grid size in metres, tris = triangles for each distance, facet = 0 smooth to 1 cut with a knife
    mesh({ step = 0.012, tris = [2600, 820, 260, 90], facet = 0.45, aoReach = 0.10 } = {}) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const o of ops) if (o.t === 0) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], o.s.lo[i] - 0.03); hi[i] = Math.max(hi[i], o.s.hi[i] + 0.03); }
      const { P, T } = surface(field, lo, hi, step), fit = p => { for (let i = 0; i < 2; i++) { const g = grad(p), d = clamp(field(...p), -step, step); p = sub(p, mul(g, d)); } return p; }; for (let i = 0; i < P.length; i++) P[i] = fit(P[i]);
      const paintT = (pp, tt) => tt.map(t => [t[0], t[1], t[2], surf(mul(add(add(pp[t[0]], pp[t[1]]), pp[t[2]]), 1 / 3))[0]]); let M = paintT(P, T);
      for (let it = 0; it < 4; it++) { const e = new Map(), n = P.length; M.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? a * n + b : b * n + a; if (!e.has(key)) e.set(key, []); e.get(key).push(i); } }); const nb = new Map(); for (const [k, ts] of e) if (ts.length === 2 && M[ts[0]][3] !== M[ts[1]][3]) { const a = Math.floor(k / n), b = k % n; for (const [u, v] of [[a, b], [b, a]]) { if (!nb.has(u)) nb.set(u, []); nb.get(u).push(v); } } for (const [v, l] of nb) if (l.length === 2) P[v] = fit(mix(P[v], mix(P[l[0]], P[l[1]], 0.5), 0.6)); if (it < 3) M = M.map(t => t); }
      const wcache = new Map(), wOf = p => { const k = p.map(q3).join(); if (!wcache.has(k)) wcache.set(k, skin(p)); return wcache.get(k); }; const full = p => { const [a, b, w] = wOf(p), o = {}; o[a] = 1 - w; o[b] = (o[b] || 0) + w; return o; };
      const wd = (a, b) => { const x = full(a), y = full(b); let s = 0; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) s += Math.abs((x[k] || 0) - (y[k] || 0)); return s; };
      return simplify(P, M, tris, wd).map((m, lod) => {
        const nrm = m.P.map(grad), ao = m.P.map((p, i) => { let s = 0; for (let k = 1; k <= 5; k++) { const h = aoReach * k / 5; s += Math.max(0, h - field(p[0] + nrm[i][0] * h, p[1] + nrm[i][1] * h, p[2] + nrm[i][2] * h)) / h; } return clamp(1 - s / 5 * 1.25, 0.15, 1); }), sk = m.P.map(p => skin(p)), fk = lod >= 2 ? 0 : facet, out = [];
        for (const t of m.T) { const fn = norm(cross(sub(m.P[t[1]], m.P[t[0]]), sub(m.P[t[2]], m.P[t[0]]))), c = mul(add(add(m.P[t[0]], m.P[t[1]]), m.P[t[2]]), 1 / 3), tone = surf(c)[1]; for (let e = 0; e < 3; e++) { const i = t[e], n = norm(mix(nrm[i], fn, fk)), p = m.P[i], [a, b, w] = sk[i]; out.push([q3(p[0]), q3(p[1]), q3(p[2]), s8(n[0]), s8(n[1]), s8(n[2]), s8(clamp(ao[i] * tone, 0, 1)), t[3], a, b, Math.round(w * 255)]); } }
        return packVerts(out);
      });
    },
  };
  return F;
}

// ---------- things from bevelled pieces ----------
const ears = pts => { const n = pts.length, idx = pts.map((_, i) => i), out = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = n * n; while (idx.length > 3 && guard-- > 0) { let cut = false; for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (ar(pts[a], pts[b], pts[c]) <= 1e-12) continue; if (idx.some(k => k !== a && k !== b && k !== c && ar(pts[a], pts[b], pts[k]) >= 0 && ar(pts[b], pts[c], pts[k]) >= 0 && ar(pts[c], pts[a], pts[k]) >= 0)) continue; out.push([a, b, c]); idx.splice(i, 1); cut = true; break; } if (!cut) break; } if (idx.length === 3) out.push([...idx]); return out; };
export function thing() {
  const parts = [];
  const place = (o, tris) => { const m = euler(o.rot || [0, 0, 0]), at = o.at || [0, 0, 0], s = o.scale || 1; return tris.map(t => ({ ...t, p: t.p.map(p => add(rot(m, mul(p, s)), at)), n: t.n ? t.n.map(n => rot(m, n)) : undefined })); };
  const look = o => { const c = color(o.color || 'CONCRETE'); return { c, edge: mix(c, color('BONE'), o.edge ?? 0.16), g: o.glow || 0 }; };
  const quad = (out, a, b, c, d, col, g, cells) => { const nu = cells ? Math.min(12, Math.max(1, Math.round(len(sub(b, a)) / cells))) : 1, nv = cells ? Math.min(12, Math.max(1, Math.round(len(sub(d, a)) / cells))) : 1; const at = (u, v) => mix(mix(a, b, u), mix(d, c, u), v); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = at(i / nu, j / nv), q = at((i + 1) / nu, j / nv), r = at((i + 1) / nu, (j + 1) / nv), s = at(i / nu, (j + 1) / nv); out.push({ p: [p, q, r], c: col, g }, { p: [p, r, s], c: col, g }); } };
  const rec = (size, o, make) => { parts.push({ size, keep: !!o.keep, make: lod => place(o, make(lod)) }); return B; };
  const B = {
    // size [width, height, depth]. at = its middle. bevel in metres. top = [scale x, scale z] of the upper end. cells = split big faces for better shading
    box(size, o = {}) { return rec(Math.max(...size), o, lod => { const [hx, hy, hz] = size.map(v => v / 2), b = lod ? 0 : Math.min(o.bevel ?? 0.012, hx * 0.8, hy * 0.8, hz * 0.8), L = look(o), [tx, tz] = o.top || [1, 1], out = []; const V = (sx, sy, sz, f) => { const x = sx * (hx - (f === 0 ? 0 : b)), y = sy * (hy - (f === 1 ? 0 : b)), z = sz * (hz - (f === 2 ? 0 : b)), t = y / hy * 0.5 + 0.5; return [x * lerp(1, tx, t), y, z * lerp(1, tz, t)]; };
      for (const s of [1, -1]) { const F = [[0, [s, -1, s], [s, -1, -s], [s, 1, -s], [s, 1, s]], [1, [-s, s, 1], [s, s, 1], [s, s, -1], [-s, s, -1]], [2, [-s, -1, s], [s, -1, s], [s, 1, s], [-s, 1, s]]]; for (const [f, a, c, d, e] of F) quad(out, V(...a, f), V(...c, f), V(...d, f), V(...e, f), L.c, L.g, o.cells); }
      if (b > 0) { const tri = (a, c, d) => { const m = mul(add(add(a, c), d), 1 / 3), n = cross(sub(c, a), sub(d, a)); out.push({ p: dot(n, m) >= 0 ? [a, c, d] : [a, d, c], c: L.edge, g: L.g }); }; const q = (a, c, d, e) => { tri(a, c, d); tri(a, d, e); }; for (const s of [1, -1]) for (const t of [1, -1]) { q(V(s, t, -1, 0), V(s, t, 1, 0), V(s, t, 1, 1), V(s, t, -1, 1)); q(V(s, -1, t, 0), V(s, 1, t, 0), V(s, 1, t, 2), V(s, -1, t, 2)); q(V(-1, s, t, 1), V(1, s, t, 1), V(1, s, t, 2), V(-1, s, t, 2)); for (const u of [1, -1]) tri(V(s, t, u, 0), V(s, t, u, 1), V(s, t, u, 2)); } } return out; }); },
    // outline [[x, y], ...] against the clock, pushed out along z
    prism(pts, depth, o = {}) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return rec(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), depth), o, lod => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); const P = a > 0 ? pts : [...pts].reverse(), L = look(o), h = depth / 2, b = lod ? 0 : Math.min(o.bevel ?? 0.008, h * 0.8), out = [], n = P.length; const inn = P.map((p, i) => { const u = P[(i + n - 1) % n], v = P[(i + 1) % n], e1 = norm([p[0] - u[0], p[1] - u[1], 0]), e2 = norm([v[0] - p[0], v[1] - p[1], 0]), m = [-e1[1] - e2[1], e1[0] + e2[0]], k = b / Math.max(0.3, 1 + e1[0] * e2[0] + e1[1] * e2[1]); return [p[0] + m[0] * k, p[1] + m[1] * k]; }); for (const [i, j, k] of ears(inn)) { out.push({ p: [[...inn[i], h], [...inn[j], h], [...inn[k], h]], c: L.c, g: L.g }, { p: [[...inn[i], -h], [...inn[k], -h], [...inn[j], -h]], c: L.c, g: L.g }); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(out, [...P[i], -h + b], [...P[j], -h + b], [...P[j], h - b], [...P[i], h - b], L.c, L.g, o.cells); if (b > 0) { quad(out, [...P[i], h - b], [...P[j], h - b], [...inn[j], h], [...inn[i], h], L.edge, L.g); quad(out, [...inn[i], -h], [...inn[j], -h], [...P[j], -h + b], [...P[i], -h + b], L.edge, L.g); } } return out; }); },
    // profile [[radius, y], ...] from bottom to top, turned around y. smooth = round shading
    lathe(prof, sides, o = {}) { return rec(Math.max(...prof.map(p => p[0])) * 2 + 0.0001 + Math.abs(prof[0][1] - prof[prof.length - 1][1]) * 0.5, o, lod => { const n = lod ? Math.max(5, Math.round(sides / (lod + 0.6))) : sides, L = look(o), out = [], at = (r, y, k) => { const a = (k + 0.5) / n * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; }; for (let i = 0; i + 1 < prof.length; i++) { const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], c = (o.bands && o.bands[i]) ? color(o.bands[i]) : L.c; for (let k = 0; k < n; k++) { const a = at(r0, y0, k), b = at(r0, y0, k + 1), d = at(r1, y1, k + 1), e = at(r1, y1, k); const nn = o.smooth ? (kk => { const A = (kk + 0.5) / n * Math.PI * 2, s = norm([y1 - y0, r0 - r1, 0]); return [Math.sin(A) * s[0], s[1], Math.cos(A) * s[0]]; }) : null; if (r0 > 1e-6) out.push({ p: [a, b, d], c, g: L.g, n: nn ? [nn(k), nn(k + 1), nn(k + 1)] : undefined }); if (r1 > 1e-6) out.push({ p: [a, d, e], c, g: L.g, n: nn ? [nn(k), nn(k + 1), nn(k)] : undefined }); } } const cap = (r, y, up) => { if (r < 1e-6) return; for (let k = 0; k < n; k++) out.push({ p: up ? [[0, y, 0], at(r, y, k), at(r, y, k + 1)] : [[0, y, 0], at(r, y, k + 1), at(r, y, k)], c: L.c, g: L.g }); }; cap(prof[0][0], prof[0][1], false); cap(prof[prof.length - 1][0], prof[prof.length - 1][1], true); return out; }); },
    // a pipe, cable, branch or finger through points. r = one radius or one for each point
    tube(pts, r, sides, o = {}) { const R = i => Array.isArray(r) ? r[i] : r; let total = 0; for (let i = 1; i < pts.length; i++) total += len(sub(pts[i], pts[i - 1])); return rec(total * 0.5 + R(0), o, lod => { const n = lod ? Math.max(3, sides >> lod) : sides, L = look(o), out = [], rings = []; let x = null; pts.forEach((p, i) => { const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); if (!x) x = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); x = norm(sub(x, mul(d, dot(x, d)))); const y = cross(d, x); rings.push(Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return add(p, add(mul(x, Math.cos(a) * R(i)), mul(y, Math.sin(a) * R(i)))); })); }); for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n; quad(out, rings[i][k], rings[i][m], rings[i + 1][m], rings[i + 1][k], L.c, L.g); } for (const [q, e] of [[0, 1], [rings.length - 1, 0]]) for (let k = 1; k + 1 < n; k++) out.push({ p: e ? [rings[q][0], rings[q][k + 1], rings[q][k]] : [rings[q][0], rings[q][k], rings[q][k + 1]], c: L.c, g: L.g }); return out; }); },
    // loose triangles: [[a, b, c], ...] seen from outside against the clock
    tris(list, o = {}) { return rec(1, { ...o, keep: true }, () => { const L = look(o); return list.map(p => ({ p, c: L.c, g: L.g })); }); },
    // put another thing in. mirror = true flips it left to right
    add(other, o = {}) { for (const q of other.parts) parts.push({ size: q.size * (o.scale || 1), keep: q.keep || !!o.keep, make: lod => { let t = q.make(lod); if (o.mirror) t = t.map(u => ({ ...u, p: [u.p[0], u.p[2], u.p[1]].map(p => [-p[0], p[1], p[2]]), n: u.n ? [u.n[0], u.n[2], u.n[1]].map(n => [-n[0], n[1], n[2]]) : undefined })); return place(o, t); } }); return B; },
    // change colours at the end: fn(point, normal, colour) returns a colour
    tint(fn) { B.tinter = fn; return B; }, parts, tinter: null,
    // small = pieces smaller than this share of the whole are left out far away. ground = darken near y = 0
    mesh({ lods = 3, rays = 40, reach = 0, ground = true, dirt = 0.30, small = [0, 0.035, 0.11] } = {}) {
      const all = parts.flatMap(p => p.make(0)); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of all) for (const p of t.p) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } const size = sub(hi, lo), big = Math.max(...size), D = reach || clamp(big * 0.3, 0.12, 1.4), out = [];
      for (let lod = 0; lod < lods; lod++) {
        const tris = parts.filter(p => p.keep || p.size >= big * small[lod]).flatMap(p => p.make(lod)); const N = tris.map(t => norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])))), hitAny = bvh(tris.map(t => t.p)), list = [];
        const dirs = Array.from({ length: lod ? rays >> 1 : rays }, (_, i, a = lod ? rays >> 1 : rays) => { const u = (i + 0.5) / a, ph = i * 2.399963, r = Math.sqrt(u); return [Math.cos(ph) * r, Math.sin(ph) * r, Math.sqrt(1 - u)]; }), cache = new Map();
        const shade = (p, n, c) => { const k = [p.map(v => v.toFixed(3)), n.map(v => v.toFixed(2))].join(); if (cache.has(k)) return cache.get(k); const x = norm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = cross(n, x), o = add(mix(p, c, 0.05), mul(n, 0.004)); let s = 0; for (const d of dirs) { const v = add(add(mul(x, d[0]), mul(y, d[1])), mul(n, d[2])); let t = hitAny(o, v, D); if (ground && v[1] < -0.02) t = Math.min(t, o[1] / -v[1]); if (t < D) s += 1 - t / D; } const r = clamp(1 - s / dirs.length * 1.35, 0.12, 1); cache.set(k, r); return r; };
        tris.forEach((t, i) => { const c = mul(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3); for (let e = 0; e < 3; e++) { const p = t.p[e], n = t.n ? t.n[e] : N[i]; let a = shade(p, N[i], c); if (ground) a *= lerp(1 - dirt, 1, sstep(0, Math.min(0.5, big * 0.3), p[1])); const col = B.tinter ? color(B.tinter(p, n, t.c) || t.c) : t.c; list.push([Math.round(p[0] * 5000) / 5000, Math.round(p[1] * 5000) / 5000, Math.round(p[2] * 5000) / 5000, s8(n[0]), s8(n[1]), s8(n[2]), s8(a), byte(col[0]), byte(col[1]), byte(col[2]), clamp(Math.round((t.g || 0) * 255), 0, 255)]); } }); out.push(packVerts(list));
      }
      return { size: [Math.max(-lo[0], hi[0]) * 2, hi[1], Math.max(-lo[2], hi[2]) * 2].map(v => Math.round(v * 1000) / 1000), lods: out };
    },
  };
  return B;
}
function bvh(T) {
  const n = T.length, cen = T.map(t => mul(add(add(t[0], t[1]), t[2]), 1 / 3)), order = T.map((_, i) => i), nodes = [];
  const make = (a, b) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (const p of T[order[i]]) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } const id = nodes.length; nodes.push({ lo, hi, a, b, l: -1, r: -1 }); if (b - a > 4) { const s = sub(hi, lo), ax = s[0] > s[1] ? (s[0] > s[2] ? 0 : 2) : (s[1] > s[2] ? 1 : 2), part = order.slice(a, b).sort((x, y) => cen[x][ax] - cen[y][ax]); for (let i = a; i < b; i++) order[i] = part[i - a]; const m = (a + b) >> 1; nodes[id].l = make(a, m); nodes[id].r = make(m, b); } return id; }; if (n) make(0, n);
  return (o, d, far) => { let best = far; const st = n ? [0] : []; while (st.length) { const q = nodes[st.pop()]; let t0 = 0, t1 = best; for (let k = 0; k < 3; k++) { const iv = 1 / (d[k] || 1e-12); let a = (q.lo[k] - o[k]) * iv, b = (q.hi[k] - o[k]) * iv; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; } if (t0 > t1) continue; if (q.l >= 0) { st.push(q.l, q.r); continue; } for (let i = q.a; i < q.b; i++) { const [A, C, E] = T[order[i]], e1 = sub(C, A), e2 = sub(E, A), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-12) continue; const f = 1 / det, s = sub(o, A), u = f * dot(s, h); if (u < 0 || u > 1) continue; const g = cross(s, e1), v = f * dot(d, g); if (v < 0 || u + v > 1) continue; const t = f * dot(e2, g); if (t > 1e-4 && t < best) best = t; } } return best; };
}

// ---------- saving ----------
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
// looks: a list of { skin: '#8E9A86', top: 'DENIM', eyes: ['SIGNAL', 1], ... }. The second value is glow. Missing materials get a default
const DEFAULT = { skin: '#8E9A86', top: 'WOOL', legs: 'DENIM', hair: 'INK', shoes: '#2A2622', flesh: '#7A1C14', eyes: 'INK', metal: 'STEEL', extra: 'CLAY', extra2: 'OLIVE', bone: '#CFC4A6', dark: '#16100F', skin2: '#6E6A66', strap: '#4A3B2C', under: 'BONE', spare: 'CONCRETE' };
export const looksOf = list => { const a = new Uint8Array(list.length * 64); list.forEach((l, r) => MATS.forEach((m, k) => { const v = l[m] ?? DEFAULT[m], [c, g] = Array.isArray(v) && typeof v[1] === 'number' && v.length === 2 ? v : [v, 0], q = color(c); a.set([byte(q[0]), byte(q[1]), byte(q[2]), Math.round(clamp(g, 0, 1) * 255)], (r * 16 + k) * 4); })); return { n: list.length, data: b64(a) }; };
// saveModels('infected', { rigs: { infected: rig }, chars: { common_a: { rig: 'infected', height: 1.8, looks: [...], lods: fig.mesh() } }, props: { wall: thing.mesh() } })
export function saveModels(name, { rigs = {}, chars = {}, props = {} }, dir) {
  const out = { rigs: {}, chars: {}, props: {} }, packL = l => l.map(m => ({ v: b64(m.v), i: b64(m.i), big: m.i instanceof Uint32Array }));
  for (const [k, r] of Object.entries(rigs)) out.rigs[k] = { bones: r.names, n: r.rows.length, clips: r.clips, rows: b64(new Float32Array(r.rows.flat())) };
  for (const [k, c] of Object.entries(chars)) { if (!rigs[c.rig] && !c.lent) throw new Error(k + ': rig ' + c.rig + ' is not in this file');   // lent = the bones and clips stand in another file
    out.chars[k] = { rig: c.rig, height: c.height, looks: looksOf(c.looks), lods: packL(c.lods) }; }
  for (const [k, p] of Object.entries(props)) out.props[k] = { size: p.size, meta: p.meta || {}, lods: packL(p.lods) };
  const to = dir || path.join(import.meta.dirname, '..', 'assets', 'models'); mkdirSync(to, { recursive: true }); const text = JSON.stringify(out); writeFileSync(path.join(to, name + '.json'), text);
  const kb = Math.round(text.length / 1024); console.log(name + '.json ' + kb + ' KB'); for (const [k, c] of Object.entries(chars)) console.log('  ' + k + ' triangles ' + c.lods.map(m => m.tris).join(' / ')); for (const [k, p] of Object.entries(props)) console.log('  ' + k + ' triangles ' + p.lods.map(m => m.tris).join(' / ') + ', size ' + p.size.join(' x '));
}
