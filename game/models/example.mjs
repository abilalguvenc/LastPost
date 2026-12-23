// The first test figure, kept as an example of how the workshop is used. It is not in the game.
// node models/example.mjs <folder for the result>
import * as K from '../tools/kit.mjs';
const { slab, block, ball, capsule, figure, personRig, wave, curve, thing, saveModels, add, mul } = K;
const rig = personRig(); const at = rig.at;
const t0 = Date.now(); const f = figure(rig);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// trunk
f.add(slab([0, 0.86, 0.0], [0, 1.02, 0.0], { w: [0.30, 0.31], dp: [0.20, 0.20], r: 0.03, cut: 0.6 }), { mat: 'legs', bone: 'hips', k: 0.03 });
f.add(slab([0, 0.97, 0.0], [0, 1.22, 0.01], { w: [0.33, 0.37], dp: [0.225, 0.235], r: 0.03, cut: 0.6 }), { mat: 'top', bone: 'spine', k: 0.02 });
f.add(slab([0, 1.18, 0.01], [0, 1.44, -0.01], { w: [0.37, 0.36], mw: 0.42, dp: [0.235, 0.17], md: 0.26, r: 0.035, cut: 0.7 }), { mat: 'top', bone: 'chest', k: 0.04 });
f.add(slab([0, 0.955, 0.0], [0, 0.995, 0.0], { w: 0.35, dp: 0.245, r: 0.01, cut: 0.6 }), { mat: 'strap', bone: 'hips', k: 0 });
// neck and head
f.add(slab([0, 1.40, -0.015], [0, 1.58, 0.015], { w: [0.13, 0.115], dp: [0.13, 0.12], r: 0.03 }), { mat: 'skin', bone: 'neck', k: 0.03 });
const hy = at.head[1];
f.add(block([0, hy + 0.135, 0.005], [0.178, 0.20, 0.215], { r: 0.05, cut: 0.5, top: [0.86, 0.84] }), { mat: 'skin', bone: 'head', k: 0.02 });
f.add(block([0, hy + 0.055, 0.045], [0.135, 0.10, 0.13], { r: 0.03, cut: 0.6, top: [1.12, 1.05] }), { mat: 'skin', bone: 'head', k: 0.03 });
f.add(block([0, hy + 0.012, 0.055], [0.10, 0.045, 0.10], { r: 0.015, cut: 0.6 }), { mat: 'skin', bone: 'jaw', k: 0.012 });
f.add(block([0, hy + 0.105, 0.125], [0.032, 0.06, 0.045], { r: 0.008, rot: [-0.35, 0, 0], top: [0.7, 0.4] }), { mat: 'skin', bone: 'head', k: 0.012 });
f.add(block([0, hy + 0.150, 0.098], [0.15, 0.030, 0.035], { r: 0.01, rot: [0.2, 0, 0] }), { mat: 'skin', bone: 'head', k: 0.012 });
for (const s of [1, -1]) { f.cut(ball([s * 0.038, hy + 0.122, 0.118], [0.026, 0.017, 0.022]), { mat: 'dark' }); f.add(ball([s * 0.038, hy + 0.121, 0.100], 0.0135), { mat: 'eyes', bone: 'head', k: 0 }); f.add(block([s * 0.093, hy + 0.105, -0.005], [0.022, 0.058, 0.040], { r: 0.008, rot: [0, 0, s * -0.12] }), { mat: 'skin', bone: 'head', k: 0.008 }); }
f.cut(block([0, hy + 0.036, 0.108], [0.066, 0.026, 0.05], { r: 0.006 }), { mat: 'dark' });
// hair
f.add(block([0, hy + 0.205, -0.012], [0.188, 0.085, 0.215], { r: 0.035, cut: 0.5, top: [0.8, 0.8], rot: [-0.08, 0, 0] }), { mat: 'hair', bone: 'head', k: 0.006 });
f.add(block([0, hy + 0.135, -0.072], [0.186, 0.13, 0.09], { r: 0.03, cut: 0.4 }), { mat: 'hair', bone: 'head', k: 0.01 });
// arms
for (const [S, s] of [['L', 1], ['R', -1]]) {
  const a = at['arm' + S], e = at['fore' + S], h = at['hand' + S], d = rig.dir('fore' + S), side = rig.bindRot('hand' + S), out = K.rot(side, [s, 0, 0]);
  f.add(slab(add(a, [s * -0.02, 0.03, 0]), mid(a, e, 1.06), { w: [0.145, 0.10], dp: [0.15, 0.105], r: 0.03, cut: 0.6 }), { mat: 'top', bone: 'arm' + S, k: 0.05 });
  f.add(slab(mid(a, e, 0.94), mid(e, h, S === 'L' ? 0.86 : 0.45), { w: [0.105, 0.092], dp: [0.105, 0.095], r: 0.022, cut: 0.6 }), { mat: 'top', bone: 'fore' + S, k: 0.03 });
  f.add(slab(mid(e, h, 0.3), mid(e, h, 1.02), { w: [0.078, 0.058], dp: [0.082, 0.066], r: 0.02, cut: 0.6 }), { mat: 'skin', bone: 'fore' + S, k: 0.01 });
  const palm = add(h, mul(d, 0.055)); f.add(slab(h, add(h, mul(d, 0.10)), { w: [0.042, 0.036], dp: [0.075, 0.098], r: 0.012, cut: 0.4 }), { mat: 'skin', bone: 'hand' + S, k: 0.014 });
  for (let i = 0; i < 4; i++) { const z = 0.036 - i * 0.024, b = add(add(h, mul(d, 0.095)), [0, 0, z]), c = add(add(b, mul(d, 0.045 - Math.abs(i - 1.3) * 0.004)), mul(out, -0.006)), g = add(add(c, mul(d, 0.030)), mul(out, -0.020)); f.add(capsule(b, c, 0.0125, 0.0115), { mat: 'skin', bone: 'hand' + S, k: 0.006 }); f.add(capsule(c, g, 0.0115, 0.009), { mat: 'skin', bone: 'hand' + S, k: 0.004 }); }
  f.add(capsule(add(add(h, mul(d, 0.03)), [0, 0, 0.035]), add(add(h, mul(d, 0.085)), [0, 0, 0.075]), 0.014, 0.011), { mat: 'skin', bone: 'hand' + S, k: 0.012 });
  // legs
  const l = at['leg' + S], q = at['shin' + S], n = at['foot' + S];
  f.add(slab(add(l, [s * 0.005, 0.03, 0]), mid(l, q, 1.05), { w: [0.18, 0.125], dp: [0.20, 0.135], r: 0.035, cut: 0.6 }), { mat: 'legs', bone: 'leg' + S, k: 0.035 });
  f.add(slab(mid(l, q, 0.95), mid(q, n, 0.90), { w: [0.125, 0.118], dp: [0.135, 0.130], mw: 0.128, md: 0.142, r: 0.03, cut: 0.6 }), { mat: 'legs', bone: 'shin' + S, k: 0.03 });
  f.add(slab(mid(q, n, 0.82), add(n, [0, -0.045, 0]), { w: [0.095, 0.10], dp: [0.105, 0.12], r: 0.02 }), { mat: 'shoes', bone: 'shin' + S, k: 0.008 });
  f.add(block([n[0], 0.052, 0.045], [0.108, 0.092, 0.275], { r: 0.022, cut: 0.3, top: [0.80, 0.72] }), { mat: 'shoes', bone: 'foot' + S, k: 0.02 });
  f.add(block([n[0], 0.013, 0.048], [0.116, 0.026, 0.292], { r: 0.008, cut: 0.3 }), { mat: 'dark', bone: 'foot' + S, k: 0 });
}
// one story: the torn sleeve, the open jacket, the wound
f.paint(slab([0, 0.99, 0.12], [0, 1.45, 0.10], { w: [0.13, 0.10], dp: 0.16, r: 0.005, cut: 0 }), { mat: 'under', only: ['top'] });
f.paint(ball([0.10, 1.12, 0.13], [0.075, 0.09, 0.07]), { mat: 'flesh', only: ['top', 'under'] });
f.paint(block([0, hy + 0.03, 0.115], [0.085, 0.07, 0.06], { r: 0.02 }), { mat: 'flesh', only: ['skin'] });
// flesh inside, seen when something is shot off
const lods = f.mesh({ step: 0.0105, tris: [3200, 900, 280, 90], facet: 0.5 }); console.log('sculpt ' + (Date.now() - t0) + ' ms');
rig.clip('run', { dur: 0.58, loop: true, pose(t, P) {
  const s = Math.sin(t * 6.2832), c = Math.cos(t * 6.2832); P.hips.py = -0.05 + 0.028 * Math.abs(Math.sin(t * 6.2832 + 0.5)); P.hips.x = 0.18; P.hips.y = 0.16 * s; P.spine.x = 0.16; P.spine.y = -0.10 * s; P.chest.x = 0.14; P.chest.y = -0.16 * s; P.neck.x = -0.25; P.head.x = -0.22 + 0.06 * Math.sin(t * 12.566); P.head.z = 0.12 * c; P.jaw.x = 0.35;
  P.legL.x = wave(t, [[0, -0.95], [0.25, -0.1], [0.5, 0.62], [0.75, -0.35]]); P.shinL.x = wave(t, [[0, 0.35], [0.22, 0.30], [0.5, 0.55], [0.75, 1.75]]); P.footL.x = wave(t, [[0, -0.1], [0.4, 0.55], [0.75, 0.3]]);
  P.legR.x = wave(t + 0.5, [[0, -0.95], [0.25, -0.1], [0.5, 0.62], [0.75, -0.35]]); P.shinR.x = wave(t + 0.5, [[0, 0.35], [0.22, 0.30], [0.5, 0.55], [0.75, 1.75]]); P.footR.x = wave(t + 0.5, [[0, -0.1], [0.4, 0.55], [0.75, 0.3]]);
  P.armL.x = -1.35 + 0.30 * s; P.armL.z = 0.12; P.foreL.x = -0.45 - 0.2 * c; P.handL.x = -0.35 + 0.25 * s; P.armR.x = -1.05 - 0.45 * s; P.armR.z = -0.22; P.foreR.x = -0.75 + 0.2 * c; P.handR.x = -0.2 - 0.25 * s; } });
