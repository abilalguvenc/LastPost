// Our people: four without a trade, six with one, a helicopter crew of three and three raiders (models/raiders.mjs), all on one rig, with a rifle, a hammer, a spade and a sack on bones of their own.
//   node models/people.mjs [folder]      makes people.json. ONLY=person_a,role_medic makes only those
//   node models/raiders.mjs [folder]     makes raiders.json from the same program, node models/suits.mjs makes suits.json
// The bodies are carved from lofts (rings of points joined to big clean planes) instead of soft shapes,
// so that a collar, a cuff or an eyelid has a real edge. Everything else is the kit: bones, clips, baked shading, saving.
import * as K from '../tools/kit.mjs';
const { add, sub, mul, dot, cross, len, norm, mix, rot, rmul, rinv, euler, MATS, personRig, simplify, thing, saveModels, wave, blend, darker, lighter } = K;

// ---------- small helpers ----------
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (x, c, r) => { const t = clamp(1 - Math.abs(x - c) / r, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// a line through keys [[x, a, b, ...], ...]: all values at x
const at1 = (keys, x) => { if (x <= keys[0][0]) return keys[0]; for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) { const a = keys[i - 1], b = keys[i], t = (x - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => lerp(v, b[k] ?? v, t)); } return keys[keys.length - 1]; };

// ---------- the rig ----------
const GRIP_R = [0.032, -0.091, 0], GRIP_L = [-0.032, -0.091, 0];          // middle of the closed hand, seen from the wrist
const makePeopleRig = () => personRig({ shoulder: 0.95, bones: [['gun', 'handR', GRIP_R], ['hammer', 'handR', GRIP_R], ['spade', 'handR', GRIP_R], ['sack', 'chest', [-0.02, 0.02, -0.27]],
  // the other guns ride on the first one, so every pose fits all of them. Then what is thrown and carried
  ['shotgun', 'gun', [0, 0, 0]], ['smg', 'gun', [0, 0, 0]], ['pistol', 'gun', [0, 0, 0]], ['molotov', 'handR', GRIP_R], ['clock', 'handR', GRIP_R], ['medkit', 'handR', GRIP_R]] });
const rig = makePeopleRig(), at = rig.at, UP = 0.285, HY = at.head[1] - 0.012, HEAD = 1.13;

// ---------- sculpting with planes ----------
// A figure is a list of pieces. Each piece has points, weights and faces. While B.flip is on, a piece made for the left side lands on the right side.
const swapSide = b => b === null ? null : b.replace(/(arm|fore|hand|leg|shin|foot)([LR])$/, (m, n, s) => n + (s === 'L' ? 'R' : 'L'));
function sculpture() {
  const B = { pieces: [], flip: false };
  // P = points, F = faces (3 or 4 numbers), o: mat (name or function of the face number), w (bone name or function of the point), far (last distance at which it is drawn), tone (number or function), crease
  B.put = (P, F, o) => {
    const key = new Map(), pts = [], map = P.map(p => { const k = p.map(v => Math.round(v * 5000)).join(); if (!key.has(k)) { key.set(k, pts.length); pts.push(p); } return key.get(k); });
    let T = []; F.forEach((f, i) => { const m = typeof o.mat === 'function' ? o.mat(i, f) : o.mat; if (!m) return; const v = f.map(j => map[j]); for (let e = 1; e + 1 < v.length; e++) if (v[0] !== v[e] && v[e] !== v[e + 1] && v[0] !== v[e + 1]) T.push([v[0], v[e], v[e + 1], MATS.indexOf(m)]); });
    const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length); let vol = 0; for (const t of T) vol += dot(sub(pts[t[0]], c), cross(sub(pts[t[1]], c), sub(pts[t[2]], c)));
    if (o.out ? dot(cross(sub(pts[T[0][1]], pts[T[0][0]]), sub(pts[T[0][2]], pts[T[0][0]])), o.out) < 0 : vol < 0) T = T.map(t => [t[0], t[2], t[1], t[3]]);
    let W = pts.map(p => { const w = typeof o.w === 'function' ? o.w(p) : [o.w, null, 0]; return w[2] > 0.5 ? [w[1], w[0], 1 - w[2]] : w; }), Q = pts;
    if (B.flip) { Q = pts.map(p => [-p[0], p[1], p[2]]); T = T.map(t => [t[0], t[2], t[1], t[3]]); W = W.map(w => [swapSide(w[0]), swapSide(w[1]), w[2]]); }
    B.pieces.push({ P: Q, W, T, far: o.far ?? 3, tone: o.tone ?? 1, crease: Math.cos(o.crease ?? 0.95), facet: o.facet ?? 0.28, head: o.head, thin: o.thin, whole: o.whole, round: o.round }); return B;
  };
  // rings of points joined one after the other. mat may be a function (ring number, column number)
  B.loft = (R, o) => {
    const n = R[0].length, open = o.open, P = R.flat(), F = [], M = []; const m = (i, k) => typeof o.mat === 'function' ? o.mat(i, k) : o.mat;
    for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < (open ? n - 1 : n); k++) { const e = (k + 1) % n, a = i * n + k, b = i * n + e, c = (i + 1) * n + e, d = (i + 1) * n + k; const q = m(i, k); if ((i + k) % 2 || !o.zig) F.push([a, b, c, d]); else F.push([b, c, d, a]); M.push(q); }
    if (o.cap0) { F.push(Array.from({ length: n }, (_, k) => n - 1 - k)); M.push(m(0, 0)); } if (o.cap1) { F.push(Array.from({ length: n }, (_, k) => (R.length - 1) * n + k)); M.push(m(R.length - 2, 0)); }
    return B.put(P, F, { ...o, mat: i => M[i] });
  };
  // a flat piece of cloth or leather along a path: [{ p, n }] = points and the direction away from the body
  B.strap = (path, width, thick, o) => { const R = path.map((q, i) => { const a = path[Math.max(0, i - 1)].p, b = path[Math.min(path.length - 1, i + 1)].p, t = norm(sub(b, a)), s = norm(cross(q.n, t)), n = norm(cross(t, s)), w = (Array.isArray(width) ? width[i] : width) / 2, h = Array.isArray(thick) ? thick[i] : thick; return [add(q.p, add(mul(s, w), mul(n, -0.004))), add(q.p, add(mul(s, w * 0.86), mul(n, h))), add(q.p, add(mul(s, -w * 0.86), mul(n, h))), add(q.p, add(mul(s, -w), mul(n, -0.004)))]; }); return B.loft(R, { ...o, open: !o.back, cap0: true, cap1: true }); };
  // a block with cut edges: front smaller than the back. m = rotation, z of the block points out
  B.brick = (c, [w, h, d], m, o) => { const b = o.bevel ?? Math.min(w, h, d) * 0.3, [tx, ty] = o.top || [1, 1], q = (x, y, z) => add(c, rot(m || I3, [x, y, z])); const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = [...f.map(([x, y]) => q(x * w / 2 * (y > 0 ? tx : 1), y * h / 2, -d / 2)), ...f.map(([x, y]) => q(x * w / 2 * (y > 0 ? tx : 1), y * h / 2, d / 2 - b)), ...f.map(([x, y]) => q(x * (w / 2 * (y > 0 ? tx : 1) - b), y * (h / 2 - b), d / 2))]; const F = [[8, 9, 10, 11]]; if (!o.noBack) F.push([3, 2, 1, 0]); if (o.plain) return B.put([...P.slice(0, 4), ...P.slice(8)], [[4, 5, 6, 7], ...(o.noBack ? [] : [[3, 2, 1, 0]]), ...[0, 1, 2, 3].map(k => [k, (k + 1) % 4, (k + 1) % 4 + 4, k + 4])], o); for (let k = 0; k < 4; k++) { const e = (k + 1) % 4; F.push([k, e, e + 4, k + 4], [k + 4, e + 4, e + 8, k + 8]); } return B.put(P, F, { ...o, w: o.w }); };
  // make something for both sides. fn gets 1 for the left and -1 for the right
  B.both = fn => { for (const s of [1, -1]) { B.flip = s < 0; fn(s); } B.flip = false; return B; };
  return B;
}
// where a block sits on the body: z of the block points along n, y as far as possible along up
const frameOf = (n, up = [0, 1, 0]) => { const z = norm(n), x = norm(cross(up, z)), y = cross(z, x); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
// eight points of a limb: wide planes with cut edges
const oct = (w, d, c = 0.24) => [[.5, .5 - c], [.5 - c, .5], [c - .5, .5], [-.5, .5 - c], [-.5, c - .5], [c - .5, -.5], [.5 - c, -.5], [.5, c - .5]].map(p => [p[0] * w, p[1] * d]);

// ---------- weights: which bones carry a point ----------
const between = (a, b, k) => k <= 0 ? [a, null, 0] : k >= 1 ? [b, null, 0] : [a, b, k];
const wTrunk = p => { const y = p[1], x = Math.abs(p[0]); if (y < 1.12) return between('hips', 'spine', soft(0.95, 1.10, y)); if (x > 0.13 && y > 1.24) return ['chest', p[0] > 0 ? 'armL' : 'armR', 0.38 * soft(0.13, 0.21, x) * soft(1.24, 1.36, y)]; return between('spine', 'chest', soft(1.12, 1.27, y)); };
const wNeck = p => p[1] < 1.49 ? between('chest', 'neck', soft(1.40, 1.47, p[1])) : between('neck', 'head', soft(1.49, 1.56, p[1]));
// a coat rides on the thighs in front (its middle follows the left leg, where it is buttoned) and hangs from the hips behind
const wCoat = p => { if (p[1] > 0.93) return wTrunk(p); const f = soft(-0.06, 0.05, p[2]); return ['hips', p[0] > lerp(0, -.02, f) ? 'legL' : 'legR', lerp(0.20, 0.80, f) * soft(0.95, 0.76, p[1]) * lerp(soft(0, 0.07, Math.abs(p[0])), 1, f * .8)]; };
const wArm = s => s < 0.10 ? ['armL', 'chest', 0.45 * soft(0.07, -0.05, s)] : s < 0.42 ? between('armL', 'foreL', soft(UP - 0.055, UP + 0.055, s)) : between('foreL', 'handL', soft(0.50, 0.59, s));
const wLeg = s => s < 0.2 ? ['legL', 'hips', 0.45 * soft(0.09, -0.06, s)] : s < 0.6 ? between('legL', 'shinL', soft(0.41 - 0.065, 0.41 + 0.065, s)) : between('shinL', 'footL', soft(0.75, 0.84, s));

// a limb: stations [distance down the limb, width, depth, shift outwards, shift forward]
const armPt = (s, x, z) => s <= UP ? add(at.armL, rot(rig.bindRot('armL'), [x, -s, z])) : add(at.foreL, rot(rig.bindRot('foreL'), [x, UP - s, z]));
const legPt = (s, x, z) => add(at.legL, rot(rig.bindRot('legL'), [x, -s, z]));
function limb(B, kind, st, o) {
  const pt = kind === 'arm' ? armPt : legPt, wf = kind === 'arm' ? wArm : wLeg, S = new Map();
  const R = st.map(([s, w, d, x = 0, z = 0, c]) => oct(w, d, c ?? o.cut).map(q => { const p = pt(s, q[0] + x, q[1] + z); S.set(p, s); return p; }));
  const sOf = p => { let b = 0, e = 1e9; for (const [q, s] of S) { const l = len(sub(p, q)); if (l < e) { e = l; b = s; } } return b; };
  B.loft(R, { ...o, w: p => wf(sOf(p)) });
}

// ---------- the trunk ----------
// T.keys: [y, width, depth, shift forward, shoulder drop]. Twelve columns: 0 = front middle, 3 = left side, 6 = back middle, 9 = right side
const HALF = [[0, .5], [.27, .485], [.42, .31], [.5, .02], [.43, -.30], [.25, -.47], [0, -.5]];
const section = u => { u = ((u % 12) + 12) % 12; const m = u > 6, v = m ? 12 - u : u, i = Math.min(5, Math.floor(v)), t = v - i, a = HALF[i], b = HALF[i + 1]; return [(m ? -1 : 1) * lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; };
function trunkPt(T, y, u, off = 0) {
  const [, w, d, z = 0, drop = 0] = at1(T.keys, y), q = section(u), x = q[0] * (w + 2 * off), side = Math.abs(q[0]) * 2; let zz = q[1] * (d + 2 * off) + z;
  if (T.bust && q[1] > 0.2) zz += T.bust * bump(y, 1.265, 0.12) * bump(Math.abs(x), 0.085, 0.09);
  if (T.belly && q[1] > 0) zz += T.belly * bump(y, 1.06, 0.17) * (q[1] * 2) * (1 - 0.35 * side);
  return [x, y - drop * side * side, zz];
}
const trunkN = (T, y, u, off) => { const a = trunkPt(T, y, u - 0.12, off), b = trunkPt(T, y, u + 0.12, off), c = trunkPt(T, y - 0.02, u, off), d = trunkPt(T, y + 0.02, u, off); return norm(cross(sub(b, a), sub(d, c))); };
const onTrunk = (T, y, u, off = 0) => { const p = trunkPt(T, y, u, off); let n = trunkN(T, y, u, off); if (dot(n, [p[0], 0, p[2]]) < 0) n = mul(n, -1); return { p, n }; };
const uFront = (T, y, x) => { for (let u = 0; u < 3; u += 0.04) if (trunkPt(T, y, u)[0] >= Math.abs(x)) return x < 0 ? 12 - u : u; return 3; };
// closed cloth around the trunk. rows: [y, how far off the body, material?]
const wrap = (B, T, rows, o) => B.loft(rows.map(([y, off = 0]) => Array.from({ length: 12 }, (_, u) => trunkPt(T, y, u, off))), { w: wTrunk, thin: rows.length > 5 ? .70 : 0, ...o, mat: typeof o.mat === 'function' ? o.mat : (i => rows[i][2] || o.mat) });
// only the front of a shirt, for under an open jacket
const shirtFront = (B, T, rows, u, o) => B.loft(rows.map(([y, off]) => [-u, -.9, 0, .9, u].map(k => trunkPt(T, y, k, off))), { w: wTrunk, open: true, out: [0, 0, 1], whole: true, ...o });
// a jacket that is open in front: gap(y) = half of the opening. It has a folded edge in front and a folded hem
function jacket(B, T, rows, o) {
  const ring = (y, off, inn) => { const g = o.gap(y), e = uFront(T, y, g), L = [e, ...[1, 2, 3, 4, 5].filter(u => u > e + 0.15 || u > 1)], us = [...L, 6, ...L.map(u => 12 - u).reverse()], P = us.map(u => trunkPt(T, y, u, off - inn)), f = P[0], l = P[P.length - 1]; return [[f[0] + 0.006, f[1], f[2] - 0.022], ...P, [l[0] - 0.006, l[1], l[2] - 0.022]]; };
  const n = Math.max(...rows.map(r => ring(r[0], r[1], 0).length)), full = r => { while (r.length < n) { r.splice(2, 0, mix(r[1], r[2], 0.5)); if (r.length < n) r.splice(r.length - 2, 0, mix(r[r.length - 3], r[r.length - 2], 0.5)); } return r; };
  const R = rows.map(([y, off]) => full(ring(y, off, 0))); R.unshift(full(ring(rows[0][0] + 0.004, rows[0][1], 0.02)));
  B.loft(R, { w: wCoat, thin: .80, ...o, open: true, mat: typeof o.mat === 'function' ? o.mat : (i => rows[Math.max(0, i - 1)][2] || o.mat) });
}
// the inside of a coat, seen when somebody sits, kneels or lies: turned inwards
const lining = (B, T, y0, y1, off, o) => B.loft([y0, (y0 + y1) / 2, y1].map(y => Array.from({ length: 12 }, (_, u) => trunkPt(T, y, u + (o.shift || 0), off))), { w: wCoat, whole: true, out: [0, 0, -1], tone: .55, far: 1, ...o });
// things that sit on the trunk
const pocket = (B, T, y, x, [w, h], o) => { const u = typeof o.u === 'number' ? o.u : uFront(T, y, x), q = onTrunk(T, y, u, o.off ?? 0), m = frameOf(q.n), d = o.d ?? 0.02, own = wCoat(q.p), stiff = () => own; B.brick(add(q.p, mul(q.n, d * 0.35)), [w, h, d], m, { bevel: 0.006, w: stiff, noBack: true, far: 1, ...o }); if (o.flap) B.brick(add(add(q.p, mul(q.n, d * 0.85)), rot(m, [0, h * 0.36, 0])), [w * 1.08, h * 0.36, 0.014], m, { bevel: 0.004, plain: true, w: stiff, noBack: true, far: 0, tone: 1, ...o, mat: o.flap }); };
const button = (B, T, y, x, off, o) => { const q = onTrunk(T, y, uFront(T, y, x), off); const c = add(q.p, mul(q.n, 0.002)), m = frameOf(q.n), w = wCoat(c), L = [0, 1, 2, 3, 4, 5].map(i => i / 6 * TAU); B.put([...L.map(a => add(c, rot(m, [Math.cos(a) * .012, Math.sin(a) * .012, 0]))), ...L.map(a => add(c, rot(m, [Math.cos(a) * .010, Math.sin(a) * .010, .007])))], [[6, 7, 8, 9, 10, 11], ...L.map((_, i) => [i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6])], { w: () => w, far: 0, ...o }); };
const strapOn = (B, T, pts, width, thick, o) => B.strap(pts.map(([y, u, off = 0]) => onTrunk(T, y, u, off)), width, thick, { w: wCoat, far: 1, ...o });

// ---------- legs, boots, arms, hands ----------
const dirt = p => lerp(0.70, 1, soft(0.0, 0.38, p[1]));
function trousers(B, o) {
  const k = o.k ?? 1, end = o.end ?? 0.765, m = o.mat || 'legs';
  const base = [[-0.034, .166, .190, -.004, .004], [0.06, .190, .206, -.012], [0.20, .162, .180, -.004, .006], [0.33, .130, .144, 0, .006], [0.385, .126, .152, 0, .014], [0.43, .116, .130, 0, .004], [0.53, .126, .152, 0, -.014]].map(([s, w, d, x, z]) => [s, w * k, d * k, x, z]);
  const tail = o.roll ? [[end - .06, .122 * k, .134 * k], [end - .055, .146 * k, .158 * k], [end, .150 * k, .162 * k], [end - .004, .10, .11]] : [[end - .065, .124 * k, .138 * k], [end - .02, .130 * k, .146 * k], [end, .126 * k, .142 * k], [end - .006, .095, .105]];
  B.both(s => { const lean = s > 0 ? 0 : 0.004; limb(B, 'leg', [...base.filter(q => q[0] < end - .08), ...tail].map(([a, w, d, x = 0, z = 0]) => [a, w, d, x, z + lean * Math.sin(a * 30)]), { thin: .84, mat: (i, c) => (o.roll && i >= base.filter(q => q[0] < end - .08).length && o.rollMat ? o.rollMat : typeof m === 'function' ? m(i, c) : m), tone: dirt, cut: 0.25 }); });
  const w = o.hip ?? 0.335, d = o.seat ?? 0.222;   // the seat
  const Tp = { keys: [[0.824, w * 0.20, d * 0.72, -.008], [0.868, w * 0.44, d * 0.84, -.010], [0.925, w * 1.00, d * 0.90, -.010], [1.01, w * 0.97, d * 0.94, 0]] };
  wrap(B, Tp, Tp.keys.map(q => [q[0], 0]), { mat: m, cap0: true, w: p => p[1] < 0.88 ? ['hips', p[0] > 0 ? 'legL' : 'legR', 0.4 * soft(0.02, 0.10, Math.abs(p[0]))] : wTrunk(p) }); return Tp;
}
// boots: rings from heel to toe, a sole that stands out and a shaft
function boots(B, o = {}) {
  const c = at.footL, k = o.k ?? 1, m = o.mat || 'shoes', Z = [[-.088, .070, .078], [-.066, .092, .110], [-.01, .098, .120], [.055, .104, .098], [.112, .118, .078], [.165, .112, .066], [.197, .078, .046]];
  B.both(() => {
    const ring = (z, w, h) => [[-w * .5, .024], [-w * .52, h * .55], [-w * .30, h], [w * .30, h], [w * .52, h * .55], [w * .5, .024]].map(q => [c[0] + q[0] * k + z * 0.10, q[1], z * k]);
    B.loft(Z.map(q => ring(...q)), { mat: (i) => (i >= 4 && o.toe) || m, w: 'footL', cap0: true, cap1: true, open: true, tone: dirt });
    const out = [[-.042, -.094], [.042, -.094], [.054, .01], [.064, .11], [.056, .176], [.030, .207], [-.028, .207], [-.054, .176], [-.061, .11], [-.052, .01]].map(q => [c[0] + q[0] * k + q[1] * .10, q[1] * k]);
    B.loft([[.0, .98], [.033, 1]].map(([y, s]) => out.map(q => [c[0] + (q[0] - c[0]) * s, y, q[1] * s])), { mat: 'dark', w: 'footL', far: 1, cap0: true });
    const top = o.top ?? 0.62; limb(B, 'leg', [[0.845, .092 * k, .112 * k, 0, .004], [0.77, .094 * k, .106 * k], [top, .118 * k, .128 * k, 0, -.004]], { mat: (i) => i >= 1 && o.band || m, tone: dirt, far: 2 });
    if (o.laces) for (let i = 0; i < 3; i++) B.brick([c[0] + .006, .112 - i * .013, .034 + i * .026], [.060, .012, .014], euler([-0.6, 0, 0]), { mat: o.laces, w: 'footL', far: 0, noBack: true, plain: true, bevel: .003 });
  });
}
function sleeves(B, o) {
  const k = o.k ?? 1, end = o.end ?? 0.50, m = o.mat || 'top', p = o.puff ?? 0, inn = o.inn ?? 0;
  const base = [[-0.030, .070, .088, -.060], [-0.014, .108, .122, -.040], [0.012, .130, .146, -.017], [0.058, .139, .151, -.002], [0.140, .126, .141], [0.215, .106 + p, .124 + p], [0.255, .108 + p, .136 + p, 0, -.010], [0.284, .094, .118, 0, -.012], [0.308, .112 + p, .124 + p, 0, -.004], [0.360, .108 + p, .110 + p, 0, .004]].map(([s, w, d, x = 0, z = 0]) => [s, w * k, d * k, x - inn * soft(0.12, -0.02, s), z]).filter(q => q[0] < end - .055);
  const e = base[base.length - 1], w = o.cuffW ?? Math.min(e[1], .104 * k), n = base.length;
  const tail = o.cuff === 'roll' ? [[end - .05, e[1], e[2]], [end - .046, e[1] + .026, e[2] + .026], [end - .02, e[1] + .034, e[2] + .034], [end, e[1] + .024, e[2] + .024], [end - .004, e[1] - .022, e[2] - .022]]
    : o.cuff === 'rib' ? [[end - .055, w + .020, w + .022], [end - .035, w - .016, w - .012], [end, w - .012, w - .008], [end - .003, w - .034, w - .03]]
    : [[end - .045, w * .96, w * .98], [end - .043, w + .012, w + .014], [end, w + .010, w + .012], [end - .003, w - .026, w - .022]];
  B.both(() => {
    limb(B, 'arm', [...base, ...tail], { mat: (i, c) => i >= n && o.cuffMat || (typeof m === 'function' ? m(i, c) : m), cut: 0.25, thin: .78 });
    if (end < 0.52) { const f = o.arm ?? 1; limb(B, 'arm', [[end - .035, .088, .090], [0.31, .093, .090], [0.38, .090, .086], [0.49, .058, .064], [0.525, .050, .060], [0.55, .036, .052]].filter(q => q[0] >= end - .04).map(([s, a, b]) => [s, a * f, b * f]), { mat: 'skin', far: 2 }); }
  });
}
// hands: the right one is a fist around a handle, the left one is half open and fits under a barrel
function hands(B, o = {}) {
  const k = (o.k ?? 1) * 0.01, h = at.handL, m = rig.bindRot('handL'), P = (x, y, z) => add(h, rot(m, [x * k, y * k, z * k]));
  B.both(s => {
    B.loft([[0.4, 3.0, 3.3, 0], [-2.6, 3.7, 4.2, 0], [-6.0, 3.5, 4.7, .1], [-9.4, 3.0, 4.75, .2]].map(([y, t, w, x]) => [[-.45, -.86], [.35, -.92], [.5, 0], [.35, .92], [-.45, .86], [-.62, 0]].map(q => P(q[0] * t + x, y - (y < -8 ? Math.abs(q[1]) * .7 : 0), q[1] * w))), { mat: 'skin', w: 'handL', cap0: true, cap1: true, far: 3 });
    const curl = s > 0 ? [[.35, -8.6], [-.45, -12.9], [-4.4, -15.4]] : [[.35, -8.4], [-.35, -11.6], [-3.5, -12.3], [-5.5, -9.7]];
    for (let i = 0; i < 4; i++) { const z = 3.55 - i * 2.38, l = [0.94, 1.03, 1, 0.86][i], R = curl.map(([x, y], j) => { const a = curl[Math.max(0, j - 1)], b = curl[Math.min(curl.length - 1, j + 1)], t = norm([b[0] - a[0], b[1] - a[1], 0]), nx = [-t[1], t[0]], last = j === curl.length - 1, th = (last ? 1.5 : [2.3, 2.25, 2.0][j]) / 2, w = (last ? 1.6 : [2.3, 2.25, 2.1][j]) / 2, X = .35 + (x - .35) * l, Y = -8.6 + (y + 8.6) * l - Math.abs(i - 1.3) * .35, zz = z * (1 - j * .025); return [[1, .8], [1, -.8], [-1, -1], [-1, 1]].map(q => P(X + nx[0] * th * q[0] * (s > 0 ? 1 : 1), Y + nx[1] * th * q[0], zz + q[1] * w)); }); B.loft(R, { mat: 'skin', w: 'handL', cap1: true, far: 1, crease: .7 }); }
    if (s < 0) B.brick(P(-2.7, -8.2, -.2), [4.1 * k, 7.0 * k, 7.6 * k], m, { mat: 'skin', w: 'handL', far: 1, plain: true, bevel: .004, tone: .8 });    // the ball of the thumb closes the fist
    const T = s > 0 ? [[-.6, -2.2, 3.4], [-1.5, -5.6, 6.2], [-2.6, -9.2, 7.0], [-3.6, -11.6, 6.6]] : [[-.6, -2.2, 3.4], [-2.0, -5.2, 5.5], [-4.6, -7.6, 5.0], [-6.4, -9.9, 2.6]];
    B.loft(T.map((c, j) => { const a = T[Math.max(0, j - 1)], b = T[Math.min(3, j + 1)], t = norm(sub(b, a)), sx = norm(cross(t, [0, 0, 1])), sy = cross(t, sx), r = [1.7, 1.55, 1.35, .9][j]; return [[1, .7], [-1, .9], [-1, -.9], [1, -.7]].map(q => P(...add(c, add(mul(sx, q[0] * r), mul(sy, q[1] * r))))); }), { mat: 'skin', w: 'handL', cap1: true, far: 1, crease: .7 });
  });
}

// ---------- heads (in centimetres from the head joint: x to its left, y up, z to the front) ----------
// The face is a grid: one row for every line of the face from the chin to the crown, eight points from the middle to behind the ear.
const FACE = [
  [[0, -1.0, 3.0], [1.2, -1.0, 3.0], [2.2, -.9, 2.9], [3.4, -.7, 2.6], [4.5, -.3, 1.8], [5.4, .4, .6], [6.0, 1.6, -1.2], [5.6, 2.0, -5]],     // 0 under the chin
  [[0, -.6, 8.0], [1.3, -.6, 7.9], [2.3, -.4, 7.5], [3.5, .1, 6.5], [4.8, .9, 4.8], [5.9, 1.9, 2.6], [6.7, 3.2, 0], [6.2, 3.6, -5]],        // 1 edge of the jaw
  [[0, 1.1, 9.1], [1.4, 1.1, 9.0], [2.5, 1.3, 8.4], [3.9, 1.8, 7.2], [5.3, 2.7, 5.3], [6.5, 3.8, 3.0], [7.3, 5.2, .2], [6.8, 5.6, -5]],     // 2 chin
  [[0, 2.9, 8.7], [1.2, 2.9, 8.65], [2.2, 3.0, 8.35], [3.7, 3.5, 7.6], [5.4, 4.4, 5.9], [6.8, 5.6, 3.4], [7.5, 7, .5], [7.1, 7.2, -5]],     // 3 below the lip
  [[0, 3.8, 9.35], [1.1, 3.85, 9.25], [2.1, 4.1, 8.8], [3.15, 4.7, 8.05], [5.4, 5.6, 6.35], [7.0, 6.9, 3.7], [7.7, 8.4, .7], [7.3, 8.6, -5]], // 4 lower lip
  [[0, 4.65, 9.0], [1.1, 4.7, 8.95], [2.1, 4.75, 8.6], [3.2, 5.0, 8.0], [5.45, 6.0, 6.5], [7.05, 7.4, 3.8], [7.75, 8.9, .8], [7.4, 9, -5]], // 5 mouth
  [[0, 5.5, 9.45], [.9, 5.7, 9.4], [2.0, 5.45, 8.95], [3.25, 5.3, 8.05], [5.5, 6.5, 6.65], [7.1, 8, 3.9], [7.8, 9.4, .9], [7.5, 9.6, -5]],  // 6 upper lip
  [[0, 7.1, 9.5], [.9, 7.1, 9.4], [2.0, 7.1, 8.9], [3.6, 7.0, 8.35], [5.65, 7.7, 7.0], [7.2, 8.9, 4.0], [7.85, 10, 1.0], [7.6, 10.2, -5]],  // 7 below the nose
  [[0, 7.7, 11.5], [1.0, 7.5, 10.9], [2.0, 7.6, 9.5], [3.4, 8.4, 8.6], [5.7, 9.0, 7.35], [7.3, 9.9, 4.2], [7.9, 10.8, 1.1], [7.7, 11, -5]], // 8 tip of the nose
  [[0, 9.0, 11.9], [.85, 8.9, 11.4], [1.75, 8.9, 9.6], [3.3, 9.7, 8.8], [5.7, 10.0, 7.45], [7.35, 10.8, 4.4], [7.95, 11.7, 1.2], [7.8, 12, -5]], // 9 cheekbone
  [[0, 10.8, 10.8], [.7, 10.7, 10.4], [1.5, 10.5, 9.1], [3.6, 10.8, 8.65], [5.8, 11.1, 7.2], [7.4, 11.8, 4.5], [7.95, 12.6, 1.2], [7.9, 13, -5]], // 10 below the eye
  [[0, 12.3, 10.1], [.75, 12.3, 9.7], [1.7, 12.1, 8.4], [3.7, 12.0, 7.5], [5.8, 12.3, 6.6], [7.4, 13, 4.4], [7.95, 13.6, 1.2], [7.9, 14, -5]],  // 11 eye socket
  [[0, 13.6, 10.0], [1.0, 13.6, 9.8], [2.0, 13.6, 9.3], [3.9, 13.9, 9.0], [6.0, 13.6, 7.5], [7.45, 14, 4.5], [7.95, 14.8, 1.1], [7.9, 15, -5]], // 12 below the brow
  [[0, 15.0, 10.4], [1.2, 15.1, 10.4], [2.3, 15.2, 10.1], [4.1, 15.4, 9.3], [6.1, 15.0, 7.6], [7.5, 15.3, 4.5], [7.95, 16, 1.0], [7.9, 16, -5]], // 13 brow
  [[0, 17.6, 10.1], [1.2, 17.6, 10.05], [2.5, 17.6, 9.7], [4.3, 17.5, 8.7], [6.1, 17.3, 6.9], [7.3, 17.2, 4.0], [7.8, 17.4, .8], [7.7, 17.5, -5]], // 14 forehead
  [[0, 20.3, 8.7], [1.2, 20.3, 8.6], [2.5, 20.2, 8.3], [4.1, 20.0, 7.3], [5.6, 19.7, 5.5], [6.7, 19.4, 3], [7.2, 19.2, 0], [7, 19.5, -5]],
  [[0, 22.2, 5.5], [1, 22.2, 5.5], [2, 22.1, 5.2], [3.4, 21.9, 4.6], [4.6, 21.6, 3.2], [5.4, 21.3, 1.4], [5.9, 21, -1], [5, 21.6, -5]],
];
// the round of the head under hair and hats: [height, half width, front, back]
// cheekbones stand out, the cheek below them falls in, the jaw has a corner, the eyes lie deeper under the brow
for (const [r, c, x, y, z] of [[9, 3, .1, .1, .30], [9, 4, .30, .1, .35], [9, 5, .15, 0, .1], [7, 4, -.20, 0, -.30], [6, 4, -.30, 0, -.40], [5, 4, -.25, 0, -.35], [6, 5, -.15, 0, -.1], [2, 5, .30, -.2, .2], [2, 6, .25, -.4, .1], [1, 5, .25, -.1, .2], [2, 1, .2, 0, .25], [2, 0, 0, 0, .25], [3, 0, 0, 0, -.2], [3, 1, 0, 0, -.2], [10, 0, 0, 0, .35], [9, 0, 0, .1, .25], [8, 2, .15, 0, .25], [13, 2, 0, 0, .2], [13, 3, .1, 0, .3], [13, 4, .1, 0, .2], [14, 5, -.20, 0, 0], [14, 4, -.1, 0, .1]]) FACE[r][c] = FACE[r][c].map((v, i) => v + [x, y, z][i]);
const SKULL = [[-4, 5.4, 6, 3.2], [0, 6, 8, 4.2], [4, 7.2, 8.6, 6.4], [8, 7.8, 9, 9], [12, 8.0, 9.4, 10.6], [16, 7.9, 10, 11], [19, 7.2, 9.2, 10.4], [21, 6.0, 7.6, 8.9], [22.6, 3.9, 5, 6.2], [23.3, .1, .1, .1]];
const skullPt = (a, y, off = 0) => { const [, w, f, b] = at1(SKULL, y), s = Math.sin(a), c = Math.cos(a), sq = v => Math.sign(v) * Math.abs(v) ** 0.86; return [sq(s) * (w + off), y, sq(c) * ((c > 0 ? f : b) + off) - (y > 21 ? 1 : 0)]; };
// the cheeks are shaded like one calm egg shape, so that no dark cuts run across the face. Nose, eyes and lips keep their own planes
const calm = (p, n) => { const x = p[0] / HEAD * 100, y = (p[1] - HY) / HEAD * 100, z = p[2] / HEAD * 100, k = .50 * soft(1.4, 3.4, Math.abs(x)) * soft(14.5, 10.5, y) * soft(-3.5, 1, z) + .25 * soft(3.5, 1.5, y) * soft(-3.5, 1, z); return norm(mix(n, norm([x / 60, (y - 8.5) / 190, (z + 1) / 95]), k)); };
const headPt = q => [q[0] * HEAD * 0.01, HY + q[1] * HEAD * 0.01, q[2] * HEAD * 0.01];

// o: jaw, chin, nose, noseW, brow, cheek, lips (1 = normal), age 0 to 1, eye (size), smile, brows [thick, inner height, outer height], lashes, stubble
function head(B, o) {
  const v = (x, d = 1) => x ?? d, age = o.age || 0;
  const G = FACE.map((row, r) => row.map(([x, y, z], c) => {
    if (r <= 6) x *= lerp(1, v(o.jaw), soft(9, 1, y)); if (r <= 3 && c <= 3) { z += (v(o.chin) - 1) * 4; y -= (v(o.chin) - 1) * 3; x *= v(o.chinW); }
    if (c <= 2 && r >= 7 && r <= 11) { const k = [0, 0, 0, 0, 0, 0, 0, .15, 1, 1, .6, .2][r], base = 9.0; if (c < 2) z = z + (z - base) * (v(o.nose) - 1) * k; if (r <= 9) x *= v(o.noseW); if (r === 8 || r === 7) y -= (v(o.noseL, 0)) * (c < 2 ? 1 : .6); }
    if (r === 13 || r === 12) z += (v(o.brow) - 1) * [1.0, 1.0, 1.1, .9, .5, 0, 0, 0][c]; if (r === 9 && c >= 3 && c <= 5) z += (v(o.cheek) - 1) * 2, x += (v(o.cheek) - 1) * 1.5; if ((r === 5 || r === 4 || r === 3) && c >= 4 && c <= 5) { z -= age * .5 + (v(o.hollow, 0)); x -= age * .3 + (v(o.hollow, 0)) * .5; }
    if ((r === 4 || r === 6) && c <= 2) z += (v(o.lips) - 1) * .9, y += (r === 6 ? 1 : -1) * (v(o.lips) - 1) * .7; if (r >= 4 && r <= 6 && c === 3) y += v(o.smile, .15); if (r === 10 && c === 3) z += age * .25;
    return [x, y, z];
  }));
  const rows = G.length, W = 8, P = [...G.flat(), ...G.flat().map(p => [-p[0], p[1], p[2]])], F = [], M = [], top = o.top ?? rows - 1;
  for (let r = 0; r < top; r++) for (let c = 0; c < W - 1; c++) for (const s of [0, rows * W]) { const a = s + r * W + c, q = [a, a + 1, a + W + 1, a + W]; if (s) q.reverse(); let m = 'skin'; if ((r === 4 || r === 5) && c <= 2 && o.lipstick !== false) m = 'skin2'; if (o.stubble && r <= [6, 6, 6, 5, 5, 7, 9][c] && !((r === 4 || r === 5) && c <= 2)) m = 'skin2'; F.push(q); M.push(m); }
  B.put(P.map(headPt), F, { mat: i => M[i], w: p => p[1] < HY + .01 && p[2] < .06 ? ['head', 'neck', .35] : ['head', null, 0], facet: o.facet ?? (.06 + age * .12), crease: 3, head: true, round: calm });
  // the underside and the back of the head, so that nobody can look into it from behind
  B.loft([[-.4, -1.6], [3.5, -1.1], [9.5, -.5]].map(([y, off]) => Array.from({ length: 10 }, (_, i) => headPt(skullPt((i + .5) / 10 * TAU, y, off)))), { mat: o.stubble ? 'skin2' : 'skin', w: p => p[1] < HY + .01 ? ['head', 'neck', .35] : ['head', null, 0], cap0: true, far: 2, whole: true, tone: .92 });
  const H = { w: 'head', far: 0 }, hp = L => L.map(headPt);
  // the line of the mouth
  const c3 = G[5][3], mo = o.mouthW ?? 1; { const L = [[-c3[0] * mo, c3[1] + .05, c3[2] + .10], [-2.0, 4.72, 8.78], [-1.0, 4.66, 9.12], [0, 4.60, 9.16], [1.0, 4.66, 9.12], [2.0, 4.72, 8.78], [c3[0] * mo, c3[1] + .05, c3[2] + .10]], hh = [.05, .15, .17, .15, .17, .15, .05]; B.put(hp([...L.map((p, i) => [p[0], p[1] - hh[i], p[2]]), ...L.map((p, i) => [p[0], p[1] + hh[i], p[2]])]), L.slice(1).map((_, i) => [i, i + 1, i + 8, i + 7]), { ...H, mat: 'dark', out: [0, 0, 1] }); }
  // eyes: white, coloured ring, pupil, a point of light, a lid with a real edge and a dark line under it
  const es = o.eye ?? 1, open = o.lid ?? 1, ex = 3.72, ey = 12.0;
  B.both(s => {
    const E = (x, y, z) => [ex + (x - ex) * es, ey + (y - ey) * es, z], tilt = o.tilt ?? 0;
    const inn = E(1.95, 11.75, 8.55), out = E(5.55, 12.1 + tilt, 7.2), upA = [E(2.7, 12.72 * 1, 8.95), E(3.8, 13.0, 8.95), E(4.85, 12.78 + tilt * .6, 8.25)].map(p => [p[0], ey + (p[1] - ey) * open, p[2]]), loA = [E(2.8, 11.25, 8.85), E(3.8, 11.0, 8.85), E(4.85, 11.3 + tilt * .4, 8.15)];
    const mid = E(3.75, 12, 9.12), ringP = [inn, ...upA, out, ...[...loA].reverse()];
    B.put(hp([...ringP, mid]), ringP.map((_, i) => [i, (i + 1) % 8, 8]), { ...H, mat: 'bone', out: [0, 0, 1], facet: 0, crease: 3, tone: .96 });
    const gx = ex - .08 + (o.gaze ?? 0) * (s > 0 ? 1 : -1), disc = (r, z, m, dx = 0, dy = 0, n = 8, far = 0) => { const L = Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * TAU, x = gx + dx + Math.cos(a) * r * es, y = ey + .12 + dy + Math.sin(a) * r * es; return [x, clamp(y, ey - .74 * es, ey + .98 * open * es), z - (x - ex) * .16]; }); B.put(hp(L), [L.map((_, i) => i)], { ...H, mat: m, out: [0, 0, 1], facet: 0, far }); };
    disc(.92, 9.20, 'eyes'); disc(.50, 9.26, 'dark'); disc(.17, 9.33, 'bone', -.30, .34, 4);
    const arc = [inn, ...upA, out], lift = [.0, .22, .26, .22, .0], crease = [[2.1, 12.4, 8.85], [2.8, 13.5, 9.05], [3.9, 13.85, 9.02], [5.0, 13.6, 8.35], [6.0, 12.6, 7.15]].map((p, i) => [p[0], Math.max(p[1] - (1 - open) * .5, arc[i][1] + .25), p[2] + (v(o.brow) - 1) * .6]);
    const e1 = arc.map((p, i) => [p[0], p[1] - .02, p[2] + lift[i] + .06]), e0 = arc.map((p, i) => [p[0], p[1] + .12, p[2] - .15]);
    B.loft([e0, e1, crease].map(hp), { ...H, mat: 'skin', open: true, w: 'head', tone: .93 });
    const la = o.lashes ?? .2, e2 = arc.map((p, i) => [p[0] + (i === 4 ? la * 1.6 : 0), p[1] - .02 - (i === 0 ? .05 : la) + (i === 4 ? la * 1.7 : 0), p[2] + lift[i] + .07]), e3 = e1.map((p, i) => [p[0] + (i === 4 ? la * 1.4 : 0), p[1] + .05 + (i === 4 ? la * 1.6 : 0), p[2] + .03]);
    B.put(hp([...e2, ...e3]), [0, 1, 2, 3].map(i => [i, i + 1, i + 6, i + 5]), { ...H, mat: 'dark', out: [0, 0, 1], far: 1 });
    if (age > .4) { const bag = [E(2.4, 10.95, 8.98), E(3.7, 10.55, 9.02), E(5.0, 10.9, 8.3)], bg = [E(2.3, 10.4, 8.95), E(3.7, 9.9, 8.95), E(5.2, 10.4, 8.15)]; B.put(hp([...bag, ...bg]), [[0, 1, 4, 3], [1, 2, 5, 4]], { ...H, mat: 'skin', out: [0, 0, 1], tone: .82 }); }
    // brow
    const [bt, bi, bo] = o.brows || [.8, 0, 0], bz = (v(o.brow) - 1) * 1.0, br = [[1.3, 14.35 + bi, 10.35 + bz, .8], [3.0, 14.9 + bi * .4, 10.15 + bz, 1], [4.9, 15.0 + bo * .5, 9.25 + bz * .6, .85], [6.5, 14.3 + bo, 7.5, .3]];
    B.loft(br.map(([x, y, z, h]) => [[x, y - h * bt * .55, z - .3], [x, y - h * bt * .42, z + .28], [x, y + h * bt * .42, z + .18], [x, y + h * bt * .55, z - .4]]).map(hp), { ...H, mat: 'hair', w: 'head', cap0: true, cap1: true, open: true, far: 1 });
    // ear
    if (o.ears !== false) { const e = o.ear ?? 1, L = [[.6, 8.4], [-1.3, 8.8], [-2.7, 12.6], [-1.0, 14.8], [1.1, 13.2]].map(p => [p[0] * e, 11.6 + (p[1] - 11.6) * e]); const sh = (x, k, dz = 0) => L.map(p => [x + (p[0] < 0 ? .5 * e : 0), 11.6 + (p[1] - 11.6) * k, p[0] * k - .6 + dz]); B.loft([sh(7.5, .8), sh(8.7, 1), sh(8.3, .5)].map(hp), { mat: i => 'skin', w: 'head', far: 1, cap1: true, tone: .97 }); }
  });
  return G;
}
const neck = (B, k = 1, o = {}) => { if (!o.plain) B.both(() => B.loft([[.052, 1.590, -.016, .014], [.046, 1.535, .030, .016], [.030, 1.475, .052, .015], [.012, 1.430, .056, .010]].map(([x, y, z, r]) => [[-r, 0, .002], [0, .004, .009], [r, 0, -.004], [0, 0, -.02]].map(q => [(x + q[0]) * k, y + q[1], (z + q[2]) * k])), { mat: 'skin', w: wNeck, far: 0, crease: .8 })); B.loft([[1.395, .150, .130, -.022], [1.47, .120, .121, -.008], [1.545, .113, .122, .000], [1.625, .130, .118, -.026]].map(([y, w, d, z]) => oct(w * k, d * k, .28).map(q => [q[0], y, q[1] + z])), { mat: 'skin', whole: true, w: p => p[1] > 1.58 ? ['head', null, 0] : wNeck(p), ...o }); };
// hair or a hat: a shell around the skull. edge(a) = height of its lower edge at the angle a (0 = front, half a turn = back), off(a, v) = thickness in centimetres from the edge (v = 0) to the crown (v = 1)
function shell(B, o) {
  const n = o.n ?? 16, m = o.rows ?? 5, top = o.top ?? 23.2, R = [], ang = i => (i + (o.half ? .5 : 0)) / n * TAU;
  R.push(Array.from({ length: n }, (_, i) => { const a = ang(i); return skullPt(a, o.edge(a) + .5, -.4); }));
  for (let j = 0; j <= m - (o.under ? 1 : 0); j++) { const v = j / m; R.push(Array.from({ length: n }, (_, i) => { const a = ang(i), e = o.edge(a), y = lerp(e, Math.max(top, 21), 1 - (1 - v) ** (o.pow ?? 1.35)), p = skullPt(a, Math.min(y, 22.4), o.off(a, v)); const c = v > .999 ? .25 : 1; return [p[0] * c + (o.dx ? o.dx(a, v) : 0), y + (v > .6 ? o.off(a, v) * (v - .6) / .4 : 0), (p[2] + 1) * c - 1 + (o.dz ? o.dz(a, v) : 0)]; })); }
  B.loft(R.map(r => r.map(headPt)), { mat: o.mat || 'hair', w: 'head', cap1: true, crease: o.crease ?? .75, facet: o.facet ?? .4, ...o.o });
}
// a lock of hair on the skull: path of [angle, height, thickness of the hair below]
const lock = (B, path, width, thick, o = {}) => B.both(() => B.strap(path.map(([a, y, off]) => { const p = skullPt(a, y, off), q = skullPt(a, y, off + 1), n = norm(sub(q, p)); return { p: headPt(p), n: norm([n[0], n[1] + .25 * soft(17, 23, y), n[2]]) }; }), width.map(w => w * .01 * HEAD), thick * .01, { mat: 'hair', w: 'head', far: 1, ...o }));
// a second skin over a part of the face, for beards: thick(r, c) in centimetres, 0 = nothing there
function beard(B, G, thick, o = {}) {
  const W = 8, R = G.length, axis = p => norm([p[0] * 1.0, (p[1] - 7) * .55, p[2] + 1]), out = [], F = [], id = (r, c, s) => (r * W + c) * 2 + s, P = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < W; c++) { const p = G[r][c], t = Math.max(0, thick(r, c)), d = o.drop ? o.drop(r, c) : 0; P.push(p.map((v, i) => v - axis(p)[i] * .15), add(add(p, mul(axis(p), t)), [0, -d, 0])); }
  const inC = (r, c) => r >= 0 && r < R - 1 && c >= 0 && c < W - 1 && [[r, c], [r + 1, c], [r, c + 1], [r + 1, c + 1]].every(q => thick(...q) >= 0);
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < W - 1; c++) if (inC(r, c)) { F.push([id(r, c, 1), id(r, c + 1, 1), id(r + 1, c + 1, 1), id(r + 1, c, 1)]); if (!inC(r - 1, c)) F.push([id(r, c, 0), id(r, c + 1, 0), id(r, c + 1, 1), id(r, c, 1)]); if (!inC(r + 1, c)) F.push([id(r + 1, c, 1), id(r + 1, c + 1, 1), id(r + 1, c + 1, 0), id(r + 1, c, 0)]); if (c > 0 && !inC(r, c - 1)) F.push([id(r, c, 0), id(r, c, 1), id(r + 1, c, 1), id(r + 1, c, 0)]); if (!inC(r, c + 1)) F.push([id(r, c + 1, 1), id(r, c + 1, 0), id(r + 1, c + 1, 0), id(r + 1, c + 1, 1)]); }
  const n = P.length, all = [...P, ...P.map(p => [-p[0], p[1], p[2]])], FF = [...F, ...F.map(f => f.map(i => i + n).reverse())];
  B.put(all.map(headPt), FF, { mat: o.mat || 'hair', w: 'head', crease: .9, facet: .4, far: 2, out: undefined, ...o.o, pre: true });
}

