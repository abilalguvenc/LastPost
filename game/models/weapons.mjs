// What the player holds in first person, and the small things that lie or fly around in the world.
// node models/weapons.mjs [folder for the result]
//
// Space for everything called fp_: the gun points to +z, +x is its LEFT side, 0,0,0 is the middle of the grip.
// The camera is behind, above and to the left of the gun, so it mostly sees the left side (+x), the top and the back.
import * as K from '../tools/kit.mjs';
const { add, sub, mul, dot, cross, norm, len, mix, color, blend, lighter, darker, thing, slab, block, ball, capsule, ring, rot, euler } = K;
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;      // ONLY=pistol,shove makes a few while working
const wanted = n => !only || only.some(o => n.includes(o));

// ---------- the inks, as materials ----------
const C = {
  blued: blend('INK', 'STEEL', 0.42), bluedDark: blend('INK', 'STEEL', 0.20), steel: 'STEEL', bright: blend('STEEL', 'BONE', 0.38), hole: '#0B0E12',
  walnut: darker(blend('WOOD', 'WOOL', 0.20), 0.42), walnutDark: darker(blend('WOOD', 'WOOL', 0.20), 0.62), slide: blend('STEEL', 'INK', 0.30), pine: blend('WOOD', 'CLAY', 0.45),
  enamel: blend('OLIVE', 'STEEL', 0.30), enamelDark: darker(blend('OLIVE', 'STEEL', 0.30), 0.35), black: blend('INK', 'ASPHALT', 0.75), furniture: blend('ASPHALT', 'OLIVE', 0.35),
  brass: blend('CLAY', '#C99A3A', 0.45), brassDark: darker(blend('CLAY', '#C99A3A', 0.45), 0.35), card: darker(blend('RUST', 'WOOD', 0.42), 0.18), cloth: blend('WOOL', 'BONE', 0.30), clothDark: blend('WOOL', 'INK', 0.18), tape: blend('INK', 'WOOL', 0.28), bone: 'BONE', bandage: blend('BONE', 'WOOL', 0.52),
};
// The skin is the warm one of STYLE.md with a little grey: so close to the eye the pure colour looks orange, and a hand must not have the colour of the wooden stock
const ARM = { skin: blend('#C08A66', 'CONCRETE', 0.20), skin2: '#A9744F', under: blend('#E0B08C', 'BONE', 0.25), strap: blend('WOOL', 'ASPHALT', 0.68), extra: blend('ASPHALT', 'INK', 0.35), top: blend('DENIM', 'INK', 0.06), extra2: blend('DENIM', 'BONE', 0.15), bone: C.bandage, spare: darker(C.bandage, 0.12), dark: '#2A2320', metal: 'STEEL' };

// ---------- a sculpted piece: the soft shapes of the kit, but worked at six times the size so that fingers stay sharp ----------
const BIG = 6, oneBone = K.makeRig([['b', null, [0, 0, 0]]]);
const grow = s => ({ lo: s.lo.map(v => v * BIG), hi: s.hi.map(v => v * BIG), d: (x, y, z) => s.d(x / BIG, y / BIG, z / BIG) * BIG });
function sculpt() {
  const f = K.figure(oneBone);
  const S = {
    add(shape, mat, k = 0.004) { f.add(grow(shape), { mat, bone: 'b', k: k * BIG }); return S; },
    cut(shape, k = 0.001, mat) { f.cut(grow(shape), { k: k * BIG, mat }); return S; },
    paint(shape, mat, only) { f.paint(grow(shape), { mat, only }); return S; },
    // returns loose triangles in real size with colours from the palette
    soup(o = {}) { return S.levels({ ...o, tris: [o.tris ?? 1400] })[0]; },
    levels({ step = 0.0032, tris = [1400], facet = 0.55, colours = ARM } = {}) { return f.mesh({ step: step * BIG, tris, facet, aoReach: 0.1 }).map(m => {
      const dv = new DataView(m.v.buffer, m.v.byteOffset, m.v.byteLength), out = [], pal = K.MATS.map(n => colours[n] && color(colours[n]));
      const vert = i => { const o = i * 20; return { p: [0, 4, 8].map(k => dv.getFloat32(o + k, true) / BIG), n: [12, 13, 14].map(k => dv.getInt8(o + k) / 127), m: dv.getUint8(o + 16) }; };
      for (let i = 0; i < m.i.length; i += 3) { const v = [vert(m.i[i]), vert(m.i[i + 1]), vert(m.i[i + 2])]; out.push({ p: v.map(q => q.p), n: v.map(q => q.n), c: pal[v[0].m] || color('SIGNAL'), g: 0 }); }
      return out; });
    },
  };
  return S;
}
// the loose triangles of a built thing
const soupOf = t => t.parts.flatMap(p => p.make(0));

// ---------- baked contact shadows. Hands, gun and magazine shade each other, because they are baked together ----------
function rayTree(T) {
  const cen = T.map(t => mul(add(add(t[0], t[1]), t[2]), 1 / 3)), order = T.map((_, i) => i), nodes = [];
  const make = (a, b) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (const p of T[order[i]]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    const id = nodes.length; nodes.push({ lo, hi, a, b, l: -1, r: -1 }); if (b - a > 4) { const s = sub(hi, lo), ax = s[0] > s[1] ? (s[0] > s[2] ? 0 : 2) : (s[1] > s[2] ? 1 : 2), part = order.slice(a, b).sort((x, y) => cen[x][ax] - cen[y][ax]); for (let i = a; i < b; i++) order[i] = part[i - a]; const m = (a + b) >> 1; nodes[id].l = make(a, m); nodes[id].r = make(m, b); } return id; };
  if (T.length) make(0, T.length); const st = new Int32Array(128);
  return (o, d, far) => { let best = far, n = T.length ? 1 : 0; st[0] = 0; while (n) { const q = nodes[st[--n]]; let t0 = 0, t1 = best; for (let k = 0; k < 3; k++) { const iv = 1 / (d[k] || 1e-12); let a = (q.lo[k] - o[k]) * iv, b = (q.hi[k] - o[k]) * iv; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; } if (t0 > t1) continue; if (q.l >= 0) { st[n++] = q.l; st[n++] = q.r; continue; }
    for (let i = q.a; i < q.b; i++) { const [A, B, D] = T[order[i]], e1 = sub(B, A), e2 = sub(D, A), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-14) continue; const f = 1 / det, s = sub(o, A), u = f * dot(s, h); if (u < 0 || u > 1) continue; const g = cross(s, e1), v = f * dot(d, g); if (v < 0 || u + v > 1) continue; const t = f * dot(e2, g); if (t > 1e-5 && t < best) best = t; } } return best; };
}
const byte = v => Math.max(0, Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255))), s8 = v => Math.max(-127, Math.min(127, Math.round(v * 127)));
const RAYS = Array.from({ length: 48 }, (_, i) => { const u = (i + 0.5) / 48, a = i * 2.399963, r = Math.sqrt(u); return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]; });
// soup = triangles to save, others = what also throws shade on them, reach = how far shade works
function bake(soup, others = [], { reach = 0.05, strength = 1.25, tint } = {}) {
  const hit = rayTree([...soup, ...others].map(t => t.p)), map = new Map(), verts = [], idx = [], seen = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const t of soup) {
    const fn = norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))), c = mul(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3);
    for (let e = 0; e < 3; e++) {
      const p = t.p[e], n = t.n ? norm(t.n[e]) : fn, key = [...p.map(v => v.toFixed(4)), ...fn.map(v => v.toFixed(2))].join(); let ao = seen.get(key);
      if (ao === undefined) { const x = norm(cross(Math.abs(fn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], fn)), y = cross(fn, x), o = add(mix(p, c, 0.06), mul(fn, 0.0007)); let s = 0; for (const d of RAYS) { const q = hit(o, add(add(mul(x, d[0]), mul(y, d[1])), mul(fn, d[2])), reach); if (q < reach) s += 1 - q / reach; } ao = Math.max(0.10, Math.min(1, 1 - s / RAYS.length * strength)); seen.set(key, ao); }
      const col = tint ? tint(p, n, t.c) : t.c, v = [p[0], p[1], p[2], s8(n[0]), s8(n[1]), s8(n[2]), s8(ao), byte(col[0]), byte(col[1]), byte(col[2]), Math.round((t.g || 0) * 255)], k = v.map((q, i) => i < 3 ? q.toFixed(5) : q).join();
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } if (!map.has(k)) { map.set(k, verts.length); verts.push(v); } idx.push(map.get(k));
    }
  }
  const buf = new ArrayBuffer(verts.length * 20), dv = new DataView(buf); verts.forEach((v, i) => { const o = i * 20; for (let k = 0; k < 3; k++) dv.setFloat32(o + k * 4, v[k], true); for (let k = 0; k < 4; k++) { dv.setInt8(o + 12 + k, v[3 + k]); dv.setUint8(o + 16 + k, v[7 + k]); } });
  return { size: [Math.max(-lo[0], hi[0]) * 2, hi[1], Math.max(-lo[2], hi[2]) * 2].map(v => Math.round(v * 1000) / 1000), lods: [{ v: new Uint8Array(buf), i: verts.length < 65535 ? new Uint16Array(idx) : new Uint32Array(idx), tris: idx.length / 3 }] };
}

// ---------- helpers for guns ----------
const Q = Math.PI / 2;
const flat = o => o.bevel !== undefined && o.bevel < 0.0007 ? { ...o, bevel: 0 } : o;      // a bevel that nobody can see costs triangles
const side = (t, pts, w, o = {}) => t.prism(pts, w, { bevel: 0.003, ...flat(o), rot: [0, -Q, 0], at: [o.x || 0, 0, 0] });                                 // outline [[z, y], ...] seen from the side, w = thickness
const bar = (t, pts, z0, z1, o = {}) => t.prism(pts, z1 - z0, { bevel: 0.0025, ...o, at: [o.x || 0, o.y || 0, (z0 + z1) / 2] });                          // outline [[x, y], ...] seen from behind, from z0 to z1
const rod = (t, z0, z1, r, sides, o = {}) => { const L = z1 - z0, b = Math.min(o.b ?? 0.002, L * 0.4); return t.lathe([[r - b, 0], [r, b], [r, L - b], [r - b, L]], sides, { ...o, bands: o.bands || [lighter(o.color, o.edge ?? 0.16), o.color, lighter(o.color, o.edge ?? 0.16)], rot: [Q, 0, 0], at: [o.x || 0, o.y || 0, z0] }); };
const turned = (t, prof, sides, o = {}) => t.lathe(prof, sides, { ...o, rot: [Q, 0, 0], at: [o.x || 0, o.y || 0, o.z || 0] });              // profile [[radius, z], ...]
const pin = (t, x, y, z, r, o = {}) => { const s = Math.sign(x); return t.lathe([[r, 0], [r, 0.0016], [r * 0.7, 0.0026]], 6, { ...o, rot: [0, 0, -s * Q], at: [x, y, z] }); };   // a screw head on the side
const oct = (hx, y0, y1, c = 0.4) => { const k = Math.min(hx, (y1 - y0) / 2) * c * 1.2; return [[-hx + k, y0], [hx - k, y0], [hx, y0 + k], [hx, y1 - k], [hx - k, y1], [-hx + k, y1], [-hx, y1 - k], [-hx, y0 + k]]; };
// a strip of tape or cloth wound around something: rings with slightly different size and angle
const wound = (t, from, to, rx, ry, n, o = {}) => { const ax = sub(to, from), L = len(ax), ryAt = i => Array.isArray(ry) ? ry[0] + (ry[1] - ry[0]) * (i + 0.5) / n : ry, pitch = Math.atan2(-ax[1], ax[2]), cols = o.colors || [C.cloth, C.clothDark]; for (let i = 0; i < n; i++) { const j = Math.sin(i * 12.9 + (o.seed || 0)) * 0.5, k = 1 + j * 0.05; t.prism(oct(rx * k, -ryAt(i) * k, ryAt(i) * k, o.cut ?? 0.55), L / n * 1.16, { bevel: 0.0022, color: Array.isArray(cols[0]) || typeof cols[0] === 'string' ? cols[i % cols.length] : cols, edge: 0.2, at: mix(from, to, (i + 0.5) / n), rot: [(o.lean ?? pitch) + j * 0.10, j * 0.10, 0] }); } };

