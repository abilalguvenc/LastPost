// Act three: Cape Vesta. The launch site with the rocket inside the walls, the hall where rockets are put together, and what moves there
import type { GameState, PlaceDef, PlaceNow, PlacePen, PlaceTools, RocketPartId } from './types.ts';
import { ease, lerp, smooth, vNorm } from './math.ts';
import type { HlKit, HlPlan } from './halls.ts';
import { hlPile } from './halls.ts';
import { plDashes, plFront, plLeaves, plLine, plShut, plStand, plStrew, plYaw } from './places.ts';

const cpP = Math.PI, cpH = Math.PI / 2, CP_QUAY = 103;   // the sea begins west of x 103
// What stands where, x and z. The films and the last night stand on these points, so they do not move, and this place is never mirrored. arm = where the arm hangs on the tower, how high, and which way it looks
export const CAPE = {
  pad: [128, 110], tower: [137, 110], lift: [137, 113.5], arm: [136.2, 110, 36.2, -cpH], control: [128, 128], gate: [128, 160.5], booster: [184, 143], ship: [70, 126], beach: [95, 165], fence: [112, 160.5], hall: [140, 74],
} as const;
// the edge of the sea south of the quay, from north to south
const CP_COAST: [number, number][] = [[88, 148], [89.5, 153], [87, 167], [80, 189], [70, 217], [58, 262]];
const cpCoast = (z: number): number => { if (z < 148) return CP_QUAY; for (let i = 1; i < CP_COAST.length; i++) { const [xa, za] = CP_COAST[i - 1], [xb, zb] = CP_COAST[i]; if (z <= zb) return xa + (xb - xa) * (z - za) / (zb - za); } return CP_COAST[CP_COAST.length - 1][0]; };
// water in squares of 16 m. The beach has an edge of its own that lies a little lower and reaches under them, so there is no seam
const cpSea = (k: PlaceTools): void => {
  for (let z = -76; z < 300; z += 16) for (let x = (z < 148 ? CP_QUAY : Math.min(cpCoast(z), cpCoast(z + 8), cpCoast(z + 16)) - 1.6) - 8; x > -70; x -= 16) k.flat('water', x, z + 8, 0);
  k.block(0, 0, CP_QUAY, 148, 2); for (let z = 148; z < 256; z++) k.block(0, z, Math.floor(cpCoast(z + 0.5)), z + 1, 2);
  for (let z = 4; z < 148; z += 4) k.set('quay_edge', CP_QUAY + 0.5, z, cpP); for (let x = 90; x < CP_QUAY; x += 4) k.set('quay_edge', x, 148.5, cpH); for (let z = 104; z < 146; z += 9) k.set('bollard', CP_QUAY + 1.8, z, 0);
  for (let z = 154; z < 262; z += 8.5) for (const o of [4.6, 11.5]) if (o < 9 || z < 210) k.flat('cape_sand', cpCoast(z) + o + k.rnd() * 1.6, z + (o < 9 ? 0 : 4), k.rnd() * 6.283, 0.9 + k.rnd() * 0.25);
  for (let i = 1; i < CP_COAST.length; i++) { const [xa, za] = CP_COAST[i - 1], [xb, zb] = CP_COAST[i], l = Math.hypot(xb - xa, zb - za), n = Math.max(1, Math.round(l / 8)), y = Math.atan2(zb - za, xa - xb); for (let j = 0; j < n; j++) { const u = (j + 0.5) / n; k.flat('cape_shore', xa + (xb - xa) * u, za + (zb - za) * u, y); } }
};
// The hall from outside, 72 by 48 m and 20 m high. Nobody gets in from here
const cpHall = (k: PlaceTools): void => {
  const x0 = 104, x1 = 176, z0 = 50, z1 = 98; k.block(CP_QUAY, z0, x1, z1 + 1, 1);   /* one row more: a wall that stands further out than z 99 does not count as closed */ k.set('fence_iron', 104, 98.5, 0); for (let i = 0; i < 9; i++) { const x = x0 + 4 + i * 8; if (i !== 2 && i !== 3) k.set(i === 8 ? 'vab_wall_b' : 'vab_wall', x, z1, 0); k.set('vab_wall', x, z0, cpP); } for (let i = 0; i < 6; i++) { const z = z0 + 4 + i * 8; k.set('vab_wall', x0, z, -cpH); k.set(i === 4 ? 'vab_wall_b' : 'vab_wall', x1, z, cpH); }
  k.set('bay_gate', 128, z1, 0); k.flat('bay_name', 159, z1, 0, 1, 0.01); k.flat('bay_name', x0, 74, -cpH, 1, 0.01); for (let i = 0; i < 3; i++) for (const z of [62, 86]) k.flat('vab_roof', x0 + 12 + i * 24, z, 0, 1, 0.01);
};
// The rocket on its pad. The films take these things away and draw their own
const cpRocket = (k: PlaceTools): void => {
  const [x, z] = CAPE.pad, [tx, tz] = CAPE.tower, [ax, az, ay, aw] = CAPE.arm; k.flat('pad_ring', x, z, 0, 1, 0.01); for (const m of ['rocket_low', 'rocket_mid', 'rocket_top']) k.set(m, x, z, 0); k.set('launch_tower', tx, tz, 0); k.flat('tower_arm', ax, az, aw, 1, ay); k.block(x - 2.5, z - 2.5, x + 2.5, z + 2.5, 1); k.block(tx - 2, tz - 2, tx + 2, tz + 2, 1);
  for (let i = 0; i < 4; i++) { const a = cpH / 2 + i * cpH; k.set('pad_clamp', x + Math.sin(a) * 4.1, z + Math.cos(a) * 4.1, a); } k.set('crew_lift', tx, 113.1, 0); k.flat('lift_mark', tx, 115.7, 0, 1, 0.01); k.flat('cape_rail', x, 102.6, 0, 1, 0.012);
};
// Tanks with frost behind a wall, and the bridge with the pipes to the tower. Closed all around
const cpFarm = (k: PlaceTools): void => {
  k.block(150, 98, 186, 126, 2); for (let z = 100; z < 126; z += 4) { k.set('cape_bund', 149.5, z, cpH); k.set('cape_bund', 186, z, cpH); } for (let x = 152; x < 186; x += 4) k.set('cape_bund', x, 125.6, 0); k.set('cape_bund', 178, 98.4, 0); k.set('cape_bund', 182, 98.4, 0);
  for (const [i, x] of [158, 168.5, 179].entries()) k.set('cape_sphere', x, 105, [0.2, -0.3, -0.7][i]); k.set('cape_cryo', 158, 119, 0); k.set('cape_cryo', 170.5, 119, cpP); k.set('pump_station', 181, 118.6, 0); for (let i = 0; i < 11; i++) k.set('cape_pipes', 141.4 + i * 4, 111.4, 0);
};
// The masts with their lamps: where they stand, where they point to, and how strong. Only the strong ones give light, a picture has room for 14 lamps
const CP_MASTS: [number, number, number, number, number, number][] = [[106.4, 116, 128, 24, 110, 1], [147, 101.4, 128, 30, 110, 1], [118.4, 142.6, 128, 12, 110, 0], [147.4, 122.6, 137, 3, 113, 0], [166, 130, 184, 13, 143, 0.9], [143.4, 156.6, 126, 0, 174, 0.8]];
/** What the rocket has on board already, for what moves at the base. */
export const cpPart = (s: GameState, id: string): number => s.story?.rocket?.parts?.includes(id as RocketPartId) ? 1 : 0;
// red lamps on everything that is high, and they blink
const CP_LAMPS: [number, number, number][] = [[137, 49.2, 110], [105, 20.3, 97], [175, 20.3, 97], [105, 20.3, 51], [175, 20.3, 51], [106.4, 14.8, 116], [147, 14.8, 101.4], [166, 14.8, 130], [143.4, 14.8, 156.6]];
const cpFloods = (R: PlacePen, now: PlaceNow): void => { const n = now.dark, lamp = R.propId.cape_beacon; if (lamp !== undefined) for (const [i, [x, y, z]] of CP_LAMPS.entries()) { const on = (now.time * 0.7 + (i > 0 ? 0.5 : 0)) % 1 < 0.4; R.prop(lamp, x, y, z, 0, 1, i ? 1 : 1.7, 1, 0, on ? 1.3 : 0.5, on ? 1.3 : 0.5, on ? 1.3 : 0.5, on ? 1.6 + n * 2.4 : 0.12); }
  // the rocket has its oxygen: cold breath comes out of its side, as on every launch site
  if (now.part('oxygen') > 0) for (const [y, a, q] of [[8.8, -2.2, 1], [19.6, 0.9, 0.7], [27.4, -1.2, 0.5]]) if (Math.random() < now.dt * 20 * (0.6 + 0.4 * Math.sin(now.time * 0.7 + y))) now.steam?.(CAPE.pad[0] + Math.sin(a) * 1.9, y, CAPE.pad[1] + Math.cos(a) * 1.9, Math.sin(a), Math.cos(a), 0.34 * q + 0.1, 1 - 0.76 * n);
  if (n < 0.02) return; for (const [x, z, tx, ty, tz, k] of CP_MASTS) { if (!k) continue; const d = vNorm([tx - x, ty - 14, tz - z]), a = x + d[0] * 0.9, b = z + d[2] * 0.9, q = n * k; R.light(a, 14, b, 64, 5 * q, 4.7 * q, 4 * q, d[0], d[1], d[2], 0.8, 0.94); R.beam([a, 14, b], d, 26, 9, [0.05 * q, 0.047 * q, 0.04 * q]); } };
