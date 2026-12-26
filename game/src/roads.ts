// The net of roads of act 2: where the stops lie, which roads there are and how far it is. Only numbers, so that the rules and the tests can use it too.
import { clamp, lerp } from './math.ts';
import type { StopId } from './types.ts';

// ---------- the net of roads. Metres on the map, x to the east, z to the south. No two roads cross except where they meet ----------
export type RmXZ = [number, number];
export const RM_AT = { checkpoint: [30, 142], k1: [60, 136], farm: [80, 80], village: [92, 184], bridge: [124, 128], k2: [154, 124], k3: [160, 170], k4: [170, 88], railyard: [178, 58], port: [214, 118] } as Record<StopId | 'k1' | 'k2' | 'k3' | 'k4', RmXZ>;   // Cape Vesta lies across the sea, no road goes there
export type RmNode = keyof typeof RM_AT;
const RM_ROADS: [RmNode, RmNode, RmXZ[]][] = [   // from, to, the bends between them
  ['checkpoint', 'k1', [[44, 144]]], ['k1', 'farm', [[54, 114], [60, 94]]], ['k1', 'village', [[62, 158], [74, 176]]], ['k1', 'bridge', [[80, 142], [102, 130]]], ['bridge', 'k2', [[138, 126]]],
  ['k2', 'k4', [[156, 106]]], ['k2', 'k3', [[166, 140], [168, 156]]], ['farm', 'k4', [[98, 66], [118, 62], [138, 68], [154, 82]]], ['village', 'k3', [[110, 196], [128, 196], [146, 184]]], ['k4', 'railyard', [[178, 74]]],
  ['k4', 'port', [[188, 84], [204, 90], [212, 102]]], ['k3', 'port', [[176, 180], [196, 174], [210, 152], [215, 134]]],
];
export const RM_KM = 0.55;   // kilometres in one metre of the map
// a smooth line through all points, a point every metre
export const rmCurve = (p: RmXZ[]): RmXZ[] => { const raw: RmXZ[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t, f = (n: 0 | 1): number => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3); raw.push([f(0), f(1)]); } } raw.push(p[p.length - 1]); return rmEven(raw); };
const rmEven = (raw: RmXZ[]): RmXZ[] => { const out: RmXZ[] = [raw[0]]; let left = 1; for (let i = 1; i < raw.length; i++) { let [x, z] = raw[i - 1]; const [X, Z] = raw[i]; let l = Math.hypot(X - x, Z - z); while (l >= left) { x += (X - x) / l * left; z += (Z - z) / l * left; out.push([x, z]); l = Math.hypot(X - x, Z - z); left = 1; } left -= l; } return out; };
export const RM_STUB: RmXZ[] = [[2, 134], [16, 138], [30, 142]];   // the road we did not come on: it only leads off the map
export const RM_LINES = RM_ROADS.map(([a, b, p]) => ({ a, b, pts: rmCurve([RM_AT[a], ...p, RM_AT[b]]) }));
export interface RmWay { pts: RmXZ[]; len: number; km: number }
/** The way from one stop to another along the roads, never through a third stop. over = a crossing it has to pass (the two roads to the port). Null: there is none. */
export function rmWay(from: StopId, to: StopId, over: RmNode | null = null): RmWay | null {
  const leg = (a: RmNode, b: RmNode, not: RmNode[]): RmXZ[] | null => { const best = new Map<RmNode, { d: number; pts: RmXZ[] }>([[a, { d: 0, pts: [RM_AT[a]] }]]), open: RmNode[] = [a]; while (open.length) { open.sort((p, q) => best.get(p)!.d - best.get(q)!.d); const n = open.shift()!, here = best.get(n)!; if (n === b) return here.pts; if (n !== a && !n.startsWith('k')) continue; for (const r of RM_LINES) { const m = r.a === n ? r.b : r.b === n ? r.a : null; if (!m || not.includes(m)) continue; const d = here.d + r.pts.length; if (d >= (best.get(m)?.d ?? 1e9)) continue; best.set(m, { d, pts: [...here.pts, ...(r.a === n ? r.pts : [...r.pts].reverse()).slice(1)] }); if (!open.includes(m)) open.push(m); } } return null; };
  const one = over ? leg(from, over, ['port']) : leg(from, to, []); if (!one) return null; const two = over ? leg(over, to, over === 'k3' ? ['k2', 'k4'] : ['k2', 'k3']) : [], pts = rmEven(two ? [...one, ...two] : one); return two ? { pts, len: pts.length - 1, km: Math.round((pts.length - 1) * RM_KM) } : null;
}
export const rmAt = (w: RmWay, s: number): { x: number; z: number; yaw: number } => { const k = clamp(s, 0, w.len), i = Math.min(w.len - 1, Math.floor(k)), a = w.pts[i], b = w.pts[i + 1], p = w.pts[Math.max(0, i - 2)], q = w.pts[Math.min(w.len, i + 3)]; return { x: lerp(a[0], b[0], k - i), z: lerp(a[1], b[1], k - i), yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) }; };
