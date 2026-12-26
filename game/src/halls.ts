// The four maps that are played by day in first person: the ambush on the road and the three halls with the parts for the ship.
// Everything stands on a grid of whole metres plus a half, so that walls close their cells. Half of all seeds are mirrored from west to east
import { makeRng } from './math.ts';
import type { HallId, PlaceDef, PlaceSquad, PlaceTools } from './types.ts';
import { CP_FILL, cpBay, cpFill, cpOxygen } from './cape.ts';

type HlPoint = [number, number];
export interface HlKit { rnd(): number; shut(x: number, z: number): void; block(x0: number, z0: number, x1: number, z1: number, how: 1 | 2): void; set(m: string, x: number, z: number, yaw?: number, s?: number): void; put(m: string, x: number, z: number, yaw?: number, o?: { road?: boolean; pad?: number; s?: number; zone?: boolean }): boolean; flat(m: string, x: number, z: number, yaw?: number, s?: number, y?: number): void; paint(x0: number, z0: number, x1: number, z1: number, kind: 'road' | 'paved' | 'grass' | 'dirt'): void; pick<T>(a: T[]): T; posts: Set<string> }
export interface HlPlan { name: string; road: number; cross: number[]; start: [number, number, number]; marks: Record<string, HlPoint>; idle: [number, number, number][]; foes: HlPoint[]; boxes?: HlPoint[]; words?: Record<string, string>; squads?: PlaceSquad[]; dark?: boolean; yard: [number, number, number, number]; wild?: boolean; live?(marks: Record<string, HlPoint>): PlaceDef['live']; build(h: HlKit): void }   // yard = x0, z0, x1, z1 where the countryside stays away, wild = there is none, the plan brings its own. live = makes what moves there, it gets the marks as they lie in this place
const HL_Q = Math.PI / 2;

// a straight wall on the grid of 4 m. what: one letter per piece, # wall, w window, d door, . nothing
const hlWall = (h: HlKit, kind: 'hall' | 'cold' | 'wh', x: number, z: number, alongX: boolean, what: string): void => {
  for (let i = 0; i < what.length; i++) {
    const c = what[i], a = alongX ? x + 2 + i * 4 : x, b = alongX ? z : z + 2 + i * 4, yaw = alongX ? 0 : HL_Q; if (c === '.') continue;
    for (const e of [-2, 2]) { const px = alongX ? a + e : a, pz = alongX ? b : b + e, key = px + ',' + pz; if (!h.posts.has(key)) { h.posts.add(key); h.set(kind === 'wh' ? 'wh_post' : 'hall_post', px, pz, 0, kind === 'cold' ? 0.69 : 1); } }   // a post at every joint, it also closes the cell there
    if (c === 'd' || c === 'k') h.set(kind + (c === 'k' ? '_dock' : '_door'), a, b, yaw); else h.set(kind + (c === 'w' ? '_window' : '_wall'), a, b, yaw);
  }
};
const hlRoof = (h: HlKit, m: string, x: number, z: number, nx: number, nz: number): void => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h.flat(m, x + 4 + i * 8, z + 4 + j * 8); };
// a row of things side by side from a to b, the joints between them are closed. Each thing: model, how long it is along the row, turned by
const hlRow = (h: HlKit, alongX: boolean, a: number, b: number, at: number, things: [string, number, number][], hole = 0.12): void => {
  let p = a, last = false; for (let n = 0; n < 40; n++) { const fit = things.filter(t => p + t[1] <= b + 0.01); if (!fit.length) return; const [m, l, turn] = h.pick(fit); const full = h.rnd() >= hole; if (full && last) for (const q of [p - 0.7, p + 0.55]) h.shut(alongX ? q : at, alongX ? at : q); last = full; if (full) { const q = p + l / 2; h.set(m, alongX ? q : at, alongX ? at : q, (alongX ? 0 : HL_Q) + turn); } p += l + 0.12; }
};
// a fence or hedge with holes. gaps: middle and width
const hlFence = (h: HlKit, m: string, alongX: boolean, a: number, b: number, at: number, gaps: HlPoint[]): void => { for (let p = a + 1; p < b; p += 2) if (!gaps.some(([q, w]) => Math.abs(q - p) < w / 2 + 1)) h.set(m, alongX ? p : at, alongX ? at : p, alongX ? 0 : HL_Q); };
export const hlPile = (h: HlKit, x: number, z: number): void => { const n = 1 + Math.floor(h.rnd() * 3); for (let i = 0; i < n; i++) h.put(h.pick(['crates', 'crate_army', 'w_crate', 'pallet', 'tyres_pile', 'drum']), x + (h.rnd() - 0.5) * 2.2, z + (h.rnd() - 0.5) * 2.2, h.rnd() * 0.6 - 0.3, { zone: true, pad: 0.9, road: true }); };

