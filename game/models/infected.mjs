// The townspeople: eight bodies on one rig, and all their movements.
// node models/infected.mjs [folder for the result] [only these bodies, for example a,c]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as K from '../tools/kit.mjs';
const { slab, block, ball, capsule, shape, figure, personRig, wave, curve, saveModels, add, sub, mul, mix, rot, norm, dot, cross, len } = K;

// ====================================================================== rig
// The normal person, plus a front and a back flap for skirts and long coats. The flaps follow the legs by themselves (see "flaps").
// helm = the helmet of those in armour. The game hides this bone when it is shot off. It has to stay among the first 24 bones (the hide mask travels as a float)
export const rig = personRig({ bones: [['flapF', 'hips', [0, 0.02, 0.05]], ['flapB', 'hips', [0, 0.02, -0.05]], ['helm', 'head', [0, 0.10, 0]]] });
const at = rig.at, HY = at.head[1], SIDES = [['L', 1], ['R', -1]];

// ====================================================================== small sculpting helpers
const both = fn => SIDES.forEach(([S, s]) => fn(s, S));
const grow = (s, d, lo = s.lo, hi = s.hi) => shape(lo, hi, d);
const inflate = (s, t) => shape(s.lo.map(v => v - t), s.hi.map(v => v + t), (x, y, z) => s.d(x, y, z) - t);          // the same shape, thicker: cloth over a body
const minus = (s, hole) => grow(s, (x, y, z) => Math.max(s.d(x, y, z), -hole.d(x, y, z))), inside = (s, area) => shape(s.lo.map((v, i) => Math.max(v, area.lo[i])), s.hi.map((v, i) => Math.min(v, area.hi[i])), (x, y, z) => Math.max(s.d(x, y, z), area.d(x, y, z)));
const frontHalf = s => grow(s, (x, y, z) => Math.max(s.d(x, y, z), -z - 0.012)), backHalf = s => grow(s, (x, y, z) => Math.max(s.d(x, y, z), z - 0.012));
const saw = v => Math.abs(((v % 1) + 1) % 1 - 0.5) * 2;                       // 0 to 1 and back, with sharp corners
// a torn lower edge: teeth of different length around the body
const torn = (s, y0, deep, teeth, seed = 0) => FAR ? s : grow(s, (x, y, z) => { const a = Math.atan2(x, z) / 6.2832 * teeth + seed, k = 0.55 + 0.45 * Math.sin(Math.floor(a) * 2.7 + seed * 9); return Math.max(s.d(x, y, z), (y0 + deep * k * saw(a) - y) * 0.6); });
// flat pleats, deeper toward the hem
const pleats = (s, n, deep, y0, y1) => FAR ? s : grow(s, (x, y, z) => { const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1))); return s.d(x, y, z) + deep * t * saw(Math.atan2(x, z) / 6.2832 * n); });

// The two versions for the distance are sculpted again without small things: closed skirts, mitten hands, bigger eyes
let FAR = false;
// places along the limbs of one side
const limb = S => ({ sh: at['arm' + S], el: at['fore' + S], wr: at['hand' + S], hip: at['leg' + S], kn: at['shin' + S], an: at['foot' + S], up: rig.dir('arm' + S), lo: rig.dir('fore' + S) });

// ====================================================================== head
// one skull with planes: brow, cheekbones, hollow cheeks, open mouth with teeth. Numbers are multipliers unless they are places.
function head(f, o = {}) {
  const { dy = 0, dz = 0.02, w = 1, jaw = 1, nose = 1, brow = 1, cheek = 1, gape = 1, long = 1, blood = 1, side = 1, neck = 1, eye = 1, ears = true } = o;
  const p = (x, y, z) => [x * w, HY + dy + y * long, dz + z], B = (c, size, q = {}) => block(p(...c), [size[0] * w, size[1] * long, size[2]], q);
  const skin = (s, k, bone = 'head', tone) => f.add(s, { mat: 'skin', bone, k, tone });
  // neck: a leaning column and two hard cords
  skin(slab([0, 1.385, -0.03], p(0, 0.06, -0.03), { w: [0.125 * neck, 0.105 * neck], dp: [0.125 * neck, 0.115 * neck], r: 0.02, cut: 0.6 }), 0.03, 'neck');
  both(s => skin(slab([s * 0.028, 1.425, 0.035], p(s * 0.056, 0.055, -0.025), { w: 0.026, dp: 0.03, r: 0.008 }), 0.012, 'neck'));
  // skull and face
  skin(B([0, 0.146, -0.016], [0.172, 0.144, 0.210], { r: 0.026, cut: 0.62, top: [0.98, 0.94] }), 0.02); skin(B([0, 0.222, -0.022], [0.162, 0.048, 0.190], { r: 0.016, cut: 0.62, top: [0.66, 0.68] }), 0.024);
  skin(B([0, 0.098, 0.036], [0.122, 0.12, 0.130], { r: 0.014, cut: 0.55, top: [1.20, 1.0] }), 0.02);
  skin(B([0, 0.150, 0.092], [0.148, 0.028 * brow, 0.040 * brow], { r: 0.006, cut: 0.7, rot: [0.35, 0, 0], top: [0.9, 0.7] }), 0.010);
  both(s => skin(slab(p(s * 0.030, 0.082, 0.096), p(s * 0.080, 0.100, 0.018), { w: 0.030 * cheek, dp: 0.026, r: 0.006, cut: 0.6 }), 0.010));
  skin(slab(p(0, 0.146, 0.100), p(0, 0.083, 0.128 + 0.012 * nose), { w: [0.022, 0.038 * nose], dp: [0.026, 0.036], r: 0.005, cut: 0.6 }), 0.010);
  skin(B([0, 0.058, 0.082], [0.076, 0.036, 0.062], { r: 0.008, cut: 0.6 }), 0.012);
  if (ears) both(s => skin(B([s * 0.090, 0.108, -0.010], [0.022, 0.062, 0.042], { r: 0.006, cut: 0.4, rot: [0.15, s * 0.35, s * -0.1], top: [1, 1.25] }), 0.006));
  // the jaw hangs open, a bit crooked
  const jy = -0.006 - 0.020 * gape;
  both(s => skin(slab(p(s * 0.066 * jaw, 0.062, -0.002), p(s * 0.036 * jaw, jy, 0.082), { w: 0.030, dp: 0.040, r: 0.008, cut: 0.6 }), 0.014, 'jaw'));
  skin(block(p(0.003, jy - 0.006, 0.076), [0.084 * jaw * w, 0.044, 0.058], { r: 0.008, cut: 0.6, rot: [0.22, 0, 0.04], top: [1.12, 1.05] }), 0.014, 'jaw');
  // hollows
  both(s => f.cut(ball(p(s * 0.084, 0.052, 0.062), [0.020, 0.030, 0.034]), { k: 0.012, mat: 'skin2' }));
  both(s => f.cut(ball(p(s * 0.041, 0.121, 0.120), [0.027 * eye, 0.017 * eye, 0.030]), { mat: 'dark', k: 0.004 }));
  const mh = 0.036 + 0.018 * gape, hole = (more, lower = 0) => slab(p(0.001, 0.024 - 0.008 * gape - lower, 0.052), p(0.004, 0.022 - 0.008 * gape - lower, 0.160), { w: 0.064 * w + more, dp: mh + more * 0.8, r: 0.004, cut: 0.95, front: [0.08, 1, 0] });
  f.cut(hole(0), { mat: 'dark', k: 0.003 });
  both(s => f.add(ball(p(s * 0.040, 0.118, FAR ? 0.112 : 0.099), FAR ? 0.019 : 0.0105), { mat: 'eyes', bone: 'head', k: 0 }));
  if (FAR) return p;
  // broken rows of teeth, cut in points like a saw
  const row = (y, z, wide, h, up, bone) => { const c = p(0, y, z), bar = block(c, [wide * w, h, 0.022], { r: 0.002, cut: 0.5 }), teeth = grow(bar, (x, yy, zz) => Math.max(bar.d(x, yy, zz), (up * (yy - c[1]) + h * (0.75 * saw((x - c[0]) / 0.0195 + 0.5) - 0.25)) * 0.7)); f.add(teeth, { mat: 'bone', bone, k: 0 }); f.paint(inside(inflate(teeth, 0.0025), hole(0.003)), { mat: 'bone' }); };
  // dark rings around the eyes, old blood from the mouth down the chin, then the teeth over it
  both(s => f.paint(ball(p(s * 0.042, 0.112, 0.105), [0.034, 0.030, 0.04]), { mat: 'skin2', only: ['skin'] }));
  if (blood) { f.paint(hole(0.016, 0.005), { mat: 'flesh', only: ['skin'] }); for (const [x, l, ww] of [[0.020, 0.090, 0.026], [-0.016, 0.050, 0.020]]) f.paint(slab(p(x * side, 0.010, 0.10), p(x * side * 1.2, -l * blood, 0.085), { w: [ww, 0.012], dp: 0.09, r: 0.002, cut: 0 }), { mat: 'flesh', only: ['skin'] }); }
  row(0.029, 0.099, 0.056, 0.024, -1, 'head'); row(jy + 0.026, 0.088, 0.044, 0.020, 1, 'jaw');
  return p;
}

// ====================================================================== hands and arms
// claws: x points to the palm, y down the limb, z to the thumb side
function hand(f, S, o = {}) {
  const s = S === 'L' ? 1 : -1, wr = at['hand' + S], m = rig.bindRot('hand' + S), q = (x, y, z) => add(wr, rot(m, [-s * x, -y, z])), big = o.big ?? 1, mat = o.mat ?? 'skin', B = 'hand' + S;
  if (FAR) { f.add(slab(q(0, -0.012, 0), q(0.012, 0.160 * big, 0), { w: [0.050, 0.040], dp: [0.070, 0.115 * big], r: 0.010, cut: 0.4 }), { mat: o.blood ? 'flesh' : mat, bone: B, k: 0.012 }); return; }
  f.add(slab(q(0, -0.012, 0), q(0.004, 0.088 * big, 0), { w: [0.046, 0.040], dp: [0.062, 0.100 * big], r: 0.010, cut: 0.55 }), { mat, bone: B, k: 0.012 });
  for (let i = 0; i < 4; i++) {
    const z = (0.038 - i * 0.0255) * big, y = 0.080 * big, l = [0.98, 1.08, 1.0, 0.84][i] * big, curl = [0.7, 1, 1.1, 1.3][i], a = q(0.003, y, z), b = q(0.002 + 0.006 * curl, y + 0.046 * l, z * 1.20), c = q(0.030 * curl, y + 0.078 * l, z * 1.28);
    f.add(capsule(a, b, 0.0140, 0.0128), { mat, bone: B, k: 0.005 }); f.add(capsule(b, c, 0.0128, 0.0085), { mat, bone: B, k: 0.003 });
    f.paint(ball(c, 0.017), { mat: o.tips ?? 'skin2', only: [mat] });
  }
  const t0 = q(0.006, 0.022, 0.030), t1 = q(0.016, 0.060, 0.076 * big), t2 = q(0.032, 0.094, 0.088 * big); f.add(capsule(t0, t1, 0.018, 0.0145), { mat, bone: B, k: 0.010 }); f.add(capsule(t1, t2, 0.0145, 0.009), { mat, bone: B, k: 0.003 });
  if (o.blood) f.paint(block(q(0.01, 0.160, 0.0), [0.12, 0.10, 0.2], { rot: [0.35, 0, s * 0.62] }), { mat: 'flesh', only: [mat, 'skin2'] });   // dipped to the knuckles
}
// bare arm, always there so that torn cloth shows something real
function bareArm(f, S, o = {}) {
  const { sh, el, wr } = limb(S), s = S === 'L' ? 1 : -1, t = o.thick ?? 1, from = o.from ?? 0;
  if (from < 1) f.add(slab(mix(sh, el, from), mix(sh, el, 1.04), { w: [0.098 * t, 0.078 * t], dp: [0.108 * t, 0.082 * t], r: 0.018, cut: 0.6 }), { mat: 'skin', bone: 'arm' + S, k: from ? 0.004 : 0.03 });
  f.add(slab(mix(el, wr, -0.06), mix(el, wr, 1.03), { w: [0.078 * t, 0.052 * t], mw: 0.074 * t, dp: [0.082 * t, 0.060 * t], md: 0.084 * t, r: 0.014, cut: 0.6 }), { mat: 'skin', bone: 'fore' + S, k: from ? 0.004 : 0.016 });
  f.add(block(add(el, [0, -0.004, -0.036 * t]), [0.036, 0.05, 0.026], { r: 0.008, cut: 0.6, rot: [0, 0, s * 0.62] }), { mat: 'skin', bone: 'fore' + S, k: 0.014 });
}
// sleeve: to = how far down (1 = elbow, 2 = wrist), cuff = 'plain', 'roll' or 'torn'
function sleeve(f, S, o = {}) {
  const { sh, el, wr } = limb(S), s = S === 'L' ? 1 : -1, { mat = 'top', to = 1.9, w = 1, cuff = 'plain', puff = 1, k = 0.035, drop = 0 } = o, U = 'arm' + S, L = 'fore' + S;
  const top = add(sh, [s * -0.030, 0.020 - drop, -0.004]), P = v => v <= 1 ? mix(sh, el, v) : mix(el, wr, v - 1), wide = v => (v <= 1 ? 0.150 + (0.112 - 0.150) * v : 0.112 - 0.010 * (v - 1)) * w;
  const a = Math.min(to, 1.05), end1 = mix(sh, el, a), tear = (sp, c, ax, bone) => { const d = norm(ax), side = norm(cross(d, [0, 0, 1])); return grow(sp, (x, y, z) => { const v = [x - c[0], y - c[1], z - c[2]], g = Math.atan2(dot(v, side), v[2]) / 6.2832 * 5 + s * 0.3; return Math.max(sp.d(x, y, z), (dot(v, d) + 0.055 * saw(g) * (0.6 + 0.4 * Math.sin(Math.floor(g) * 3.1))) * 0.6); }); };
  let up = slab(top, end1, { w: [0.142 * w, wide(a)], mw: 0.138 * w * puff, dp: [0.150 * w, wide(a) * 1.04], md: 0.142 * w * puff, r: 0.022, cut: 0.62 }); if (cuff === 'torn' && to <= 1) up = tear(up, end1, sub(el, sh)); f.add(up, { mat, bone: U, k });
  if (to > 1.05) {
    const b = P(to); let low = slab(mix(sh, el, 0.93), b, { w: [wide(1), wide(to)], mw: wide(1) * 1.06, dp: [wide(1) * 1.04, wide(to) * 1.05], md: wide(1) * 1.10, r: 0.018, cut: 0.62, front: [0, 0, 1] }); if (cuff === 'torn') low = tear(low, b, sub(wr, el)); f.add(low, { mat, bone: L, k: 0.018 });
    f.add(slab(add(P(0.86), [0, 0, 0.052 * w]), add(P(1.10), [0, 0, 0.050 * w]), { w: 0.07 * w, dp: 0.030, r: 0.006, cut: 0.7 }), { mat, bone: L, k: 0.010 });          // a fold in the bend
  }
  const e = P(to), ax = norm(to > 1.05 ? sub(wr, el) : sub(el, sh)), bone = to > 1.05 ? L : U;
  if (cuff === 'plain') f.add(slab(add(e, mul(ax, -0.034)), add(e, mul(ax, 0.006)), { w: wide(to) + 0.014, dp: wide(to) * 1.05 + 0.014, r: 0.006, cut: 0.6 }), { mat: o.cuffMat ?? mat, bone, k: 0.002 });
  if (cuff === 'roll') { f.add(slab(add(e, mul(ax, -0.060)), add(e, mul(ax, -0.004)), { w: wide(to) + 0.026, dp: wide(to) + 0.030, r: 0.012, cut: 0.5 }), { mat: o.cuffMat ?? mat, bone, k: 0.002 }); f.add(slab(add(e, mul(ax, -0.018)), add(e, mul(ax, 0.022)), { w: wide(to) + 0.008, dp: wide(to) + 0.012, r: 0.010, cut: 0.5 }), { mat: o.cuffMat ?? mat, bone, k: 0.002 }); }
}

// ====================================================================== legs and feet
function trousers(f, S, o = {}) {
  const { hip, kn, an } = limb(S), s = S === 'L' ? 1 : -1, { mat = 'legs', w = 1, hem = 0.90, flare = 1, cuff = false, torn: rip = 0 } = o;
  f.add(slab(add(hip, [s * 0.002, 0.045, 0]), mix(hip, kn, 1.04), { w: [0.172 * w, 0.126 * w], mw: 0.158 * w, dp: [0.192 * w, 0.138 * w], md: 0.180 * w, r: 0.022, cut: 0.62 }), { mat, bone: 'leg' + S, k: 0.030 });
  let sh = slab(mix(hip, kn, 0.95), mix(kn, an, hem), { w: [0.124 * w, 0.128 * w * flare], mw: 0.116 * w, dp: [0.136 * w, 0.150 * w * flare], md: 0.132 * w, r: 0.016, cut: 0.62 }); if (rip) { const e = mix(kn, an, hem); sh = shiftTorn(sh, e, rip); } f.add(sh, { mat, bone: 'shin' + S, k: 0.022 });
  f.add(block(add(kn, [0, 0.015, 0.056 * w]), [0.080 * w, 0.100, 0.036], { r: 0.008, cut: 0.7, rot: [-0.06, 0, 0] }), { mat, bone: 'shin' + S, k: 0.014 });                       // knee plane
  f.add(slab(add(mix(kn, an, hem - 0.30), [s * 0.01, 0, 0.052 * w]), add(mix(kn, an, hem - 0.10), [-s * 0.02, 0, 0.066 * w * flare]), { w: 0.055, dp: 0.026, r: 0.006, cut: 0.7 }), { mat, bone: 'shin' + S, k: 0.010 });   // cloth bunching above the shoe
  if (cuff) f.add(slab(mix(kn, an, hem - 0.10), mix(kn, an, hem + 0.01), { w: 0.142 * w * flare, dp: 0.164 * w * flare, r: 0.008, cut: 0.6 }), { mat, bone: 'shin' + S, k: 0.002 });
  f.paint(slab(mix(kn, an, 0.55), mix(kn, an, 1.1), { w: 0.3, dp: 0.3 }), { tone: 0.80, only: [mat] });
}
const shiftTorn = (s, c, deep) => grow(s, (x, y, z) => { const g = Math.atan2(x - c[0], z - c[2]) / 6.2832 * 5 + 0.2; return Math.max(s.d(x, y, z), (c[1] + deep * saw(g) * (0.6 + 0.4 * Math.sin(Math.floor(g) * 2.3)) - y) * 0.6); });
function bareLeg(f, S, o = {}) {
  const { hip, kn, an } = limb(S), t = o.thick ?? 1, mat = o.mat ?? 'skin';
  f.add(slab(mix(hip, kn, o.from ?? 0.3), mix(hip, kn, 1.04), { w: [0.128 * t, 0.090 * t], dp: [0.140 * t, 0.098 * t], r: 0.018, cut: 0.6 }), { mat, bone: 'leg' + S, k: 0.006 });
  f.add(slab(mix(hip, kn, 0.95), add(an, [0, -0.015, 0]), { w: [0.088 * t, 0.062 * t], mw: 0.092 * t, dp: [0.096 * t, 0.076 * t], md: 0.112 * t, r: 0.016, cut: 0.6 }), { mat, bone: 'shin' + S, k: 0.014 });
  f.add(block(add(kn, [0, 0.006, 0.040 * t]), [0.056, 0.066, 0.034], { r: 0.008, cut: 0.7 }), { mat, bone: 'shin' + S, k: 0.010 });
}
// kind: 'shoe', 'boot', 'wellie', 'slipper', 'trainer', 'heel', 'bare'
function foot(f, S, kind = 'shoe', mat = 'shoes') {
  const { kn, an } = limb(S), s = S === 'L' ? 1 : -1, x = an[0], F = 'foot' + S, H = 'shin' + S, sole = o => f.add(block([x, 0.014, 0.046], [0.112, 0.028, 0.288], { r: 0.006, cut: 0.35, ...o }), { mat: 'dark', bone: F, k: 0 });
  if (kind === 'bare') {
    f.add(slab([x, 0.075, -0.030], [x + s * 0.004, 0.034, 0.105], { w: [0.070, 0.098], dp: [0.080, 0.050], r: 0.012, cut: 0.6 }), { mat: 'skin', bone: F, k: 0.02 }); f.add(block([x, 0.030, -0.042], [0.066, 0.058, 0.060], { r: 0.014, cut: 0.5 }), { mat: 'skin', bone: F, k: 0.02 });
    for (let i = 0; i < 4; i++) f.add(capsule([x - s * (0.034 - i * 0.024), 0.022, 0.115], [x - s * (0.036 - i * 0.026), 0.016, 0.156 - i * 0.008], i ? 0.014 : 0.018, i ? 0.011 : 0.015), { mat: 'skin', bone: F, k: 0.006 }); f.paint(block([x, 0.0, 0.06], [0.2, 0.05, 0.4]), { mat: 'skin2', only: ['skin'] }); return;
  }
  const shaft = { boot: 0.68, wellie: 0.22, trainer: 0.86, shoe: 0.90 }[kind];
  if (shaft !== undefined) f.add(slab(mix(kn, an, shaft), add(an, [0, -0.04, 0]), { w: kind === 'wellie' ? [0.142, 0.106] : [0.104, 0.100], dp: kind === 'wellie' ? [0.158, 0.122] : [0.118, 0.122], r: 0.014, cut: 0.5 }), { mat, bone: H, k: 0.006 });
  if (kind === 'wellie') f.add(slab(mix(kn, an, 0.20), mix(kn, an, 0.27), { w: 0.158, dp: 0.174, r: 0.008, cut: 0.5 }), { mat, bone: H, k: 0.002 });
  if (kind === 'heel') { f.add(block([x, 0.052, 0.050], [0.088, 0.050, 0.250], { r: 0.012, cut: 0.5, rot: [0.12, 0, 0], top: [0.8, 0.86] }), { mat, bone: F, k: 0.006 }); f.add(block([x, 0.026, -0.058], [0.052, 0.052, 0.050], { r: 0.006 }), { mat: 'dark', bone: F, k: 0 }); f.add(block([x, 0.012, 0.096], [0.092, 0.024, 0.150], { r: 0.006, cut: 0.4 }), { mat: 'dark', bone: F, k: 0 }); return; }
  if (kind === 'slipper') { f.add(block([x, 0.046, 0.076], [0.110, 0.072, 0.200], { r: 0.020, cut: 0.4, top: [0.8, 0.7] }), { mat, bone: F, k: 0.01 }); f.add(block([x, 0.012, 0.040], [0.114, 0.024, 0.285], { r: 0.008, cut: 0.4 }), { mat, bone: F, k: 0 }); f.add(slab([x, 0.09, -0.02], [x, 0.03, -0.03], { w: 0.07, dp: 0.07, r: 0.014 }), { mat: 'skin', bone: F, k: 0.01 }); return; }
  f.add(block([x, 0.060, 0.026], [0.106, 0.086, 0.225], { r: 0.014, cut: 0.4, top: [0.78, 0.62] }), { mat, bone: F, k: 0.014 });
  f.add(block([x, 0.050, 0.118], [0.110, 0.066, 0.128], { r: 0.018, cut: 0.55, top: [0.74, 0.78] }), { mat, bone: F, k: 0.004 });
  if (kind === 'trainer') { f.add(block([x, 0.016, 0.046], [0.114, 0.032, 0.292], { r: 0.008, cut: 0.4 }), { mat: 'bone', bone: F, k: 0 }); f.add(block([x, 0.036, 0.166], [0.090, 0.044, 0.046], { r: 0.010, cut: 0.6, top: [0.9, 0.7] }), { mat: 'bone', bone: F, k: 0 }); f.add(slab([x, 0.094, 0.052], [x, 0.076, 0.110], { w: 0.050, dp: 0.026, r: 0.004, cut: 0.3 }), { mat: 'bone', bone: F, k: 0 }); } else sole();
}