// ---------- things in the hands and on the back ----------
// Each is made around its own bone: the bone sits in the middle of the closed right hand.
const six = (w, h, x, y, z, c = .3) => [[-.5, c - .5], [c - .5, -.5], [.5 - c, -.5], [.5, c - .5], [.5, .5 - c], [.5 - c, .5], [c - .5, .5], [-.5, .5 - c]].map(q => [x + q[0] * w, y + q[1] * h, z]);
const RIFLE = { muzzle: [0, .084, .70], fore: [0, .052, .225], hold: [0, .055, .15] };
// the army rifle: dark furniture, a long barrel with a flash hider, a carrying handle and a curved magazine
function rifle() {
  const B = sculpture(), o = { w: 'gun', gear: 'gun' }, dark = { ...o, mat: 'dark' }, iron = { ...o, mat: 'metal' }, bent = (y, z, a) => B.brick([0, y, z], [.026, .062, .058], euler([a, 0, 0]), { ...iron, bevel: .006 });
  B.loft([[-.272, .036, .118, .012], [-.16, .036, .080, .030], [-.05, .040, .066, .046], [.10, .042, .070, .050]].map(([z, w, h, y]) => six(w, h, 0, y, z)), { ...dark, cap0: true });
  B.loft([[.05, .040, .058, .056], [.15, .042, .060, .056], [.16, .050, .056, .062], [.36, .044, .050, .064], [.38, .030, .034, .070]].map(([z, w, h, y]) => six(w, h, 0, y, z)), { ...iron, mat: 'extra', cap1: true });
  B.brick([0, -.010, -.006], [.032, .096, .040], euler([.30, 0, 0]), { ...dark, top: [1, 1], bevel: .009 });
  B.loft([[.36, .022, .022], [.70, .020, .020]].map(([z, w, h]) => six(w, h, 0, .076, z)), { ...iron, cap1: true }); B.loft([[.63, .034, .034], [.715, .030, .030]].map(([z, w, h]) => six(w, h, 0, .076, z)), { ...iron, cap0: true, cap1: true });
  B.brick([0, .114, .585], [.012, .052, .022], I3, iron); B.brick([0, .128, .10], [.016, .014, .130], I3, dark); B.brick([0, .106, .045], [.014, .036, .016], I3, dark); B.brick([0, .106, .155], [.014, .036, .016], I3, dark);
  bent(-.004, .115, -.10); bent(-.052, .126, -.28); bent(-.094, .146, -.48);
  B.strap([[.36, .030], [.25, -.030], [.06, -.075], [-.10, -.070], [-.21, -.035]].map(([z, y], i) => ({ p: [.006, y, z], n: norm([0, -1, [.5, .3, 0, -.2, -.4][i]]) })), .028, .008, { ...o, mat: 'strap', back: true });
  return { B, bone: 'gun', near: 210, tris: [84, 26, 10] };
}
// the farmer's pump gun: warm wood, two tubes one over the other, a thick wooden pump
function shotgun() {
  const B = sculpture(), o = { w: 'shotgun', gear: 'shotgun' }, wood = { ...o, mat: 'spare' }, iron = { ...o, mat: 'metal' };
  B.loft([[-.270, .042, .128, -.018], [-.17, .040, .098, .000], [-.085, .038, .066, .024], [-.03, .038, .056, .040], [.055, .040, .054, .052]].map(([z, w, h, y]) => six(w, h, 0, y, z)), { ...wood, cap0: true });
  B.brick([0, -.008, -.010], [.034, .086, .042], euler([.42, 0, 0]), { ...wood, top: [1, 1], bevel: .009 }); B.loft([[-.286, .044, .132, -.018], [-.264, .044, .130, -.018]].map(([z, w, h, y]) => six(w, h, 0, y, z)), { ...o, mat: 'dark', cap0: true });
  B.loft([[.045, .042, .066, .058], [.225, .042, .066, .058]].map(([z, w, h, y]) => six(w, h, 0, y, z)), { ...iron, cap0: true, cap1: true });
  B.loft([[.22, .028, .028], [.68, .028, .028]].map(([z, w, h]) => six(w, h, 0, .076, z)), { ...iron, cap1: true }); B.loft([[.22, .030, .030], [.59, .030, .030]].map(([z, w, h]) => six(w, h, 0, .044, z)), { ...o, mat: 'dark', cap1: true });
  B.loft([[.17, .046, .046], [.185, .060, .062], [.325, .060, .062], [.34, .046, .046]].map(([z, w, h]) => six(w, h, 0, .046, z)), { ...wood, cap0: true, cap1: true }); B.brick([0, .098, .665], [.010, .014, .014], I3, { ...o, mat: 'bone' });
  for (let i = 0; i < 4; i++) B.brick([.027, .062, .080 + i * .036], [.018, .046, .020], I3, { ...o, mat: i % 2 ? 'extra' : 'bone', bevel: .004 });   // spare shells on the side
  return { B, bone: 'shotgun', near: 200, tris: [80, 26, 10] };
}
// the militia's submachine gun: a short tube with a jacket, a long straight magazine, a wire stock
function smg() {
  const B = sculpture(), o = { w: 'smg', gear: 'smg' }, tube = { ...o, mat: 'extra' }, iron = { ...o, mat: 'metal' };
  B.loft([[-.15, .030, .030], [-.135, .052, .052], [.19, .052, .052], [.20, .058, .058], [.215, .044, .044], [.42, .044, .044]].map(([z, w, h]) => six(w, h, 0, .070, z)), { ...tube, cap0: true, cap1: true });
  B.loft([[.41, .022, .022], [.455, .022, .022]].map(([z, w, h]) => six(w, h, 0, .070, z)), { ...iron, cap1: true }); for (const z of [.255, .315, .375]) B.loft([z - .006, z + .006].map(q => six(.054, .054, 0, .070, q)), { ...iron, cap0: true, cap1: true });
  B.brick([0, -.010, -.006], [.032, .096, .040], euler([.24, 0, 0]), { ...o, mat: 'spare', top: [1, 1], bevel: .009 }); B.brick([0, .030, .055], [.034, .030, .200], I3, tube);
  B.brick([0, -.070, .148], [.030, .190, .046], euler([-.08, 0, 0]), { ...iron, bevel: .006 }); B.brick([0, .108, -.055], [.024, .024, .028], I3, iron); B.brick([0, .104, .400], [.012, .026, .016], I3, iron);
  for (const s of [-1, 1]) B.strap([{ p: [s * .026, .046, .03], n: [s, 0, 0] }, { p: [s * .026, .046, -.20], n: [s, 0, 0] }, { p: [s * .024, -.030, -.235], n: [s, 0, 0] }], .010, .010, { ...iron, back: true }); B.brick([0, -.034, -.237], [.060, .012, .012], I3, iron);
  return { B, bone: 'smg', near: 200, tris: [76, 24, 10] };
}
// the policeman's pistol, a bit bigger than a real one so that it can be seen from across the yard
function pistol() {
  const B = sculpture(), o = { w: 'pistol', gear: 'pistol' }, iron = { ...o, mat: 'metal' };
  B.brick([0, .078, .058], [.036, .044, .250], I3, { ...iron, bevel: .006 }); B.brick([0, .048, .060], [.032, .024, .200], I3, { ...o, mat: 'dark' }); B.brick([0, -.006, -.018], [.036, .100, .050], euler([.26, 0, 0]), { ...o, mat: 'spare', top: [1, 1], bevel: .009 });
  B.strap([{ p: [0, .040, .090], n: [0, -1, 0] }, { p: [0, .010, .078], n: [0, -1, 0] }, { p: [0, .006, .040], n: [0, -1, 0] }, { p: [0, .024, .020], n: [0, -1, 0] }], .014, .008, { ...iron, back: true });
  B.loft([[.18, .018, .018], [.196, .018, .018]].map(([z, w, h]) => six(w, h, 0, .078, z)), { ...o, mat: 'dark', cap1: true }); B.brick([0, .104, .165], [.008, .012, .012], I3, iron); B.brick([0, .104, -.055], [.022, .012, .012], I3, iron);
  return { B, bone: 'pistol', near: 96, tris: [40, 16, 8] };
}
// carried in the fist: the bone sits in the closed hand, z is the way the thumb points
function bottle() {
  const B = sculpture(), o = { w: 'molotov', gear: 'molotov' };
  B.loft([[-.090, .050], [-.082, .070], [.030, .070], [.066, .034], [.112, .030], [.120, .036]].map(([z, w]) => six(w, w, 0, 0, z)), { ...o, mat: 'extra', cap0: true, cap1: true }); B.loft([[-.050, .074], [.010, .074]].map(([z, w]) => six(w, w, 0, 0, z)), { ...o, mat: 'bone' });
  B.brick([0, .006, .150], [.030, .026, .070], euler([.2, 0, 0]), { ...o, mat: 'bone', tone: .9 }); return { B, bone: 'molotov', near: 60, tris: [32, 14, 6] };
}
function clockBomb() {
  const B = sculpture(), o = { w: 'clock', gear: 'clock' };
  for (const x of [-.024, .024]) for (const y of [-.018, .030]) B.loft([-.105, .105].map(z => six(.046, .046, x, y, z)), { ...o, mat: 'spare', cap0: true, cap1: true }); B.brick([0, .006, .0], [.106, .106, .030], I3, { ...o, mat: 'dark' });
  B.loft([.058, .092].map(y => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i / 8 * TAU) * .050, y, -Math.sin(i / 8 * TAU) * .050])), { ...o, mat: 'metal', cap1: true }); B.brick([0, .094, .0], [.060, .004, .060], I3, { ...o, mat: 'bone' }); for (const s of [-1, 1]) B.brick([s * .030, .078, .058], [.030, .030, .024], I3, { ...o, mat: 'metal' });
  return { B, bone: 'clock', near: 90, tris: [40, 16, 8] };
}
function medkit() {
  const B = sculpture(), o = { w: 'medkit', gear: 'medkit' };
  B.brick([0, -.110, .0], [.110, .170, .250], I3, { ...o, mat: 'bone', bevel: .012 }); B.brick([0, -.012, .0], [.024, .022, .110], I3, { ...o, mat: 'dark' }); for (const s of [-1, 1]) { B.brick([s * .056, -.110, 0], [.006, .036, .110], I3, { ...o, mat: 'extra' }); B.brick([s * .056, -.110, 0], [.006, .110, .036], I3, { ...o, mat: 'extra' }); }
  return { B, bone: 'medkit', near: 60, tris: [30, 14, 6] };
}
function hammer() {
  const B = sculpture(), o = { w: 'hammer', gear: 'hammer' };
  B.loft([[-.115, .036, .040], [-.10, .040, .046], [.02, .032, .038], [.17, .028, .034]].map(([z, w, h]) => six(w, h, 0, 0, z)), { ...o, mat: 'spare', cap0: true });
  B.loft([[-.066, .046, .046], [-.044, .046, .046], [-.036, .034, .036], [.0, .038, .044], [.030, .036, .040], [.072, .040, .014]].map(([y, w, d]) => oct(w, d, .3).map(q => [q[0], y, .188 + q[1]])), { ...o, mat: 'metal', cap0: true, cap1: true });
  return { B, bone: 'hammer', near: 42, tris: [22, 10, 4] };
}
function spade() {
  const B = sculpture(), o = { w: 'spade', gear: 'spade' }, wood = { ...o, mat: 'spare' }, iron = { ...o, mat: 'metal' };
  B.loft([[-.335, .032, .030], [.0, .034, .034], [.36, .032, .032]].map(([z, w, h]) => six(w, h, 0, 0, z, .28)), wood);
  B.both(() => B.strap([{ p: [.008, 0, -.32], n: [0, 1, 0] }, { p: [.052, 0, -.375], n: [0, 1, 0] }, { p: [.056, 0, -.425], n: [0, 1, 0] }], .026, .014, { ...wood, back: true }));
  B.loft([-.068, .068].map(x => [[0, .017], [.015, .005], [.010, -.014], [-.010, -.014], [-.015, .005]].map(q => [x, q[0], -.43 + q[1]])), { ...wood, cap0: true, cap1: true });
  B.loft([[.26, .042, .042], [.40, .044, .036]].map(([z, w, h]) => six(w, h, 0, 0, z)), { ...iron, cap0: true });
  const L = [[-.098, .385], [.098, .385], [.104, .58], [.070, .665], [0, .70], [-.070, .665], [-.104, .58]], dish = x => Math.abs(x) * .16; B.loft([L.map(q => [q[0], dish(q[0]) - .010, q[1]]), L.map(q => [q[0], dish(q[0]) + .004, q[1]])], { ...iron, cap0: true, cap1: true });
  B.brick([0, .010, .385], [.20, .020, .016], I3, iron);
  return { B, bone: 'spade', near: 58, tris: [34, 14, 6] };
}
function sack() {
  const B = sculpture(), o = { w: 'sack', gear: 'sack' }, st = [[.03, -.40, .03, .22, .17], [.035, -.36, .01, .37, .27], [.03, -.22, -.015, .46, .34], [.01, -.05, -.02, .43, .33], [-.02, .10, .0, .33, .27], [-.06, .205, .06, .17, .16], [-.085, .245, .12, .075, .075], [-.098, .255, .165, .070, .070], [-.105, .245, .215, .12, .085], [-.108, .19, .30, .13, .075], [-.108, .13, .335, .135, .060]];
  B.loft(st.map(([x, y, z, w, d], i) => { const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], t = norm(sub(b, a)), s = norm(sub([1, 0, 0], mul(t, t[0]))), f = cross(s, t); return oct(w, d, .27).map((q, k) => add([x, y, z], add(mul(s, q[0] * (1 + .05 * Math.sin(k * 2.4 + i * 1.7))), mul(f, -q[1])))); }), { ...o, mat: 'bone', tone: p => lerp(.42, .60, soft(.75, 1.25, p[1])), cap0: true, cap1: true });
  B.strap([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const a = i / 8 * TAU, t = norm([-.02, .01, .045]), s = norm(sub([1, 0, 0], mul(t, t[0]))), f = cross(s, t), n = add(mul(s, Math.cos(a)), mul(f, Math.sin(a))); return { p: add([-.092, .25, .145], mul(n, .036)), n }; }), .034, .012, { ...o, mat: 'strap' });
  B.brick([.10, -.16, -.170], [.13, .12, .016], frameOf([.25, .05, -1]), { ...o, mat: 'extra', noBack: true });                 // a patch
  return { B, bone: 'sack', near: 84, tris: [56, 24, 10] };
}
const GEAR = [rifle(), hammer(), spade(), sack(), shotgun(), smg(), pistol(), bottle(), clockBomb(), medkit()];
for (const g of GEAR) { const R = rig.bindRot(g.bone), o = at[g.bone]; for (const q of g.B.pieces) q.P = q.P.map(p => add(o, rot(R, p))); }