// a chip where the paint or the blueing has gone. s = side (1 left, -1 right), x = how far out, z, y = middle, r = size
const chip = (t, s, x, z, y, r, o = {}) => { const k = Math.abs(Math.sin(z * 911 + y * 577)), pts = [0, 1, 2, 3, 4].map(i => { const a = i * 1.257 + k * 3, q = r * (0.55 + 0.45 * Math.abs(Math.sin(i * 5.3 + k * 9))); return [z + Math.cos(a) * q * (o.long || 1.8), y + Math.sin(a) * q]; }); side(t, pts, 0.0012, { x: s * (x + 0.0001), color: o.color || C.bright, bevel: 0.0001, edge: 0 }); };
// For the small things in the world, where every triangle counts: pieces without the faces that nobody can see.
// plate = a board seen from the front (+z), with a light bevel but no back. tile = one flat face that looks up
const ringOf = (A, B) => A.flatMap((a, i) => { const j = (i + 1) % 4; return [[a, A[j], B[j]], [a, B[j], B[i]]]; });
const corners = (x, y, z) => [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
const plate = (t, [w, h, d], o = {}) => { const b = o.bevel ?? 0.006, x = w / 2, y = h / 2, z = d / 2, c = color(o.color), out = corners(x, y, z - b), inn = b ? corners(x - b, y - b, z) : out, at = { at: o.at, rot: o.rot };
  t.tris([[inn[0], inn[1], inn[2]], [inn[0], inn[2], inn[3]], ...(d > 0 ? ringOf(corners(x, y, -z), out) : [])], { ...at, color: c }); if (b) t.tris(ringOf(out, inn), { ...at, color: lighter(c, o.edge ?? 0.18) }); return t; };
const tile = (t, w, h, o) => t.tris([[[-w / 2, 0, h / 2], [w / 2, 0, h / 2], [w / 2, 0, -h / 2]], [[-w / 2, 0, h / 2], [w / 2, 0, -h / 2], [-w / 2, 0, -h / 2]]], o);
const flatSeven = (t, h, o) => { const p = v => [(v[0] - 0.4) * h, v[1] * h, 0], q = (a, b, c, d) => [[p(a), p(b), p(c)], [p(a), p(c), p(d)]]; return t.tris([...q([0, 0.80], [0.36, 0.80], [0.36, 1], [0, 1]), ...q([0.42, 0.80], [0.56, 0.80], [0.80, 1], [0.42, 1]), ...q([0.42, 0.48], [0.62, 0.48], [0.80, 0.82], [0.56, 0.80]), [p([0.56, 0.80]), p([0.80, 0.82]), p([0.80, 1])], ...q([0.215, 0], [0.42, 0], [0.595, 0.42], [0.395, 0.42])], { color: darker('BONE', 0.10), ...o }); };
const flatCross = (t, s, o) => { const a = s * 0.18, b = s * 0.5, r = (x0, y0, x1, y1) => [[[x0, y0, 0], [x1, y0, 0], [x1, y1, 0]], [[x0, y0, 0], [x1, y1, 0], [x0, y1, 0]]]; return t.tris([...r(-b, -a, b, a), ...r(-a, a, a, b), ...r(-a, -b, a, -a)], { color: 'MOSS', ...o }); };
// three versions for three distances, each built on its own
const levels = (build, o = {}) => { const m = [0, 1, 2].map(l => { const t = thing(); build(t, l); return t.mesh({ ...o, lods: 1 }); }); return { size: m[0].size, lods: m.map(x => x.lods[0]) }; };
// the number of our post, painted with a stencil. z, y = lower back corner, h = height
const seven = (t, s, x, z, y, h, o = {}) => { const m = p => p.map(([u, v]) => [z + s * -1 * (u - 0.4) * h + 0, y + v * h]); for (const p of [[[0, 1], [0, 0.80], [0.36, 0.80], [0.36, 1]], [[0.42, 1], [0.42, 0.80], [0.56, 0.80], [0.42, 0.48], [0.62, 0.48], [0.80, 0.82], [0.80, 1]], [[0.395, 0.42], [0.215, 0], [0.42, 0], [0.595, 0.42]]]) side(t, m(p), o.t || 0.0012, { x: s * x, color: o.color || darker('BONE', 0.10), bevel: 0.0001, edge: 0 }); };

// ---------- hands ----------
const along = (a, b, t) => mix(a, b, t);
// one finger through four joints. stack = direction from finger to finger. gloved = share of the first bone that the glove covers
function finger(S, j, o = {}) {
  const w = o.w || 0.0225, W = [w * 1.04, w, w * 0.96, w * 0.88], st = o.stack || [0, 1, 0];
  for (let i = 0; i < 3; i++) { const d = norm(sub(j[i + 1], j[i])), a = add(j[i], mul(d, i ? -0.004 : 0)), b = add(j[i + 1], mul(d, i === 2 ? 0.004 : 0.003)); S.add(slab(a, b, { w: [W[i], W[i + 1]], dp: [W[i], W[i + 1]], mw: (W[i] + W[i + 1]) * 0.475, r: 0.0055, cut: 0.62, front: st }), 'skin', i ? 0.0035 : 0.007); }
  if (o.glove) { const e = along(j[0], j[1], o.glove), m = o.gloveMat || 'strap'; S.add(slab(j[0], e, { w: [w * 1.22, w * 1.18], dp: [w * 1.22, w * 1.18], r: 0.005, cut: 0.55, front: st }), m, 0.005); S.add(slab(along(j[0], j[1], o.glove - 0.13), e, { w: w * 1.28, dp: w * 1.28, r: 0.002, cut: 0.55, front: st }), 'extra', 0); }
  if (o.nail) { const d = norm(sub(j[3], j[2])), c = add(add(j[3], mul(d, -0.004)), mul(o.nail, w * 0.43)); S.add(slab(add(c, mul(d, -0.007)), add(c, mul(d, 0.007)), { w: w * 0.62, dp: 0.0050, r: 0.002, cut: 0.3, front: o.nail }), 'under', 0); }
}
// forearm from the wrist back towards the elbow, with a rolled denim sleeve
function forearm(S, wrist, elbow, o = {}) {
  const up = o.up || [0, 1, 0], d = norm(sub(elbow, wrist)), P = t => add(wrist, mul(d, t)), L = o.length || 0.30, c = o.cuff ?? 0.040;
  S.add(slab(P(-0.014), P(c + 0.05), { w: [0.044, 0.064], dp: [0.052, 0.072], r: 0.010, cut: 0.62, front: up }), 'skin', 0.010);
  const side = norm(cross(d, up)), off = (t, a, b) => add(P(t), add(mul(side, a), mul(up, b)));
  // the sleeve: three pieces that do not line up, so it folds
  S.add(slab(off(c + 0.012, 0, 0), off(L * 0.52, 0.004, -0.004), { w: [0.088, 0.104], dp: [0.096, 0.112], r: 0.010, cut: 0.6, front: up }), 'top', 0);
  S.add(slab(off(L * 0.44, -0.004, 0.003), off(L * 0.74, 0.003, -0.002), { w: [0.112, 0.106], dp: [0.108, 0.116], r: 0.010, cut: 0.6, front: up }), 'top', 0.003);
  S.add(slab(off(L * 0.68, 0.004, 0.002), off(L, 0.0, 0.0), { w: [0.116, 0.120], dp: [0.116, 0.126], r: 0.010, cut: 0.6, front: up }), 'top', 0.003);
  // two turns of the cuff, the pale inside of the cloth shows
  S.add(slab(off(c, 0.001, 0.001), off(c + 0.030, 0, 0), { w: [0.096, 0.102], dp: [0.104, 0.110], r: 0.004, cut: 0.62, front: up }), 'extra2', 0);
  S.add(slab(off(c + 0.022, -0.002, 0.002), off(c + 0.052, 0.001, 0), { w: [0.106, 0.110], dp: [0.114, 0.116], r: 0.004, cut: 0.58, front: up }), 'extra2', 0);
}
// the right hand around a grip. a, b = half width and half depth of the grip, tilt = how much it leans back, trigger = place of the trigger. heel = how far the ball of the hand comes across behind the grip, round = radius of a round thing: then all four fingers go around it
function rightHand({ tilt = 0.26, a = 0.016, b = 0.022, trigger = [0, 0.03, 0.05], elbow = [-0.13, -0.30, -0.30], wrist = [-0.020, -0.020, -0.100], o = [0, 0, 0], round = 0, heel = 0.004 }) {
  const S = sculpt(), c = Math.cos(tilt), s = Math.sin(tilt), U = [0, c, s], F = [0, -s, c], P = (l, h, f) => add(o, [l, U[1] * h + F[1] * f, U[2] * h + F[2] * f]);
  const hs = [0.0350, 0.0110, -0.0130, -0.0360], ws = [0.0245, 0.0255, 0.0245, 0.0225], W = add(o, wrist), knuckles = P(-(a + 0.019), -0.001, -0.008), up = norm(add(U, [0, 0, 0.2]));
  forearm(S, W, add(o, elbow), { up });
  // palm and back of the hand in leather
  S.add(slab(W, knuckles, { w: [0.036, 0.034], dp: [0.058, 0.098], md: 0.090, r: 0.009, cut: 0.55, front: U }), 'strap', 0.008);
  S.add(slab(along(W, P(0, -0.014, -(b + 0.014)), 0.30), P(round ? 0.014 : heel, -0.014, -(b + 0.009)), { w: [0.044, 0.044], dp: [0.056, 0.074], r: 0.010, cut: 0.5, front: U }), 'strap', 0.010);   // heel behind the grip
  S.add(slab(along(W, P(0, 0.030, -(b + 0.012)), 0.35), P(round ? 0.010 : 0.001, 0.034, -(b + 0.008)), { w: [0.040, 0.036], dp: [0.036, 0.024], r: 0.008, cut: 0.5, front: U }), 'strap', 0.012);    // web
  { const d = norm(sub(W, knuckles)); S.add(slab(add(W, mul(d, -0.016)), add(W, mul(d, 0.004)), { w: 0.051, dp: 0.065, r: 0.003, cut: 0.6, front: up }), 'extra', 0); }
  // the fingers around the grip
  const ringAt = (deg, r, h) => P(-Math.cos(deg * Math.PI / 180) * r, h, Math.sin(deg * Math.PI / 180) * r);
  if (round) for (let i = 0; i < 4; i++) { const h = hs[i], R = round + 0.0115; finger(S, [ringAt(-14, R + 0.009, h), ringAt(44, R + 0.004, h - 0.002), ringAt(92, R + 0.001, h - 0.003), ringAt(134 - i * 3, R - 0.001, h - 0.004)], { w: ws[i], stack: U, glove: 0.80 }); }
  else for (let i = 1; i < 4; i++) { const h = hs[i], sl = -0.0035 * i; finger(S, [P(-(a + 0.020), h, -0.012), P(-(a + 0.012), h + sl * 0.4, b + 0.009), P(a + 0.000, h + sl, b + 0.0125), P(a + 0.0115, h + sl, b - 0.015)], { w: ws[i], stack: U, glove: 0.80, nail: [1, 0, 0] }); }
  if (!round) { const T = trigger; finger(S, [P(-(a + 0.019), hs[0], -0.012), [-(a + 0.013), T[1] + 0.004, T[2] - 0.012], [-0.013, T[1] + 0.001, T[2] + 0.012], [0.007, T[1] - 0.001, T[2] + 0.011]], { w: ws[0], stack: U, glove: 0.80 }); }
  for (let i = 0; i < 4; i++) S.add(ball(P(-(a + 0.026), hs[i], -0.010), [0.011, 0.0118, 0.013]), 'strap', 0.006);   // knuckles
  // thumb over the left side
  const [t0, t1, t2, t3] = round ? [ringAt(262, round + 0.040, 0.016), ringAt(230, round + 0.014, 0.036), ringAt(186, round + 0.0115, 0.052), ringAt(146, round + 0.0095, 0.058)] : [P(0.005, 0.018, -0.062), P(a + 0.008, 0.031, -(b + 0.002)), P(a + 0.0145, 0.036, 0.014), P(a + 0.0125, 0.036, 0.042)], n = norm([1, 0.35, 0]);
  S.add(slab(t0, t1, { w: [0.034, 0.0265], dp: [0.032, 0.0265], r: 0.007, cut: 0.6, front: U }), 'strap', 0.010); S.add(slab(along(t0, t1, 0.70), along(t1, t2, 0.04), { w: 0.0295, dp: 0.0295, r: 0.002, cut: 0.6, front: U }), 'extra', 0);
  S.add(slab(t1, add(t2, mul(norm(sub(t2, t1)), 0.004)), { w: [0.0265, 0.0245], dp: [0.0265, 0.0250], mw: 0.0235, r: 0.006, cut: 0.6, front: U }), 'skin', 0.004);
  S.add(slab(along(t2, t1, 0.08), add(t3, mul(norm(sub(t3, t2)), 0.002)), { w: [0.0235, 0.0165], dp: [0.0250, 0.0190], mw: 0.0235, r: 0.006, cut: 0.6, front: U }), 'skin', 0.004);
  nail(S, t2, t3, n, 0.0088);
  return S;
}
// a flat nail on the outside of a thumb
function nail(S, a, b, out, lift) { const d = norm(sub(b, a)), n = norm(sub(out, mul(d, dot(out, d)))), q = add(along(a, b, 0.72), mul(n, lift)); S.add(slab(add(q, mul(d, -0.009)), add(q, mul(d, 0.009)), { w: 0.0150, dp: 0.005, r: 0.002, cut: 0.35, front: n }), 'under', 0); }
// a bandage: everything of the skin between two points becomes cloth, with n turns that overlap. w = width, d = thickness at both ends, front = direction of the width
function bandage(S, a, b, w, d, front, n = 3) {
  const ax = norm(sub(b, a)), sd = norm(cross(ax, front)), at = (v, t) => v[0] + (v[1] - v[0]) * t;
  for (let i = 0; i < n; i++) { const t0 = i / n - 0.02, t1 = (i + 1) / n + 0.10, lean = (i % 2 ? 1 : -1) * 0.0035, k = (n - i) * 0.0008; S.add(slab(add(along(a, b, t0), mul(sd, lean)), add(along(a, b, t1), mul(sd, -lean)), { w: [at(d, t0) + k, at(d, t1) + k], dp: [at(w, t0) + k, at(w, t1) + k], r: 0.0035, cut: 0.6, front }), i % 2 ? 'spare' : 'bone', 0); }
  S.paint(slab(add(a, mul(ax, -0.002)), add(b, mul(ax, 0.004)), { w: Math.max(...d) + 0.02, dp: Math.max(...w) + 0.02, r: 0.001, cut: 0, front }), 'bone', ['skin']);
}
// the left hand under a barrel or pump. at = middle of the thing held, a, b = its half width and half height
function leftUnder({ at = [0, 0.05, 0.33], a = 0.022, b = 0.022, elbow = [0.33, -0.28, -0.22] }) {
  const S = sculpt(), P = (l, u, f) => add(at, [l, u, f]), Z = [0, 0, 1], zs = [0.037, 0.0125, -0.0125, -0.036], ws = [0.0235, 0.0245, 0.0235, 0.0215];
  const wrist = P(a + 0.046, -(b + 0.052), -0.068); forearm(S, wrist, elbow, { up: norm([-0.5, 0.8, 0]) });
  const palmA = P(a + 0.040, -(b + 0.046), -0.058), palmB = P(0.006, -(b + 0.017), 0.002), lie = norm([0.35, 0.10, 0.95]);
  S.add(slab(palmA, palmB, { w: [0.038, 0.032], dp: [0.060, 0.094], md: 0.088, r: 0.010, cut: 0.55, front: lie }), 'skin', 0.010);
  bandage(S, along(wrist, elbow, 0.075), along(wrist, palmA, 0.9), [0.066, 0.068], [0.058, 0.053], norm([-0.5, 0.8, 0]), 2);
  bandage(S, along(palmA, palmB, -0.10), along(palmA, palmB, 0.80), [0.070, 0.100], [0.050, 0.044], lie, 3);
  for (let i = 0; i < 4; i++) { const z = zs[i], k = 0.006; finger(S, [P(0.004, -(b + 0.018), z), P(-(a + 0.009), -(b + 0.008), z + k), P(-(a + 0.014), b * 0.15, z + k * 1.6), P(-(a + 0.009), b * 0.75 + 0.006, z + k * 2)], { w: ws[i], stack: Z }); }
  // thumb along the left side
  const t0 = P(a + 0.032, -(b + 0.024), -0.030), t1 = P(a + 0.0215, -b * 0.30, -0.012), t2 = P(a + 0.0160, b * 0.52, 0.007), t3 = P(a - 0.0040, b + 0.0100, 0.018), n = norm([0.7, 0.7, -0.7]);
  S.add(slab(t0, t1, { w: [0.036, 0.028], dp: [0.036, 0.028], r: 0.008, cut: 0.6, front: n }), 'skin', 0.012); S.add(slab(t1, along(t2, t3, 0.1), { w: [0.0280, 0.0260], dp: [0.0270, 0.0250], mw: 0.0255, r: 0.007, cut: 0.6, front: n }), 'skin', 0.010); S.add(slab(along(t2, t1, 0.08), t3, { w: [0.0260, 0.0205], dp: [0.0245, 0.0180], mw: 0.0260, r: 0.007, cut: 0.6, front: n }), 'skin', 0.010);
  nail(S, t2, t3, n, 0.0098);
  return S;
}
// the left hand around the right hand of the pistol
function leftSupport({ tilt = 0.26, a = 0.016, b = 0.022, elbow = [0.24, -0.36, -0.24] }) {
  const S = sculpt(), c = Math.cos(tilt), s = Math.sin(tilt), U = [0, c, s], F = [0, -s, c], P = (l, h, f) => [l, U[1] * h + F[1] * f, U[2] * h + F[2] * f];
  const hs = [0.012, -0.0115, -0.0345, -0.056], ws = [0.0235, 0.0245, 0.0235, 0.0215], wrist = P(a + 0.052, -0.036, -0.070); forearm(S, wrist, elbow, { up: norm(add(U, [0, 0, 0.3])) });
  const pA = P(a + 0.050, -0.034, -0.062), pB = P(a + 0.036, -0.022, 0.014); S.add(slab(pA, pB, { w: [0.036, 0.030], dp: [0.062, 0.094], md: 0.090, r: 0.010, cut: 0.55, front: U }), 'skin', 0.010);
  bandage(S, along(wrist, elbow, 0.075), along(wrist, pA, 0.9), [0.066, 0.068], [0.058, 0.053], norm(add(U, [0, 0, 0.3])), 2); bandage(S, along(pA, pB, -0.10), along(pA, pB, 0.80), [0.070, 0.099], [0.050, 0.043], U, 3);
  S.add(slab(P(a + 0.040, -0.030, -0.046), P(a + 0.014, -0.018, -0.024), { w: [0.034, 0.026], dp: [0.060, 0.070], r: 0.008, cut: 0.6, front: U }), 'skin', 0.010);
  for (let i = 0; i < 4; i++) { const h = hs[i]; finger(S, [P(a + 0.037, h, 0.012), P(a + 0.024, h, b + 0.036), P(-(a + 0.010), h - 0.003, b + 0.036), P(-(a + 0.028), h - 0.004, b + 0.014)], { w: ws[i], stack: U }); S.add(ball(P(a + 0.042, h, 0.014), [0.010, 0.0112, 0.013]), 'skin', 0.007); }
  const t0 = P(a + 0.040, 0.006, -0.036), t1 = P(a + 0.030, 0.022, -0.002), t2 = P(a + 0.0205, 0.031, 0.034), t3 = P(a + 0.0140, 0.036, 0.062), n = norm([1, 0.35, 0]);
  S.add(slab(t0, t1, { w: [0.034, 0.027], dp: [0.034, 0.028], r: 0.008, cut: 0.6, front: n }), 'skin', 0.012); S.add(slab(t1, along(t2, t3, 0.1), { w: [0.026, 0.024], dp: [0.0255, 0.0235], mw: 0.0235, r: 0.007, cut: 0.6, front: n }), 'skin', 0.004); S.add(slab(along(t2, t1, 0.08), t3, { w: [0.0245, 0.0175], dp: [0.0235, 0.0170], mw: 0.0240, r: 0.007, cut: 0.6, front: n }), 'skin', 0.004);
  nail(S, t2, t3, n, 0.0092);
  return S;
}

// ---------- the four guns. Each returns body, move, mag (things) and the hands (sculpts) ----------
const guard = (t, z0, z1, y0, y1, w, o) => side(t, [[z0 + 0.004, y1], [z0, y0 + 0.008], [z0 + 0.008, y0], [z1 - 0.012, y0], [z1, y0 + 0.012], [z1, y1], [z1 - 0.006, y1], [z1 - 0.006, y0 + 0.014], [z1 - 0.015, y0 + 0.006], [z0 + 0.011, y0 + 0.006], [z0 + 0.007, y0 + 0.010], [z0 + 0.010, y1]], w, { bevel: 0.0018, ...o });
const trig = (t, z, y1, o) => side(t, [[z - 0.004, y1], [z - 0.006, y1 - 0.012], [z + 0.001, y1 - 0.025], [z + 0.005, y1 - 0.025], [z + 0.001, y1 - 0.012], [z + 0.004, y1]], 0.007, { bevel: 0.0014, color: C.bright, ...o });

// the small pistol is made a bit thicker than a real one (sideways, up, forward), otherwise the two hands swallow it
const PG = [1.22, 1.08, 1.06];
const grown = (soup, k) => !k ? soup : soup.map(t => ({ ...t, p: t.p.map(p => p.map((v, i) => v * k[i])) }));
const GUNS = {
  // the policeman's pistol: a flat dark slab with a worn slide and a taped grip
  pistol() {
    const t = thing(), mv = thing(), mag = thing(), ys = 0.0885;
    side(t, [[0.034, 0.040], [0.028, 0.020], [0.007, -0.062], [-0.038, -0.066], [-0.018, 0.012], [-0.030, 0.026], [-0.052, 0.036], [-0.050, 0.050], [0.034, 0.050]], 0.0215, { color: C.blued, edge: 0.3 });
    side(t, [[0.030, 0.034], [0.140, 0.038], [0.142, 0.050], [0.020, 0.050]], 0.0225, { color: C.blued, edge: 0.32 });
    guard(t, 0.024, 0.082, 0.002, 0.037, 0.0125, { color: C.blued, edge: 0.34 }); trig(t, 0.052, 0.037);
    for (const s of [1, -1]) { side(t, [[0.023, 0.022], [0.003, -0.056], [-0.034, -0.060], [-0.016, 0.010], [-0.014, 0.026]], 0.0075, { x: s * 0.0135, color: C.walnut, edge: 0.18, bevel: 0.0028 }); pin(t, s * 0.0172, -0.040, -0.018, 0.0042, { color: C.brass }); }
    // barrel, seen through the opening
    rod(t, -0.005, 0.1535, 0.0088, 8, { y: 0.0635, color: C.bright, edge: 0.3 }); rod(t, 0.1530, 0.1540, 0.0056, 8, { y: 0.0635, color: C.hole, edge: 0, b: 0.0002 }); t.box([0.021, 0.018, 0.040], { at: [0, 0.0650, 0.040], color: C.bright, bevel: 0.003, edge: 0.3 });
    // hammer, safety, slide stop
    side(t, [[-0.046, 0.046], [-0.058, 0.052], [-0.073, 0.070], [-0.067, 0.075], [-0.056, 0.066], [-0.046, 0.062]], 0.0085, { color: C.steel, edge: 0.35, bevel: 0.0018 });
    side(t, [[-0.040, 0.043], [-0.016, 0.043], [-0.012, 0.047], [-0.016, 0.051], [-0.036, 0.0515]], 0.004, { x: 0.0135, color: C.steel, edge: 0.35, bevel: 0.0012 }); side(t, [[0.012, 0.041], [0.044, 0.042], [0.046, 0.047], [0.012, 0.049]], 0.0035, { x: 0.0135, color: C.steel, edge: 0.3, bevel: 0.001 });
    // slide
    // pale worn steel on a dark frame, so that nobody takes it for the rifle's little brother
    const sec = [[-0.0145, 0.0505], [0.0145, 0.0505], [0.0152, 0.066], [0.0100, 0.0785], [-0.0100, 0.0785], [-0.0152, 0.066]], mc = { color: C.slide, edge: 0.45, bevel: 0.0024 };
    bar(mv, sec, -0.064, 0.021, mc); bar(mv, sec, 0.061, 0.149, mc); bar(mv, [[0.0035, 0.0505], [0.0145, 0.0505], [0.0152, 0.066], [0.0100, 0.0785], [0.0050, 0.0785]], 0.019, 0.063, { ...mc, bevel: 0.001 });
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) mv.box([0.0026, 0.0165, 0.0036], { at: [s * 0.0152, 0.0585, -0.058 + i * 0.0072], color: C.blued, bevel: 0.001, edge: 0.35 });
    for (const x of [1, -1]) { mv.box([0.0085, 0.0085, 0.011], { at: [x * 0.0072, 0.0825, -0.052], color: C.bluedDark, bevel: 0.0014, edge: 0.3 }); mv.box([0.0036, 0.0036, 0.0012], { at: [x * 0.0070, 0.0838, -0.0579], color: C.bone, bevel: 0 }); } mv.box([0.022, 0.0035, 0.011], { at: [0, 0.0795, -0.052], color: C.bluedDark, bevel: 0.001 });
    side(mv, [[0.128, 0.077], [0.143, 0.077], [0.141, ys], [0.136, ys]], 0.0042, { color: C.bluedDark, bevel: 0.0008 }); mv.box([0.0030, 0.0040, 0.0012], { at: [0, 0.0852, 0.1330], rot: [0.6, 0, 0], color: C.bone, bevel: 0 });
    for (const [z, y, r] of [[0.128, 0.0545, 0.0030], [0.078, 0.0530, 0.0022]]) chip(mv, 1, 0.0149, z, y, r, { long: 4 }); for (let i = 0; i < 3; i++) mv.box([0.0030, 0.0008, 0.058], { at: [(i - 1) * 0.0056, 0.0787, 0.096], color: C.bluedDark, bevel: 0, edge: 0.1 });
    side(mag, [[0.022, 0.020], [0.001, -0.064], [-0.030, -0.066], [-0.009, 0.020]], 0.0165, { color: C.steel, edge: 0.25, bevel: 0.002 }); side(mag, [[0.012, -0.0655], [0.010, -0.0755], [-0.043, -0.0790], [-0.041, -0.0690]], 0.027, { color: C.bluedDark, edge: 0.3 }); rod(mag, -0.004, 0.018, 0.0052, 6, { y: 0.024, color: C.brass });
    return { body: t, move: mv, mag, grow: PG, right: rightHand({ tilt: 0.26, a: 0.0165 * PG[0], b: 0.0225 * PG[2], trigger: [0, 0.025, 0.053], elbow: [-0.11, -0.36, -0.26] }), left: leftSupport({ tilt: 0.26, a: 0.0165 * PG[0], b: 0.0225 * PG[2] }),
      meta: { muzzle: [0, 0.0635 * PG[1], 0.155 * PG[2]], eject: [-0.012 * PG[0], 0.074 * PG[1], 0.040 * PG[2]], rest: [-0.112, -0.122, 0.355], sight: [0, -ys * PG[1], 0.36], length: 0.226 }, back: 0.036, out: [0, -0.17, -0.045] };
  },
  // the farmer's pump gun: long, warm wood, spare shells on the side, a split stock held by cloth
  shotgun() {
    const t = thing(), mv = thing(), mag = thing(), yb = 0.0745, ys = 0.0955;
    const wood = { color: C.walnut, edge: 0.16, bevel: 0.0040 };
    side(t, [[0.058, 0.078], [0.020, 0.050], [-0.020, 0.026], [-0.075, 0.024], [-0.265, 0.034], [-0.268, -0.088], [-0.215, -0.086], [-0.105, -0.036], [-0.068, -0.042], [-0.048, -0.063], [-0.010, -0.063], [-0.001, -0.043], [0.020, 0.004], [0.058, 0.026]], 0.036, wood);
    side(t, [[-0.262, 0.036], [-0.280, 0.034], [-0.284, -0.088], [-0.262, -0.090]], 0.038, { color: C.tape, bevel: 0.003 });
    wound(t, [0, -0.0062, -0.086], [0, -0.0135, -0.150], 0.0206, [0.0325, 0.0440], 4, { seed: 2, cut: 0.13, colors: [blend('WOOL', 'CLAY', 0.35), blend('WOOL', 'INK', 0.10)] });
    const rec = [[-0.0165, 0.026], [0.0165, 0.026], [0.0190, 0.034], [0.0190, 0.076], [0.0110, 0.0885], [-0.0110, 0.0885], [-0.0190, 0.076], [-0.0190, 0.034]];
    const gm = blend('INK', 'STEEL', 0.62); bar(t, rec, 0.050, 0.225, { color: gm, edge: 0.42, bevel: 0.003 }); side(t, [[0.052, 0.0875], [0.030, 0.066], [0.026, 0.050], [0.052, 0.030]], 0.030, { color: C.blued, edge: 0.35 }); t.box([0.0085, 0.006, 0.020], { at: [0, 0.0800, 0.042], rot: [-0.75, 0, 0], color: C.steel, bevel: 0.0015, edge: 0.3 });
    for (let i = 0; i < 4; i++) t.box([0.0014, 0.0010, 0.150], { at: [(i - 1.5) * 0.0042, 0.0887, 0.140], color: C.bluedDark, bevel: 0, edge: 0 }); for (const [z, y] of [[0.062, 0.036], [0.215, 0.036], [0.215, 0.078]]) pin(t, 0.0188, y, z, 0.0042, { color: C.steel }); chip(t, 1, 0.0190, 0.060, 0.074, 0.0040); chip(t, 1, 0.0190, 0.2205, 0.060, 0.0030);
    t.box([0.0015, 0.022, 0.062], { at: [-0.0192, 0.066, 0.150], color: C.hole, bevel: 0 });
    guard(t, 0.020, 0.090, -0.006, 0.028, 0.014, { color: C.blued, edge: 0.3 }); trig(t, 0.056, 0.028);
    rod(t, 0.222, 0.672, 0.0118, 10, { y: yb, color: C.blued, edge: 0.35 }); rod(t, 0.6705, 0.6730, 0.0085, 10, { y: yb, color: C.hole, edge: 0, b: 0.0003 });
    rod(t, 0.222, 0.580, 0.0122, 10, { y: 0.0445, color: C.bluedDark, edge: 0.3 }); rod(t, 0.572, 0.600, 0.0142, 8, { y: 0.0445, color: C.steel, edge: 0.35 });
    side(t, [[0.560, 0.030], [0.578, 0.030], [0.578, 0.088], [0.560, 0.088]], 0.030, { color: C.blued, edge: 0.3, bevel: 0.004 });
    // a flat rib on the barrel with a brass bead
    t.box([0.0095, 0.0045, 0.430], { at: [0, 0.0885, 0.440], color: C.bluedDark, edge: 0.3, bevel: 0.0012 }); for (let i = 0; i < 6; i++) t.box([0.0060, 0.0050, 0.010], { at: [0, 0.0850, 0.255 + i * 0.075], color: C.blued, bevel: 0.001 });
    t.lathe([[0.0040, 0], [0.0040, 0.003], [0.0024, 0.0062]], 6, { at: [0, 0.0902, 0.648], color: C.brass, keep: true });
    // leather side saddle with five shells
    side(t, [[0.075, 0.040], [0.075, 0.068], [0.205, 0.068], [0.205, 0.040]], 0.004, { x: 0.0205, color: '#4A3B2C', edge: 0.16, bevel: 0.0015 });
    for (let i = 0; i < 5; i++) { const z = 0.089 + i * 0.0255, w = Math.sin(i * 7.7) * 0.0025; t.lathe([[0.0098, 0], [0.0112, 0.0015], [0.0112, 0.0035], [0.0098, 0.0045], [0.0098, 0.0180], [0.0096, 0.0182], [0.0096, 0.0560], [0.0080, 0.0590]], 8, { at: [0.0320, 0.0245 + w, z], rot: [0, 0.2, 0], bands: [C.brassDark, C.brass, C.brassDark, C.brass, C.card, C.card, darker(C.card, 0.2)], color: darker(C.card, 0.25) }); }
    side(t, [[0.076, 0.047], [0.076, 0.061], [0.204, 0.061], [0.204, 0.047]], 0.0270, { x: 0.0305, color: '#5A4531', edge: 0.2, bevel: 0.005 });
    // pump
    const p0 = 0.300, n = 6; bar(mv, oct(0.0235, 0.0215, 0.0650, 0.6), p0, p0 + 0.150, { color: darker(C.walnut, 0.22), edge: 0.12, bevel: 0.004 }); for (let i = 0; i < n; i++) bar(mv, oct(0.0262, 0.0190, 0.0660, 0.6), p0 + 0.012 + i * 0.0215, p0 + 0.026 + i * 0.0215, { color: C.walnut, edge: 0.28, bevel: 0.003 });
    for (const s of [1, -1]) mv.box([0.0030, 0.0085, 0.085], { at: [s * 0.0142, 0.0475, 0.262], color: C.steel, edge: 0.3, bevel: 0.001 });
    turned(mag, [[0.0102, 0], [0.0116, 0.0015], [0.0116, 0.0035], [0.0102, 0.0045], [0.0102, 0.0190], [0.0099, 0.0192], [0.0099, 0.0600], [0.0080, 0.0640]], 8, { y: 0.012, z: 0.095, color: C.card, bands: [C.brassDark, C.brass, C.brassDark, C.brass, C.card, C.card, darker(C.card, 0.2)] });
    return { body: t, move: mv, mag, right: rightHand({ tilt: 0.60, a: 0.0185, b: 0.0235, trigger: [0, 0.014, 0.054], heel: -0.030 }), left: leftUnder({ at: [0, 0.0425, 0.372], a: 0.0255, b: 0.0235 }),
      meta: { muzzle: [0, yb, 0.675], eject: [-0.022, 0.066, 0.150], rest: [-0.120, -0.138, 0.33], sight: [0, -ys, 0.30], length: 0.957 }, back: 0.085, out: [0.060, -0.085, -0.030] };
  },
  // the militia's submachine gun: a green enamelled tube with a slotted barrel jacket
  smg() {
    const t = thing(), mv = thing(), mag = thing(), yb = 0.0700, ys = 0.1085, en = { color: C.enamel, edge: 0.32, bevel: 0.003 };
    side(t, [[0.030, 0.040], [0.022, 0.020], [0.006, -0.062], [-0.034, -0.064], [-0.016, 0.012], [-0.030, 0.040]], 0.0260, { color: C.walnut, edge: 0.18, bevel: 0.005 }); for (const s of [1, -1]) pin(t, s * 0.0130, -0.040, -0.016, 0.0045, { color: C.steel });
    side(t, [[-0.075, 0.040], [-0.070, 0.056], [0.165, 0.056], [0.165, 0.036], [0.030, 0.032], [-0.040, 0.034]], 0.0260, en); guard(t, 0.022, 0.084, -0.004, 0.036, 0.0130, en); trig(t, 0.052, 0.035);
    rod(t, -0.120, 0.190, 0.0215, 10, { y: yb, color: C.enamel, edge: 0.32, b: 0.003 }); turned(t, [[0.0105, -0.148], [0.0165, -0.143], [0.0215, -0.133], [0.0230, -0.130], [0.0230, -0.114], [0.0205, -0.112]], 10, { y: yb, color: C.enamelDark, bands: [C.enamelDark, blend('OLIVE', 'STEEL', 0.30), lighter(C.enamelDark, 0.4), C.enamelDark, C.enamelDark] }); rod(t, -0.152, -0.146, 0.0070, 6, { y: yb, color: C.steel, edge: 0.3 });
    wound(t, [0, yb, -0.106], [0, yb, -0.084], 0.0232, 0.0232, 2, { seed: 5, cut: 0.49, colors: [blend('ASPHALT', 'WOOL', 0.12), blend('ASPHALT', 'WOOL', 0.35)] });
    // slot for the bolt handle, on the upper left
    { const a = 0.63, d = [Math.sin(a), Math.cos(a), 0]; t.box([0.0075, 0.0030, 0.130], { at: [d[0] * 0.0200, yb + d[1] * 0.0200, 0.060], rot: [0, 0, -a], color: C.hole, bevel: 0, edge: 0 }); mv.box([0.0062, 0.0040, 0.040], { at: [d[0] * 0.0200, yb + d[1] * 0.0200, 0.095], rot: [0, 0, -a], color: C.bright, bevel: 0.001, edge: 0.3 }); const P = r => [d[0] * r, yb + d[1] * r, 0.088]; mv.tube([P(0.018), P(0.036)], 0.0048, 6, { color: C.steel, edge: 0.3 }); mv.tube([P(0.034), P(0.038), P(0.050), P(0.054)], [0.0050, 0.0085, 0.0085, 0.0055], 7, { color: C.bright }); }
    t.box([0.0030, 0.020, 0.050], { at: [-0.0205, yb + 0.004, 0.115], color: C.hole, bevel: 0, edge: 0 });
    // magazine housing
    bar(t, oct(0.0195, 0.004, 0.052, 0.35), 0.104, 0.166, { color: C.enamelDark, edge: 0.35, bevel: 0.003 }); side(t, [[0.098, 0.030], [0.092, 0.018], [0.096, 0.008], [0.106, 0.012]], 0.012, { color: C.steel, bevel: 0.0015, edge: 0.3 });
    // jacket: eight bars and rings around the barrel, the gaps are real
    rod(t, 0.185, 0.440, 0.0098, 8, { y: yb, color: C.bluedDark, edge: 0.25 }); rod(t, 0.4395, 0.4410, 0.0062, 8, { y: yb, color: C.hole, edge: 0, b: 0.0003 }); rod(t, 0.186, 0.198, 0.0238, 10, { y: yb, color: C.enamelDark, edge: 0.35 });
    for (let i = 0; i < 6; i++) rod(t, 0.198 + i * 0.0385 - (i ? 0.0065 : 0), 0.198 + i * 0.0385 + 0.0065, 0.0195, 8, { y: yb, color: C.enamel, edge: 0.3, b: 0.0015 }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; t.box([0.0062, 0.0040, 0.200], { at: [Math.sin(a) * 0.0190, yb + Math.cos(a) * 0.0190, 0.298], rot: [0, 0, -a], color: C.enamel, edge: 0.3, bevel: 0.001 }); }
    rod(t, 0.392, 0.404, 0.0212, 8, { y: yb, color: C.enamelDark, edge: 0.4 });
    // sights with ears
    t.box([0.024, 0.008, 0.030], { at: [0, yb + 0.0235, -0.062], color: C.enamelDark, edge: 0.35, bevel: 0.002 }); for (const s of [1, -1]) { side(t, [[-0.078, 0.092], [-0.046, 0.092], [-0.052, 0.112], [-0.072, 0.112]], 0.0036, { x: s * 0.0118, color: C.enamelDark, edge: 0.4, bevel: 0.0012 }); t.box([0.0062, 0.0130, 0.0050], { at: [s * 0.0056, 0.1022, -0.060], color: C.blued, edge: 0.3, bevel: 0.0008 }); }
    side(t, [[0.386, 0.088], [0.410, 0.088], [0.402, 0.100], [0.394, 0.100]], 0.012, { color: C.enamelDark, edge: 0.35, bevel: 0.0015 }); t.box([0.0032, 0.0130, 0.0040], { at: [0, ys - 0.0065, 0.398], color: C.blued, bevel: 0 }); for (const s of [1, -1]) side(t, [[0.389, 0.094], [0.407, 0.094], [0.404, 0.114], [0.392, 0.114]], 0.0032, { x: s * 0.0095, color: C.enamelDark, edge: 0.4, bevel: 0.001 });
    // the wire stock pushed in
    for (const s of [1, -1]) t.tube([[s * 0.0245, 0.048, 0.060], [s * 0.0245, 0.048, -0.140], [s * 0.0245, 0.040, -0.158], [s * 0.0235, -0.010, -0.176], [s * 0.012, -0.020, -0.179], [0, -0.020, -0.179]], 0.0046, 6, { color: C.steel });
    // worn places and a ribbed cap at the back
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; t.box([0.0060, 0.0024, 0.016], { at: [Math.sin(a) * 0.0224, yb + Math.cos(a) * 0.0224, -0.122], rot: [0, 0, -a], color: C.enamel, edge: 0.45, bevel: 0 }); }
    for (const [z, a, l] of [[0.178, 1.257, 0.013], [0.172, 1.18, 0.007], [0.140, 0.628, 0.006], [-0.074, 1.257, 0.010], [0.010, 1.25, 0.007], [-0.030, 0.60, 0.010]]) t.box([0.0040, 0.0010, l], { at: [Math.sin(a) * 0.0203, yb + Math.cos(a) * 0.0203, z], rot: [0, l * 9, -a], color: blend('STEEL', 'BONE', 0.2), bevel: 0, edge: 0 }); for (const [z, y, r] of [[0.160, 0.041, 0.0035], [0.108, 0.010, 0.0030], [0.163, 0.008, 0.0026]]) chip(t, 1, 0.0195, z, y, r);
    side(mag, [[0.158, 0.030], [0.159, -0.040], [0.166, -0.150], [0.128, -0.155], [0.114, -0.040], [0.113, 0.030]], 0.0250, { color: C.blued, edge: 0.34, bevel: 0.003 }); for (const s of [1, -1]) for (const y of [-0.030, -0.070, -0.110]) mag.box([0.0020, 0.0060, 0.030], { at: [s * 0.0128, y, 0.139 + (y < -0.09 ? 0.005 : 0)], color: C.steel, bevel: 0, edge: 0.3 }); side(mag, [[0.171, -0.148], [0.171, -0.158], [0.123, -0.164], [0.124, -0.153]], 0.030, { color: C.bluedDark, edge: 0.35, bevel: 0.002 });
    return { body: t, move: mv, mag, right: rightHand({ tilt: 0.22, a: 0.0150, b: 0.0220, trigger: [0, 0.022, 0.050] }), left: leftUnder({ at: [0, yb, 0.292], a: 0.0235, b: 0.0235 }),
      meta: { muzzle: [0, yb, 0.443], eject: [-0.024, 0.074, 0.115], rest: [-0.118, -0.150, 0.37], sight: [0, -ys, 0.30], length: 0.62 }, back: 0.055, out: [0, -0.22, 0.02] };
  },
  // the army rifle: long, black, square, with a cloth-wrapped handguard
  rifle() {
    const t = thing(), mv = thing(), mag = thing(), yb = 0.0790, ys = 0.1360, bk = { color: C.black, edge: 0.24, bevel: 0.003 }, fu = { color: C.furniture, edge: 0.10, bevel: 0.0032 };
    side(t, [[0.026, 0.040], [0.020, 0.018], [-0.006, -0.066], [-0.044, -0.064], [-0.024, 0.012], [-0.036, 0.040]], 0.0270, fu);
    side(t, [[-0.070, 0.036], [-0.078, 0.074], [0.212, 0.074], [0.212, 0.036], [0.090, 0.032], [-0.030, 0.032]], 0.0330, bk); guard(t, 0.018, 0.086, -0.006, 0.034, 0.0140, bk); trig(t, 0.051, 0.034);
    bar(t, [[-0.0185, 0.072], [0.0185, 0.072], [0.0185, 0.090], [0.0110, 0.1090], [-0.0110, 0.1090], [-0.0185, 0.090]], -0.078, 0.212, { ...bk, color: blend('INK', 'STEEL', 0.34) }); for (let i = 0; i < 4; i++) t.box([0.0200, 0.0030, 0.0100], { at: [0, 0.1098, 0.060 + i * 0.030], color: C.black, bevel: 0.001, edge: 0.3 });
    // slot, bolt handle on the left
    t.box([0.0022, 0.0085, 0.130], { at: [0.0182, 0.0840, 0.110], color: C.hole, bevel: 0, edge: 0 }); mv.box([0.0030, 0.0070, 0.060], { at: [0.0184, 0.0840, 0.135], color: C.bright, bevel: 0.0008, edge: 0.3 }); mv.tube([[0.017, 0.084, 0.152], [0.034, 0.086, 0.152]], 0.0046, 6, { color: C.steel }); mv.tube([[0.031, 0.0857, 0.152], [0.034, 0.086, 0.152], [0.046, 0.0872, 0.152], [0.049, 0.0875, 0.152]], [0.0050, 0.0080, 0.0080, 0.0052], 7, { color: C.steel, edge: 0.3 });
    t.box([0.0022, 0.018, 0.060], { at: [-0.0182, 0.0850, 0.120], color: C.hole, bevel: 0, edge: 0 }); mv.box([0.0030, 0.0140, 0.030], { at: [-0.0184, 0.0850, 0.135], color: C.bright, bevel: 0.0008 });
    for (const [z, y] of [[-0.050, 0.055], [0.030, 0.052], [0.190, 0.052]]) pin(t, 0.0165, y, z, 0.0048, { color: C.steel }); side(t, [[-0.016, 0.046], [0.012, 0.050], [0.014, 0.056], [-0.016, 0.054]], 0.005, { x: 0.0185, color: C.steel, bevel: 0.0012, edge: 0.3 });
    bar(t, oct(0.0215, 0.012, 0.044, 0.35), 0.088, 0.168, { ...bk, bevel: 0.003 });
    // rear sight: a ring to look through between two ears
    t.box([0.030, 0.010, 0.036], { at: [0, 0.1130, -0.046], color: C.black, edge: 0.3, bevel: 0.002 }); for (const s of [1, -1]) { side(t, [[-0.064, 0.114], [-0.028, 0.114], [-0.036, 0.143], [-0.056, 0.143]], 0.0042, { x: s * 0.0150, color: C.black, edge: 0.36, bevel: 0.0014 }); t.box([0.0036, 0.0270, 0.0050], { at: [s * 0.0096, 0.1355, -0.046], color: C.blued, bevel: 0.0008, edge: 0.3 }); } for (const y of [0.1215, 0.1500]) t.box([0.0228, y > 0.13 ? 0.0050 : 0.0100, 0.0052], { at: [0, y, -0.046], color: C.blued, bevel: 0.0008, edge: 0.3 });
    // handguard with slots, cloth, barrel, front sight, flash hider
    bar(t, oct(0.0245, 0.046, 0.102, 0.55), 0.212, 0.480, { ...fu, bevel: 0.004 }); for (let i = 0; i < 3; i++) for (const s of [1, -1]) t.box([0.0020, 0.0095, 0.034], { at: [s * 0.0242, 0.083, 0.406 + i * 0.0 + (i - 1) * 0.044 + 0.012], color: C.hole, bevel: 0, edge: 0 });
    for (let i = 0; i < 5; i++) t.box([0.0120, 0.0020, 0.030], { at: [0, 0.1018, 0.240 + i * 0.052], color: C.hole, bevel: 0, edge: 0 });
    rod(t, 0.478, 0.488, 0.0265, 8, { y: 0.074, color: C.black, edge: 0.3 }); rod(t, 0.480, 0.690, 0.0095, 8, { y: yb, color: C.blued, edge: 0.3 }); rod(t, 0.480, 0.580, 0.0070, 8, { y: 0.0995, color: C.blued, edge: 0.3 });
    side(t, [[0.556, 0.066], [0.592, 0.066], [0.592, 0.092], [0.584, 0.118], [0.568, 0.118], [0.556, 0.092]], 0.0170, { color: C.black, edge: 0.3, bevel: 0.0025 }); t.box([0.0034, 0.0200, 0.0040], { at: [0, ys - 0.0100, 0.576], color: C.blued, bevel: 0 }); for (const s of [1, -1]) side(t, [[0.562, 0.114], [0.590, 0.114], [0.584, 0.143], [0.570, 0.143]], 0.0036, { x: s * 0.0110, color: C.black, edge: 0.36, bevel: 0.001 });
    rod(t, 0.672, 0.686, 0.0135, 8, { y: yb, color: C.black, edge: 0.3 }); rod(t, 0.684, 0.735, 0.0125, 6, { y: yb, color: C.steel, edge: 0.3 }); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; t.box([0.0040, 0.0016, 0.030], { at: [Math.sin(a) * 0.0108, yb + Math.cos(a) * 0.0108, 0.712], rot: [0, 0, -a], color: C.hole, bevel: 0, edge: 0 }); } rod(t, 0.7345, 0.7360, 0.0070, 6, { y: yb, color: C.hole, edge: 0, b: 0.0003 });
    // stock
    side(t, [[-0.074, 0.100], [-0.105, 0.094], [-0.262, 0.088], [-0.264, -0.028], [-0.236, -0.026], [-0.130, 0.032], [-0.074, 0.040]], 0.0340, fu); side(t, [[-0.260, 0.091], [-0.276, 0.089], [-0.278, -0.030], [-0.260, -0.031]], 0.0370, { color: C.tape, bevel: 0.003 });
    wound(t, [0, 0.074, 0.268], [0, 0.074, 0.372], 0.0270, 0.0305, 6, { seed: 4, colors: [blend('WOOL', 'INK', 0.12), blend('OLIVE', 'WOOL', 0.4), blend('WOOL', 'CLAY', 0.45), blend('OLIVE', 'INK', 0.2)] });
    seven(t, 1, 0.0170, -0.128, 0.050, 0.030); wound(t, [0, 0.053, -0.158], [0, 0.049, -0.196], 0.0190, 0.0420, 2, { seed: 3, cut: 0.13, colors: [blend('OLIVE', 'WOOL', 0.55), blend('OLIVE', 'WOOL', 0.35)] }); t.box([0.004, 0.022, 0.026], { at: [0.0205, 0.052, -0.177], color: C.steel, bevel: 0.0015, edge: 0.35 }); t.box([0.0045, 0.012, 0.016], { at: [0.0207, 0.052, -0.177], color: C.hole, bevel: 0, edge: 0 });
    for (const [z, y, r] of [[-0.066, 0.040, 0.0036], [0.208, 0.040, 0.0036], [0.206, 0.071, 0.0026], [0.120, 0.037, 0.0026]]) chip(t, 1, 0.0165, z, y, r); for (const [z, y, r] of [[-0.074, 0.076, 0.0030], [0.207, 0.087, 0.0032]]) chip(t, 1, 0.0185, z, y, r);
    side(mag, [[0.158, 0.040], [0.160, -0.030], [0.176, -0.118], [0.118, -0.130], [0.098, -0.035], [0.098, 0.040]], 0.0270, { color: C.blued, edge: 0.3, bevel: 0.003 }); for (const s of [1, -1]) for (const z of [0.114, 0.130, 0.146]) side(mag, [[z - 0.003, 0.004], [z + 0.003, 0.004], [z + 0.005, -0.036], [z + 0.018, -0.108], [z + 0.012, -0.109], [z - 0.002, -0.036]], 0.002, { x: s * 0.0138, color: C.steel, bevel: 0.0006, edge: 0.2 }); side(mag, [[0.183, -0.114], [0.181, -0.127], [0.112, -0.141], [0.113, -0.128]], 0.0330, { color: C.black, edge: 0.34, bevel: 0.002 });
    return { body: t, move: mv, mag, right: rightHand({ tilt: 0.30, a: 0.0155, b: 0.0225, trigger: [0, 0.021, 0.049] }), left: leftUnder({ at: [0, 0.074, 0.322], a: 0.0275, b: 0.0305 }),
      meta: { muzzle: [0, yb, 0.738], eject: [-0.022, 0.086, 0.120], rest: [-0.122, -0.160, 0.36], sight: [0, -ys, 0.27], length: 1.015 }, back: 0.070, out: [0, -0.22, 0.03] };
  },
};

