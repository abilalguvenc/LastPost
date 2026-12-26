// The places of act 2 where a night has to be survived: the road block, three or four stops on the way, and the port. Built with the tools of world.ts
import type { PlaceDef, PlaceTools, StopId, StructKind } from './types.ts';
import { capePlace } from './cape.ts';

const PL_H = Math.PI / 2, PL_TREES = ['tree_a', 'tree_b', 'tree_c', 'pine', 'pine', 'tree_a', 'bush', 'stump'], PL_FIR = ['pine', 'pine', 'pine', 'tree_b', 'pine', 'pine', 'pine', 'stump', 'bush'];
type PlAdd = Parameters<PlaceDef['base']>[0]; type PlRow = [string, number, number, number];
const plPick = <T,>(k: PlaceTools, a: T[]): T => a[Math.floor(k.rnd() * a.length)];
// things at fixed spots, also on the road and where people build. free = pushes in without asking
export const plStand = (k: PlaceTools, list: PlRow[], free = false): void => { for (const [m, x, z, y] of list) if (free) k.set(m, x, z, y); else k.put(m, x, z, y, { road: true, zone: true, pad: 0 }); };
// n things strewn between r0 and r1 metres from the middle
export const plStrew = (k: PlaceTools, n: number, names: string[], r0: number, r1: number, ok: (x: number, z: number) => boolean = () => true, pad = 0.2): void => { for (let i = 0; i < n; i++) { const a = k.rnd() * 6.283, r = Math.sqrt(r0 * r0 + k.rnd() * (r1 * r1 - r0 * r0)), x = 128 + Math.cos(a) * r, z = 128 + Math.sin(a) * r, y = k.rnd() * 6.283, s = 0.85 + k.rnd() * 0.35, m = plPick(k, names); if (ok(x, z)) k.put(m, x, z, y, { pad, s }); } };
// a row of pieces of the same length from one point on. hole = every so many pieces two are missing, so that one gets through
export const plLine = (k: PlaceTools, m: string, x: number, z: number, alongX: boolean, n: number, step = 2, hole = 0, free = false): void => { for (let i = 0; i < n; i++) { if (hole && i % hole >= hole - 2) continue; const a = x + (alongX ? (i + 0.5) * step : 0), b = z + (alongX ? 0 : (i + 0.5) * step), y = alongX ? 0 : PL_H; if (free) k.set(m, a, b, y); else k.put(m, a, b, y, { pad: 0, zone: true }); } };
export const plDashes = (k: PlaceTools, roadsX: number[], roadsZ: number[], ok: (x: number, z: number) => boolean = () => true): void => { for (const r of roadsX) for (let x = 12; x < 246; x += 5) if (ok(x, r) && !roadsZ.some(q => Math.abs(q - x) < 7)) k.flat('road_dash', x, r, PL_H); for (const r of roadsZ) for (let z = 12; z < 246; z += 5) if (ok(r, z) && !roadsX.some(q => Math.abs(q - z) < 7)) k.flat('road_dash', r, z, 0); };
export const plLeaves = (k: PlaceTools, n: number, ok: (x: number, z: number) => boolean = () => true): void => { for (let i = 0; i < n; i++) { const x = 40 + k.rnd() * 176, z = 40 + k.rnd() * 176, y = k.rnd() * 6.283, s = 0.7 + k.rnd() * 0.9; if (ok(x, z)) k.flat('leaves', x, z, y, s); } };
// a hall of iron sheets, nx by nz squares of 8 m, x0 and z0 = its corner in the north west. Nobody gets in, so it is solid inside
const plHall = (k: PlaceTools, x0: number, z0: number, nx: number, nz: number): void => { const w = nx * 8, d = nz * 8; k.block(x0 + 0.5, z0 + 0.5, x0 + w - 0.5, z0 + d - 0.5, 1); for (let i = 0; i < nx * 2; i++) for (const s of [0, 1]) k.set(i % 2 ? 'hall_window' : 'hall_wall', x0 + i * 4 + 2, z0 + s * d, s ? 0 : Math.PI); for (let i = 0; i < nz * 2; i++) for (const s of [0, 1]) k.set(i % 2 ? 'hall_wall' : 'hall_window', x0 + s * w, z0 + i * 4 + 2, s ? PL_H : -PL_H); for (const x of [x0, x0 + w]) for (const z of [z0, z0 + d]) k.set('hall_post', x, z, 0); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.flat('hall_roof', x0 + i * 8 + 4, z0 + j * 8 + 4, 0); };
export const plYaw = (x: number, z: number, tx = 128, tz = 128): number => Math.atan2(tx - x, tz - z);
// what can be built on the way: every camp has its own two or three things and only a few of each, no buildings. n = how many
const plMost = (n: Partial<Record<StructKind, number>>): Pick<PlaceDef, 'only' | 'most'> => ({ only: Object.keys(n) as StructKind[], most: n });
// sandbags where people stand: a row along the inner foot of the barricades, only for the looks. x, z = the inner edge of the wall
const plBags = (k: PlaceTools, x: number, z: number, alongX: boolean, n: number): void => { for (let i = 0; i < n; i++) k.flat('sandbags', alongX ? x + i * 2 + 1 : x, alongX ? z : z + i * 2 + 1, alongX ? 0 : PL_H); };
// one of our trucks across the way, as a part of the wall. x, z = its middle
const plTruck = (k: PlaceTools, x: number, z: number, alongX: boolean, back = false): void => { k.set('army_truck', x, z, (alongX ? PL_H : 0) + (back ? Math.PI : 0)); if (alongX) k.block(x - 3.7, z - 1.2, x + 3.7, z + 1.2, 1); else k.block(x - 1.2, z - 3.7, x + 1.2, z + 3.7, 1); };
// a closed row that nobody gets through, from one point on. The pieces are only the look, the ground below them is closed
export const plShut = (k: PlaceTools, names: string[], x: number, z: number, alongX: boolean, n: number, step: number, deep: number, yaw = alongX ? 0 : PL_H): void => { for (let i = 0; i < n; i++) k.set(names[i % names.length], alongX ? x + (i + 0.5) * step : x, alongX ? z : z + (i + 0.5) * step, yaw); if (deep) { const l = n * step, h = deep / 2; if (alongX) k.block(x, z - h, x + l, z + h, 1); else k.block(x - h, z, x + h, z + l, 1); } };
// a front: barricades in one line with a gate in it. open = cells that are left for you to close
export const plFront = (add: PlAdd, x: number, z: number, n: number, alongX: boolean, gate: number, open: number[], part = 0.7): void => { for (let i = 0; i < n; i++) { if (i === gate) { add('gate', alongX ? x + i : x, alongX ? z : z + i, alongX ? 0 : 1, part); i += 2; continue; } if (!open.includes(i)) add('wall', alongX ? x + i : x, alongX ? z : z + i, alongX ? 0 : 1, part - (i % 3) * 0.08); } };