rig.clip('idle', { dur: 2.4, loop: true, pose(t, P) { const s = Math.sin(t * 6.2832); P.hips.x = 0.05; P.spine.x = 0.12; P.chest.x = 0.10 + 0.02 * s; P.neck.x = 0.1; P.head.x = 0.12; P.head.z = 0.18 + 0.05 * s; P.armL.z = 0.12; P.armR.z = -0.10; P.foreL.x = -0.3; P.foreR.x = -0.15; P.legL.x = -0.08; P.shinL.x = 0.15; P.footL.x = -0.07; } });
rig.clip('die', { dur: 0.8, loop: false, pose(t, P) { const k = curve(t, [[0, 0], [0.55, 1], [0.7, 0.97], [1, 1]]); P.hips.x = -1.5 * k; P.hips.py = -0.80 * curve(t, [[0, 0], [0.6, 1], [1, 1]]); P.hips.pz = -0.5 * k; P.chest.x = 0.2 * Math.sin(t * 3.14); P.head.x = -0.3 * k; P.armL.z = 0.2 + 1.2 * k; P.armR.z = -0.2 - 0.9 * k; P.legL.x = -0.5 * Math.sin(t * 3.14) + 0.1; P.shinL.x = 0.9 * k; P.legR.z = -0.2 * k; } });
const wall = thing(); for (let i = 0; i < 5; i++) wall.box([1.02, 0.20, 0.05], { at: [0.01 * (i % 2 ? 1 : -1), 0.17 + i * 0.235, 0.06 + (i % 3) * 0.012], rot: [0, 0, (i % 2 ? 0.02 : -0.025)], color: K.blend('WOOD', i % 2 ? 'CLAY' : 'INK', 0.22), bevel: 0.012 }); for (const x of [-0.36, 0.36]) wall.box([0.11, 1.3, 0.09], { at: [x, 0.65, -0.02], color: K.darker('WOOD', 0.25), bevel: 0.014 }); wall.box([0.09, 1.35, 0.09], { at: [0, 0.52, -0.36], rot: [0.62, 0, 0], color: 'WOOD', bevel: 0.012 });
const W = wall.mesh();
saveModels('test', { rigs: { man: rig }, chars: { man: { rig: 'man', height: 1.8, lods, looks: [{ skin: '#8E9A86', top: 'DENIM', legs: '#4A4438', hair: '#3A2A20', shoes: '#2E2620', eyes: ['SIGNAL', 0.55] }, { skin: '#9A8F94', top: 'OLIVE', legs: 'DENIM', hair: '#6B5236', eyes: ['SIGNAL', 0.55] }, { skin: '#7C8480', top: 'WOOL', legs: '#2C2F33', hair: '#8C8A80', eyes: ['SIGNAL', 0.55] }, { skin: '#8E9A86', top: '#6B3B2A', legs: '#54503F', hair: '#1E1A18', eyes: ['SIGNAL', 0.55] }] } }, props: { wall: { ...W } } }, process.argv[2]);
console.log('all ' + (Date.now() - t0) + ' ms');