// ---------- things thrown and carried, used in the hand and in the world ----------
const GLASS = blend('#3E4A34', 'INK', 0.15);
// a bottle with a cloth in its neck. The middle is where the hand holds it
function bottle(lit = true) {
  const t = thing();
  t.lathe([[0.026, -0.080], [0.0315, -0.074], [0.0315, 0.076], [0.0270, 0.094], [0.0135, 0.114], [0.0120, 0.142], [0.0150, 0.144], [0.0150, 0.153]], 9, { color: GLASS, bands: [darker(GLASS, 0.3), darker(GLASS, 0.2), GLASS, lighter(GLASS, 0.10), lighter(GLASS, 0.05), lighter(GLASS, 0.18), lighter(GLASS, 0.22)] });
  t.lathe([[0.0323, 0.053], [0.0326, 0.054], [0.0326, 0.077], [0.0320, 0.078]], 9, { color: C.bone, bands: ['BONE', darker('BONE', 0.06), 'BONE'] }); t.lathe([[0.0330, 0.061], [0.0330, 0.067]], 9, { color: 'DENIM' });
  t.tube([[0, 0.120, 0], [0, 0.128, 0]], 0.0150, 7, { color: C.clothDark });
  // the cloth: a stuffed knot and two loose ends
  t.box([0.026, 0.020, 0.024], { at: [0, 0.160, 0], rot: [0.1, 0.5, 0.15], color: C.cloth, bevel: 0.005, top: [0.7, 0.8] }); t.prism([[0.002, 0.150], [0.004, 0.170], [0.018, 0.173], [0.032, 0.156], [0.047, 0.118], [0.041, 0.104], [0.036, 0.114], [0.030, 0.106], [0.026, 0.120], [0.022, 0.140], [0.012, 0.152]], 0.030, { at: [0, 0, -0.002], rot: [0, 0.35, 0], color: C.cloth, bevel: 0.003 }); t.tube([[0, 0.160, 0], [-0.004, 0.182, -0.002], [0.002, 0.200, -0.004]], [0.0105, 0.0090, 0.0040], 5, { color: darker(C.clothDark, 0.35) });
  if (lit) { t.lathe([[0.0060, 0], [0.0095, 0.008], [0.0060, 0.022], [0, 0.036]], 5, { at: [0.001, 0.188, -0.003], rot: [0.05, 0, -0.08], color: 'LAMP', glow: 0.75 }); t.box([0.016, 0.0045, 0.013], { at: [0.0355, 0.1050, -0.015], rot: [0, 0.35, 0.10], color: 'LAMP', bevel: 0.001, glow: 0.4 }); }
  return t;
}
// turns a thing so that its y axis points along n
const facing = n => { const v = norm(n); return [Math.acos(v[1]), Math.atan2(v[0], v[2]), 0]; };
function alarmClock(far = 0) {
  const t = thing(), body = darker('MIST', 0.22), n = far ? 10 : 12;
  t.lathe(far ? [[0.036, -0.012], [0.038, 0.010], [0.0305, 0.0144]] : [[0.030, -0.012], [0.036, -0.008], [0.0375, 0.010], [0.0305, 0.0143]], n, { color: 'BONE', bands: far ? [body, lighter(body, 0.35)] : [darker(body, 0.3), body, lighter(body, 0.06)] });
  for (let i = 0; i < 12; i++) if (!far || i % 3 === 0) { const a = i * Math.PI / 6; tile(t, i % 3 ? 0.0024 : 0.0040, i % 3 ? 0.0042 : 0.0066, { at: [Math.sin(a) * 0.0260, 0.0146, Math.cos(a) * 0.0260], rot: [0, a, 0], color: 'INK' }); }
  tile(t, 0.0042, 0.0180, { at: [0.0050, 0.0150, -0.0060], rot: [0, -0.7, 0], color: 'INK' }); tile(t, 0.0030, 0.0240, { at: [0, 0.0154, -0.0110], color: 'INK' }); if (!far) t.lathe([[0.0036, 0.0140], [0.0030, 0.0180]], 6, { color: C.brass });
  for (const s of [1, -1]) { t.lathe([[0.0150, 0], [0.0145, 0.005], [0.0095, 0.0115], [0.0030, 0.0140]].filter((_, i) => !far || i % 2 === 0), far ? 6 : 8, { at: [s * 0.0215, 0.001, -0.0330], rot: [-Q, 0, 0], color: C.brass, bands: [far ? C.brass : C.brassDark, C.brass, lighter(C.brass, 0.25)] }); t.tube([[s * 0.022, 0.002, 0.030], [s * 0.028, 0.002, 0.044]], [0.0050, 0.0035], far ? 3 : 5, { color: C.steel }); }
  t.tube([[0, 0.001, -0.034], [0, 0.001, -0.050]], 0.0024, far ? 3 : 5, { color: C.steel }); t.box([0.010, 0.006, 0.006], { at: [0, 0.001, -0.050], color: C.bright, bevel: far ? 0 : 0.0012 });
  return t;
}
// three pipes, tape, a clock and wire. far = 1 for the thrown one: fewer sides
function pipeClock(far = 0) {
  const t = thing(), r = 0.0150, pc = [blend('STEEL', 'INK', 0.25), blend('STEEL', 'RUST', 0.30), blend('STEEL', 'INK', 0.10)], at = [0, 1, 2].map(i => { const a = i * 2.0944 + 0.5; return [Math.sin(a) * 0.0176, Math.cos(a) * 0.0176]; });
  at.forEach(([x, z], i) => { const h = [0.004, -0.006, 0][i]; t.lathe([[r, -0.090 + h], [r, 0.100 + h]], far ? 7 : 8, { at: [x, 0, z], color: pc[i] }); for (const y of [-0.100, 0.088]) t.lathe(far ? [[r + 0.0034, 0], [r + 0.0026, 0.020]] : [[r + 0.0012, 0], [r + 0.0034, 0.003], [r + 0.0034, 0.017], [r + 0.0012, 0.020]], 6, { at: [x, y + h, z], color: C.steel, bands: far ? [lighter(C.steel, 0.12)] : [C.bright, C.steel, C.bright], keep: true }); });
  for (const y of [-0.066, 0.064]) t.lathe(far ? [[0.0355, y - 0.009], [0.0355, y + 0.009]] : [[0.0345, y - 0.010], [0.0355, y - 0.007], [0.0355, y + 0.007], [0.0345, y + 0.010]], 9, { color: C.tape, bands: far ? [C.tape] : [lighter(C.tape, 0.15), C.tape, lighter(C.tape, 0.15)] });
  const n = norm([0.50, 0.34, -0.80]), c = [0.020, 0.112, -0.034]; t.add(alarmClock(far), { at: c, rot: facing(n) });
  t.tube([[0.046, 0.108, -0.022], [0.052, 0.090, 0.000], [0.036, 0.120, 0.014], [at[0][0], 0.116, at[0][1]]], 0.0026, far ? 3 : 5, { color: 'BONE' }); if (!far) t.tube([[-0.008, 0.108, -0.044], [-0.034, 0.100, -0.030], [-0.030, 0.124, -0.006], [at[2][0], 0.118, at[2][1]]], 0.0026, 5, { color: C.clothDark });
  return t;
}
// a small tin case with a paper label and our green cross
const cross5 = s => { const a = s * 0.18, b = s * 0.5; return [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]; };
function tin() {
  const t = thing(), c = darker('BONE', 0.16), e = { color: c, edge: 0.45 };
  t.box([0.200, 0.036, 0.128], { at: [0, -0.012, 0], bevel: 0.007, ...e }); t.box([0.206, 0.020, 0.134], { at: [0, 0.017, 0], bevel: 0.007, color: lighter(c, 0.25), edge: 0.5 });
  t.prism(cross5(0.070), 0.0016, { at: [0.018, 0.0275, 0], rot: [-Q, 0, 0], color: 'MOSS', bevel: 0.0003, edge: 0.1 });
  for (const s of [1, -1]) t.box([0.016, 0.022, 0.006], { at: [s * 0.055, 0.004, -0.068], color: C.steel, bevel: 0.0015, edge: 0.35 });
  // a roll of bandage held on the lid by a strap
  t.lathe([[0.017, -0.026], [0.019, -0.024], [0.019, 0.024], [0.017, 0.026]], 9, { at: [-0.052, 0.046, 0.010], rot: [Q, Q + 0.10, 0], color: C.bandage, bands: [C.bandage, lighter(C.bandage, 0.3), C.bandage] }); t.lathe([[0.0085, -0.0266], [0.0085, 0.0266]], 7, { at: [-0.052, 0.046, 0.010], rot: [Q, Q + 0.10, 0], color: darker(C.bandage, 0.45) });
  { const line = [[0.012, 0.0285], [-0.010, 0.0300], [-0.028, 0.0345], [-0.044, 0.0300], [-0.058, 0.0315], [-0.0705, 0.0290], [-0.0790, 0.0170], [-0.0765, 0.0030], [-0.0800, -0.0130]], e = thing(); side(e, [...line, ...[...line].reverse().map(([z, y], i) => [z + (i > 5 ? 0 : 0.0030), y - (i > 5 ? -0.0030 : 0)])], 0.044, { color: C.bandage, edge: 0.3, bevel: 0.0008 }); t.add(e, { at: [-0.0525, 0, 0], rot: [0, 0.10, 0] }); }
  chip(t, 1, 0.1026, 0.040, 0.016, 0.006); return t;
}