// ---------- checkpoint 12: a road block on a country road in the woods. The beacon still burns, but not for us ----------
// fight = the raiders still hold it: their machine gun looks at the wreck we crawled out of, and they stand in groups
const plCheckpoint = (fight = false): PlaceDef => ({
  name: 'Checkpoint 12', roadsX: [139], roadsZ: [], hq: 'bunker', 
...plMost({ wall: 9, spikes: 4, drum: 2 }), sides: [2, 6],
  build(k) {
    k.paint(108, 112, 150, 134, 'dirt'); k.paint(120, 122, 136, 134.4, 'paved'); k.paint(94, 104, 110, 128, 'dirt'); plDashes(k, [139], []);
    // the two wrecks first, nothing may be in their way. Burnt ground around them
    k.paint(103, 148, 118, 160, 'dirt'); k.paint(140, 97, 155, 111, 'dirt'); k.set('heli_wreck', 107, 154, 0.9); k.set('heli_wreck', 147, 104, 2.2);
    // the back: a row of containers. The sides: what stood around, pushed together. In the south blocks and a fence along the road
    plShut(k, ['container_b', 'container_a', 'container_c', 'container_a'], 113.2, 116.4, true, 4, 6.2, 3, PL_H); k.set('raider_van', 140.3, 116.6, PL_H); k.block(138, 115, 143, 118, 1);
    k.set('watchtower', 112.2, 119.6, 0.1); k.set('raider_truck', 112.3, 124.2, 0.04); plShut(k, ['block_army'], 112.5, 127.4, false, 2, 2.5, 0); k.set('sandbags_corner', 112.6, 132.5, PL_H); k.block(112, 117, 113, 133, 1);
    k.set('beacon', 143, 119, 0); k.set('container_c', 142.6, 123.5, 0); k.set('army_truck', 142.6, 130.4, Math.PI); k.block(142, 118, 143, 134, 1);
    plShut(k, ['fence_iron'], 113, 146.5, true, 15, 2, 0); plShut(k, ['block_army'], 114, 147.7, true, 11, 2.5, 0);
    // the way in on both sides: one can only drive through in a curve
    plStand(k, [['block_army', 103.5, 136.4, PL_H], ['block_army', 103.5, 138.9, PL_H], ['block_army', 98, 141.6, PL_H], ['block_army', 98, 144.1, PL_H], ['block_army', 158, 141.8, PL_H], ['block_army', 158, 139.3, PL_H], ['block_army', 152.5, 136.2, PL_H], ['tank_trap', 107.6, 133, 0.4], ['tank_trap', 107, 130, 1.1], ['tank_trap', 148.4, 145, 0.2], ['tank_trap', 148.2, 132.4, 0.9], ['sandbags', 109, 145.2, PL_H]], true);
    plBags(k, 114.1, 133, false, 2); plBags(k, 114.1, 140, false, 1); plBags(k, 141.9, 134.5, false, 1); plBags(k, 141.9, 143, false, 1);
    // inside
    if (fight) k.set('mg_nest', 127.5, 133.5, -0.785); plStand(k, [['tent_army', 117.3, 122.4, 0], ['crate_army', 138.6, 119.6, 0.2], ['crate_army', 138.8, 121, 1.5], ['crate_army', 121.6, 119.6, 0.6], ['crate_army', 123, 119.4, 0.1], ['firebarrel', 118.5, 136.6, 0], ['firebarrel', 138.5, 135, 0], ['tyres_pile', 139.4, 144, 0.8], ['sandbags', 116.2, 143.9, 0], ['pallet', 134.4, 119.8, 0.2]]);
    plStand(k, [['tent_army', 99, 108, 0], ['tent_army', 106.5, 107.5, 0.06], ['tent_army', 99.5, 118.5, PL_H], ['tent_army', 160, 124, -PL_H], ['tent_army', 160, 131.5, -PL_H], ['army_truck', 90, 134.8, 1.6], ['army_truck', 168, 142.4, 1.45], ['car_wreck', 82, 140.6, 1.9], ['raider_truck', 104, 125, 0.25], ['raider_van', 178, 136.4, 1.4], ['car_a', 186, 141, 1.7], ['bus', 70, 141.2, 1.45], ['barrier', 95, 141.5, PL_H], ['barrier', 95, 136.2, PL_H], ['barrier', 163, 134.2, PL_H], ['sign_road', 172, 145.4, -PL_H], ['skip', 156, 114, 0.4], ['tyres_pile', 157, 118, 0.3], ['crate_army', 104, 113.4, 0], ['crate_army', 105.4, 113.6, 0.3], ['roadblock', 58, 139, PL_H]]);
    for (let x = 40; x < 236; x += 28) k.put('power_pole', x, 148.6, PL_H, { road: true, pad: 0, zone: true });
    // trees that burnt when the second one came down, then the woods, thick behind and thin where we stand
    for (const [x, z] of [[155.5, 99], [140, 95], [152, 93], [158.5, 105], [96, 158], [110, 164], [102, 164], [118, 160]]) k.put('stump', x, z, k.rnd() * 6.28, { zone: true, pad: 0, s: 1.5 });
    plStrew(k, 110, PL_FIR, 32, 56, (x, z) => Math.abs(z - 139) > 9); plStrew(k, 1000, PL_FIR, 52, 122, (x, z) => Math.abs(z - 139) > 8, 0); plStrew(k, 40, ['bush', 'stump', 'suitcase'], 32, 90); plLeaves(k, 110);
  },
  base(add) { plFront(add, 113, 133, 13, false, 4, [9, 10, 11, 12], 0.7); plFront(add, 142, 134, 12, false, 3, [6, 7, 8], 0.6); add('tower', 115, 134, 0, 0.7); add('tower', 139, 131, 0, 0.6); add('lamp', 118, 133, 0, 0.8); add('lamp', 137, 134, 0, 0.7); add('gen', 138, 126, 0, 0.7); for (const z of [133, 134, 135, 136]) add('spikes', 111, z, 0, 0.7); for (const z of [134, 135, 136]) add('wire', 144, z, 0, 0.7); add('drum', 146, 141); },
  start: [111.5, 149.6, plYaw(111.5, 149.6, 128, 134)], marks: { arrive: [128.5, 140], beacon: [143, 119], wreck1: [107, 154], wreck2: [147, 104], exit: [111.5, 149.6], charges: [111.5, 152.2], nest: [127.5, 133.5], look: [113, 139] }, idle: [],
  foes: [[129.4, 131.6], [118.5, 131.6], [133.5, 143.5], [108.6, 135.5], [136.8, 132.6], [120.6, 121.4], [135.8, 121.4], [128.5, 121.5], [138.5, 136.5], [176.5, 137.5], [178.5, 140.5], [181.5, 137.5], [183.5, 140.5], [140.5, 118.5], [140.5, 121.5], [137.5, 118.5]],
  squads: [{ n: 4, post: 'mg', when: 'now' }, { n: 5, when: 'near' }, { n: 4, when: 'late' }, { n: 3, post: 'leader', when: 'near' }],
});