// ---------- clothes that several people wear ----------
// a flat shape on the front of the trunk, for lapels, ties, patches: corners [x, y]
function flat(B, T, L, off, thick, o) { const f = d => L.map(([x, y]) => { const q = onTrunk(T, y, uFront(T, y, x), d); return [x, y, q.p[2]]; }); B.loft([f(off - .006), f(off + thick * .7), f(off + thick).map((p, i, A) => { const c = mul(A.reduce(add, [0, 0, 0]), 1 / A.length); return mix(p, [c[0], c[1], p[2]], .06); })], { w: wCoat, far: 1, cap1: true, ...o }); }
// a folded collar: from the front edge around the neck. drop = how much lower the front is, fall = how far it folds down
function collar(B, o) {
  const n = o.n ?? 8, A = o.from ?? .45, h = o.h ?? .045, fall = o.fall ?? .05, r = o.r ?? .074, R = [[], [], [], []];
  for (let i = 0; i < n; i++) { const a = lerp(A, TAU - A, i / (n - 1)), f = Math.max(0, Math.cos(a)), dx = Math.sin(a), dz = Math.cos(a), y = (o.y ?? 1.452) - (o.drop ?? .035) * f * f, e = 1 + (o.wide ?? .5) * f; R[0].push([dx * r * .93, y - .02, dz * r - .012]); R[1].push([dx * r, y + h * (1 - .35 * f), dz * r * 1.02 - .012]); R[2].push([dx * (r + .034) * e, y + h - fall * (1 + .4 * f), dz * (r + .034) - .010 + .012 * f]); R[3].push([dx * (r + .018) * e, y + h - fall * (1 + .4 * f), dz * (r + .010) - .010]); }
  B.loft(R[0].map((_, i) => R.map(r => r[i])), { mat: 'top', cap0: true, cap1: true, w: p => ['chest', 'neck', .35 * soft(1.42, 1.50, p[1])], far: 2, crease: .7, ...o.o });
}
function moustache(B, k = 1, droop = 0, o = {}) { B.both(() => B.loft([[0, 6.35, 9.85, .85], [1.5, 6.3 - droop * .1, 9.75, 1.0], [3.0, 5.7 - droop * .4, 8.95, .8], [4.3, 4.9 - droop, 7.9, .3]].map(([x, y, z, h]) => [[x, y - h * k, z - .5], [x, y - h * k * .8, z + .45], [x, y + h * k * .7, z + .35], [x, y + h * k, z - .6]]).map(L => L.map(headPt)), { mat: 'hair', w: 'head', cap1: true, open: true, far: 1, ...o })); }
const hatRing = (n, y, off, k = 1, dz = () => 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, p = skullPt(a, 17, off(a)); return headPt([p[0] * k, y(a), (p[2] + 1) * k - 1 + dz(a)]); });
const belt = (B, T, y, h, off, o, buckle = 'metal') => { B.loft([[y - h / 2, off - .012], [y - h / 2, off + .004], [y + h / 2, off + .003], [y + h / 2 + .001, off - .012]].slice(0, o.full ? 4 : 3).map(([v, d]) => Array.from({ length: 12 }, (_, u) => trunkPt(T, v, u, d))), { w: wTrunk, far: 1, ...o }); if (buckle) { const q = onTrunk(T, y, 0, off + .006); B.brick(q.p, [h * 1.25, h * 1.15, .014], frameOf(q.n), { mat: buckle, w: 'hips', far: 0, noBack: true }); } };
const uBack = (T, y, x) => { for (let u = 3; u < 6; u += .04) if (trunkPt(T, y, u)[0] <= Math.abs(x)) return x < 0 ? 12 - u : u; return 6; };
// a strap over one shoulder. front and back: [y, x] from the shoulder down
const sling = (B, T, side, front, back, far, width, o, end = []) => { const offAt = (y, k = far) => at1(k, y)[1], up = offAt(1.445); return B.strap([...back.map(([y, x]) => onTrunk(T, y, uBack(T, y, x), offAt(y, o.farBack || far))).reverse(), { p: [side * (o.sx ?? .098), trunkPt(T, 1.445, 3)[1] + up + .006, -.012], n: norm([side * .3, 1, 0]) }, ...front.map(([y, x]) => onTrunk(T, y, uFront(T, y, x), offAt(y))), ...end], width, .009, { w: wCoat, far: 1, mat: 'strap', ...o }); };

// ---------- the people ----------
const MAN = [[.70, .36, .25], [.93, .355, .235], [1.00, .345, .228], [1.10, .345, .230], [1.20, .375, .245], [1.30, .405, .252], [1.365, .395, .232, -.005, .006], [1.41, .362, .195, -.012, .022], [1.445, .245, .160, -.014, .014], [1.475, .145, .135, -.010]];
const WOMAN = [[.70, .37, .25], [.93, .352, .232], [.99, .325, .218], [1.07, .305, .205], [1.16, .322, .215], [1.26, .350, .226], [1.34, .355, .214, -.004, .002], [1.395, .336, .186, -.010, .016], [1.435, .225, .152, -.012, .012], [1.468, .135, .130, -.010]];

// ---------- more things to wear ----------
// a round of the head in centimetres: height (number or function of the angle), half width, front, back, shift forward
const oval = (n, y, w, f, b, dz = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), q = v => Math.sign(v) * Math.abs(v) ** .9; return headPt([q(s) * w, typeof y === 'function' ? y(a) : y, q(c) * (c > 0 ? f : b) + dz]); });
const turnOf = a => Math.abs(a > Math.PI ? a - TAU : a), HD = { w: 'head' };
const peak = (B, mat, y, long, o = {}) => { const A = [-1.0, -.6, -.2, .2, .6, 1.0], e = (k, h, d) => A.map(a => { const p = skullPt(a, 17, 1.6 + k * Math.cos(a * 1.35)); return headPt([p[0], y + h - d * Math.cos(a) * k, p[2]]); }); B.loft([e(0, .5, 0), e(long, .6, .16), e(long + .1, 0, .17), e(0, -.3, 0)], { mat: i => i ? 'dark' : mat, ...HD, open: true, ...o }); };
const peakCap = (B, mat, { y = 17, long = 6.4 } = {}) => { const n = 16; B.loft([hatRing(n, () => y - .4, () => .5), hatRing(n, () => y - .5, () => 1.3), hatRing(n, () => y + 1.5, () => 1.5), hatRing(n, () => y + 1.6, () => 1.2), oval(n, y + 3.4, 9.2, 10.4, 11.4, 0), oval(n, y + 6.0, 8.2, 8.6, 10.2, .2), oval(n, y + 7.2, 5.0, 4.6, 6.4, 0)], { mat, ...HD, cap1: true, crease: .75 }); peak(B, mat, y, long); };
const knot = (B, y, r, z = -10.4) => B.loft([[0, .45], [1.2, .9], [3.6, 1], [5.6, .75], [6.6, .35]].map(([d, k], j) => Array.from({ length: 8 }, (_, i) => { const a = (i + j * .5) / 8 * TAU; return headPt([Math.cos(a) * r * k, y - d * .2 + Math.sin(a) * r * k, z - d]); })), { mat: 'hair', ...HD, cap1: true, crease: .5, far: 2 });
const underHat = (B, o = {}) => shell(B, { edge: a => { const c = turnOf(a); return c < 1.0 ? 17.6 : c < 1.6 ? 11.2 : c < 2.1 ? 9.0 : 6.4; }, off: (a, v) => .1 + .7 * soft(0, .35, v), rows: 3, under: true, top: 19.5, n: 16, o: { cap1: false, far: 1 }, ...o });
const cropped = (B, k = 1) => { shell(B, { edge: a => { const c = turnOf(a); return c < .4 ? 19.5 : c < .8 ? 18.6 : c < 1.1 ? 16.6 : c < 1.6 ? 11.4 : c < 2.1 ? 9.0 : 6.2; }, off: (a, v) => (.35 + 1.2 * Math.sin(Math.min(1, v * 1.15) * 2.7) + .35 * (Math.round(a / TAU * 16) % 2) * v + (Math.cos(a) > .6 ? .5 * v : 0)) * k, rows: 4, n: 16, o: { crease: .5, facet: .5 } }); };
const knitted = (B, mat, bobble) => { const n = 16, t = a => .9 * Math.cos(a); B.loft([[16.6, .4], [16.4, 1.8], [19.4, 2.0], [19.6, 1.2]].map(([y, o]) => hatRing(n, a => y + t(a), () => o)).concat([oval(n, a => 22.4 + t(a) * .4, 8.0, 9.2, 10.4, 0), oval(n, 25.2, 5.6, 6.0, 7.2, -.4), oval(n, 26.6, 2.2, 2.2, 2.8, -.6)]), { mat: i => i < 2 ? mat : mat, ...HD, cap1: true, crease: .7, tone: p => p[1] < HY + .19 * HEAD ? .88 : 1 }); if (bobble) B.loft([[25.8, 1.6], [27.2, 3.2], [29.2, 3.0], [30.4, 1.4]].map(([y, r], j) => Array.from({ length: 7 }, (_, i) => { const a = (i + j * .5) / 7 * TAU; return headPt([Math.sin(a) * r, y, Math.cos(a) * r - .8]); })), { mat: bobble, ...HD, cap1: true, crease: .3, far: 1 }); };
const helmet = (B, mat, o = {}) => { const n = 16, E = a => { const c = Math.cos(a); return 13.6 + 3.4 * Math.max(0, c) - 2.2 * Math.max(0, -c); }; B.loft([oval(n, a => E(a) + 1.4, 8.4, 10.2, 11.0), oval(n, a => E(a) - .2, 11.0, 13.4, 13.2), oval(n, a => E(a) + 1.3, 10.5, 12.2, 12.6), oval(n, 20.4, 10.3, 11.5, 12.2), oval(n, 23.8, 8.2, 8.8, 9.8), oval(n, 25.9, 4.4, 4.6, 5.4)], { mat, ...HD, cap1: true, crease: .75 });
  if (o.chin !== false) B.strap([[8.7, 13.0, 1.6], [8.4, 8, 2.4], [7.4, 3.2, 3.2], [4.6, -.6, 6.6], [0, -1.5, 9.0], [-4.6, -.6, 6.6], [-7.4, 3.2, 3.2], [-8.4, 8, 2.4], [-8.7, 13.0, 1.6]].map(([x, y, z]) => ({ p: headPt([x, y, z]), n: norm([x, y < 1 ? -4 : 0, y < 1 ? 3 : 1]) })), .020, .006, { mat: 'strap', ...HD, far: 0, back: true }); };
// goggles pushed up on the forehead, with their band around the head
const goggles = (B, y, out, off, band = 'strap') => { const n = 16; B.loft([hatRing(n, a => y - 1.0 - 1.2 * (1 - Math.cos(a)) * .5, () => off - .4), hatRing(n, a => y - 1.0 - 1.2 * (1 - Math.cos(a)) * .5, () => off), hatRing(n, a => y + 1.0 - 1.2 * (1 - Math.cos(a)) * .5, () => off), hatRing(n, a => y + 1.1 - 1.2 * (1 - Math.cos(a)) * .5, () => off - .4)], { mat: band, ...HD, far: 1 });
  B.both(() => { const m = frameOf([.26, .30, 1]), c = headPt([3.6, y, out]), ring = (r, d) => oct(r * 1.12, r, .28).map(q => add(c, rot(m, [q[0], q[1], d]))); B.loft([ring(.082, -.02), ring(.078, .014), ring(.066, .022), ring(.060, .014)], { mat: 'metal', ...HD, far: 2 }); B.loft([ring(.062, .008), ring(.060, .016)], { mat: 'dark', ...HD, far: 1, cap1: true }); B.brick(add(c, rot(m, [-.010, .010, .017])), [.018, .008, .003], m, { mat: 'bone', ...HD, far: 0, plain: true, noBack: true }); }); B.brick(headPt([0, y, out + .5]), [.020, .018, .018], I3, { mat: 'metal', ...HD, far: 0, noBack: true }); };
const glasses = B => { B.both(() => { const c = [3.75, 11.9, 9.75], m = frameOf([.20, 0, 1]), ring = (w, h, d) => oct(w, h, .22).map(q => add(headPt(c), rot(m, [q[0], q[1], d]))); B.loft([ring(.058, .046, 0), ring(.058, .046, .006), ring(.046, .034, .006), ring(.046, .034, 0)], { mat: 'dark', ...HD, far: 0, tone: 1.2 }); B.strap([[6.4, 12.3, 8.8], [7.9, 12.4, 5], [8.6, 12.5, 0]].map(q => ({ p: headPt(q), n: [1, 0, .2] })), .010, .006, { mat: 'dark', ...HD, far: 0 }); }); B.brick(headPt([0, 12.3, 11.4]), [.022, .009, .010], I3, { mat: 'dark', ...HD, far: 0 }); };
// ear cups on a band, worn around the neck
const headset = (B, r = .096) => { B.strap(Array.from({ length: 9 }, (_, i) => { const a = lerp(.95, TAU - .95, i / 8), s = Math.sin(a), c = Math.cos(a); return { p: [s * r, 1.472 + .014 * Math.max(0, -c), c * r - .012], n: norm([s, .5, c]) }; }), .024, .014, { mat: 'dark', w: 'chest', far: 1, back: true }); B.both(() => { const m = frameOf([.72, .25, .66]), c = [.086, 1.446, .062]; for (const [d, w, k] of [[0, .074, 'dark'], [.022, .062, 'metal']]) B.loft([-.012, .012].map(z => oct(w, w * 1.15, .28).map(q => add(c, rot(m, [q[0], q[1], z + d])))), { mat: k, w: 'chest', far: k === 'dark' ? 2 : 0, cap1: true, cap0: true }); }); };
const pouch = (B, T, y, u, [w, h, d], mat, off = .030, o = {}) => { const q = onTrunk(T, y, u, off), m = frameOf(q.n); B.brick(add(q.p, mul(q.n, d * .45)), [w, h, d], m, { mat, w: 'hips', noBack: true, far: 2, bevel: .010, ...o }); B.brick(add(add(q.p, mul(q.n, d * .55)), rot(m, [0, h * .30, 0])), [w * 1.08, h * .42, d], m, { mat, w: 'hips', noBack: true, far: 0, tone: .82, bevel: .005, plain: true, ...o, ...(o.flap ? { mat: o.flap } : {}) }); return { q, m }; };
// a belt full of tools: two leather bags, a hammer in a loop, a screwdriver, a folding rule
const toolBelt = (B, T, y, off, mat = 'strap') => { belt(B, T, y, .052, off, { mat, far: 2 }); pouch(B, T, y - .045, 1.75, [.125, .150, .060], mat, off + .006); pouch(B, T, y - .04, 10.4, [.110, .130, .055], mat, off + .006); { const { q, m } = pouch(B, T, y - .03, 4.4, [.100, .12, .05], mat, off + .004); void q; void m; }
  { const q = onTrunk(T, y - .04, 2.75, off + .035), m = frameOf(q.n), at3 = (a, b, c) => add(q.p, rot(m, [a, b, c])), o = { w: ['hips', 'legL', .3] && (() => ['hips', 'legL', .3]) }; B.brick(at3(0, -.09, 0), [.028, .25, .026], m, { ...o, mat: 'spare', far: 1 }); B.brick(at3(0, .045, .002), [.115, .034, .036], m, { ...o, mat: 'metal', far: 1 }); }
  for (const [u, k, h] of [[1.60, 'spare', .06], [1.90, 'metal', .075], [10.45, 'bone', .07]]) { const q = onTrunk(T, y + .045, u, off + .036), m = frameOf(q.n); B.brick(q.p, [.022, h, .016], m, { mat: k, w: 'hips', far: 0 }); } };
// a pack on the back with a roll on top
const pack2 = (B, T, [w, h, d], y, mat, o = {}) => { const z = trunkPt(T, y, 6, o.off ?? .02)[2] - d / 2, c = { w: 'chest', far: 3 }, m = frameOf([0, .04, -1]); B.brick([0, y, z], [w, h, d], m, { ...c, mat, bevel: .026 }); B.brick([0, y + h * .36, z - .012], [w * 1.06, h * .34, d * 1.02], m, { ...c, mat, bevel: .02, far: 1, tone: .86 }); B.brick([0, y - h * .20, z - d * .5 - .018], [w * .62, h * .38, .045], m, { ...c, mat, bevel: .010, far: 1, noBack: true }); for (const s of [-1, 1]) B.brick([s * w * .24, y - h * .05, z - d * .5 - .012], [.022, h * .8, .014], m, { ...c, mat: 'strap', far: 0, noBack: true, plain: true });
  if (o.sides) for (const s of [-1, 1]) B.brick([s * (w / 2 + .024), y - h * .16, z], [.055, h * .46, d * .7], I3, { ...c, mat, far: 1, bevel: .012, tone: .92 }); if (o.roll) { const r = .052, L = [-w * .60, -w * .56, w * .56, w * .60]; B.loft(L.map((x, i) => Array.from({ length: 8 }, (_, k) => { const a = -k / 8 * TAU, R = i % 3 ? r : r * .7; return [x, y + h / 2 + r * .86 + Math.sin(a) * R, z + Math.cos(a) * R]; })), { ...c, mat: o.roll, cap0: true, cap1: true, far: 2 }); for (const s of [-1, 1]) B.loft([-.012, .012].map(x => Array.from({ length: 8 }, (_, k) => { const a = -k / 8 * TAU; return [s * w * .32 + x, y + h / 2 + r * .86 + Math.sin(a) * r * 1.10, z + Math.cos(a) * r * 1.10]; })), { ...c, mat: 'strap', far: 0 }); }
  for (const s of [1, -1]) sling(B, T, s, [[1.41, s * .112], [1.33, s * .118], [1.24, s * .128], [1.16, s * .150]], [[1.41, s * .105], [1.34, s * .10]], [[1.10, (o.front ?? .02) + .004], [1.45, o.front ?? .018]], .042, { mat: o.strap || 'strap', sx: .112 }); };
const kerchief = (B, mat, k = 1) => { const n = 10; B.loft([[1.425, .098, -.004], [1.450, .110, 0], [1.482, .100, 0], [1.492, .078, 0]].map(([y, r]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * r * k, y - .020 * Math.cos(a) + .004 * Math.sin(i * 2.3), Math.cos(a) * r * k * .96 - .010]; })), { mat, w: p => ['chest', 'neck', .4], far: 2, crease: .5 }); B.loft([[[-.050, 1.432, .082], [.050, 1.432, .082], [0, 1.44, .06]], [[-.022, 1.385, .112], [.026, 1.385, .112], [0, 1.385, .09]], [[-.004, 1.350, .118], [.008, 1.350, .118], [0, 1.35, .10]]], { mat, w: 'chest', cap1: true, far: 1 }); };
const patch = (B, p, n, [w, h], mat, bone, roll = 0) => B.brick(p, [w, h, .012], rmul(frameOf(n), euler([0, 0, roll])), { mat, w: () => bone, noBack: true, plain: true, far: 1, bevel: .006 });
const onArm = (s, out, z = 0) => ({ p: armPt(s, out, z), n: rot(rig.bindRot(s < UP ? 'armL' : 'foreL'), [1, 0, 0]) });
// an open hood that lies on the back
const hoodDown = (B, mat, rim) => { const n = 9, R = [[], [], [], []], A = .62; for (let i = 0; i < n; i++) { const a = lerp(A, TAU - A, i / (n - 1)), s = Math.sin(a), c = Math.cos(a), back = Math.max(0, -c); R[0].push([s * .088, 1.455 - .02 * Math.max(0, c), c * .080 - .02]); R[1].push([s * .128, 1.482 + .035 * back, c * .112 - .03 - .02 * back]); R[2].push([s * .165, 1.43 + .015 * back, c * .125 - .04 - .055 * back]); R[3].push([s * .130, 1.37 - .115 * back, c * .095 - .045 - .045 * back]); } B.loft(R, { mat: i => i ? mat : rim || mat, open: true, w: 'chest', far: 2 }); };
const hoodUp = (B, mat, k = 1) => { shell(B, { edge: a => { const c = turnOf(a); return c < .3 ? 20.4 : c < .5 ? 19.2 : c < .9 ? 13.0 : c < 1.3 ? 3.0 : -1; }, off: (a, v) => (2.0 + 1.1 * Math.sin(v * 3) + (Math.cos(a) > .3 ? 1.6 * (1 - v * .5) : 0)) * k, rows: 5, top: 23.4, n: 16, mat, o: { crease: .6, facet: .45, far: 3 } }); const n = 12; B.loft([[1.36, .175, .150], [1.40, .165, .142], [1.46, .128, .122], [1.53, .108, .112], [1.60, .100, .108]].map(([y, w, d]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, f = Math.max(0, Math.cos(a)); return [Math.sin(a) * w, y - (y > 1.5 ? .05 * f : .01 * f), Math.cos(a) * d - .014]; })), { mat, w: p => p[1] > 1.54 ? ['head', 'neck', .5] : ['chest', 'neck', soft(1.40, 1.50, p[1]) * .5], far: 3, crease: .6 }); };
// a plate cut out of a road sign
const sign = (B, c, n, r, sides, mat, inner, bone, roll = 0) => { const m = rmul(frameOf(n), euler([0, 0, roll])), L = (k, z) => Array.from({ length: sides }, (_, i) => { const a = (i + .5) / sides * TAU; return add(c, rot(m, [Math.sin(a) * r * k, -Math.cos(a) * r * k, z])); }); B.loft([L(1, -.008), L(1, .006), L(.94, .012)], { mat, w: () => bone, cap0: true, cap1: true, far: 3 }); if (inner) B.loft([L(.74, .010), L(.72, .015)], { mat: inner, w: () => bone, cap1: true, far: 1 }); return m; };
// a strip of old tyre over the shoulder, two layers with a tread
const tyrePad = (B, k = 1) => { for (const [s, g] of [[-.030, 1], [.038, .93]]) limb(B, 'arm', [[s - .012, .150 * k * g, .160 * k * g, -.012], [s, .194 * k * g, .206 * k * g, .000], [s + .040, .206 * k * g, .220 * k * g, .006], [s + .064, .198 * k * g, .210 * k * g, .006], [s + .060, .150 * k, .160 * k]], { mat: 'dark', cut: .3, far: 3, cap0: true, whole: true, tone: s < 0 ? 1.15 : .9 });
  for (let i = -2; i <= 2; i++) { const a = i * .55, o = armPt(-.004, Math.cos(a) * .105 * k, Math.sin(a) * .108 * k), n = rot(rig.bindRot('armL'), [Math.cos(a), .25, Math.sin(a)]); B.brick(o, [.030, .050, .020], frameOf(n), { mat: 'dark', w: () => ['armL', 'chest', .3], noBack: true, plain: true, far: 1, tone: 1.4 }); } };
const SK = [['#E0B08C', '#5A4634', '#4F6B70'], ['#8B5A3C', '#1B1412', '#3A2417'], ['#D09C76', '#7A6040', '#5E6B45'], ['#C08A66', '#2B1C15', '#4A2E1C'], ['#6E452E', '#120E0D', '#2E1C12'], ['#E3B795', '#8E7650', '#52666E'], ['#A8744F', '#33231A', '#3F2A1A'], ['#DDA984', '#6E5236', '#5B7276']];
// n variants: people in a turned order, the clothes from lists that go round
const looksFrom = (n, from, lists, grey = 0) => Array.from({ length: n }, (_, i) => { const [skin, hair, eyes] = SK[(from + i * 3) % 8]; return { skin, hair: grey ? blend(hair, '#C9C2B2', grey) : hair, eyes, ...Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, Array.isArray(v) ? v[i % v.length] : v])) }; });
const LEAN = MAN.map(q => [q[0], q[1] * .95, q[2] * .95, q[3] || 0, q[4] || 0]);
const PEOPLE = {};

// a: she taught at the school. Hand-knitted jumper with a pattern, a satchel, hair in a knot
PEOPLE.person_a = () => {
  const B = sculpture(), T = { keys: WOMAN, bust: .022 }; trousers(B, { k: .98, roll: true, end: .735 }); boots(B, { k: .94, top: .60, band: 'under' });
  wrap(B, T, [[.925, -.004], [.922, .020], [.985, .016], [.992, .030], [1.03, .034], [1.09, .024], [1.17, .014], [1.26, .012], [1.345, .012], [1.395, .010], [1.435, .008], [1.462, .004]], { mat: i => i < 2 ? 'top' : 'top' });
  // the pattern: a row of points around the chest and the shoulders
  const zig = (y0, y1, off, a, b, n = 24) => { const P = [], F = [], M = []; for (let k = 0; k < n; k++) { P.push(trunkPt(T, y0, k * 12 / n, off), trunkPt(T, y1, (k + .5) * 12 / n, off)); const e = (k + 1) % n; F.push([k * 2, e * 2, k * 2 + 1], [k * 2 + 1, e * 2, e * 2 + 1]); M.push(a, b); } B.put(P, F, { mat: i => M[i], w: wTrunk, far: 1, crease: .6 }); };
  zig(1.285, 1.322, .0165, 'extra', 'under'); wrap(B, T, [[1.322, .0165], [1.338, .0165], [1.341, .008]], { mat: 'extra', far: 1 }); wrap(B, T, [[1.262, .006], [1.264, .0165], [1.285, .0165]], { mat: 'under', far: 1 });
  sleeves(B, { k: .93, end: .455, cuff: 'rib', puff: .012, cuffW: .118, arm: .88, inn: .012 }); B.both(() => limb(B, 'arm', [[.048, .124, .138, -.004], [.050, .131, .145, -.004], [.072, .130, .143, -.003], [.106, .128, .140], [.122, .127, .139], [.124, .118, .130]], { mat: i => i === 3 ? 'under' : i === 2 ? 'extra' : 'under', cut: .25, far: 1 })); hands(B, { k: .92 }); neck(B, .95);
  B.loft([[1.425, .098, .092], [1.445, .112, .106], [1.475, .110, .104], [1.488, .098, .092], [1.482, .076, .072], [1.445, .054, .052]].map(([y, w, d]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.sin(a) * w, y - .016 * Math.cos(a), Math.cos(a) * d - .010]; })), { mat: 'top', w: p => ['chest', 'neck', .45], far: 2 });
  const G = head(B, { jaw: .93, chin: .92, chinW: .92, nose: .82, noseW: .88, brow: .62, lips: 1.35, eye: 1.10, lashes: .30, brows: [.62, .1, .2], smile: .35, ear: .85, top: 15 });
  shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return c < .3 ? 19.4 : c < .7 ? 17.9 : c < 1.1 ? 14.5 : c < 1.5 ? 12.0 : c < 2 ? 9.0 : 5.6; }, off: (a, v) => .9 + .9 * Math.sin(v * 3) + (Math.cos(a) > .5 ? .5 : 0) + .22 * (Math.round(a / TAU * 16) % 2), rows: 4, n: 16 });
  B.both(() => B.loft([[5.6, 17.6, 8.0, .9], [7.4, 14.6, 5.6, 1.1], [8.4, 11.2, 3.2, .8], [8.3, 8.2, 2.6, .25]].map(([x, y, z, r]) => [[r * .4, r], [r, 0], [r * .4, -r], [-r * .6, 0]].map(q => headPt([x + q[0], y, z + q[1]]))), { mat: 'hair', w: 'head', far: 1, cap1: true }));    // loose strands in front of the ear
  B.loft([[-11.2, 2.4], [-12.3, 4.3], [-14.6, 5.2], [-16.8, 4.4], [-18.0, 2.0]].map(([z, r], j) => Array.from({ length: 8 }, (_, i) => { const a = (i + j * .5) / 8 * TAU; return headPt([Math.cos(a) * r, 14.4 - (z + 11) * .12 + Math.sin(a) * r, z]); })), { mat: 'hair', w: 'head', cap1: true, crease: .5, far: 2 });
  B.flip = false; lock(B, [[.10, 21.6, 1.6], [.55, 20.2, 2.2], [1.05, 16.0, 2.2], [1.45, 12.2, 1.9]], [2.6, 4.2, 4.0, 1.6], .8);
  B.brick(headPt([0, 14.4, -11.6]), [.075, .026, .02], I3, { mat: 'extra', w: 'head', far: 0 });
  // the satchel
  const bag = { w: ['hips', 'legL', .25] && (() => ['hips', 'legL', .22]) }, m = frameOf([1, .05, .12]); B.brick([.226, .835, -.075], [.240, .185, .076], m, { ...bag, mat: 'strap', bevel: .014, far: 2 }); B.brick([.255, .873, -.072], [.252, .112, .038], m, { ...bag, mat: 'strap', bevel: .010, far: 1, tone: .85, top: [1, 1] }); for (const z of [-.135, -.010]) B.brick([.270 - z * .1, .825, z], [.030, .075, .012], m, { ...bag, mat: 'metal', far: 0, noBack: true });
  B.brick([.212, .935, -.07], [.10, .055, .010], frameOf([1, 0, .3]), { ...bag, mat: 'under', far: 0 });    // school papers
  sling(B, T, -1, [[1.41, -.082], [1.33, -.045], [1.24, .012], [1.15, .062], [1.06, .108], [1.0, .140]], [[1.41, -.085], [1.32, -.05], [1.20, .02], [1.08, .09], [1.0, .14]], [[1.0, .034], [1.10, .026], [1.40, .016]], .042, {}, [{ p: [.215, .925, .030], n: [.9, 0, .4] }]);
  return { B, height: 1.76, looks: [
    { skin: '#E0B08C', top: '#7F7768', under: 'BONE', extra: 'DENIM', legs: '#3B4654', hair: '#4A3626', shoes: '#4A3324', strap: '#6E4A2E', eyes: '#4F6B70' },
    { skin: '#8B5A3C', top: '#5B6672', under: '#D9CDB0', extra: '#2F3B47', legs: '#4B463A', hair: '#1E1613', shoes: '#33261D', strap: '#7A5434', eyes: '#3A2417' },
    { skin: '#D09C76', top: '#6A6E4C', under: '#DCCFAE', extra: '#4A3A2C', legs: '#33414F', hair: '#94805C', shoes: '#4E3A2A', strap: '#55392A', eyes: '#5E6B45' },
    { skin: '#E3B795', top: '#8A8378', under: '#3F4B57', extra: 'BONE', legs: '#4C4438', hair: '#8E8A82', shoes: '#2E2620', strap: '#6E4A2E', eyes: '#52666E' },
    { skin: '#6E452E', top: '#A39A84', under: '#5B4230', extra: '#3F5872', legs: '#2F3A46', hair: '#17110F', shoes: '#4A3324', strap: '#4E3524', eyes: '#2E1C12' },
    { skin: '#C08A66', top: '#4A5E72', under: '#E0D4B8', extra: '#6B4A34', legs: '#57503F', hair: '#2B1C15', shoes: '#33261D', strap: '#805838', eyes: '#4A2E1C' },
    { skin: '#DDA984', top: '#625746', under: '#D9CDB0', extra: '#47502F', legs: '#38444F', hair: '#5C4633', shoes: '#4A3324', strap: '#57402E', eyes: '#5B7276' },
    { skin: '#A8744F', top: '#5F6A66', under: '#CFC4A6', extra: '#5A4030', legs: '#443F36', hair: '#3A2A20', shoes: '#2E2620', strap: '#6E4A2E', eyes: '#3F2A1A' }] };
};