// ---------- hands without a gun ----------
// the left hand, open, pushing something away. 0,0,0 is the middle of the palm
function openHand() {
  const S = sculpt(), U = [0, 0.97, -0.24], wrist = [0.004, -0.066, -0.016], X = [1, 0, 0]; forearm(S, wrist, [0.13, -0.30, -0.24], { up: norm([0, 0.3, -1]) });
  const top = [0, 0.036, -0.004]; S.add(slab(wrist, top, { w: [0.058, 0.102], dp: [0.036, 0.032], mw: 0.092, r: 0.009, cut: 0.55, front: [0, 0, 1] }), 'skin', 0.008);
  bandage(S, along(wrist, top, 0.22), along(wrist, top, 0.74), [0.050, 0.046], [0.080, 0.104], [0, 0, 1], 3); bandage(S, along(wrist, [0.13, -0.30, -0.24], 0.05), along(wrist, top, 0.10), [0.054, 0.054], [0.064, 0.066], norm([0, 0.3, -1]), 2);
  const xs = [-0.038, -0.0125, 0.0130, 0.0375], ws = [0.0268, 0.0278, 0.0268, 0.0240], ls = [0.86, 0.95, 0.90, 0.76], sp = [-0.26, -0.07, 0.10, 0.30];
  for (let i = 0; i < 4; i++) { const b = [xs[i], 0.036 - Math.abs(i - 1.2) * 0.004, -0.004], q = (l, z) => add(b, [Math.sin(sp[i]) * l * ls[i], Math.cos(sp[i]) * l * ls[i], z]); finger(S, [b, q(0.044, -0.013), q(0.071, -0.003), q(0.090, 0.015)], { w: ws[i], stack: X }); S.add(ball(add(b, [0, 0.003, -0.015]), [0.0120, 0.013, 0.011]), 'skin', 0.005); S.add(ball(q(0.044, -0.021), [0.0095, 0.0085, 0.0070]), 'skin', 0.003); const n = [0, 0.35, -1], a = q(0.071, -0.003), e = q(0.090, 0.015); nail(S, a, e, n, ws[i] * 0.345); }
  const t0 = [-0.022, -0.040, 0.004], t1 = [-0.052, -0.006, 0.008], t2 = [-0.078, 0.018, 0.010], t3 = [-0.094, 0.040, 0.014], n = [-0.3, 0.2, -1];
  S.add(slab(t0, t1, { w: [0.040, 0.030], dp: [0.036, 0.029], r: 0.008, cut: 0.6, front: [0, 0, 1] }), 'skin', 0.012); S.add(slab(t1, t2, { w: [0.0275, 0.0250], dp: [0.0265, 0.0240], r: 0.006, cut: 0.6, front: [0, 0, 1] }), 'skin', 0.005); S.add(slab(along(t2, t1, 0.1), t3, { w: [0.0250, 0.0180], dp: [0.0240, 0.0180], mw: 0.0245, r: 0.006, cut: 0.6, front: [0, 0, 1] }), 'skin', 0.004); nail(S, t2, t3, n, 0.0090); void U;
  return S;
}
// a hand that holds a flat box from the side: fingers below, thumb on top. s = 1 left hand, -1 right hand, w = half width of the box, y0 / y1 = its lower and upper face
function boxHand(s, w, y0, y1) {
  const S = sculpt(), P = (x, y, z) => [s * x, y, z], wrist = P(w + 0.052, y0 - 0.030, -0.088), palm = P(w + 0.004, y0 - 0.013, 0.004), lie = norm(P(0.55, 0, 1).map((v, i) => i === 0 ? v * -1 : v)), m = s > 0 ? 'skin' : 'strap', elbow = P(w + 0.10, -0.26, -0.33);
  forearm(S, wrist, elbow, { up: norm([s * -0.3, 1, 0.2]) });
  S.add(slab(wrist, palm, { w: [0.034, 0.030], dp: [0.056, 0.096], md: 0.086, r: 0.009, cut: 0.55, front: lie }), m, 0.008); S.add(slab(P(w + 0.022, y0 - 0.010, -0.050), P(w + 0.013, y0 + 0.010, 0.010), { w: [0.034, 0.028], dp: [0.050, 0.070], r: 0.008, cut: 0.6, front: [0, 0, 1] }), m, 0.010);
  for (let i = 0; i < 4; i++) { const z = 0.040 - i * 0.0245; finger(S, [P(w - 0.002, y0 - 0.013, z), P(w - 0.044, y0 - 0.0135, z + 0.012), P(w - 0.070, y0 - 0.012, z + 0.018), P(w - 0.090, y0 - 0.010, z + 0.022)], { w: 0.0235, stack: [0, 0, 1], glove: s < 0 ? 0.8 : 0 }); }
  const t0 = P(w + 0.030, y0 + 0.004, -0.046), t1 = P(w + 0.014, y1 - 0.004, -0.018), t2 = P(w - 0.010, y1 + 0.013, 0.002), t3 = P(w - 0.034, y1 + 0.0100, 0.014), n = [0, 1, 0];
  S.add(slab(t0, t1, { w: [0.036, 0.029], dp: [0.034, 0.029], r: 0.008, cut: 0.6, front: n }), m, 0.012); if (s < 0) S.add(slab(along(t0, t1, 0.76), along(t1, t2, 0.18), { w: 0.031, dp: 0.031, r: 0.002, cut: 0.6, front: n }), 'extra', 0);
  S.add(slab(t1, t2, { w: [0.0280, 0.0265], dp: [0.0280, 0.0255], r: 0.006, cut: 0.6, front: n }), 'skin', 0.004); S.add(slab(along(t2, t1, 0.08), t3, { w: [0.0265, 0.0200], dp: [0.0250, 0.0175], mw: 0.026, r: 0.006, cut: 0.6, front: n }), 'skin', 0.004); nail(S, t2, t3, n, 0.0092);
  if (s > 0) { bandage(S, along(wrist, palm, 0.02), along(wrist, palm, 0.86), [0.070, 0.102], [0.046, 0.042], lie, 4); bandage(S, along(wrist, elbow, 0.055), along(wrist, palm, 0.08), [0.062, 0.064], [0.055, 0.053], norm([-0.3, 1, 0.2]), 2); }
  else { const d = norm(sub(wrist, palm)); S.add(slab(add(wrist, mul(d, -0.016)), add(wrist, mul(d, 0.004)), { w: 0.050, dp: 0.064, r: 0.003, cut: 0.6, front: norm([0.3, 1, 0.2]) }), 'extra', 0); }
  return S;
}