// roads with everything along them, houses, woods and fields, all of it outside of the yard
const hlCountry = (h: HlKit, p: HlPlan, far: (x: number, z: number, r: number) => boolean): void => {
  const [x0, z0, x1, z1] = p.yard, out = (x: number, z: number, m: number): boolean => (x < x0 - m || x > x1 + m || z < z0 - m || z > z1 + m) && far(x, z, m);
  const homes = ['house_a', 'house_b', 'house_c', 'house_d', 'terrace', 'ruin_a', 'garage_hall', 'house_a', 'ruin_b', 'hill_farm'], cars = ['car_a', 'car_b', 'car_c', 'car_wreck', 'van', 'tractor', 'car_wreck'];
  for (const side of [1, -1]) for (let x = 20; x < 238; x += 17 + h.rnd() * 16) { const z = p.road + side * (12.5 + h.rnd() * 4); if (out(x, z, 9)) h.put(h.pick(homes), x, z, side > 0 ? Math.PI : 0, { pad: 0.8 }); }
  for (const r of p.cross) for (const side of [1, -1]) for (let z = 20; z < 238; z += 19 + h.rnd() * 18) { const x = r + side * (12.5 + h.rnd() * 4); if (out(x, z, 9)) h.put(h.pick(homes), x, z, side > 0 ? -HL_Q : HL_Q, { pad: 0.8 }); }
  for (const [m, x, z] of [['silo', 74, 86], ['water_tower', 186, 80], ['hill_farm', 60, 180], ['timber_yard', 190, 186]] as [string, number, number][]) if (out(x, z, 9)) h.put(m, x + h.rnd() * 6, z + h.rnd() * 6, HL_Q * Math.floor(h.rnd() * 4), { pad: 1 });
  for (let k = 0; k < 16; k++) { const x = 20 + h.rnd() * 216; if (out(x, p.road, 4)) h.put(h.pick(cars), x, p.road + (h.rnd() < 0.5 ? -1 : 1) * (2.4 + h.rnd() * 1.4), HL_Q + (h.rnd() < 0.5 ? Math.PI : 0) + (h.rnd() - 0.5) * 0.4, { road: true, pad: 0.4 }); }
  for (let x = 16; x < 242; x += 24) { if (far(x, p.road - 5.6, 3)) h.put('power_pole', x, p.road - 6.9, HL_Q, { road: true, pad: 0 }); if (x > 60 && x < 200 && far(x + 12, p.road + 5.6, 3)) h.put('street_lamp', x + 12, p.road + 5.6, Math.PI, { road: true, pad: 0 }); }
  for (let k = 0; k < 760; k++) { const x = 14 + h.rnd() * 228, z = 14 + h.rnd() * 228, wood = Math.sin(x * 0.045 + 1.3) + Math.cos(z * 0.05); if (wood < -0.2 && h.rnd() < 0.55) continue; if (out(x, z, 3)) h.put(h.pick(['tree_a', 'tree_b', 'tree_c', 'pine', 'pine', 'tree_a', 'bush', 'stump', 'haystack']), x, z, h.rnd() * 6.28, { pad: 0.2, s: 0.85 + h.rnd() * 0.4 }); }
  for (let k = 0; k < 60; k++) { const along = h.rnd() < 0.5, x = Math.round(20 + h.rnd() * 216), z = Math.round(20 + h.rnd() * 216), m = h.pick(['hedge', 'fence_wood', 'wall_brick', 'hedge']); for (let i = 0; i < 3 + h.rnd() * 4; i++) { const a = along ? x + i * 2 : x + 0.5, b = along ? z + 0.5 : z + i * 2; if (out(a, b, 3)) h.put(m, a, b, along ? 0 : HL_Q, { pad: 0 }); } }
  for (let x = 12; x < 246; x += 5) if (!p.cross.some(q => Math.abs(q - x) < 7)) h.flat('road_dash', x, p.road, HL_Q);
  for (const r of p.cross) for (let z = 12; z < 246; z += 5) if (Math.abs(p.road - z) > 7) h.flat('road_dash', r, z, 0);
};

// ---------- the road ----------
const hlRoad = (): HlPlan => ({
  name: 'Country road', road: 128, cross: [], start: [103.5, 132.6, HL_Q], yard: [90, 98, 164, 160], marks: { exit: [100.5, 133.6], light1: [106, 124], light2: [134, 121], wake1: [160, 104], wake2: [160, 152], wake3: [120, 94] },
  boxes: [[131.5, 121.5], [138.5, 128.5], [145.5, 134.5]],
  idle: [[155.5, 107.5, 5], [153.5, 154.5, 5], [159.5, 130.5, 5]],
  foes: [[136.5, 121.5], [136.5, 132.5], [131.5, 138.5], [130.5, 117.5], [135.5, 126.5], [134.5, 142.5], [118.5, 108.5], [125.5, 105.5], [132.5, 109.5], [117.5, 148.5], [124.5, 151.5], [133.5, 149.5]],
  build(h) {
    h.set('army_truck', 97, 129.6, HL_Q); h.set('army_truck', 100.5, 124.2, HL_Q + 0.22); h.set('crate_army', 101.4, 135.6, 0.2); h.set('crate_army', 102.8, 136, 1.4);
    // the barricade, one gap north of the middle and one south of it, the fields on both sides are open
    h.set('raider_van', 133.5, 124.2, 0.15); h.set('car_wreck', 134.2, 129.9, 0.25); h.set('raider_truck', 141.5, 125.6, HL_Q + 0.5); h.set('car_wreck', 133.6, 135.8, -0.3); h.set('barrier', 131, 127.3, HL_Q); h.set('sandbags', 133.5, 132.8, HL_Q); h.set('tank_trap', 130.2, 124.4, 0.4); h.set('tank_trap', 130.4, 131.6, 1); h.set('raider_van', 142.5, 133, 1.9); h.set('firebarrel', 139.5, 130, 0);
    // cover on the road between both sides
    h.set('car_wreck', 111.5, 130.6, HL_Q + 0.35); h.set('car_b', 113.2, 124.8, HL_Q - 0.5); h.set('van', 121.6, 126.2, HL_Q + 0.9); h.set('car_c', 122.8, 133.4, 0.5); h.set('tyres_pile', 117.6, 128, 0.4); h.set('suitcase', 115, 127, 1); h.set('barrier', 107.6, 128.2, HL_Q);
    // walls, hedges and sheds left and right
    for (const x of [109, 111, 113, 119, 121, 127, 129]) h.set('wall_brick', x, 120.5, 0); for (const x of [107, 109, 115, 117, 119, 125, 127]) h.set('hedge', x, 137.5, 0);
    for (const z of [108, 110, 112]) h.set('wall_brick', 116.5, z, HL_Q); for (const z of [145, 147, 149]) h.set('hedge', 115.5, z, HL_Q); for (const z of [106, 108]) h.set('hedge', 123.5, z, HL_Q); for (const z of [150, 152]) h.set('wall_brick', 122.5, z, HL_Q);
    h.set('shed', 128.5, 110.5, HL_Q); h.set('shed', 130.5, 151.5, -HL_Q); h.set('haystack', 109.5, 111, 0.3); h.set('haystack', 110, 145.5, 0.9); h.set('tractor', 123.5, 113.6, 2.2); h.set('skip', 126.5, 144.5, HL_Q + 0.2); h.set('ruin_b', 146.5, 113.5, 0); h.set('sandbags', 130.5, 116.4, HL_Q); h.set('sandbags', 129.5, 138.5, HL_Q); h.set('sandbags', 131.5, 142.5, HL_Q); h.set('sandbags', 130.5, 107.5, HL_Q); h.set('sandbags', 131, 148.6, HL_Q);
    for (let k = 0; k < 26; k++) h.put(h.pick(['stump', 'bush', 'bush', 'tree_b', 'tree_a', 'pine', 'tyres_pile']), 92 + h.rnd() * 70, h.rnd() < 0.5 ? 100 + h.rnd() * 18 : 140 + h.rnd() * 18, h.rnd() * 6.28, { pad: 1.2, zone: true, s: 0.85 + h.rnd() * 0.3 });
    for (let k = 0; k < 24; k++) h.flat('leaves', 92 + h.rnd() * 70, 100 + h.rnd() * 58, h.rnd() * 6.28, 0.8 + h.rnd() * 0.6);
  },
});