// b: he has worked outside all his life. Donkey jacket with leather shoulders, flat cap, white moustache
PEOPLE.person_b = () => {
  const B = sculpture(), T = { keys: MAN, belly: .028 }; trousers(B, { k: 1.02 }); boots(B, { laces: 'strap', toe: 'dark' });
  shirtFront(B, T, [[.99, .004], [1.08, .004], [1.18, .004], [1.30, -.002], [1.365, -.008], [1.41, -.010], [1.445, -.004], [1.470, 0]], 2, { mat: 'under', far: 1 }); belt(B, T, .985, .040, .008, { mat: 'strap' });
  const gap = y => .040 + .030 * soft(1.15, .80, y) + .020 * soft(1.30, 1.44, y); jacket(B, T, [[.790, .050], [.86, .046], [.95, .034], [1.05, .026], [1.18, .022], [1.30, .018], [1.365, .016], [1.41, .014], [1.447, .010]], { mat: 'top', gap });
  jacket(B, T, [[1.262, .031], [1.31, .030], [1.365, .027], [1.41, .024], [1.45, .018]], { mat: 'extra', gap: y => gap(y) + .003, far: 2, w: wTrunk });
  sleeves(B, { k: 1.06, end: .515, cuffMat: 'extra', cuffW: .122 }); limb(B, 'arm', [[-.040, .064, .095, -.034], [-.020, .118, .140, -.021], [.028, .156, .170, -.003], [.052, .154, .168, 0], [.052, .13, .14]], { mat: 'extra', far: 1 }); hands(B, { k: 1.02 }); neck(B, 1);
  collar(B, { from: .55, h: .066, fall: .030, r: .086, drop: .045, wide: .30, o: { mat: 'top' } }); B.strap([1.43, 1.35, 1.24, 1.13, 1.085].map((y, i) => onTrunk(T, y, 0, [.004, .002, .008, .010, .010][i])), [.026, .032, .042, .054, .010], .008, { mat: 'extra2', w: wTrunk, far: 1 }); flat(B, T, [[.020, 1.440], [-.020, 1.440], [-.013, 1.405], [.013, 1.405]], .010, .010, { mat: 'extra2', far: 0 });
  B.both(() => flat(B, T, [[.006, 1.450], [.052, 1.448], [.060, 1.408], [.030, 1.392]], .004, .010, { mat: 'under', far: 0 }));
  B.both(s => { pocket(B, T, .885, .115, [.135, .145], { mat: 'top', off: .046, flap: 'top', d: .022 }); }); for (const y of [1.0, 1.10, 1.20]) button(B, T, y, .062, .028, { mat: 'dark' });
  const G = head(B, { jaw: 1.02, chin: 1.0, nose: 1.22, noseW: 1.15, noseL: .3, brow: 1.45, age: 1, hollow: .4, eye: .98, lid: .84, brows: [1.25, .1, -.2], smile: .3, ear: 1.16, lips: .8, cheek: 1.15, top: 14 });
  moustache(B, 1.25, .5);
  shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return c < 1.05 ? 17.5 : c < 1.6 ? 10.8 : c < 2.1 ? 8.8 : 6.2; }, off: (a, v) => .1 + .8 * soft(0, .35, v), rows: 3, under: true, top: 19, n: 16, o: { cap1: false, far: 1 } });
  // flat cap: low in front, full at the back, a short stiff peak
  const F = a => Math.cos(a), n = 16; B.loft([hatRing(n, () => 16.9, () => .5), hatRing(n, () => 17.0, () => 1.1), hatRing(n, a => 18.6 - .4 * F(a), a => 1.3 + .3 * F(a)), hatRing(n, a => 20.9 - 1.5 * F(a), a => 2.5 - .3 * F(a), 1, a => .4 + .9 * F(a)), hatRing(n, a => 23.2 - 1.9 * F(a), a => .9, 1, a => .5 + 1.2 * F(a)), hatRing(n, a => 24.6 - 1.3 * F(a), () => -1.5, .62, () => .8)], { mat: 'extra2', w: 'head', cap1: true, crease: .7 });
  { const A = [-1.0, -.6, -.2, .2, .6, 1.0], e = (k, y, d) => A.map(a => { const p = skullPt(a, 17, 1.0 + k * Math.cos(a * 1.35)); return headPt([p[0], y - d * Math.cos(a) * k, p[2]]); }); B.loft([e(0, 17.5, 0), e(4.6, 17.7, .46), e(4.7, 17.1, .48), e(0, 16.7, 0)], { mat: i => i ? 'dark' : 'extra2', w: 'head', open: true, cap0: false }); }
  return { B, height: 1.80, looks: [
    { skin: '#DDA984', top: '#2F3A44', extra: '#24262A', under: '#D9CDB0', extra2: '#6B5D4C', legs: '#5A4E3E', hair: '#C9C2B2', shoes: '#3A2A20', strap: '#4A3324', eyes: '#5B7276' },
    { skin: '#8B5A3C', top: '#3A3F42', extra: '#26221F', under: '#C9BC9C', extra2: '#4B4A40', legs: '#3C4650', hair: '#A8A296', shoes: '#2E2620', strap: '#4A3324', eyes: '#3A2417' },
    { skin: '#E0B08C', top: '#4A4F3C', extra: '#2E2A22', under: '#B9C0BC', extra2: '#5C5140', legs: '#4C463C', hair: '#8C867A', shoes: '#4A3324', strap: '#33261D', eyes: '#52666E' },
    { skin: '#C08A66', top: '#55493C', extra: '#33291F', under: '#D9CDB0', extra2: '#39434C', legs: '#3B4048', hair: '#6E665A', shoes: '#33261D', strap: '#4A3324', eyes: '#4A2E1C' },
    { skin: '#6E452E', top: '#34454F', extra: '#1F2226', under: '#CFC4A6', extra2: '#655643', legs: '#524A3C', hair: '#B9B3A6', shoes: '#2E2620', strap: '#5A4030', eyes: '#2E1C12' },
    { skin: '#E3B795', top: '#3E4A58', extra: '#2A2C30', under: '#A9B2B0', extra2: '#51543C', legs: '#5F5647', hair: '#D3CCBC', shoes: '#3A2A20', strap: '#4A3324', eyes: '#4F6B70' },
    { skin: '#D09C76', top: '#2C3238', extra: '#3B2C20', under: '#C2B797', extra2: '#7A6A58', legs: '#46503F', hair: '#9A8F7E', shoes: '#33261D', strap: '#33261D', eyes: '#5E6B45' },
    { skin: '#A8744F', top: '#5A5648', extra: '#2B2823', under: '#D9CDB0', extra2: '#2F3B47', legs: '#38404A', hair: '#77706A', shoes: '#3A2A20', strap: '#4A3324', eyes: '#3F2A1A' }] };
};

// the mechanic: she kept the pumps of the post running. Boiler suit with everything rolled up, a peaked cap over a knot of hair
PEOPLE.role_mechanic = () => {
  const B = sculpture(), T = { keys: WOMAN.map(q => [q[0], q[1] * .98, q[2] * .98, q[3] || 0, q[4] || 0]), bust: .016 }; trousers(B, { k: .98, mat: 'top', roll: true, end: .665, hip: .335 }); boots(B, { k: .98, top: .625, laces: 'under', band: 'under', toe: 'metal' });
  wrap(B, T, [[.95, .006], [1.01, .010], [1.03, .010], [1.06, .024], [1.12, .022], [1.20, .012], [1.28, .010], [1.345, .010], [1.395, .008], [1.435, .006], [1.455, .004]], { mat: 'top' }); belt(B, T, 1.012, .040, .012, { mat: 'top', tone: .82 }, 'metal');
  flat(B, T, [[.056, 1.462], [-.056, 1.462], [-.034, 1.385], [0, 1.325], [.034, 1.385]], .013, .005, { mat: 'under', far: 2 }); B.both(() => flat(B, T, [[.040, 1.462], [.096, 1.440], [.100, 1.385], [.066, 1.372], [.006, 1.290], [.030, 1.385]], .017, .012, { mat: 'top', far: 1 }));
  collar(B, { from: 1.15, h: .036, fall: .052, r: .078, drop: .0, wide: .3 }); B.strap([1.29, 1.22, 1.14, 1.045].map(y => onTrunk(T, y, 0, .016)), .030, .009, { mat: 'top', w: wTrunk, far: 0, tone: .84 });
  pocket(B, T, 1.265, .085, [.088, .082], { mat: 'top', off: .010, d: .016, flap: 'top' }); pocket(B, T, 1.265, -.085, [.088, .082], { mat: 'top', off: .010, d: .016 }); flat(B, T, [[-.054, 1.318], [-.114, 1.318], [-.114, 1.342], [-.054, 1.342]], .020, .006, { mat: 'under', far: 0 });
  for (const [x, y, r] of [[.075, 1.325, .05], [.100, 1.318, -.12]]) { const q = onTrunk(T, 1.32, uFront(T, 1.32, x), .020); B.brick([x, y, q.p[2]], [.016, .070, .012], euler([-.15, 0, r]), { mat: x > .08 ? 'metal' : 'spare', w: 'chest', far: 0 }); }
  B.both(() => B.brick([.174, .900, .004], [.125, .125, .022], frameOf([1, .06, .06]), { mat: 'top', w: () => ['hips', 'legL', .35], bevel: .006, far: 1, tone: .92, noBack: true }));
  sleeves(B, { k: .94, end: .245, cuff: 'roll', arm: .92, inn: .012 }); hands(B, { k: .95 }); neck(B, .94);
  // the rag in the back pocket
  B.strap([[.955, .098, -.100], [.90, .104, -.110], [.83, .108, -.112], [.77, .102, -.104]].map(([y, x, z], i) => ({ p: [-x, y, z], n: norm([-.25, 0, -1]) })), [.040, .062, .078, .054], [.012, .018, .014, .008], { mat: 'extra', w: p => ['hips', 'legR', lerp(.1, .75, soft(.94, .80, p[1]))], back: true, far: 1 });
  const G = head(B, { jaw: .94, chin: .95, chinW: .9, nose: .84, noseW: 1.18, brow: .60, lips: 1.7, eye: 1.13, lashes: .28, brows: [.72, .15, .1], smile: .45, cheek: 1.2, ear: .85, top: 15 });
  shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return c < .7 ? 18.6 : c < 1.1 ? 15.0 : c < 1.5 ? 12.4 : c < 2 ? 9.0 : 6.0; }, off: () => .55, rows: 2, top: 20, n: 16, o: { cap1: false, far: 1 } });
  peakCap(B, 'extra2', { y: 17.2 }); knot(B, 10.5, 4.8);
  return { B, height: 1.78, looks: [
    { skin: '#8B5A3C', top: '#3F5872', under: 'BONE', extra: '#9A7B58', extra2: '#8A7458', hair: '#1B1412', shoes: '#3A2A20', eyes: '#3A2417' },
    { skin: '#6E452E', top: '#6A6C50', under: '#D9CDB0', extra: '#8A8F8C', extra2: '#3F5872', hair: '#120E0D', shoes: '#33261D', eyes: '#2E1C12' },
    { skin: '#A8744F', top: '#7D7466', under: '#4A5560', extra: '#C2B797', extra2: '#5C4E40', hair: '#2A1A14', shoes: '#4A3324', eyes: '#4A2E1C' },
    { skin: '#E0B08C', top: '#4B5A62', under: '#E0D4B8', extra: '#8A6240', extra2: '#6A6E4C', hair: '#574636', shoes: '#3A2A20', eyes: '#4F6B70' },
    { skin: '#C08A66', top: '#5B5F3E', under: '#CFC4A6', extra: '#3F5872', extra2: '#B9AE92', hair: '#241814', shoes: '#2E2620', eyes: '#4A2E1C' },
    { skin: '#7A4C33', top: '#8C8778', under: '#3F4B57', extra: '#6E5140', extra2: '#2F3B47', hair: '#17110F', shoes: '#4A3324', eyes: '#2E1C12' },
    { skin: '#D09C76', top: '#34454F', under: '#D9CDB0', extra: '#B08A63', extra2: '#75634C', hair: '#453222', shoes: '#33261D', eyes: '#5E6B45' },
    { skin: '#965F40', top: '#5F5140', under: '#D3C7A8', extra: '#9A9787', extra2: '#4F5E50', hair: '#1E1613', shoes: '#2E2620', eyes: '#3A2417' }].map(l => ({ ...l, legs: l.top })) };
};

// d: a nurse on the night bus when it happened. Big parka with a fur hood, a long scarf somebody made for her, wellingtons
PEOPLE.person_d = () => {
  const B = sculpture(), T = { keys: WOMAN, bust: .012 }; trousers(B, { k: .96, end: .565 }); boots(B, { k: 1.0, top: .500, toe: 'shoes' }); limbBoot(B, .50);
  wrap(B, T, [[.700, .030], [.692, .056], [.76, .056], [.88, .054], [.985, .040], [1.015, .034], [1.035, .046], [1.10, .052], [1.20, .044], [1.29, .036], [1.355, .030], [1.40, .026], [1.445, .020]], { mat: 'top', w: wCoat }); lining(B, T, .700, .92, .030, { mat: 'top' }); belt(B, T, 1.022, .022, .040, { mat: 'strap' }, null);
  B.strap([1.38, 1.25, 1.13, 1.035, 1.01, .90, .78, .70].map((y, i) => onTrunk(T, y, .30, [.034, .044, .054, .048, .042, .056, .060, .060][i])), .056, .012, { mat: 'top', w: wCoat, far: 1, tone: .86 }); for (const y of [1.17, 1.09, .95, .86, .77]) button(B, T, y, .024, y < 1.05 && y > .9 ? .060 : .066, { mat: 'bone', tone: .8 });
  B.both(() => pocket(B, T, .855, .120, [.145, .155], { mat: 'top', off: .055, d: .026, flap: 'top' })); B.both(() => pocket(B, T, 1.225, .095, [.095, .085], { mat: 'top', off: .038, d: .018, flap: 'top' }));
  sleeves(B, { k: 1.10, end: .505, puff: .014, cuffW: .118, inn: .012 }); hands(B, { k: .93 }); neck(B, .9);
  // the hood lies on the back, with a rim of fur
  { const n = 9, R = [[], [], [], []], A = .62; for (let i = 0; i < n; i++) { const a = lerp(A, TAU - A, i / (n - 1)), s = Math.sin(a), c = Math.cos(a), back = Math.max(0, -c); R[0].push([s * .088, 1.455 - .02 * Math.max(0, c), c * .080 - .02]); R[1].push([s * .128, 1.478 + .035 * back, c * .112 - .03 - .02 * back]); R[2].push([s * .165, 1.43 + .015 * back, c * .125 - .04 - .055 * back]); R[3].push([s * .130, 1.37 - .115 * back, c * .095 - .045 - .045 * back]); } B.loft(R, { mat: 'top', open: true, w: 'chest', far: 2 });
    const m = 13; B.loft(Array.from({ length: m }, (_, i) => { const a = lerp(.50, TAU - .50, i / (m - 1)), s = Math.sin(a), c = Math.cos(a), back = Math.max(0, -c), r = .034 + .006 * (i % 2) + .008 * back, q = [s * .137, 1.472 + .045 * back - .018 * Math.max(0, c), c * .122 - .026 - .02 * back]; return Array.from({ length: 6 }, (_, k) => { const b = (k + (i % 2) * .5) / 6 * TAU; return [q[0] + s * Math.cos(b) * r, q[1] + Math.sin(b) * r, q[2] + c * Math.cos(b) * r]; }); }), { mat: 'extra2', w: 'chest', cap0: true, cap1: true, crease: .3, facet: .5, far: 2 }); }
  // the scarf: twice around the neck, one end hangs down
  const wound = (y, r, h, tilt, m2) => { const n = 12; B.loft(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), k = r + .004 * Math.sin(i % n * 2.3); return [[-.018, -h], [.020, -h * .7], [.026, h * .5], [-.004, h]].map(([d, e]) => [s * (k + d), y + e - tilt * c + .006 * Math.sin(i % n * 1.7), c * (k + d) * .96 - .006]); }), { crease: .7, mat: (i) => i % 4 === m2 ? 'under' : 'extra', w: p => ['chest', 'neck', .5 * soft(1.44, 1.52, p[1])], far: 2 }); };
  wound(1.462, .098, .034, .020, 1); wound(1.508, .084, .030, .012, 3);
  { const y = [1.445, 1.37, 1.29, 1.21, 1.13, 1.09, 1.05], L = y.map((v, i) => { const q = onTrunk(T, v, uFront(T, v, .062 + .004 * Math.sin(i * 2)), [.052, .052, .066, .074, .078, .080, .080][i]); return q; }); B.strap(L, [.085, .098, .092, .100, .094, .100, .104], .020, { mat: i => i === 2 || i === 4 ? 'under' : 'extra', w: wTrunk, far: 2 }); const e = L[6].p; for (let i = 0; i < 4; i++) B.brick([e[0] - .036 + i * .024, 1.032, e[2] + .008], [.013, .042, .012], I3, { mat: 'under', w: wTrunk, far: 0, noBack: true, bevel: .003 }); }
  const G = head(B, { jaw: .97, chin: .90, chinW: .95, nose: .95, noseW: .95, noseL: .1, brow: .68, age: .55, lips: 1.15, eye: 1.05, lashes: .24, lid: .93, brows: [.62, .2, .05], smile: .42, cheek: 1.15, ears: false, top: 14 });
  // a bob with a fringe, cut straight
  shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return (c < .55 ? 16.3 : c < .85 ? 14.8 : c < 1.3 ? 4.6 : c < 2 ? 3.6 : 3.0) + .55 * (Math.round(a / TAU * 20) % 2); }, off: (a, v) => { const c = Math.abs(a > Math.PI ? a - TAU : a); return (c < .9 ? .8 : 1.3) + .7 * Math.sin(Math.min(1, v * 1.25) * 3.1) + (c > .9 ? (1 - v) * .8 : .1) + .55 * (Math.round(a / TAU * 20) % 2) * (1 - v * .75); }, rows: 5, n: 20, pow: 1.7, o: { crease: .5, tone: p => .82 + .18 * (Math.round(Math.atan2(p[0], p[2]) / TAU * 20 + 40) % 2) } });
  lock(B, [[.05, 22.4, .9], [.16, 19.5, 1.5], [.24, 15.6, 1.0]], [3.2, 4.6, 3.0], 1.0); lock(B, [[.40, 22.2, .8], [.55, 19.2, 1.5], [.72, 14.0, 1.2]], [3.0, 4.8, 2.6], .9, { tone: .86 }); lock(B, [[.95, 21.5, 1.0], [1.08, 16, 2.0], [1.10, 9.0, 2.2], [1.02, 4.0, 2.0]], [3.0, 4.6, 4.6, 2.2], 1.0);
  return { B, height: 1.78, looks: [
    { skin: '#E0B08C', top: '#5B5F3E', extra2: '#B7A98A', extra: '#7A6A58', under: 'BONE', legs: '#3B4048', hair: '#6A5540', shoes: '#33402F', strap: '#33261D', eyes: '#4F6B70' },
    { skin: '#C08A66', top: '#46586A', extra2: '#A3957A', extra: '#75634C', under: '#D9CDB0', legs: '#4B463A', hair: '#2B1C15', shoes: '#2E3338', strap: '#2A2622', eyes: '#4A2E1C' },
    { skin: '#8B5A3C', top: '#7A6A58', extra2: '#CFC4A6', extra: '#3F5872', under: '#C9BC9C', legs: '#33393F', hair: '#1E1613', shoes: '#3C4634', strap: '#33261D', eyes: '#3A2417' },
    { skin: '#E3B795', top: '#4C5148', extra2: '#8C7F68', extra: '#A39A84', under: '#4A5E72', legs: '#524A3C', hair: '#5C4633', shoes: '#26302C', strap: '#2A2622', eyes: '#5E6B45' },
    { skin: '#D09C76', top: '#6A5D49', extra2: '#C2B797', extra: '#4F5E50', under: '#D9CDB0', legs: '#38404A', hair: '#5A4632', shoes: '#33402F', strap: '#33261D', eyes: '#5B7276' },
    { skin: '#6E452E', top: '#5B6448', extra2: '#B7A98A', extra: '#A29272', under: '#4A4034', legs: '#3B4048', hair: '#17110F', shoes: '#2E3338', strap: '#2A2622', eyes: '#2E1C12' },
    { skin: '#DDA984', top: '#55606A', extra2: '#9A8C70', extra: '#5F5142', under: '#CFC4A6', legs: '#443F36', hair: '#B3A892', shoes: '#26302C', strap: '#33261D', eyes: '#52666E' },
    { skin: '#A8744F', top: '#4F5238', extra2: '#D3C7A8', extra: '#5F6A66', under: '#D9CDB0', legs: '#33393F', hair: '#3A2A20', shoes: '#3C4634', strap: '#33261D', eyes: '#3F2A1A' }] };
};
// the wide shaft of a wellington, worn over the trousers
function limbBoot(B, top) { B.both(() => limb(B, 'leg', [[.80, .108, .122], [.72, .118, .132, 0, -.004], [top + .04, .142, .156, 0, -.006], [top + .012, .148, .162, 0, -.006], [top + .010, .158, .172, 0, -.006], [top - .012, .156, .170, 0, -.006], [top - .008, .118, .130]], { mat: 'shoes', tone: dirt, far: 3 })); }

// e: he ran the pub on the corner. Broad, a big beard, waistcoat, sleeves rolled up, a docker's hat
PEOPLE.person_e = () => {
  const B = sculpture(), T = { keys: [[.70, .43, .30], [.93, .43, .295], [1.02, .435, .305], [1.12, .445, .312], [1.22, .462, .308], [1.31, .475, .290], [1.37, .455, .256, -.005, .006], [1.415, .385, .212, -.014, .022], [1.45, .270, .175, -.014, .016], [1.482, .165, .150]], belly: .032 };
  trousers(B, { k: 1.17, hip: .400, seat: .262, roll: true, end: .75 }); boots(B, { k: 1.08, laces: 'strap', top: .60 });
  wrap(B, T, [[.96, .002], [1.05, -.004], [1.13, -.008], [1.22, -.008], [1.31, -.008], [1.37, -.006], [1.415, -.004], [1.45, 0], [1.480, 0]], { mat: 'under', whole: true }); belt(B, T, .965, .048, .010, { mat: 'strap' });
  const gap = y => y < 1.20 ? .008 + .028 * soft(1.02, .90, y) : lerp(.010, .118, soft(1.18, 1.44, y)); jacket(B, T, [[.905, .024], [.97, .022], [1.05, .018], [1.13, .016], [1.21, .015], [1.30, .014], [1.37, .014], [1.415, .012], [1.448, .010]], { mat: 'top', gap, thin: 0, w: p => p[1] < .95 ? ['hips', null, 0] : wTrunk(p) });
  B.both(() => pocket(B, T, 1.03, .125, [.115, .030], { mat: 'top', off: .018, d: .014, tone: .8 })); pocket(B, T, 1.24, .125, [.085, .026], { mat: 'top', off: .015, d: .012, tone: .8 }); for (const y of [.985, 1.05, 1.115, 1.18]) button(B, T, y, .022, .020, { mat: 'bone', tone: .85 });
  B.strap([[1.055, .025], [1.030, .055], [1.020, .085], [1.035, .115]].map(([y, x]) => onTrunk(T, y, uFront(T, y, x), .022)), .014, .008, { mat: 'metal', w: wTrunk, far: 0 });     // watch chain
  collar(B, { from: .30, h: .040, fall: .062, r: .094, drop: .020, wide: .12, y: 1.470, o: { mat: 'under' } }); B.strap([1.452, 1.38, 1.30, 1.21].map(y => onTrunk(T, y, 0, y > 1.4 ? .002 : -.004)), .034, .008, { mat: 'under', w: wTrunk, far: 0, tone: .88 }); for (const y of [1.41, 1.335, 1.26]) button(B, T, y, .004, .005, { mat: 'dark' });
  B.strap([5.0, 5.55, 6.45, 7.0].map(u => onTrunk(T, 1.065, u, .017)), .034, .008, { mat: 'top', w: wTrunk, far: 0, tone: .78 }); { const q = onTrunk(T, 1.065, 6, .026); B.brick(q.p, [.044, .046, .012], frameOf(q.n), { mat: 'metal', w: 'spine', far: 0, noBack: true, plain: true }); }
  sleeves(B, { k: 1.24, end: .315, cuff: 'roll', mat: 'under', arm: 1.26 }); hands(B, { k: 1.10 }); neck(B, 1.16);
  const G = head(B, { jaw: 1.10, chin: 1.0, nose: 1.12, noseW: 1.28, brow: 1.20, age: .5, eye: 1.04, lid: .95, brows: [1.2, .35, -.1], smile: .35, ear: 1.05, lips: 1.0, cheek: 1.25, top: 14, lipstick: true });
  // the beard: thick under the mouth, thin at the ears
  const TH = [[2.6, 2.7, 2.8, 2.6, 2.2, 1.6, .8, -1], [3.2, 3.2, 3.1, 2.8, 2.4, 1.8, .9, -1], [2.9, 2.9, 2.7, 2.5, 2.2, 1.7, .9, -1], [1.5, 1.5, 1.7, 1.9, 1.8, 1.5, .8, -1], [-1, -1, -1, 1.5, 1.6, 1.3, .7, -1], [-1, -1, -1, 1.4, 1.4, 1.2, .7, -1], [-1, -1, -1, 1.2, 1.1, 1.0, .6, -1], [-1, -1, -1, -1, .5, .7, .6, -1], [-1, -1, -1, -1, -1, .5, .5, -1], [-1, -1, -1, -1, -1, .4, .5, -1]];
  beard(B, G, (r, c) => (TH[r] || [])[c] ?? -1, { drop: (r, c) => r < 3 ? [3.4, 3.4, 1.4][r] * Math.max(0, 1 - c * .21) : 0 }); moustache(B, 1.35, .3);
  const n = 16; shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return c < 1.05 ? 17 : c < 1.6 ? 11 : c < 2.1 ? 8.6 : 5.8; }, off: (a, v) => .1 + .75 * soft(0, .35, v), rows: 3, under: true, top: 19, n, o: { cap1: false, far: 1 } });
  const tilt = a => .9 * Math.cos(a); B.loft([[16.8, .4, 1], [16.6, 1.7, 1], [18.4, 2.0, 1], [20.0, 1.6, 1], [20.1, .9, 1], [22.8, .9, .96], [25.0, -.4, .76], [26.0, -2.2, .40]].map(([y, o, k]) => hatRing(n, a => y + tilt(a) * (y < 21 ? 1 : .5), () => o, k)), { mat: i => i < 4 ? 'extra2' : 'extra2', w: 'head', cap1: true, crease: .8, thin: .8 });
  return { B, height: 1.84, looks: [
    { skin: '#DDA984', top: '#524536', under: '#C9BFA6', legs: '#3B4048', hair: '#5A4634', extra2: '#3F4B57', shoes: '#33261D', strap: '#4A3324', eyes: '#4F6B70' },
    { skin: '#8B5A3C', top: '#3F4A3C', under: '#D9CDB0', legs: '#4B463A', hair: '#1E1613', extra2: '#7A6A58', shoes: '#2E2620', strap: '#6E4A2E', eyes: '#3A2417' },
    { skin: '#E0B08C', top: '#39434C', under: '#8FA0A6', legs: '#524A3C', hair: '#8A7048', extra2: '#6A6E4C', shoes: '#4A3324', strap: '#4A3324', eyes: '#5B7276' },
    { skin: '#C08A66', top: '#7A6A58', under: '#5B6A78', legs: '#33393F', hair: '#2B1C15', extra2: '#2F3438', shoes: '#33261D', strap: '#55392A', eyes: '#4A2E1C' },
    { skin: '#6E452E', top: '#5F4E3E', under: '#CFC4A6', legs: '#38404A', hair: '#17110F', extra2: '#8C8778', shoes: '#2E2620', strap: '#4A3324', eyes: '#2E1C12' },
    { skin: '#E3B795', top: '#4C5148', under: '#B9AE92', legs: '#443F36', hair: '#A39A8A', extra2: '#51473B', shoes: '#3A2A20', strap: '#33261D', eyes: '#52666E' },
    { skin: '#D09C76', top: '#2F3B47', under: '#A99C80', legs: '#57503F', hair: '#4A3222', extra2: '#75634C', shoes: '#33261D', strap: '#6E4A2E', eyes: '#5E6B45' },
    { skin: '#A8744F', top: '#55493C', under: '#9AA5A2', legs: '#3B4654', hair: '#3A2A20', extra2: '#4B5A40', shoes: '#2E2620', strap: '#4A3324', eyes: '#3F2A1A' }] };
};