// ---------- the farm: a yard between house and barn, fields to the east, an orchard to the south west ----------
const plFarm = (): PlaceDef => ({
  name: 'Hollow Farm', roadsX: [], roadsZ: [176], hq: 'convoy', ...plMost({ wall: 8, wire: 6, lamp: 1 }), sides: [1, 2, 3, 6],
  build(k) {
    k.paint(113, 115, 146, 146, 'dirt'); k.paint(146, 123, 172, 130, 'dirt'); k.paint(98, 132, 113, 139, 'dirt'); plDashes(k, [], [176]);
    // ploughed fields: a strip of earth, a strip of grass
    for (let x = 184; x < 236; x += 3) k.paint(x, 84, x + 2, 176, 'dirt'); for (let z = 171; z < 226; z += 3) k.paint(114, z, 168, z + 2, 'dirt'); for (let z = 34; z < 77; z += 3) k.paint(118, z, 168, z + 2, 'dirt');
    // the yard: the farm in the north, the house in the west, an old wall and a wall of hay in the south. Open to the east, and a small way out in the west
    k.set('hill_farm', 127, 107.4, 0); k.block(117, 101, 137, 115, 1); k.set('silo', 139.4, 112.4, 0.3); k.block(137, 112, 143, 116, 1); plTruck(k, 141.8, 119.9, false, true); plBags(k, 140.9, 128, false, 2); plBags(k, 140.9, 135, false, 1); plBags(k, 114.1, 130, false, 2); k.block(113, 114, 118, 116, 1);
    k.set('house_b', 109.6, 126.6, PL_H); plShut(k, ['wall_brick'], 113.5, 115, false, 4, 2, 0); plShut(k, ['wall_brick'], 113, 115.5, true, 2, 2, 0); plShut(k, ['wall_brick'], 113.5, 130, false, 2, 2, 0); plShut(k, ['wall_brick'], 113.5, 138, false, 2, 2, 0);
    plShut(k, ['wall_brick'], 113, 142.5, true, 7, 2, 0); plShut(k, ['hedge'], 113, 143.6, true, 7, 2, 0); plShut(k, ['haystack'], 127.4, 143.2, true, 5, 3.1, 3); k.set('haystack', 142.4, 139.4, 0.3); k.block(141, 138, 143, 142, 1);
    plStand(k, [['shed', 117.2, 118, 0], ['tractor', 137.6, 137.6, 2.6], ['barrow', 118.4, 139, 0.6], ['tyres_pile', 121.4, 140.4, 0.4], ['washing_line', 117, 131.4, 1.5], ['bicycle', 119, 119, 1.4], ['crate_army', 130.6, 119.4, 0.3]]);
    plStand(k, [['haystack', 97, 119, 0.7], ['haystack', 93, 122, 1.9], ['shed', 98, 128, PL_H], ['silo', 106, 107, 0.3], ['water_tower', 82, 100, 0], ['tractor', 196, 118, 0.02], ['haystack', 101, 145, 0.8], ['car_c', 156, 119.4, 1.4], ['van', 160, 132.5, 1.4], ['car_wreck', 178, 152, 0.3], ['skip', 100, 113, PL_H], ['dustbins', 104, 134, 0.2], ['sign_town', 169, 121.6, -PL_H]]);
    for (const [x, z] of [[190, 100], [198, 104], [208, 98], [214, 112], [204, 126], [192, 140], [212, 142], [200, 156], [220, 128], [128, 178], [140, 184], [152, 176], [134, 196], [150, 200]]) k.put('haystack', x + k.rnd() * 3, z + k.rnd() * 3, k.rnd() * 6, { pad: 1 });
    // fences and hedges around the fields, always with holes in them
    plLine(k, 'fence_wood', 158, 98, false, 11, 2, 6); plLine(k, 'fence_wood', 158, 133, false, 11, 2, 6); plLine(k, 'fence_wood', 100, 152.5, true, 25, 2, 6);
    plLine(k, 'hedge', 182.5, 84, false, 46, 2, 7); plLine(k, 'hedge', 112, 168.5, true, 28, 2, 7); plLine(k, 'hedge', 116, 79.5, true, 28, 2, 6); plLine(k, 'hedge', 169.5, 60, false, 28, 2, 7); plLine(k, 'fence_wood', 62, 86, false, 34, 2, 6); plLine(k, 'fence_wood', 70, 153.5, true, 14, 2, 6);
    // the orchard stands in rows
    for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) if (k.rnd() < 0.9) k.put(k.rnd() < 0.8 ? 'tree_a' : 'tree_c', 66 + i * 7, 159 + j * 7, k.rnd() * 6.28, { pad: 0, s: 0.62 + k.rnd() * 0.1 });
    for (let z = 20; z < 240; z += 30) k.put('power_pole', 183.2, z, 0, { road: true, pad: 0 });
    const field = (x: number, z: number): boolean => !(x > 180 && x < 238 && z > 80 && z < 180) && !(x > 110 && x < 172 && z > 166) && !(x > 114 && x < 172 && z < 80 && z > 30) && !(x > 60 && x < 106 && z > 154 && z < 208) && !(x > 143 && x < 176 && z > 112 && z < 146);
    plStrew(k, 26, ['tree_a', 'tree_c', 'bush', 'bush'], 34, 62, field); plStrew(k, 260, PL_TREES, 62, 122, field); plStrew(k, 30, ['bin', 'tyres_pile', 'bush', 'suitcase', 'haystack'], 32, 70, field); plLeaves(k, 90, field);
  },
  base(add) { plFront(add, 141, 124, 14, false, 1, [8, 9, 10], 0.7); add('wall', 113, 134, 1, 0.6); add('tower', 137, 121, 0, 0.7); add('lamp', 138, 130, 0, 0.8); for (const z of [128, 129, 130, 131]) add('spikes', 143, z, 0, 0.7); for (const z of [135, 136, 137]) add('wire', 143, z, 0, 0.7); add('drum', 148, 133); },
  start: [128, 137, Math.PI], marks: { arrive: [129, 138], look: [141, 131] }, idle: [], foes: [],
});