// Where a night is survived, and the mission that takes the place: fight = it still belongs to the raiders, with their gun at the gate and the charges under the rocket
export function capePlace(seed: number, fight = false): PlaceDef {
  void seed; return {
    name: 'Cape Vesta', roadsX: [172], roadsZ: [], hq: 'control_room', sides: [0, 1, 2],
    build(k) {
      k.paint(0, 160, 100, 186, 'dirt'); k.paint(70, 148, 104, 256, 'dirt'); k.paint(CP_QUAY, 98, 150, 148, 'paved'); k.paint(123.5, 144, 132.5, 168, 'road'); k.paint(149, 126, 166, 160, 'road'); k.paint(166, 126, 200, 160, 'paved'); k.paint(150, 98, 186, 126, 'paved'); cpSea(k); plDashes(k, [172], [], x => x > 106);
      cpHall(k); cpRocket(k); cpFarm(k); k.flat('cape_lz', CAPE.booster[0], CAPE.booster[1], 0, 1, 0.01); k.set('cape_booster', CAPE.booster[0], CAPE.booster[1], 0.35); k.set('ship', CAPE.ship[0], CAPE.ship[1], 0.12);
      // containers close what the sea, the hall and the tanks leave open
      plShut(k, ['container_b', 'container_a'], 103.6, 146.4, true, 2, 6.2, 0, cpH); k.block(CP_QUAY, 145, 117, 148, 1); plShut(k, ['container_c', 'container_b'], 138, 146.4, true, 2, 6.2, 0, cpH); k.block(138, 145, 151, 148, 1);
      // the yard
      k.set('cape_plant', 110.4, 138.4, 0); k.set('cape_dish', 109.4, 104.6, -0.8); for (const [x, z, tx, , tz] of CP_MASTS) k.set('flood_mast', x, z, plYaw(x, z, tx, tz));
      // the outer fence with its gate. It has holes, that is where they come in
      k.set('cape_gate', 128, 160.5, 0); for (const [x0, x1, z0, z1] of [[122, 123, 160, 161], [133, 134, 160, 161], [119, 122, 159, 162], [134, 140, 159, 160]]) k.block(x0, z0, x1, z1, 2); plLine(k, 'cape_fence', 98.5, 160.5, true, 5, 4, 0, true); plLine(k, 'cape_fence', 140, 160.5, true, 15, 4, 5, true); plLine(k, 'cape_fence', 200.5, 98, false, 15, 4, 5, true);
      // the beach and the way to the gate: rocks, wrecks and blocks to hide behind
      k.set('cape_boat', 91.6, 164.4, 1.9); plStand(k, [['cape_rock_a', 97.5, 157, 0.4], ['cape_rock_b', 99.6, 155.6, 1.4], ['cape_rock_a', 101, 167.6, 2.2], ['cape_rock_b', 103, 168.8, 0.3], ['cape_rock_a', 98.6, 175, 1.1], ['cape_rock_b', 95.6, 179, 2], ['cape_rock_a', 92.6, 151, 0.9], ['cape_rock_b', 95.6, 151.4, 2.9], ['car_wreck', 109.6, 170, 1.9], ['block_army', 113, 165.4, cpH], ['block_army', 118.4, 167.6, cpH], ['cape_rock_a', 107, 163.6, 0.2], ['block_army', 122.6, 171.4, 0.2], ['car_wreck', 134.6, 173.4, 1.2], ['raider_truck', 146, 167.4, 1.5], ['barrier', 124.6, 165.6, 0], ['sandbags', 137, 162.6, 0]], true);
      if (fight) k.set('mg_nest', 131.4, 163, plYaw(131.4, 163, 104, 168));
      plStrew(k, 240, ['pine', 'pine', 'tree_b', 'bush', 'bush', 'pine', 'cape_rock_a'], 50, 121, (x, z) => (z > 181 || x > 205) && x > cpCoast(z) + 9); plStrew(k, 60, ['cape_rock_a', 'cape_rock_b', 'bush'], 40, 121, (x, z) => z > 150 && x < cpCoast(z) + 14 && x > cpCoast(z) + 2.5 && Math.hypot(x - 95, z - 165) > 7); plStrew(k, 26, ['rubble', 'tyres', 'crates', 'drum', 'bush'], 34, 70, (x, z) => z > 163 && z < 182 && Math.abs(z - 172) > 5 && x > 100); plLeaves(k, 40, (x, z) => z > 176);
    },
    base(add) { plFront(add, 117, 146, 21, true, 9, [15, 16, 17], 0.65); plFront(add, 149, 126, 19, false, 8, [13, 14, 15], 0.65); add('tower', 119, 142, 0, 0.7); add('tower', 145, 141, 0, 0.7); add('lamp', 123, 143, 0, 0.8); add('lamp', 146, 131, 0, 0.8); add('lamp', 134, 143, 0, 0.8); add('gen', 117, 131, 0, 0.8); for (const x of [120, 121, 122]) add('spikes', x, 148, 0, 0.7); for (const z of [128, 129, 130]) add('spikes', 151, z, 0, 0.7); add('drum', 134, 150); },
    live: cpFloods, start: fight ? [CAPE.beach[0], CAPE.beach[1], plYaw(CAPE.beach[0], CAPE.beach[1], 128, 145)] : [128, 139, cpP], marks: { arrive: [128, 138], view: [130, 125] /* the foot of the rocket and the yard before it */, exit: [95, 165], gate: [128, 160], nest: [131.4, 163], pad: [128, 117], scaffold: [131.8, 114.6] /* where the rocket's crew hammers by day */, lift: [CAPE.lift[0], CAPE.lift[1]], control: [128, 133.4], charge1: [122.4, 110.6], charge2: [128.4, 103.9], charge3: [129.4, 116], _c1: [123.7, 110.8], _c2: [128.3, 105.4], _c3: [129, 114.7], ship: [104.6, 126], wake1: [190, 168], wake2: [112, 180], wake3: [168, 178], wake4: [192, 122] },
    idle: fight ? [[166, 172, 5], [146, 184, 4]] : [],
    foes: [[132.8, 162.8], [126.6, 158.4], [122.6, 157.4], [136, 157], [130, 155], [118, 150.6], [122, 141], [134.6, 141], [128, 138.4], [141, 151], [144.6, 137], [120.6, 116.6], [134.4, 117], [121.6, 103], [134.6, 103.6], [128, 133.6], [121.6, 128], [134.6, 128.6], [125.6, 122.4], [131, 122.6], [206, 171], [208.4, 173], [211, 171.4], [213.4, 173.2]],   /* the last four come along the road */
    squads: [{ n: 5, post: 'mg', when: 'now' }, { n: 6, when: 'near' }, { n: 4, when: 'near' }, { n: 5, post: 'leader', when: 'near' }, { n: 4, when: 'late' }],
  };
}