// the soldier: twenty years in the army, then a postman. Field jacket, webbing with pouches, beret, high boots
PEOPLE.role_soldier = () => {
  const B = sculpture(), T = { keys: MAN }; trousers(B, { k: 1.0, end: .600, roll: true }); boots(B, { top: .560, laces: 'strap', toe: 'shoes' }); B.both(() => limb(B, 'leg', [[.80, .100, .112], [.70, .112, .126, 0, -.004], [.585, .122, .136, 0, -.006], [.56, .122, .136, 0, -.006], [.565, .10, .11]], { mat: i => i ? 'shoes' : 'shoes', tone: dirt, far: 3 }));
  wrap(B, T, [[.800, .010], [.795, .036], [.88, .032], [.96, .022], [1.00, .014], [1.04, .020], [1.12, .020], [1.21, .014], [1.30, .012], [1.365, .012], [1.41, .010], [1.447, .008]], { mat: 'top', w: wCoat }); lining(B, T, .800, .93, .010, { mat: 'top' });
  B.strap([1.40, 1.30, 1.18, 1.05].map(y => onTrunk(T, y, .22, .022)), .046, .010, { mat: 'top', w: wTrunk, far: 0, tone: .85 }); B.strap([.96, .88, .80].map((y, i) => onTrunk(T, y, .22, [.026, .036, .040][i])), .046, .010, { mat: 'top', w: wCoat, far: 0, tone: .85 });
  collar(B, { from: .34, h: .034, fall: .058, r: .080, drop: .034, wide: .45 }); flat(B, T, [[.030, 1.448], [-.030, 1.448], [0, 1.395]], .010, .004, { mat: 'under', far: 0 });
  B.both(() => { pocket(B, T, 1.245, .100, [.105, .105], { mat: 'top', off: .014, d: .020, flap: 'top' }); pocket(B, T, .875, .118, [.125, .125], { mat: 'top', off: .033, d: .022, flap: 'top' }); });
  sleeves(B, { k: 1.03, end: .510, cuffW: .112 }); hands(B, { k: 1.02 }); neck(B, 1.04);
  B.both(() => B.strap([[.090, 1.434, 0], [.145, 1.412, 0], [.205, 1.391, 0]].map(([x, y, z]) => ({ p: [x, y - .002, z - .006], n: norm([.35, 1, 0]) })), [.036, .046, .050], .010, { mat: 'top', w: p => ['chest', 'armL', .3], far: 0, tone: .86 }));
  // webbing
  belt(B, T, 1.000, .058, .022, { mat: 'extra', far: 2 }); for (const s of [1, -1]) sling(B, T, s, [[1.41, s * .116], [1.33, s * .114], [1.22, s * .112], [1.12, s * .108], [1.02, s * .102]], [[1.41, s * .108], [1.32, s * .092], [1.20, s * .050], [1.10, s * .02], [1.03, s * .055]], [[1.04, .032], [1.20, .044], [1.30, .044], [1.36, .022], [1.45, .016]], .038, { mat: 'extra', sx: .116, farBack: [[1.03, .030], [1.12, .022], [1.45, .016]] });
  B.both(s => { for (const u of [1.55, 2.25]) { const q = onTrunk(T, 1.0, u, .030), m = frameOf(q.n); B.brick(add(q.p, mul(q.n, .022)), [.078, .110, .050], m, { mat: 'extra', w: 'hips', noBack: true, far: 2, bevel: .012 }); B.brick(add(add(q.p, mul(q.n, .030)), [0, .036, 0]), [.084, .046, .048], m, { mat: 'extra', w: 'hips', noBack: true, far: 0, tone: .82, bevel: .005, plain: true }); } });
  { const q = onTrunk(T, .985, 7.6, .03), m = frameOf(q.n); B.loft([[-.080, .080, .056], [-.060, .100, .072], [.030, .100, .072], [.058, .040, .040], [.085, .036, .036]].map(([y, w, d]) => oct(w, d).map(p => add(add(q.p, mul(q.n, .035)), rot(m, [p[0], y, p[1]])))), { mat: i => i < 3 ? 'extra' : 'dark', w: 'hips', cap0: true, cap1: true, far: 1 }); const r = onTrunk(T, 1.0, 5.6, .03); B.brick(add(r.p, mul(r.n, .028)), [.19, .115, .060], frameOf(r.n), { mat: 'extra', w: 'hips', far: 2, bevel: .018 }); }
  const G = head(B, { jaw: 1.08, chin: 1.12, chinW: 1.1, nose: 1.05, noseW: 1.0, brow: 1.15, age: .6, hollow: .35, eye: .98, lid: .88, brows: [1.0, -.1, .1], smile: .28, mouthW: .86, stubble: true, lipstick: false, ear: 1.0, lips: .95, cheek: 1.1, top: 14 });
  shell(B, { edge: a => { const c = Math.abs(a > Math.PI ? a - TAU : a); return c < 1.0 ? 18 : c < 1.6 ? 11.6 : c < 2.1 ? 9.4 : 7.4; }, off: (a, v) => .05 + .6 * soft(0, .35, v), rows: 3, under: true, top: 19.5, n: 16, o: { cap1: false, far: 1 } });
  // beret: a leather band, the cloth pulled down over his right ear
  { const n = 16, r = a => Math.max(0, -Math.sin(a)), l = a => Math.max(0, Math.sin(a)), F = a => Math.cos(a); B.loft([hatRing(n, () => 16.7, () => .4), hatRing(n, () => 16.5, () => 1.0), hatRing(n, () => 18.2, () => 1.05)], { mat: 'strap', w: 'head', far: 1 }); B.loft([hatRing(n, () => 18.0, () => .8), hatRing(n, a => 19.3 - 1.4 * r(a), a => 1.7 + 2.6 * r(a)), hatRing(n, a => 21.4 - 2.6 * r(a) + 1.0 * l(a), a => 1.9 + 3.3 * r(a)), hatRing(n, a => 23.6 - 3.0 * r(a) + .6 * l(a) + .6 * F(a), a => .3 + 2.2 * r(a)), hatRing(n, a => 24.4 - 1.6 * r(a), () => -1.2, .55)], { mat: 'extra2', w: 'head', cap1: true, crease: .75 }); B.brick(headPt([4.0, 20.6, 10.6]), [.030, .036, .012], frameOf([.38, .1, 1]), { mat: 'metal', w: 'head', far: 0 }); }
  return { B, height: 1.81, stubble: true, looks: [
    { skin: '#D09C76', top: '#5B5F3E', extra: '#A3957A', under: '#7A6A58', legs: '#4B4F3A', hair: '#5A5048', extra2: '#2A3A34', shoes: '#241F1C', strap: '#33261D', eyes: '#5B7276' },
    { skin: '#8B5A3C', top: '#6E6A50', extra: '#4F5238', under: '#C9BC9C', legs: '#5B5644', hair: '#1E1613', extra2: '#39434C', shoes: '#33261D', strap: '#2A2622', eyes: '#3A2417' },
    { skin: '#E0B08C', top: '#4C5148', extra: '#8C7F60', under: '#A9A18C', legs: '#3F453C', hair: '#8E8A82', extra2: '#453D33', shoes: '#241F1C', strap: '#33261D', eyes: '#4F6B70' },
    { skin: '#6E452E', top: '#5B5F3E', extra: '#B0A07E', under: '#D9CDB0', legs: '#4A4438', hair: '#17110F', extra2: '#5B5F3E', shoes: '#2A2622', strap: '#2A2622', eyes: '#2E1C12' },
    { skin: '#C08A66', top: '#7D7258', extra: '#5B5F3E', under: '#5B6672', legs: '#544C3A', hair: '#2B1C15', extra2: '#33402F', shoes: '#33261D', strap: '#33261D', eyes: '#4A2E1C' },
    { skin: '#E3B795', top: '#50604E', extra: '#9A8C6C', under: '#CFC4A6', legs: '#434A40', hair: '#94805C', extra2: '#2F3B47', shoes: '#241F1C', strap: '#2A2622', eyes: '#52666E' },
    { skin: '#A8744F', top: '#46543C', extra: '#A3957A', under: '#7A6A58', legs: '#5A5240', hair: '#3A2A20', extra2: '#504638', shoes: '#33261D', strap: '#33261D', eyes: '#3F2A1A' },
    { skin: '#DDA984', top: '#665F4A', extra: '#6A6E4C', under: '#B9AE92', legs: '#3F453C', hair: '#6E5236', extra2: '#24303A', shoes: '#241F1C', strap: '#2A2622', eyes: '#5E6B45' }] };
};


// the farmer: a wide straw hat, a waistcoat over a collarless shirt, a neckerchief, wellingtons
PEOPLE.role_farmer = () => {
  const B = sculpture(), T = { keys: LEAN, belly: .018 }; trousers(B, { k: 1.0, end: .565 }); boots(B, { k: 1.03, top: .500 }); limbBoot(B, .49);
  wrap(B, T, [[.96, .004], [1.05, .006], [1.13, .004], [1.22, 0], [1.31, -.002], [1.365, -.002], [1.41, 0], [1.45, .002], [1.475, .002]], { mat: 'under', whole: true }); belt(B, T, .985, .044, .010, { mat: 'strap' });
  const gap = y => y < 1.20 ? .010 + .026 * soft(1.02, .90, y) : lerp(.012, .100, soft(1.18, 1.42, y)); jacket(B, T, [[.900, .026], [.97, .022], [1.05, .022], [1.13, .020], [1.21, .018], [1.30, .016], [1.365, .014], [1.41, .012], [1.445, .010]], { mat: 'top', gap, thin: 0, w: p => p[1] < .95 ? ['hips', null, 0] : wTrunk(p) });
  B.both(() => pocket(B, T, 1.03, .115, [.115, .10], { mat: 'top', off: .020, d: .016, flap: 'top' })); for (const y of [.985, 1.05, 1.115, 1.18]) button(B, T, y, .024, .024, { mat: 'bone', tone: .85 }); B.brick([.108, 1.265, trunkPt(T, 1.265, 1)[2] + .012], [.075, .050, .012], frameOf([.2, 0, 1]), { mat: 'bone', w: 'chest', far: 0, noBack: true });
  sleeves(B, { k: 1.02, end: .300, cuff: 'roll', mat: 'under' }); hands(B, { k: 1.06 }); neck(B, 1.0); kerchief(B, 'extra');
  // seed bag at the hip
  { const m = frameOf([1, .05, .1]), w = () => ['hips', 'legL', .22]; B.brick([.222, .835, -.02], [.215, .190, .080], m, { w, mat: 'extra2', bevel: .020, far: 2 }); B.brick([.232, .918, -.02], [.18, .035, .070], m, { w, mat: 'extra2', bevel: .010, far: 1, tone: .8 }); } sling(B, T, -1, [[1.41, -.085], [1.33, -.045], [1.24, .012], [1.15, .062], [1.06, .108], [1.0, .140]], [[1.41, -.085], [1.32, -.05], [1.20, .02], [1.08, .09], [1.0, .14]], [[1.0, .030], [1.10, .028], [1.40, .020]], .034, {}, [{ p: [.200, .925, .040], n: [.9, 0, .4] }]);
  head(B, { jaw: 1.0, chin: 1.08, nose: 1.18, noseW: 1.08, noseL: .3, brow: 1.35, age: .9, hollow: .35, eye: .98, lid: .85, brows: [1.1, 0, -.1], smile: .45, ear: 1.15, lips: .85, cheek: 1.2, top: 14, stubble: true }); underHat(B);
  const n = 16, dip = a => .9 * Math.cos(a * 2) - .5 * Math.cos(a); B.loft([oval(n, 17.2, 8.9, 10.6, 11.6), oval(n, a => 16.6 + dip(a), 17.2, 19.4, 19.0), oval(n, a => 17.3 + dip(a), 17.4, 19.6, 19.2), oval(n, 18.5, 9.8, 11.4, 12.4), oval(n, 23.6, 8.8, 10.2, 11.2), oval(n, 25.6, 6.4, 7.6, 8.4)], { mat: 'spare', tone: p => 1.0, ...HD, cap1: true, crease: .7 }); B.loft([oval(n, 18.4, 10.2, 11.8, 12.8), oval(n, 20.4, 9.9, 11.4, 12.4)], { mat: 'strap', ...HD, far: 1 });
  return { B, height: 1.82, stubble: true, looks: looksFrom(8, 0, { top: ['#4C4A38', '#5A4A38', '#3F4B4A', '#6A5D49'], under: ['#CFC4A6', '#8FA0A6', '#B9AE92', '#D9CDB0', '#7F8E8C'], legs: ['#4B463A', '#3C4650', '#57503F'], extra: ['#3F5872', '#6A6E4C', '#7A5A40', '#4F7C84'], extra2: ['#9A8C6C', '#8C7F60'], shoes: ['#33402F', '#2E3338', '#3C4634'], strap: '#4A3324', spare: ['#C2A56C', '#B79A66', '#CDB27C'] }, .30) };
};

// the carpenter: leather apron, belt full of tools, a pencil behind the ear
PEOPLE.role_carpenter = () => {
  const B = sculpture(), T = { keys: MAN.map(q => [q[0], q[1] * 1.05, q[2] * 1.03, q[3] || 0, q[4] || 0]) }; trousers(B, { k: 1.06, roll: true, end: .745 }); boots(B, { k: 1.05, laces: 'bone', top: .60, toe: 'strap' });
  wrap(B, T, [[.955, .006], [1.04, .014], [1.12, .012], [1.21, .006], [1.30, .004], [1.365, .004], [1.41, .004], [1.45, .004], [1.475, .002]], { mat: (i, k) => (k % 3 === 1 ? 'extra' : 'top') });
  collar(B, { from: .40, h: .036, fall: .058, r: .084, drop: .026, wide: .35 }); flat(B, T, [[.026, 1.452], [-.026, 1.452], [0, 1.400]], .008, .004, { mat: 'under', far: 0 });
  const A = [[1.375, .85, .020], [1.30, 1.05, .022], [1.20, 1.45, .026], [1.10, 2.15, .030], [1.00, 2.35, .032], [.90, 2.35, .042], [.78, 2.25, .054], [.665, 2.15, .060]]; B.loft(A.map(([y, u, d]) => [-u, -u * .55, 0, u * .55, u].map(k => trunkPt(T, y, k, d))), { mat: 'extra2', open: true, w: wCoat, out: [0, 0, 1], whole: true, far: 3 }); B.loft(A.map(([y, u, d]) => [-u, -u * .55, 0, u * .55, u].map(k => trunkPt(T, y, k, d - .006))), { mat: 'extra2', open: true, w: wCoat, out: [0, 0, -1], tone: .6, far: 0 });
  pocket(B, T, 1.255, 0, [.150, .085], { mat: 'extra2', off: .026, d: .014, tone: .84, u: 0 }); for (const [x, m, h] of [[-.04, 'spare', .06], [.0, 'metal', .05], [.045, 'bone', .055]]) B.brick([x, 1.305, trunkPt(T, 1.30, 0)[2] + .036], [.016, h, .014], I3, { mat: m, w: 'chest', far: 0 });
  for (const s of [1, -1]) sling(B, T, s, [[1.41, s * .095], [1.375, s * .080]], [[1.41, s * .10], [1.30, s * .050], [1.20, s * .0], [1.10, -s * .06], [1.02, -s * .12]], [[1.0, .020], [1.45, .014]], .034, { mat: 'extra2', tone: .8, sx: .108 });
  toolBelt(B, T, 1.005, .036); sleeves(B, { k: 1.08, end: .290, cuff: 'roll', arm: 1.10 }); hands(B, { k: 1.08 }); neck(B, 1.08);
  const G = head(B, { jaw: 1.06, chin: 1.05, nose: 1.05, noseW: 1.2, brow: 1.15, age: .25, eye: 1.02, lid: .95, brows: [1.15, .2, 0], smile: .4, ear: 1.0, lips: 1.05, cheek: 1.1, top: 15 }); cropped(B, 1.1);
  const TH = [[1.0, 1.0, 1.0, .9, .8, .6, .4, -1], [1.3, 1.3, 1.2, 1.1, .9, .7, .4, -1], [1.2, 1.2, 1.1, 1.0, .9, .7, .4, -1], [.7, .7, .8, .9, .8, .7, .4, -1], [-1, -1, -1, .7, .7, .6, .4, -1], [-1, -1, -1, .6, .6, .5, .4, -1], [-1, -1, -1, .5, .5, .5, .4, -1], [-1, -1, -1, -1, -1, .4, .4, -1], [-1, -1, -1, -1, -1, .4, .4, -1]]; beard(B, G, (r, c) => (TH[r] || [])[c] ?? -1); moustache(B, .8, .1);
  B.strap([[8.3, 14.2, 6.6], [9.0, 14.8, 0], [9.1, 15.4, -5]].map(q => ({ p: headPt(q), n: [1, .2, 0] })), .012, .010, { mat: 'spare', ...HD, far: 0, back: true });
  return { B, height: 1.82, looks: looksFrom(8, 1, { top: ['#6B5B48', '#4A5E72', '#5B5F3E', '#7F7768'], extra: ['#574A3A', '#3F5062', '#4C5036', '#6C6558'], under: ['#D9CDB0', '#B9AE92'], legs: ['#3F4B57', '#4B463A', '#38404A'], extra2: ['#6E563F', '#5C4736', '#7A6348'], strap: ['#4A3324', '#3E2C20'], shoes: ['#4A3324', '#33261D'], spare: '#B08A63' }) };
};

// the scout: an anorak with the hood on her back, a knitted hat, field glasses, a small pack
PEOPLE.role_scout = () => {
  const B = sculpture(), T = { keys: WOMAN, bust: .014 }; trousers(B, { k: .95, end: .655, roll: true, rollMat: 'under' }); boots(B, { k: .98, top: .625, laces: 'bone', band: 'under' });
  wrap(B, T, [[.835, .016], [.830, .036], [.90, .034], [.985, .026], [1.005, .022], [1.03, .030], [1.10, .038], [1.20, .030], [1.29, .024], [1.35, .020], [1.40, .018], [1.44, .014]], { mat: i => i > 7 ? 'extra' : 'top', w: wCoat }); lining(B, T, .835, .95, .014, { mat: 'top' }); B.strap([1.43, 1.36, 1.28, 1.21].map((y, i) => onTrunk(T, y, 0, [.016, .022, .026, .032][i])), .030, .008, { mat: 'under', w: wTrunk, far: 0 });
  pocket(B, T, 1.10, 0, [.200, .105], { mat: 'top', off: .038, d: .026, flap: 'top', u: 0 }); B.both(() => { const q = onTrunk(T, .845, .35, .042); B.brick(q.p, [.014, .10, .010], I3, { mat: 'bone', w: 'hips', far: 0 }); });
  sleeves(B, { k: .98, end: .505, puff: .010, cuffW: .112, inn: .012 }); hands(B, { k: .93 }); neck(B, .92); hoodDown(B, 'extra', 'under'); collar(B, { from: .5, h: .050, fall: .012, r: .088, drop: .03, wide: .1, o: { mat: 'extra' } });
  pack2(B, T, [.27, .30, .13], 1.225, 'extra2', { off: .022, roll: 'under', front: .026 });
  { const z = trunkPt(T, 1.225, 0)[2] + .070, y = 1.235; for (const s of [1, -1]) { B.loft([[y - .062, .058], [y - .058, .062], [y - .012, .060], [y + .004, .046], [y + .050, .040], [y + .056, .046], [y + .068, .044]].map(([v, r]) => oct(r, r, .28).map(q => [s * .036 + q[0], v, z + q[1]])), { mat: i => i === 0 ? 'metal' : 'dark', w: 'chest', cap0: true, cap1: true, far: 1, tone: 2 }); B.strap([[.036, y + .045, z - .01], [.066, 1.345, z - .038], [.086, 1.425, .062], [.078, 1.478, -.010], [.040, 1.492, -.072]].map(q => ({ p: [s * q[0], q[1], q[2]], n: norm([s * q[0], .02, q[2] + .02]) })), .016, .006, { mat: 'strap', w: 'chest', far: 0 }); } B.brick([0, y, z], [.03, .05, .03], I3, { mat: 'metal', w: 'chest', far: 0 }); }
  head(B, { jaw: .94, chin: .95, chinW: .92, nose: .90, noseW: .92, brow: .70, lips: 1.25, eye: 1.10, lashes: .26, brows: [.75, .15, .1], smile: .3, cheek: 1.15, ears: false, top: 14 }); underHat(B, { edge: a => { const c = turnOf(a); return c < .75 ? 17.4 : c < 1.1 ? 14.5 : c < 1.5 ? 6.0 : c < 2.1 ? 4.0 : 3.4; }, off: (a, v) => .7 + .3 * (Math.round(a / TAU * 16) % 2) + .4 * v });
  // a plait over the shoulder
  { const L = [[7.4, 5, -2.0], [8.4, 1.5, .2], [8.8, -3, 3.4], [8.6, -8, 6.6], [8.2, -13, 9.4], [8.0, -16.5, 10.6]]; for (let i = 0; i < 5; i++) { const a = headPt(L[i]), b = headPt(L[i + 1]), t = norm(sub(b, a)), s = norm(cross(t, [0, 0, 1])), f = cross(t, s), r = [.030, .032, .030, .026, .018][i]; B.loft([[0, .6], [.35, 1], [1.05, .62]].map(([k, g]) => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(q => add(mix(a, b, k), add(mul(s, q[0] * r * g), mul(f, q[1] * r * g))))), { mat: 'hair', w: i < 1 ? 'head' : i < 2 ? () => ['head', 'chest', .5] : 'chest', far: 1, cap1: true, cap0: true }); } }
  knitted(B, 'under', 'bone');
  return { B, height: 1.76, looks: looksFrom(8, 2, { top: ['#5B6448', '#46586A', '#6A5D49', '#4F5E50'], extra: ['#3F4632', '#33414F', '#4C4234', '#38443C'], under: ['#A39A84', '#8A7458', '#7F8E8C', '#B08A63'], extra2: ['#6B5D44', '#54503A', '#5A4A38'], legs: ['#3B4048', '#4B463A', '#33393F'], shoes: ['#4A3324', '#33261D'], strap: ['#33261D', '#4A3324'] }) };
};

// the medic: a long pale coat, a white band with a green cross on both arms, a satchel, glasses
PEOPLE.role_medic = () => {
  const B = sculpture(), T = { keys: WOMAN.map(q => [q[0], q[1] * 1.04, q[2] * 1.05, q[3] || 0, q[4] || 0]), bust: .016 }; trousers(B, { k: .98 }); boots(B, { k: .97, laces: 'strap' });
  shirtFront(B, T, [[.99, .004], [1.10, .006], [1.20, .004], [1.29, .002], [1.355, 0], [1.40, 0], [1.44, .002], [1.468, .002]], 2, { mat: 'under', far: 1 }); belt(B, T, .990, .036, .008, { mat: 'strap' });
  const gap = y => .030 + .035 * soft(1.10, .62, y) + .034 * soft(1.20, 1.42, y); jacket(B, T, [[.590, .072], [.70, .062], [.82, .052], [.93, .038], [1.02, .028], [1.10, .026], [1.20, .022], [1.29, .020], [1.355, .018], [1.40, .016], [1.442, .012]], { mat: 'top', gap }); lining(B, T, .600, .90, .046, { mat: 'top', shift: 0, w: wCoat });
  B.both(() => { flat(B, T, [[.050, 1.448], [.098, 1.438], [.120, 1.375], [.092, 1.362], [.040, 1.225], [.054, 1.330]], .022, .012, { mat: 'top', far: 1, tone: .94 }); pocket(B, T, .905, .125, [.130, .135], { mat: 'top', off: .042, d: .022, flap: 'top' }); }); for (const y of [.97, 1.07, 1.17]) button(B, T, y, .052, .030, { mat: 'dark' }); pocket(B, T, 1.265, -.105, [.080, .085], { mat: 'top', off: .020, d: .012 }); for (const [x, m] of [[-.090, 'metal'], [-.115, 'extra2']]) B.brick([x, 1.315, trunkPt(T, 1.31, 1)[2] + .034], [.014, .055, .012], I3, { mat: m, w: 'chest', far: 0 });
  collar(B, { from: .75, h: .042, fall: .052, r: .086, drop: .02, wide: .3 }); collar(B, { from: .34, h: .030, fall: .044, r: .070, drop: .026, wide: .35, o: { mat: 'under', far: 0 } });
  sleeves(B, { k: 1.0, end: .505, cuffW: .112, inn: .010 }); hands(B, { k: .94 }); neck(B, .94);
  B.both(() => { limb(B, 'arm', [[.108, .130, .142], [.106, .154, .164], [.206, .140, .156], [.206, .11, .13]], { mat: 'bone', far: 3 }); const { p, n } = onArm(.156, .0745), m = frameOf(n); for (const [w, h] of [[.076, .026], [.026, .076]]) B.brick(p, [w, h, .012], m, { mat: 'extra', w: 'armL', far: 2, noBack: true, plain: true, bevel: .002 }); });
  { const m = frameOf([1, .05, .12]), w = () => ['hips', 'legL', .22]; B.brick([.246, .830, -.050], [.265, .195, .090], m, { w, mat: 'extra2', bevel: .016, far: 3 }); B.brick([.280, .866, -.046], [.275, .125, .036], m, { w, mat: 'extra2', bevel: .010, far: 1, tone: .85 }); B.brick([.300, .845, -.043], [.105, .105, .010], m, { w, mat: 'bone', far: 1, noBack: true, plain: true, bevel: .002 }); for (const [a, b] of [[.080, .026], [.026, .080]]) B.brick([.306, .845, -.042], [a, b, .010], m, { w, mat: 'extra', far: 1, noBack: true, plain: true, bevel: .002 }); }
  sling(B, T, -1, [[1.41, -.082], [1.33, -.045], [1.24, .012], [1.15, .062], [1.06, .108], [1.0, .140]], [[1.41, -.085], [1.32, -.05], [1.20, .02], [1.08, .09], [1.0, .14]], [[1.0, .044], [1.10, .038], [1.40, .026]], .040, {}, [{ p: [.230, .925, .045], n: [.9, 0, .4] }]);
  head(B, { jaw: .96, chin: .96, chinW: .95, nose: 1.02, noseW: .92, noseL: .2, brow: .75, age: .7, lips: 1.05, eye: 1.04, lashes: .22, lid: .94, brows: [.7, .1, 0], smile: .3, ear: .9, cheek: 1.15, top: 15 }); glasses(B);
  shell(B, { edge: a => { const c = turnOf(a); return c < .3 ? 19.6 : c < .7 ? 18.2 : c < 1.1 ? 15.0 : c < 1.5 ? 12.2 : c < 2 ? 9.0 : 6.0; }, off: (a, v) => .7 + 1.0 * Math.sin(v * 3) + .22 * (Math.round(a / TAU * 16) % 2), rows: 4, n: 16 }); knot(B, 13.0, 5.4, -11);
  return { B, height: 1.78, looks: looksFrom(8, 3, { top: ['#C9BFA6', '#A9AFA6', '#B9A988', '#8F9A94'], under: ['#6E8488', '#4F6B70', '#7A6A58'], legs: ['#3B4654', '#4B463A', '#38404A'], extra: 'MOSS', extra2: ['#5A4030', '#4F5238', '#6E4A2E'], shoes: ['#33261D', '#4A3324'], strap: ['#4A3324', '#33261D'], bone: '#E8E2D0' }, .45) };
};

// the engineer of the helicopter: olive overalls, tools, goggles on the forehead, the headset around the neck
PEOPLE.squad_engineer = () => {
  const B = sculpture(), T = { keys: MAN }; trousers(B, { k: 1.03, mat: 'top', end: .70, roll: true }); boots(B, { k: 1.03, top: .62, laces: 'bone', toe: 'dark' }); B.both(() => { patch(B, legPt(.385, 0, .084), rot(rig.bindRot('legL'), [0, 0, 1]), [.105, .135], 'extra', ['shinL', 'legL', .5]); B.brick([.190, .800, .010], [.130, .150, .024], frameOf([1, .06, .10]), { mat: 'top', w: () => ['legL', null, 0], bevel: .008, far: 1, tone: .9, noBack: true }); });
  wrap(B, T, [[.95, .008], [1.02, .014], [1.06, .024], [1.13, .020], [1.21, .014], [1.30, .012], [1.365, .012], [1.41, .010], [1.445, .008], [1.460, .006]], { mat: 'top' }); flat(B, T, [[.050, 1.462], [-.050, 1.462], [-.026, 1.385], [0, 1.330], [.026, 1.385]], .013, .005, { mat: 'under', far: 1 }); B.both(() => flat(B, T, [[.040, 1.462], [.100, 1.442], [.106, 1.385], [.066, 1.372], [.006, 1.300], [.030, 1.385]], .017, .012, { mat: 'top', far: 1 }));
  collar(B, { from: 1.05, h: .036, fall: .052, r: .082, drop: 0, wide: .3 }); B.strap([1.29, 1.20, 1.12, 1.045].map(y => onTrunk(T, y, 0, .022)), .034, .009, { mat: 'metal', w: wTrunk, far: 0, tone: .9 }); B.both(() => pocket(B, T, 1.235, .098, [.105, .105], { mat: 'top', off: .016, d: .022, flap: 'top' })); patch(B, add(onTrunk(T, 1.325, uFront(T, 1.325, .09), .020).p, [0, 0, 0]), [.2, .1, 1], [.080, .030], 'bone', ['chest', null, 0]);
  toolBelt(B, T, 1.005, .024); sleeves(B, { k: 1.05, end: .285, cuff: 'roll', arm: 1.05 }); hands(B, { k: 1.05, mat: 'skin' }); neck(B, 1.04); headset(B);
  B.both(() => patch(B, onArm(.13, .073).p, onArm(.13, .073).n, [.060, .060], 'extra', ['armL', null, 0], .78));
  head(B, { jaw: 1.04, chin: 1.08, nose: 1.0, noseW: 1.12, brow: 1.0, age: .3, eye: 1.05, lid: .95, brows: [1.0, .2, 0], smile: .45, ear: 1.05, lips: .95, cheek: 1.1, top: 15 }); cropped(B, .95); moustache(B, .95, .9); goggles(B, 18.4, 11.0, 2.0);
  return { B, height: 1.80, looks: looksFrom(6, 5, { top: ['#5B5F3E', '#545A40', '#666648'], under: ['#CFC4A6', '#8A8F8C'], extra: ['#454A30', '#7A6A58'], legs: '#4B4F3A', shoes: ['#33261D', '#241F1C'], strap: ['#4A3324', '#5A4030'], spare: '#8A6240' }) };
};