// ---------- the bridge: the river to the north, one way over it ----------
const PL_BR = 128;   // the road over the bridge
const plBridge = (): PlaceDef => ({
  name: 'Cold River Bridge', roadsX: [92, 170], roadsZ: [PL_BR], hq: 'convoy', ...plMost({ wall: 8, drum: 3, spikes: 3 }), sides: [0, 1, 3, 4, 5, 7],
  build(k) {
    const l = PL_BR - 10, r = PL_BR + 10, a = 113, b = 143; k.paint(0, a - 7, 256, b + 7, 'dirt'); k.paint(l, a - 7, r, b + 7, 'paved'); k.paint(PL_BR - 4.5, a - 8, PL_BR + 4.5, b + 8, 'road');
    for (let z = a + 8; z < b; z += 14) { for (let x = l - 8; x > -40; x -= 16) k.flat('water', x, z, 0); for (let x = r + 8; x < 300; x += 16) k.flat('water', x, z, 0); } k.block(0, a, l, b, 2); k.block(r, a, 256, b, 2); plDashes(k, [92, 170], [PL_BR], (_x, z) => z < a - 4 || z > b + 4 || Math.abs(z - 128) > 40);
    // the bridge has walls of stone, with a pillar at each end and lamps on it
    for (let z = a - 2; z < b + 2; z += 2) { k.set('wall_brick', l + 0.5, z + 1, PL_H); k.set('wall_brick', r - 0.5, z + 1, PL_H); } for (const z of [a - 2, 121, 135, b + 2]) for (const x of [l + 0.4, r - 0.4]) k.set('gate_post', x, z, 0, 1.25); for (const [x, z, y] of [[l + 0.4, 119, PL_H], [r - 0.4, 137, -PL_H]]) k.set('street_lamp', x, z, y);
    // on it, between the two ends
    plStand(k, [['crate_army', 120.4, 122, 0.1], ['crate_army', 120.4, 123.2, 1.5], ['tyres_pile', 135.4, 118, 0.4], ['suitcase', 120.4, 134.4, 1], ['cones', 134.8, 136.4, 0.7], ['pallet', 124.6, 121, 0.2]], true); plTruck(k, 133.1, 139.6, true); k.block(129, 138.4, 138, 140.8, 1); plBags(k, 121, 117.1, true, 2); plBags(k, 129, 117.1, true, 1); plBags(k, 134, 117.1, true, 1); plBags(k, 119, 138.9, true, 1);
    // left behind on both banks
    plStand(k, [['bus', 131.4, 88, 0.5], ['van', 125.4, 98, 3.3], ['car_b', 131, 102.4, 0.3], ['car_wreck', 122, 105.4, 1.9], ['tank_trap', 121, 109, 0.5], ['tank_trap', 134.6, 108.6, 1.2], ['block_army', 130.4, 106.4, 0.1], ['car_a', 125.2, 153, 0.4], ['army_truck', 131.4, 158, 0.06], ['car_c', 124.6, 164, 3.2], ['tank_trap', 134.4, 147.2, 0.5], ['tank_trap', 121.6, 147.6, 0.2], ['barrier', 131, 149.6, 0.1], ['sign_road', 135.6, 152, 0], ['sign_town', 120, 82.6, 0], ['bench', 110, 109, Math.PI], ['bench', 148, 109, Math.PI], ['bench', 108, 147.4, 0], ['phone_box', 137.6, 100, -PL_H]]);
    plStand(k, [['corner_shop', 113, 104, PL_H], ['pub', 144.6, 103.4, -PL_H], ['house_b', 96, 103, 0], ['house_d', 160, 103, 0], ['terrace', 112, 80.6, 0], ['house_a', 146, 80, 0], ['ruin_b', 160, 80, 0], ['house_c', 96, 80, 0], ['ruin_a', 142.6, 158, -PL_H], ['house_c', 112.6, 158, PL_H], ['house_b', 98, 157.8, Math.PI], ['terrace', 160, 158, Math.PI], ['house_d', 112, 182, 0], ['house_a', 146, 182.4, 0], ['school', 172, 184, 0], ['shed', 100, 148.6, 0.2], ['bus_shelter', 118.4, 163.2, Math.PI], ['car_a', 104, 167.8, 1.5], ['car_b', 166, 172.6, 1.7], ['tractor', 80, 167, 1.4], ['car_wreck', 172, 89.6, 1.5]]);
    plLine(k, 'fence_iron', 60, 111.6, true, 28, 2, 8); plLine(k, 'fence_iron', 140, 111.6, true, 30, 2, 8); plLine(k, 'fence_iron', 60, 144.6, true, 28, 2, 8); plLine(k, 'fence_iron', 140, 144.6, true, 30, 2, 8);
    for (let x = 14; x < 246; x += 3 + k.rnd() * 5) { const up = k.rnd() < 0.5, z = up ? 110.4 : 145.8; if (Math.abs(x - PL_BR) > 13) k.put(plPick(k, ['bush', 'bush', 'stump', 'tree_b']), x, z, k.rnd() * 6.28, { zone: true, pad: 0, s: 0.7 + k.rnd() * 0.3 }); }
    for (let x = 20; x < 240; x += 30) k.put('power_pole', x, 177, PL_H, { road: true, pad: 0 });
    const land = (x: number, z: number): boolean => (z < 105 || z > 150) && Math.abs(x - PL_BR) > 7; plStrew(k, 40, ['tree_a', 'tree_c', 'bush', 'pine'], 34, 60, land); plStrew(k, 330, PL_TREES, 58, 122, land); plStrew(k, 40, ['dustbins', 'bin', 'bicycle', 'suitcase', 'hedge', 'bush'], 32, 80, land); plLeaves(k, 80, land);
  },
  base(add) { plFront(add, 119, 116, 18, true, 7, [12, 13, 14], 0.7); plFront(add, 119, 139, 10, true, 3, [7, 8, 9], 0.65); add('tower', 120, 118, 0, 0.7); add('lamp', 133, 119, 0, 0.8); add('lamp', 124, 136, 0, 0.8); for (const x of [120, 121, 122]) add('spikes', x, 114, 0, 0.7); for (const x of [119, 120, 121]) add('wire', x, 141, 0, 0.7); add('drum', 127, 109); add('drum', 126, 145); },
  start: [128, 135, Math.PI], marks: { arrive: [128, 135.4], bridge: [PL_BR, 118], look: [128, 116] }, idle: [], foes: [],
});

