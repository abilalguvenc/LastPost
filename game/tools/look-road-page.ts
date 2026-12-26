// The page behind look-road.mjs: the map of the roads at some moments of a drive.
import { createRenderer, QUALITY } from '../src/render.ts';
import { unpack } from '../src/pack.ts';
import { createRoadMap } from '../src/roadmap.ts';
import { rmWay } from '../src/roads.ts';
declare const FILES: Record<string, any>, ASK: { shots: any[] }, GLSL: string;
const roadPost = (p: string, body: string): Promise<Response> => fetch(p, { method: 'POST', body });
addEventListener('error', e => roadPost('/error', e.message + ' ' + e.lineno)); addEventListener('unhandledrejection', e => roadPost('/error', String((e.reason && e.reason.stack) || e.reason)));
(async () => {
  const cv = document.querySelector('canvas')!, R = createRenderer(cv, GLSL), pack = unpack(FILES); R.load(pack); R.quality(QUALITY.high); R.resize(1280, 720);
  const t0 = performance.now(), M = createRoadMap(R, pack), made = Math.round(performance.now() - t0); M.upload(); const info: any[] = [];
  // a day on the road up to so many metres, with everything that can happen on one: finds at 20, 45 and 70, raiders at 100, somebody at 60 percent of the way
  const day = (from: any, to: any, over: any, at: number, hour: number, d: number, yaw = 0, infected = 4, foe = 'ambush', done = false): void => {
    const w = rmWay(from, to, over)!, ev = (p: number, kind: string, text = ''): any => ({ at: Math.round(w.len * p), kind, text, loot: { wood: 3 }, done: false }), drive: any = { from, to, over, name: '', len: w.len, km: 80, at: 0, rest: 7.5, end: 18, infected, raiders: 4, supplies: 3, events: [ev(0.14, 'find', 'A lorry full of planks'), ev(0.3, 'find', 'A farm shop'), ev(0.45, 'find', 'A chemist'), ev(0.6, 'stranger'), ev(0.72, 'find', 'An old tractor'), ev(0.88, foe)] }; if (foe === 'camp') { drive.events[5].at = Math.round(w.len * 0.6); at = drive.events[5].at; } if (done) drive.events[5].done = true;
    M.choose(from, [w], 3, from === 'checkpoint' ? null : rmWay('checkpoint', from)); M.go(w, 0, 3); M.hour = hour; M.trip = drive; for (let s = 0; s <= at; s += 0.3) { drive.at = s; for (const e of drive.events) if (e.at <= s && !e.done) e.done = true; M.at = s; M.trip = drive; M.update(0.05, null); } M.cam.goal = M.cam.d = d; M.cam.yaw = yaw; for (let i = 0; i < 3; i++) M.update(0.01, null);
  };
  const list: [string, () => void][] = [
    ['choose1', () => { M.choose('checkpoint', [rmWay('checkpoint', 'farm')!, rmWay('checkpoint', 'bridge')!, rmWay('checkpoint', 'village')!]); M.hot = 1; M.hour = 7.5; }],
    ['choose2', () => { M.choose('farm', [rmWay('farm', 'bridge')!, rmWay('farm', 'railyard')!, rmWay('farm', 'village')!], 2, rmWay('checkpoint', 'farm')); M.hour = 7.5; }],
    ['choose3', () => { M.choose('bridge', [rmWay('bridge', 'port', 'k4')!, rmWay('bridge', 'port', 'k3')!, rmWay('bridge', 'railyard')!], 3, rmWay('checkpoint', 'bridge')); M.hot = 0; M.hour = 7.5; }],
    ['all', () => { M.choose('checkpoint', []); M.cam.x = 128; M.cam.z = 132; M.cam.d = M.cam.goal = 330; }],
    ['start', () => day('checkpoint', 'farm', null, 3, 7.7, 58)],
    ['turn', () => day('farm', 'bridge', null, 8, 7.8, 58)],
    ['find', () => day('checkpoint', 'farm', null, 15.6, 9, 58)],
    ['shop', () => day('checkpoint', 'farm', null, 33, 10, 58, 0.4)],
    ['bridge', () => day('checkpoint', 'bridge', null, 92, 13, 58)],
    ['wave', () => day('bridge', 'port', 'k4', 72, 14, 48)],
    ['raiders', () => day('bridge', 'port', 'k4', 112, 16.4, 52, -0.5)],
    ['camp', () => day('bridge', 'port', 'k4', 0, 13.4, 70, -0.5, 4, 'camp')],
    ['campgone', () => day('bridge', 'port', 'k4', 0, 14.4, 70, -0.5, 4, 'camp', true)],
    ['camp2', () => day('village', 'port', 'k3', 0, 13.4, 70, -0.5, 4, 'camp')],
    ['camp3', () => day('farm', 'port', 'k3', 0, 13.4, 70, -0.5, 4, 'camp')],
    ['camp4', () => day('railyard', 'port', 'k4', 0, 13.4, 70, -0.5, 4, 'camp')],
    ['camp5', () => day('farm', 'port', 'k4', 0, 13.4, 70, -0.5, 4, 'camp')],
    ['port', () => day('bridge', 'port', 'k4', 134, 17.6, 74, -0.7)],
    ['village', () => day('checkpoint', 'village', null, 78, 11, 74, 0.5)],
    ['railyard', () => day('bridge', 'railyard', null, 80, 17.9, 74)],
  ];
  for (const [n, f] of list) { if (ASK.shots.length && !ASK.shots.includes(n)) continue; f(); for (let i = 0; i < 2; i++) M.draw(1.7); await roadPost('/shot?' + n, cv.toDataURL('image/png')); const px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < 40; i++) { M.update(0.001, null); M.draw(1.7 + i * 0.01); R.gl.readPixels(0, 0, 1, 1, R.gl.RGBA, R.gl.UNSIGNED_BYTE, px); } info.push([n, R.stats.draws, Math.round(R.stats.tris), R.stats.figures, ((performance.now() - t) / 40).toFixed(1) + ' ms']); }
  const km: Record<string, unknown> = {}; for (const [a, b, o] of [['checkpoint', 'farm'], ['checkpoint', 'bridge'], ['checkpoint', 'village'], ['farm', 'railyard'], ['farm', 'bridge'], ['farm', 'village'], ['bridge', 'railyard'], ['bridge', 'farm'], ['bridge', 'village'], ['village', 'railyard'], ['village', 'farm'], ['village', 'bridge'], ['railyard', 'farm'], ['railyard', 'bridge'], ['railyard', 'village'], ['farm', 'port', 'k4'], ['farm', 'port', 'k3'], ['bridge', 'port', 'k4'], ['bridge', 'port', 'k3'], ['village', 'port', 'k4'], ['village', 'port', 'k3'], ['railyard', 'port', 'k4'], ['railyard', 'port', 'k3']] as any[]) { const w = rmWay(a, b, o); km[a + '-' + b + (o ? ' by ' + o : '')] = w ? w.km + ' km ' + w.len + ' m' : null; }
  await roadPost('/result', JSON.stringify({ made, items: M.items.length, info, km, gl: R.gl.getError() }));
})();