// ---------- the machine hall: 48 x 32 m from 104.5, 100.5 to 152.5, 132.5 ----------
const hlMachines = (): HlPlan => ({
  name: 'Machine hall', road: 152, cross: [82], start: [126.5, 141, Math.PI], yard: [92, 90, 166, 148], marks: { exit: [124.5, 143.5], part: [148.5, 103.5], fuse: [139.4, 114.5], light1: [126.5, 118.5], light2: [146.5, 113.5], wake1: [98, 92], wake2: [160, 98.5], wake3: [165, 142] },
  boxes: [[106.5, 102.5], [131.5, 102.5], [106.5, 118.5], [110.5, 126.5], [122.5, 130.9], [134.5, 130.5], [150.5, 118.5], [150.5, 130.5]],
  idle: [[115, 106.5, 4], [126.5, 110.5, 4], [138.7, 104, 4], [115, 118.5, 5], [127, 122, 3], [138.8, 118.5, 5], [108.5, 126.5, 5], [146.5, 126.5, 4], [144.5, 104, 5], [149.5, 108.8, 6], [150, 114, 5], [98.5, 110.5, 4], [159, 120, 4], [140, 95, 4]], foes: [],
  build(h) {
    h.paint(94, 92, 164, 147, 'paved'); h.paint(104, 100, 153, 133, 'paved'); for (const [a, b] of [[122, 134], [140, 147]]) h.paint(a, b, a + 9, 148, 'road');
    hlWall(h, 'hall', 104.5, 132.5, true, 'w#w#wdw#w#w#'); hlWall(h, 'hall', 104.5, 100.5, true, '#w#w#w#wd###'); hlWall(h, 'hall', 104.5, 100.5, false, 'w#d#w#w#'); hlWall(h, 'hall', 152.5, 100.5, false, '####w#dw');
    hlWall(h, 'hall', 140.5, 100.5, false, '##d#'); hlWall(h, 'hall', 140.5, 116.5, true, '#d#');           // the store
    hlWall(h, 'hall', 104.5, 120.5, true, 'd#'); hlWall(h, 'hall', 112.5, 120.5, false, '#d#');             // the office
    hlRoof(h, 'hall_roof', 104.5, 100.5, 6, 4); for (const x of [112.5, 120.5, 128.5, 136.5]) for (const z of [108.5, 116.5, 124.5]) if (x > 113 || z < 120) h.set('hall_post', x, z);
    const slim: [string, number, number][] = [['rack', 4, 0], ['rack', 4, 0], ['rack_empty', 4, 0], ['machine_a', 2.6, 0], ['machine_a', 2.6, Math.PI]], big: [string, number, number][] = [['machine_b', 2, 0], ['machine_b', 2, Math.PI], ['machine_a', 2.6, 0], ['engine_block', 4.2, HL_Q], ['machine_a', 2.6, Math.PI]];
    for (const [z, t] of [[104.5, big], [108.5, slim], [112.5, big], [116.5, slim], [120.5, big], [124.5, slim], [128.6, big]] as [number, [string, number, number][]][]) {
      if (z < 118) hlRow(h, true, 108, 112.1, z, t, 0.1); hlRow(h, true, 117, 120.1, z, t); hlRow(h, true, 120.9, 125.1, z, t); hlRow(h, true, 129, 136.1, z, t);
      if (z > 118) hlRow(h, true, z > 124.6 ? 141.2 : 142.6, 148.9, z, t, 0.2);
    }
    h.set('rack', 148.7, 106.5); h.set('rack', 146.7, 111.4); h.set('crates', 151.2, 101.8, 0.2); h.set('crates', 141.9, 101.9, 0.1); h.set('crate_army', 151.2, 115.2, 0.1); h.set('drum', 141.8, 115.2); h.flat('wall_switch', 140.3, 114.5, -HL_Q);
    h.set('rack_empty', 106.6, 131.2); h.set('table_map', 109.6, 123.6, 0.1); h.set('crates', 105.9, 128.4, 0.3); h.set('w_crate', 111.2, 131.3, 0.2);
    for (const [x, z] of [[106, 102], [106, 118], [138, 130.6], [122, 131], [131, 131], [151, 119], [151, 131]]) hlPile(h, x, z);
    // the yard
    h.set('army_truck', 120.5, 143.4, HL_Q); h.set('army_truck', 133.2, 143.4, HL_Q + 0.12);
    const box = ['container_a', 'container_b', 'container_c', 'container_a', 'container_open']; for (const [x, z, y] of [[157.4, 103, 0], [160.4, 103.4, 0], [158.5, 112, HL_Q], [160.5, 127, 0], [157.6, 135, HL_Q], [98.6, 103, 0], [96.5, 119, 0], [99.8, 119.5, 0], [100, 131, HL_Q], [110, 95.2, HL_Q], [122, 94.6, HL_Q], [131, 95.6, HL_Q], [148, 94.8, HL_Q]]) if (h.rnd() < 0.86) h.set(h.pick(box), x, z, y + (h.rnd() < 0.5 ? Math.PI : 0));
    h.set('crane', 146, 141); h.set('pipes', 108, 138.2); h.set('engine_block', 103, 139.6, 0.2); h.set('skip', 114, 135.4); h.set('tyres_pile', 140, 135.3); h.set('drum', 136.2, 134.4); h.set('drum', 137.2, 134.6, 1);
    hlFence(h, 'fence_iron', true, 93, 165, 147.5, [[127, 20], [103, 6], [156, 8]]); hlFence(h, 'fence_iron', false, 91, 147, 93.5, [[110, 8], [133, 6]]); hlFence(h, 'fence_iron', false, 91, 147, 164.5, [[118, 8], [141, 6]]); hlFence(h, 'fence_iron', true, 93, 165, 90.5, [[104, 8], [139, 8]]);
    for (let k = 0; k < 16; k++) hlPile(h, 95 + h.rnd() * 68, h.rnd() < 0.5 ? 92 + h.rnd() * 7 : 134 + h.rnd() * 9);
  },
});