// ---------- the railyard: rows of goods wagons with gaps between them ----------
const plRailyard = (): PlaceDef => ({
  name: 'Railyard', roadsX: [], roadsZ: [84], hq: 'convoy', ...plMost({ wall: 9, drum: 4, wire: 4 }), sides: [1, 2, 3, 6],
  build(k) {
    const rails = [52, 60, 92, 99, 116.5, 140.5, 152, 159, 196, 203], names = ['container_a', 'container_b', 'container_c', 'container_a', 'container_open', 'container_b']; k.paint(94, 88, 168, 168, 'dirt'); k.paint(88.5, 124, 106, 133, 'road'); k.paint(115, 120, 141, 137, 'paved'); k.paint(141, 122, 168, 134, 'road'); plDashes(k, [], [84]);
    // the bed, a sleeper every other metre and two rails
    for (const z of rails) { for (let x = 8; x < 248; x++) if (Math.abs(x + 0.5 - 84) > 4.5) k.paint(x, z - 2, x + 1, z + 2, x % 2 === 0 ? 'road' : 'dirt'); for (let x = 12; x < 246; x += 4) for (const q of [-0.8, 0.8]) k.flat('road_dash', x, z + q, PL_H, 2); }
    plHall(k, 62, 104, 2, 1); plHall(k, 172, 72, 3, 2); plHall(k, 54, 168, 2, 3); plHall(k, 106, 119, 1, 2);   // the engine sheds. The small one closes our yard in the west
    // two trains stand still beside each other: nobody gets through between their wagons
    plShut(k, ['container_a', 'container_c', 'container_b', 'container_a', 'container_b'], 106, 116.5, true, 7, 6.3, 3, PL_H); plShut(k, ['container_b', 'container_a', 'container_a', 'container_c', 'container_b'], 104, 140.5, true, 7, 6.3, 3, PL_H); k.block(106, 118, 114, 121, 1);
    // the other wagons. Between two of them there is always room for a man, and every third time for a crowd
    for (const z of rails) { let x = 16 + k.rnd() * 5, n = 0; while (x < 238) { const away = Math.abs(x - 84) > 10 && Math.hypot(x - 128, z - 128) < 113, near = z === 116.5 || z === 140.5 ? x > 98 && x < 178 : false, open = Math.abs(x - 128) < 5 || k.rnd() < (Math.abs(z - 128) < 40 ? 0.3 : 0.42); if (away && !open && !near) k.put(plPick(k, names), x, z, PL_H, { zone: true, pad: 0 }); n++; x += n % 3 ? 7.6 : 11; } }
    plStand(k, [['crate_army', 116.4, 121, 0.4], ['crate_army', 117.8, 121.2, 1.2], ['tyres_pile', 117.4, 135.4, 0.5], ['pallet', 134, 136, 0.2], ['firebarrel', 134.6, 124, 0], ['engine_block', 118, 126.6, 0.1]]); plTruck(k, 139.8, 122.2, false, true); k.block(138.6, 118, 141, 126, 1); plBags(k, 138.9, 126, false, 1); plBags(k, 138.9, 131, false, 1); plBags(k, 138.9, 137, false, 1); plBags(k, 114.1, 133.8, false, 1);
    plStand(k, [['corner_shop', 72.6, 124, PL_H], ['timber_yard', 186, 128, -PL_H], ['shed', 98, 138, PL_H], ['water_tower', 163, 108, 0], ['container_open', 98, 121, 0.12], ['container_c', 162, 122.6, PL_H], ['van', 96, 130, 1.5], ['army_truck', 86.4, 140, 0.05], ['car_wreck', 81.6, 156, 3.3], ['car_c', 82, 100, 0.2], ['bus', 86.6, 78, 0.1], ['skip', 104.4, 146, 0.2], ['barrier', 91, 121, PL_H], ['barrier', 156, 133.6, 1.2], ['dustbins', 96, 142, 1.5], ['tank_fuel', 170, 178, 0], ['tank_fuel', 181, 178, 0], ['pump_station', 163, 172, 0], ['pipes', 163, 180, 0], ['sign_road', 90, 134.6, 0]]);
    plLine(k, 'fence_iron', 60, 170.5, true, 60, 2, 9); plLine(k, 'fence_iron', 96, 84.5, true, 40, 2, 9); for (const z of [88.5, 106, 146.5, 166]) for (const x of [106, 150]) k.put('street_lamp', x, z, z < 128 ? 0 : Math.PI, { zone: true, pad: 0, road: true }); for (let x = 24; x < 236; x += 30) k.put('power_pole', x, 65.5, PL_H, { road: true, pad: 0 });
    const off = (x: number, z: number): boolean => rails.every(r => Math.abs(z - r) > 4) && !(x > 94 && x < 168 && z > 86 && z < 168); plStrew(k, 300, PL_TREES, 64, 122, (x, z) => off(x, z) && (z < 48 || z > 168 || k.rnd() < 0.3)); plStrew(k, 70, ['tyres_pile', 'bush', 'dustbins', 'skip', 'bush', 'stump', 'cones'], 32, 80, (x, z) => rails.every(r => Math.abs(z - r) > 3) && !(x > 142 && x < 172 && z > 114 && z < 142)); plLeaves(k, 40);
  },
  base(add) { plFront(add, 139, 126, 13, false, 2, [7, 8, 9, 10], 0.7); add('wall', 113, 135, 1, 0.6); add('tower', 135, 119, 0, 0.7); add('lamp', 136, 131, 0, 0.8); for (const z of [129, 130, 131, 132]) add('spikes', 141, z, 0, 0.7); add('drum', 146, 133); add('drum', 152, 128); },
  start: [128, 137, Math.PI], marks: { arrive: [128, 136], look: [139, 131] }, idle: [], foes: [],
});