// The crane of the hall. It drives as long as somebody holds the button: over to the nose cone, the hook down, and up with the cone. T = where the cone stands, P = where the bridge waits, C = where one stands at the switch box
const cpCrane = (T: [number, number], P: [number, number], C: [number, number]) => { let u = -1; return (R: PlacePen, now: PlaceNow): void => {
  const go = now.part('crane'), was = u; u = u < 0 ? go : ease(u, go, 2.2, now.dt); const moves = Math.abs(u - was) > now.dt * 0.004 && was >= 0, on = now.part('switch') >= 1, x = lerp(P[0], T[0], smooth(0, 0.42, u)), z = lerp(P[1] + 6, T[1], smooth(0.26, 0.46, u)), hook = 13.2 - 3.78 * smooth(0.46, 0.64, u) + 5 * smooth(0.7, 1, u), sway = moves ? Math.sin(now.time * 2.1) * 0.05 : 0;
  const put = (m: string, a: number, y: number, b: number, sin = 0, cos = 1): void => { const n = R.propId[m]; if (n !== undefined) R.prop(n, a, y, b, sin, cos); };
  put('bay_bridge', x, 0, P[1]); put('bay_trolley', x, 0, z); put('bay_hook', x + sway, hook, z); for (let y = hook + 1; y < 16.4; y++) put('bay_rope', x + sway * 0.6, y, z); put('bay_nose', T[0] + (u > 0.7 ? sway : 0), 1.02 + 5 * smooth(0.7, 1, u), T[1]);
  if (!on) return; put('bay_fuses', C[0], 0, C[1] - 1.3); R.light(x, 14.4, P[1] - 6, 21, 2.3, 2.1, 1.6, 0, -1, 0, 0.5, 0.85); R.light(x, 14.4, P[1] + 8, 21, 2.3, 2.1, 1.6, 0, -1, 0, 0.5, 0.85); if (moves) { const a = now.time * 5; R.light(x + 2, 13.4, z, 15, 3.4, 1.7, 0.3, Math.sin(a), -0.25, Math.cos(a), 0.4, 0.8); R.beam([x + 2, 13.4, z], vNorm([Math.sin(a), -0.25, Math.cos(a)]), 9, 3, [0.09, 0.045, 0.008]); }
}; };
// ---------- The assembly hall from the far side: the gate to the pad is shut, so a truck has to drive all around it. North of it lies the base with the rocket, everything as on the launch site, only turned around ----------
const cpRow = (h: HlKit, m: string, x: number, z: number, alongX: boolean, n: number, step: number, yaw: number): void => { for (let i = 0; i < n; i++) h.set(m, alongX ? x + (i + 0.5) * step : x, alongX ? z : z + (i + 0.5) * step, yaw); };
// offices in pieces of 4 m: # wall, w window, d door. The joints are closed for whoever looks for a way
const cpOffice = (h: HlKit, x: number, z: number, alongX: boolean, what: string): void => { [...what].forEach((c, i) => { const a = alongX ? x + 2 + i * 4 : x, b = alongX ? z : z + 2 + i * 4; h.set(c === 'd' ? 'bay_office_d' : c === 'w' ? 'bay_office_w' : 'bay_office', a, b, alongX ? 0 : cpH); for (const e of [-2, 2]) h.shut(alongX ? a + e : a, alongX ? b : b + e); }); };
// what can be searched: where one stands, where the tool chest stands and how it is turned
const CP_CHESTS: [number, number, number, number, number][] = [[95.5, 125.5, 95.2, 126.9, cpP], [117.5, 124.5, 117.2, 126, cpP], [127.5, 102.5, 127.8, 101, 0], [134.5, 121.5, 134.4, 123, cpP], [149.5, 99.5, 149.4, 98, 0], [157.5, 113.5, 157.8, 112, 0], [160.5, 125.5, 161.9, 125.6, -cpH], [95.5, 135.5, 94, 135.4, cpH], [129.5, 137.5, 129.9, 139, cpP], [161.5, 137.5, 163, 137.4, -cpH]];
export function cpBay(r: () => number): HlPlan {
  void r; const X0 = 92.5, X1 = 164.5, Z0 = 92.5, Z1 = 140.5, ZA = 128.5; return {
    name: 'Assembly hall', live: m => cpCrane(m._guidance, m.park, m.crane), road: 172, cross: [], start: [112.5, 160, cpP], yard: [0, 0, 256, 256], dark: true, wild: true,
    marks: { exit: [113.5, 162.8], crane: [113.5, 110.5], part: [104.5, 106.5], _guidance: [104.5, 103.5], park: [130.5, 110.5], wake1: [160.5, 95.5], wake2: [94.5, 94.5], wake3: [112.5, 147.5], wake4: [152.5, 146.5], wake5: [87.5, 120.5] },
    boxes: CP_CHESTS.map(([x, z]) => [x, z] as [number, number]),
    idle: [[109, 97.5, 4], [100.5, 108.5, 4], [112.5, 118.5, 5], [117.5, 105.5, 4], [128.5, 108.5, 5], [133.5, 108.5, 4], [134.5, 126, 4], [145.5, 98.5, 4], [147, 118.5, 5], [153, 115.5, 4], [159.5, 119.5, 4], [153.5, 99.5, 3], [103.5, 125.5, 4], [124.5, 125.5, 4], [98.5, 134.5, 4], [126.5, 134.5, 4], [140.5, 133.5, 5], [156.5, 134.5, 4], [104.5, 148.5, 3], [150.5, 151.5, 4], [88.5, 145.5, 3]], foes: [],
    build(h) {
      h.paint(70, 60, 166, 166, 'paved'); h.paint(123.5, 160, 132.5, 172, 'road'); h.paint(X0, Z0, X1, Z1, 'road');
      // the hall
      for (let i = 0; i < 9; i++) { const x = X0 + 4 + i * 8; if (i === 5) { h.set('bay_gate', x + 4, Z1); h.set('bay_gate', x + 4, Z0); } if (i === 5 || i === 6) continue; h.set(i === 2 || i === 7 ? 'bay_wall_door' : 'bay_wall', x, Z1); h.set('bay_wall', x, Z0, cpP); } for (let i = 0; i < 6; i++) { const z = Z0 + 4 + i * 8; h.set(i === 3 ? 'bay_wall_door' : 'bay_wall', X0, z, -cpH); h.set('bay_wall', X1, z, cpH); }
      for (const [x0, z0, x1, z1] of [[92, 92, 165, 93], [164, 92, 165, 141], [92, 92, 93, 119], [92, 122, 93, 141], [92, 140, 111, 141], [114, 140, 151, 141], [154, 140, 165, 141]]) h.block(x0, z0, x1, z1, 2); for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) h.flat('bay_roof', X0 + 4 + i * 8, Z0 + 4 + j * 8, 0, 1, 0.01); h.flat('bay_name', 116.5, Z1, 0, 1, 0.01);
      // two floors of offices along the front, with the way for the stages between them, and the crane above everything
      cpOffice(h, X0, ZA, true, '#dww' + 'dd' + 'wwd#'); cpOffice(h, 148.5, ZA, true, 'wd#w'); cpOffice(h, 104.5, ZA, false, '#d#'); cpOffice(h, 120.5, ZA, false, 'wdw'); cpOffice(h, 132.5, ZA, false, 'wdw'); cpOffice(h, 148.5, ZA, false, 'wdw'); for (const x of [96.5, 104.5, 112.5, 120.5, 128.5, 152.5, 160.5]) for (const y of [3.4, 6.55]) h.flat('bay_deck', x, 134.5, 0, 1, y);
      for (let i = 0; i < 9; i++) h.flat('bay_runway', X0 + 4 + i * 8, 127.7, i === 6 ? cpP : 0, 1, 0.01); for (const x of [100, 108, 116, 124, 132, 148, 156, 164]) h.shut(x + 0.5, 127.5); h.flat('bay_banner', 140.5, 128, 0, 1, 12.6); h.flat('bay_banner', 112.5, 93.5, 0, 1, 11);
      // the first stage on its carriage, the way it was left
      for (let z = 96.5; z < 140; z += 8) h.flat('cape_rail', 140.5, z, 0, 1, 0.01); h.set('bay_stage', 140.5, 111.5); h.set('bay_scaffold', 135.7, 104.5, cpH); h.set('bay_scaffold', 135.7, 117, -cpH); h.set('bay_scaffold', 145.4, 109.5, cpH);
      // the nose cone, and the switch of the crane that can lift it
      h.set('bay_table', 104.5, 103.5); h.set('bay_switch', 113.5, 109.2); h.set('bay_scaffold', 99.8, 102.8, cpH); h.flat('lift_mark', 104.5, 106.9, cpP, 1, 0.01);
      // parts in their frames
      for (const [m, x, z, y] of [['bay_tank', 97.2, 97.2, 0], ['bay_tank', 97.2, 113.5, 0.04], ['bay_shell', 123.4, 97, 0], ['bay_shell', 107.8, 122.6, 0.03], ['bay_tank', 121.6, 112.4, cpH], ['bay_tank', 127.2, 113, cpH], ['bay_engine', 119.6, 119, 0.1], ['bay_engine', 123.4, 119.2, 0], ['bay_engine', 127.2, 118.8, 1.5], ['bay_engine', 131, 119.2, 0.05], ['bay_engine', 131.2, 114.8, 3.1], ['bay_shell', 154.6, 121.6, cpP], ['bay_table', 152.4, 109, 0], ['bay_engine', 157, 105.4, 0.4], ['bay_tank', 159.6, 98, 0]] as [string, number, number, number][]) h.set(m, x, z, y);
      for (const z of [104, 108.2, 112.4, 116.6]) h.set('rack_high_' + h.pick(['a', 'b', 'c']), 162.8, z, cpH); for (const [m, x, z, y] of [['cape_screen', 150.6, 93.8, 0], ['cape_console', 148.6, 95.8, cpP], ['cape_console', 150.6, 95.8, cpP], ['cape_console', 152.6, 95.8, cpP], ['gen_broken', 114.6, 94.4, 0.1], ['forklift', 132.4, 98.6, 0.5], ['forklift', 146.4, 124.6, 2.4], ['roll_cage', 118.8, 100.6, 0.3], ['roll_cage', 109.2, 113.8, 1.2], ['roll_cage', 152, 102.6, 0.2], ['pack_table', 111.6, 94.6, 0], ['pack_table', 134.2, 95.2, 0]] as [string, number, number, number][]) h.set(m, x, z, y);
      // the rooms: a store, the way in, the drawing office, and where they put on their white suits
      for (const [m, x, z, y] of [['rack', 95.6, 139.4, cpP], ['rack', 100.2, 139.4, cpP], ['rack_empty', 97.6, 129.8, 0], ['parcels', 102.6, 138.4, 0.4], ['drum', 94, 131.4, 0], ['terminal', 107, 138.6, cpP], ['bench', 117.4, 138.8, cpP], ['table_map', 124.6, 131.6, 0.1], ['cape_console', 123.4, 138.9, cpP], ['cape_console', 126, 138.9, cpP], ['rack', 158, 139.4, cpP], ['rack', 162.4, 130.4, cpP], ['pack_table', 153.6, 130.8, 0], ['roll_cage', 158.6, 131.6, 0.4], ['forklift', 136.4, 137.4, 0.9], ['bay_engine', 145.4, 137.4, 0.3]] as [string, number, number, number][]) h.set(m, x, z, y);
      for (const [, , x, z, y] of CP_CHESTS) h.set('bay_chest', x, z, y); for (const [a, z] of [[104.6, 94.6], [116.4, 108.8], [146.8, 104.2], [156, 126.4], [134.6, 100.6], [99, 118.4]]) hlPile(h, a, z);
      // the yard in front of it
      for (const [m, x, z, y] of [['cape_plant', 80.4, 131, cpH], ['container_a', 156.6, 146.4, cpH], ['container_c', 163, 146.4, cpH], ['container_b', 98, 145.8, cpH + 0.05], ['bay_shell', 143.4, 147.6, 0.06], ['bay_tank', 88.6, 137.6, cpH], ['bay_engine', 122.8, 144.6, 0.3], ['army_truck', 119.4, 162.8, cpH], ['car_wreck', 103.4, 153.4, 0.5], ['van', 146.4, 156, cpH + 0.2], ['car_a', 115.4, 146, 0.1], ['car_c', 118.6, 146.2, 0], ['car_wreck', 136.2, 151.6, 1.2], ['bus', 97.4, 160.4, cpH], ['skip', 84.4, 151, 0], ['forklift', 133.4, 145.4, 2.2], ['barrier', 121, 165.4, 0.2], ['flood_mast', 98.6, 152.6, cpP + 0.2], ['flood_mast', 148.4, 160.6, cpP - 0.2], ['cape_dish', 74, 112, 2.2]] as [string, number, number, number][]) h.set(m, x, z, y);
      h.set('cape_gate', 128, 165.5, cpP); for (const [x0, x1, z0, z1] of [[122, 123, 165, 166], [133, 134, 165, 166], [134, 137, 164, 167], [116, 122, 165, 167]]) h.block(x0, z0, x1, z1, 2); cpRow(h, 'cape_fence', 68, 165.5, true, 12, 4, 0); cpRow(h, 'cape_fence', 138, 165.5, true, 7, 4, 0); for (const z of [96.5, 100.5, 104.5, 112.5, 120.5, 124.5, 132.5, 140.5, 144.5, 156.5, 160.5]) h.set('cape_fence', 66.5, z, cpH);
      // the wall between here and the base. What one sees of it: the rocket and its tower, the round tanks, and far away the stage that came back
      cpRow(h, 'cape_bund', 12.5, Z0, true, 20, 4, 0); h.block(0, 60, 92, 93, 2); const a = 140.5, b = 80.5; for (const m of ['rocket_low', 'rocket_mid', 'rocket_top']) h.set(m, a, b, cpP); h.set('launch_tower', a - 9, b, cpP); h.flat('tower_arm', a - 8.2, b, cpH, 1, 36.2); for (const x of [30, 40.5, 51]) h.set('cape_sphere', a - x, 85.5, cpP - 0.3); h.set('cape_booster', a - 56, b - 33, 0.35 + cpP); h.set('flood_mast', a - 19, b + 8.6, 2.6); h.set('flood_mast', a + 21.6, b - 6, -1.8);
      // the sea, with our ship far out
      for (let z = -44; z < 300; z += 16) for (let x = 174; x < 330; x += 16) h.flat('water', x, z); h.block(166, 0, 256, 256, 2); for (let z = 2; z < 256; z += 4) h.set('quay_edge', 165.5, z); for (let z = 96; z < 200; z += 9) h.set('bollard', 164.4, z > 140 ? z : -9); h.set('ship', a + 58, b - 16, cpP + 0.12);
      for (let x = 12; x < 160; x += 5) h.flat('road_dash', x, 172, cpH); for (let x = 30; x < 160; x += 28) h.put('power_pole', x, 178.6, cpH, { road: true, pad: 0 });
      for (let k = 0; k < 620; k++) { const x = 10 + h.rnd() * 150, z = 94 + h.rnd() * 146; if (Math.abs(z - 172) < 8 || (x > 62 && z < 172)) continue; h.put(h.pick(['pine', 'pine', 'tree_b', 'bush', 'pine', 'cape_rock_a', 'bush', 'stump']), x, z, h.rnd() * 6.283, { pad: 0.2, s: 0.85 + h.rnd() * 0.4 }); }
    },
  };
}