// ---------- the fuel depot, a fence from 98, 98 to 158, 150 ----------
const hlDepot = (): HlPlan => ({
  name: 'Fuel depot', road: 160, cross: [184], start: [128, 154, Math.PI], yard: [60, 92, 164, 156], live: m => cpFill(m), marks: { exit: [128, 156.5], pump: [128.5, 130.4], part: [130.6, 127.4], valve1: [121.9, 116.8], valve2: [134.1, 116.8], _valve1: [120.6, 116.8], _valve2: [135.4, 116.8], light1: [126.3, 131], light2: [128, 141], wake1: [96, 90], wake2: [162, 92], wake3: [90, 146], ...CP_FILL },
  boxes: [[104.5, 120.5], [152.5, 132.5], [121.5, 105.5], [135.5, 143.5], [121.5, 145.5], [126.5, 126.5]],
  idle: [[128, 116, 5], [126.5, 122, 4], [110, 104, 5], [146, 104, 5], [103, 126, 5], [153, 126, 5], [119, 111, 5], [137.5, 112, 5], [118, 126, 4], [139.5, 127, 5], [129.5, 126.2, 3], [128, 102, 6], [92, 118, 4], [164, 112, 4], [69.5, 133.5, 3], [91.5, 109.5, 3]],
  foes: [[101.5, 141.5], [154.5, 139.5], [103.5, 101.5], [152.5, 101.5]],
  build(h) {
    cpOxygen(h);
    h.paint(98, 98, 158, 150, 'dirt'); h.paint(122, 134, 134, 156, 'road'); h.paint(102, 118, 154, 135, 'paved');
    hlWall(h, 'hall', 124.5, 132.5, true, 'dw'); hlWall(h, 'hall', 124.5, 124.5, true, 'wd'); hlWall(h, 'hall', 124.5, 124.5, false, 'dw'); hlWall(h, 'hall', 132.5, 124.5, false, 'wd'); hlRoof(h, 'hall_roof', 124.5, 124.5, 1, 1);
    h.flat('valve_stand', 120.6, 116.8); h.flat('valve_stand', 135.4, 116.8); h.set('pump_station', 128.5, 128.7, 0); h.set('drum', 125.6, 129.2); h.set('crates', 131.5, 125.6, 0.1);
    for (const [x, z] of [[110, 113], [146, 113], [110, 139], [146, 139]]) h.set('tank_fuel', x, z, HL_Q * Math.floor(h.rnd() * 4));
    // the pipes run from the tanks to the pump house and leave a way through at both ends
    for (const x of [116.6, 139.4]) for (const z of [113, 139]) h.set('pipes', x, z, 0); for (const x of [120.6, 135.4]) for (const z of [114.8, 118.8, 137.2]) h.set('pipes', x, z, HL_Q);
    h.set('shed', 102, 120, HL_Q); h.set('shed', 155, 132.5, -HL_Q); h.set('shed', 121, 103, 0); h.set('shed', 135.5, 146, Math.PI); h.set('container_b', 104, 130.5, 0); h.set('container_a', 151, 119, HL_Q); h.set('container_c', 138, 103.5, HL_Q); h.set('van', 119, 144.5, 0.2); h.set('car_wreck', 142, 126.4, 1.1); h.set('water_tower', 116, 120.5, 0);
    for (const [x, z] of [[101, 122], [106, 122], [116, 132], [141, 133], [150, 123], [130, 112], [114, 104], [142, 103], [106, 146], [148, 146], [113, 126], [147, 129], [124, 109], [133, 108], [120, 148], [103, 146], [152, 146], [102, 110], [154, 107]]) hlPile(h, x, z);
    for (const [x, y] of [[126, 0], [130, 0]]) { h.set('sandbags', x === 126 ? 124.4 : 131.6, 141.5, y); } h.set('barrier', 121.4, 151.6, 0.3); h.set('sandbags', 123, 121, 0); h.set('sandbags', 134.5, 121.6, 0.2);
    hlFence(h, 'fence_iron', true, 98, 158, 149.5, [[128, 8], [107, 5], [149, 5]]); hlFence(h, 'fence_iron', true, 98, 158, 98.5, [[128, 7], [105, 5], [151, 5]]); hlFence(h, 'fence_iron', false, 98, 150, 98.5, [[126, 7], [106, 4], [142, 5]]); hlFence(h, 'fence_iron', false, 98, 150, 157.5, [[126, 7], [108, 5], [140, 5]]);
    h.set('army_truck', 119.6, 156, HL_Q); h.set('army_truck', 136.4, 156.2, HL_Q - 0.1);
    for (const [x, z] of [[99.6, 116], [156.4, 116], [118, 99.8], [140, 148.2]]) h.set('street_lamp', x, z, Math.atan2(128 - x, 124 - z));
    for (let k = 0; k < 12; k++) h.put(h.pick(['stump', 'bush', 'tyres_pile', 'bush']), 100 + h.rnd() * 56, 100 + h.rnd() * 48, h.rnd() * 6.28, { pad: 1.1, zone: true });
  },
});