// ---------- the village: a small crossing, a chapel, gardens behind low walls ----------
const plVillage = (): PlaceDef => ({
  name: 'Aldby Village', roadsX: [98, 160], roadsZ: [], hq: 'convoy', ...plMost({ wall: 9, spikes: 3, wire: 3 }), sides: [0, 1, 3, 5, 7],
  build(k) {
    const homes = ['house_a', 'house_b', 'house_c', 'house_d', 'house_b', 'terrace', 'house_c', 'ruin_a', 'house_d', 'shopfront_b'];
    k.paint(116, 114, 142, 143, 'paved'); k.paint(126, 143, 133, 156, 'road'); k.paint(108, 104, 116, 122, 'dirt'); k.paint(142, 104, 150, 121, 'dirt'); plDashes(k, [98, 160], []);
    // the square: a terrace in the north, the chapel in the west, the pub in the east, two shops in the south. Three ways lead out of it
    k.set('terrace', 125.6, 109.8, 0); k.block(118, 106, 134, 114, 1); k.set('chapel', 109.4, 126.4, PL_H); k.block(104, 122, 116, 131, 1); k.set('pub', 147, 126.4, -PL_H); k.block(142, 121, 151, 132, 1); k.set('shopfront_a', 120.4, 147.2, Math.PI); k.block(115, 143, 126, 151, 1); k.set('corner_shop', 139.6, 147.4, Math.PI); k.block(133, 143, 146, 152, 1);
    plShut(k, ['wall_brick'], 115.5, 131, false, 6, 2, 0); plShut(k, ['hedge'], 114.3, 131, false, 6, 2, 0); k.set('bus', 143.8, 137.4, 0.03); k.block(142, 131, 145, 143, 1); plShut(k, ['wall_brick'], 115.6, 113.5, true, 1, 2.4, 1); plShut(k, ['wall_brick'], 134, 113.5, true, 4, 2, 0); plShut(k, ['hedge'], 134, 112.4, true, 4, 2, 0);
    plStand(k, [['phone_box', 118, 116.4, PL_H], ['post_box', 138, 115.2, 0], ['bench', 119, 136, PL_H], ['tree_a', 118.6, 140.4, 0.5], ['street_lamp', 124.6, 115, 0], ['street_lamp', 134.6, 142, Math.PI], ['bicycle', 139.6, 133, 0.2], ['pram', 138.6, 141, 0.8], ['suitcase', 120, 121, 0.4]], true);
    plBags(k, 117.1, 114.4, false, 1); plBags(k, 117.1, 120, false, 1); plBags(k, 140.9, 118.6, false, 1); plBags(k, 126, 143.9, true, 1);
    // what stands and lies around it
    plStand(k, [['corner_shop', 168, 113, -0.8], ['school', 166, 146, -PL_H], ['bus_shelter', 121, 153.4, Math.PI], ['car_a', 134, 157.6, 1.7], ['car_wreck', 118, 162.2, 1.2], ['car_b', 129.6, 152, 0.3], ['van', 100, 158, 1.5], ['ambulance', 150, 162, 1.7], ['car_c', 146, 100.6, 1.5], ['car_a', 176, 95.8, 1.6], ['bus', 104, 96, 1.6], ['sign_town', 188, 166.6, -PL_H], ['skip', 112, 118.6, 0.1], ['dustbins', 146, 117, 1.5], ['barrier', 110, 113, 0.4], ['barrier', 148.4, 110, 2.6]]);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if (k.rnd() < 0.85) k.put('grave', 96 + i * 3.4, 134 + j * 3.4, PL_H * 2 + (k.rnd() - 0.5) * 0.3, { pad: 0, zone: true });
    plLine(k, 'wall_brick', 92.5, 118, false, 15, 2, 7); plLine(k, 'wall_brick', 93, 148.5, true, 10, 2, 6);
    const row = (alongX: boolean, road: number, side: 1 | -1, from: number, to: number): void => { let p = from + k.rnd() * 3; while (p < to) { const m = plPick(k, homes), w = m === 'terrace' ? 16 : 10.2, q = road + side * (12.6 + k.rnd() * 1.6), yaw = alongX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -PL_H : PL_H), a = p + w / 2; if (k.put(m, alongX ? a : q, alongX ? q : a, yaw, { pad: 0.6 })) { const b = road + side * 21, h = plPick(k, ['hedge', 'fence_wood', 'hedge', 'wall_brick']); for (let i = 0; i < 4; i++) k.put(h, alongX ? a - 3 + i * 2 : b + side * 5, alongX ? b + side * 5 : a - 3 + i * 2, alongX ? 0 : PL_H, { pad: 0 }); for (let i = 0; i < 3; i++) k.put(h, alongX ? a + w / 2 + 0.4 : b - side + side * i * 2, alongX ? b - side + side * i * 2 : a + w / 2 + 0.4, alongX ? PL_H : 0, { pad: 0 }); if (k.rnd() < 0.5) k.put(plPick(k, ['shed', 'tree_c', 'dustbins', 'washing_line']), alongX ? a : b, alongX ? b : a, yaw, { pad: 0.2, s: 0.9 }); } p += w + 3.4 + k.rnd() * 4; } };
    row(true, 98, -1, 36, 220); row(true, 98, 1, 36, 96); row(true, 98, 1, 160, 220); row(true, 160, 1, 36, 220); row(true, 160, -1, 36, 90); row(true, 160, -1, 176, 220);
    for (let x = 24; x < 236; x += 26) { k.put('street_lamp', x, 92.4, 0, { road: true, pad: 0, zone: true }); k.put('street_lamp', x + 11, 165.6, Math.PI, { road: true, pad: 0, zone: true }); } for (let x = 30; x < 236; x += 30) k.put('power_pole', x, 104.9, PL_H, { road: true, pad: 0 });
    plStrew(k, 30, ['tree_a', 'tree_c', 'bush', 'dustbins', 'bench'], 32, 60); plStrew(k, 270, PL_TREES, 60, 122); plStrew(k, 50, ['bush', 'bin', 'bicycle', 'suitcase', 'hedge', 'pram', 'shed'], 32, 95); plLeaves(k, 120);
  },
  base(add) { plFront(add, 116, 114, 8, false, 99, [3, 4, 5], 0.7); plFront(add, 141, 114, 7, false, 99, [2, 3], 0.6); plFront(add, 126, 144, 7, true, 2, [5, 6], 0.7); add('tower', 134, 140, 0, 0.7); add('lamp', 119, 119, 0, 0.8); add('lamp', 138, 118, 0, 0.8); for (const z of [115, 116]) add('spikes', 114, z, 0, 0.7); for (const z of [118, 119]) add('wire', 143, z, 0, 0.7); add('drum', 127, 148); },
  start: [128, 138, Math.PI], marks: { arrive: [128, 138], look: [129, 144] }, idle: [], foes: [],
});