// ---------- things in the world ----------
const FAR = { small: [0, 0.10, 0.34] };      // which small pieces the simpler versions leave out
const WORLD = {
  w_molotov() { const t = thing(); t.add(bottle(true), { at: [0, -0.050, 0] }); return t.mesh({ ground: false, small: [0, 0.1, 0.3] }); },
  w_clock() { const t = thing(); t.add(pipeClock(1), { at: [-0.004, -0.018, 0.008] }); return t.mesh({ ground: false, small: [0, 0.12, 0.3] }); },
  // shells are about twice as big as real ones, so that they can be seen. They lie along z, the middle is 0,0,0
  w_shell_brass() { const t = thing(); turned(t, [[0.0062, 0], [0.0080, 0.0015], [0.0080, 0.0040], [0.0062, 0.0052], [0.0076, 0.0068], [0.0076, 0.0330], [0.0068, 0.0360]], 7, { z: -0.018, color: C.brass, bands: [C.brass, C.brass, C.brassDark, C.brassDark, C.brass, lighter(C.brass, 0.25)] }); rod(t, 0.0178, 0.0184, 0.0055, 7, { color: C.hole, edge: 0, b: 0.0002 }); return t.mesh({ ground: false }); },
  w_shell_shot() { const t = thing(); turned(t, [[0.0110, 0], [0.0145, 0.002], [0.0145, 0.0055], [0.0126, 0.007], [0.0126, 0.022], [0.0120, 0.0225], [0.0120, 0.064], [0.0132, 0.070]], 8, { z: -0.035, color: C.card, bands: [C.brass, C.brass, C.brassDark, C.brass, C.brassDark, C.card, lighter(C.card, 0.2)] }); rod(t, 0.0348, 0.0354, 0.0100, 8, { color: C.hole, edge: 0, b: 0.0002 }); return t.mesh({ ground: false }); },
  w_mag() { const t = thing(), m = thing(); side(m, [[0.095, 0], [0.040, 0.003], [-0.030, 0.000], [-0.100, -0.012], [-0.096, 0.036], [-0.030, 0.047], [0.040, 0.050], [0.095, 0.047]], 0.026, { color: C.blued, edge: 0.36, bevel: 0.003 }); for (const s of [1, -1]) for (const z of [-0.055, -0.010, 0.035]) m.box([0.002, 0.030, 0.006], { at: [s * 0.0132, 0.024 - (z < -0.04 ? 0.006 : 0), z], color: C.steel, bevel: 0, edge: 0.3 }); side(m, [[-0.098, -0.016], [-0.108, -0.018], [-0.104, 0.042], [-0.094, 0.040]], 0.032, { color: C.bluedDark, edge: 0.36, bevel: 0.002 }); rod(m, 0.080, 0.106, 0.008, 6, { y: 0.026, color: C.brass }); t.add(m, { at: [0.024, 0.0165, 0], rot: [0, 0, Q] }); return t.mesh({ dirt: 0.15 }); },
  // rope handles, painted boards, the lid pushed back: brass shows from above
  w_ammobox() {
    return levels((t, l) => {
      const g = blend('OLIVE', 'WOOD', 0.30), W = 0.50, D = 0.27, H = 0.20, b = l ? 0 : 0.005, up = [-Q, 0, 0];
      for (const s of [1, -1]) { const turn = s > 0 ? 0 : Math.PI; if (l < 2) for (let i = 0; i < 2; i++) plate(t, [W, 0.097, 0.018], { at: [0, 0.050 + i * 0.101, s * (D / 2 - 0.009)], rot: [0, turn, 0], color: i ? g : darker(g, 0.14), bevel: b }); else plate(t, [W, H, 0], { at: [0, H / 2, s * D / 2], rot: [0, turn, 0], color: g, bevel: 0 });
        plate(t, [D - 0.02, H, 0], { at: [s * W / 2, H / 2, 0], rot: [0, s * Q, 0], color: darker(g, 0.08), bevel: 0 }); }
      // inside: the far wall in shadow, a layer of dark paper, two rows of cartridges
      plate(t, [W - 0.03, 0.10, 0], { at: [0, 0.15, -D / 2 + 0.018], color: darker(g, 0.5), bevel: 0 }); plate(t, [W - 0.02, 0.10, 0], { at: [0, 0.15, D / 2 - 0.018], rot: [0, Math.PI, 0], color: darker(g, 0.35), bevel: 0 }); for (const s of [1, -1]) plate(t, [D - 0.02, 0.10, 0], { at: [s * (W / 2 - 0.014), 0.15, 0], rot: [0, -s * Q, 0], color: darker(g, 0.40), bevel: 0 });
      plate(t, [W - 0.03, D - 0.03, 0], { at: [0, 0.125, 0], rot: up, color: blend('WOOL', 'INK', 0.55), bevel: 0 });
      if (l < 2) for (let i = 0; i < (l ? 6 : 7); i++) for (let k = 0; k < (l ? 1 : 2); k++) { const n = 5, x = -0.183 + i * 0.0605 + (k ? 0.010 : -0.010), z = 0.028 + k * 0.058, P = (a, r, y) => [x + Math.sin(a * 2 * Math.PI / n) * r, y, z + Math.cos(a * 2 * Math.PI / n) * r]; for (let a = 0; a < n; a++) { if (a === 0 || a === 1 || a === 4 || a === 2) t.tris([[P(a, 0.024, 0.128), P(a + 1, 0.024, 0.128), P(a + 1, 0.024, 0.162)], [P(a, 0.024, 0.128), P(a + 1, 0.024, 0.162), P(a, 0.024, 0.162)]], { color: a % 2 ? C.brass : lighter(C.brass, 0.08) }); t.tris([[P(a, 0.024, 0.162), P(a + 1, 0.024, 0.162), [x, 0.177, z]]], { color: a % 2 ? C.steel : lighter(C.steel, 0.15) }); } }
      // the lid lies across the back
      const lid = { rot: [-Q + 0.10, 0.05, 0.02] }; t.box([W + 0.01, 0.022, D - 0.10], { at: [0.012, 0.224, -0.082], rot: [0.10, 0.05, 0.02], color: lighter(g, 0.12), bevel: l ? 0 : 0.005 }); if (l < 2) for (const x of [-0.17, 0.17]) plate(t, [0.050, D - 0.11, 0.016], { at: [x, 0.243, -0.084], ...lid, color: g, bevel: b * 0.8 });
      for (const s of [1, -1]) { if (l < 2) for (const x of [-0.222, 0.222]) plate(t, [0.044, H + 0.004, 0.008], { at: [x, H / 2, s * (D / 2 + 0.003)], rot: [0, s > 0 ? 0 : Math.PI, 0], color: C.steel, bevel: l ? 0 : 0.003, edge: 0.3 });
        t.tube(l > 1 ? [[s * 0.246, 0.140, -0.070], [s * 0.280, 0.098, 0], [s * 0.246, 0.140, 0.070]] : [[s * 0.246, 0.140, -0.070], [s * 0.276, 0.108, -0.040], [s * 0.276, 0.108, 0.040], [s * 0.246, 0.140, 0.070]], 0.0135, l ? 3 : 5, { color: C.cloth, keep: true }); }
      flatSeven(t, 0.13, { at: [0, 0.035, D / 2 + 0.0012] }); if (!l) for (const s of [1, -1]) plate(t, [0.060, 0.012, 0], { at: [s * 0.110, 0.095, D / 2 + 0.0012], color: darker('BONE', 0.12), bevel: 0 });
    });
  },
  // the first-aid box: pale metal, our green cross, one dented corner and a strap that holds it shut
  w_medbox() {
    return levels((t, l) => {
      const c = darker('BONE', 0.16), dent = blend('BONE', 'STEEL', 0.75), b = l ? 0 : 0.016, up = [-Q, 0, 0];
      t.box([0.44, 0.17, 0.24], { at: [0, 0.095, 0], color: c, bevel: b, edge: 0.4, keep: true }); t.box([0.456, 0.070, 0.256], { at: [0, 0.205, 0], color: lighter(c, 0.30), bevel: b, edge: 0.5, keep: true }); if (l < 2) t.box([0.40, 0.02, 0.20], { at: [0, 0.010, 0], color: C.tape, bevel: 0, keep: true });
      flatCross(t, 0.150, { at: [0, 0.2412, 0], rot: up }); flatCross(t, 0.105, { at: [0, 0.095, 0.1212] }); if (l > 1) return;
      for (const s of [1, -1]) { plate(t, [0.036, 0.060, 0.012], { at: [s * 0.140, 0.172, 0.130], color: C.steel, bevel: l ? 0 : 0.003, edge: 0.35 }); plate(t, [0.076, 0.074, 0.008], { at: [s * 0.186, 0.056, 0.121], color: C.steel, bevel: l ? 0 : 0.003, edge: 0.3 }); plate(t, [0.060, 0.074, 0.008], { at: [s * 0.221, 0.056, 0.092], rot: [0, s * Q, 0], color: C.steel, bevel: l ? 0 : 0.003, edge: 0.3 });
        t.tube([[s * 0.222, 0.155, -0.055], [s * 0.254, 0.132, -0.040], [s * 0.254, 0.132, 0.040], [s * 0.222, 0.155, 0.055]], 0.011, l ? 3 : 5, { color: '#5A4531' }); }
      if (!l) for (const [x, y, w, h] of [[-0.090, 0.158, 0.030, 0.010], [0.085, 0.030, 0.045, 0.012], [0.105, 0.040, 0.014, 0.012]]) plate(t, [w, h, 0], { at: [x, y, 0.1210], rot: [0, 0, 0.1], color: dent, bevel: 0 });
    });
  },
  // supply crate: rope handles, one plank replaced by another wood, our number on the lid
  w_crate() {
    return levels((t, l) => {
      const base = blend('WOOD', 'WOOL', 0.45), cols = [base, blend('WOOD', 'CONCRETE', 0.28), darker(base, 0.16), blend('WOOD', 'CONCRETE', 0.48)], S = 0.70, h = S / 2, b = l ? 0 : 0.007, up = [-Q, 0, 0];
      t.box([S - 0.10, S - 0.02, S - 0.10], { at: [0, h, 0], color: l > 1 ? base : darker('WOOD', 0.62), bevel: 0, keep: true });
      for (let f = 0; f < 4; f++) {
        const w = thing(); if (l < 2) for (let i = 0; i < 4; i++) plate(w, [S - 0.13, 0.150, 0], { at: [0, 0.103 + i * 0.165, h - 0.032 - (i % 2) * 0.004], rot: [0, 0, Math.sin(i * 5 + f * 2) * 0.012], color: (i + f * 3) % 7 === 2 ? blend('CONCRETE', 'WOOD', 0.35) : cols[(i + f) % 3], bevel: 0 });
        if (f % 2 === 0) plate(w, [0.090, 0.735, 0.026], { at: [0, h, h - 0.014], rot: [0, 0, 0.785], color: cols[1], bevel: b });
        plate(w, [S - 0.165, 0.085, 0.036], { at: [0, 0.0425, h - 0.020], color: cols[(f + 2) % 4], bevel: b }); plate(w, [S - 0.165, 0.085, 0.036], { at: [0, S - 0.0425, h - 0.020], color: cols[f % 3], bevel: 0 });
        // the corner post, only its outer faces
        { const a = h - 0.086, e = l ? 0.0001 : 0.012, d = h - 0.042, pc = darker(cols[f % 3], 0.14), wall = (x0, z0, x1, z1) => [[[x0, 0, z0], [x1, 0, z1], [x1, S, z1]], [[x0, 0, z0], [x1, S, z1], [x0, S, z0]]]; w.tris([...wall(a, h, h - e, h), ...wall(h, h - e, h, a), ...wall(a, d, a, h), ...wall(h, a, d, a)], { color: pc }); if (!l) w.tris(wall(h - e, h, h, h - e), { color: lighter(pc, 0.25) }); }
        t.add(w, { rot: [0, f * Q, 0] });
      }
      for (let i = 0; i < 4; i++) plate(t, [0.163, S - 0.01 - (i % 3) * 0.015, 0.034], { at: [-0.2535 + i * 0.169, S + 0.006 + (i % 2) * 0.004, Math.sin(i * 4) * 0.006], rot: [-Q, Math.sin(i * 7) * 0.016, 0], color: cols[(i + 1) % 4], bevel: b }); if (l < 2) for (const z of [-0.24, 0.24]) plate(t, [S - 0.04, 0.080, 0.030], { at: [0, S + 0.034, z], rot: up, color: darker(base, 0.22), bevel: b });
      if (l < 2) for (const s of [1, -1]) { t.tube([[s * 0.325, 0.480, -0.150], [s * 0.384, 0.420, -0.095], [s * 0.392, 0.395, 0], [s * 0.384, 0.420, 0.095], [s * 0.325, 0.480, 0.150]], 0.021, l ? 3 : 5, { color: C.cloth }); for (const z of [-0.150, 0.150]) plate(t, [0.062, 0.062, 0.040], { at: [s * 0.342, 0.484, z], rot: [0, s * Q, 0], color: C.clothDark, bevel: 0 }); }
      flatSeven(t, 0.30, { at: [0, S + 0.0282, 0.15], rot: up });
    });
  },
  // a sculpted sack of cloth, tied with rope and patched
  w_sack() {
    const S = sculpt(), cloth = blend('CLAY', 'CONCRETE', 0.42), burlap = { top: cloth, extra: blend('OLIVE', 'CONCRETE', 0.25), strap: darker('CLAY', 0.5), extra2: lighter(cloth, 0.18) };
    S.add(slab([0, 0.0, 0], [0.01, 0.40, 0], { w: [0.40, 0.24], mw: 0.47, dp: [0.32, 0.20], md: 0.37, r: 0.05, cut: 0.6 }), 'top', 0.03); S.add(slab([0.10, 0.03, 0.05], [0.12, 0.20, 0.04], { w: 0.22, dp: 0.24, r: 0.04, cut: 0.7 }), 'top', 0.05); S.add(slab([-0.12, 0.02, 0.03], [-0.10, 0.24, 0.0], { w: 0.2, dp: 0.28, r: 0.04, cut: 0.7 }), 'top', 0.05);
    S.add(slab([0.01, 0.37, 0], [0.02, 0.47, 0.005], { w: [0.20, 0.10], dp: [0.17, 0.09], r: 0.02, cut: 0.6 }), 'top', 0.03); S.add(slab([0.02, 0.455, 0.005], [0.03, 0.485, 0.006], { w: 0.115, dp: 0.105, r: 0.012, cut: 0.6 }), 'strap', 0); S.add(slab([0.03, 0.47, 0.005], [0.055, 0.575, 0.01], { w: [0.09, 0.20], dp: [0.08, 0.13], r: 0.015, cut: 0.7 }), 'extra2', 0.01); S.cut(slab([0.052, 0.56, 0.01], [0.06, 0.62, 0.01], { w: [0.05, 0.15], dp: [0.04, 0.09], r: 0.01 }), 0.004, 'strap');
    // it has slumped to one side, and a printed band goes around it
    S.add(slab([-0.17, 0.02, -0.03], [-0.13, 0.17, -0.02], { w: 0.14, dp: 0.22, r: 0.03, cut: 0.7 }), 'top', 0.04); for (const [y, h] of [[0.150, 0.100]]) S.paint(slab([-0.02, y, 0], [-0.017, y + h, 0.002], { w: 0.8, dp: 0.8, r: 0.001, cut: 0 }), 'extra', ['top']);
    const lv = S.levels({ step: 0.012, tris: [440, 170, 60], facet: 0.75, colours: burlap }).map(s => bake(s, [], { reach: 0.2 })); return { size: lv[0].size, lods: lv.map(l => l.lods[0]) };
  },
  // the torch under the barrel: a watchman's lamp cut short, with a hose clip around it and a jaw on top that grips the rail. 0,0,0 = the middle of the jaw, all of it hangs below
  torch() {
    const t = thing(), y = -0.024, B = C.black, E = C.enamel, E2 = lighter(E, 0.28), n = 10;
    turned(t, [[0, -0.0650], [0.0088, -0.0650], [0.0120, -0.0636], [0.0136, -0.0620], [0.0136, -0.0575], [0.0120, -0.0562], [0.0136, -0.0550], [0.0136, -0.0500], [0.0118, -0.0485]], n, { y, color: E, bands: [C.furniture, B, E2, E, darker(E, 0.4), E2, E, E2] });
    turned(t, [[0.0118, -0.0488], [0.0118, 0.0200]], n, { y, color: B, bands: [B] }); turned(t, [[0.0116, -0.0440], [0.0131, -0.0430], [0.0135, -0.0360], [0.0129, -0.0356], [0.0132, -0.0285], [0.0116, -0.0278]], n, { y, color: C.tape, bands: [darker(C.tape, 0.3), C.tape, darker(C.tape, 0.4), blend(C.tape, 'BONE', 0.10), darker(C.tape, 0.3)] });
    // the head, with fins that carry the heat away and a worn rim
    turned(t, [[0.0118, 0.0180], [0.0165, 0.0255], [0.0166, 0.0300], [0.0149, 0.0315], [0.0166, 0.0330], [0.0166, 0.0375], [0.0149, 0.0390], [0.0167, 0.0405], [0.0170, 0.0600], [0.0164, 0.0650], [0.0146, 0.0650], [0.0138, 0.0612]], n, { y, color: E, bands: [B, E, darker(E, 0.5), E2, E, darker(E, 0.5), E2, E, C.bright, C.bright, C.steel] });
    turned(t, [[0.0140, 0.0608], [0.0070, 0.0618], [0, 0.0622]], n, { y, color: blend('BONE', 'LAMP', 0.30), glow: 0.15, keep: true, bands: [blend('BONE', 'LAMP', 0.42), blend('BONE', 'LAMP', 0.12)] });
    // jaw, its knob, and the clip that somebody added because the jaw alone did not hold
    bar(t, [[-0.0100, -0.0150], [0.0100, -0.0150], [0.0122, -0.0085], [0.0122, -0.0012], [0.0108, 0], [-0.0108, 0], [-0.0122, -0.0012], [-0.0122, -0.0085]], -0.0140, 0.0140, { color: C.steel, bevel: 0.0014 }); for (const z of [-0.0070, 0.0070]) bar(t, [[-0.0124, -0.0076], [0.0124, -0.0076], [0.0124, -0.0036], [-0.0124, -0.0036]], z - 0.0016, z + 0.0016, { color: C.bluedDark, bevel: 0 });
    turned(t, [[0.0128, -0.0036], [0.0137, -0.0032], [0.0137, 0.0032], [0.0128, 0.0036]], n, { y, color: C.bright, bands: [C.steel, C.bright, C.steel] }); t.lathe([[0.0058, 0], [0.0066, 0.0012], [0.0066, 0.0052], [0.0050, 0.0066], [0, 0.0066]], 8, { at: [0.0120, -0.0058, 0], rot: [0, 0, -Q], color: C.brass, bands: [C.brassDark, C.brass, lighter(C.brass, 0.3), C.brass] }); t.box([0.0050, 0.0062, 0.0090], { at: [0.0128, y - 0.0040, 0], color: C.steel, bevel: 0.0008 });
    for (const [s, z, yy, r] of [[1, 0.0520, y + 0.003, 0.0022], [-1, 0.0480, y - 0.002, 0.0018]]) chip(t, s, 0.0166, z, yy, r);
    return { ...t.mesh({ reach: 0.03, small: [0, 0.24, 0.4] }), meta: { lens: [0, y, 0.0622] } };
  },
  // a storm lantern, the light everybody knows: amber glass, steel cage, wire handle
  w_lantern() {
    const t = thing(), en = blend('STEEL', 'DENIM', 0.45), e2 = lighter(en, 0.3);
    t.lathe([[0.076, 0], [0.078, 0.036], [0.060, 0.056], [0.036, 0.062]], 9, { color: en, bands: [en, e2, en] }); t.lathe([[0.043, 0.062], [0.043, 0.078], [0.036, 0.082]], 8, { color: C.brass, bands: [C.brassDark, C.brass] });
    t.lathe([[0.034, 0.080], [0.048, 0.105], [0.050, 0.130], [0.042, 0.165], [0.032, 0.180]], 8, { color: 'LAMP', glow: 0.34, keep: true }); for (let i = 0; i < 4; i++) { const a = i * Q + Q / 2, x = Math.sin(a), z = Math.cos(a); t.tube([[x * 0.042, 0.078, z * 0.042], [x * 0.056, 0.110, z * 0.056], [x * 0.055, 0.148, z * 0.055], [x * 0.040, 0.184, z * 0.040]], 0.0038, 3, { color: darker(C.steel, 0.4) }); }
    t.lathe([[0.046, 0.180], [0.044, 0.200], [0.030, 0.212], [0.030, 0.232], [0.041, 0.238], [0.034, 0.252], [0.010, 0.259]], 8, { color: en, bands: [en, e2, darker(en, 0.35), en, e2, en] });
    for (const s of [1, -1]) t.tube([[s * 0.066, 0.030, 0], [s * 0.081, 0.070, 0], [s * 0.081, 0.170, 0], [s * 0.060, 0.204, 0], [s * 0.030, 0.208, 0]], 0.0095, 4, { color: en, edge: 0.3, keep: true });
    t.tube([[0.080, 0.176, 0], [0.074, 0.250, 0.010], [0.040, 0.296, 0.018], [-0.040, 0.296, 0.018], [-0.074, 0.250, 0.010], [-0.080, 0.176, 0]], 0.0055, 4, { color: C.bright, keep: true });
    return t.mesh({ reach: 0.08, small: [0, 0.2, 0.4] });
  },
};