// ---------- the cold store: 40 x 32 m from 108.5, 100.5 to 148.5, 132.5 ----------
// In the south a chamber on each side of the entry, then a corridor from west to east, north of it three chambers. The last one lies behind a small lock in the north east
const hlCold = (): HlPlan => ({
  name: 'Cold store', road: 152, cross: [76], start: [126.5, 141, Math.PI], yard: [92, 92, 164, 148], dark: true, marks: { exit: [124.5, 143.5], part: [142.5, 102.7], light1: [126.5, 129], light2: [144.5, 118.5], wake1: [98, 94], wake2: [160, 94], wake3: [163, 138] },
  idle: [[114.5, 126.4, 4], [110.6, 123, 3], [139.5, 126.4, 5], [146, 123, 4], [114, 118.5, 3], [137.5, 118.5, 4], [114.5, 110.5, 5], [114.5, 102.8, 4], [128.5, 102.8, 5], [128.5, 110.5, 5], [142, 113, 4], [146.2, 106.4, 6], [139, 104.5, 4], [102, 118.5, 4], [156, 112, 4]], foes: [],
  build(h) {
    h.paint(100, 94, 157, 148, 'paved'); h.paint(120, 134, 134, 148, 'road');
    hlWall(h, 'cold', 108.5, 132.5, true, '####d#####'); hlWall(h, 'cold', 108.5, 100.5, true, '##########'); hlWall(h, 'cold', 108.5, 100.5, false, '####d###'); hlWall(h, 'cold', 148.5, 100.5, false, '########');
    hlWall(h, 'cold', 108.5, 120.5, true, '#d##d##d##'); hlWall(h, 'cold', 108.5, 116.5, true, '#d###d#d##'); hlWall(h, 'cold', 120.5, 120.5, false, '#d#'); hlWall(h, 'cold', 132.5, 120.5, false, '#d#');   // the corridor and the entry
    hlWall(h, 'cold', 120.5, 100.5, false, '#d##'); hlWall(h, 'cold', 136.5, 100.5, false, 'd###'); hlWall(h, 'cold', 136.5, 108.5, true, '##d');
    hlRoof(h, 'cold_roof', 108.5, 100.5, 5, 4);
    const meat: [string, number, number][] = [['meat_rail', 4, 0]], ice: [string, number, number][] = [['freezer', 3, 0], ['freezer', 3, Math.PI]], shelf: [string, number, number][] = [['rack', 4, 0], ['rack', 4, 0], ['rack_empty', 4, 0]];
    for (const z of [124.6, 128.6]) hlRow(h, true, 112.4, 116.6, z, meat, 0); hlRow(h, true, 109.6, 117.8, 131.4, ice, 0.2);          // west of the entry
    for (const z of [124.6, 128.6]) hlRow(h, true, 136, 144.4, z, shelf, 0.1); hlRow(h, true, 134, 147.8, 131.4, ice, 0.25);          // east of it
    for (const z of [104.6, 108.4, 112.6]) hlRow(h, true, 111.6, 116.6, z, meat, 0);                                                 // the meat
    for (const z of [104.6, 108.5, 112.6]) hlRow(h, true, 123.6, 132, z, shelf, 0.1);                                               // the shelves
    hlRow(h, false, 109.6, 113, 147.3, ice, 0); h.set('crates', 141.6, 115.2, 0.1);                                                  // the lock
    hlRow(h, true, 139.6, 142.8, 105.6, ice, 0); h.set('freezer', 145.6, 101.6); h.set('crates', 138, 107.2, 0.2);                    // the last chamber
    h.set('crates', 122.2, 130.8, 0.1); h.set('w_crate', 131, 131.1, 0.4); h.set('freezer', 130, 122, Math.PI); h.set('dustbins', 122.4, 122.3, 0.2);
    h.set('army_truck', 120.2, 143.4, HL_Q); h.set('army_truck', 133.2, 143.4, HL_Q - 0.1);
    const box = ['container_a', 'container_b', 'container_c', 'container_open']; for (const [x, z, y] of [[153.5, 103, 0], [156.6, 104, 0], [155, 124, 0], [152.6, 137, HL_Q], [104, 104, 0], [102.5, 128, 0], [106, 138, HL_Q], [118, 96, HL_Q], [139, 95.8, HL_Q]]) if (h.rnd() < 0.85) h.set(h.pick(box), x, z, y);
    h.set('van', 113.5, 136.6, 0.1 + HL_Q); h.set('car_wreck', 142.5, 136.8, 1.2); h.set('gen', 150.6, 116.5, 0); h.set('drum', 150.6, 118.6); h.set('skip', 104.4, 113, HL_Q);
    hlFence(h, 'fence_iron', true, 93, 163, 147.5, [[127, 18], [100, 6], [156, 8]]); hlFence(h, 'fence_iron', false, 93, 147, 93.5, [[118, 8], [137, 6], [101, 5]]); hlFence(h, 'fence_iron', false, 93, 147, 162.5, [[112, 8], [138, 6]]); hlFence(h, 'fence_iron', true, 93, 163, 92.5, [[104, 8], [128, 8], [152, 8]]);
    for (let k = 0; k < 16; k++) hlPile(h, 95 + h.rnd() * 66, h.rnd() < 0.5 ? 94 + h.rnd() * 5 : 134.5 + h.rnd() * 9);
  },
});