// the pilot: a flight suit with zips, a survival vest, a white helmet with the visor pushed up
PEOPLE.squad_pilot = () => {
  const B = sculpture(), T = { keys: WOMAN.map(q => [q[0], q[1] * 1.03, q[2] * 1.03, q[3] || 0, q[4] || 0]), bust: .012 }; trousers(B, { k: 1.0, mat: 'top', end: .69, hip: .340 }); boots(B, { k: 1.0, top: .60, laces: 'metal' }); B.both(() => { const q = legPt(.27, 0, .079), n = rot(rig.bindRot('legL'), [0, 0, 1]); B.brick(q, [.120, .170, .022], frameOf(n), { mat: 'top', w: 'legL', noBack: true, far: 1, bevel: .006, tone: .88 }); B.brick(add(q, mul(n, .014)), [.080, .110, .008], frameOf(n), { mat: 'bone', w: 'legL', noBack: true, far: 0, plain: true, bevel: .002 }); B.brick(legPt(.55, .062, 0), [.020, .15, .014], frameOf(rot(rig.bindRot('legL'), [1, 0, 0])), { mat: 'metal', w: 'shinL', far: 0 }); });
  wrap(B, T, [[.95, .008], [1.02, .014], [1.06, .024], [1.13, .020], [1.21, .014], [1.30, .010], [1.35, .010], [1.40, .008], [1.44, .008], [1.462, .006]], { mat: 'top' }); belt(B, T, 1.012, .038, .016, { mat: 'strap' });
  const gap = y => .022 + .040 * soft(1.30, 1.42, y); jacket(B, T, [[1.045, .044], [1.13, .042], [1.21, .034], [1.30, .030], [1.355, .026], [1.40, .022], [1.435, .018]], { mat: 'extra', gap, w: wTrunk, thin: 0 }); B.strap([1.42, 1.30, 1.18, 1.05].map(y => onTrunk(T, y, 0, [.014, .014, .022, .026][Math.round((1.42 - y) / .12)] ?? .02)), .022, .008, { mat: 'metal', w: wTrunk, far: 0 });
  B.both(s => { pocket(B, T, 1.105, .105, [.110, .095], { mat: 'extra', off: .044, d: .036, flap: 'extra' }); pocket(B, T, 1.255, .108, [.085, .110], { mat: s > 0 ? 'extra' : 'strap', off: .032, d: .034, flap: s > 0 ? 'extra' : null }); }); B.brick([-.108, 1.345, trunkPt(T, 1.34, 1)[2] + .045], [.012, .11, .012], I3, { mat: 'dark', w: 'chest', far: 1 }); for (const y of [1.05, 1.165]) { const q = onTrunk(T, y, 0, .040); B.brick(q.p, [.070, .024, .014], frameOf(q.n), { mat: 'metal', w: 'spine', far: 0, noBack: true }); }
  collar(B, { from: .5, h: .044, fall: .046, r: .078, drop: .02, wide: .3 }); { const n = 10; B.loft([[1.44, .092], [1.475, .098], [1.505, .086], [1.500, .064]].map(([y, r]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * r, y - .012 * Math.cos(a), Math.cos(a) * r * .95 - .008]; })), { mat: 'under', w: () => ['chest', 'neck', .5], far: 1 }); }
  sleeves(B, { k: .98, end: .505, cuffW: .104, inn: .012 }); hands(B, { k: .95 }); neck(B, .93); B.both(() => patch(B, onArm(.13, .068).p, onArm(.13, .068).n, [.060, .070], 'bone', ['armL', null, 0]));
  head(B, { jaw: .96, chin: .98, chinW: .95, nose: .92, noseW: .95, brow: .75, lips: 1.2, eye: 1.08, lashes: .24, brows: [.8, .1, .1], smile: .3, cheek: 1.15, ears: false, top: 14 });
  // helmet: a smooth shell over the ears, ear bulges, the dark visor pushed up over the brow, the microphone in front of the mouth
  { const n = 16, E = a => { const c = turnOf(a); return c < .5 ? 17.6 : c < .9 ? 16.0 : c < 1.3 ? 4.8 : c < 2 ? 3.4 : 3.6; }; B.loft([oval(n, a => E(a) + .6, 8.0, 10.0, 10.8), oval(n, E, 10.0, 11.8, 12.4), oval(n, a => lerp(E(a), 19, .45), 11.0, 12.6, 13.6), oval(n, 20.0, 10.6, 12.4, 13.2), oval(n, 24.2, 8.8, 9.8, 10.8), oval(n, 26.8, 4.8, 5.4, 6.2)], { mat: 'extra2', ...HD, cap1: true, crease: .7 });
    const V = [-1.15, -.75, -.35, 0, .35, .75, 1.15], vis = (y, r) => V.map(a => headPt([Math.sin(a) * r * .88, y - (1 - Math.cos(a)) * 3, Math.cos(a) * r])); B.loft([vis(18.2, 13.2), vis(18.0, 14.6), vis(21.8, 14.4), vis(25.0, 11.8), vis(25.2, 10.4)], { mat: i => i === 3 ? 'strap' : 'dark', ...HD, open: true, far: 2, tone: 2.4, out: [0, 0, 1] }); B.brick(headPt([0, 25.0, 11.6]), [.035, .04, .035], euler([-.5, 0, 0]), { mat: 'metal', ...HD, far: 0 });
    B.both(() => B.brick(headPt([11.0, 9.6, -.6]), [.090, .105, .030], frameOf([1, 0, .05]), { mat: 'extra2', ...HD, bevel: .014, far: 1, tone: .85 })); B.strap([[11.6, 7.4, 2], [10.4, 4.6, 7], [6.4, 3.4, 10.6], [2.4, 3.8, 11.4]].map(q => ({ p: headPt(q), n: norm([q[0], 0, q[2]]) })), .010, .009, { mat: 'dark', ...HD, far: 0, back: true }); B.brick(headPt([1.4, 3.9, 11.5]), [.036, .024, .022], I3, { mat: 'dark', ...HD, far: 0 }); }
  return { B, height: 1.80, looks: looksFrom(6, 3, { top: ['#6A6C50', '#5B6A60', '#666048'], extra: ['#454A34', '#3E4640', '#524A36'], extra2: ['#C9C2AE', '#8E9484', '#AFA88F'], under: ['#A39A84', '#4A5E72'], legs: '#4B4F3A', shoes: '#241F1C', strap: ['#3E2C20', '#33261D'], bone: '#D9CDB0' }) };
};

// the trooper: helmet with a cloth cover and a net, a big pack, webbing, long sleeves, patches of two greens
const camo = s => (i, k) => ((i * 7 + k * 5 + s * 3) % 11 % 3 === 0 ? 'extra2' : (i * 3 + k * 7 + s) % 13 === 0 ? 'strap' : 'top');
PEOPLE.squad_trooper = () => {
  const B = sculpture(), T = { keys: MAN.map(q => [q[0], q[1] * 1.03, q[2] * 1.03, q[3] || 0, q[4] || 0]) }; trousers(B, { k: 1.05, end: .600, roll: true, mat: camo(1) }); boots(B, { k: 1.04, top: .560, laces: 'strap' }); B.both(() => { limb(B, 'leg', [[.80, .104, .116], [.70, .114, .128, 0, -.004], [.56, .124, .138, 0, -.006], [.565, .10, .11]], { mat: 'shoes', tone: dirt, far: 3 }); B.brick(legPt(.395, 0, .080), [.110, .130, .046], frameOf(rot(rig.bindRot('legL'), [0, 0, 1])), { mat: 'extra', w: () => ['shinL', 'legL', .5], bevel: .016, far: 2 }); });
  wrap(B, T, [[.800, .010], [.795, .036], [.88, .032], [.96, .022], [1.00, .014], [1.04, .020], [1.12, .020], [1.21, .014], [1.30, .012], [1.365, .012], [1.41, .010], [1.447, .008]], { mat: camo(4), w: wCoat }); lining(B, T, .800, .93, .010, { mat: 'top' });
  const gap = () => .004; jacket(B, T, [[1.06, .036], [1.14, .038], [1.22, .034], [1.30, .032], [1.365, .028], [1.405, .024]], { mat: 'extra', gap, w: wTrunk, thin: 0 }); B.both(s => { for (const x of [.055, .140]) pocket(B, T, 1.120, x, [.078, .125], { mat: 'extra', off: .036, d: .044, flap: 'extra' }); pocket(B, T, 1.285, .105, [.080, .085], { mat: s > 0 ? 'extra' : 'dark', off: .030, d: .030, flap: s > 0 ? 'extra' : null, tone: s > 0 ? 1 : 2 }); });
  belt(B, T, 1.000, .058, .024, { mat: 'extra', far: 2 }); for (const u of [2.4, 9.6, 4.6]) pouch(B, T, .985, u, [.105, .130, .065], 'extra', .032);
  collar(B, { from: .34, h: .040, fall: .050, r: .084, drop: .030, wide: .35 }); kerchief(B, 'under', .92);
  sleeves(B, { k: 1.07, end: .510, cuffW: .116, mat: camo(2) }); hands(B, { k: 1.04 }); neck(B, 1.06); B.both(() => patch(B, onArm(.13, .080).p, onArm(.13, .080).n, [.064, .050], 'bone', ['armL', null, 0]));
  pack2(B, T, [.34, .40, .17], 1.215, 'extra', { off: .036, roll: 'top', sides: true, front: .034, strap: 'extra' });
  head(B, { jaw: 1.05, chin: 1.10, chinW: 1.05, nose: 1.02, noseW: 1.05, brow: 1.1, age: .25, hollow: .2, eye: 1.0, lid: .92, brows: [1.0, -.1, 0], smile: .1, stubble: true, lipstick: false, ear: 1.0, cheek: 1.1, top: 14 }); underHat(B); helmet(B, camo(5)); { const n = 16; B.loft([oval(n, 17.6, 10.8, 12.4, 12.9), oval(n, 17.5, 11.2, 12.8, 13.3), oval(n, 19.3, 11.0, 12.4, 13.0), oval(n, 19.4, 10.4, 11.8, 12.4)], { mat: 'strap', ...HD, far: 1 }); B.brick(headPt([10.6, 19.4, 3]), [.016, .06, .05], frameOf([1, .2, .2]), { mat: 'bone', ...HD, far: 0 }); }
  return { B, height: 1.86, stubble: true, looks: looksFrom(6, 7, { top: ['#5B5F3E', '#646248', '#55604A'], extra2: ['#3F4632', '#4A4434', '#39443A'], extra: ['#4A4E36', '#6B6248', '#4C5040'], under: ['#7A6A58', '#5F6A5A'], legs: '#4B4F3A', shoes: '#241F1C', strap: ['#54452F', '#3A3A2A'], bone: '#CFC4A6' }) };
};

// ---------- raiders: people who take what others have. Covered faces, dark patched coats, armour from the scrap yard ----------
// a: a hood, a cloth over mouth and nose, a long torn coat, one shoulder of tyre, half a road sign on the chest
const RAID = { skin: ['#B98A68', '#7D5238', '#A06F50'], metal: '#4E5557', spare: '#6B4A30', eyes: '#1A1614', dark: '#262829' };
const faceCloth = (B, mat) => { const n = 12, f = a => Math.max(0, Math.cos(a)) ** 1.5; B.loft([[10.2, .5, 2.9], [10.0, 1.1, 3.5], [6.5, 1.3, 2.9], [2.0, 1.4, 1.9], [-1.6, 1.4, 1.5], [-3.6, 2.9, 2.0], [-6.4, 3.4, 2.4]].map(([y, o, k], j) => hatRing(n, a => y + (j < 2 ? 1.2 * f(a) ** 6 : 0) - (j > 4 ? 2.5 * f(a) : 0) - (j < 2 ? 1.6 * (1 - Math.cos(a)) * .5 : 0) + .4 * Math.sin(a * 5 + j), a => o + k * f(a))), { mat, ...HD, w: p => p[1] < HY ? ['head', 'chest', .45] : ['head', null, 0], crease: .5, facet: .45, far: 3 }); };
const ragHem = (B, T, y0, y1, off, mat) => { const n = 24, P = [], F = []; for (let k = 0; k < n; k++) { const u = k * 12 / n; P.push(trunkPt(T, y0, u, off - .004), trunkPt(T, y0 - (y0 - y1) * [1, .35, .8, .15, .95, .5][k % 6], u + .12, off + .004)); } for (let k = 0; k < n; k++) { const e = (k + 1) % n; if (k % 3 !== 2) F.push([k * 2, e * 2, e * 2 + 1, k * 2 + 1], [k * 2 + 1, e * 2 + 1, e * 2, k * 2]); } B.put(P, F, { mat, w: wCoat, far: 1, out: undefined, whole: true, tone: .8 }); };
PEOPLE.raider_a = () => {
  const B = sculpture(), T = { keys: LEAN }; trousers(B, { k: .98, end: .66, roll: true }); boots(B, { top: .60, laces: 'bone', band: 'strap', k: 1.04 }); B.both(s => { if (s > 0) patch(B, legPt(.37, .01, .080), rot(rig.bindRot('legL'), [0, 0, 1]), [.115, .125], 'extra', ['shinL', 'legL', .5], .15); for (const y of [.62, .66, .70]) limb(B, 'leg', [[y, .136, .146], [y + .024, .138, .148]], { mat: 'bone', far: 0, tone: .55 }); });
  wrap(B, T, [[.660, .030], [.655, .060], [.76, .056], [.88, .050], [.985, .034], [1.02, .028], [1.05, .036], [1.13, .034], [1.22, .026], [1.30, .022], [1.365, .020], [1.41, .016], [1.445, .012]], { mat: 'top', w: wCoat }); lining(B, T, .660, .92, .030, { mat: 'top' }); ragHem(B, T, .665, .575, .058, 'top'); belt(B, T, 1.015, .050, .034, { mat: 'strap', far: 2 });
  B.strap([1.40, 1.25, 1.13, 1.05].map(y => onTrunk(T, y, .4, .036)), .040, .010, { mat: 'top', w: wTrunk, far: 0, tone: .8 }); for (const [y, x, w, h, m, r] of [[.86, .110, .130, .110, 'extra', .1], [.77, -.085, .110, .130, 'extra2', -.12], [1.09, -.120, .09, .075, 'extra', .2]]) { const q = onTrunk(T, y, uFront(T, y, x), y < 1 ? .056 : .040); patch(B, q.p, q.n, [w, h], m, wCoat(q.p), r); }
  { const q = onTrunk(T, 1.225, .35, .050); sign(B, q.p, norm([.10, .08, 1]), .140, 8, 'bone', 'extra2', ['chest', null, 0]); B.brick(add(q.p, [.004, -.006, .020]), [.030, .13, .010], frameOf([.10, .08, 1]), { mat: 'bone', w: 'chest', far: 0, noBack: true }); B.brick(add(q.p, [.004, .045, .020]), [.085, .030, .010], rmul(frameOf([.10, .08, 1]), euler([0, 0, .4])), { mat: 'bone', w: 'chest', far: 0, noBack: true }); }
  sling(B, T, 1, [[1.41, .092], [1.33, .070]], [[1.41, .09], [1.32, .05], [1.20, -.02], [1.08, -.09]], [[1.0, .044], [1.40, .026]], .036, {}); pouch(B, T, .97, 2.2, [.10, .13, .06], 'strap', .05); pouch(B, T, .97, 9.9, [.12, .11, .06], 'extra2', .05);
  sleeves(B, { k: 1.04, end: .500, puff: .008, cuffW: .112 }); B.both(s => { if (s > 0) tyrePad(B, .98); else patch(B, onArm(.40, .060).p, onArm(.40, .060).n, [.080, .090], 'extra', ['foreL', null, 0], .2); for (const y of [.41, .45, .49]) limb(B, 'arm', [[y, .116, .116], [y + .022, .114, .114]], { mat: 'bone', far: 0, tone: .55 }); }); hands(B, { k: 1.04 }); neck(B, .98, { plain: true });
  head(B, { jaw: 1.0, nose: 1.0, brow: 1.35, age: .6, eye: .98, lid: .70, brows: [1.3, -.5, .3], ears: false, top: 15 }); underHat(B, { mat: 'extra2', edge: a => turnOf(a) < .9 ? 17.0 : turnOf(a) < 1.4 ? 10 : 6, under: false, top: 22.5, o: { far: 1, whole: true } }); hoodUp(B, 'extra2'); faceCloth(B, 'extra');
  return { B, height: 1.82, looks: looksFrom(6, 1, { ...RAID, top: ['#3A3630', '#2F363A', '#3C3A2C'], legs: ['#2E2F30', '#332E28'], extra: ['#5E5644', '#4A5050', '#5A4636'], extra2: ['#2A2A28', '#26302F', '#3A3128'], bone: ['#A39A84', '#8F8C7C'], strap: '#2E221A', shoes: '#1F1B18', under: '#6A6353' }) };
};

// b: a gas mask with a filter, a rubber cape, rope, a warning sign on the arm, a roll on the back
PEOPLE.raider_b = () => {
  const B = sculpture(), T = { keys: WOMAN.map(q => [q[0], q[1] * 1.06, q[2] * 1.06, q[3] || 0, q[4] || 0]) }; trousers(B, { k: 1.0, end: .565 }); boots(B, { top: .50 }); limbBoot(B, .52); B.both(s => s < 0 && B.brick(legPt(.40, 0, .078), [.125, .150, .044], frameOf(rot(rig.bindRot('legL'), [0, 0, 1])), { mat: 'dark', w: () => ['shinL', 'legL', .5], bevel: .012, far: 2, tone: 2.4 }));
  wrap(B, T, [[.850, .014], [.845, .040], [.92, .036], [.985, .028], [1.03, .034], [1.12, .034], [1.21, .026], [1.29, .022], [1.35, .018], [1.40, .016], [1.44, .012]], { mat: 'top', w: wCoat }); lining(B, T, .850, .96, .014, { mat: 'top' }); belt(B, T, 1.0, .055, .032, { mat: 'strap', far: 2 });
  // the cape: stiff, over both shoulders, cut in points
  { const n = 16, r = [[1.475, .100, .092, 0], [1.44, .165, .125, 0], [1.40, .250, .150, 0], [1.30, .285, .178, 0], [1.17, .290, .190, .5], [1.165, .27, .17, .5]]; B.loft(r.map(([y, w, d, z], j) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * w, y - (z ? .055 * (i % 2) + .05 * Math.max(0, -Math.cos(a)) : 0) - (j === 2 ? .02 * Math.abs(Math.sin(a)) : 0), Math.cos(a) * d - .012]; })), { mat: 'extra2', w: p => { const x = Math.abs(p[0]); return x > .15 && p[1] < 1.43 ? ['chest', p[0] > 0 ? 'armL' : 'armR', .55 * soft(.15, .27, x)] : ['chest', null, 0]; }, crease: .6, facet: .4, whole: true, far: 3 }); }
  for (const s of [0, 1, 2]) B.strap([[1.0, 1.0], [.955, 1.8], [.94, 2.6], [.955, 3.4], [1.0, 4.2]].map(([y, u]) => onTrunk(T, y - s * .026 * bump(u, 2.6, 1.8), u, .060)), .018, .014, { mat: 'spare', w: 'hips', far: s ? 0 : 1 });
  pouch(B, T, .96, 10, [.13, .15, .07], 'extra', .042); pouch(B, T, .97, 7.4, [.12, .13, .06], 'strap', .042); for (const [y, x, w, h, m, r] of [[.90, .100, .095, .080, 'extra', .15], [1.09, -.03, .10, .09, 'extra', -.1]]) { const q = onTrunk(T, y, uFront(T, y, x), .042); patch(B, q.p, q.n, [w, h], m, wCoat(q.p), r); }
  sleeves(B, { k: 1.0, end: .505, cuffW: .110, inn: .010 }); B.both(s => { if (s > 0) { const { p, n } = onArm(.165, .088); sign(B, p, n, .115, 3, 'bone', 'dark', ['armL', null, 0], Math.PI); } limb(B, 'arm', [[.44, .106, .106], [.43, .122, .122], [.55, .098, .104], [.55, .07, .08]], { mat: 'strap', far: 2 }); }); hands(B, { k: .98 }); neck(B, 1.12, { plain: true, mat: 'strap' });
  B.loft([-1.09, -.72].map(x => x).flatMap(() => []).concat([[-.19, .045], [-.18, .062], [.18, .062], [.19, .045]].map(([x, r]) => Array.from({ length: 8 }, (_, k) => { const a = -k / 8 * TAU; return [x, 1.255 + Math.sin(a) * r, -.232 + Math.cos(a) * r]; }))), { mat: 'under', w: 'chest', cap0: true, cap1: true, far: 3 }); for (const s of [-.10, .10]) B.loft([-.014, .014].map(x => Array.from({ length: 8 }, (_, k) => { const a = -k / 8 * TAU; return [s + x, 1.255 + Math.sin(a) * .067, -.232 + Math.cos(a) * .067]; })), { mat: 'strap', w: 'chest', far: 0 });
  // the mask: rubber over the whole face, two round glasses in metal rims, a filter on the left
  { const n = 14, f = a => Math.max(0, Math.cos(a)); B.loft([[18.6, .5, 0], [18.2, 1.0, .3], [15.0, 1.1, .9], [12.0, 1.0, .6], [8.4, 1.1, 2.6], [4.0, 1.4, 2.6], [.4, 1.2, 1.6], [-1.6, .2, .2]].map(([y, o, k]) => hatRing(n, () => y, a => o + k * f(a) ** 1.6)), { mat: 'strap', ...HD, cap0: true, crease: .7, far: 3, tone: 1.35 });
    B.both(() => { const c = headPt([4.0, 12.4, 9.6]), m = frameOf([.34, .02, 1]), ring = (r, d) => oct(r, r, .29).map(q => add(c, rot(m, [q[0], q[1], d]))); B.loft([ring(.082, -.012), ring(.080, .016), ring(.062, .020), ring(.060, .010)], { mat: 'metal', ...HD, far: 2 }); B.loft([ring(.064, .006), ring(.060, .013)], { mat: 'dark', ...HD, cap1: true, far: 2 }); B.brick(add(c, rot(m, [-.012, .015, .014])), [.012, .007, .003], m, { mat: 'metal', ...HD, far: 0, plain: true, noBack: true }); });
    const can = (c, d, r, l, m2) => { const m = frameOf(d); B.loft([[0, .8], [.15, 1], [.85, 1], [1, .85]].map(([k, g]) => oct(r * g, r * g, .29).map(q => add(headPt(c), rot(m, [q[0], q[1], k * l])))), { mat: m2, ...HD, cap1: true, far: 2 }); }; can([0, 4.6, 11.2], [0, -.25, 1], .070, .035, 'metal'); can([4.8, 3.2, 9.0], [.80, -.45, .75], .100, .085, 'extra'); }
  shell(B, { edge: a => { const c = turnOf(a); return c < .9 ? 18.2 : c < 1.4 ? 13 : 7; }, off: (a, v) => 1.0 + .6 * v, rows: 3, n: 14, top: 22, mat: 'under', o: { crease: .7 } }); knitted(B, 'under');
  return { B, height: 1.79, looks: looksFrom(6, 4, { ...RAID, top: ['#34382E', '#33302C', '#2E363C'], legs: ['#2A2C2E', '#35302A'], extra: ['#5A5040', '#4B5145'], extra2: ['#26302E', '#2B2C2E', '#38322A'], bone: ['#A89C70', '#9A9787'], strap: ['#26221F', '#2E2A24'], shoes: '#1E211F', under: ['#4A4638', '#3A3F42', '#4F4032'], spare: '#8A7A58' }) };
};

// c: big, a welding visor over the face, tyres on both shoulders, a thick apron, a plate on the back
PEOPLE.raider_c = () => {
  const B = sculpture(), T = { keys: [[.70, .45, .31], [.93, .445, .305], [1.02, .44, .305], [1.12, .455, .315], [1.22, .485, .325], [1.31, .500, .305], [1.37, .470, .270, -.005, .006], [1.415, .395, .220, -.014, .022], [1.45, .270, .175, -.014, .016], [1.482, .165, .150]], belly: .024 }; trousers(B, { k: 1.20, hip: .410, seat: .270, roll: true, end: .67 }); boots(B, { k: 1.14, top: .60, toe: 'metal', band: 'strap' }); B.both(() => { B.brick(legPt(.395, 0, .092), [.150, .170, .050], frameOf(rot(rig.bindRot('legL'), [0, 0, 1])), { mat: 'metal', w: () => ['shinL', 'legL', .5], bevel: .014, far: 2, tone: .8 }); limb(B, 'leg', [[.37, .160, .176], [.40, .158, .176]], { mat: 'strap', far: 0 }); });
  wrap(B, T, [[.800, .014], [.795, .040], [.88, .034], [.97, .022], [1.04, .020], [1.13, .018], [1.22, .014], [1.31, .012], [1.37, .012], [1.415, .010], [1.45, .008], [1.480, .004]], { mat: 'top', w: wCoat }); lining(B, T, .800, .93, .014, { mat: 'top' });
  const A = [[1.36, .9, .024], [1.28, 1.2, .026], [1.17, 1.7, .030], [1.06, 2.3, .034], [.96, 2.4, .038], [.86, 2.4, .050], [.74, 2.3, .060], [.60, 2.1, .066]]; for (const [dd, sg, tn] of [[0, 1, 1], [-.007, -1, .6]]) B.loft(A.map(([y, u, d], j) => [-u, -u * .55, 0, u * .55, u].map((k, i) => { const p = trunkPt(T, y, k, d + dd); return j === 7 ? [p[0], p[1] + [0, .05, .01, .07, .02][i], p[2]] : p; })), { mat: 'extra2', open: true, w: wCoat, out: [0, 0, sg], whole: true, tone: tn, far: sg > 0 ? 3 : 0 });
  for (const [y, x, w, h, m, r] of [[1.22, .055, .125, .105, 'extra', .12], [.88, -.09, .13, .15, 'extra', -.08], [.74, .07, .11, .10, 'strap', .1]]) { const q = onTrunk(T, y, uFront(T, y, x), y < 1 ? .058 : .034); patch(B, q.p, q.n, [w, h], m, wCoat(q.p), r); }
  belt(B, T, 1.0, .066, .046, { mat: 'strap', far: 2 }); for (const [u, m] of [[2.6, 'strap'], [9.7, 'extra']]) pouch(B, T, .97, u, [.13, .15, .07], m, .05); B.strap([.4, 1.0, 1.7, 2.4].map((u, i) => onTrunk(T, [.965, .925, .925, .965][i], u, .066)), .022, .016, { mat: 'metal', w: wCoat, far: 0 });
  for (const s of [1, -1]) sling(B, T, s, [[1.41, s * .125], [1.35, s * .100]], [[1.41, s * .13], [1.30, s * .07], [1.18, 0], [1.05, -s * .12]], [[1.0, .024], [1.45, .016]], .044, { mat: 'strap', sx: .13 }); { const q = onTrunk(T, 1.24, 6, .040); sign(B, q.p, [0, .05, -1], .185, 4, 'bone', 'metal', ['chest', null, 0], 0); }
  sleeves(B, { k: 1.26, end: .500, cuffW: .128 }); B.both(s => { tyrePad(B, s > 0 ? 1.22 : 1.16); limb(B, 'arm', [[.355, .130, .130], [.345, .150, .150], [.50, .134, .134], [.50, .1, .1]], { mat: s > 0 ? 'metal' : 'strap', far: 2, tone: .85 }); }); hands(B, { k: 1.16 }); neck(B, 1.16, { plain: true });
  // a leather hood, and the welding visor in front of it
  { const n = 14; B.loft([oval(n, -5.0, 11.5, 10.5, 11.5), oval(n, -1, 9.0, 9.6, 9.0), oval(n, 5, 9.0, 10.0, 11.2), oval(n, 12, 9.4, 10.6, 12.2), oval(n, 18, 9.2, 10.6, 12.0), oval(n, 22.2, 7.4, 8.4, 9.6), oval(n, 24.4, 3.8, 4.4, 5.0)], { mat: 'strap', ...HD, w: p => p[1] < HY - .01 ? ['head', 'chest', .5] : ['head', null, 0], cap1: true, crease: .6, far: 3, whole: true, tone: 1.1 });
    const V = [-1.30, -.85, -.42, 0, .42, .85, 1.30], vis = (y, r, z = 0) => V.map(a => headPt([Math.sin(a) * r * .86, y + (y < 0 ? (1 - Math.cos(a)) * 5 : 0), Math.cos(a) * r + z])); B.loft([vis(20.8, 13.0), vis(16, 14.2), vis(8, 14.4), vis(1, 13.6), vis(-3.4, 11.8, .6), vis(-3.2, 11.0, .4)], { mat: 'metal', ...HD, open: true, crease: .75, far: 3, out: [0, 0, 1], whole: true, tone: .95 }); B.loft([vis(20.8, 12.9), vis(8, 13.9), vis(-3.4, 11.6, .6)], { mat: 'dark', ...HD, open: true, far: 1, out: [0, 0, -1], whole: true });
    B.brick(headPt([0, 12.2, 14.5]), [.135, .066, .030], I3, { mat: 'metal', ...HD, bevel: .008, far: 2, tone: 1.15 }); B.brick(headPt([0, 12.2, 15.8]), [.104, .036, .010], I3, { mat: 'dark', ...HD, plain: true, noBack: true, bevel: .003, far: 2 }); B.brick(headPt([-2.8, 12.8, 16.3]), [.022, .008, .003], I3, { mat: 'bone', ...HD, plain: true, noBack: true, far: 0 }); for (const y of [3.6, 1.4]) B.brick(headPt([0, y, 14.2]), [.075, .010, .010], I3, { mat: 'dark', ...HD, far: 0 }); B.both(() => B.brick(headPt([10.6, 13, 3.0]), [.050, .050, .026], frameOf([1, 0, .2]), { mat: 'metal', ...HD, bevel: .010, far: 1 })); }
  return { B, height: 1.86, looks: looksFrom(6, 2, { ...RAID, top: ['#33302B', '#2C3338', '#3A3A2E'], legs: ['#2B2D2E', '#322D27'], extra: ['#564B3A', '#46504C'], extra2: ['#40362C', '#383129', '#3D3A31'], bone: ['#8F8A74', '#7E8480'], strap: ['#2A211B', '#26231F'], shoes: '#1E1A17', under: '#5A5344' }) };
};