// ---------- The oxygen plant next to the fuel depot: two tanks with frost, and a lorry that has to be filled ----------
export const CP_FILL: Record<string, [number, number]> = { valve: [78.5, 121.5], more: [78.5, 132.5], hose: [84.5, 123.5], cab: [86.5, 133.5], _hose: [78.4, 119.85], _lorry: [83.05, 125.1], look_oxygen: [82, 127], wake4: [66.5, 145.5], wake5: [70.5, 100.5] };
export const cpOxygen = (h: HlKit): void => {
  h.paint(64, 110, 98, 142, 'paved'); h.paint(79, 138, 88, 160, 'road'); h.set('cape_cryo', 74, 118); h.set('cape_cryo', 74, 129); h.set('cape_lorry', 83.05, 129.7); h.set('cape_sphere', 72, 108.4, 0.4); for (const x of [80.4, 84.4, 88.4, 92.4, 96.4]) h.set('cape_pipes', x, 113.4);
  for (const [m, x, z, y] of [['pump_station', 68.6, 137.4, 0], ['cape_plant', 91.4, 137, cpH], ['flood_mast', 88.4, 119, -1], ['flood_mast', 66.4, 125, 1.4], ['block_army', 91.4, 126.6, cpH], ['sandbags', 80.4, 137.4, 0.2], ['container_c', 95.6, 116.5, 0], ['drum', 87.6, 121, 0], ['crate_army', 80.2, 125.4, 0.4]] as [string, number, number, number][]) h.set(m, x, z, y);
  cpRow(h, 'cape_fence', 62.5, 110, false, 3, 4, cpH); cpRow(h, 'cape_fence', 62.5, 130, false, 3, 4, cpH); cpRow(h, 'cape_fence', 62, 142.5, true, 4, 4, 0); cpRow(h, 'cape_fence', 89, 142.5, true, 2, 4, 0); for (const [x, z] of [[70, 123.4], [93.6, 122.4], [86.8, 139.4], [66.6, 113.6]]) hlPile(h, x, z);
};
// the hose, coiled up or coupled, and the cold vapour while it runs
export const cpFill = (m: Record<string, [number, number]>) => (R: PlacePen, now: PlaceNow): void => {
  const [x, z] = m._hose, [a, b] = m._lorry, on = now.part('hose') >= 1 && now.part('off') < 1, flows = now.part('valve') >= 1 && now.part('shut') < 1, w = Math.atan2(a - x, b - z), put = (n: string, u: number, y: number, v: number, yaw: number): void => { const id = R.propId[n]; if (id !== undefined) R.prop(id, u, y, v, Math.sin(yaw), Math.cos(yaw)); };
  if (on) put('cape_hose', x, 0, z, w); else put('cape_coil', x + (a - x) * 0.24, 0, z + 1.5, w); if (!flows) return;
  const fill = now.part('fill'), two = now.part('more') >= 1 ? 1.7 : 1, blow = (u: number, y: number, v: number, dx: number, dz: number, size: number, rate: number): void => { if (Math.random() < now.dt * rate * two) now.steam?.(u, y, v, dx, dz, size); }; blow(a, 3.5, b + 3.7, Math.sin(now.time * 0.6) * 0.6, 0.5, 0.45 * two, 16); blow(a, 1.15, b, Math.sin(now.time) * 0.5, -0.7, 0.2, 9); blow(x, 0.6, z, 0.4, 0.5, 0.18, 7);
  R.light(a, 2.4, b - 0.6, 7, 0.9 - 0.7 * fill, 0.5 + 0.6 * fill, 0.3);   // the lamp at the coupling, from amber to green while the tank fills
};