// ---------- the mail order warehouse, 96 x 56 m from 80.5, 84.5 to 176.5, 140.5 ----------
// Twelve aisles A to M between thirteen rows of high racks, north and south of a cross aisle. In front of them the packing hall with belts and tables, along the south side the docks
const HL_AISLES = 'abcdefghiklm';
const hlWarehouse = (r: () => number): HlPlan => { const k = 1 + Math.floor(r() * 10), far = r() < 0.6; return {   // k = the aisle where the radio lies, B to L, at the north end or in the middle
  name: 'Mail order warehouse', road: 168, cross: [56], start: [128.5, 151, Math.PI], yard: [74, 76, 184, 161], dark: true,
  marks: { exit: [124.5, 153.5], power: [83.8, 88.2], desk: [83.9, 133.5], part: [95.5 + k * 6, far ? 94.5 : 118.5], battery: [172.6, 87.4], light1: [126.5, 136], light2: [86, 90], wake1: [110.5, 80], wake2: [154.5, 80], wake3: [180, 106.5], wake4: [76.5, 110.5] },
  words: { a: HL_AISLES[k].toUpperCase(), w: far ? 'at the far end' : 'near the packing hall' }, boxes: [[86.5, 102.5], [110.5, 90.5], [134.5, 90.5], [158.5, 90.5], [170.5, 119.5], [165.5, 136.5], [124.5, 132.5], [108.5, 137.5], [96.5, 125.5], [90.5, 130.5]],
  idle: [[95.5, 98.5, 4], [101.5, 114.5, 4], [107.5, 96.5, 3], [113.5, 116.5, 5], [119.5, 100.5, 5], [125.5, 113.5, 4], [131.5, 97.5, 4], [137.5, 117.5, 5], [143.5, 99.5, 4], [149.5, 113.5, 4], [155.5, 96.5, 4], [161.5, 115.5, 4], [86.5, 105.5, 5], [171.5, 101.5, 5], [172.5, 91.5, 3], [108.5, 129, 5], [140.5, 129, 5], [170, 131, 5], [98.5, 134.5, 3], [131.5, 107, 3]], foes: [],
  build(h) {
    h.paint(76, 80, 182, 160, 'paved'); h.paint(80, 84, 177, 141, 'paved'); h.paint(96, 144, 172, 160, 'road'); h.paint(120, 156, 134, 166, 'road');
    hlWall(h, 'wh', 80.5, 140.5, true, '#wk#kdk#k##d#k#kdk#k#dw#'); hlWall(h, 'wh', 80.5, 84.5, true, 'w#w#w#wd#w#w#w#w#wd#w#w#'); hlWall(h, 'wh', 80.5, 84.5, false, '#w#w#wd#w#w#w#'); hlWall(h, 'wh', 176.5, 84.5, false, '#w#w#d#w#w#w##');
    hlRoof(h, 'wh_roof', 80.5, 84.5, 12, 7); for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j += 1) if ((i + j) % 2 === 0) h.flat('wh_lamp', 84.5 + i * 8, 88.5 + j * 8);
    hlWall(h, 'hall', 88.5, 84.5, false, '#d'); hlWall(h, 'hall', 80.5, 92.5, true, '#w');                                                // the switch room
    hlWall(h, 'hall', 80.5, 124.5, true, 'w#d'); hlWall(h, 'hall', 92.5, 124.5, false, 'wdw'); hlWall(h, 'hall', 80.5, 136.5, true, '###');       // the dispatch office
    hlWall(h, 'hall', 168.5, 84.5, false, '#d#'); hlWall(h, 'hall', 168.5, 96.5, true, 'd#');                                             // where the batteries are charged
    // the racks. Here and there one is missing, there one gets through
    for (let k = 0; k < 13; k++) { const x = 92.5 + k * 6; for (const z of [94.5, 98.5, 102.5, 111.5, 115.5, 119.5]) { if ((k * 7 + z * 2) % 23 === 3) { h.set('parcels', x, z, HL_Q); continue; } h.set('rack_high_' + h.pick(['a', 'a', 'b', 'c', 'a']), x, z, HL_Q + (h.rnd() < 0.5 ? Math.PI : 0)); } if (k % 2 === 0) { h.set('wh_post', x, 107); h.set('wh_post', x, 123.5); } if (k < 12) for (const z of [105.6, 122]) h.flat('aisle_' + HL_AISLES[k], x + 3, z); }
    // the packing hall
    for (const [a, z] of [[98.5, 127.5], [102.5, 127.5], [106.5, 127.5], [114.5, 127.5], [118.5, 127.5], [134.5, 127.5], [138.5, 127.5], [146.5, 127.5], [150.5, 127.5], [154.5, 127.5], [162.5, 127.5], [100.5, 133.5], [104.5, 133.5], [112.5, 133.5], [116.5, 133.5], [136.5, 133.5], [140.5, 133.5], [148.5, 133.5], [152.5, 133.5]]) h.set('conveyor', a, z);
    for (const [a, z] of [[97, 130.5], [103, 130.5], [114, 130.5], [119, 130.5], [136, 130.5], [144, 130.5], [152, 130.5], [158, 130.5]]) h.set('pack_table', a, z, z > 130 ? Math.PI : 0);
    for (const [a, z, y] of [[111, 137.6, 0.3], [116.4, 138.4, 1.2], [132, 136.6, 0.8], [151, 137.8, 0.2], [158.6, 137.2, 1], [161.4, 132.4, 0.4], [122, 125.6, 0.7], [131.2, 124.8, 0.1], [95, 138, 0.5], [95.5, 107.4, 0.2], [149.4, 107.2, 0.9], [170.6, 113.6, 0.3], [85.6, 119.8, 0.7]]) h.set('roll_cage', a, z, y);
    for (const [a, z, y] of [[128.6, 118, 0.12], [107.2, 107.4, 1.4], [156.4, 107, 1.9], [172.4, 122, 0.4], [84.6, 114.8, 2.8]]) h.set('forklift', a, z, y);
    for (const [a, z, y] of [[174, 126.6, 0], [168, 127, 0.8], [173, 134, 0.4], [165.5, 88, 1.2], [84, 100.4, 0.3], [122.4, 88.4, 0.6], [146.8, 88.2, 1.7]]) h.set('parcels', a, z, y);
    for (const [a, z] of [[98, 88.4], [104, 88.2], [116, 88.6], [134, 88.3], [140, 88.5], [160, 88.2], [86.4, 109], [172.6, 107.8], [172, 117]]) hlPile(h, a, z);
    h.set('switchboard', 82.2, 88.6, HL_Q); h.set('gen_broken', 86.6, 86.2, HL_Q); h.set('terminal', 82.4, 133.4, HL_Q); h.set('table_map', 87, 128, 0.1); h.set('rack', 85.2, 135.7); h.set('rack_empty', 90, 135.7);
    for (const z of [87, 89.2, 91.4]) h.set('charger', 175.6, z, -HL_Q); h.set('forklift', 171, 93.8, 0.3); h.set('drum', 169.4, 86); h.set('crate_army', 174.8, 95.2, 0.1);
    // the yard with the trucks at their docks
    h.flat('wh_sign', 126.5, 140.7); for (const [m, x, z, y] of [['van', 90.5, 145.6, Math.PI], ['van', 98.5, 146, Math.PI], ['army_truck', 106.5, 146.2, Math.PI], ['van', 134.5, 145.8, Math.PI], ['van', 142.5, 146, Math.PI + 0.06], ['van', 150.5, 145.4, Math.PI], ['car_wreck', 158.5, 147, 0.4], ['army_truck', 118.4, 151.4, HL_Q], ['army_truck', 136.6, 152, HL_Q + 0.1], ['skip', 170, 145, HL_Q], ['container_a', 176.5, 151, 0], ['container_c', 80.5, 150, 0], ['bus', 162, 155, HL_Q + 0.05]] as [string, number, number, number][]) h.set(m, x, z, y);
    hlFence(h, 'fence_iron', true, 76, 182, 160.5, [[127, 18], [92, 5], [168, 5]]); hlFence(h, 'fence_iron', false, 78, 160, 76.5, [[110, 8], [150, 6]]); hlFence(h, 'fence_iron', false, 78, 160, 181.5, [[106, 8], [148, 6]]); hlFence(h, 'fence_iron', true, 76, 182, 78.5, [[110, 8], [154, 8]]);
    for (let k = 0; k < 18; k++) hlPile(h, 78 + h.rnd() * 102, h.rnd() < 0.5 ? 79.5 + h.rnd() * 3.5 : 143 + h.rnd() * 15);
  },
}; };