// ---------- the suit of the last flight (models/suits.mjs): white cloth, a round helmet with a dark pane, a box with air on the back ----------
PEOPLE.suit_a = () => {
  const B = sculpture(), T = { keys: MAN.map(q => [q[0], q[1] * 1.12, q[2] * 1.18, q[3] || 0, q[4] || 0]) }; trousers(B, { k: 1.20, end: .640, hip: .385, seat: .262 }); boots(B, { k: 1.16, top: .575, band: 'extra' });
  B.both(() => { const n = rot(rig.bindRot('legL'), [0, 0, 1]); B.brick(legPt(.400, 0, .076), [.112, .150, .040], frameOf(n), { mat: 'strap', w: 'shinL', noBack: true, far: 1, bevel: .010 }); limb(B, 'leg', [[.205, .170, .190, -.004, .006], [.207, .206, .224, -.004, .006], [.245, .194, .212, 0, .006], [.247, .150, .170, 0, .006]], { mat: 'extra', far: 2, cut: .25 }); limb(B, 'arm', [[.148, .130, .150], [.150, .166, .182], [.188, .154, .172], [.190, .116, .134]], { mat: 'extra', far: 2, cut: .25 }); });
  wrap(B, T, [[.945, .010], [1.00, .024], [1.055, .034], [1.13, .032], [1.21, .028], [1.30, .024], [1.36, .022], [1.41, .020], [1.45, .014], [1.485, -.006]], { mat: 'top' }); belt(B, T, 1.012, .044, .034, { mat: 'strap' });
  // the box in front with its lamps and two hoses, the box with air behind
  { const z = trunkPt(T, 1.27, 0, .026)[2]; B.brick([0, 1.270, z + .026], [.205, .125, .070], I3, { mat: 'metal', w: 'chest', far: 2, bevel: .012, noBack: true }); for (const [x, y, w, h, m] of [[-.055, 1.295, .060, .030, 'dark'], [.030, 1.295, .026, .026, 'extra'], [.068, 1.295, .026, .026, 'bone'], [.012, 1.245, .120, .022, 'dark']]) B.brick([x, y, z + .062], [w, h, .012], I3, { mat: m, w: 'chest', far: 0, noBack: true, plain: true, bevel: .003 }); }
  B.both(() => B.strap([[1.225, .55, .058], [1.150, 1.25, .064], [1.180, 2.3, .058], [1.270, 3.0, .040]].map(([y, u, o]) => onTrunk(T, y, u, o)), .030, .020, { mat: 'strap', w: wTrunk, far: 0 }));
  { const m = frameOf([0, .02, -1]), z = trunkPt(T, 1.25, 6, .02)[2] - .075, c = { w: 'chest' }; B.brick([0, 1.265, z], [.345, .460, .165], m, { ...c, mat: 'top', bevel: .030, tone: .94 }); B.brick([0, 1.390, z - .080], [.230, .070, .020], m, { ...c, mat: 'extra', bevel: .006, noBack: true, plain: true, far: 2 }); B.brick([0, 1.200, z - .082], [.250, .200, .024], m, { ...c, mat: 'metal', bevel: .010, noBack: true, far: 1, tone: .9 }); for (const s of [1, -1]) B.brick([s * .120, 1.520, z], [.050, .070, .050], m, { ...c, mat: 'dark', bevel: .010, far: 0 }); }
  sleeves(B, { k: 1.20, end: .505, cuffW: .122, inn: .010, cuffMat: 'strap' }); hands(B, { k: 1.16 });
  // the ring at the neck, the helmet, the pane in its frame and one light stripe on it
  B.loft([[1.452, .150], [1.462, .172], [1.500, .168], [1.512, .140]].map(([y, r]) => Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r - .010]; })), { mat: 'metal', w: 'chest', far: 2 });
  const S = [[-3.4, 10.4, 11.8, 12.0], [-1.2, 12.6, 14.4, 14.0], [5, 15.0, 17.2, 16.2], [12, 15.8, 18.2, 16.8], [19, 14.6, 16.6, 15.6], [24.6, 10.8, 12.0, 11.6], [28.2, 5.4, 6.0, 5.8]]; B.loft(S.map(([y, w, f, b]) => oval(14, y, w, f, b)), { mat: 'top', ...HD, cap1: true, crease: .9 });
  const V = [-1.30, -1.18, -.78, -.39, 0, .39, .78, 1.18, 1.30], on = (a, y, o) => { const [, w, f] = at1(S, y), q = v => Math.sign(v) * Math.abs(v) ** .9; return headPt([q(Math.sin(a)) * (w + o), y, q(Math.cos(a)) * (f + o)]); }; B.loft([[2.4, -.5], [3.4, .8], [9.0, 1.1], [15.0, 1.1], [20.0, .8], [21.2, -.5]].map(([y, o]) => V.map((a, k) => on(a, y, k % 8 ? o : -.5))), { mat: (i, k) => i % 4 && k % 7 ? 'spare' : 'extra', ...HD, open: true, out: [0, 0, 1], tone: 1.1 });
  B.put([on(.30, 17.6, 1.3), on(.58, 17.6, 1.3), on(.74, 11.4, 1.5), on(.60, 11.4, 1.5)], [[0, 1, 2, 3]], { mat: 'bone', ...HD, far: 0, out: [0, 0, 1] });
  return { B, bare: true, height: 1.90, looks: looksFrom(8, 0, { top: ['#D9D2C0', '#CEC7B4'], extra: ['#A8502C', '#3F5C78', '#6B7340', '#B9812F'], legs: ['#CFC8B6', '#C4BDAA'], skin: '#4A4E50', shoes: '#4E5557', strap: '#7D7F78', dark: '#262829', bone: '#EFE6CF' }).map(l => ({ ...l, skin: '#565B5C', spare: '#7A4A20', metal: '#8B9190' })) };
};

// ---------- from pieces to the finished mesh, for four distances ----------
const s8 = v => clamp(Math.round(v * 127), -127, 127), q3 = v => Math.round(v * 2000) / 2000;
const pack = list => { const map = new Map(), order = [], idx = []; for (const v of list) { const k = v.join(','); if (!map.has(k)) { map.set(k, order.length); order.push(v); } idx.push(map.get(k)); } const buf = new ArrayBuffer(order.length * 20), dv = new DataView(buf); order.forEach((v, i) => { const o = i * 20; for (let k = 0; k < 3; k++) dv.setFloat32(o + k * 4, v[k], true); for (let k = 0; k < 4; k++) dv.setInt8(o + 12 + k, v[3 + k]); for (let k = 0; k < 4; k++) dv.setUint8(o + 16 + k, v[7 + k]); }); return { v: new Uint8Array(buf), i: new Uint16Array(idx), tris: idx.length / 3 }; };
const bone = b => { if (!(b in rig.idx)) throw new Error('no bone ' + b); return rig.idx[b]; };
// how much light reaches each corner, from the kit
const shadeOf = (tris, reach, rays) => { const m = thing().tris(tris).mesh({ lods: 1, rays, reach, ground: false }).lods[0]; return Array.from(m.i, i => new Int8Array(m.v.buffer)[i * 20 + 15] / 127); };
const JOINTS = [at.armL, at.legL, at.foreL, at.shinL];
function corners(pieces, reach, cull) {
  const all = pieces.flatMap(q => q.T.map(t => [q.P[t[0]], q.P[t[1]], q.P[t[2]]])), ao = shadeOf(all, reach, 40), mid = cull ? shadeOf([...all, ...all.map(t => [mix(t[0], t[1], .5), mix(t[1], t[2], .5), mix(t[2], t[0], .5)])], reach, 10) : null, out = []; let k = 0;
  for (const q of pieces) {
    const fn = q.T.map(t => cross(sub(q.P[t[1]], q.P[t[0]]), sub(q.P[t[2]], q.P[t[0]]))), un = fn.map(norm), near = q.P.map(() => []); q.T.forEach((t, i) => { for (let e = 0; e < 3; e++) near[t[e]].push(i); });
    const cAo = q.P.map(() => [0, 0]); q.T.forEach((t, i) => { for (let e = 0; e < 3; e++) { cAo[t[e]][0] += ao[(k + i) * 3 + e]; cAo[t[e]][1]++; } });
    q.T.forEach((t, i) => {
      const a3 = [0, 1, 2].map(e => ao[(k + i) * 3 + e]); if (cull && !q.whole && a3.every(v => v < 0.135) && [0, 1, 2].every(e => mid[(all.length + k + i) * 3 + e] < 0.135) && t.slice(0, 3).every(v => q.W[v][0] === 'head' || JOINTS.every(j => len(sub(q.P[v], [Math.abs(q.P[v][0]) === q.P[v][0] ? j[0] : -j[0], j[1], j[2]])) > .125))) return;       // never seen
      for (let e = 0; e < 3; e++) { const v = t[e], n0 = norm(near[v].filter(j => dot(un[j], un[i]) > q.crease).map(j => fn[j]).reduce(add, [0, 0, 0])), p = q.P[v], n1 = norm(mix(n0, un[i], q.facet)), n = q.round ? q.round(p, n1) : n1, w = q.W[v], tone = typeof q.tone === 'function' ? q.tone(p) : q.tone; const a = lerp(cAo[v][0] / cAo[v][1], a3[e], .5); out.push([q3(p[0]), q3(p[1]), q3(p[2]), s8(n[0]), s8(n[1]), s8(n[2]), s8(clamp(a * 1.06 * tone, 0, 1)), t[3], bone(w[0]), bone(w[1] || w[0]), Math.round(w[1] ? w[2] * 255 : 0)]); }
    }); k += q.T.length;
  }
  return out;
}
// fewer triangles for the distance: the kit takes away what is missed least, the weights come from the nearest old point
function simpler(pieces, goal, reach) {
  const P = [], W = [], T = [], tone = []; for (const q of pieces) { const n = P.length; P.push(...q.P); W.push(...q.W); q.P.forEach(p => tone.push(typeof q.tone === 'function' ? q.tone(p) : q.tone)); T.push(...q.T.map(t => [t[0] + n, t[1] + n, t[2] + n, t[3]])); }
  const m = simplify(P, T, [goal])[0], src = m.P.map(p => { let b = 0, e = 1e9; for (let i = 0; i < P.length; i++) { const d = (P[i][0] - p[0]) ** 2 + (P[i][1] - p[1]) ** 2 + (P[i][2] - p[2]) ** 2; if (d < e) { e = d; b = i; } } return b; });
  return corners([{ P: m.P, W: src.map(i => W[i]), T: m.T, tone: 1, crease: goal > 400 ? .5 : -.2, facet: goal > 400 ? .25 : 0 }], reach, false);
}
const gearNear = GEAR.flatMap(g => simpler(g.B.pieces, g.near, .10)), gearFar = [0, 1, 2].map(i => GEAR.flatMap(g => simpler(g.B.pieces, g.tris[i], .10)));
const BODY = [704, 206, 62];
// big pieces of cloth lose the triangles that lie flat in their neighbours
function thin(q, share) {
  const near = p => { let b = 0, e = 1e9; q.P.forEach((o, i) => { const d = (o[0] - p[0]) ** 2 + (o[1] - p[1]) ** 2 + (o[2] - p[2]) ** 2; if (d < e) { e = d; b = i; } }); return b; }, full = w => ({ [w[0]]: 1 - w[2], ...(w[1] ? { [w[1]]: w[2] } : {}) });
  const wd = (a, b) => { const x = full(q.W[near(a)]), y = full(q.W[near(b)]); let s = 0; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) s += Math.abs((x[k] || 0) - (y[k] || 0)); return s; };
  const m = simplify(q.P, q.T, [Math.round(q.T.length * share)], wd)[0]; return { ...q, P: m.P, T: m.T, W: m.P.map(p => q.W[near(p)]) };
}
function finish(B, bare) {   // bare = nothing for the hands
  B.pieces = B.pieces.map(q => q.thin ? thin(q, q.thin) : q);
  const headOf = q => q.W.every(w => w[0] === 'head'), near = corners(B.pieces, .13, true);
  const lods = [pack(bare ? [...simpler(B.pieces.filter(q => q.far), 1400, .13), ...corners(B.pieces.filter(q => !q.far), .13, false)] : [...near, ...gearNear])]; if (process.env.COUNT) { let i = 0; console.log(B.pieces.map(q => MATS[q.T[0][3]] + ':' + q.W[0][0] + ':' + q.T.length).join(' ')); } console.log('   body ' + near.length / 3 + ', gear ' + gearNear.length / 3 + ' ' + GEAR.map(g => g.bone + ' ' + g.B.pieces.reduce((n, q) => n + q.T.length, 0)).join(' '));
  BODY.forEach((goal, i) => { const keep = B.pieces.filter(q => q.far > i); lods.push(pack(bare ? simpler(keep, goal, .13) : [...simpler(keep, goal, .13), ...gearFar[i]])); }); return lods;
}

// ---------- movement ----------
const TAUs = t => Math.sin(t * TAU), TAUc = t => Math.cos(t * TAU);
const cols = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
const upFront = (up, front) => { const y = norm(up), z = norm(sub(front, mul(y, dot(front, y)))); return cols(cross(y, z), y, z); };   // a rotation from "up" and "front"
const ANKLE = at.footL[1];
// foot on the ground at x, z. pitch > 0 lifts the heel (the ball stays), < 0 lifts the toes (the heel stays)
function foot(P, S, x, z, o = {}) { const s = S === 'L' ? 1 : -1, yaw = o.yaw ?? 0.20 * s, pitch = o.pitch || 0, Y = euler([0, yaw, 0]), R = euler([pitch, yaw, 0]), pv = [0, -ANKLE, pitch > 0 ? lerp(0.13, 0.185, soft(0, .35, pitch)) : -0.085], a = add([x, ANKLE + (o.lift || 0), z], sub(rot(Y, pv), rot(R, pv))); P.reach('leg' + S, 'shin' + S, 'foot' + S, a, o.knee || rot(Y, [s * 0.10, 0, 1])); P['foot' + S].world = R; }
// foot anywhere: ankle, direction up the shin, direction of the toes, direction of the knee
function footAt(P, S, a, up, toe, knee) { P.reach('leg' + S, 'shin' + S, 'foot' + S, a, knee); P['foot' + S].world = upFront(up, toe); }
// hand with its closed middle at c. f = direction of the fingers from the wrist, th = side of the thumb, pole = where the elbow points
const miss = {};
function hand(P, S, c, f, th, pole) { const y = mul(norm(f), -1), z = norm(sub(th, mul(y, dot(th, y)))), R = cols(cross(y, z), y, z), w = sub(c, rot(R, S === 'L' ? GRIP_L : GRIP_R)); P.reach('arm' + S, 'fore' + S, 'hand' + S, w, pole); P['hand' + S].world = R; const e = len(sub(P.where('hand' + S).t, w)); if (e > 0.012) miss[P.clipName + ' ' + S] = Math.max(miss[P.clipName + ' ' + S] || 0, Math.round(e * 1000) / 1000); }
// put a thing that hangs on a bone at a place in the world
function hold(P, name, O, R) { const h = P.where(name === 'sack' ? 'chest' : 'handR'), i = rinv(h.r), d = rig.defs[rig.idx[name]][2], p = sub(rot(i, sub(O, h.t)), d); P[name].m = rmul(i, R); [P[name].px, P[name].py, P[name].pz] = p; }
// how the rifle hangs in one hand: level, held where it is in balance
const TRAIL = euler([0.10, 0, 0]), TRAILP = mul(rot(TRAIL, [0, 0.050, 0.215]), -1);
const trail = P => { P.pistol.py = .050; P.pistol.pz = .215;   /* the pistol stays in the fist, the long guns are carried by the middle */ P.gun.m = TRAIL; [P.gun.px, P.gun.py, P.gun.pz] = TRAILP; };
const body = (P, q) => { [P.hips.px, P.hips.py, P.hips.pz] = q.hips || [0, 0, 0]; for (const [b, k] of [['hips', 'hr'], ['spine', 'sp'], ['chest', 'ch'], ['neck', 'nk'], ['head', 'hd']]) if (q[k]) [P[b].x, P[b].y, P[b].z] = q[k]; };
const arms = (P, L, R) => { [P.armL.x, P.armL.y, P.armL.z, P.foreL.x] = L; [P.armR.x, P.armR.y, P.armR.z, P.foreR.x] = R; P.handL.x = -0.08; P.handR.x = -0.10; };

// poses can be taken down and mixed: every bone turns the short way
const m2q = m => { const t = m[0] + m[4] + m[8]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; };
const q2m = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
const qmix = (a, b, k) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let u = 1 - k, v = k; if (d < 0.9995) { const o = Math.acos(d), n = Math.sin(o); u = Math.sin((1 - k) * o) / n; v = Math.sin(k * o) / n; } const q = a.map((x, i) => x * u + b[i] * v * s), l = Math.hypot(...q); return q.map(x => x / l); };
const scratch = makePeopleRig();
const take = fn => { let out = null; scratch.clip('x', { dur: 1, frames: 2, pose(t, P) { if (out) return; P.clipName = 'pose'; fn(P); out = {}; rig.defs.forEach(([n, pa, off]) => { const w = P.where(n), p = pa ? P.where(pa) : { r: I3, t: [0, 0, 0] }, i = rinv(p.r); out[n] = { q: m2q(rmul(i, w.r)), p: sub(rot(i, sub(w.t, p.t)), off) }; }); } }); scratch.rows.length = 1; return out; };
const mixed = (a, b, k) => Object.fromEntries(Object.keys(a).map(n => [n, { q: qmix(a[n].q, b[n].q, k), p: mix(a[n].p, b[n].p, k) }]));
const put = (P, pose) => { for (const n of Object.keys(pose)) { P[n].m = q2m(pose[n].q); [P[n].px, P[n].py, P[n].pz] = pose[n].p; } };
// a one-time movement through poses: [[time, pose, 'in' | 'out' | undefined], ...]
const through = (t, keys) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0] || i === keys.length - 1) { const [a, A] = keys[i - 1], [b, C, ease] = keys[i], u = clamp((t - a) / (b - a), 0, 1), k = ease === 'in' ? u * u : ease === 'out' ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u); return mixed(A, C, k); } };
// numbers through keys, for sets of numbers of the same form
// nobody sinks into the road: a foot that is too low goes up
const ground = P => { for (const S of ['L', 'R']) { const w = P.where('foot' + S), low = Math.min(...[[0, -ANKLE, -.09], [.05, -ANKLE, .12], [-.05, -ANKLE, .12], [0, -ANKLE, .20]].map(p => add(w.t, rot(w.r, p))[1])); if (low < -.002) { const h = P.where('leg' + S).t, k = P.where('shin' + S).t, goal = add(w.t, [0, -low, 0]), pole = add(sub(k, mix(h, w.t, .5)), [0, .02, .02]); P.reach('leg' + S, 'shin' + S, 'foot' + S, goal, pole); P['foot' + S].world = w.r; } } };
const lerpAny = (a, b, k) => typeof a === 'number' ? lerp(a, b, k) : Array.isArray(a) ? a.map((v, i) => lerpAny(v, b[i], k)) : Object.fromEntries(Object.keys(a).map(n => [n, lerpAny(a[n], b[n], k)]));
const keyed = (t, keys) => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [a, A] = keys[i - 1], [b, C, ease] = keys[i], u = (t - a) / (b - a), k = ease === 'in' ? u * u : ease === 'out' ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u); return lerpAny(A, C, k); } return keys[keys.length - 1][1]; };
const clip = (name, dur, loop, fps, pose) => rig.clip(name, { dur, loop, frames: Math.max(2, Math.round(dur * fps)), pose(t, P) { P.clipName = name; trail(P); pose(t, P); } });

// --- standing ---
const stand = (P, t = 0) => { const b = TAUs(t), c = TAUs(t + .2); body(P, { hips: [-.030 + .004 * TAUs(t * 1), -.011 - .003 * b, .012], hr: [.03, -.06, .055], sp: [.05, .03, -.05], ch: [.015 + .018 * b, .06, -.045], nk: [.04, .02, .02], hd: [-.07 - .010 * b, .04 + .03 * c, .03] }); foot(P, 'L', .150, .070, { yaw: .42 }); foot(P, 'R', -.105, -.020, { yaw: -.16 }); arms(P, [.06 + .010 * b, 0, .175 + .012 * b, -.30], [.00 - .012 * b, 0, -.165 - .012 * b, -.36]); };
clip('idle', 4, true, 9, (t, P) => stand(P, t));
const rub = (P, t) => { stand(P, t); P.neck.x = .22; P.head.x = .16; P.head.y = -.10; P.head.z = -.10; const w = .012 * TAUs(t * 5); hand(P, 'L', [.075 + w, 1.485 + w * .6, -.085], [-1, .05, -.25], [0, -1, .1], [1, .55, .55]); };
clip('idle2', 6, true, 10, (t, P) => { const A = take(Q => { stand(Q, t); trail(Q); const look = wave(t, [[0, 0], [.10, .55], [.25, .62], [.38, -.50], [.50, -.55], [.62, 0], [.85, 0]]); Q.head.y = look * .75; Q.neck.y = look * .45; Q.chest.y = .06 + look * .25; Q.head.x = -.04; }), C = take(Q => { rub(Q, t); trail(Q); }); put(P, mixed(A, C, soft(.60, .69, t) * (1 - soft(.87, .97, t)))); });

// --- walking: the foot on the ground moves back at a steady speed. stride = way of the foot on the ground, part = share of the time on the ground ---
function step(P, S, p, o) { p -= Math.floor(p); const { front, back, part } = o, s = S === 'L' ? 1 : -1, x = (o.x ?? .075) * s, yaw = (o.yaw ?? .10) * s; let z, pitch, lift = 0;
  if (p < part) { const u = p / part; z = lerp(front, -back, u); pitch = u < .16 ? lerp(-(o.heel ?? .26), 0, u / .16) : u > .62 ? (o.toe ?? .55) * soft(.62, 1.15, u) : 0; }
  else { const u = (p - part) / (1 - part), k = u * u * (3 - 2 * u); z = lerp(-back, front, k); lift = (o.lift ?? .07) * Math.sin(Math.PI * clamp(u * 1.02, 0, 1)) ** 1.2; const p0 = (o.toe ?? .55) * soft(.62, 1.15, 1); pitch = u < .35 ? lerp(p0, o.kick ?? .75, u / .35) : lerp(o.kick ?? .75, -(o.heel ?? .26), soft(.35, .95, u)); }
  foot(P, S, x, z + (o.z || 0), { yaw, pitch, lift }); }
const WALK = { front: .34, back: .36, part: .60 };                       // 0.70 m in 0.60 of 1.04 s: 1.12 m/s
const legs = (P, t, o) => { step(P, 'L', t, o); step(P, 'R', t + .5, o); };
clip('walk', 1.04, true, 24, (t, P) => { const c = TAUc(t), bob = -Math.cos((t - .06) * 2 * TAU); body(P, { hips: [.022 * TAUc(t - .30), -.040 + .014 * bob, 0], hr: [.03, -.11 * c, .035 * TAUc(t - .30)], sp: [.02, .06 * c, -.03 * TAUc(t - .30)], ch: [.03, .15 * c, 0], nk: [.03, -.05 * c, 0], hd: [-.05 + .012 * bob, -.05 * c, 0] }); legs(P, t, WALK); arms(P, [.40 * c + .02, 0, .15, -.30 - .16 * (1 - c) * .5], [-.30 * c + .02, 0, -.16, -.34 - .10 * (1 + c) * .5]); });
const RUN = { front: .30, back: .47, part: .37, lift: .30, toe: .95, kick: 1.25, heel: .12, x: .06, yaw: .06 };   // 0.77 m in 0.37 of 0.62 s: 3.36 m/s
clip('run', .62, true, 30, (t, P) => { const c = TAUc(t - .02), bob = -Math.cos((t - .16) * 2 * TAU); body(P, { hips: [.012 * TAUc(t - .18), -.075 + .030 * bob, 0], hr: [.14, -.20 * c, .03 * TAUc(t - .18)], sp: [.08, .13 * c, 0], ch: [.08, .30 * c, 0], nk: [-.10, -.12 * c, 0], hd: [-.14 - .02 * bob, -.11 * c, 0] }); legs(P, t, RUN); arms(P, [.72 * c + .12, 0, .16, -1.45 - .25 * c], [-.55 * c + .12, 0, -.20, -1.15 + .20 * c]); P.gun.m = rmul(euler([.55, 0, 0]), TRAIL); [P.gun.px, P.gun.py, P.gun.pz] = mul(rot(P.gun.m, [0, .05, .215]), -1); });
clip('walkSack', 1.16, true, 22, (t, P) => { const c = TAUc(t), bob = -Math.cos((t - .06) * 2 * TAU); body(P, { hips: [.026 * TAUc(t - .30), -.070 + .014 * bob, -.03], hr: [.14, -.08 * c, .04 * TAUc(t - .30)], sp: [.14, .05 * c, -.02], ch: [.10, .08 * c, -.03], nk: [-.10, -.02 * c, .05], hd: [-.18 + .015 * bob, -.03 * c, .04] }); legs(P, t, { ...WALK, front: .30, back: .33 }); arms(P, [.30 * c - .02, 0, .20, -.42], [0, 0, 0, 0]); const h = P.where('sack'), g = add(h.t, rot(h.r, [-.108, .185, .305])); hand(P, 'R', g, rot(h.r, [.55, .75, -.35]), rot(h.r, [.35, .35, 1]), [-.5, -1, .1]); });
const boxArms = P => { const c = P.where('chest'), p = (x, y, z) => add(c.t, rot(c.r, [x, y, z])); for (const [S, s] of [['L', 1], ['R', -1]]) hand(P, S, p(s * .185, -.235, .385), [-s * .55, .10, .85], [s * .75, .2, .5], [s * .8, -1, -.5]); };
clip('carryBox', 1.10, true, 22, (t, P) => { const c = TAUc(t), bob = -Math.cos((t - .06) * 2 * TAU); body(P, { hips: [.022 * TAUc(t - .30), -.050 + .012 * bob, .0], hr: [-.02, -.08 * c, .03 * TAUc(t - .30)], sp: [-.06, .04 * c, 0], ch: [-.02, .04 * c, 0], nk: [.05, 0, 0], hd: [.02 + .01 * bob, 0, 0] }); legs(P, t, { ...WALK, front: .29, back: .31 }); boxArms(P); });

// --- the rifle at the shoulder ---
const GF = norm([.10, -.36, .93]), GT = [0, .93, .36], LF = norm([-.80, .30, .50]), LT = [.60, 0, .80];
const AIM = { hips: [.005, -.045, .0], hr: [.05, -.52, 0], sp: [.05, -.08, 0], ch: [.06, -.06, .02], hd: [.10, .02, .15], O: [-.084, 1.432, .285], G: [0, 0, 0], L: [.125, .20, .22, 0], R: [-.150, -.175, -.80, 0], free: 0, H: [-.10, 1.40, .20], Hf: [.1, -.36, .93], Ht: [0, .93, .36], slide: 0, eR: [-.95, -.62, -.15], eL: [.30, -1, .05] };
function gunPose(P, q) {
  P.pistol.py = P.pistol.pz = 0; body(P, q); foot(P, 'L', q.L[0], q.L[1], { yaw: q.L[2], pitch: q.L[3] }); foot(P, 'R', q.R[0], q.R[1], { yaw: q.R[2], pitch: q.R[3] });
  P.head.world = euler(q.hd); P.neck.x = .22; P.neck.y = -(q.hr[1] + q.sp[1] + q.ch[1]) * .45; const G = euler(q.G), at2 = p => add(q.O, rot(G, p));
  if (q.two) hand(P, 'L', at2([.020, -.016, .024]), rot(G, norm([-.80, .05, .60])), rot(G, norm([.10, .85, .50])), q.eL); else hand(P, 'L', at2([.002, .036, .215 + q.slide]), rot(G, LF), rot(G, LT), q.eL); hand(P, 'R', mix(q.O, q.H, q.free), mix(rot(G, GF), q.Hf, q.free), mix(rot(G, GT), q.Ht, q.free), q.eR); hold(P, 'gun', q.O, G);
}
const breathe = (q, t, k = 1) => ({ ...q, O: add(q.O, [.0015 * k * TAUs(t), .0035 * k * TAUs(t + .15), 0]), ch: add(q.ch, [.010 * k * TAUs(t), 0, 0]), hd: add(q.hd, [.004 * TAUs(t + .3), 0, 0]) });
clip('aim', 3, true, 8, (t, P) => gunPose(P, breathe(AIM, t)));
clip('aimWalk', .96, true, 24, (t, P) => { const bob = -Math.cos((t - .06) * 2 * TAU), q = { ...AIM, hips: [.018 * TAUc(t - .30), -.070 + .009 * bob, .02], hr: [.08, -.42 - .05 * TAUc(t), 0], sp: [.05, -.12 + .03 * TAUc(t), 0], ch: [.05, -.12 + .02 * TAUc(t), .02], O: [-.088 + .008 * TAUc(t - .3), 1.404 + .008 * bob, .300], G: [.006 * bob, .008 * TAUs(t), 0] }; gunPose(P, q); legs(P, t, { front: .25, back: .25, part: .62, lift: .05, x: .085, yaw: .22, toe: .40, kick: .5, heel: .16 }); });   // 0.50 m in 0.62 of 0.96 s: 0.84 m/s
const DOWNWARD = { ...AIM, hips: [.005, -.055, -.05], hr: [.20, -.50, 0], sp: [.16, -.08, 0], ch: [.14, -.08, .02], hd: [.42, .02, .06], O: [-.128, 1.318, .345], G: [.436, 0, 0], L: [.125, .22, .22, 0], R: [-.150, -.20, -.80, 0] };
clip('aimDown', 3, true, 8, (t, P) => gunPose(P, breathe(DOWNWARD, t)));
clip('shoot', .18, false, 50, (t, P) => { const k = t <= 0 ? 0 : t < .24 ? t / .24 : Math.max(0, 1 - (t - .24) / .76) ** 1.7; gunPose(P, { ...AIM, O: add(AIM.O, [0, .014 * k, -.048 * k]), G: [-.095 * k, .012 * k, 0], ch: add(AIM.ch, [-.075 * k, -.05 * k, 0]), hr: add(AIM.hr, [-.02 * k, 0, 0]), hd: add(AIM.hd, [-.05 * k, 0, .03 * k]), hips: add(AIM.hips, [0, 0, -.012 * k]) }); });
const LOW = { ...AIM, hr: [.05, -.40, 0], hd: [.34, -.10, .06], O: [-.130, 1.235, .235], G: [-.30, .30, .30], eR: [-.8, -.8, -.4] }, bolt = [-.215, 1.300, .245], far = (o) => ({ ...LOW, free: 1, ...o });
const RELOAD = [[0, AIM], [.13, { ...LOW }], [.20, far({ H: bolt, Hf: [.45, .1, .9], Ht: [.2, 1, .1] })], [.28, far({ H: add(bolt, [.0, .03, -.10]), Hf: [.45, .2, .9], Ht: [.2, 1, 0], G: [-.36, .30, .20] }), 'out'],
  [.42, far({ H: [-.195, .965, .115], Hf: [.35, -.9, .3], Ht: [.2, .3, 1], hd: [.42, -.35, .06], hr: [.08, -.34, 0] })], [.48, far({ H: [-.195, .945, .125], Hf: [.35, -.9, .3], Ht: [.2, .3, 1], hd: [.42, -.30, .06], hr: [.08, -.34, 0] })], [.62, far({ H: [-.150, 1.395, .300], Hf: [.35, -.55, .75], Ht: [.6, .6, .2] })], [.69, far({ H: [-.145, 1.345, .305], Hf: [.35, -.65, .7], Ht: [.6, .6, .2], O: [-.130, 1.215, .235] }), 'in'],
  [.77, far({ H: add(bolt, [.0, .03, -.09]), Hf: [.45, .2, .9], Ht: [.2, 1, 0] })], [.83, far({ H: add(bolt, [.0, 0, .02]), Hf: [.45, .0, .9], Ht: [.2, 1, 0], G: [-.27, .30, .32] }), 'in'], [.90, { ...LOW, O: [-.115, 1.30, .25], G: [-.15, .15, .15], hd: [.22, -.04, .13] }], [1, AIM]];