const props = {};
const t0 = Date.now(), HAND = { step: 0.0032, tris: 1480 };
for (const [name, make] of Object.entries(GUNS)) {
  if (!wanted('fp_' + name)) continue;
  const g = make(), s = { body: grown(soupOf(g.body), g.grow), move: grown(soupOf(g.move), g.grow), mag: grown(soupOf(g.mag), g.grow), right: g.right.soup(HAND), left: g.left.soup(HAND) }, hold = name === 'shotgun' ? ['body', 'move', 'right', 'left'] : ['body', 'move', 'mag', 'right', 'left'];
  const others = me => hold.filter(k => k !== me).flatMap(k => s[k]);
  props['fp_' + name + '_body'] = { ...bake(s.body, others('body')), meta: g.meta }; props['fp_' + name + '_move'] = { ...bake(s.move, others('move')), meta: { back: g.back } };
  props['fp_' + name + '_mag'] = { ...bake(s.mag, name === 'shotgun' ? [] : s.body), meta: { out: g.out } }; props['fp_' + name + '_right'] = bake(s.right, others('right')); props['fp_' + name + '_left'] = bake(s.left, others('left'));
  console.log(name, 'together', hold.reduce((n, k) => n + s[k].length, 0), 'triangles', Date.now() - t0, 'ms');
}
// the other things in the hands. rest = where 0,0,0 sits from the eye, like for the guns
const LEAN = 0.16;
const HELD = {
  shove() { return { hands: openHand(), meta: { rest: [0.075, -0.085, 0.40], reach: [-0.05, 0.03, 0.16] } }; },
  molotov() { const t = thing(); t.add(bottle(true), { rot: [LEAN, 0, 0] }); return { t, hands: rightHand({ tilt: LEAN, a: 0.0315, b: 0.0315, round: 0.0315 }), meta: { rest: [-0.135, -0.150, 0.42], flame: [0.001, Math.cos(LEAN) * 0.212, Math.sin(LEAN) * 0.212] } }; },
  clock() { const t = thing(); t.add(pipeClock(), { rot: [LEAN, 0, 0] }); return { t, hands: rightHand({ tilt: LEAN, a: 0.0335, b: 0.0335, round: 0.0335 }), meta: { rest: [-0.130, -0.150, 0.40] } }; },
  medkit() { const t = tin(), l = boxHand(1, 0.100, -0.030, 0.027), r = boxHand(-1, 0.100, -0.030, 0.027); return { t, hands: l, hands2: r, turn: [-0.42, 0, 0], meta: { rest: [-0.010, -0.135, 0.42] } }; },
};
for (const [name, make] of Object.entries(HELD)) {
  if (!wanted('fp_' + name)) continue; const g = make(), o = { step: 0.0032, tris: name === 'shove' ? 2200 : 1700 };
  let s = [...(g.t ? soupOf(g.t) : []), ...g.hands.soup(o), ...(g.hands2 ? g.hands2.soup(o) : [])]; if (g.turn) { const m = euler(g.turn); s = s.map(t => ({ ...t, p: t.p.map(p => rot(m, p)), n: t.n && t.n.map(n => rot(m, n)) })); }
  props['fp_' + name] = { ...bake(s), meta: g.meta }; console.log(name, Date.now() - t0, 'ms');
}
for (const [name, make] of Object.entries(WORLD)) if (wanted(name) || wanted('world')) { const m = make(); props[name] = { ...m, meta: m.meta || {} }; }
K.saveModels('weapons', { props }, process.argv[2]);