// a row of containers end to end, the joints are closed for whoever looks for a way
const hlBoxes = (h: HlKit, alongX: boolean, a: number, n: number, at: number): void => { for (let i = 0; i < n; i++) { const p = a + i * 6.3; h.set(h.pick(['container_a', 'container_b', 'container_c']), alongX ? p : at, alongX ? at : p, alongX ? HL_Q : 0); if (i) for (const o of [-1, 0, 1]) h.shut(alongX ? p - 3.15 : at + o, alongX ? at + o : p - 3.15); } };
// ---------- the camp of the raiders, a scrapyard behind containers, from 96, 92 to 160, 146 ----------
const hlCamp = (): HlPlan => ({
  name: 'Scrapyard', road: 172, cross: [], start: [110.5, 166.5, 2.5], yard: [88, 84, 168, 164],
  marks: { exit: [106.5, 168.5], gate: [128, 144.5], nest: [132.8, 143.5], mortar: [106.5, 105.8], fuel: [151, 101.5], mast: [122.5, 96.5], leader: [140.5, 118.5], cage: [103.5, 129.5], hole1: [96.5, 121.5], hole2: [160.5, 109.5], more: [122, 88], light1: [128, 130], light2: [140.5, 114.5] },
  idle: [], boxes: [[146.4, 111.4], [134.5, 117.5], [156.5, 133.5], [99.5, 104.5], [118.5, 99.5], [108.5, 132.5]],
  squads: [{ n: 4, post: 'mg', when: 'near' }, { n: 3, post: 'mortar', when: 'near' }, { n: 3, when: 'near' }, { n: 2, when: 'near' }, { n: 4, post: 'leader', when: 'near' }, { n: 4, when: 'late', stop: 'mast' }, { n: 3, when: 'late', stop: 'mast' }],
  foes: [[132.8, 143.2], [124.5, 141.5], [118.5, 134.5], [139.5, 134.5], [106.5, 105.6], [109.5, 109.5], [113.5, 100.5], [150.5, 104.5], [146.5, 107.5], [155.5, 111.5], [121.5, 99.5], [127.5, 102.5], [137.5, 115.5], [143.5, 113.5], [140.5, 111.5], [134.5, 114.5], [121, 87], [123, 87], [120, 85.5], [124, 85.5], [91.5, 120.5], [91.5, 123], [90, 121.8]],
  build(h) {
    h.paint(94, 90, 162, 148, 'dirt'); h.paint(122, 142, 134, 169, 'dirt'); h.paint(131, 107, 150, 122, 'paved');
    // the ring: containers and sheets. One gate, two holes and a way out at the back
    hlBoxes(h, true, 99.5, 4, 146); hlBoxes(h, true, 137.6, 4, 146); h.set('camp_wall', 123.3, 146.5); h.set('camp_gate', 128, 146.5);
    hlBoxes(h, false, 94.1, 4, 96.5); hlBoxes(h, false, 129.9, 3, 96.5); h.set('camp_wall', 96.5, 118.1, HL_Q); h.set('camp_wall', 96.5, 124.9, HL_Q); hlBoxes(h, false, 95.3, 2, 160.5); hlBoxes(h, false, 117.3, 5, 160.5); h.set('camp_wall', 160.5, 106, HL_Q); h.set('camp_wall', 160.5, 113, HL_Q);
    for (const x of [99.5, 103.5, 107.5, 111.5, 115.5, 128.5, 132.5, 136.5, 140.5, 144.5, 148.5, 152.5, 156.5]) h.set('camp_wall', x, 91.5, Math.PI);
    // the hall of the leader, 16 x 12 m
    hlWall(h, 'hall', 132.5, 120.5, true, 'wd#w'); hlWall(h, 'hall', 132.5, 108.5, true, '#w#w'); hlWall(h, 'hall', 132.5, 108.5, false, '#dw'); hlWall(h, 'hall', 148.5, 108.5, false, 'w#d'); h.flat('hall_roof', 136.5, 112.5); h.flat('hall_roof', 144.5, 112.5);
    h.set('table_map', 142, 110.8, 0.1); h.set('rack', 146.4, 109.5); h.set('crates', 134.2, 110, 0.2); h.set('engine_block', 145.5, 116.5, 0.4);
    // what can be blown up
    h.set('mg_nest', 132.8, 145.9); h.set('mortar_pit', 106.5, 103.5, 0.6); h.set('fuel_store', 151, 100, 0); h.set('mast', 122.5, 95.5); h.set('container_shut', 103.5, 133.6, Math.PI);
    // cover between the gate and the hall: wrecks in rows, so that there are always two ways
    for (const [m, x, z, y] of [['bus', 112.5, 137.5, 0.1], ['car_wreck', 119.5, 139, 1.3], ['raider_truck', 126.5, 133, 0.4], ['car_wreck', 118.6, 128.6, 0.2], ['sandbags', 124.5, 127.5, 0], ['sandbags', 126.5, 127.5, 0], ['car_c', 134.6, 129.4, 1.2], ['tyres_pile', 131, 124.6, 0], ['skip', 111, 126.6, 0.3], ['car_wreck', 104.6, 123, 1.8], ['container_b', 114.5, 117.6, HL_Q], ['sandbags', 121, 119.5, HL_Q], ['sandbags', 121, 117.4, HL_Q], ['car_wreck', 108.4, 114, 0.4], ['raider_van', 125.6, 111.5, 0.2], ['tank_trap', 127.6, 106.5, 0.5], ['car_wreck', 116, 107.5, 1], ['sandbags', 111.6, 101, HL_Q], ['crates', 117.5, 97, 0.2], ['sandbags', 126.5, 100.5, 0], ['container_a', 137.6, 101.8, HL_Q], ['car_wreck', 145.6, 103.5, 0.5], ['sandbags', 153.5, 106.5, 0], ['tyres_pile', 157, 106, 0], ['skip', 153.5, 117, HL_Q + 0.1], ['car_wreck', 154.6, 126.5, 0.8], ['raider_truck', 147.6, 128.5, 1.7], ['car_b', 141, 125.4, 1.5], ['tent_army', 152.5, 136, 0], ['firebarrel', 146, 134.4, 0], ['firebarrel', 116.5, 122.6, 0], ['firebarrel', 139, 123.4, 0], ['container_c', 143.4, 138.8, 0.35], ['raider_van', 105.6, 140.8, 1.2], ['tyres_pile', 100.6, 126, 0], ['tyres_pile', 129.4, 119, 0]] as [string, number, number, number][]) if (x) h.set(m, x, z, y);
    // the ground before the gate: cover for whoever comes along the road
    for (const [m, x, z, y] of [['army_truck', 104.5, 171, HL_Q], ['car_wreck', 118.4, 158.6, 0.9], ['wall_brick', 112, 156.5, 0], ['wall_brick', 114, 156.5, 0], ['wall_brick', 138, 157.5, 0], ['wall_brick', 140, 157.5, 0], ['car_b', 134.6, 162.4, 1.9], ['tank_trap', 124, 152.6, 0.3], ['tank_trap', 132, 152.8, 1], ['haystack', 146, 154.5, 0.4], ['haystack', 100.5, 154, 1.2], ['tractor', 91.6, 140.5, 0.4], ['wall_brick', 90.5, 128, HL_Q], ['wall_brick', 90.5, 130, HL_Q], ['wall_brick', 166.5, 116, HL_Q], ['wall_brick', 166.5, 114, HL_Q], ['ruin_b', 172, 128, 0], ['skip', 89.6, 114.6, 0.2]] as [string, number, number, number][]) h.set(m, x, z, y);
    for (let k = 0; k < 26; k++) hlPile(h, 98 + h.rnd() * 60, 94 + h.rnd() * 48); for (let k = 0; k < 24; k++) h.put(h.pick(['stump', 'bush', 'bush', 'tree_b', 'pine', 'tyres_pile']), 84 + h.rnd() * 88, h.rnd() < 0.5 ? 78 + h.rnd() * 9 : 149 + h.rnd() * 14, h.rnd() * 6.28, { pad: 1.2, zone: true, s: 0.85 + h.rnd() * 0.3 });
  },
});