clip('reload', 1.8, false, 24, (t, P) => gunPose(P, keyed(t, RELOAD)));
// the pistol in both hands. The game takes these by itself for everybody who holds one (puppet.ts)
const PAIM = { ...AIM, two: 1, hr: [.05, -.16, 0], sp: [.05, -.04, 0], ch: [.06, -.02, 0], hd: [.08, .02, .02], O: [-.020, 1.425, .430], L: [.110, .16, .16, 0], R: [-.130, -.120, -.45, 0], eR: [-.75, -1, -.1], eL: [.75, -1, -.1] }, PDOWN = { ...PAIM, hips: [.005, -.055, -.05], hr: [.18, -.16, 0], sp: [.14, -.04, 0], ch: [.14, -.02, 0], hd: [.42, .02, .02], O: [-.020, 1.235, .455], G: [.436, 0, 0] }, PLOW = { ...PAIM, hd: [.30, -.02, .02], O: [-.030, 1.250, .300], G: [-.45, .10, .20] };
clip('aim_p', 3, true, 8, (t, P) => gunPose(P, breathe(PAIM, t)));
clip('aimWalk_p', .96, true, 24, (t, P) => { const bob = -Math.cos((t - .06) * 2 * TAU); gunPose(P, { ...PAIM, hips: [.018 * TAUc(t - .30), -.070 + .009 * bob, .02], O: [-.020 + .006 * TAUc(t - .3), 1.400 + .008 * bob, .435] }); legs(P, t, { front: .25, back: .25, part: .62, lift: .05, x: .085, yaw: .12, toe: .40, kick: .5, heel: .16 }); });
clip('aimDown_p', 3, true, 8, (t, P) => gunPose(P, breathe(PDOWN, t)));
clip('shoot_p', .18, false, 50, (t, P) => { const k = t <= 0 ? 0 : t < .24 ? t / .24 : Math.max(0, 1 - (t - .24) / .76) ** 1.7; gunPose(P, { ...PAIM, O: add(PAIM.O, [0, .022 * k, -.030 * k]), G: [-.20 * k, 0, 0], ch: add(PAIM.ch, [-.04 * k, 0, 0]) }); });
clip('reload_p', 1.8, false, 24, (t, P) => gunPose(P, keyed(t, [[0, PAIM], [.18, PLOW], [.55, { ...PLOW, G: [-.55, .16, .34] }], [.80, PLOW], [1, PAIM]])));
// a bottle, a bomb or a bag held up in front
clip('holdUp', 3, true, 8, (t, P) => { stand(P, t); hand(P, 'R', [-.200, 1.235 + .004 * TAUs(t), .330], [.30, .10, .95], [.05, 1, .10], [-.6, -1, -.4]); });
const BACK = { ...AIM, hips: [-.02, -.075, -.07], hr: [.02, -.80, 0], sp: [.02, -.18, 0], ch: [.0, -.16, 0], hd: [.08, .0, .05], O: [-.235, 1.235, .070], G: [-1.05, .35, 0], L: [.12, .20, .22, 0], R: [-.15, -.20, -.80, 0], eR: [-1, -.3, -.6], eL: [.4, -1, .2] };
const HIT = { ...AIM, hips: [.02, -.085, .10], hr: [.16, .22, 0], sp: [.10, .16, 0], ch: [.10, .18, 0], hd: [.10, .05, .0], O: [-.060, 1.335, .455], G: [-2.05, .22, 0], L: [.12, .20, .22, 0], R: [-.15, -.16, -.55, .45], eR: [-1, -.1, 0], eL: [.7, -.8, .2] };
clip('melee', .5, false, 30, (t, P) => gunPose(P, keyed(t, [[0, AIM], [.30, BACK, 'out'], [.52, HIT, 'in'], [.62, { ...HIT, O: add(HIT.O, [.01, .02, .02]) }], [1, AIM]])));

// --- getting hurt, falling, lying ---
const lie = (P, up1, f1, up2, f2, up3, f3, hips) => { [P.hips.px, P.hips.py, P.hips.pz] = [hips[0], hips[1] - at.hips[1], hips[2]]; P.hips.world = upFront(up1, f1); P.spine.world = upFront(mix(up1, up2, .5), mix(f1, f2, .5)); P.chest.world = upFront(up2, f2); P.neck.world = upFront(mix(up2, up3, .5), mix(f2, f3, .5)); P.head.world = upFront(up3, f3); };
const fromChest = (P, p, b = 'chest') => { const c = P.where(b); return add(c.t, rot(c.r, p)); };
const wound = (P, k = 0) => { const c = P.where('spine').r; hand(P, 'R', fromChest(P, [-.060 + k, .075, .155], 'spine'), rot(c, [.95, -.25, -.10]), rot(c, [.2, .95, .2]), rot(c, [-1, -.5, .1])); };
const down = (P, t = 0) => { const b = TAUs(t); lie(P, [.36, .15, -.92], [-.50, .84, .05], [.40, .42 + .015 * b, -.80], [-.42, .72, .56], [.12, .90, -.34], [-.20, .22 + .05 * b, 1], [0, .150, -.02]); { const s = P.where('armL').t; hand(P, 'L', [s[0] + .20, .050, s[2] + .24], [.10, -.06, .95], [-.6, .8, .1], [.35, -1, -.55]); } footAt(P, 'L', [.250, .078, .600], [-.15, .25, -.95], [.86, .52, .1], [.85, .55, .3]); foot(P, 'R', -.085, .470 + .012 * b, { yaw: -.12, knee: [-.25, 1, .35] }); wound(P, .004 * b); trail(P); };
clip('down', 3.2, true, 9, (t, P) => { down(P, t); P.jaw.x = .06 + .05 * TAUs(t); });
const STAND = take(P => { stand(P, 0); trail(P); }), DOWN = take(P => down(P, 0));
clip('hurt', .35, false, 30, (t, P) => { const k = t < .28 ? soft(0, .28, t) : 1 - soft(.28, 1, t); put(P, mixed(STAND, take(Q => { trail(Q); body(Q, { hips: [-.02, -.085, -.060], hr: [-.10, .22, .05], sp: [.16, .12, -.10], ch: [.24, .16, -.12], nk: [.10, -.10, 0], hd: [.18, -.22, -.12] }); foot(Q, 'L', .150, .070, { yaw: .42 }); foot(Q, 'R', -.105, -.020, { yaw: -.16 }); arms(Q, [-.35, 0, .50, -1.2], [-.25, 0, -.42, -1.0]); Q.jaw.x = .2; }), k)); });
const BUCKLE = take(P => { trail(P); body(P, { hips: [.05, -.40, -.16], hr: [.10, .15, -.12], sp: [.22, .06, -.08], ch: [.26, .05, -.06], nk: [.05, 0, 0], hd: [.05, -.05, -.05] }); foot(P, 'L', .170, .11, { yaw: .40, pitch: .20 }); foot(P, 'R', -.120, .06, { yaw: -.16, pitch: .30 }); hand(P, 'L', [.40, .55, -.22], [.3, -.9, -.2], [-.3, 0, 1], [.7, .2, -1]); wound(P); });
const SEAT = take(P => { trail(P); lie(P, [.18, .72, -.66], [-.25, .55, .75], [.26, .90, -.30], [-.22, .28, .95], [.05, 1, .0], [-.05, 0, 1], [.02, .150, -.12]); hand(P, 'L', [.42, .060, -.30], [.35, -.6, .5], [-.6, .3, .8], [.6, .4, -1]); foot(P, 'L', .190, .43, { yaw: .5, knee: [.5, 1, .2] }); foot(P, 'R', -.095, .42, { yaw: -.12, knee: [-.2, 1, .3] }); wound(P); });
clip('fallDown', .7, false, 30, (t, P) => put(P, through(t, [[0, STAND], [.34, BUCKLE, 'in'], [.62, SEAT], [1, DOWN, 'out']])) || ground(P));
const KNEEL = take(P => { trail(P); body(P, { hips: [.0, -.415, -.10], hr: [.30, .05, 0], sp: [.22, 0, 0], ch: [.16, .04, 0], nk: [-.10, 0, 0], hd: [-.18, 0, 0] }); foot(P, 'L', .150, .24, { yaw: .16 }); footAt(P, 'R', [-.110, .180, -.42], [0, .64, .77], [0, -.80, .60], [-.1, -.6, 1]); hand(P, 'L', [.14, .565, .30], [-.25, -.35, .9], [-.9, .1, .1], [.9, .3, -.6]); arms(P, [P.armL.x, 0, 0, 0], [-.25, 0, -.22, -.55]); });
const RISE = take(P => { trail(P); body(P, { hips: [.03, -.20, -.04], hr: [.28, .02, 0], sp: [.20, 0, 0], ch: [.12, 0, 0], nk: [-.10, 0, 0], hd: [-.16, 0, 0] }); foot(P, 'L', .150, .14, { yaw: .32 }); foot(P, 'R', -.105, -.14, { yaw: -.16, pitch: .5 }); hand(P, 'L', [.15, .70, .27], [-.2, -.45, .9], [-.9, .1, .1], [.9, .3, -.6]); arms(P, [0, 0, 0, 0], [.05, 0, -.20, -.45]); });
clip('getUp', 1, false, 30, (t, P) => put(P, through(t, [[0, DOWN], [.26, SEAT], [.55, KNEEL], [.76, RISE], [1, STAND]])) || ground(P));
const DEAD = take(P => { trail(P); lie(P, [.10, .02, -1], [.22, 1, 0], [.16, .035, -1], [.10, 1, .03], [.02, .06, -1], [.72, .72, .05], [0, .128, .02]); hand(P, 'L', [.66, .045, -.62], [.75, .02, -.65], [.4, .5, .4], [-.3, .3, 1]); hand(P, 'R', [-.42, .045, -.12], [-.45, -.05, .9], [.5, .6, .3], [-1, .3, -.3]); footAt(P, 'L', [.18, .075, .775], [-.05, .02, -1], [.62, .78, .05], [.3, 1, 0]); footAt(P, 'R', [-.25, .085, .655], [.15, .1, -1], [-.80, .60, .10], [-1, .55, .2]); });
const STRUCK = take(P => { trail(P); body(P, { hips: [-.02, -.06, -.07], hr: [-.16, .20, .04], sp: [-.14, .10, 0], ch: [-.20, .12, .04], nk: [-.10, -.1, 0], hd: [-.22, -.1, .10] }); foot(P, 'L', .150, .09, { yaw: .42 }); foot(P, 'R', -.105, -.02, { yaw: -.16 }); arms(P, [-.55, 0, .75, -.70], [-.35, 0, -.65, -.80]); P.jaw.x = .25; });
const COLLAPSE = take(P => { trail(P); body(P, { hips: [.02, -.52, -.13], hr: [-.40, .22, .06], sp: [.05, .10, 0], ch: [.10, .08, .04], nk: [.12, 0, 0], hd: [.20, .1, .15] }); foot(P, 'L', .170, .20, { yaw: .45, knee: [.4, .5, 1] }); foot(P, 'R', -.140, .13, { yaw: -.30, pitch: .25, knee: [-.4, .4, 1] }); arms(P, [-.10, 0, .62, -.60], [.15, 0, -.60, -.55]); });
clip('die', .9, false, 30, (t, P) => { put(P, through(t, [[0, STAND], [.17, STRUCK, 'out'], [.44, COLLAPSE, 'in'], [.74, DEAD, 'in'], [1, DEAD]])); const b = bump(t, .84, .09); P.hips.py += .012 * b; ground(P); });
clip('pinned', 1.1, true, 18, (t, P) => { const a = TAUs(t), b = TAUs(t + .3), c = TAUs(t * 2); trail(P); lie(P, [.05 + .09 * a, .04, -1], [.20 * a, 1, .06], [.10 * b, .18 + .06 * c, -1], [.30 * a, 1, .18], [.14 * a, .46, -.9], [.40 * b, .9, .42], [.02 * a, .130 + .008 * c, .0]);
  hand(P, 'L', [.150 + .05 * b, .585 + .055 * a, -.345 + .04 * b], [-.15, 1, .35], [-1, -.1, 0], [1, .1, .5]); hand(P, 'R', [-.150 + .05 * a, .575 + .055 * TAUs(t + .55), -.345 - .04 * a], [.15, 1, .35], [1, -.1, 0], [-1, .1, .5]);
  foot(P, 'L', .160, .42 + .05 * a, { yaw: .15, lift: .10 * Math.max(0, b), knee: [.35, 1, .2] }); footAt(P, 'R', [-.150, .21 + .13 * TAUs(t + .25), .58 + .11 * TAUs(t + .5)], [.05, .5, -.85], [-.1, .85, .5], [-.3, 1, .2]); P.jaw.x = .22 + .08 * c; });

// --- helping, building, gardening ---
clip('revive', 1.5, true, 18, (t, P) => { const a = TAUs(t * 2), b = TAUs(t); body(P, { hips: [0, -.430, -.02], hr: [.54, .02 * b, 0], sp: [.36, .03 * b, 0], ch: [.28 + .035 * a, .04 * b, 0], nk: [-.05, 0, 0], hd: [-.10 + .03 * b, .12 * b, 0] }); foot(P, 'L', .190, .26, { yaw: .30, knee: [.45, .2, 1] }); footAt(P, 'R', [-.120, .180, -.40], [0, .64, .77], [0, -.80, .60], [-.1, -.6, 1]); hand(P, 'L', [.040, .285 - .022 * a, .580], [-.55, -.62, .55], [-.35, .3, .85], [1, .4, -.4]); hand(P, 'R', [-.045 + .012 * b, .320 - .022 * a, .565 + .02 * b], [.45, -.68, .55], [.4, .4, .8], [-1, .4, -.4]); });
// upKey: hammer behind the ear, hitKey: handle level, head on the nail at 1.0 m
const nail = [-.115, 1.00, .505];
clip('hammer', .92, true, 26, (t, P) => { const k = wave(t, [[0, 0], [.30, .92], [.44, 1], [.60, .0], [.66, .06], [.74, 0], [.88, 0]]), kk = clamp(k, 0, 1.05); body(P, { hips: [.01, -.050 - .02 * (1 - kk), .0], hr: [.08 + .05 * (1 - kk), -.16 * kk, 0], sp: [.08 + .07 * (1 - kk), -.10 * kk, 0], ch: [.06 + .06 * (1 - kk), -.18 * kk, 0], nk: [.12, .14 * kk, 0], hd: [.16, .20 * kk - .02, 0] }); foot(P, 'L', .150, .13, { yaw: .25 }); foot(P, 'R', -.140, -.10, { yaw: -.45 });
  const f = norm(lerpAny([.06, -.90, .42], [.20, .25, .95], kk)), th = norm(lerpAny([.0, .40, .92], [.10, .97, -.22], kk)), y = mul(f, -1), z = norm(sub(th, mul(y, dot(th, y)))); void z; const hit = sub(nail, add(mul(norm(sub(th, mul(f, dot(th, f)))), .188), mul(f, .072))), c = lerpAny(hit, [-.255, 1.370, .200], kk); hand(P, 'R', c, f, th, [-1, -.55, -.35]); hand(P, 'L', [.060, .995, .470], [-.55, -.35, .75], [-.60, .55, .3], [.9, -.7, -.2]); });
const spadeAt = (P, q) => { const z = norm(q.dir), y = norm(sub(q.n, mul(z, dot(q.n, z)))), x = cross(y, z), R = cols(x, y, z), D = sub(q.O, mul(z, .43)); hand(P, 'R', q.O, add(mul(y, -.55), add(mul(x, .75), mul(z, .15))), z, [-.9, -.1, -.5]); hand(P, 'L', D, add(mul(z, .55), mul(y, -.80)), mul(x, -1), [1, .1, -.7]); hold(P, 'spade', q.O, R); };
const tip = (p, d) => sub(p, mul(norm(d), .70)), D1 = { hips: [0, -.10, -.02], hr: [.24, 0, 0], sp: [.20, 0, 0], ch: [.16, .05, 0], hd: [.10, 0, 0], O: [-.05, .70, .36], dir: [.02, -.86, .51], n: [0, .5, .86], L: [.150, .15, .25, 0], R: [-.150, -.12, -.45, 0] };
const DIG = [[0, D1], [.13, { ...D1, O: add(D1.O, [0, .05, -.01]) }], [.26, { ...D1, hips: [0, -.21, .04], hr: [.44, 0, 0], sp: [.32, 0, 0], O: tip([-.03, -.085, .70], [.02, -.86, .51]) }, 'in'], [.42, { ...D1, hips: [0, -.27, -.05], hr: [.52, 0, 0], sp: [.36, 0, 0], ch: [.24, .05, 0], dir: [.02, -.52, .85], O: tip([-.03, .02, .77], [.02, -.52, .85]) }], [.58, { ...D1, hips: [.03, -.12, -.04], hr: [.26, .25, 0], sp: [.18, .16, 0], ch: [.14, .20, 0], dir: [.42, -.16, .89], n: [-.1, 1, .15], O: [.02, .74, .36] }], [.68, { ...D1, hips: [.05, -.08, -.02], hr: [.18, .45, 0], sp: [.12, .25, 0], ch: [.10, .30, 0], dir: [.80, -.05, .60], n: [.45, .85, -.25], O: [.14, .80, .34] }, 'out'], [.80, { ...D1, hips: [.03, -.08, -.02], hr: [.18, .28, 0], sp: [.14, .15, 0], ch: [.12, .18, 0], dir: [.45, -.45, .77], n: [.1, .85, .5], O: [.04, .76, .35] }], [1, D1]];
clip('dig', 2.4, true, 15, (t, P) => { const q = keyed(t, DIG); body(P, q); foot(P, 'L', q.L[0], q.L[1], { yaw: q.L[2] }); foot(P, 'R', q.R[0], q.R[1], { yaw: q.R[2] }); spadeAt(P, q); });

// --- resting ---
const sit = (P, t, o = {}) => { const b = TAUs(t); body(P, { hips: [0, -.375, 0], hr: [.20, 0, .02], sp: [.24 + .010 * b, 0, 0], ch: [.20 + .016 * b, o.turn || 0, -.02], nk: [-.05, (o.turn || 0) * .6 + (o.look || 0) * .4, 0], hd: [-.10 - .010 * b + (o.nod || 0), (o.look || 0) * .7, (o.tilt || 0)] }); foot(P, 'L', .180, .43, { yaw: .28, knee: [.25, .3, 1] }); foot(P, 'R', -.165, .36, { yaw: -.22, knee: [-.22, .3, 1] }); };
const rest = (P, S) => { const s = S === 'L' ? 1 : -1; hand(P, S, [s * .045, .520 + (s > 0 ? .012 : 0), .555 + (s > 0 ? .035 : 0)], [-s * .55, -.45, .7], [-s * .25, .8, .5], [s * 1, -.35, -.35]); };
clip('sit', 4.4, true, 7, (t, P) => { sit(P, t, { look: .10 * TAUs(t) }); rest(P, 'L'); rest(P, 'R'); });
clip('sitTalk', 5, true, 10, (t, P) => { const g = wave(t, [[0, 0], [.10, 0], [.18, 1], [.28, .75], [.36, 1], [.46, .1], [.55, 0], [.75, 0]]), n = wave(t, [[0, 0], [.6, 0], [.66, .12], [.72, 0], [.78, .10], [.85, 0]]), l = wave(t, [[0, .45], [.4, .55], [.6, .30], [.85, .40]]); const A = take(Q => { trail(Q); sit(Q, t, { turn: .12 + .08 * g, look: l, nod: n - .05 * g, tilt: .05 * g }); rest(Q, 'L'); rest(Q, 'R'); Q.jaw.x = .10 * clamp(g, 0, 1) * (.5 + .5 * Math.sin(t * 90)); }), C = take(Q => { trail(Q); sit(Q, t, { turn: .12 + .08 * g, look: l, nod: n - .05 * g, tilt: .05 * g }); hand(Q, 'L', [.250, .835 + .035 * TAUs(t * 5), .520], [-.05, .30, .95], [.75, .65, 0], [.7, -1, -.4]); rest(Q, 'R'); Q.jaw.x = .10 * clamp(g, 0, 1) * (.5 + .5 * Math.sin(t * 90)); }); put(P, mixed(A, C, clamp(g, 0, 1))); });
clip('wave', 1.2, false, 24, (t, P) => { const k = soft(0, .26, t) * (1 - soft(.76, 1, t)), s = TAUs((t - .24) / .19); put(P, mixed(STAND, take(Q => { trail(Q); stand(Q, 0); Q.chest.z = .04; Q.chest.y = .02; Q.head.z = -.06; Q.head.x = -.06; hand(Q, 'L', [.390 + .110 * s, 1.745 - .020 * Math.abs(s), .130], [.10 + .46 * s, 1, .05], [-1, .15, .05], [.8, -1, -.1]); }), k)); });
clip('warm', 4, true, 9, (t, P) => { const b = TAUs(t), r = wave(t, [[0, 0], [.55, 0], [.64, 1], [.80, 1], [.90, 0]]), w = .02 * TAUs(t * 9) * r; body(P, { hips: [.022 * b, -.035, -.01], hr: [.07, 0, .03 * b], sp: [.09, 0, -.03 * b], ch: [.10 + .012 * TAUs(t + .2), 0, -.01], nk: [.10, 0, 0], hd: [.12, .08 * b, .02 * b] }); foot(P, 'L', .125, .03, { yaw: .28 }); foot(P, 'R', -.125, -.01, { yaw: -.26 });
  for (const [S, s] of [['L', 1], ['R', -1]]) hand(P, S, mix([s * .150, 1.030 + .010 * b * s, .435], [s * .034, 1.055, .400 + w * s], r), mix([-s * .10, .30, .95], [-s * .12, .35, .90], r), mix([-s, .05, .1], [-s * .25, 1, -.2], r), [s * .9, -1, -.3]); });

const UNJAM = [[0, AIM], [.14, { ...LOW, G: [-.20, .30, .75] }], [.24, far({ H: bolt, Hf: [.45, .1, .9], Ht: [.2, 1, .1], G: [-.20, .30, .75] })], [.34, far({ H: add(bolt, [.0, .03, -.10]), Hf: [.45, .2, .9], Ht: [.2, 1, 0], G: [-.24, .30, .85] }), 'out'], [.44, far({ H: add(bolt, [.0, 0, .02]), Hf: [.45, .0, .9], Ht: [.2, 1, 0], G: [-.14, .30, .75] }), 'in'], [.56, far({ H: add(bolt, [.0, .03, -.10]), Hf: [.45, .2, .9], Ht: [.2, 1, 0], G: [-.24, .30, .85] }), 'out'], [.66, far({ H: add(bolt, [.0, 0, .02]), Hf: [.45, .0, .9], Ht: [.2, 1, 0], G: [-.14, .30, .70] }), 'in'], [.82, { ...LOW, O: [-.115, 1.30, .25], G: [-.15, .15, .25], hd: [.22, -.04, .13] }], [1, AIM]];

// --- low behind cover: the same poses 38 cm lower, the right knee on the ground ---
const LOWER = .375, lowered = q => ({ ...q, hips: add(q.hips, [0, -LOWER, -.02]), O: add(q.O, [0, -LOWER, 0]), H: add(q.H, [0, -LOWER, 0]), L: [.155, .27, .16, 0] });
const kneelR = P => footAt(P, 'R', [-.135, .180, -.42], [0, .64, .77], [0, -.80, .60], [-.25, -.6, 1]);
const lowPose = (P, q) => { gunPose(P, lowered(q)); kneelR(P); };
const recoilAt = t => t <= 0 ? 0 : t < .24 ? t / .24 : Math.max(0, 1 - (t - .24) / .76) ** 1.7;
const lowWalk = (P, t, q, x) => { const bob = -Math.cos((t - .06) * 2 * TAU); gunPose(P, { ...lowered(q), hips: [.016 * TAUc(t - .30), -.395 + .010 * bob, -.03], hr: [.30, q.hr[1] * .7 - .04 * TAUc(t), 0], sp: [.14, -.10, 0], ch: [-.02, -.10, .02], O: add(q.O, [.004 * TAUc(t - .3), -LOWER + .02 + .008 * bob, .05]) }); legs(P, t, { front: .24, back: .24, part: .64, lift: .05, x: .115, yaw: .26, toe: .75, kick: .75, heel: .10 }); };
clip('crouch', 3, true, 8, (t, P) => lowPose(P, breathe({ ...LOW, hr: [.12, -.34, 0], sp: [.12, -.08, 0], hd: [.10, .06, .05] }, t)));
clip('crouchWalk', 1.0, true, 24, (t, P) => lowWalk(P, t, { ...LOW, hd: [.10, .04, .05] }));
clip('crouchAim', 3, true, 8, (t, P) => lowPose(P, breathe(AIM, t)));
clip('crouchShoot', .18, false, 50, (t, P) => { const k = recoilAt(t); lowPose(P, { ...AIM, O: add(AIM.O, [0, .014 * k, -.048 * k]), G: [-.095 * k, .012 * k, 0], ch: add(AIM.ch, [-.075 * k, -.05 * k, 0]), hd: add(AIM.hd, [-.05 * k, 0, .03 * k]) }); });
clip('crouchReload', 1.8, false, 24, (t, P) => { gunPose(P, keyed(t, RELOAD.map(([a, q, e]) => [a, lowered(q), e]))); kneelR(P); });
clip('crouch_p', 3, true, 8, (t, P) => lowPose(P, breathe({ ...PLOW, hd: [.10, .02, .02] }, t)));
clip('crouchWalk_p', 1.0, true, 24, (t, P) => lowWalk(P, t, { ...PLOW, hd: [.10, .02, .02] }));
clip('crouchAim_p', 3, true, 8, (t, P) => lowPose(P, breathe(PAIM, t)));
clip('crouchShoot_p', .18, false, 50, (t, P) => { const k = recoilAt(t); lowPose(P, { ...PAIM, O: add(PAIM.O, [0, .022 * k, -.030 * k]), G: [-.20 * k, 0, 0], ch: add(PAIM.ch, [-.04 * k, 0, 0]) }); });
clip('crouchReload_p', 1.8, false, 24, (t, P) => lowPose(P, keyed(t, [[0, PAIM], [.18, PLOW], [.55, { ...PLOW, G: [-.55, .16, .34] }], [.80, PLOW], [1, PAIM]])));
// --- shot from behind: on the knees, then on the face. The head ends in front (+z) ---
const PUNCHED = take(P => { trail(P); body(P, { hips: [.02, -.07, .09], hr: [.10, -.16, -.03], sp: [-.12, -.08, 0], ch: [-.24, -.10, -.04], nk: [-.10, 0, 0], hd: [-.28, .1, -.08] }); foot(P, 'L', .150, .12, { yaw: .30 }); foot(P, 'R', -.105, -.06, { yaw: -.16, pitch: .35 }); arms(P, [.55, 0, .60, -.45], [.45, 0, -.62, -.55]); P.jaw.x = .25; });
const KNEES = take(P => { trail(P); body(P, { hips: [.02, -.50, .10], hr: [.42, -.10, 0], sp: [.22, -.06, 0], ch: [.24, -.06, .06], nk: [.10, 0, 0], hd: [.10, .1, .12] }); footAt(P, 'L', [.140, .150, -.34], [0, .64, .77], [0, -.80, .60], [.15, -.6, 1]); footAt(P, 'R', [-.150, .150, -.38], [0, .64, .77], [0, -.80, .60], [-.2, -.6, 1]); arms(P, [.10, 0, .30, -.35], [.22, 0, -.40, -.45]); P.jaw.x = .2; });
const PRONE = take(P => { trail(P); lie(P, [-.07, .02, 1], [.16, -1, .03], [-.03, .01, 1], [.05, -1, .02], [.04, -.04, 1], [.86, -.48, .04], [0, .125, .30]); hand(P, 'L', [.375, .045, 1.10], [-.25, -.04, 1], [-1, .05, -.2], [1, .25, -.3]); hand(P, 'R', [-.44, .050, .30], [-.28, -.06, -1], [.7, -.5, .1], [-1, .5, .1]); footAt(P, 'L', [.15, .100, -.525], [0, -.75, .65], [.25, -.3, -.92], [.25, -1, .1]); footAt(P, 'R', [-.29, .100, -.36], [.05, -.75, .65], [-.55, -.3, -.80], [-1, -.35, .2]); hold(P, 'gun', [-.50, .045, .46], cols([0, 1, 0], norm([-1, 0, -.35]), norm([-.35, 0, 1]))); });
clip('dieFront', 1.0, false, 30, (t, P) => { put(P, through(t, [[0, STAND], [.15, PUNCHED, 'out'], [.44, KNEES, 'in'], [.74, PRONE, 'in'], [1, PRONE]])); P.hips.py += .010 * bump(t, .83, .08); ground(P); });
// --- a machine at breast height (sentry gun, pump, console): scrape, wipe, knock ---
clip('fix', 1.2, true, 20, (t, P) => { const a = TAUs(t * 3), k = wave(t, [[0, 0], [.52, 0], [.62, 1], [.70, 0], [.78, 1], [.86, 0]]); body(P, { hips: [.015 * TAUs(t), -.060, .01], hr: [.16, -.10, 0], sp: [.12, -.04, 0], ch: [.10, -.06 - .05 * a * (1 - k), 0], nk: [.06, 0, 0], hd: [.10, -.08, .06] }); foot(P, 'L', .150, .20, { yaw: .25 }); foot(P, 'R', -.150, -.12, { yaw: -.35 }); hand(P, 'L', [.155, 1.330, .445], [-.45, .10, .9], [-.35, .9, .1], [.9, -.8, -.2]); hand(P, 'R', add([-.085 + .050 * a * (1 - k), 1.395 + .012 * TAUc(t * 3), .400], [-.02 * k, .06 * k, -.10 * k]), [.20, -.25, .95], [.30, .90, .30], [-1, -.75, -.2]); });
// --- the gun does not fire: tip it over, rack it twice, up again ---
clip('unjam', 1.5, false, 24, (t, P) => gunPose(P, keyed(t, UNJAM)));

// ---------- save ----------
const SET = process.env.SET || 'people', chars = {}, only = process.env.ONLY ? process.env.ONLY.split(',') : null, T0 = Date.now();
for (const [name, make] of Object.entries(PEOPLE)) { if ((name.startsWith('raider_') ? 'raiders' : name.startsWith('suit_') ? 'suits' : 'people') !== SET || only && !only.includes(name)) continue; const p = make(); console.log(name); chars[name] = { rig: 'people', lent: SET === 'suits', height: p.height, looks: p.looks.map(l => ({ spare: '#80552F', metal: '#5E686B', skin2: p.stubble ? blend(l.skin, l.hair, .20) : blend(l.skin, '#7E3B2E', .42), ...l })), lods: finish(p.B, p.bare) }; }
saveModels(SET, { rigs: SET === 'suits' ? {} : { people: rig }, chars }, process.argv[2]);   // suits use the bones and clips of people.json
if (Object.keys(miss).length) console.log('hands that do not reach their place (metres):', JSON.stringify(miss));
{ const P = {}; scratch.clip('m', { dur: 1, frames: 2, pose(t, Q) { if (P.done) return; P.done = 1; Q.clipName = 'm'; gunPose(Q, AIM); const g = Q.where('gun'); console.log('muzzle in aim:', add(g.t, rot(g.r, RIFLE.muzzle)).map(v => v.toFixed(3)).join(', ')); gunPose(Q, DOWNWARD); const h = Q.where('gun'); console.log('muzzle in aimDown:', add(h.t, rot(h.r, RIFLE.muzzle)).map(v => v.toFixed(3)).join(', ')); } }); }
console.log('done in ' + (Date.now() - T0) + ' ms');