// ====================================================================== trunk and clothes
const layer = (f, mat, parts, change = s => s, k) => parts.forEach(p => f.add(change(p.s), { mat, bone: p.bone, k: k ?? p.k }));
// the shapes of a trunk. w, d = width and depth, belly = extra in front, bust, hunch = bent back
function trunk(o = {}) {
  const { w = 1, d = 1, bust = 0, belly = 0, hunch = 0, top = 1.435, low = 0.93 } = o, P = [];
  P.push({ bone: 'spine', k: 0.03, s: slab([0, low, belly * 0.05], [0, 1.23, belly * 0.03], { w: [0.285 * w, 0.312 * w], mw: (0.292 + belly * 0.045) * w, dp: [0.196 * d, 0.208 * d], md: 0.200 * d + belly * 0.155, r: 0.022 + belly * 0.02, cut: 0.62 }) });
  P.push({ bone: 'chest', k: 0.03 + belly * 0.02, s: slab([0, 1.16, belly * 0.02], [0, top, -0.020], { w: [0.312 * w, 0.300 * w], mw: 0.366 * w, dp: [0.208 * d + belly * 0.06, 0.150 * d], md: 0.236 * d + belly * 0.02, r: 0.026, cut: 0.68 }) });
  both(s => P.push({ bone: 'chest', k: 0.03, s: slab([s * 0.035, 1.465, -0.030], [s * 0.165 * w, 1.400, -0.012], { w: [0.060, 0.070], dp: [0.095, 0.110], r: 0.018, cut: 0.6 }) }));
  if (bust) both(s => P.push({ bone: 'chest', k: 0.026, s: block([s * 0.066 * w, 1.262, 0.092 * d], [0.115, 0.105, 0.074 * bust], { r: 0.022, cut: 0.6, rot: [-0.24, s * 0.25, 0], top: [0.9, 0.66] }) }));
  if (hunch) P.push({ bone: 'chest', k: 0.05, s: slab([0, 1.17, -0.050], [0, 1.45, -0.070], { w: [0.24, 0.22], mw: 0.28 * w, dp: [0.12, 0.11], md: 0.12 + 0.05 * hunch, r: 0.03, cut: 0.62 }) });
  return P;
}
const pelvis = (f, o = {}) => { const { mat = 'legs', w = 1, d = 1, top = 1.0, dz = 0 } = o; f.add(slab([0, 0.842, 0], [0, top, dz], { w: [0.300 * w, 0.288 * w], dp: [0.204 * d, 0.200 * d], r: 0.024, cut: 0.62 }), { mat, bone: 'hips', k: 0.03 }); };
const belt = (f, o = {}) => { const { y = 0.985, z = 0, w = 0.312, d = 0.222, mat = 'strap', buckle = true } = o; f.add(slab([0, y - 0.021, z], [0, y + 0.021, z], { w, dp: d, r: 0.006, cut: 0.62 }), { mat, bone: 'hips', k: 0 }); if (buckle) f.add(block([0.004, y, z + d / 2 + 0.002], [0.056, 0.046, 0.020], { r: 0.004 }), { mat: 'metal', bone: 'hips', k: 0 }); };
// an outer layer that stands off the trunk and is really open in front. gap = [width at the hem, width at the collar] or null
function coat(f, body, o = {}) {
  const { mat = 'top', off = 0.020, hem = 0.90, hemW = 0.350, hemD = 0.262, dz = 0, gap = [0.16, 0.10], from = hem - 0.05, rag = 0, shift = 0, rip } = o;
  const hole = gap && slab([shift, from, 0.250], [shift * 0.3, 1.56, 0.200], { w: gap, dp: 0.34, r: 0.003, cut: 0 }), open = s => { if (hole) s = minus(s, hole); return rip && !FAR ? minus(s, rip) : s; };
  if (hem < 1.0) { let low = slab([0, hem, dz], [0, 1.10, dz], { w: [hemW, hemW * 0.985], mw: hemW * 0.965, dp: [hemD, hemD * 0.96], md: hemD * 0.95, r: 0.012, cut: 0.62 }); if (rag) low = torn(low, hem, rag, 9, 0.2); f.add(open(low), { mat, bone: 'hips', k: 0 }); }
  layer(f, mat, body, s => open(inflate(s, off)), 0.022); return hole;
}
// a band that lies on the cloth: straps, ties, aprons. area = where, parts = what it lies on
const band = (f, parts, area, thick, mat, o = {}) => parts.forEach(p => f.add(inside(inflate(p.s, thick), area), { mat, bone: o.bone || p.bone, k: 0 }));
const strapArea = (a, b, w, side = 0) => { const s = slab([a[0], a[1], side * 0.5], [b[0], b[1], side * 0.5], { w: Array.isArray(w) ? w : [w, w], dp: 1.0, r: 0.002, cut: 0 }); return shape([Math.min(a[0], b[0]) - 0.1, Math.min(a[1], b[1]) - 0.1, -0.6], [Math.max(a[0], b[0]) + 0.1, Math.max(a[1], b[1]) + 0.1, 0.6], s.d); };   // side 1 = front, -1 = back, 0 = both
// collar: a standing piece behind the neck and two points in front
function collar(f, o = {}) {
  const { mat = 'top', long = 0.13, x = 0.058, z = 0.128, w = 0.072, stand = 0.012 } = o;
  both(s => { f.add(slab([s * 0.012, 1.480 + stand, -0.092], [s * 0.084, 1.462 + stand, -0.010], { w: 0.054, dp: 0.026, r: 0.005, cut: 0.3, front: [s, 0, -0.6] }), { mat, bone: 'chest', k: 0.004 }); f.add(slab([s * 0.086, 1.478, -0.006], [s * x, 1.470 - long, z], { w: [0.048, w], dp: 0.026, r: 0.004, cut: 0.2, front: [s * 0.55, 0.3, 1] }), { mat, bone: 'chest', k: 0.002 }); });
}
// skirt or coat tails: a hollow cone in two halves on the flap bones
function skirt(f, o = {}) {
  const { mat = 'legs', top = 1.0, hem = 0.55, w = [0.30, 0.42], d = [0.215, 0.34], pleat = 0, rag = 0, gap = 0, seed = 0.4 } = o; let s = slab([0, hem, 0], [0, top, 0], { w: [w[1], w[0]], mw: (w[0] + w[1]) / 2 + 0.024, dp: [d[1], d[0]], md: (d[0] + d[1]) / 2 + 0.018, r: 0.008, cut: 0.62 });
  const solid = s; if (pleat) s = pleats(s, pleat, 0.017, top - 0.10, hem); if (rag) s = torn(s, hem, rag, 9, seed);
  if (!FAR) s = minus(s, slab([0, hem - 0.08, 0], [0, top - 0.20, 0], { w: [w[1] - 0.052, w[0] - 0.02], dp: [d[1] - 0.052, d[0] - 0.03], r: 0.01, cut: 0.62 })); if (gap) s = minus(s, slab([o.shift || 0, hem - 0.08, 0.20], [0, top + 0.03, 0.20], { w: [gap, gap * 0.4], dp: 0.36, r: 0.003, cut: 0 }));
  f.add(backHalf(s), { mat, bone: 'flapB', k: 0.01 }); f.add(frontHalf(s), { mat, bone: 'flapF', k: 0 }); return solid;
}
// Stains and wounds on the clothes use the material "spare". Some looks give it the colour of the cloth, so not everybody of one body carries the same mark.
// an uneven stain on the front with runs of different length: drips = [[shift, length, width], ...]
const stain = (f, c, w, h, drips, only, seed = 0, bone0 = 0.02) => { if (FAR) return; const long = Math.max(0, ...drips.map(d => d[1])); f.paint(shape([c[0] - w, c[1] - h - long, bone0], [c[0] + w, c[1] + h, 0.5], (x, y) => { const u = (x - c[0]) / (w / 2), v = (y - c[1]) / (h / 2); let d = (Math.hypot(u, v) - 0.72 - 0.36 * saw(Math.atan2(u, v) / 6.2832 * 5 + seed)) * Math.min(w, h) / 2; for (const [dx, l, ww] of drips) d = Math.min(d, Math.max(Math.abs(x - c[0] - dx) - ww / 2 * (1 - 0.55 * Math.max(0, c[1] - y) / l), y - c[1], c[1] - l - y)); return d; }), { mat: 'spare', only }); };
// somebody held on here: a bloody hand that slid down
const handprint = (f, c, k, only) => { if (FAR) return; const m = (a, b, w0, w1) => f.paint(slab([c[0] + a[0] * k, c[1] + a[1] * k, 0.18], [c[0] + b[0] * k, c[1] + b[1] * k, 0.18], { w: [w0 * k, w1 * k], dp: 0.32, r: 0.002, cut: 0 }), { mat: 'spare', only }); m([-0.036, 0.03], [-0.030, -0.045], 0.050, 0.040); m([0.018, 0.03], [0.014, -0.050], 0.056, 0.044); for (const [x, l] of [[-0.052, 0.085], [-0.018, 0.112], [0.018, 0.105], [0.052, 0.070]]) m([x * 0.9, 0.02], [x * 1.25, l], 0.024, 0.018); m([0.040, -0.030], [0.090, 0.025], 0.028, 0.018); m([-0.040, -0.03], [-0.030, -0.19], 0.024, 0.008); m([0.010, -0.03], [0.022, -0.26], 0.030, 0.008); };
// three claw marks. c = middle, a = direction of the scratches
function claws(f, c, a, o = {}) {
  if (FAR) return; const { n = 3, l = 0.15, w = 0.026, gap = w * 2, mat = 'spare', only = ['top', 'under', 'skin'], front = [0, 0, 1] } = o, d = norm(a), q = norm(cross(d, front));
  for (let i = 0; i < n; i++) { const m = add(c, add(mul(q, (i - (n - 1) / 2) * gap), mul(d, (i % 2 ? 0.02 : -0.01)))), h = l / 2 * [0.72, 1, 0.55][i % 3]; f.paint(slab(sub(m, mul(d, h)), add(m, mul(d, h)), { w: [w * 1.3, 0.004], mw: w * 0.95, dp: 0.13, r: 0.002, cut: 0, front }), { mat, only }); }
}
// a lock of hair: a flat wedge from a to b
const lock = (f, a, b, w0, w1, d = 0.03, o = {}) => f.add(slab(a, b, { w: [w0, w1], dp: [d, d * 0.7], r: 0.005, cut: 0.5, front: o.front }), { mat: o.mat || 'hair', bone: 'head', k: o.k ?? 0.008 });

// ====================================================================== the eight people
const BODIES = {};

// a: mechanic. Denim work jacket, the left sleeve ripped off at the shoulder
BODIES.a = { height: 1.78, sculpt(f) {
  const body = trunk(); pelvis(f); layer(f, 'under', body); belt(f); coat(f, body, { hem: 0.900, gap: [0.21, 0.11], rag: 0.030, shift: 0.02, rip: slab([0.075, 0.86, -0.22], [0.030, 1.24, -0.22], { w: [0.115, 0.006], dp: 0.26, r: 0.002, cut: 0, front: [0, 0, 1] }) }); band(f, body.map(p => ({ ...p, s: inflate(p.s, 0.020) })), slab([0, 1.325, -0.25], [0, 1.352, -0.25], { w: 0.5, dp: 0.46, r: 0.002, cut: 0 }), 0.010, 'top');   // ripped up the back, below the yoke
  sleeve(f, 'R', { to: 1.86, w: 0.96 }); sleeve(f, 'L', { to: 0.34, cuff: 'torn', w: 1.02 }); bareArm(f, 'L', { from: 0.05 }); bareArm(f, 'R', { from: 1 });
  collar(f, { long: 0.13, stand: 0.020 }); both(s => { f.add(block([s * 0.115, 1.270, 0.136], [0.086, 0.084, 0.026], { r: 0.004, rot: [-0.04, s * 0.32, 0] }), { mat: 'top', bone: 'chest', k: 0.001 }); f.add(block([s * 0.115, 1.312, 0.139], [0.094, 0.030, 0.034], { r: 0.004, rot: [-0.04, s * 0.32, 0] }), { mat: 'top', bone: 'chest', k: 0 }); });
  both((s, S) => { hand(f, S, { blood: S === 'L' }); trousers(f, S, { torn: S === 'R' ? 0.09 : 0, hem: S === 'R' ? 0.84 : 0.92 }); foot(f, S, 'boot'); });
  const p = head(f); f.add(block(p(0, 0.226, -0.022), [0.182, 0.080, 0.212], { r: 0.014, cut: 0.6, rot: [-0.10, 0, 0], top: [0.74, 0.78] }), { mat: 'hair', bone: 'head', k: 0.004 });
  f.add(block(p(0, 0.150, -0.088), [0.170, 0.150, 0.074], { r: 0.012, cut: 0.6, top: [1.02, 1] }), { mat: 'hair', bone: 'head', k: 0.006 }); both(s => lock(f, p(s * 0.084, 0.205, 0.022), p(s * 0.092, 0.112, 0.014), 0.028, 0.022, 0.044));
  lock(f, p(0.056, 0.245, 0.055), p(0.034, 0.170, 0.116), 0.050, 0.014); lock(f, p(0.005, 0.255, 0.060), p(-0.022, 0.176, 0.120), 0.052, 0.014); lock(f, p(-0.048, 0.246, 0.050), p(-0.066, 0.180, 0.100), 0.046, 0.016);
  claws(f, [0.312, 1.215, 0.045], [0.6, -0.9, 0.1], { l: 0.15, w: 0.020, gap: 0.034, front: [0.6, 0.3, 0.8], only: ['skin'] });
} };