// thin things stand in the middle of their cells, otherwise the map of ways does not know that they are there
const HL_THIN = new Set(['sandbags', 'pipes', 'barrier', 'freezer', 'rack', 'rack_empty', 'meat_rail', 'machine_a']);
/** The raiders of a place in their groups, fewer of them for one, two or three people. Every computer comes to the same list. */
export const hlFoes = (P: PlaceDef, team: number): { at: [number, number][]; squads: PlaceSquad[] } | null => { if (!P.squads) return null; const few = team < 3 ? 0.65 : team < 4 ? 0.85 : 1, at: [number, number][] = [], squads: PlaceSquad[] = []; let i = 0; for (const q of P.squads) { const n = Math.max(1, Math.round(q.n * few)); squads.push({ ...q, n }); at.push(...P.foes.slice(i, i + n)); i += q.n; } return { at, squads }; };
const HL_PLANS: Record<HallId, (r: () => number) => HlPlan> = { road: hlRoad, machines: hlMachines, depot: hlDepot, coldstore: hlCold, warehouse: hlWarehouse, camp: hlCamp, bay: r => cpBay(r) };
export function hallPlace(id: HallId, seed: number): PlaceDef {
  const p = HL_PLANS[id](makeRng(seed ^ 0x77e1)), r = makeRng(seed ^ 0x4a11), flip = r() < 0.5, fx = (x: number): number => flip ? 256 - x : x, fp = ([x, z]: HlPoint): HlPoint => [fx(x), z];
  const keys: HlPoint[] = [[p.start[0], p.start[1]], ...Object.values(p.marks), ...p.idle.map(q => [q[0], q[1]] as HlPoint), ...p.foes, ...(p.boxes ?? [])], far = (x: number, z: number, m: number): boolean => keys.every(q => Math.hypot(q[0] - x, q[1] - z) > m);
  const marks = Object.fromEntries(Object.entries(p.marks).map(([n, q]) => [n, fp(q)])); return {
    live: p.live?.(marks), name: p.name, roadsX: [p.road], roadsZ: p.cross.map(fx), hq: null, dark: p.dark, base: () => {},
    build(k: PlaceTools) {
      const h: HlKit = { posts: new Set(), shut: (x, z) => { const a = Math.floor(fx(x)), b = Math.floor(z); k.block(a, b, a + 1, b + 1, 2); },
        rnd: k.rnd, pick: a => a[Math.floor(k.rnd() * a.length)], flat: (m, x, z, yaw = 0, s = 1, y = 0) => k.flat(m, fx(x), z, flip ? -yaw : yaw, s, y), block: (x0, z0, x1, z1, how) => k.block(flip ? 256 - x1 : x0, z0, flip ? 256 - x0 : x1, z1, how),
        set: (m, x, z, yaw = 0, s = 1) => { if (HL_THIN.has(m) && Math.abs(Math.sin(yaw * 2)) < 0.001) { if (Math.abs(Math.sin(yaw)) > 0.5) x = Math.floor(x) + 0.5; else z = Math.floor(z) + 0.5; } k.set(m, fx(x), z, flip ? -yaw : yaw, s); }, put: (m, x, z, yaw = 0, o = {}) => far(x, z, 2.2) && k.put(m, fx(x), z, flip ? -yaw : yaw, o),
        paint: (x0, z0, x1, z1, kind) => k.paint(flip ? 256 - x1 : x0, z0, flip ? 256 - x0 : x1, z1, kind),
      };
      p.build(h); if (!p.wild) hlCountry(h, p, far);
    },
    start: [fx(p.start[0]), p.start[1], flip ? -p.start[2] : p.start[2]], marks,
    idle: p.idle.map(([x, z, n]) => [fx(x), z, Math.max(2, Math.min(6, n - (r() < 0.35 ? 1 : 0)))] as [number, number, number]), foes: p.foes.map(fp), boxes: (p.boxes ?? []).map(fp), words: p.words, squads: p.squads,
  };
}