// ---------- the port: the sea in the east, the ship at the quay, and a few days of work ----------
const PL_SEA = 143;
const plPort = (): PlaceDef => ({
  name: 'The Port', roadsX: [128], roadsZ: [92], hq: 'harbour', sides: [5, 6, 7],
  build(k) {
    const boxes = ['container_a', 'container_b', 'container_c', 'container_a', 'container_open'], S = PL_SEA; k.paint(98.5, 78, S, 121.5, 'paved'); k.paint(98.5, 134.5, S, 178, 'paved'); k.paint(113, 112, S, 144, 'paved'); k.paint(S - 9, 0, S, 256, 'paved'); k.paint(S, 0, 256, 256, 'dirt'); k.paint(62, 78, 85.5, 121.5, 'paved'); k.paint(62, 134.5, 85.5, 178, 'paved');
    for (let z = -40; z < 300; z += 16) for (let x = S + 8; x < 330; x += 16) k.flat('water', x, z, 0); k.block(S + 0.5, 0, 256, 256, 2); plDashes(k, [128], [92], x => x < 112);
    // the edge of the quay, and the ship with all that belongs to it
    for (let z = 10; z < 248; z += 4) k.set('quay_edge', S - 0.5, z, 0); for (let z = 40; z < 220; z += 9) if (Math.abs(z - 128) > 8) k.set('bollard', S - 1.8, z, 0); k.set('ship', S + 4.2, 128, 0); k.set('gangway', S - 2.2, 130, 0); k.set('scaffold', S - 1.5, 118, 0);
    k.set('crane', 134, 98, 0); k.set('crane', 134, 160, 0); k.set('crane', 134, 62, 0);
    // two walls from the warehouses to the water, with the ship between them. Only the west is open
    plHall(k, 97, 108, 2, 1); plHall(k, 97, 140, 2, 1); plShut(k, ['container_a', 'container_b', 'container_c', 'container_b', 'container_a'], 113, 111.6, true, 5, 6.1, 3, PL_H); plShut(k, ['container_c', 'container_a', 'container_b', 'container_a', 'container_c'], 113, 144.6, true, 5, 6.1, 3, PL_H);
    // inside: what is needed for the work
    plStand(k, [['crate_army', 139.6, 124, 0.3], ['crate_army', 139.8, 125.2, 0.1], ['pallet', 137.6, 134.4, 0.3], ['engine_block', 138.6, 114.8, PL_H], ['pipes', 131, 114.4, 0], ['tyres_pile', 121.6, 141.6, 0.6], ['pallet', 126.4, 141.4, 0.1]]);
    plTruck(k, 111.8, 120, false); k.block(110.6, 116, 113, 124, 1); plBags(k, 113.1, 124, false, 1); plBags(k, 113.1, 129, false, 1); plBags(k, 113.1, 135, false, 2);
    // the field before the front
    plStand(k, [ ['block_army', 105, 122, PL_H], ['block_army', 105, 134.4, PL_H], ['container_open', 101, 119.4, 0.3], ['car_wreck', 98.8, 133.6, 1.2]]);
    // stacks in rows to the north and to the south, with lanes between them
    for (const [x0, z0, nx, nz] of [[104, 84, 2, 2], [104, 158, 2, 2], [66, 158, 2, 2], [104, 62, 3, 2], [104, 182, 3, 2]]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let q = 0; q < 2; q++) if (k.rnd() < 0.86) k.put(plPick(k, boxes), x0 + i * 9.6 + q * 2.7, z0 + j * 7.2, 0, { pad: 0, zone: true });
    // the big warehouses, closed for good
    plHall(k, 62, 98, 2, 2); plHall(k, 60, 60, 3, 2); plHall(k, 62, 184, 2, 3); plHall(k, 62, 138, 2, 2); plHall(k, 106, 204, 3, 2);
    plStand(k, [['timber_yard', 116, 40, 0], ['tank_fuel', 68, 86, 0], ['tank_fuel', 79, 86, 0], ['pump_station', 76, 94, 0], ['pub', 46, 116, 0], ['terrace', 28, 115.4, 0], ['house_c', 46, 141, Math.PI], ['terrace', 28, 141, Math.PI], ['shopfront_a', 105, 24, PL_H], ['container_a', 87, 113, 0.2], ['van', 94.4, 104, 3.2], ['car_a', 89.8, 76, 0.1], ['car_wreck', 78, 126.6, 1.7], ['bus', 58, 130.4, 1.65], ['car_b', 94.2, 162, 3.1], ['skip', 88, 137.6, 0], ['shed', 124, 152, Math.PI], ['sign_town', 54, 122, PL_H]]);
    // the fence of the port with a gate on the road
    for (let z = 34; z < 224; z += 2) if (Math.abs(z - 128) > 6 && z % 26 > 5) k.put('fence_iron', 58.5, z, PL_H, { pad: 0 }); for (const z of [121.6, 134.4]) k.set('gate_post', 58.5, z, 0, 1.3); plStand(k, [['barrier', 57, 124.8, PL_H], ['phone_box', 55, 135.6, 0]]);
    for (let z = 28; z < 236; z += 24) k.put('street_lamp', 86.4, z, PL_H, { road: true, pad: 0, zone: true }); for (let x = 30; x < 112; x += 24) k.put('street_lamp', x, 122.4, 0, { road: true, pad: 0, zone: true });
    const land = (x: number, z: number): boolean => x < 56; plStrew(k, 300, PL_TREES, 54, 122, land); plStrew(k, 70, ['tyres_pile', 'dustbins', 'cones', 'bin', 'skip', 'tyres_pile', 'crate_army', 'container_b', 'pallet'], 32, 90, (x, z) => x > 60 && x < 132 && Math.abs(z - 128) > 14); plLeaves(k, 40, x => x < 84);
  },
  base(add) { plFront(add, 112, 124, 16, false, 2, [7, 8, 9, 10], 0.65); add('gen', 138, 119, 0, 0.8); add('lamp', 115, 121, 0, 0.8); add('lamp', 115, 136, 0, 0.8); add('tower', 115, 129, 0, 0.6); for (const z of [135, 136, 137]) add('spikes', 110, z, 0, 0.7); },
  start: [128, 139, Math.PI], marks: { arrive: [128, 138], ship: [137.6, 130], scaffold: [139.4, 118], gate: [60, 128], look: [112, 129], view: [134.6, 130] }, idle: [], foes: [],
});

const PL_ALL: Record<Exclude<StopId, 'launch'>, (fight?: boolean) => PlaceDef> = { checkpoint: plCheckpoint, farm: plFarm, bridge: plBridge, railyard: plRailyard, village: plVillage, port: plPort };
/** A stop of act 2 and the launch site of act 3. Everything that is up to chance is drawn with k.rnd, which createWorld makes from the seed. fight = the mission that takes the place from the raiders */
export function stopPlace(id: StopId, seed: number, fight = false): PlaceDef { return id === 'launch' ? capePlace(seed, fight) : PL_ALL[id](fight); }