// b: woman in cardigan and pleated skirt, one shoe lost, long loose hair
BODIES.b = { height: 1.70, sculpt(f) {
  const body = trunk({ w: 0.86, d: 0.86, bust: 1 }); skirt(f, { w: [0.272, 0.460], d: [0.200, 0.370], hem: 0.545, pleat: 13 }); layer(f, 'under', body); belt(f, { w: 0.268, d: 0.206, buckle: false });
  coat(f, body, { hem: 0.850, hemW: 0.336, hemD: 0.262, gap: [0.20, 0.10], shift: -0.01 }); both(s => f.add(block([s * 0.122, 0.925, 0.128], [0.080, 0.085, 0.026], { r: 0.005, rot: [0, s * 0.35, 0] }), { mat: 'top', bone: 'hips', k: 0.001 }));
  both((s, S) => { sleeve(f, S, { to: S === 'L' ? 2.02 : 1.50, w: 0.84, drop: 0.014, cuff: S === 'L' ? 'plain' : 'torn' }); bareArm(f, S, { from: 1, thick: 0.84 }); hand(f, S, { big: 0.92, blood: S === 'R' }); bareLeg(f, S, { thick: 0.92 }); foot(f, S, S === 'L' ? 'heel' : 'bare'); });
  f.add(slab([-0.03, 1.440, 0.050], [0.03, 1.415, 0.082], { w: 0.11, dp: 0.03, r: 0.006, cut: 0.4, front: [0, 0.5, 1] }), { mat: 'under', bone: 'chest', k: 0.004 });
  const p = head(f, { dy: -0.030, dz: 0.022, w: 0.94, jaw: 0.88, nose: 0.6, brow: 0.7, neck: 0.80, ears: false });
  f.add(block(p(0, 0.205, -0.026), [0.206, 0.120, 0.230], { r: 0.018, cut: 0.6, top: [0.64, 0.66] }), { mat: 'hair', bone: 'head', k: 0.004 }); f.add(slab(p(0, 0.20, -0.088), p(0.016, -0.110, -0.120), { w: [0.180, 0.130], mw: 0.226, dp: [0.080, 0.045], md: 0.090, r: 0.010, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.010 });
  f.add(block(p(0, 0.212, 0.050), [0.158, 0.056, 0.086], { r: 0.012, cut: 0.6, top: [0.72, 0.60] }), { mat: 'hair', bone: 'head', k: 0.012 }); lock(f, p(0.078, 0.196, 0.012), p(0.124, -0.090, 0.030), 0.044, 0.016, 0.085, { k: 0.016 }); lock(f, p(-0.078, 0.196, 0.012), p(-0.112, 0.000, 0.034), 0.042, 0.016, 0.075, { k: 0.016 }); lock(f, p(0.014, 0.240, 0.050), p(-0.086, 0.100, 0.110), 0.072, 0.014, 0.030, { k: 0.014 }); lock(f, p(0.022, 0.238, 0.050), p(0.090, 0.140, 0.096), 0.060, 0.016, 0.028, { k: 0.014 }); lock(f, p(0.002, 0.236, 0.066), p(-0.014, 0.110, 0.126), 0.030, 0.010, 0.024, { k: 0.004 });
  stain(f, [0.024, 1.385], 0.17, 0.15, [[-0.030, 0.20, 0.034], [0.018, 0.29, 0.030], [0.055, 0.13, 0.026]], ['under'], 0.3);
} };

// c: heavy man in shirt and braces, bald on top, shirt tail out, one brace snapped
BODIES.c = { height: 1.76, sculpt(f) {
  const body = trunk({ w: 1.30, d: 1.20, belly: 1.25, low: 0.90 }), up = body.filter(p => p.bone === 'chest'), low = body.filter(p => p.bone === 'spine'); pelvis(f, { w: 1.34, d: 1.36, dz: 0.03 }); layer(f, 'under', body);
  f.add(slab([0, 0.905, 0.030], [0, 0.955, 0.040], { w: 0.408, dp: 0.330, r: 0.010, cut: 0.62 }), { mat: 'legs', bone: 'hips', k: 0 }); f.add(torn(slab([0.105, 0.770, 0.085], [0.085, 1.00, 0.140], { w: [0.19, 0.20], dp: [0.150, 0.170], r: 0.006, cut: 0.4 }), 0.770, 0.04, 9), { mat: 'under', bone: 'hips', k: 0.006 });
  const right = strapArea([-0.128, 0.93], [-0.082, 1.52], 0.044); band(f, up, right, 0.014, 'strap'); band(f, low, right, 0.014, 'strap'); const left = strapArea([0.128, 0.93], [0.082, 1.52], 0.044, -1); band(f, up, left, 0.014, 'strap'); band(f, low, left, 0.014, 'strap'); band(f, up, strapArea([0.100, 1.36], [0.082, 1.52], 0.044, 1), 0.014, 'strap');
  f.add(slab([0.130, 0.945, 0.200], [0.215, 0.840, 0.190], { w: 0.044, dp: 0.026, r: 0.004, cut: 0.2, front: [0.3, 0, 1] }), { mat: 'strap', bone: 'hips', k: 0 }); f.add(slab([0.212, 0.845, 0.190], [0.225, 0.690, 0.150], { w: 0.044, dp: 0.026, r: 0.004, cut: 0.2, front: [0.3, 0, 1] }), { mat: 'strap', bone: 'legL', k: 0 });
  both((s, S) => { sleeve(f, S, { mat: 'under', to: 1.18, w: 1.24, cuff: 'roll' }); bareArm(f, S, { from: 1, thick: 1.28 }); hand(f, S, { big: 1.12, blood: S === 'R' }); trousers(f, S, { w: 1.30, hem: 0.92 }); foot(f, S, 'shoe'); });
  const p = head(f, { dy: -0.030, dz: 0.034, w: 1.10, jaw: 1.20, neck: 1.50, nose: 1.25, cheek: 1.2 }); f.add(block(p(0, -0.014, -0.012), [0.158, 0.056, 0.104], { r: 0.020, cut: 0.6 }), { mat: 'skin', bone: 'neck', k: 0.02 });
  f.add(slab(p(0, 0.172, -0.086), p(0, 0.060, -0.100), { w: [0.164, 0.176], dp: [0.050, 0.066], r: 0.012, cut: 0.62 }), { mat: 'hair', bone: 'head', k: 0.004 }); both(s => { f.add(slab(p(s * 0.068, 0.168, -0.062), p(s * 0.076, 0.070, -0.064), { w: [0.030, 0.034], dp: [0.080, 0.056], r: 0.008, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.012 }); });   // close-cropped sides, bare on top
  f.add(block(p(0, 0.058, 0.124), [0.092, 0.030, 0.028], { r: 0.005, cut: 0.5, top: [0.6, 0.8] }), { mat: 'hair', bone: 'head', k: 0.002 });
  band(f, body, strapArea([0.0, 0.93], [0, 1.45], 0.044, 1), 0.015, 'under'); claws(f, [0.055, 1.16, 0.22], [0.55, -1, 0], { only: ['under'], l: 0.30, w: 0.028, gap: 0.052 });
} };

// d: bus driver. Peaked cap, tie pulled to the side, ticket machine on the chest
BODIES.d = { height: 1.86, sculpt(f) {
  const body = trunk({ w: 1.0, d: 1.0 }), outer = body.map(p => ({ ...p, s: inflate(p.s, 0.020) })); pelvis(f, { w: 1.02 }); layer(f, 'under', body);
  coat(f, body, { hem: 0.840, hemW: 0.372, hemD: 0.276, gap: [0.02, 0.26], from: 1.10, rip: slab([0, 0.80, -0.22], [0, 1.04, -0.22], { w: [0.050, 0.010], dp: 0.26, r: 0.002, cut: 0 }) }); f.add(slab([0.018, 0.86, 0.131], [0.020, 1.16, 0.129], { w: 0.022, dp: 0.026, r: 0.003, cut: 0 }), { mat: 'top', bone: 'spine', k: 0 });
  both((s, S) => { sleeve(f, S, { to: 1.90, w: 0.98 }); bareArm(f, S, { from: 1 }); hand(f, S, { blood: S === 'R' }); trousers(f, S, { hem: 0.95 }); foot(f, S, 'shoe'); f.add(block([s * 0.176, 1.440, -0.006], [0.104, 0.026, 0.066], { r: 0.005, rot: [0, 0, s * -0.42] }), { mat: 'extra2', bone: 'chest', k: 0 }); f.add(slab(add(at['hand' + S], mul(rig.dir('fore' + S), -0.074)), add(at['hand' + S], mul(rig.dir('fore' + S), -0.046)), { w: 0.122, dp: 0.128, r: 0.004, cut: 0.6 }), { mat: 'extra2', bone: 'fore' + S, k: 0 }); for (const y of [0.98, 1.07, 1.16]) f.add(block([s * 0.056 + 0.01, y, 0.133], [0.026, 0.026, 0.022], { r: 0.004 }), { mat: 'metal', bone: 'spine', k: 0 }); f.add(block([s * 0.115, 0.930, 0.136], [0.096, 0.030, 0.026], { r: 0.004, rot: [0, s * 0.3, 0] }), { mat: 'top', bone: 'hips', k: 0 }); });
  collar(f, { long: 0.24, x: 0.066, w: 0.080, stand: 0.0 }); both(s => f.add(slab([s * 0.060, 1.500, 0.000], [s * 0.034, 1.420, 0.092], { w: 0.052, dp: 0.026, r: 0.004, cut: 0.2, front: [s * 0.4, 0.3, 1] }), { mat: 'under', bone: 'chest', k: 0.001 }));
  f.add(block([0.012, 1.424, 0.098], [0.048, 0.050, 0.038], { r: 0.005, top: [1.2, 1] }), { mat: 'extra', bone: 'chest', k: 0 }); f.add(slab([0.016, 1.405, 0.108], [0.050, 1.290, 0.150], { w: [0.036, 0.056], dp: 0.026, r: 0.004, cut: 0.1 }), { mat: 'extra', bone: 'chest', k: 0 }); f.add(slab([0.048, 1.300, 0.148], [0.118, 1.110, 0.158], { w: [0.054, 0.078], dp: 0.024, r: 0.004, cut: 0.1 }), { mat: 'extra', bone: 'chest', k: 0 });
  const sash = strapArea([0.165, 1.50], [-0.150, 1.02], 0.040); band(f, outer, sash, 0.012, 'strap'); f.add(block([-0.128, 1.035, 0.165], [0.145, 0.135, 0.080], { r: 0.008, rot: [0, -0.22, 0.12] }), { mat: 'metal', bone: 'spine', k: 0 }); f.add(block([-0.140, 1.070, 0.212], [0.090, 0.036, 0.020], { r: 0.004, rot: [0, -0.22, 0.12] }), { mat: 'dark', bone: 'spine', k: 0 }); f.add(slab([-0.110, 0.985, 0.200], [-0.075, 0.860, 0.215], { w: [0.036, 0.040], dp: 0.022, r: 0.003, cut: 0 }), { mat: 'bone', bone: 'spine', k: 0 });
  const p = head(f, { dy: 0.004, long: 1.03, w: 0.98, nose: 1.15 }); f.add(block(p(0, 0.135, -0.074), [0.178, 0.110, 0.090], { r: 0.012, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.004 }); both(s => lock(f, p(s * 0.088, 0.190, 0.022), p(s * 0.094, 0.080, 0.020), 0.026, 0.022, 0.036));
  const c = [-0.12, 0, -0.10], cap = (x, y, z, size, q, mat, k = 0) => f.add(block(p(x, y, z), size, { rot: c, ...q }), { mat, bone: 'head', k }); cap(0, 0.204, -0.008, [0.196, 0.046, 0.232], { r: 0.010, cut: 0.62 }, 'extra2'); cap(0.005, 0.244, -0.012, [0.214, 0.050, 0.250], { r: 0.010, cut: 0.62, top: [1.18, 1.14] }, 'top'); cap(0.008, 0.280, -0.018, [0.252, 0.030, 0.284], { r: 0.010, cut: 0.62, top: [0.78, 0.80] }, 'top', 0.002);
  f.add(block(p(0, 0.186, 0.132), [0.170, 0.022, 0.092], { r: 0.005, cut: 0.9, rot: [0.24, 0, -0.10] }), { mat: 'shoes', bone: 'head', k: 0 }); f.add(block(p(0.004, 0.236, 0.122), [0.044, 0.050, 0.024], { r: 0.005, cut: 0.6, rot: c }), { mat: 'metal', bone: 'head', k: 0 });
  band(f, outer, slab([0, 1.055, -0.25], [0, 1.100, -0.25], { w: 0.26, dp: 0.46, r: 0.002, cut: 0 }), 0.012, 'top'); both(s => f.add(block([s * 0.095, 1.078, -0.140], [0.028, 0.028, 0.024], { r: 0.004 }), { mat: 'metal', bone: 'spine', k: 0 }));
} };

// e: old man in an open dressing gown, pyjamas, one slipper
BODIES.e = { height: 1.66, sculpt(f) {
  const body = trunk({ w: 0.84, d: 0.84, hunch: 1, top: 1.42 }); pelvis(f, { w: 0.92, d: 0.90 }); layer(f, 'under', body);
  const tail = skirt(f, { mat: 'top', top: 1.04, hem: 0.40, w: [0.316, 0.470], d: [0.236, 0.390], gap: 0.24, shift: 0.03, rag: 0.05 }); void tail; coat(f, body, { hem: 0.955, hemW: 0.318, hemD: 0.240, gap: [0.10, 0.17], off: 0.022 });
  both((s, S) => { sleeve(f, S, { to: S === 'L' ? 1.66 : 1.90, w: 1.0, drop: 0.024, cuffMat: 'extra' }); bareArm(f, S, { from: 1, thick: 0.80 }); hand(f, S, { blood: S === 'R' }); trousers(f, S, { w: 0.82, hem: 0.90 }); if (S === 'L') { bareLeg(f, S, { from: 0.9, thick: 0.78 }); foot(f, S, 'bare'); } else foot(f, S, 'slipper');
    f.add(slab([s * 0.040, 1.492, -0.060], [s * 0.086, 1.440, 0.040], { w: 0.060, dp: 0.030, r: 0.005, cut: 0.3, front: [s, 0.4, 0] }), { mat: 'extra', bone: 'chest', k: 0.002 }); f.add(slab([s * 0.086, 1.450, 0.030], [s * 0.052, 1.030, 0.130], { w: [0.060, 0.050], mw: 0.076, dp: 0.030, md: 0.044, r: 0.005, cut: 0.2, front: [s * 0.3, 0.25, 1] }), { mat: 'extra', bone: 'chest', k: 0.001 }); });
  belt(f, { y: 1.012, w: 0.338, d: 0.258, mat: 'extra', buckle: false }); f.add(block([0.050, 1.010, 0.134], [0.066, 0.056, 0.042], { r: 0.008 }), { mat: 'extra', bone: 'hips', k: 0 }); f.add(slab([0.060, 1.00, 0.146], [0.105, 0.660, 0.196], { w: 0.036, dp: 0.032, r: 0.006, cut: 0.4 }), { mat: 'extra', bone: 'flapF', k: 0 }); f.add(block([0.108, 0.640, 0.198], [0.056, 0.066, 0.050], { r: 0.008, cut: 0.4, top: [0.7, 0.8] }), { mat: 'extra', bone: 'flapF', k: 0 }); f.add(slab([0.045, 1.00, 0.146], [0.030, 0.800, 0.172], { w: 0.036, dp: 0.032, r: 0.006, cut: 0.4 }), { mat: 'extra', bone: 'flapF', k: 0 });
  const p = head(f, { dy: -0.060, dz: 0.058, w: 0.93, jaw: 0.86, nose: 1.5, brow: 1.2, cheek: 1.2, neck: 0.76, long: 1.04 }); f.add(slab(p(0, 0.165, -0.104), p(0, 0.050, -0.122), { w: [0.150, 0.190], dp: 0.056, r: 0.008, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.003 });
  both(s => { lock(f, p(s * 0.080, 0.170, -0.040), p(s * 0.136, 0.130, -0.056), 0.044, 0.022, 0.085); lock(f, p(s * 0.082, 0.135, -0.060), p(s * 0.124, 0.050, -0.088), 0.044, 0.018, 0.070); lock(f, p(s * 0.020, 0.156, 0.118), p(s * 0.070, 0.170, 0.108), 0.026, 0.018, 0.034); });
  stain(f, [-0.012, 1.40], 0.17, 0.15, [[-0.028, 0.17, 0.034], [0.012, 0.34, 0.032], [0.042, 0.22, 0.026]], ['under'], 0.1);
} };

// f: young person with the hood up. The face is only two eyes and teeth
BODIES.f = { height: 1.74, sculpt(f) {
  const body = trunk({ w: 0.88, d: 0.92 }), y = HY - 0.028, z = 0.024; pelvis(f, { w: 0.90, d: 0.90 }); coat(f, body, { hem: 0.880, hemW: 0.340, hemD: 0.264, gap: null, off: 0.018 }); f.add(slab([0, 0.872, 0], [0, 0.925, 0], { w: 0.328, dp: 0.250, r: 0.008, cut: 0.62 }), { mat: 'extra2', bone: 'hips', k: 0 });
  const face = block([0, y + 0.112, z + 0.110], [0.156, 0.240, 0.200], { r: 0.024, cut: 0.6, top: [0.72, 1] }), hood = (s, k) => f.add(minus(s, face), { mat: 'top', bone: 'head', k });
  hood(block([0, y + 0.138, z - 0.022], [0.246, 0.262, 0.262], { r: 0.026, cut: 0.62, top: [0.66, 0.72], rot: [0.06, 0, 0] }), 0.02); hood(slab([0, y + 0.262, z - 0.02], [0, y + 0.240, z + 0.124], { w: [0.120, 0.090], dp: [0.05, 0.036], r: 0.008, cut: 0.6, front: [0, 1, 0] }), 0.02); hood(slab([0, y + 0.215, z - 0.11], [0, y + 0.075, z - 0.185], { w: [0.120, 0.050], dp: [0.08, 0.05], r: 0.010, cut: 0.6 }), 0.02);
  both(s => hood(slab([s * 0.052, y + 0.250, z + 0.096], [s * 0.090, y - 0.020, z + 0.084], { w: 0.042, mw: 0.046, dp: 0.054, r: 0.008, cut: 0.6 }), 0.012)); f.add(slab([0, 1.405, -0.045], [0, 1.480, -0.035], { w: [0.260, 0.200], dp: [0.200, 0.170], r: 0.026, cut: 0.62 }), { mat: 'top', bone: 'chest', k: 0.014 });
  f.add(block([0, 1.020, 0.122], [0.230, 0.135, 0.040], { r: 0.006, top: [0.66, 1] }), { mat: 'top', bone: 'spine', k: 0 }); band(f, body, strapArea([0, 0.92], [0, 1.42], 0.030, 1), 0.030, 'metal'); both(s => f.add(capsule([s * 0.048, 1.430, 0.105], [s * 0.054, 1.300 + s * 0.02, 0.142], 0.012, 0.014), { mat: 'under', bone: 'chest', k: 0 }));
  both((s, S) => { sleeve(f, S, { to: 1.98, w: 0.94, cuffMat: 'extra2', puff: 1.04, drop: 0.006 }); hand(f, S, { big: 0.95, blood: S === 'L' }); trousers(f, S, { w: 0.82, hem: 0.90, flare: 0.92 }); foot(f, S, 'trainer'); }); f.paint(block(add(at.shinR, [0, 0.010, 0.07]), [0.080, 0.070, 0.10], { r: 0.004, cut: 0.6, rot: [0, 0, 0.25] }), { mat: 'skin', only: ['legs'] });
  const p = head(f, { dy: -0.028, dz: 0.016, w: 0.92, jaw: 0.92, nose: 0.8, brow: 0.8, neck: 0.86, ears: false }); lock(f, p(0.030, 0.225, 0.080), p(-0.044, 0.135, 0.122), 0.075, 0.018, 0.026); lock(f, p(0.030, 0.225, 0.080), p(0.066, 0.160, 0.100), 0.050, 0.018, 0.024);
} };

// g: nurse. Pale dress, apron, small cap, thin bare arms
BODIES.g = { height: 1.76, sculpt(f) {
  const body = trunk({ w: 0.82, d: 0.86, bust: 1, low: 0.96 }), cone = skirt(f, { mat: 'top', w: [0.256, 0.346], d: [0.192, 0.270], hem: 0.500, rag: 0.04 }); layer(f, 'top', body);
  const apron = torn(slab([0.004, 0.545, 0.25], [0, 1.00, 0.25], { w: [0.260, 0.210], dp: 0.44, r: 0.004, cut: 0 }), 0.545, 0.09, 10, 0.3); f.add(inside(inflate(cone, 0.016), apron), { mat: 'under', bone: 'flapF', k: 0 }); band(f, body, slab([0, 0.98, 0.25], [0, 1.330, 0.25], { w: [0.180, 0.160], dp: 0.46, r: 0.003, cut: 0 }), 0.016, 'under');
  both(s => band(f, body.filter(p => p.bone === 'chest'), strapArea([s * 0.066, 1.31], [s * 0.088, 1.52], 0.042), 0.016, 'under')); belt(f, { y: 0.996, w: 0.282, d: 0.222, mat: 'extra' });
  both((s, S) => { bareArm(f, S, { thick: 0.88, from: 0 }); sleeve(f, S, { mat: 'top', to: 0.46, w: 0.86, drop: 0.014, cuffMat: 'under', puff: 1.12 }); hand(f, S, { big: 0.94, blood: true }); bareLeg(f, S, { thick: 0.90, mat: 'extra2' }); foot(f, S, 'shoe'); });
  f.add(slab([0, 1.436, -0.02], [0, 1.476, -0.02], { w: [0.170, 0.136], dp: [0.160, 0.136], r: 0.006, cut: 0.6 }), { mat: 'under', bone: 'chest', k: 0.001 }); f.add(block([0.098, 1.285, 0.128], [0.034, 0.066, 0.024], { r: 0.004 }), { mat: 'metal', bone: 'chest', k: 0 });
  const p = head(f, { dy: -0.022, w: 0.93, jaw: 0.88, nose: 0.75, brow: 0.7, neck: 0.76 }); f.add(block(p(0, 0.215, -0.030), [0.194, 0.100, 0.214], { r: 0.016, cut: 0.6, top: [0.72, 0.74], rot: [-0.16, 0, 0] }), { mat: 'hair', bone: 'head', k: 0.004 }); f.add(block(p(0, 0.140, -0.082), [0.170, 0.110, 0.074], { r: 0.012, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.008 });
  f.add(block(p(0, 0.175, -0.150), [0.096, 0.096, 0.076], { r: 0.014, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.003 }); lock(f, p(0.080, 0.200, 0.040), p(0.108, 0.000, 0.056), 0.032, 0.014, 0.036); lock(f, p(-0.086, 0.190, 0.000), p(-0.098, 0.085, 0.010), 0.024, 0.016, 0.042);
  f.add(block(p(0.012, 0.276, 0.006), [0.158, 0.072, 0.072], { r: 0.005, cut: 0.3, top: [1.24, 0.55], rot: [-0.30, 0, -0.16] }), { mat: 'under', bone: 'head', k: 0 }); f.add(block(p(0.008, 0.256, 0.030), [0.176, 0.026, 0.048], { r: 0.003, rot: [-0.24, 0, -0.16] }), { mat: 'extra', bone: 'head', k: 0 });
  handprint(f, [0.022, 0.845], 0.92, ['under']);
  for (const [a, b, w] of [[[0.0, 1.000, -0.142], [0.088, 1.022, -0.158], 0.062], [[0.0, 1.000, -0.142], [-0.084, 0.975, -0.156], 0.058]]) f.add(slab(a, b, { w: [0.030, w], dp: 0.034, r: 0.005, cut: 0.4 }), { mat: 'under', bone: 'hips', k: 0.002 }); for (const [x, y] of [[0.040, 0.790], [-0.034, 0.830]]) f.add(slab([x * 0.2, 0.990, -0.144], [x, y, -0.184], { w: [0.028, 0.046], dp: 0.026, r: 0.004, cut: 0.2 }), { mat: 'under', bone: 'flapB', k: 0 });   // the bow of the apron, half undone
} };

// h: farmer. Big shoulders, waistcoat, rolled sleeves, flat cap, beard, rubber boots
BODIES.h = { height: 1.84, sculpt(f) {
  const body = trunk({ w: 1.14, d: 1.08 }); pelvis(f, { w: 1.08, d: 1.06 }); layer(f, 'under', body); belt(f, { y: 0.950, w: 0.336, d: 0.236 });
  coat(f, body.filter((p, i) => i < 2), { hem: 0.945, hemW: 0.374, hemD: 0.264, gap: [0.17, 0.21] }); both(s => f.add(slab([s * 0.060, 1.480, -0.040], [s * 0.115, 1.360, 0.112], { w: [0.070, 0.075], dp: 0.030, md: 0.060, r: 0.005, cut: 0.3, front: [s * 0.3, 0.8, 0.5] }), { mat: 'top', bone: 'chest', k: 0.004 }));
  both((s, S) => { sleeve(f, S, { mat: 'under', to: 1.20, w: 1.14, cuff: 'roll', puff: 1.08 }); bareArm(f, S, { from: 1, thick: 1.24 }); hand(f, S, { big: 1.14, blood: S === 'L' }); trousers(f, S, { w: 1.04, hem: 0.42 }); foot(f, S, 'wellie'); f.add(block([s * 0.125, 1.070, 0.128], [0.090, 0.028, 0.030], { r: 0.004, rot: [0, s * 0.32, s * -0.1] }), { mat: 'top', bone: 'spine', k: 0 }); f.add(slab([s * 0.062, 1.496, 0.000], [s * 0.050, 1.408, 0.098], { w: 0.056, dp: 0.028, r: 0.004, cut: 0.2, front: [s * 0.4, 0.4, 1] }), { mat: 'under', bone: 'chest', k: 0.001 }); });
  const p = head(f, { w: 1.04, jaw: 1.12, nose: 1.3, brow: 1.2, neck: 1.18 }); f.add(block(p(0, 0.140, -0.080), [0.182, 0.120, 0.080], { r: 0.012, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.004 });
  both(s => { f.add(slab(p(s * 0.088, 0.150, 0.010), p(s * 0.068, 0.000, 0.050), { w: 0.036, dp: [0.040, 0.076], r: 0.006, cut: 0.6 }), { mat: 'hair', bone: 'jaw', k: 0.005 }); f.add(slab(p(s * 0.050, 0.005, 0.078), p(s * 0.028, -0.110, 0.104), { w: [0.066, 0.030], dp: [0.072, 0.034], r: 0.008, cut: 0.6 }), { mat: 'hair', bone: 'jaw', k: 0.006 }); lock(f, p(s * 0.004, 0.066, 0.128), p(s * 0.062, 0.030, 0.108), 0.030, 0.020, 0.030); });
  f.add(block(p(0, -0.056, 0.092), [0.080, 0.070, 0.060], { r: 0.010, cut: 0.6, top: [1.1, 1.2] }), { mat: 'hair', bone: 'jaw', k: 0.008 });
  f.add(block(p(0.004, 0.226, 0.002), [0.232, 0.078, 0.280], { r: 0.014, cut: 0.6, top: [0.80, 0.74], rot: [0.16, 0, 0.07] }), { mat: 'extra2', bone: 'head', k: 0 }); f.add(block(p(0.004, 0.266, -0.024), [0.196, 0.040, 0.206], { r: 0.012, cut: 0.6, top: [0.70, 0.70], rot: [0.10, 0, 0.07] }), { mat: 'extra2', bone: 'head', k: 0.012 }); f.add(block(p(0.002, 0.186, 0.146), [0.176, 0.028, 0.090], { r: 0.005, cut: 0.7, rot: [0.36, 0, 0.07] }), { mat: 'extra2', bone: 'head', k: 0.002 });
  band(f, body, strapArea([0.0, 0.95], [0, 1.42], 0.044, 1), 0.015, 'under'); stain(f, [-0.03, 1.14], 0.17, 0.16, [[0.020, 0.13, 0.034], [-0.030, 0.17, 0.026]], ['under'], 0.6);
  band(f, body.filter((p, i) => i < 1).map(p => ({ ...p, s: inflate(p.s, 0.020) })), slab([0, 1.050, -0.25], [0, 1.088, -0.25], { w: 0.5, dp: 0.42, r: 0.002, cut: 0 }), 0.011, 'extra'); f.add(block([0.02, 1.069, -0.142], [0.052, 0.054, 0.022], { r: 0.004 }), { mat: 'metal', bone: 'spine', k: 0 });
} };

// ---------------------------------------------------------------------- the breeds and the special ones that live on this rig. Keys longer than one letter keep their own name in the file
// runner_a: went out jogging and never came back. Singlet, shorts, bare arms and legs, start number, headband
BODIES.runner_a = { height: 1.76, sculpt(f) {
  const body = trunk({ w: 0.84, d: 0.86, low: 0.95 }); pelvis(f, { w: 0.88, d: 0.90 }); layer(f, 'top', body);
  both((s, S) => { const { hip, kn, an } = limb(S); bareArm(f, S, { thick: 0.84, from: 0 }); hand(f, S, { big: 1.10, blood: true }); bareLeg(f, S, { thick: 0.92, from: 0.12 }); foot(f, S, 'trainer'); f.add(slab(add(hip, [s * 0.004, 0.045, 0]), mix(hip, kn, 0.44), { w: [0.172, 0.182], dp: [0.188, 0.200], r: 0.010, cut: 0.6 }), { mat: 'legs', bone: 'leg' + S, k: 0.02 }); f.paint(slab(mix(kn, an, 0.62), mix(kn, an, 1.0), { w: 0.2, dp: 0.24 }), { mat: 'under', only: ['skin'] }); });
  f.add(slab([0.006, 1.120, 0.098], [-0.004, 1.275, 0.112], { w: 0.180, dp: 0.022, r: 0.002, cut: 0 }), { mat: 'bone', bone: 'chest', k: 0 }); f.paint(slab([0.006, 1.150, 0.12], [-0.002, 1.240, 0.12], { w: 0.100, dp: 0.08, r: 0.002, cut: 0 }), { mat: 'dark', only: ['bone'] });
  stain(f, [0.03, 1.34], 0.16, 0.14, [[-0.02, 0.16, 0.030], [0.03, 0.24, 0.026]], ['top', 'bone'], 0.4);
  const p = head(f, { w: 0.92, gape: 1.7, neck: 0.80, eye: 1.25, cheek: 1.2 }); f.add(block(p(0, 0.222, -0.024), [0.168, 0.060, 0.196], { r: 0.014, cut: 0.6, top: [0.74, 0.76] }), { mat: 'hair', bone: 'head', k: 0.004 }); f.add(slab(p(0, 0.166, -0.014), p(0, 0.196, -0.018), { w: 0.186, dp: 0.224, r: 0.006, cut: 0.62 }), { mat: 'extra', bone: 'head', k: 0 });
} };

// armoured_a: riot police. The helmet with the visor pushed up is a bone of its own. Vest, shoulders, forearms, knees. The thighs are bare cloth: that is where to shoot
BODIES.armoured_a = { height: 1.90, sculpt(f) {
  const body = trunk({ w: 1.14, d: 1.12 }); pelvis(f, { w: 1.08, d: 1.06 }); layer(f, 'top', body); belt(f, { y: 0.955, w: 0.352, d: 0.262 });
  layer(f, 'extra', body.slice(0, 2), s => inflate(s, 0.036), 0.014); f.add(slab([0, 1.04, 0.158], [0, 1.385, 0.150], { w: [0.250, 0.270], mw: 0.310, dp: 0.056, r: 0.010, cut: 0.6 }), { mat: 'extra', bone: 'chest', k: 0.004 });
  f.add(slab([0, 1.300, 0.184], [0, 1.352, 0.180], { w: 0.220, dp: 0.020, r: 0.002, cut: 0.1 }), { mat: 'bone', bone: 'chest', k: 0 }); for (const s of [-1, 1]) f.add(block([s * 0.10, 1.03, 0.150], [0.086, 0.110, 0.066], { r: 0.008, cut: 0.4 }), { mat: 'strap', bone: 'spine', k: 0 });
  both((s, S) => { const { sh, el, wr, kn, an } = limb(S); sleeve(f, S, { to: 1.96, w: 1.12, puff: 1.06 }); hand(f, S, { big: 1.10, mat: 'strap' }); trousers(f, S, { w: 1.08, hem: 0.72 }); foot(f, S, 'boot');
    f.add(slab(add(sh, [s * -0.02, 0.050, 0]), mix(sh, el, 0.46), { w: [0.150, 0.170], dp: [0.200, 0.186], r: 0.020, cut: 0.6 }), { mat: 'extra2', bone: 'arm' + S, k: 0 }); f.add(slab(mix(el, wr, 0.02), mix(el, wr, 0.82), { w: [0.132, 0.106], dp: [0.140, 0.112], r: 0.012, cut: 0.6 }), { mat: 'extra2', bone: 'fore' + S, k: 0 });
    f.add(block(add(kn, [0, 0.012, 0.076]), [0.124, 0.150, 0.060], { r: 0.014, cut: 0.7 }), { mat: 'extra2', bone: 'shin' + S, k: 0 }); f.add(slab(add(mix(kn, an, 0.24), [0, 0, 0.062]), add(mix(kn, an, 0.76), [0, 0, 0.058]), { w: [0.118, 0.098], dp: 0.056, r: 0.010, cut: 0.7 }), { mat: 'extra2', bone: 'shin' + S, k: 0 }); });
  const p = head(f, { neck: 1.16, brow: 1.1, ears: false }); f.add(block(p(0, 0.10, -0.095), [0.196, 0.18, 0.06], { r: 0.012, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.004 });
}, loose(f) { const p = (x, y, z) => [x, HY + y, 0.02 + z], H = (s, mat, k = 0) => f.add(s, { mat, bone: 'helm', k }), face = block(p(0, 0.070, 0.150), [0.176, 0.210, 0.190], { r: 0.010, cut: 0.5 });   // loose = a closed piece of its own: the head below stays whole when it is hidden
  H(minus(block(p(0, 0.158, -0.012), [0.276, 0.270, 0.318], { r: 0.030, cut: 0.62, top: [0.70, 0.74] }), face), 'extra2', 0.004); H(slab(p(0, 0.090, -0.142), p(0, -0.020, -0.150), { w: [0.226, 0.196], dp: 0.052, r: 0.012, cut: 0.6 }), 'extra2', 0.006);
  H(block(p(0, 0.246, 0.158), [0.224, 0.030, 0.190], { r: 0.006, cut: 0.6, rot: [-0.42, 0, 0], top: [0.94, 0.96] }), 'metal'); H(slab(p(0, 0.196, 0.140), p(0, 0.222, 0.138), { w: 0.262, dp: 0.040, r: 0.006, cut: 0.4 }), 'dark'); both(s => H(slab(p(s * 0.118, 0.100, 0.030), p(s * 0.070, 0.004, 0.078), { w: 0.022, dp: 0.034, r: 0.004, cut: 0.3 }), 'strap'));
} };

// armoured_b: riot policeman. Plates over the chest, a helmet of its own bone that can be shot off (hide mask), half a visor
BODIES.armoured_b = { height: 1.90, sculpt(f) {
  const body = trunk({ w: 1.20, d: 1.16 }); pelvis(f, { w: 1.12, d: 1.10 }); layer(f, 'top', body); belt(f, { y: 0.955, w: 0.356, d: 0.250 });
  const plate = slab([0, 1.02, 0], [0, 1.44, 0], { w: [0.30, 0.24], mw: 0.35, dp: 0.8, r: 0.01, cut: 0.4 }); body.slice(0, 2).forEach(p => f.add(inside(inflate(p.s, 0.044), plate), { mat: 'extra', bone: p.bone, k: 0 }));
  band(f, body.map(p => ({ ...p, s: inflate(p.s, 0.044) })), slab([0, 1.245, 0], [0, 1.285, 0], { w: 0.30, dp: 0.9, r: 0.002, cut: 0 }), 0.008, 'spare');
  both((s, S) => { const { kn, an, el, wr } = limb(S); sleeve(f, S, { to: 1.86, w: 1.16 }); hand(f, S, { big: 1.10, mat: 'strap', tips: 'strap' }); trousers(f, S, { w: 1.14 }); foot(f, S, 'boot');
    f.add(slab(add(at['arm' + S], [s * -0.030, 0.052, 0]), add(at['arm' + S], [s * 0.085, -0.060, 0]), { w: [0.060, 0.050], dp: [0.200, 0.180], r: 0.016, cut: 0.6 }), { mat: 'extra', bone: 'arm' + S, k: 0 });
    f.add(slab(add(mix(el, wr, 0.05), [s * 0.030, 0, 0]), add(mix(el, wr, 0.80), [s * 0.026, 0, 0]), { w: [0.110, 0.090], dp: [0.120, 0.095], r: 0.012, cut: 0.5 }), { mat: 'extra', bone: 'fore' + S, k: 0 });
    f.add(slab(add(kn, [0, 0.075, 0.058]), add(mix(kn, an, 0.78), [0, 0, 0.062]), { w: [0.112, 0.100], dp: [0.060, 0.050], r: 0.012, cut: 0.5 }), { mat: 'extra', bone: 'shin' + S, k: 0 }); });
  const p = head(f, { w: 1.02, neck: 1.3, ears: false });
  f.add(block(p(0, 0.10, -0.095), [0.200, 0.18, 0.06], { r: 0.012, cut: 0.6 }), { mat: 'hair', bone: 'head', k: 0.004 });
  stain(f, [0.03, 1.16], 0.16, 0.12, [[-0.030, 0.12, 0.030], [0.030, 0.18, 0.026]], ['extra'], 0.4);
}, loose(f) { const p = (x, y, z) => [x * 1.02, HY + y, 0.02 + z], H = { mat: 'extra2', bone: 'helm', k: 0 };
  f.add(minus(block(p(0, 0.185, -0.018), [0.262, 0.200, 0.300], { r: 0.050, cut: 0.62, top: [0.72, 0.74] }), block(p(0, 0.070, 0.085), [0.218, 0.170, 0.24], { r: 0.010 })), H);
  f.add(slab(p(0, 0.120, -0.140), p(0, -0.030, -0.150), { w: [0.225, 0.205], dp: 0.034, r: 0.008, cut: 0.5 }), H);
  f.add(slab(p(0.052, 0.185, 0.150), p(0.046, 0.030, 0.168), { w: [0.110, 0.080], dp: 0.016, r: 0.004, cut: 0.3 }), { mat: 'metal', bone: 'helm', k: 0 });
  f.add(block(p(0, 0.190, 0.135), [0.236, 0.030, 0.044], { r: 0.006, cut: 0.5 }), H);
} };
// runner_b: runner. Vest and shorts with a start number, long thin legs, trainers
BODIES.runner_b = { height: 1.80, sculpt(f) {
  const body = trunk({ w: 0.84, d: 0.80, low: 0.95 }); pelvis(f, { w: 0.90, d: 0.90 }); layer(f, 'top', body); f.cut(slab([0, 1.38, 0.03], [0, 1.52, 0.05], { w: [0.10, 0.20], dp: [0.10, 0.2], r: 0.01, cut: 0.5 }), { mat: 'skin', k: 0.004 });
  band(f, body, slab([0, 1.17, 0.2], [0, 1.31, 0.2], { w: 0.17, dp: 0.4, r: 0.002, cut: 0 }), 0.008, 'under');
  both((s, S) => { const { hip, kn } = limb(S); bareArm(f, S, { thick: 0.88 }); hand(f, S, { big: 1.06, blood: S === 'R' }); f.add(slab(add(hip, [s * 0.002, 0.045, 0]), mix(hip, kn, 0.62), { w: [0.168, 0.176], dp: [0.186, 0.196], r: 0.012, cut: 0.6 }), { mat: 'legs', bone: 'leg' + S, k: 0.024 }); bareLeg(f, S, { from: 0.45, thick: 0.96 }); foot(f, S, 'trainer'); });
  const p = head(f, { w: 0.94, jaw: 0.9, long: 1.04, gape: 1.4, neck: 0.9 }); f.add(block(p(0, 0.205, -0.030), [0.178, 0.096, 0.200], { r: 0.016, cut: 0.6, top: [0.70, 0.72] }), { mat: 'hair', bone: 'head', k: 0.004 });
  f.add(slab(p(0, 0.166, -0.012), p(0, 0.192, -0.012), { w: 0.190, dp: 0.232, r: 0.006, cut: 0.6 }), { mat: 'extra', bone: 'head', k: 0 }); stain(f, [0.02, 1.36], 0.13, 0.10, [[-0.020, 0.16, 0.028], [0.030, 0.10, 0.022]], ['top', 'under'], 0.2);
} };

// rammer: played rugby. One shoulder has grown into a ram, the jersey burst over it. The game draws it 1.15 times as big
BODIES.rammer = { height: 1.86, sculpt(f) {
  const body = trunk({ w: 1.20, d: 1.20, hunch: 1.2 }); pelvis(f, { w: 1.12, d: 1.10 }); layer(f, 'top', body); for (const y of [1.02, 1.18, 1.34]) f.paint(slab([0, y - 0.036, 0], [0, y + 0.036, 0], { w: 0.8, dp: 0.8, r: 0.002, cut: 0 }), { mat: 'extra', only: ['top'] });
  both((s, S) => { const { hip, kn, an } = limb(S), big = S === 'L'; bareArm(f, S, { thick: big ? 1.75 : 1.16, from: 0 }); if (!big) sleeve(f, S, { to: 0.74, w: 1.22, cuffMat: 'extra' }); hand(f, S, { big: big ? 1.35 : 1.12, blood: big }); bareLeg(f, S, { thick: 1.26, from: 0.12 }); foot(f, S, 'boot'); f.add(slab(add(hip, [s * 0.004, 0.045, 0]), mix(hip, kn, 0.52), { w: [0.200, 0.212], dp: [0.216, 0.224], r: 0.012, cut: 0.6 }), { mat: 'legs', bone: 'leg' + S, k: 0.02 }); f.paint(slab(mix(kn, an, 0.14), mix(kn, an, 1.0), { w: 0.26, dp: 0.3 }), { mat: 'extra', only: ['skin'] }); });
  // the ram: hard, callused, pale
  f.add(slab([0.10, 1.470, -0.050], [0.330, 1.330, 0.020], { w: [0.300, 0.330], mw: 0.370, dp: [0.330, 0.330], md: 0.400, r: 0.050, cut: 0.66 }), { mat: 'skin', bone: 'chest', k: 0.05 }); f.add(slab([0.200, 1.545, 0.030], [0.405, 1.340, 0.075], { w: [0.200, 0.180], mw: 0.240, dp: [0.150, 0.170], md: 0.190, r: 0.020, cut: 0.7 }), { mat: 'bone', bone: 'chest', k: 0.010 }); f.add(slab([0.330, 1.300, 0.070], [0.330, 1.120, 0.060], { w: [0.200, 0.150], dp: [0.240, 0.180], r: 0.030, cut: 0.66 }), { mat: 'skin', bone: 'armL', k: 0.04 });
  for (const [x, y, z, r] of [[0.255, 1.490, 0.115, 0.034], [0.345, 1.400, 0.140, 0.030], [0.300, 1.500, 0.020, 0.028]]) f.add(ball([x, y, z], r), { mat: 'skin2', bone: 'chest', k: 0.012 }); claws(f, [0.16, 1.28, 0.10], [0.8, 0.6, 0], { l: 0.24, w: 0.034, only: ['top', 'extra', 'skin'] });
  const p = head(f, { dy: -0.030, dz: 0.060, w: 1.02, jaw: 1.2, nose: 1.2, brow: 1.4, neck: 1.40, gape: 1.3, ears: false }); f.add(block(p(0, 0.176, -0.030), [0.206, 0.160, 0.222], { r: 0.024, cut: 0.6, top: [0.76, 0.78] }), { mat: 'extra2', bone: 'head', k: 0.002 }); both(s => { f.add(block(p(s * 0.098, 0.105, -0.010), [0.030, 0.090, 0.080], { r: 0.010, cut: 0.6 }), { mat: 'extra2', bone: 'head', k: 0 }); f.add(slab(p(s * 0.092, 0.070, 0.010), p(s * 0.050, -0.030, 0.060), { w: 0.024, dp: 0.026, r: 0.004, cut: 0.3 }), { mat: 'extra2', bone: 'jaw', k: 0 }); });
} };

// spitter: a long pale raincoat and a throat like a sack
BODIES.spitter = { height: 1.80, sculpt(f) {
  const body = trunk({ w: 0.86, d: 0.90, hunch: 0.8 }); pelvis(f, { w: 0.90, d: 0.90 }); layer(f, 'under', body); skirt(f, { mat: 'top', top: 1.04, hem: 0.34, w: [0.320, 0.500], d: [0.240, 0.420], gap: 0.20, rag: 0.05 }); coat(f, body, { hem: 0.950, hemW: 0.330, hemD: 0.252, gap: [0.12, 0.18], off: 0.022 });
  both((s, S) => { sleeve(f, S, { to: 1.90, w: 1.0, drop: 0.018, cuffMat: 'extra2' }); hand(f, S, { big: 1.05 }); trousers(f, S, { w: 0.84, hem: 0.40 }); foot(f, S, 'wellie'); });
  f.add(slab([0, 1.440, -0.115], [0, 1.330, -0.160], { w: [0.250, 0.200], dp: [0.090, 0.110], r: 0.020, cut: 0.6 }), { mat: 'top', bone: 'chest', k: 0.012 });
  const p = head(f, { dy: 0.010, dz: 0.050, w: 0.94, gape: 2.2, jaw: 1.1, neck: 1.0, blood: 0.6 }); f.add(ball(p(0, -0.105, 0.050), [0.128, 0.118, 0.118]), { mat: 'skin', bone: 'neck', k: 0.035 }); f.add(ball(p(0.024, -0.145, 0.095), [0.080, 0.076, 0.072]), { mat: 'bone', bone: 'neck', k: 0.022 }); both(s => f.add(capsule(p(s * 0.070, -0.040, 0.110), p(s * 0.030, -0.185, 0.128), 0.010, 0.006), { mat: 'skin2', bone: 'neck', k: 0.006 }));
  f.paint(slab([0, 1.06, 0.2], [0, 1.40, 0.2], { w: [0.040, 0.130], dp: 0.3, r: 0.002, cut: 0 }), { mat: 'bone', only: ['under'] }); lock(f, p(0.050, 0.235, 0.040), p(0.072, 0.110, 0.104), 0.040, 0.012); lock(f, p(-0.030, 0.240, 0.050), p(-0.070, 0.120, 0.100), 0.044, 0.012); f.add(block(p(0, 0.214, -0.034), [0.172, 0.060, 0.190], { r: 0.014, cut: 0.6, top: [0.7, 0.72] }), { mat: 'hair', bone: 'head', k: 0.004 });
} };

// clogger: was mending a roof. Everything he touched is black, and the bucket never leaves his hand
BODIES.clogger = { height: 1.80, sculpt(f) {
  const body = trunk({ w: 1.02, d: 1.02 }); pelvis(f, { w: 1.02, d: 1.0 }); layer(f, 'under', body); band(f, body, slab([0, 0.96, 0.25], [0, 1.330, 0.25], { w: [0.300, 0.210], dp: 0.50, r: 0.004, cut: 0 }), 0.020, 'legs'); both(s => band(f, body, strapArea([s * 0.082, 1.31], [s * 0.070, 1.50], 0.046), 0.018, 'legs')); belt(f, { y: 0.985, w: 0.326, d: 0.236 });
  both((s, S) => { sleeve(f, S, { mat: 'under', to: 1.16, w: 1.06, cuff: 'roll' }); bareArm(f, S, { from: 1, thick: 1.12 }); hand(f, S, { big: 1.10, mat: 'dark' }); trousers(f, S, { w: 1.06, hem: 0.86 }); foot(f, S, 'boot'); const { el, wr } = limb(S); f.paint(slab(mix(el, wr, 0.30), mix(el, wr, 1.1), { w: 0.3, dp: 0.3 }), { mat: 'dark', only: ['skin', 'skin2'] }); });
  // the bucket hangs below the right hand
  const h = at.handR, m = rig.bindRot('handR'), q = (x, y, z) => add(h, rot(m, [x, -y, z])), W = (s, mat) => f.add(s, { mat, bone: 'handR', k: 0 }); W(slab(q(0.02, 0.190, 0), q(0.02, 0.430, 0), { w: [0.250, 0.200], dp: [0.250, 0.200], r: 0.012, cut: 0.7 }), 'metal'); W(slab(q(0.02, 0.182, 0), q(0.02, 0.206, 0), { w: 0.218, dp: 0.218, r: 0.006, cut: 0.7 }), 'dark'); W(slab(q(0.02, 0.250, 0.110), q(0.02, 0.420, 0.104), { w: [0.090, 0.030], dp: 0.030, r: 0.004, cut: 0.4 }), 'dark'); for (const z of [-0.105, 0.105]) W(capsule(q(0.02, 0.195, z), q(0.02, 0.085, z * 0.2), 0.008, 0.008), 'metal');
  stain(f, [0.02, 1.16], 0.24, 0.20, [[-0.05, 0.18, 0.04], [0.04, 0.26, 0.036]], ['legs', 'under'], 0.2); const p = head(f, { w: 1.0, jaw: 1.06, nose: 1.2, neck: 1.04 }); f.add(block(p(0.004, 0.226, 0.000), [0.222, 0.084, 0.264], { r: 0.014, cut: 0.6, top: [0.80, 0.76], rot: [0.10, 0, -0.06] }), { mat: 'extra', bone: 'head', k: 0 }); f.add(block(p(0.002, 0.192, 0.150), [0.170, 0.024, 0.090], { r: 0.005, cut: 0.7, rot: [0.24, 0, -0.06] }), { mat: 'extra', bone: 'head', k: 0.002 });
} };

// ====================================================================== colours: eight looks for each body
const SKIN = ['#828C7F', '#747D79', '#8B8086', '#7A857E', '#7F7E84', '#7C8574', '#6B736F', '#79727A'];
// cloth and hair stay quiet: warm browns lose a third of their colour, because red and amber mean something in this game
const calm = c => { const q = K.color(c); return q[0] > q[2] * 1.25 ? mix(q, Array(3).fill(q[0] * 0.3 + q[1] * 0.6 + q[2] * 0.1), 0.34) : q; };
const looks = (list, all = {}) => list.map((l, i) => { const s = SKIN[(i * 3 + (all.seed || 0)) % 8]; const { seed, stained, stainOn, ...rest } = all, own = { ...rest, ...l }; for (const m of ['top', 'legs', 'hair', 'extra', 'extra2', 'under']) if (own[m]) own[m] = calm(own[m]); return { skin: s, skin2: K.blend(s, '#4A3F4A', 0.45), flesh: '#521511', eyes: ['SIGNAL', 0.5], bone: '#A99E82', dark: '#140F10', shoes: '#2A2420', strap: '#40342A', metal: 'STEEL', under: calm('#9A8F79'), ...own }; }).map((l, i) => ({ ...l, spare: (all.stained || [0, 3, 5]).includes(i) ? l.flesh : l[all.stainOn || 'under'] }));
BODIES.a.looks = looks([{ top: 'DENIM', legs: '#4A4438', hair: '#33251C' }, { top: 'OLIVE', legs: '#2F3B48', hair: '#6B5236' }, { top: '#6B4532', legs: '#3E3F3A', hair: '#1E1A18' }, { top: '#565C5E', legs: '#4E4636', hair: '#7A7468' }, { top: '#33424E', legs: '#5A5344', hair: '#4A3020' }, { top: 'WOOL', legs: '#2C3036', hair: '#241C18', under: '#8E9A8C' }, { top: '#4B5239', legs: '#4A3C30', hair: '#59483A', under: '#6F7A80' }, { top: '#4A5F70', legs: '#33302C', hair: '#8A7350', under: '#7E6E5A' }], { stained: [0, 2, 5, 7], stainOn: 'skin' });
BODIES.b.looks = looks([{ top: '#6E5A46', legs: '#34424E', hair: '#4A2E1E' }, { top: 'OLIVE', legs: '#5A4636', hair: '#7E6440' }, { top: '#4C6276', legs: '#4A453C', hair: '#241C1A' }, { top: '#8B8474', legs: '#3E4436', hair: '#6A4430' }, { top: '#5B4038', legs: '#2F3438', hair: '#8C8A80' }, { top: '#4A5A50', legs: '#6A5A48', hair: '#33261E' }, { top: '#6C7679', legs: '#4B3A32', hair: '#99805A' }, { top: '#3B444C', legs: '#6B6250', hair: '#50382A' }], { seed: 1, shoes: '#33261F', under: '#A0967E', stained: [1, 3, 6] });
BODIES.c.looks = looks([{ under: '#A79E88', legs: '#3D3A34', hair: '#4A3A2C' }, { under: '#7F93A0', legs: '#38352F', hair: '#7A7468' }, { under: '#A79C7C', legs: '#2F3B48', hair: '#2A201A' }, { under: '#9AA08C', legs: '#4E4232', hair: '#5E4630' }, { under: '#8E8478', legs: '#2C3034', hair: '#8C8A80' }, { under: '#6F7E84', legs: '#544A3A', hair: '#38281E' }, { under: '#A0927C', legs: '#4B5239', hair: '#6B5236' }, { under: '#87917E', legs: '#3A3F42', hair: '#1E1A18' }], { seed: 2, strap: '#4E3628', stained: [0, 1, 4, 6] });
BODIES.d.looks = looks([{ top: '#2F4254', extra: '#6B4532' }, { top: '#3C4648', extra: '#5B5F3E' }, { top: '#4B5239', extra: '#3E3228' }, { top: '#53483C', extra: '#33424E' }, { top: '#33424E', extra: '#7A6A58' }, { top: '#474D52', extra: '#5A3A28' }, { top: '#3B4A44', extra: '#6E5A46' }, { top: '#4A3B34', extra: '#4B5A62' }].map((l, i) => ({ legs: K.darker(l.top, 0.35), extra2: K.darker(l.top, 0.55), hair: ['#33251C', '#7A7468', '#1E1A18', '#5E4630', '#8C8A80', '#3A2A20', '#4A3A2C', '#241C18'][i], ...l })), { seed: 3, strap: '#33291F', under: '#A0967E', shoes: '#1F1C1A', metal: '#7E8686' });
BODIES.e.looks = looks([{ top: '#5E4032', extra: '#A08E70', legs: '#7E8C94' }, { top: '#3F5872', extra: '#A79C84', legs: '#9A9787' }, { top: '#5B5F3E', extra: '#A08E70', legs: '#8E8478' }, { top: '#6E5A46', extra: '#4A3B2C', legs: '#6F7E84' }, { top: '#4A5256', extra: '#8E9290', legs: '#A79C84' }, { top: '#564A3E', extra: '#9A8A6A', legs: '#6C7679' }, { top: '#33424E', extra: '#7A6A58', legs: '#8C8672' }, { top: '#6A5E50', extra: '#33424E', legs: '#7F8A78' }].map(l => ({ under: K.lighter(l.legs, 0.12), ...l })), { seed: 4, hair: '#827F74', shoes: '#4E3A2C', stained: [1, 4, 6] });
BODIES.f.looks = looks([{ top: '#4F565A', legs: '#33424E' }, { top: '#4B5239', legs: '#3A3F42' }, { top: '#3F5872', legs: '#2C3034' }, { top: '#6E5A46', legs: '#34404A' }, { top: '#2F3A40', legs: '#544A3A' }, { top: '#7C7A6C', legs: '#2F3B48' }, { top: '#5A3F34', legs: '#3E3F3A' }, { top: '#465A5C', legs: '#4A4438' }].map((l, i) => ({ extra2: K.darker(l.top, 0.4), hair: ['#241C18', '#6B5236', '#33251C', '#8A7350'][i % 4], ...l })), { seed: 5, shoes: '#3A4A56', bone: '#A69C84', under: '#A89E88' });
BODIES.g.looks = looks([{ top: '#8FA0A6', under: '#A29882' }, { top: '#A8A48E', under: '#A29882' }, { top: '#7E8F84', under: '#9E947D' }, { top: '#99917C', under: '#A49A84' }, { top: '#6F8290', under: '#9A907B' }, { top: '#9A9A90', under: '#A29882' }, { top: '#8A8C78', under: '#9C927B' }, { top: '#7C8A92', under: '#958B76' }].map((l, i) => ({ extra2: '#6A6660', extra: ['#33424E', '#4B5239', '#3E3228'][i % 3], hair: ['#33251C', '#7E6440', '#1E1A18', '#6A4430', '#59483A', '#8C8A80', '#4A2E1E', '#99805A'][i], ...l })), { seed: 6, shoes: '#3A322C', stained: [0, 3, 6] });
BODIES.h.looks = looks([{ top: '#5B4630', under: '#8E9A9C', legs: '#4A4438', extra2: '#6E5F4A' }, { top: '#4B5239', under: '#9E937A', legs: '#54483A', extra2: '#5A5548' }, { top: '#474D50', under: '#A08E70', legs: '#3E4436', extra2: '#3F4648' }, { top: '#6B4532', under: '#9A9787', legs: '#33424E', extra2: '#5B4630' }, { top: '#3B444C', under: '#8C8672', legs: '#5A4C3A', extra2: '#6C7679' }, { top: '#5E5A48', under: '#7F93A0', legs: '#3A3A34', extra2: '#4B5239' }, { top: '#6E5F4A', under: '#6F7E84', legs: '#4B3A2E', extra2: '#4A3B2C' }, { top: '#3E3A32', under: '#A79C84', legs: '#4E5444', extra2: '#6B5B46' }].map((l, i) => ({ hair: ['#5E4630', '#8C8A80', '#33251C', '#7A4A2C', '#4A3A2C', '#A8A598', '#241C18', '#6B5236'][i], ...l })), { seed: 7, shoes: '#2E3A30', extra: '#3A3128' });

BODIES.runner_a.looks = looks([{ top: '#C9C2AC', legs: '#2F3438', extra: '#4C6276' }, { top: '#8FA0A6', legs: '#23282C', extra: '#C9C2AC' }, { top: '#B9B49C', legs: '#3F5872', extra: '#5B5F3E' }, { top: '#7E8F84', legs: '#2C3036', extra: '#C9C2AC' }, { top: '#A8A48E', legs: '#4B3A32', extra: '#33424E' }, { top: '#C9C2AC', legs: '#33424E', extra: '#6E5A46' }].map((l, i) => ({ hair: ['#33251C', '#7E6440', '#1E1A18', '#6A4430', '#59483A', '#8C8A80'][i], under: '#BDB7A2', ...l })), { seed: 2, shoes: '#3A4A56', bone: '#CFC8B2', stained: [0, 2, 3, 5], stainOn: 'top' });
BODIES.armoured_a.looks = looks([{ top: '#2B3540', extra: '#1F2529' }, { top: '#333B33', extra: '#262B25' }, { top: '#2E3338', extra: '#1D2023' }, { top: '#3A3F36', extra: '#2A2D27' }].map(l => ({ legs: K.darker(l.top, 0.12), extra2: K.lighter(l.extra, 0.07), hair: '#241C18', ...l })), { seed: 5, shoes: '#17181A', strap: '#22211F', metal: '#8E9AA0', bone: '#B9B49C', stained: [] });
BODIES.armoured_b.looks = looks([{ top: '#33424E', legs: '#2B323A' }, { top: '#3C4648', legs: '#30343A' }, { top: '#4B5239', legs: '#3A3F33' }], { seed: 2, extra: '#23282E', extra2: '#2B3138', metal: '#7E8C94', strap: '#1F1D1C', hair: '#241C18', stained: [1], stainOn: 'extra' }).map(l => ({ ...l, spare: l.spare === l.extra ? '#B9AD90' : l.spare }));
BODIES.runner_b.looks = looks([{ top: '#7F93A0', legs: '#2F3B48' }, { top: '#A79C7C', legs: '#33302C' }, { top: '#6F7A56', legs: '#2C3034' }], { seed: 4, under: '#C9BD9F', extra: '#8B8474', hair: '#33251C', stained: [0, 2], stainOn: 'top' });
BODIES.rammer.looks = looks([{ top: '#4B5239', extra: '#C9C2AC', extra2: '#3E3228' }, { top: '#2F4254', extra: '#B9B49C', extra2: '#2A2D27' }, { top: '#4A3B34', extra: '#A8A48E', extra2: '#33291F' }], { seed: 1, legs: '#C0B9A4', shoes: '#1F1C1A', bone: '#B8AE94' });
BODIES.spitter.looks = looks([{ top: '#A79C6C', under: '#5A5548' }, { top: '#8E9A8C', under: '#54483A' }, { top: '#9A9787', under: '#474D50' }], { seed: 4, legs: '#33383A', hair: '#241C18', extra2: '#6E6A58', shoes: '#2E3A30', bone: '#B4BE86', stained: [] });
BODIES.clogger.looks = looks([{ legs: '#3F4E5A', under: '#8E8478' }, { legs: '#54483A', under: '#7F8A86' }, { legs: '#4B5239', under: '#9A8A6A' }], { seed: 6, extra: '#3A332C', shoes: '#17140F', dark: '#0B0A0A', metal: '#7E8686', hair: '#1E1A18' }); for (const l of BODIES.clogger.looks) l.spare = '#0B0A0A';

export { BODIES };
// far = the simple version for the distance, without parts smaller than "least"
function sculpt(k, far, least = 0.075) { FAR = far; const f = figure(rig); f.soft = 0.060; BODIES[k].sculpt(far ? { ...f, add: (s, o) => o.mat !== 'eyes' && Math.max(...s.hi.map((v, i) => v - s.lo[i])) < least ? f : f.add(s, o) } : f); FAR = false; return f; }
// two closed bodies in one mesh. What sits on a bone of its own (a helmet) can be hidden without pulling the skin with it
const joined = (a, b) => { const n = a.v.length / 20, v = new Uint8Array(a.v.length + b.v.length), i = [...a.i, ...Array.from(b.i, x => x + n)]; v.set(a.v); v.set(b.v, a.v.length); return { v, i: n + b.v.length / 20 < 65535 ? Uint16Array.from(i) : Uint32Array.from(i), tris: a.tris + b.tris }; };
export function buildChar(k) {
  const B = BODIES[k], body = B.loose ? [[2600, 760], [240], [76]] : [[3000, 900], [280], [90]], lods = [...sculpt(k, false).mesh({ step: 0.0095, tris: body[0], facet: 0.6 }), ...sculpt(k, true).mesh({ step: 0.019, tris: body[1] }), ...sculpt(k, true, 0.16).mesh({ step: 0.042, tris: body[2] })];
  if (B.loose) { const own = far => { const f = figure(rig); FAR = far; B.loose(f); FAR = false; return f; }, more = [...own(false).mesh({ step: 0.0080, tris: [400, 140], facet: 0.6 }), ...own(true).mesh({ step: 0.019, tris: [44] }), ...own(true).mesh({ step: 0.030, tris: [16] })]; more.forEach((m, i) => { lods[i] = joined(lods[i], m); }); }
  return { rig: 'infected', height: B.height, looks: B.looks, lods };
}

// ====================================================================== movements: helpers
const TAU = Math.PI * 2, sin = (t, shift = 0) => Math.sin((t + shift) * TAU), cos = (t, shift = 0) => Math.cos((t + shift) * TAU), lerp = (a, b, t) => a + (b - a) * t;
const ALL = [];
// every movement goes through here: the skirt flaps follow the legs, or hang down when the legs are out of the way
function clip(name, o) { ALL.push(name); rig.clip(name, { ...o, pose(t, P) { o.pose(t, P); flaps(P); } }); }
function flaps(P) {
  const h = P.where('hips'), inv = K.rinv(h.r), swing = SIDES.map(([S]) => { const v = rot(inv, sub(P.where('shin' + S).t, P.where('leg' + S).t)); return Math.atan2(-v[2], Math.max(0.05, -v[1])); });
  const down = rot(inv, [0, -1, 0]), hang = Math.max(-0.35, Math.min(0.35, Math.atan2(-down[2], Math.max(0.05, -down[1])))); P.flapF.x = Math.max(-1.7, Math.min(...swing, hang, 0.1)); P.flapB.x = Math.min(1.5, Math.max(...swing, hang, -0.1));
  if (h.t[1] > 0.75) return;                                       // near the ground the cloth lies on it instead of going through
  for (const [b, s] of [['flapF', 1], ['flapB', -1]]) {
    const hem = [[0.20, -0.54, 0.09 * s], [-0.20, -0.54, 0.09 * s], [0.10, -0.54, 0.145 * s], [-0.10, -0.54, 0.145 * s], [0.16, -0.28, 0.07 * s], [-0.16, -0.28, 0.07 * s]], x0 = P[b].x; let best = [1e9, x0, 0];
    for (let dx = -1.6; dx <= 1.601; dx += 0.05) for (let z = -0.6; z <= 0.601; z += 0.06) { if (x0 + dx > 1.7 || x0 + dx < -1.8) continue; const m = K.rmul(h.r, K.euler([x0 + dx, 0, z])), y0 = h.t[1] + rot(h.r, [0, 0.02, 0.05 * s])[1]; let deep = 0; for (const p of hem) deep = Math.max(deep, 0.012 - y0 - (m[3] * p[0] + m[4] * p[1] + m[5] * p[2])); const cost = deep * 14 + Math.abs(dx) * 0.6 + Math.abs(z); if (cost < best[0]) best = [cost, x0 + dx, z]; }
    P[b].x = best[1]; P[b].z = best[2];
  }
}
// put a foot down. x, z = place of the ball of the foot, y = its height, p = pitch (plus = heel up, minus = toes up), yaw = toes out
function foot2(P, S, { x, z = 0, y = 0, p = 0, yaw, knee = 0.15 }) {
  const s = S === 'L' ? 1 : -1, w = yaw ?? s * 0.14, m = K.euler([p, w, 0]), out = K.euler([0, w, 0]), tip = 0.115 + 0.075 * Math.min(1, Math.max(0, p) / 0.5), spot = add([x ?? s * 0.12, y, z], rot(out, [0, 0, p >= 0 ? tip - 0.115 : -0.195])), pivot = [0, -0.092, p >= 0 ? tip : -0.080];   // rolls over the toes or the heel
  P.reach('leg' + S, 'shin' + S, 'foot' + S, sub(spot, rot(m, pivot)), norm([s * knee, 0, 1])); P['foot' + S].world = m;
}
// put a wrist at a place, the elbow points down and out
function hand2(P, S, point, { pole = [0, -1, -0.3], x = -0.2, y = 0, z = 0 } = {}) { const s = S === 'L' ? 1 : -1; P.reach('arm' + S, 'fore' + S, 'hand' + S, point, [s * 0.5 + pole[0] * s, pole[1], pole[2]]); Object.assign(P['hand' + S], { x, y: -s * y, z }); }
// a hand flat on the ground, fingers along dir
function palm(P, S, dir) { const s = S === 'L' ? 1 : -1, y = mul(norm(dir), -1), x = norm(sub([0, s, 0], mul(y, s * y[1]))), z = cross(x, y); P['hand' + S].world = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }
const lean = P => P.hips.x + P.spine.x + P.chest.x;
// an arm by angles seen from outside: fwd = 0 hangs down, 1.57 points ahead; out = away from the body; bend = elbow; palm = 1 turns the palm down
function arm2(P, S, { fwd = 0, out = 0.12, bend = 0.3, palm = 0, wrist = 0.1 }) { const s = S === 'L' ? 1 : -1, a = P['arm' + S]; a.x = -lean(P) - fwd; a.z = s * out; P['fore' + S].x = -bend; P['fore' + S].y = -s * palm * 0.5; P['hand' + S].x = -wrist; P['hand' + S].y = -s * palm * 0.7; }
// one leg of a walk or run. u = 0 is the moment the foot lands. st = share of the time on the ground, fore / back = where it lands and leaves
function stride(u, { st, fore, back, lift, toe = 0.9, strike = 0.15, kick = 0.35 }) {
  u -= Math.floor(u); if (u < st) { const q = u / st; return { z: lerp(fore, back, q), y: 0, p: q < 0.2 ? -strike * (1 - q / 0.2) : curve(q, [[0.5, 0], [1.25, toe * 1.5]]) }; }
  const q = (u - st) / (1 - st), v = (back - fore) / st * (1 - st), m0 = v * kick, m1 = v * 0.35, q2 = q * q, q3 = q2 * q;
  return { z: (2 * q3 - 3 * q2 + 1) * back + (q3 - 2 * q2 + q) * m0 + (3 * q2 - 2 * q3) * fore + (q3 - q2) * m1, y: lift * curve(q, [[0, 0], [0.36, 1], [0.72, 0.42], [1, 0]]), p: curve(q, [[0, toe * 0.86], [0.32, toe * 1.45], [0.78, 0.15], [1, -strike]]) };
}
// a sprint: legs, hips and trunk. The arms come on top. V is the speed at which the feet do not slide
function sprint(P, t, o) {
  const { st = 0.27, low = -0.095, bounce = 0.030, tilt = [0.16, 0.16, 0.16], twist = 0.16, roll = 0.06, limp = 0, look = 0.62 } = o, c = cos(t, -0.03), land = 2 * (t - st * 0.5);
  P.hips.py = low - bounce * cos(land) - limp * 0.030 * (0.5 + 0.5 * cos(t, 0.38)); P.hips.pz = 0.02; P.hips.px = 0.018 * sin(t, 0.10); P.hips.x = tilt[0] + 0.03 * cos(land); P.hips.y = -twist * c; P.hips.z = roll * sin(t, 0.10);
  P.spine.x = tilt[1] + 0.03 * cos(land, -0.08); P.spine.y = twist * 0.9 * c; P.spine.z = -roll * 0.8 * sin(t, 0.06); P.chest.x = tilt[2] + 0.04 * cos(land, -0.14); P.chest.y = twist * 1.5 * cos(t, -0.07); P.chest.z = -roll * sin(t, 0.02) - limp * 0.08;
  const tip = lean(P), yaw = P.hips.y + P.spine.y + P.chest.y; P.neck.x = -tip * look * 0.5; P.head.x = -tip * look * 0.5 + 0.07 * cos(land, -0.25); P.neck.y = -yaw * 0.45; P.head.y = -yaw * 0.45; P.jaw.x = 0.22 + 0.10 * cos(land, -0.3);
  P.legs = o; sprintFeet(P, t);
}
// (again) after the trunk was changed
function sprintFeet(P, t) {
  const { st = 0.27, fore = 0.36, back = -0.46, lift = 0.38, limp = 0, wide = 0.09 } = P.legs;
  both((s, S) => { const weak = S === 'R' ? limp : 0, f = stride(t + (S === 'L' ? 0 : 0.5), { st: st * (1 - 0.12 * weak), fore: fore - 0.06 * weak, back, lift: lift * (1 - 0.45 * weak), toe: 0.95, strike: 0.18 * (1 - weak) }); foot2(P, S, { x: s * wide + P.hips.px, ...f, yaw: s * (0.10 + 0.30 * weak), knee: 0.12 + 0.2 * weak }); });
}

// ====================================================================== falling bodies: a small physics doll
// The dead are not drawn by hand: the pose at the moment of death gets pushed, weight and joints do the rest, muscles fade out.
const DOLL = [   // bone, weight, size for turning, middle, points that can touch the ground, limits: swing x, swing z, twist (hinge = only x)
  ['hips', 12, 0.13, [0, -0.02, 0], 'trunk', null], ['spine', 9, 0.12, [0, 0.08, 0], 'trunk', { x: [-0.30, 0.55], z: [-0.3, 0.3], y: 0.35 }], ['chest', 16, 0.15, [0, 0.13, 0], 'chest', { x: [-0.30, 0.50], z: [-0.3, 0.3], y: 0.35 }], ['neck', 3, 0.07, [0, 0.04, 0], null, { x: [-0.45, 0.5], z: [-0.35, 0.35], y: 0.5 }], ['head', 5.5, 0.10, [0, 0.13, 0.01], 'head', { x: [-0.45, 0.45], z: [-0.35, 0.35], y: 0.6 }],
  ...SIDES.flatMap(([S, s]) => { const m = r => s > 0 ? r : [-r[1], -r[0]]; return [['arm' + S, 2.8, 0.10, [0, -0.14, 0], 'arm', { x: [-2.7, 0.8], z: m([-0.05, 1.7]), y: 0.9 }], ['fore' + S, 2.0, 0.09, [0, -0.12, 0], 'fore', { hinge: [-2.3, -0.05] }], ['hand' + S, 1.0, 0.06, [0, -0.07, 0], 'hand', { x: [-1.0, 0.9], z: [-0.3, 0.3], y: 0.7 }], ['leg' + S, 9, 0.14, [0, -0.19, 0], 'leg', { x: [-2.0, 0.45], z: m([-0.10, 0.75]), y: 0.5 }], ['shin' + S, 5, 0.13, [0, -0.19, 0], 'shin', { hinge: [0.02, 2.4] }], ['foot' + S, 1.8, 0.07, [0, -0.04, 0.05], 'foot', { x: [-0.4, 0.95], z: [-0.25, 0.25], y: 0.3 }]]; })];
const oct = (w, d, ys, dz = 0) => ys.flatMap(y => [[w, d * 0.45], [w, -d * 0.45], [w * 0.6, d], [w * 0.6, -d]].flatMap(([x, z]) => [[x, y, z + dz], [-x, y, z + dz]])), TOUCH = { trunk: oct(0.172, 0.138, [-0.08, 0.05], 0.008), chest: oct(0.180, 0.142, [0.02, 0.18], 0.002), head: [...oct(0.092, 0.122, [0.06, 0.21], 0.006), [0.035, -0.03, 0.125], [-0.035, -0.03, 0.125], [0, 0.09, 0.155]], arm: oct(0.056, 0.056, [0, -0.24]), fore: oct(0.048, 0.048, [0, -0.22]), hand: oct(0.026, 0.050, [-0.04, -0.15]), leg: oct(0.078, 0.086, [-0.02, -0.36]), shin: oct(0.062, 0.070, [-0.04, -0.34]), foot: [[0.05, -0.09, 0.17], [-0.05, -0.09, 0.17], [0.05, -0.09, -0.08], [-0.05, -0.09, -0.08], [0.04, -0.02, 0.16], [-0.04, -0.02, 0.16], [0.04, 0.0, -0.07], [-0.04, 0.0, -0.07]] };
// quaternions [x, y, z, w]
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qc = q => [-q[0], -q[1], -q[2], q[3]], qn = q => { const l = Math.hypot(...q) * (q[3] < 0 ? -1 : 1); return q.map(v => v / l); };
const qOf = v => { const a = len(v); if (a < 1e-9) return [v[0] / 2, v[1] / 2, v[2] / 2, 1]; const k = Math.sin(a / 2) / a; return [v[0] * k, v[1] * k, v[2] * k, Math.cos(a / 2)]; }, vOf = q => { q = qn(q); const s = Math.hypot(q[0], q[1], q[2]); return s < 1e-9 ? [q[0] * 2, q[1] * 2, q[2] * 2] : mul(q, 2 * Math.atan2(s, q[3]) / s); };
const qMat = q => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; };
const matQ = m => { const t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; } return qn(q); };
const qv = (q, v) => rot(qMat(q), v), clampTo = (v, [a, b]) => Math.max(a, Math.min(b, v)), qAngles = p => matQ(K.euler([p.x || 0, p.y || 0, p.z || 0]));
// o: dur, start(P), move = speed of the whole body, spin = turning speed, kick = { bone: speed } at the first moment, goal(t) = { bone: angles } the muscles want, force(t) = how strongly, grip = friction
export const DEATHS = {};      // kept so that other pushes can be tried out from outside
function fallClip(name, o) {
  DEATHS[name] = o;   let film = null; const n = Math.round(o.dur * 30);
  clip(name, { dur: o.dur, loop: false, frames: n, pose(t, P) {
    if (!film) film = playDoll(P, o, n); const f = film[Math.round(t * n)], hd = at.hips;
    for (const b in f.r) P[b].world = f.r[b]; [P.hips.px, P.hips.py, P.hips.pz] = sub(f.hips, hd); P.hips.py += 0.018 * t;          // room for coats and collars
    P.jaw.x = curve(t, [[0, 0.1], [0.4, 0.5], [1, 0.36]]);
  } });
}
export function playDoll(P, o, n) {
  o.start(P); const J = {}, B = DOLL.map(([name, m, k, c, pts, lim]) => { const w = P.where(name), q = matQ(w.r), b = { name, im: 1 / m, ii: 1 / (m * k * k), c, q, x: add(w.t, rot(w.r, c)), v: [...(o.move || [0, 0, 0])], w: [...(o.spin || [0, 0, 0])], pts: (TOUCH[pts] || []).map(p => sub(p, c)), lim }; b.floor = b.pts.map(p => Math.min(0.006, b.x[1] + rot(w.r, p)[1])); J[name] = b; return b; });
  const mid = P.where('hips').t; for (const b of B) { b.v = add(b.v, cross(b.w, sub(b.x, mid))); if (o.kick?.[b.name]) b.v = add(b.v, o.kick[b.name]); }
  for (const b of B) { const d = rig.defs.find(q => q[0] === b.name); if (d[1]) { b.up = J[d[1]]; b.at = sub(d[2], b.up.c); b.own = mul(b.c, -1); } }
  const film = [], SUB = 40, h = o.dur / n / SUB, turn = (b, v) => { b.q = qn(qm(qOf(v), b.q)); };
  const snap = () => { const r = {}; for (const b of B) r[b.name] = qMat(b.q); film.push({ r, hips: add(J.hips.x, qv(J.hips.q, mul(J.hips.c, -1))) }); };
  const push = (b, r, dir, amount) => { b.x = add(b.x, mul(dir, amount * b.im)); turn(b, mul(cross(r, dir), amount * b.ii)); }, soft = (b, r, dir) => { const c = cross(r, dir); return b.im + dot(c, c) * b.ii; };
  const twist = (b, err, part) => { const a = b.up, s = a.ii + b.ii; turn(b, mul(err, part * b.ii / s)); turn(a, mul(err, -part * a.ii / s)); };
  snap(); let goal, power;
  for (let i = 0; i < n * SUB; i++) {
    const T = i / (n * SUB), late = T > 0.86 ? (T - 0.86) * 120 : 0; if (i % SUB === 0) { goal = o.goal ? o.goal(T) : {}; power = o.force ? o.force(T) : 0; }
    for (const b of B) { b.px = b.x; b.pq = b.q; b.v = mul(add(b.v, [0, -9.81 * (o.weight ?? 1.25) * h, 0]), 1 - (0.2 + late) * h); b.w = mul(b.w, 1 - (0.8 + late) * h); b.x = add(b.x, mul(b.v, h)); turn(b, mul(b.w, h)); }
    for (const b of B) { const a = b.up; if (!a) continue;
      let q = qn(qm(qc(a.q), b.q)), want; const L = b.lim;     // the joint keeps inside its limits
      if (L.hinge) { const x = 2 * Math.atan2(q[0], q[3]); want = qOf([clampTo(x, L.hinge), 0, 0]); } else { const l = Math.hypot(q[1], q[3]) || 1, tw = [0, q[1] / l, 0, q[3] / l], sw = vOf(qm(q, qc(tw))); want = qm(qOf([clampTo(sw[0], L.x), 0, clampTo(sw[2], L.z)]), qOf([0, clampTo(2 * Math.atan2(tw[1], tw[3]), [-L.y, L.y]), 0])); }
      let e = vOf(qm(qm(a.q, want), qc(b.q))); const bad = len(e); if (bad > 1e-5) twist(b, e, Math.min(0.25, 0.004 / bad));
      if (power > 0 && goal[b.name]) { e = vOf(qm(qm(a.q, qAngles(goal[b.name])), qc(b.q))); twist(b, e, Math.min(0.3, h * h * power)); }
    }
    for (let k = 0; k < 3; k++) for (const b of B) { const a = b.up; if (!a) continue; const ra = qv(a.q, b.at), rb = qv(b.q, b.own), d = sub(add(a.x, ra), add(b.x, rb)), c = len(d); if (c < 1e-7) continue; const u = mul(d, 1 / c), l = c / (soft(a, ra, u) + soft(b, rb, u)); push(b, rb, u, l); push(a, ra, u, -l); }
    for (const b of B) { const R = qMat(b.q), R0 = qMat(b.pq); for (let j = 0; j < b.pts.length; j++) { const p = b.pts[j], r = rot(R, p), y = b.x[1] + r[1], fl = b.floor[j] = Math.min(0.006, b.floor[j] + 0.00012); if (y >= fl) continue; const l = (fl - y) / soft(b, r, [0, 1, 0]); push(b, r, [0, 1, 0], l); const go = sub(add(b.x, r), add(b.px, rot(R0, p))); go[1] = 0; const g = len(go); if (g > 1e-8) { const u = mul(go, -1 / g); push(b, r, u, Math.min(g / soft(b, r, u), l * (o.grip ?? 0.7))); } } }
    for (const b of B) { b.v = mul(sub(b.x, b.px), 1 / h); b.w = mul(vOf(qm(b.q, qc(b.pq))), 1 / h); }
    for (const b of B) if (b.up) { const a = b.up, d = mul(sub(b.w, a.w), Math.min(1, (o.stiff ?? 6) * h) / (a.ii + b.ii)); b.w = sub(b.w, mul(d, b.ii)); a.w = add(a.w, mul(d, a.ii)); }
    if ((i + 1) % SUB === 0) snap();
  }
  return film;
}

// ====================================================================== the movements
export function makeClips() {
  // the tired standing pose everything comes from and goes back to
  const stand = (P, k = 1) => { P.hips.py = -0.045 * k; P.hips.x = 0.08 * k; P.spine.x = 0.15 * k; P.chest.x = 0.16 * k; P.chest.z = 0.05 * k; P.neck.x = 0.05 * k; P.head.x = -0.08 * k; P.head.z = 0.10 * k; P.jaw.x = 0.05; arm2(P, 'L', { fwd: 0.18 * k, out: 0.14, bend: 0.35 }); arm2(P, 'R', { fwd: 0.05 * k, out: 0.12, bend: 0.22 }); };
  // the same, but crooked: the weight on one leg, one shoulder low, the head pushed forward. For everything that stands or walks
  const slump = P => { stand(P); P.hips.z = 0.07; P.hips.px = 0.015; P.spine.x = 0.24; P.spine.z = -0.05; P.chest.x = 0.26; P.chest.z = 0.13; P.chest.y = 0.14; P.neck.x = 0.12; P.head.x = -0.22; P.head.z = -0.02; P.head.y = -0.10; };
  const feet = (P, l = {}, r = {}) => { foot2(P, 'L', { x: 0.125, z: 0.15, yaw: 0.25, ...l }); foot2(P, 'R', { x: -0.135, z: 0.03, yaw: -0.35, ...r }); };

  clip('idle', { dur: 3.4, loop: true, frames: 56, pose(t, P) {
    slump(P); const a = sin(t), jerk = curve(t, [[0.48, 0], [0.60, 0.8], [0.66, 0.6], [0.74, 0.7], [0.92, 0]]); P.hips.px += 0.038 * a; P.hips.z += -0.06 * a; P.hips.y = 0.08 * sin(t, 0.2); P.spine.z += 0.08 * a; P.spine.x += 0.04 * sin(2 * t); P.chest.y += 0.12 * sin(t, 0.15); P.chest.x += 0.05 + 0.04 * sin(2 * t, -0.1);
    P.neck.x = 0.16; P.head.x = -0.10 + 0.08 * sin(t, 0.4) - 0.34 * jerk; P.head.z = 0.24 + 0.10 * sin(t, -0.2) - 0.50 * jerk; P.head.y = 0.45 * jerk; P.jaw.x = 0.12 + 0.2 * jerk; arm2(P, 'L', { fwd: 0.30 + 0.07 * sin(t, 0.1), out: 0.16 - 0.05 * a, bend: 0.62 + 0.4 * jerk, palm: 0.5, wrist: -0.5 }); arm2(P, 'R', { fwd: 0.02 - 0.06 * sin(t, 0.2), out: 0.10 + 0.05 * a, bend: 0.12 }); feet(P, { x: 0.155, z: 0.20, yaw: 0.45, knee: 0.35 }, { z: -0.02 });
  } });
  clip('idle2', { dur: 4.6, loop: true, frames: 52, pose(t, P) {
    stand(P); const up = wave(t, [[0, 0], [0.18, 0.2], [0.35, 1], [0.62, 0.92], [0.80, 0.15]]), a = sin(t), b = sin(2 * t, 0.1); P.hips.px = -0.045 * a; P.hips.z = 0.09 * a - 0.05; P.spine.z = -0.13 * a; P.chest.z = -0.10; P.hips.pz = -0.02 * up; P.spine.x = 0.15 - 0.17 * up; P.chest.x = 0.18 - 0.28 * up + 0.02 * b; P.chest.y = 0.16 * sin(t, 0.3); P.neck.x = 0.15 - 0.42 * up; P.head.x = 0.20 - 0.55 * up; P.head.z = 0.16 * sin(t, -0.15); P.head.y = 0.25 * sin(t, 0.5) * up; P.jaw.x = 0.05 + 0.40 * up;
    arm2(P, 'L', { fwd: 0.02 - 0.16 * up, out: 0.12 + 0.16 * up, bend: 0.2 + 0.1 * b, palm: 0.4 * up }); arm2(P, 'R', { fwd: 0.22 + 0.12 * b, out: 0.14 + 0.06 * a, bend: 0.85 - 0.45 * up, palm: 0.4, wrist: -0.6 + 0.5 * up }); feet(P, { z: -0.02 }, { x: -0.165, z: 0.17, yaw: -0.5, knee: 0.35 });
  } });
  clip('sit', { dur: 3.8, loop: true, frames: 48, pose(t, P) {
    const a = sin(t), b = sin(t, 0.2), nod = curve(t, [[0.52, 0], [0.70, 0.9], [0.82, -0.1], [0.94, 0]]); P.hips.py = -0.805; P.hips.x = -0.22; P.hips.z = 0.04; P.spine.x = 0.36 + 0.03 * a; P.spine.z = -0.06; P.chest.x = 0.44 + 0.03 * b; P.chest.y = -0.10; P.neck.x = 0.30; P.head.x = 0.38 + 0.04 * b - 0.22 * nod; P.head.z = -0.22 + 0.05 * a; P.jaw.x = 0.15;
    P.reach('legL', 'shinL', 'footL', [0.27, 0.120, 0.755], [0.25, 1, 0.1]); P.footL.world = K.euler([-1.15, 0.55, 0]); P.reach('legR', 'shinR', 'footR', [-0.17, 0.090, 0.40], [-0.30, 1, 0.35]); P.footR.world = K.euler([0, -0.35, 0]); hand2(P, 'L', [0.36, 0.055, 0.14 + 0.004 * a], { pole: [0.6, -0.1, -1] }); palm(P, 'L', [0.8, -0.1, 0.5]); hand2(P, 'R', [-0.34, 0.055, 0.25 + 0.004 * b], { pole: [0.7, -0.1, -1] }); palm(P, 'R', [-0.5, -0.1, 0.8]);
  } });
  // a slow shamble: the right foot is dragged and never leaves the ground
  clip('walk', { dur: 1.8, loop: true, pose(t, P) {
    slump(P); P.hips.py = -0.055 - 0.022 * cos(2 * t, -0.55) - 0.02 * cos(t, 0.30); P.hips.px = 0.045 * sin(t, 0.02); P.hips.pz = 0.01 * sin(2 * t); P.hips.y = -0.12 * cos(t, -0.05); P.hips.z = 0.07 * sin(t, 0.05); P.spine.x = 0.25 + 0.05 * sin(2 * t); P.spine.z = -0.05 - 0.13 * sin(t, 0.0); P.chest.y = 0.10 + 0.22 * cos(t, -0.12); P.chest.x = 0.26 + 0.05 * sin(2 * t, -0.1); P.chest.z = 0.13 - 0.07 * sin(t);
    P.neck.x = 0.06; P.head.x = -0.20 + 0.09 * sin(2 * t, -0.2); P.head.z = 0.24 + 0.10 * sin(t, -0.18); P.head.y = -0.12 * cos(t, -0.2); arm2(P, 'L', { fwd: 0.48 - 0.20 * cos(t, -0.18), out: 0.16 + 0.04 * sin(t), bend: 0.80 + 0.20 * sin(t), palm: 0.6, wrist: -0.55 }); arm2(P, 'R', { fwd: 0.02 + 0.22 * cos(t, -0.24), out: 0.12 - 0.05 * sin(t), bend: 0.18, wrist: -0.2 });
    const l = stride(t, { st: 0.60, fore: 0.36, back: -0.22, lift: 0.075, toe: 0.55, strike: 0.10, kick: 0.2 }), r = stride(t + 0.5, { st: 0.64, fore: 0.20, back: -0.34, lift: 0.004, toe: 0.45, strike: 0, kick: 0.1 }); foot2(P, 'L', { x: 0.115, ...l }); foot2(P, 'R', { x: -0.150, ...r, p: Math.max(0.12, r.p), yaw: -0.65, knee: 0.4 });
  } });

  // three sprints: reaching, dead arm, flailing
  clip('run', { dur: 0.58, loop: true, pose(t, P) {
    sprint(P, t, { tilt: [0.24, 0.29, 0.27], look: 0.92 }); P.head.z = 0.14 * sin(t, 0.1) + 0.06; const c = cos(t, -0.12); arm2(P, 'L', { fwd: 1.34 + 0.18 * c, out: 0.12 + 0.05 * sin(t), bend: 0.26 - 0.18 * c, palm: 0.9, wrist: 0.35 - 0.30 * c }); arm2(P, 'R', { fwd: 0.98 - 0.34 * c, out: 0.20, bend: 0.46 + 0.26 * c, palm: 0.8, wrist: 0.25 + 0.35 * c });
  } });
  clip('run2', { dur: 0.64, loop: true, pose(t, P) {
    sprint(P, t, { tilt: [0.18, 0.30, 0.30], limp: 1, twist: 0.20, roll: 0.12, bounce: 0.040, look: 0.85, st: 0.29 }); P.chest.y -= 0.34; P.spine.y -= 0.12; P.neck.y += 0.20; P.head.y += 0.20; P.head.z = 0.34 + 0.10 * sin(t, -0.1); P.chest.z += 0.10; const c = cos(t, -0.10);
    arm2(P, 'L', { fwd: 1.26 + 0.20 * c, out: 0.10, bend: 0.26 - 0.18 * c, palm: 0.9, wrist: 0.20 - 0.4 * sin(t) }); arm2(P, 'R', { fwd: -0.38 + 0.50 * cos(t, -0.42), out: 0.24 + 0.14 * sin(2 * t, 0.1), bend: 0.12 + 0.12 * sin(t, 0.1), wrist: -0.35 * cos(t, -0.55) });
  } });
  clip('run3', { dur: 0.52, loop: true, pose(t, P) {
    sprint(P, t, { tilt: [0.24, 0.25, 0.22], twist: 0.30, roll: 0.18, bounce: 0.036, lift: 0.48, fore: 0.38, back: -0.42, st: 0.27, look: 0.78, wide: 0.12 }); P.spine.z += 0.14 * sin(t, 0.1); P.head.z = -0.34 * sin(t, -0.15); P.head.x += 0.14 * sin(2 * t); P.jaw.x = 0.40 + 0.12 * sin(2 * t);
    arm2(P, 'L', { fwd: 0.98 + 0.52 * sin(t, 0.10), out: 0.30 + 0.24 * cos(t, 0.10), bend: 0.55 - 0.40 * sin(t, 0.06), palm: 1.0, wrist: 0.5 * sin(t, -0.15) - 0.15 }); arm2(P, 'R', { fwd: 0.55 + 0.95 * sin(t, 0.54), out: 0.40 + 0.26 * cos(t, 0.62), bend: 0.55 - 0.38 * sin(t, 0.48), palm: 0.9, wrist: 0.55 * sin(t, 0.30) - 0.15 });
  } });

  // claws at somebody 0.6 to 0.9 m in front: right, left
  const swipe = (P, S, t) => { arm2(P, S, { fwd: wave(t, [[0, 1.25], [0.20, 1.95], [0.36, 1.42], [0.50, 0.75], [0.78, 0.85]]), out: wave(t, [[0, 0.55], [0.20, 1.05], [0.36, 0.0], [0.50, -0.32], [0.78, 0.1]]), bend: wave(t, [[0, 1.45], [0.20, 1.55], [0.36, 0.16], [0.50, 0.50], [0.78, 1.25]]), palm: 0.9, wrist: wave(t, [[0, 0.2], [0.20, 0.6], [0.36, -0.2], [0.50, -0.6], [0.78, 0]]) }); };
  clip('attack', { dur: 0.80, loop: true, pose(t, P) {
    const hit = wave(t, [[0, 0], [0.18, -0.6], [0.36, 1], [0.52, 0.2], [0.68, -0.6], [0.86, 1]]), side = wave(t, [[0, 0.1], [0.18, -0.8], [0.38, 1], [0.66, 0.9], [0.88, -1]]); P.hips.py = -0.10 - 0.035 * hit; P.hips.pz = 0.05 + 0.06 * hit; P.hips.x = 0.14 + 0.06 * hit; P.hips.y = 0.14 * side; P.spine.x = 0.14 + 0.12 * hit; P.spine.y = 0.16 * side; P.chest.x = 0.10 + 0.16 * hit; P.chest.y = 0.30 * side; P.chest.z = 0.10 * side; P.neck.x = -0.10; P.head.x = -0.12 - 0.14 * hit; P.head.y = -0.35 * side; P.head.z = 0.14 * side; P.jaw.x = 0.35 + 0.12 * hit;
    swipe(P, 'R', t); swipe(P, 'L', t - 0.5); feet(P, { z: 0.30 }, { z: -0.10, p: 0.35 + 0.15 * hit, yaw: -0.4 });
  } });
  // grabs with both hands, pulls and bites
  clip('attack2', { dur: 0.88, loop: true, pose(t, P) {
    const pull = wave(t, [[0, 0], [0.22, 1], [0.40, 0.55], [0.60, 0.95], [0.82, 0.1]]), bite = wave(t, [[0, 0], [0.16, -0.5], [0.30, 1], [0.46, 0.2], [0.64, 1], [0.84, 0]]), sway = sin(t, 0.1); P.hips.py = -0.12 - 0.03 * pull; P.hips.pz = 0.10 - 0.06 * pull; P.hips.px = 0.02 * sway; P.hips.x = 0.16; P.hips.y = 0.10 * sway; P.spine.x = 0.18 + 0.05 * bite; P.spine.z = 0.06 * sway; P.chest.x = 0.10 + 0.14 * bite; P.chest.y = 0.18 * sway; P.neck.x = 0.06 + 0.22 * bite; P.head.x = -0.22 - 0.10 * bite; P.head.z = 0.22 * sway; P.head.y = -0.2 * sway; P.jaw.x = wave(t, [[0, 0.5], [0.18, 0.6], [0.32, 0.0], [0.50, 0.55], [0.66, 0.0], [0.86, 0.45]]);
    const late = wave(t - 0.07, [[0, 0], [0.22, 1], [0.40, 0.55], [0.60, 0.95], [0.82, 0.1]]); hand2(P, 'L', [0.24 + 0.04 * sway - 0.06 * pull, 1.25 - 0.10 * pull, 0.66 - 0.20 * pull], { pole: [0.7, -0.9, -0.3], x: -0.25 + 0.75 * pull, y: 1.2 }); hand2(P, 'R', [-0.26 + 0.04 * sway + 0.05 * late, 1.14 - 0.02 * late, 0.62 - 0.21 * late], { pole: [0.8, -0.8, -0.3], x: -0.10 + 0.70 * late, y: 1.2 }); feet(P, { z: 0.28 }, { z: -0.12, p: 0.45 });
  } });
  // hammers and reaches over a barricade about 1.25 m high, 0.45 m in front
  const reachOver = t => [0.27 + 0.08 * sin(t, 0.3), wave(t, [[0, 1.40], [0.25, 1.50], [0.45, 1.38], [0.75, 1.34]]), wave(t, [[0, 0.56], [0.25, 0.70], [0.45, 0.82], [0.75, 0.62]])];                                   // the left hand grabs at the people behind
  const hammer = t => [-0.30 - 0.08 * sin(t, 0.1), wave(t, [[0, 1.54], [0.18, 1.70], [0.33, 1.335], [0.46, 1.36], [0.72, 1.36]]), wave(t, [[0, 0.36], [0.18, 0.20], [0.33, 0.53], [0.46, 0.57], [0.72, 0.60]])];    // the right one beats on the edge
  clip('wall', { dur: 0.96, loop: true, pose(t, P) {
    const push = wave(t, [[0, 0.2], [0.18, -0.5], [0.33, 1], [0.50, 0.3], [0.66, -0.4], [0.80, 0.9]]), side = sin(t, 0.0); P.hips.py = -0.085 - 0.02 * push; P.hips.pz = 0.04 + 0.03 * push; P.hips.x = 0.14; P.hips.y = 0.10 * side; P.spine.x = 0.10 + 0.05 * push; P.chest.x = 0.04 + 0.08 * push; P.chest.y = 0.22 * side; P.chest.z = 0.08 * side; P.neck.x = -0.04; P.head.x = -0.18 - 0.10 * push; P.head.z = 0.22 * sin(t, 0.2); P.head.y = -0.2 * side; P.jaw.x = 0.38 + 0.12 * push;
    hand2(P, 'L', reachOver(t + 0.55), { pole: [0.8, -0.7, -0.4], x: 0.25 + 0.45 * sin(t, 0.2), y: 1.3 }); hand2(P, 'R', hammer(t), { pole: [0.9, -0.5, -0.5], x: wave(t, [[0, -0.2], [0.18, -0.5], [0.33, 0.5], [0.46, 0.4], [0.72, 0.5]]), y: 1.2 }); feet(P, { z: 0.22 }, { z: -0.22, p: 0.55, yaw: -0.3 });
  } });
  // hand over hand, up a wall of bodies about 0.35 m in front
  clip('climb', { dur: 0.92, loop: true, pose(t, P) {
    const a = cos(t), b = sin(t); P.hips.py = 0.02 + 0.05 * cos(2 * t, -0.2); P.hips.px = 0.05 * a; P.hips.pz = 0.02; P.hips.x = 0.16; P.hips.z = -0.16 * a; P.hips.y = 0.10 * a; P.spine.x = 0.04; P.spine.z = 0.10 * a; P.chest.x = 0.02; P.chest.z = 0.20 * a; P.chest.y = -0.16 * a; P.neck.x = -0.25; P.head.x = -0.34 + 0.08 * b; P.head.z = -0.16 * a; P.jaw.x = 0.35;
    const h = u => ({ y: wave(u, [[0, 1.92], [0.12, 1.88], [0.50, 1.16], [0.62, 1.18], [0.82, 1.66]]), z: wave(u, [[0, 0.40], [0.12, 0.42], [0.50, 0.40], [0.64, 0.24], [0.82, 0.26]]) }), f = u => ({ y: wave(u, [[0, 0.52], [0.12, 0.50], [0.52, 0.02], [0.66, 0.06], [0.84, 0.36]]), z: wave(u, [[0, 0.36], [0.12, 0.36], [0.52, 0.20], [0.66, 0.02], [0.84, 0.12]]) });
    both((s, S) => { const u = t + (S === 'L' ? 0 : 0.5), k = h(u), g = f(u + 0.5); hand2(P, S, [s * 0.21, k.y, k.z], { pole: [0.8, -1, -0.2], x: 0.1, y: 1.1 }); foot2(P, S, { x: s * 0.15, y: g.y, z: g.z, p: 0.35, yaw: s * 0.35, knee: 0.55 }); });
  } });
  clip('fall', { dur: 0.80, loop: true, pose(t, P) {
    const a = sin(t), b = cos(t); P.hips.x = -0.10 + 0.08 * a; P.hips.y = 0.08 * b; P.hips.z = 0.08 * a; P.spine.x = -0.02; P.chest.x = -0.10 + 0.05 * b; P.chest.z = -0.12 * a; P.chest.y = 0.14 * b; P.neck.x = 0.14; P.head.x = 0.22; P.head.z = 0.14 * b; P.jaw.x = 0.5;
    arm2(P, 'L', { fwd: 1.5 + 1.0 * a, out: 1.05 + 0.35 * b, bend: 0.45 - 0.25 * b, palm: 0.7 }); arm2(P, 'R', { fwd: 1.4 + 1.1 * sin(t, 0.42), out: 1.10 + 0.35 * cos(t, 0.42), bend: 0.55 - 0.3 * cos(t, 0.42), palm: 0.7 });
    P.legL.x = -0.45 + 0.50 * sin(t, 0.55); P.legL.z = 0.14; P.shinL.x = 0.85 + 0.45 * cos(t, 0.60); P.footL.x = 0.45; P.legR.x = -0.35 + 0.55 * sin(t, 0.05); P.legR.z = -0.20; P.shinR.x = 0.75 + 0.50 * cos(t, 0.10); P.footR.x = 0.55;
  } });
  clip('land', { dur: 0.55, loop: false, pose(t, P) {
    stand(P); const d = curve(t, [[0, 0.12], [0.24, 1], [0.38, 0.92], [0.72, 0.18], [1, 0]]), over = curve(t, [[0, 0], [0.30, 1], [0.60, 0.6], [1, 0]]); P.hips.py = -0.045 - 0.42 * d; P.hips.pz = -0.10 * d; P.hips.x = 0.08 + 0.55 * d; P.hips.z = -0.10 * over; P.spine.x = 0.15 + 0.30 * over; P.chest.x = 0.16 + 0.22 * over; P.chest.y = 0.20 * over; P.neck.x = 0.05 - 0.35 * d; P.head.x = -0.08 - 0.30 * d + 0.35 * curve(t, [[0, 0], [0.28, 1], [0.5, 0]]); P.head.z = 0.10 + 0.2 * over; P.jaw.x = 0.05 + 0.3 * over;
    const g = curve(t, [[0, 0], [0.24, 1], [0.44, 0.9], [0.75, 0]]), up = curve(t, [[0, 1], [0.24, 0]]); arm2(P, 'L', { fwd: 0.18 + 0.55 * g + 0.8 * up, out: 0.14 + 0.30 * g + 0.7 * up, bend: 0.35, palm: g }); arm2(P, 'R', { fwd: 0.05 + 0.75 * g + 0.7 * up, out: 0.12 + 0.16 * g + 0.8 * up, bend: 0.22, palm: g }); feet(P, { x: 0.125 + 0.05 * d, z: 0.15 + 0.06 * d, knee: 0.4 }, { x: -0.135 - 0.05 * d, z: 0.03 - 0.03 * d, p: 0.5 * curve(t, [[0, 0.6], [0.24, 1], [0.8, 0]]), knee: 0.5 });
  } });

  // hits. staggerL = hit on its left side, staggerR = hit on its right side
  clip('stagger', { dur: 0.46, loop: false, pose(t, P) {
    stand(P); const h = curve(t, [[0, 0], [0.16, 1], [0.40, 0.55], [0.78, -0.18], [1, 0]]), late = curve(t, [[0, 0], [0.26, 1], [0.58, -0.35], [1, 0]]); P.hips.pz = -0.17 * curve(t, [[0, 0], [0.38, 1], [1, 0]]); P.hips.py = -0.045 - 0.07 * curve(t, [[0, 0], [0.45, 1], [1, 0]]); P.hips.x = 0.08 - 0.22 * h; P.spine.x = 0.15 - 0.34 * h; P.chest.x = 0.16 - 0.36 * h; P.chest.y = 0.34 * h; P.chest.z = 0.05 + 0.10 * h; P.neck.x = 0.05 + 0.40 * h - 0.55 * late; P.head.x = -0.08 + 0.30 * h - 0.55 * late; P.head.z = 0.10 + 0.20 * late; P.jaw.x = 0.05 + 0.4 * h;
    arm2(P, 'L', { fwd: 0.18 + 1.05 * h, out: 0.14 + 0.40 * late, bend: 0.35 + 0.35 * h, palm: 0.5 * h, wrist: -0.6 * h }); arm2(P, 'R', { fwd: 0.05 + 0.70 * h - 0.3 * late, out: 0.12 + 0.55 * h, bend: 0.22 + 0.60 * h, wrist: -0.7 * h }); const u = curve(t, [[0.05, 0], [0.32, 1], [0.60, 1], [0.95, 0]]); feet(P, { p: -0.25 * curve(t, [[0, 0], [0.25, 1], [0.5, 0]]) }, { z: 0.03 - 0.36 * u, y: 0.07 * (sin(Math.min(1, t / 0.32) / 2) + 0.6 * sin(Math.max(0, Math.min(1, (t - 0.60) / 0.35)) / 2)), p: 0.35 * u });
  } });
  const sideHit = (name, k) => clip(name, { dur: 0.46, loop: false, pose(t, P) {   // k = 1: pushed to its right
    stand(P); const h = curve(t, [[0, 0], [0.17, 1], [0.42, 0.5], [0.78, -0.15], [1, 0]]), late = curve(t, [[0, 0], [0.28, 1], [0.60, -0.3], [1, 0]]), go = curve(t, [[0, 0], [0.38, 1], [1, 0]]); P.hips.px = -k * 0.15 * go; P.hips.py = -0.045 - 0.06 * go; P.hips.z = k * 0.14 * h; P.spine.z = k * 0.26 * h; P.chest.z = 0.05 + k * 0.30 * h; P.chest.y = k * 0.42 * h; P.spine.x = 0.15 + 0.10 * late; P.neck.z = -k * 0.25 * h + k * 0.35 * late; P.head.z = 0.10 - k * 0.30 * h + k * 0.45 * late; P.head.y = k * 0.3 * late; P.jaw.x = 0.05 + 0.35 * h;
    const near = k > 0 ? 'L' : 'R', far = k > 0 ? 'R' : 'L'; arm2(P, near, { fwd: 0.15 + 0.50 * h, out: 0.14 + 0.55 * late, bend: 0.35 + 0.8 * h, wrist: -0.5 * h }); arm2(P, far, { fwd: 0.10 + 0.35 * late, out: 0.13 + 0.85 * h, bend: 0.25 + 0.25 * h, palm: 0.5 * h }); const u = curve(t, [[0.04, 0], [0.32, 1], [0.60, 1], [0.96, 0]]), y = 0.07 * (sin(Math.min(1, t / 0.32) / 2) + 0.6 * sin(Math.max(0, Math.min(1, (t - 0.60) / 0.36)) / 2)); feet(P, k < 0 ? { x: 0.125 + 0.27 * u, y } : { p: 0.2 * h }, k > 0 ? { x: -0.135 - 0.27 * u, y } : { p: 0.2 * h });
  } });
  sideHit('staggerL', 1); sideHit('staggerR', -1);
  // shoved: the game moves it back about 1.1 m while this plays, the feet run after the body
  clip('push', { dur: 0.72, loop: false, pose(t, P) {
    stand(P); const h = curve(t, [[0, 0], [0.14, 1], [0.55, 0.85], [0.80, 0.1], [0.90, -0.12], [1, 0]]), fold = curve(t, [[0, 0], [0.12, 1], [0.32, 0]]); P.hips.py = -0.045 - 0.17 * curve(t, [[0, 0], [0.50, 1], [0.72, 0.7], [1, 0]]); P.hips.pz = -0.14 * h; P.hips.x = 0.08 - 0.34 * h; P.hips.y = 0.10 * sin(t * 1.5); P.spine.x = 0.15 - 0.26 * h + 0.45 * fold; P.chest.x = 0.16 - 0.24 * h + 0.35 * fold; P.chest.z = 0.05 + 0.20 * sin(t * 1.4); P.neck.x = 0.05 + 0.32 * h; P.head.x = -0.08 + 0.32 * h + 0.2 * fold; P.head.z = 0.10 - 0.2 * h; P.jaw.x = 0.05 + 0.45 * h;
    arm2(P, 'L', { fwd: 0.18 + 1.25 * h, out: 0.14 + 0.75 * h * (0.7 + 0.3 * sin(t * 2.4)), bend: 0.35 + 0.15 * h, palm: 0.6 * h, wrist: -0.3 * h }); arm2(P, 'R', { fwd: 0.05 + 1.05 * h + 0.5 * h * sin(t * 2, 0.1), out: 0.12 + 0.95 * h, bend: 0.22 + 0.25 * h, palm: 0.6 * h });
    const step = (z0, keys) => { let z = z0, y = 0; for (const [a, b, zz, up] of keys) { if (t <= a) break; const q = Math.min(1, (t - a) / (b - a)); z = lerp(z, zz, q * q * (3 - 2 * q)); if (q < 1) y = up * Math.sin(q * Math.PI); } return { z, y }; };   // short hops backwards between moments when the foot stands and slides forward under the body
    const l = step(0.15, [[0.0, 0.14, 0.26, 0], [0.16, 0.38, -0.34, 0.11], [0.38, 0.66, 0.10, 0], [0.66, 0.84, -0.02, 0.06], [0.84, 1, 0.15, 0.02]]), r = step(0.03, [[0.02, 0.18, -0.40, 0.09], [0.18, 0.46, 0.12, 0], [0.46, 0.64, -0.38, 0.10], [0.64, 1, 0.03, 0]]); foot2(P, 'L', { x: 0.17, ...l, p: l.y > 0 ? 0.2 : -0.12 * h, yaw: 0.3, knee: 0.4 }); foot2(P, 'R', { x: -0.19, ...r, p: 0.25 * h, yaw: -0.45, knee: 0.5 });
  } });
  // on fire: two uneven steps of a run, slapping at itself, bending and twisting
  clip('burn', { dur: 1.16, loop: true, pose(t, P) {
    const u = 2 * t; sprint(P, u, { tilt: [0.12, 0.08, 0.06], twist: 0.22, roll: 0.16, bounce: 0.036, look: 0.2, wide: 0.13, limp: 0.4 }); const w = sin(t), v = cos(t, 0.1); P.hips.y += 0.18 * w; P.spine.x += 0.22 * v; P.spine.z += 0.22 * w; P.chest.y += 0.40 * v; P.chest.x += 0.14 * sin(2 * t, 0.2); P.neck.x = -0.10 + 0.25 * v; P.head.x = -0.15 + 0.40 * sin(2 * t, 0.3); P.head.z = 0.35 * w; P.head.y = 0.45 * sin(2 * t, 0.1); P.jaw.x = 0.55;
    arm2(P, 'L', { fwd: 1.10 + 0.75 * sin(u, 0.1), out: 0.45 + 0.45 * w, bend: 1.35 + 0.80 * cos(u, 0.2), palm: 0.5, wrist: 0.6 * sin(u) }); arm2(P, 'R', { fwd: 1.05 + 0.85 * sin(u, 0.55), out: 0.50 - 0.45 * v, bend: 1.35 + 0.90 * cos(u, 0.75), palm: 0.5, wrist: 0.6 * cos(u) });
    sprintFeet(P, u);
  } });

  // no legs: lies on the belly, plants one hand, drags the body after it. About 0.6 m each second
  const lie = P => { P.hips.py = -0.93 + 0.152; P.hips.x = 1.52; P.spine.x = -0.16; P.chest.x = -0.24; P.neck.x = -0.42; P.head.x = -0.50; P.jaw.x = 0.35; both((s, S) => { P['leg' + S].x = 0.02; P['leg' + S].z = s * 0.10; P['shin' + S].x = 0.04; P['foot' + S].x = 1.05; }); };
  const drag = t => ({ z: wave(t, [[0, 0.98], [0.14, 0.92], [0.55, 0.62], [0.72, 0.66], [0.88, 0.90]]), y: wave(t, [[0, 0.075], [0.14, 0.052], [0.55, 0.052], [0.72, 0.16], [0.88, 0.15]]), x: wave(t, [[0, 0.17], [0.14, 0.17], [0.55, 0.25], [0.72, 0.31], [0.88, 0.22]]) });
  clip('crawl', { dur: 1.10, loop: true, pose(t, P) {
    lie(P); const a = cos(t, -0.12), w = sin(t, -0.1); P.hips.pz = 0.02 * sin(2 * t, 0.1); P.hips.y = 0; P.hips.z = 0.14 * a; P.hips.py += 0.014 * Math.abs(w); P.spine.z = -0.15 * a; P.spine.y = 0.14 * w; P.chest.z = -0.24 * a; P.chest.y = 0.22 * w; P.chest.x -= 0.10 + 0.10 * sin(2 * t, 0.15); P.head.z = 0.30 * a; P.head.y = -0.20 * w; P.head.x -= 0.02 + 0.10 * sin(2 * t); P.jaw.x = 0.35 + 0.15 * sin(2 * t); P.legL.z += 0.05 * w; P.legR.z += 0.05 * w;
    both((s, S) => { const g = drag(t + (S === 'L' ? 0 : 0.5)); hand2(P, S, [s * g.x, g.y, g.z], { pole: [0.9, 0.35, -0.3], x: 0, y: 1.45 }); palm(P, S, [-s * 0.25, -0.12 - (g.y - 0.045) * 1.2, 1]); });
  } });
  clip('scream', { dur: 1.0, loop: false, pose(t, P) {
    stand(P); const down = curve(t, [[0, 0], [0.18, 1], [0.32, 0]]), k = curve(t, [[0.16, 0], [0.34, 1], [0.78, 0.92], [1, 0]]), shake = k * Math.sin(t * 62) * 0.05, over = curve(t, [[0.70, 0], [0.88, 1], [1, 0.4]]); P.hips.py = -0.045 - 0.11 * down - 0.04 * k; P.hips.pz = -0.06 * down + 0.07 * k; P.hips.x = 0.08 + 0.12 * down + 0.02 * k; P.spine.x = 0.15 + 0.20 * down - 0.22 * k + 0.12 * over; P.chest.x = 0.16 + 0.25 * down - 0.26 * k + 0.12 * over; P.chest.y = 0.10 * k + shake; P.neck.x = 0.05 + 0.20 * down - 0.34 * k; P.head.x = -0.08 + 0.34 * down - 0.44 * k + shake; P.head.z = 0.10 - 0.16 * k + shake * 1.5; P.jaw.x = 0.05 + 0.62 * k;
    arm2(P, 'L', { fwd: 0.18 + 0.45 * down - 0.62 * k, out: 0.14 + 0.62 * k, bend: 0.35 + 0.6 * down + 0.35 * k, palm: -0.9 * k, wrist: 0.35 * k + shake * 3 }); arm2(P, 'R', { fwd: 0.05 + 0.60 * down - 0.40 * k, out: 0.12 + 0.72 * k, bend: 0.22 + 0.7 * down + 0.62 * k, palm: -0.9 * k, wrist: 0.35 * k - shake * 3 }); const u = curve(t, [[0.18, 0], [0.34, 1], [0.84, 1], [1, 0]]); feet(P, { x: 0.125 + 0.05 * u, z: 0.15 + 0.16 * u, y: 0.05 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.18) / 0.16))), knee: 0.4 }, { x: -0.135 - 0.05 * u, z: 0.03 - 0.06 * u, p: 0.3 * u, knee: 0.4 });
  } });

  // ---- the breeds and the new special ones
  // in armour: heavy, straight steps, arms ahead. The feet do not slide at 2.05 m/s
  clip('march', { dur: 0.94, loop: true, pose(t, P) {
    stand(P); const c = cos(t, -0.03), land = cos(2 * t, -0.52); P.hips.py = -0.085 - 0.034 * land; P.hips.px = 0.050 * sin(t, 0.06); P.hips.x = 0.10; P.hips.y = -0.15 * c; P.hips.z = 0.07 * sin(t, 0.06); P.spine.x = 0.15 + 0.05 * land; P.spine.z = -0.09 * sin(t, 0.02); P.chest.x = 0.12 + 0.05 * cos(2 * t, -0.60); P.chest.y = 0.26 * cos(t, -0.09); P.chest.z = -0.06 * sin(t); P.neck.x = 0.02; P.head.x = -0.16 + 0.09 * cos(2 * t, -0.66); P.head.z = 0.10 * sin(t, -0.1); P.head.y = -0.12 * c; P.jaw.x = 0.12;
    arm2(P, 'L', { fwd: 0.86 - 0.24 * c, out: 0.26, bend: 0.62 + 0.12 * c, palm: 0.8, wrist: 0.1 }); arm2(P, 'R', { fwd: 0.52 + 0.34 * c, out: 0.28, bend: 0.50 - 0.12 * c, palm: 0.6, wrist: -0.1 }); both((s, S) => foot2(P, S, { x: s * 0.150 + P.hips.px * 0.6, ...stride(t + (S === 'L' ? 0 : 0.5), { st: 0.56, fore: 0.52, back: -0.48, lift: 0.13, toe: 0.55, strike: 0.26 }), yaw: s * 0.24, knee: 0.25 }));
  } });
  // the Rammer scrapes with its foot, shakes its head, goes down. 1.1 s
  clip('roar', { dur: 1.1, loop: false, pose(t, P) {
    stand(P); const low = curve(t, [[0, 0], [0.30, 0.55], [0.62, 0.8], [1, 1]]), scrape = Math.max(0, sin(t * 2.2, -0.05)), shake = sin(t * 3.3) * (1 - low * 0.6); P.hips.py = -0.06 - 0.17 * low; P.hips.pz = -0.10 * low; P.hips.x = 0.14 + 0.30 * low; P.hips.y = -0.22 * low; P.spine.x = 0.18 + 0.24 * low; P.chest.x = 0.14 + 0.12 * low; P.chest.y = -0.52 * low; P.neck.x = -0.20 * low; P.head.x = -0.20 - 0.40 * low; P.head.z = 0.30 * shake; P.head.y = 0.45 * low + 0.2 * shake; P.jaw.x = 0.55 - 0.3 * low;
    arm2(P, 'L', { fwd: 0.60 + 0.55 * low, out: 0.36, bend: 1.0 + 0.7 * low, palm: 0.3 }); arm2(P, 'R', { fwd: -0.30 - 0.35 * low, out: 0.46, bend: 0.8, palm: 0.2 }); foot2(P, 'L', { x: 0.20, z: 0.30, yaw: 0.2, knee: 0.4 }); foot2(P, 'R', { x: -0.20, z: 0.02 - 0.42 * scrape, y: 0.05 * Math.max(0, sin(t * 2.2, 0.35)), p: 0.35 + 0.3 * scrape, yaw: -0.3, knee: 0.4 });
  } });
  // shoulder first, chin behind it
  clip('charge', { dur: 0.46, loop: true, pose(t, P) {
    sprint(P, t, { tilt: [0.36, 0.38, 0.22], twist: 0.10, roll: 0.10, bounce: 0.045, lift: 0.50, fore: 0.42, back: -0.62, st: 0.28, look: 0.80, wide: 0.14, low: -0.15 }); P.spine.y -= 0.24; P.chest.y -= 0.50; P.chest.z += 0.16; P.neck.y += 0.30; P.head.y += 0.34; P.jaw.x = 0.35; const c = cos(t, -0.1); arm2(P, 'L', { fwd: 1.00 + 0.06 * c, out: 0.30, bend: 1.90, palm: 0.4 }); arm2(P, 'R', { fwd: -0.40 + 0.75 * c, out: 0.34, bend: 1.05, palm: 0.4 });
  } });
  // sits on one knee, holds its head, sways
  clip('stun', { dur: 1.6, loop: true, pose(t, P) {
    const a = sin(t), b = sin(2 * t, 0.1); P.hips.py = -0.46 + 0.012 * b; P.hips.px = 0.03 * a; P.hips.pz = -0.06; P.hips.x = 0.24; P.hips.z = 0.07 * a; P.spine.x = 0.34 + 0.05 * b; P.spine.z = 0.10 * a; P.chest.x = 0.30; P.chest.y = 0.22 * a; P.chest.z = 0.12 * sin(t, 0.1); P.neck.x = 0.30; P.head.x = 0.26 + 0.10 * b; P.head.z = 0.36 * sin(t, -0.12); P.head.y = 0.2 * a; P.jaw.x = 0.35; hand2(P, 'R', [-0.10 + 0.05 * a, 1.02 - 0.03 * b, 0.42], { pole: [0.9, -0.5, 0], x: 0.4, y: 0.6 }); arm2(P, 'L', { fwd: 0.55 + 0.10 * a, out: 0.30, bend: 0.25, palm: 0.5, wrist: -0.3 });
    foot2(P, 'L', { x: 0.20, z: 0.34, yaw: 0.25, knee: 0.3 }); P.reach('legR', 'shinR', 'footR', [-0.17, 0.14, -0.40], [-0.15, -0.6, 1]); P.footR.world = K.euler([1.25, -0.1, 0]);
  } });
  // chokes it up from below, throws the head back, spits at 0.9 s
  clip('spit', { dur: 1.4, loop: false, pose(t, P) {
    slump(P); const up = curve(t, [[0, 0], [0.18, 0.25], [0.30, 0.1], [0.44, 0.7], [0.56, 1], [0.62, 1], [0.68, -0.7], [0.80, -0.5], [1, 0]]), choke = curve(t, [[0, 0], [0.12, 1], [0.24, 0.1], [0.36, 1], [0.48, 0.2], [0.6, 0]]); P.hips.py = -0.06 - 0.05 * choke; P.hips.x = 0.08 - 0.10 * up; P.spine.x = 0.24 - 0.30 * up + 0.22 * choke; P.chest.x = 0.26 - 0.38 * up + 0.22 * choke; P.chest.y = 0; P.neck.x = 0.10 - 0.42 * up; P.head.x = -0.16 - 0.52 * up + 0.2 * choke; P.head.y = 0; P.head.z = 0.10 * choke; P.jaw.x = curve(t, [[0, 0.1], [0.5, 0.35], [0.62, 0.3], [0.67, 1.0], [0.82, 0.7], [1, 0.1]]);
    arm2(P, 'L', { fwd: 0.45 - 0.75 * up, out: 0.30 + 0.2 * up, bend: 1.10 - 0.5 * up, palm: 0.2 }); arm2(P, 'R', { fwd: 0.50 - 0.80 * up, out: 0.30 + 0.2 * up, bend: 1.05 - 0.5 * up, palm: 0.2 }); feet(P, { x: 0.16, z: 0.22, knee: 0.3 }, { x: -0.16, z: -0.08 });
  } });
  // swings the bucket twice, then lets it fly at 1.4 s
  clip('throw', { dur: 2.0, loop: false, pose(t, P) {
    slump(P); const g = curve(t, [[0, 0], [0.12, -0.8], [0.26, 0.7], [0.40, -1.0], [0.52, 0.8], [0.62, -1.3], [0.70, 1.9], [0.80, 1.5], [1, 0]]); P.hips.py = -0.07 - 0.03 * Math.abs(g); P.hips.y = 0.16 * g; P.hips.x = 0.10 + 0.05 * g; P.spine.x = 0.18 + 0.08 * g; P.spine.y = 0.16 * g; P.chest.x = 0.16 + 0.12 * g; P.chest.y = 0.30 * g; P.chest.z = 0.08; P.head.y = -0.45 * g; P.head.x = -0.20; P.jaw.x = 0.25; arm2(P, 'R', { fwd: 0.55 * g + (g > 1 ? (g - 1) * 1.3 : 0), out: 0.24, bend: 0.12 + 0.05 * Math.abs(g), wrist: 0 }); arm2(P, 'L', { fwd: 0.35 - 0.35 * g, out: 0.34, bend: 0.5 }); feet(P, { x: 0.17, z: 0.28, knee: 0.3 }, { x: -0.18, z: -0.16, p: 0.2 });
  } });

  // ---- deaths. The body really travels in these clips, so the game stops moving it when they start
  const limp = { spine: { x: 0.1 }, chest: { x: 0.1 }, neck: { x: 0.1 }, head: { x: 0.1 } }, fade = (a, b, k0, k1) => t => curve(t, [[a, k0], [b, k1]]);
  const upright = P => { stand(P); feet(P); };
  fallClip('dieBack', { dur: 1.2, start: upright, move: [-0.25, 0.78, -0.72], spin: [-1.18, 0.66, -0.14], kick: { chest: [-0.3, 0.9, -3.54], head: [-0.42, 0.75, -2.77], spine: [0.01, -0.14, -1.8] }, grip: 0.9, goal: t => t < 0.6 ? { spine: { x: -0.22 }, chest: { x: -0.18, y: 0.15 }, neck: { x: 0.35 }, head: { x: 0.3, z: 0.3 }, armL: { x: -1.3, z: 1.0 }, armR: { x: -0.7, z: -1.2 }, foreL: { x: -0.4 }, foreR: { x: -0.7 }, legL: { x: -0.15, z: 0.15 }, shinL: { x: 0.15 }, legR: { x: -0.45, z: -0.12 }, shinR: { x: 0.5 } } : { spine: { z: 0.2 }, chest: { z: 0.15, y: 0.2 }, armL: { x: -0.6, z: 1.6, y: 0.5 }, foreL: { x: -1.1 }, armR: { x: 0, z: -0.7 }, foreR: { x: -0.7 }, legL: { x: -0.05, z: 0.25 }, shinL: { x: 0.12 }, legR: { x: -0.5, z: -0.7, y: -0.5 }, shinR: { x: 1.35 }, head: { y: 0.6 } }, force: t => curve(t, [[0.1, 1100], [0.36, 260], [0.48, 260], [0.58, 2600], [0.72, 1400], [0.84, 60]]) });
  fallClip('dieFront', { dur: 1.2, start: upright, move: [0.12, 0.34, 1.62], spin: [1.15, 0.09, 1], kick: { chest: [-0.59, 0.12, 1.97], head: [0.38, 0.14, 1.38] }, goal: t => t < 0.42 ? { spine: { x: 0.2 }, chest: { x: 0.1 }, neck: { x: -0.2 }, head: { x: -0.2, y: 0.5 }, armL: { x: -0.9, z: 0.45 }, armR: { x: 0.2, z: -0.35 }, foreL: { x: -1.4 }, foreR: { x: -0.3 }, legL: { x: -0.2, z: 0.12 }, shinL: { x: 0.7 }, legR: { x: 0.1, z: -0.12 }, shinR: { x: 0.8 }, footL: { x: 0.8 }, footR: { x: 0.8 } } : { spine: { x: -0.15 }, chest: { x: -0.05 }, neck: { x: -0.1 }, head: { y: 0.6 }, armL: { x: -1.6, z: 0.6 }, foreL: { x: -1.0 }, armR: { x: 0.1, z: -0.4 }, foreR: { x: -0.4 }, legL: { x: -0.5, z: 0.75, y: 0.5 }, shinL: { x: 1.1 }, legR: { x: 0.35, z: -0.15 }, shinR: { x: 0.06 }, footL: { x: 0.7 }, footR: { x: 0.9 } }, force: t => curve(t, [[0.1, 130], [0.40, 80], [0.50, 1800], [0.66, 1800], [0.82, 60]]) });
  const sideFall = (name, k, how) => fallClip(name, { dur: 1.15, start: upright, ...how, goal: () => { const near = k > 0 ? 'L' : 'R', far = k > 0 ? 'R' : 'L'; return { spine: { x: 0.2, z: -k * 0.2, y: k * 0.15 }, chest: { x: 0.2, y: -k * 0.2 }, neck: { x: 0.15 }, head: { z: -k * 0.2 }, ['arm' + near]: { x: -1.3, z: k * 0.5 }, ['fore' + near]: { x: -0.6 }, ['arm' + far]: { x: -0.8, z: -k * 0.25 }, ['fore' + far]: { x: -1.0 }, ['leg' + near]: { x: -0.7, z: k * 0.1 }, ['shin' + near]: { x: 1.2 }, ['leg' + far]: { x: -0.2, z: -k * 0.05 }, ['shin' + far]: { x: 0.6 } }; }, force: fade(0.15, 0.65, 130, 14) });
  sideFall('dieLeft', 1, { move: [0.19, -0.31, -0.6], spin: [-0.38, 0.05, -0.55], kick: { chest: [2.75, -0.08, -0.36], head: [1.34, -0.39, -0.18], spine: [1.11, 0.16, 0.44] } });
  sideFall('dieRight', -1, { move: [-0.62, -0.35, -0.48], spin: [-0.35, 1.09, 0.49], kick: { chest: [-2.79, 1.08, -0.51], head: [-1.98, 0.01, -0.24], spine: [-0.96, 0.68, 0.26] } });
  // was sprinting: the legs stop, the body goes on over its shoulder
  fallClip('dieRun', { dur: 0.95, start: P => { sprint(P, 0.10, { tilt: [0.20, 0.20, 0.18] }); arm2(P, 'L', { fwd: 1.6, out: 0.1, bend: 0.4, palm: 0.9 }); arm2(P, 'R', { fwd: 0.9, out: 0.2, bend: 0.8, palm: 0.8 }); }, move: [-0.16, 1.47, 3.92], spin: [11.16, 0.26, -4.05], kick: { chest: [0.37, -0.24, 0.36], head: [-0.56, 0.09, -0.5], legL: [-0.24, 0.95, -0.34], legR: [0.42, 0.77, 0.84] }, grip: 0.4, weight: 1.35, goal: t => t < 0.6 ? { spine: { x: 0.5, y: 0.2 }, chest: { x: 0.5, y: 0.3 }, neck: { x: 0.5, z: 0.3 }, head: { x: 0.45 }, armL: { x: -1.6, z: 0.4 }, foreL: { x: -1.2 }, armR: { x: -0.8, z: -0.4 }, foreR: { x: -1.2 }, legL: { x: -0.9, z: 0.1 }, shinL: { x: 1.5 }, legR: { x: -0.4, z: -0.2 }, shinR: { x: 1.0 } } : { legL: { x: -0.6, z: 0.7, y: 0.5 }, shinL: { x: 1.4 }, legR: { x: 0, z: -0.25 }, shinR: { x: 0.25 }, armL: { x: -0.4, z: 1.6 }, foreL: { x: -1.0 }, armR: { x: -0.1, z: -0.8 }, foreR: { x: -0.5 }, spine: { z: -0.2 } }, force: t => curve(t, [[0.5, 170], [0.62, 200], [0.72, 1200], [0.88, 60]]) });
  // head shot: the strings are cut
  fallClip('dieDrop', { dur: 1.15, start: upright, move: [0.35, 0.16, -0.53], spin: [-0.8, -0.89, -0.43], kick: { head: [0.66, 0.11, -1.43], shinL: [0, -0.29, 0.47], shinR: [0.13, -0.26, -0.21] }, goal: t => t < 0.55 ? limp : { ...limp, legL: { x: -0.7, z: 0.1 }, shinL: { x: 1.1 }, legR: { x: -0.5, z: -0.1 }, shinR: { x: 1.4 }, armL: { x: -0.3, z: 0.3 }, armR: { x: -0.5, z: -0.2 } }, force: t => curve(t, [[0.5, 5], [0.65, 45]]), stiff: 5 });
  fallClip('dieFly', { dur: 1.05, start: upright, move: [0.1, 1.72, -3.74], spin: [-2.22, 0.8, 0.82], kick: { chest: [1.3, 0.6, -1.16], head: [0.02, -0.23, 1.56] }, grip: 0.55, goal: t => t < 0.6 ? { spine: { x: 0.35 }, chest: { x: 0.3 }, neck: { x: 0.4 }, head: { x: 0.3 }, armL: { x: -1.5, z: 0.6 }, armR: { x: -1.2, z: -0.9 }, foreL: { x: -0.5 }, foreR: { x: -0.4 }, legL: { x: -1.0, z: 0.3 }, shinL: { x: 0.8 }, legR: { x: -0.6, z: -0.2 }, shinR: { x: 0.5 } } : { spine: { z: -0.2 }, chest: { z: -0.2 }, head: { y: -0.5 }, armL: { x: -0.4, z: 1.7 }, foreL: { x: -1.0 }, armR: { x: -0.2, z: -1.1 }, foreR: { x: -1.2 }, legL: { x: -0.6, z: 0.7, y: 0.5 }, shinL: { x: 1.3 }, legR: { x: 0, z: -0.3 }, shinR: { x: 0.2 } }, force: t => curve(t, [[0.35, 130], [0.56, 30], [0.68, 2000], [0.78, 1200], [0.88, 30]]) });
  fallClip('dieCrawl', { dur: 0.75, start: P => { lie(P); both((s, S) => { const g = drag(S === 'L' ? 0.05 : 0.55); hand2(P, S, [s * g.x, g.y, g.z], { pole: [0.9, 0.35, -0.3], x: 0, y: 1.4 }); palm(P, S, [-s * 0.25, -0.12 - (g.y - 0.045) * 1.2, 1]); }); }, move: [-0.22, -0.24, 0.02], spin: [0.04, 0.73, 0.34], kick: { head: [0.8, 0.83, -0.51], chest: [0.95, 0.72, 0.18] }, goal: () => ({ spine: { x: 0 }, chest: { x: 0.05 }, neck: { x: -0.05 }, head: { x: -0.1, y: 0.6 } }), force: () => 25 });
}

// ====================================================================== save: every body is sculpted in its own thread
// what the Spitter and the Clogger throw. They turn in the air, so they are lumpy
const GLOBS = {
  w_spit() { const t = K.thing(); t.lathe([[0.03, -0.12], [0.11, -0.05], [0.13, 0.03], [0.07, 0.11], [0.02, 0.14]], 7, { color: '#A9B04E', glow: 0.35 }); t.lathe([[0.02, -0.05], [0.06, 0], [0.02, 0.06]], 5, { color: '#C9C46A', glow: 0.35, at: [0.12, -0.10, 0.05] }); t.lathe([[0.02, -0.04], [0.045, 0], [0.015, 0.05]], 5, { color: '#C9C46A', glow: 0.35, at: [-0.10, 0.10, -0.08] }); return { ...t.mesh({ ground: false, small: [0, 0.1, 0.3] }), meta: {} }; },
  w_tar() { const t = K.thing(); t.lathe([[0.05, -0.16], [0.16, -0.06], [0.18, 0.05], [0.10, 0.15], [0.03, 0.18]], 7, { color: '#141012', edge: 0.3 }); t.tube([[0.10, -0.05, 0], [0.24, -0.12, 0.04], [0.36, -0.10, 0.06]], [0.06, 0.04, 0.015], 5, { color: '#141012' }); t.tube([[-0.08, 0.05, 0.05], [-0.20, 0.02, 0.12], [-0.30, 0.06, 0.16]], [0.05, 0.035, 0.012], 5, { color: '#1E181A' }); return { ...t.mesh({ ground: false, small: [0, 0.1, 0.3] }), meta: {} }; },
};
const FILE = fileURLToPath(import.meta.url);
if (!isMainThread && workerData?.body) parentPort.postMessage(buildChar(workerData.body));
else if (process.argv[1] && path.resolve(process.argv[1]) === FILE) {
  makeClips(); const only = process.argv[3]?.split(','), keys = Object.keys(BODIES).filter(k => !only || only.includes(k));
  const made = await Promise.all(keys.map(k => new Promise((ok, bad) => { const w = new Worker(FILE, { workerData: { body: k } }); w.once('message', ok); w.once('error', bad); })));
  saveModels('infected', { rigs: { infected: rig }, chars: Object.fromEntries(keys.map((k, i) => [k.length > 1 ? k : 'common_' + k, made[i]])), props: Object.fromEntries(Object.entries(GLOBS).map(([k, make]) => [k, make()])) }, process.argv[2]);
}
