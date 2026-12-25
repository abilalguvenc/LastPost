// The places of act 2 where a night has to be survived: the road block, three or four stops on the way, and the port. Built with the tools of world.ts
import type { PlaceDef, PlaceTools, StopId, StructKind } from './types.ts';

const PL_ONLY: StructKind[] = ['wall', 'steel', 'gate', 'spikes', 'wire', 'drum', 'tower', 'turret', 'lamp', 'gen'], PL_H = Math.PI / 2, PL_TREES = ['tree_a', 'tree_b', 'tree_c', 'pine', 'pine', 'tree_a', 'bush', 'stump'], PL_FIR = ['pine', 'pine', 'pine', 'tree_b', 'pine', 'pine', 'pine', 'stump', 'bush'];
type PlAdd = Parameters<PlaceDef['base']>[0]; type PlRow = [string, number, number, number];
const plPick = <T,>(k: PlaceTools, a: T[]): T => a[Math.floor(k.rnd() * a.length)];
// things at fixed spots, also on the road and where people build. free = pushes in without asking
const plStand = (k: PlaceTools, list: PlRow[], free = false): void => { for (const [m, x, z, y] of list) if (free) k.set(m, x, z, y); else k.put(m, x, z, y, { road: true, zone: true, pad: 0 }); };
// n things strewn between r0 and r1 metres from the middle
const plStrew = (k: PlaceTools, n: number, names: string[], r0: number, r1: number, ok: (x: number, z: number) => boolean = () => true, pad = 0.2): void => { for (let i = 0; i < n; i++) { const a = k.rnd() * 6.283, r = Math.sqrt(r0 * r0 + k.rnd() * (r1 * r1 - r0 * r0)), x = 128 + Math.cos(a) * r, z = 128 + Math.sin(a) * r, y = k.rnd() * 6.283, s = 0.85 + k.rnd() * 0.35, m = plPick(k, names); if (ok(x, z)) k.put(m, x, z, y, { pad, s }); } };
// a row of pieces of the same length from one point on. hole = every so many pieces two are missing, so that one gets through
const plLine = (k: PlaceTools, m: string, x: number, z: number, alongX: boolean, n: number, step = 2, hole = 0, free = false): void => { for (let i = 0; i < n; i++) { if (hole && i % hole >= hole - 2) continue; const a = x + (alongX ? (i + 0.5) * step : 0), b = z + (alongX ? 0 : (i + 0.5) * step), y = alongX ? 0 : PL_H; if (free) k.set(m, a, b, y); else k.put(m, a, b, y, { pad: 0, zone: true }); } };
const plDashes = (k: PlaceTools, roadsX: number[], roadsZ: number[], ok: (x: number, z: number) => boolean = () => true): void => { for (const r of roadsX) for (let x = 12; x < 246; x += 5) if (ok(x, r) && !roadsZ.some(q => Math.abs(q - x) < 7)) k.flat('road_dash', x, r, PL_H); for (const r of roadsZ) for (let z = 12; z < 246; z += 5) if (ok(r, z) && !roadsX.some(q => Math.abs(q - z) < 7)) k.flat('road_dash', r, z, 0); };
const plLeaves = (k: PlaceTools, n: number, ok: (x: number, z: number) => boolean = () => true): void => { for (let i = 0; i < n; i++) { const x = 40 + k.rnd() * 176, z = 40 + k.rnd() * 176, y = k.rnd() * 6.283, s = 0.7 + k.rnd() * 0.9; if (ok(x, z)) k.flat('leaves', x, z, y, s); } };
// barricades in a row that somebody put up in a hurry
const plWalls = (add: PlAdd, x: number, z: number, n: number, alongX: boolean, part = 0.6): void => { for (let i = 0; i < n; i++) add('wall', alongX ? x + i : x, alongX ? z : z + i, alongX ? 0 : 1, part); };
// a hall of iron sheets, nx by nz squares of 8 m, x0 and z0 = its corner in the north west. Nobody gets in, so it is solid inside
const plHall = (k: PlaceTools, x0: number, z0: number, nx: number, nz: number): void => { const w = nx * 8, d = nz * 8; k.block(x0 + 0.5, z0 + 0.5, x0 + w - 0.5, z0 + d - 0.5, 1); for (let i = 0; i < nx * 2; i++) for (const s of [0, 1]) k.set(i % 2 ? 'hall_window' : 'hall_wall', x0 + i * 4 + 2, z0 + s * d, s ? 0 : Math.PI); for (let i = 0; i < nz * 2; i++) for (const s of [0, 1]) k.set(i % 2 ? 'hall_wall' : 'hall_window', x0 + s * w, z0 + i * 4 + 2, s ? PL_H : -PL_H); for (const x of [x0, x0 + w]) for (const z of [z0, z0 + d]) k.set('hall_post', x, z, 0); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.flat('hall_roof', x0 + i * 8 + 4, z0 + j * 8 + 4, 0); };
const plYaw = (x: number, z: number, tx = 128, tz = 128): number => Math.atan2(tx - x, tz - z);

// ---------- checkpoint 12: a road block on a country road in the woods. The beacon still burns, but not for us ----------
const plCheckpoint = (): PlaceDef => ({
  name: 'Checkpoint 12', roadsX: [139], roadsZ: [], hq: 'bunker', only: PL_ONLY,
  build(k) {
    k.paint(108, 114, 150, 134, 'dirt'); k.paint(121, 122, 135, 134.4, 'paved'); k.paint(94, 104, 110, 128, 'dirt'); plDashes(k, [139], []);
    // the two wrecks first, nothing may be in their way. Burnt ground around them
    k.paint(103, 145, 118, 159, 'dirt'); k.paint(140, 99, 155, 113, 'dirt'); k.set('heli_wreck', 109, 152, 0.7); k.set('heli_wreck', 147, 106, 2.2);
    k.set('beacon', 143, 119, 0); k.set('watchtower', 113, 118, 0.1);
    // the block on the road: one can only drive through in a curve
    plStand(k, [['block_army', 107.5, 136.4, PL_H], ['block_army', 107.5, 138.9, PL_H], ['block_army', 113.5, 141.6, PL_H], ['block_army', 113.5, 144.1, PL_H], ['block_army', 149, 141.8, PL_H], ['block_army', 149, 139.3, PL_H], ['block_army', 143, 136.2, PL_H], ['tank_trap', 101.5, 137, 0.4], ['tank_trap', 101.5, 141, 1.1], ['tank_trap', 156, 136.6, 0.2], ['tank_trap', 156, 141.2, 0.9], ['tank_trap', 104, 131, 0.7], ['tank_trap', 153, 131.5, 0.3]], true);
    // nests of sandbags, the open side to the middle
    for (const [x, z, y] of [[117, 134.5, PL_H], [139.5, 133, PL_H], [118, 122, PL_H], [138, 123.6, PL_H], [126, 116.6, 0], [129, 116.6, 0], [134.5, 145.4, 0], [122, 146, 0]]) { const s = Math.sin(y), c = Math.cos(y); k.set('sandbags', x, z, y); k.set('sandbags', x + c * 2, z - s * 2, y); }
    plStand(k, [['raider_truck', 149, 135, 1.35], ['raider_van', 119.5, 141.8, 1.75], ['raider_truck', 104, 121, 0.25], ['crate_army', 134.5, 121.5, 0.2], ['crate_army', 134.6, 122.9, 1.5], ['crate_army', 121, 121, 0.6], ['firebarrel', 136.6, 134.4, 0], ['firebarrel', 115.5, 126, 0], ['tyres_pile', 109, 129, 0.8], ['cones', 146, 143, 0.4]]);
    plStand(k, [['tent_army', 99, 108, 0], ['tent_army', 106.5, 107.5, 0.06], ['tent_army', 99.5, 118.5, PL_H], ['tent_army', 160, 124, -PL_H], ['tent_army', 160, 131.5, -PL_H], ['army_truck', 90, 134.8, 1.6], ['army_truck', 168, 142.4, 1.45], ['car_wreck', 82, 140.6, 1.9], ['raider_van', 178, 136.4, 1.4], ['car_a', 186, 141, 1.7], ['bus', 70, 141.2, 1.45], ['barrier', 95, 141.5, PL_H], ['barrier', 95, 144.2, PL_H], ['barrier', 163, 134.2, PL_H], ['sign_road', 172, 145.4, -PL_H], ['skip', 156, 114, 0.4], ['tyres_pile', 157, 118, 0.3], ['crate_army', 104, 113.4, 0], ['crate_army', 105.4, 113.6, 0.3], ['roadblock', 58, 139, PL_H]]);
    for (let x = 40; x < 236; x += 28) k.put('power_pole', x, 146.6, PL_H, { road: true, pad: 0, zone: true });
    // trees that burnt when the second one came down, then the woods, thick behind and thin where we stand
    for (const [x, z] of [[155.5, 101], [140, 97], [152, 95], [158.5, 107], [99, 156], [112, 162], [104, 162], [120, 158]]) k.put('stump', x, z, k.rnd() * 6.28, { zone: true, pad: 0, s: 1.5 });
    plStrew(k, 110, PL_FIR, 32, 56, (x, z) => Math.abs(z - 139) > 9); plStrew(k, 1000, PL_FIR, 52, 122, (x, z) => Math.abs(z - 139) > 8, 0); plStrew(k, 40, ['bush', 'stump', 'suitcase'], 32, 90); plLeaves(k, 110);
  },
  base(add) { plWalls(add, 122, 118, 5, true); plWalls(add, 113, 129, 4, false, 0.5); plWalls(add, 141, 126, 4, false); add('lamp', 131, 137, 0, 0.7); add('spikes', 111, 130, 0, 0.6); add('spikes', 111, 131, 0, 0.6); add('gen', 134, 126, 0, 0.6); },
  start: [115.4, 148.4, plYaw(115.4, 148.4)], marks: { arrive: [128.5, 140], beacon: [143, 119], wreck1: [109, 152], wreck2: [147, 106] }, idle: [],
  foes: [[119.5, 134.5], [137.5, 132.4], [120.4, 123], [136.4, 122.6], [127.5, 119], [134.5, 143.5], [146.5, 131.6], [107, 125.4]],
});

// ---------- the farm: a yard between house and barn, fields to the east, an orchard to the south west ----------
const plFarm = (): PlaceDef => ({
  name: 'Hollow Farm', roadsX: [], roadsZ: [176], hq: 'convoy', only: PL_ONLY,
  build(k) {
    k.paint(110, 110, 148, 146, 'dirt'); k.paint(148, 134, 172, 140, 'dirt'); k.paint(98, 122, 110, 134, 'dirt'); plDashes(k, [], [176]);
    // ploughed fields: a strip of earth, a strip of grass
    for (let x = 184; x < 236; x += 3) k.paint(x, 84, x + 2, 176, 'dirt'); for (let z = 171; z < 226; z += 3) k.paint(114, z, 168, z + 2, 'dirt'); for (let z = 34; z < 77; z += 3) k.paint(118, z, 168, z + 2, 'dirt');
    plStand(k, [['hill_farm', 126, 87, 0], ['house_b', 90, 121, PL_H], ['haystack', 88, 135, 0.7], ['haystack', 84, 131, 1.9], ['shed', 91, 131, PL_H], ['silo', 99.5, 103, 0.3], ['silo', 93.5, 106, 1.2], ['shed', 152, 97, -0.4], ['water_tower', 82, 100, 0], ['tractor', 104, 138, 2.4], ['tractor', 196, 118, 0.02], ['haystack', 106, 112, 0.4], ['haystack', 149, 150, 1.2], ['haystack', 101, 145, 0.8], ['car_c', 146, 112.5, 1.1], ['van', 160, 142.5, 1.4], ['car_wreck', 178, 152, 0.3], ['skip', 100, 116.5, PL_H], ['dustbins', 137, 97.5, 0.2], ['bench', 121, 97.2, 0], ['barrow', 112, 121, 0.6], ['tyres_pile', 112.4, 108, 0.4], ['sign_town', 170, 131, -PL_H], ['washing_line', 142.5, 101, 0.3], ['bicycle', 116.5, 97, 1.4]]);
    for (const [x, z] of [[190, 100], [198, 104], [208, 98], [214, 112], [204, 126], [192, 140], [212, 142], [200, 156], [220, 128], [128, 178], [140, 184], [152, 176], [134, 196], [150, 200]]) k.put('haystack', x + k.rnd() * 3, z + k.rnd() * 3, k.rnd() * 6, { pad: 1 });
    // fences and hedges around the yard, always with holes in them
    plLine(k, 'fence_wood', 108, 106.5, true, 22, 2, 7); plLine(k, 'fence_wood', 153.5, 104, false, 14, 2, 6); plLine(k, 'fence_wood', 153.5, 141, false, 7, 2, 6); plLine(k, 'fence_wood', 108, 151.5, true, 21, 2, 6); plLine(k, 'wall_brick', 108.5, 137, false, 6, 2, 0);
    plLine(k, 'hedge', 182.5, 84, false, 46, 2, 7); plLine(k, 'hedge', 112, 168.5, true, 28, 2, 7); plLine(k, 'hedge', 116, 79.5, true, 28, 2, 6); plLine(k, 'hedge', 169.5, 60, false, 32, 2, 7); plLine(k, 'fence_wood', 62, 86, false, 34, 2, 6); plLine(k, 'fence_wood', 70, 153.5, true, 17, 2, 6);
    // the orchard stands in rows
    for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) if (k.rnd() < 0.9) k.put(k.rnd() < 0.8 ? 'tree_a' : 'tree_c', 66 + i * 7, 159 + j * 7, k.rnd() * 6.28, { pad: 0, s: 0.62 + k.rnd() * 0.1 });
    for (let z = 20; z < 240; z += 30) k.put('power_pole', 183.2, z, 0, { road: true, pad: 0 });
    const field = (x: number, z: number): boolean => !(x > 180 && x < 238 && z > 80 && z < 180) && !(x > 110 && x < 172 && z > 166) && !(x > 114 && x < 172 && z < 80 && z > 30) && !(x > 60 && x < 106 && z > 154 && z < 208);
    plStrew(k, 26, ['tree_a', 'tree_c', 'bush', 'bush'], 34, 62, field); plStrew(k, 260, PL_TREES, 62, 122, field); plStrew(k, 30, ['bin', 'tyres_pile', 'bush', 'suitcase', 'haystack'], 32, 70, field); plLeaves(k, 90, field);
  },
  base(add) { plWalls(add, 118, 141, 6, true); plWalls(add, 138, 120, 4, false, 0.5); add('lamp', 134, 137, 0, 0.8); add('spikes', 126, 115, 0, 0.7); add('spikes', 127, 115, 0, 0.7); add('spikes', 128, 115, 0, 0.7); add('tower', 115, 114, 0, 0.6); },
  start: [128, 141, Math.PI], marks: { arrive: [129, 140] }, idle: [], foes: [],
});

// ---------- the bridge: the river to the north, one way over it ----------
const PL_BR = 140;   // the road over the bridge
const plBridge = (): PlaceDef => ({
  name: 'Cold River Bridge', roadsX: [166], roadsZ: [PL_BR], hq: 'convoy', only: PL_ONLY,
  build(k) {
    const l = PL_BR - 5, r = PL_BR + 5; k.paint(0, 82, 256, 106, 'dirt'); k.paint(PL_BR - 4.5, 80, PL_BR + 4.5, 108, 'road'); k.paint(120, 118, 136, 134, 'dirt'); k.paint(l, 85, l + 1, 103, 'paved'); k.paint(r - 1, 85, r, 103, 'paved');
    for (let x = l - 8; x > -40; x -= 16) k.flat('water', x, 94, 0); for (let x = r + 8; x < 300; x += 16) k.flat('water', x, 94, 0); k.block(0, 86, l, 102, 2); k.block(r, 86, 256, 102, 2); plDashes(k, [166], [PL_BR]);
    // the bridge has walls of stone, with a pillar at each end
    for (let z = 85; z < 104; z += 2) { k.set('wall_brick', l + 0.4, z, PL_H); k.set('wall_brick', r - 0.4, z, PL_H); } for (const z of [83.6, 94, 104.4]) for (const x of [l + 0.4, r - 0.4]) k.set('gate_post', x, z, 0, 1.25);
    plStand(k, [['street_lamp', l - 0.6, 107, PL_H], ['street_lamp', r + 0.6, 81, -PL_H], ['car_b', 137.8, 91, 0.2], ['car_wreck', 142, 80, 2.9], ['bus', 142.2, 66, 0.12], ['van', 137.6, 74, 3.3], ['car_a', 142.4, 113.6, 0.5], ['block_army', 137.4, 106.5, 0.1], ['sandbags', 143, 107, 0], ['tank_trap', 134.4, 106.4, 0.5], ['army_truck', 143, 146, 0.06], ['car_c', 137.4, 154, 3.2], ['barrier', 150.4, 112, 0.4], ['sign_road', 146.4, 121, 0], ['sign_town', 133, 80, 0], ['bench', 112, 105, Math.PI], ['bench', 160, 105, Math.PI], ['crate_army', 121, 119.6, 0.4], ['tyres_pile', 120, 137, 0.4], ['suitcase', 146, 135, 1], ['cones', 139, 118, 0.7]]);
    plStand(k, [['house_b', 92, 118, PL_H], ['corner_shop', 172, 118, -PL_H], ['house_d', 176, 138, -PL_H], ['shed', 96, 131, 1.4], ['bus_shelter', 150, 159.4, Math.PI], ['house_a', 118, 176.5, 0], ['ruin_b', 158, 176.5, 0], ['house_c', 96, 177, 0], ['terrace', 120, 68, PL_H], ['pub', 160, 66, -PL_H], ['ruin_a', 160, 48, -PL_H], ['house_b', 118, 46, PL_H], ['phone_box', 133.4, 73, PL_H], ['car_a', 104, 163.4, 1.5], ['car_b', 176, 168.6, 1.7], ['tractor', 80, 163, 1.4]]);
    plLine(k, 'wall_brick', 102.5, 113.5, false, 6, 2, 0); plLine(k, 'fence_iron', 146, 105.5, true, 22, 2, 8); plLine(k, 'fence_iron', 90, 105.5, true, 22, 2, 8); plLine(k, 'hedge', 104, 157.5, true, 14, 2, 6); plLine(k, 'hedge', 152, 150, false, 5, 2, 0); plLine(k, 'fence_wood', 100, 82.5, true, 15, 2, 0); plLine(k, 'fence_wood', 146, 82.5, true, 15, 2, 0);
    for (let x = 14; x < 246; x += 3 + k.rnd() * 5) { const up = k.rnd() < 0.5, z = up ? 84.6 : 103.4; if (Math.abs(x - PL_BR) > 10) k.put(plPick(k, ['bush', 'bush', 'stump', 'tree_b']), x, z, k.rnd() * 6.28, { zone: true, pad: 0, s: 0.7 + k.rnd() * 0.3 }); }
    for (let x = 20; x < 240; x += 30) k.put('power_pole', x, 173, PL_H, { road: true, pad: 0 });
    const land = (x: number, z: number): boolean => z < 78 || z > 108; plStrew(k, 40, ['tree_a', 'tree_c', 'bush', 'pine'], 34, 60, land); plStrew(k, 330, PL_TREES, 58, 122, land); plStrew(k, 40, ['dustbins', 'bin', 'bicycle', 'suitcase', 'hedge', 'bush'], 32, 80, land); plLeaves(k, 80, land);
  },
  base(add) { plWalls(add, 134, 112, 5, true); plWalls(add, 116, 124, 4, false, 0.5); add('lamp', 133, 118, 0, 0.8); add('wire', 135, 109, 0, 0.7); add('wire', 137, 109, 0, 0.7); add('wire', 138, 109, 0, 0.7); add('spikes', 140, 110, 0, 0.6); add('spikes', 141, 110, 0, 0.6); add('drum', 147, 109); },
  start: [128, 141, Math.PI], marks: { arrive: [128, 140], bridge: [PL_BR, 100] }, idle: [], foes: [],
});

// ---------- the railyard: rows of goods wagons with gaps between them ----------
const plRailyard = (): PlaceDef => ({
  name: 'Railyard', roadsX: [], roadsZ: [84], hq: 'convoy', only: PL_ONLY,
  build(k) {
    const rails = [52, 60, 92, 99, 118.5, 148, 155, 162, 196, 203], names = ['container_a', 'container_b', 'container_c', 'container_a', 'container_open', 'container_b']; k.paint(94, 88, 168, 168, 'dirt'); k.paint(88.5, 122, 124, 134, 'road'); k.paint(118, 122, 138, 136, 'paved'); plDashes(k, [], [84]);
    // the bed, a sleeper every other metre and two rails
    for (const z of rails) { for (let x = 8; x < 248; x++) if (Math.abs(x + 0.5 - 84) > 4.5) k.paint(x, z - 2, x + 1, z + 2, x % 2 === 0 ? 'road' : 'dirt'); for (let x = 12; x < 246; x += 4) for (const q of [-0.8, 0.8]) k.flat('road_dash', x, z + q, PL_H, 2); }
    plHall(k, 62, 104, 2, 1); plHall(k, 172, 72, 3, 2); plHall(k, 54, 168, 2, 3);   // the engine sheds
    // the wagons. Between two of them there is always room for a man, and every third time for a crowd
    for (const z of rails) { if (z === 118.5) continue; let x = 16 + k.rnd() * 5, n = 0; while (x < 238) { const away = Math.abs(x - 84) > 10 && Math.hypot(x - 128, z - 128) < 113, open = Math.abs(x - 128) < 5 || k.rnd() < (Math.abs(z - 128) < 40 ? 0.3 : 0.42); if (away && !open) k.put(plPick(k, names), x, z, PL_H, { zone: true, pad: 0 }); n++; x += n % 3 ? 7.6 : 11; } }
    plStand(k, [['corner_shop', 72.6, 124, PL_H], ['timber_yard', 182, 128, -PL_H], ['shed', 98, 138, PL_H], ['shed', 160, 141, -PL_H], ['water_tower', 163, 108, 0], ['container_open', 109, 126, 0.12], ['container_b', 146.5, 131, 0.05], ['container_c', 150, 121.6, PL_H], ['container_a', 112, 107, PL_H], ['container_a', 139, 142.4, PL_H], ['van', 100, 126, 1.5], ['army_truck', 86.4, 140, 0.05], ['car_wreck', 81.6, 156, 3.3], ['car_c', 82, 100, 0.2], ['bus', 86.6, 78, 0.1], ['skip', 104.4, 141, 0.2], ['barrier', 91, 121, PL_H], ['tyres_pile', 116.6, 137.8, 0.5], ['pallet', 135.6, 137.4, 0.2], ['crate_army', 119.4, 122, 0.4], ['crate_army', 136, 122.4, 1.2], ['dustbins', 96, 142, 1.5], ['tank_fuel', 170, 178, 0], ['tank_fuel', 181, 178, 0], ['pump_station', 163, 172, 0], ['pipes', 163, 180, 0], ['sign_road', 90, 134.6, 0], ['firebarrel', 133, 141, 0], ['engine_block', 166, 142.6, 0.1]]);
    plLine(k, 'fence_iron', 60, 170.5, true, 60, 2, 9); plLine(k, 'fence_iron', 96, 84.5, true, 40, 2, 9); for (const z of [88.5, 106, 151.5, 166]) for (const x of [106, 150]) k.put('street_lamp', x, z, z < 128 ? 0 : Math.PI, { zone: true, pad: 0, road: true }); for (let x = 24; x < 236; x += 30) k.put('power_pole', x, 65.5, PL_H, { road: true, pad: 0 });
    const off = (x: number, z: number): boolean => rails.every(r => Math.abs(z - r) > 4) && !(x > 94 && x < 168 && z > 86 && z < 168); plStrew(k, 300, PL_TREES, 64, 122, (x, z) => off(x, z) && (z < 48 || z > 168 || k.rnd() < 0.3)); plStrew(k, 70, ['tyres_pile', 'bush', 'dustbins', 'skip', 'bush', 'stump', 'cones'], 32, 80, (x, z) => rails.every(r => Math.abs(z - r) > 3)); plLeaves(k, 40);
  },
  base(add) { plWalls(add, 118, 141, 5, true); plWalls(add, 141, 127, 4, false, 0.5); add('lamp', 133, 120, 0, 0.8); add('spikes', 125, 116, 0, 0.6); add('spikes', 126, 116, 0, 0.6); add('spikes', 127, 116, 0, 0.6); add('steel', 142, 123, 1, 0.6); add('steel', 142, 124, 1, 0.6); add('drum', 139, 115); },
  start: [128, 141, Math.PI], marks: { arrive: [128, 139] }, idle: [], foes: [],
});

// ---------- the village: a small crossing, a chapel, gardens behind low walls ----------
const plVillage = (): PlaceDef => ({
  name: 'Aldby Village', roadsX: [112], roadsZ: [148], hq: 'convoy', only: PL_ONLY,
  build(k) {
    const homes = ['house_a', 'house_b', 'house_c', 'house_d', 'house_b', 'terrace', 'house_c', 'ruin_a', 'house_d', 'shopfront_b'];
    k.paint(116, 118, 141.4, 138, 'paved'); k.paint(139, 105.5, 157, 118.5, 'road'); plDashes(k, [112], [148]); for (const [x, z, y] of [[139.6, 112, PL_H], [156.4, 112, PL_H], [148, 103.6, 0], [148, 120.4, 0]] as [number, number, number][]) k.flat('road_stop', x, z, y); k.flat('zebra', 148, 124, 0);
    // the chapel with its graves, the pub and the shop at the crossing, then houses on both sides of both streets
    plStand(k, [['chapel', 94, 136, PL_H], ['pub', 164.4, 130, -PL_H], ['corner_shop', 166, 97, -0.8], ['shopfront_a', 127, 98.4, 0], ['school', 163, 160, -PL_H], ['bus_shelter', 121, 105, Math.PI], ['phone_box', 141, 119.6, -PL_H], ['post_box', 155, 119, 0], ['bus', 150.4, 138, 0.14], ['car_a', 134, 114.4, 1.7], ['car_wreck', 118, 109.8, 1.2], ['car_b', 145.6, 98, 0.1], ['van', 100, 114.2, 1.5], ['ambulance', 150, 168, 3.0], ['car_c', 146, 184, 0.1], ['car_a', 176, 109.8, 1.6], ['bench', 120, 120.4, 0], ['bench', 137, 120.4, 0], ['tree_a', 112.5, 122.5, 0.5], ['tree_c', 113, 144, 1.9], ['sign_town', 188, 118.6, -PL_H], ['skip', 137, 146, 0.1], ['dustbins', 154.6, 138, 1.5], ['bicycle', 141.6, 130, 0.2], ['pram', 119, 140, 0.8], ['suitcase', 121.4, 141.6, 0.4]]);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) if (k.rnd() < 0.85) k.put('grave', 84 + i * 3.4, 150 + j * 3.4, PL_H * 2 + (k.rnd() - 0.5) * 0.3, { pad: 0, zone: true });
    plLine(k, 'wall_brick', 82, 147.4, true, 11, 2, 6); plLine(k, 'wall_brick', 82, 164.6, true, 11, 2, 6); plLine(k, 'wall_brick', 104.5, 148, false, 8, 2, 5);
    const row = (alongX: boolean, road: number, side: 1 | -1, from: number, to: number): void => { let p = from + k.rnd() * 3; while (p < to) { const m = plPick(k, homes), w = m === 'terrace' ? 16 : 10.2, q = road + side * (12.6 + k.rnd() * 1.6), yaw = alongX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -PL_H : PL_H), a = p + w / 2; if (k.put(m, alongX ? a : q, alongX ? q : a, yaw, { pad: 0.6 })) { const b = road + side * 21, h = plPick(k, ['hedge', 'fence_wood', 'hedge', 'wall_brick']); for (let i = 0; i < 4; i++) k.put(h, alongX ? a - 3 + i * 2 : b + side * 5, alongX ? b + side * 5 : a - 3 + i * 2, alongX ? 0 : PL_H, { pad: 0 }); for (let i = 0; i < 3; i++) k.put(h, alongX ? a + w / 2 + 0.4 : b - side + side * i * 2, alongX ? b - side + side * i * 2 : a + w / 2 + 0.4, alongX ? PL_H : 0, { pad: 0 }); if (k.rnd() < 0.5) k.put(plPick(k, ['shed', 'tree_c', 'dustbins', 'washing_line']), alongX ? a : b, alongX ? b : a, yaw, { pad: 0.2, s: 0.9 }); } p += w + 3.4 + k.rnd() * 4; } };
    row(true, 112, -1, 36, 140); row(true, 112, -1, 160, 220); row(true, 112, 1, 36, 96); row(true, 112, 1, 160, 220); row(false, 148, -1, 36, 100); row(false, 148, 1, 36, 100); row(false, 148, -1, 160, 220); row(false, 148, 1, 172, 220);
    plLine(k, 'wall_brick', 112, 150.5, true, 14, 2, 6); plLine(k, 'hedge', 106.5, 124, false, 6, 2, 0);
    for (let x = 24; x < 236; x += 26) k.put('street_lamp', x, 106.4, 0, { road: true, pad: 0, zone: true }); for (let z = 30; z < 236; z += 27) k.put('street_lamp', 153.6, z, -PL_H, { road: true, pad: 0, zone: true }); for (let x = 30; x < 236; x += 30) k.put('power_pole', x, 118.9, PL_H, { road: true, pad: 0 });
    plStrew(k, 30, ['tree_a', 'tree_c', 'bush', 'dustbins', 'bench'], 32, 60); plStrew(k, 270, PL_TREES, 60, 122); plStrew(k, 50, ['bush', 'bin', 'bicycle', 'suitcase', 'hedge', 'pram', 'shed'], 32, 95); plLeaves(k, 120);
  },
  base(add) { plWalls(add, 118, 145, 6, true); plWalls(add, 138, 124, 4, false, 0.5); add('lamp', 134, 119, 0, 0.8); add('gate', 124, 145, 0, 0.6); add('spikes', 125, 116, 0, 0.6); add('spikes', 126, 116, 0, 0.6); add('spikes', 127, 116, 0, 0.6); add('wire', 112, 130, 0, 0.7); add('wire', 112, 131, 0, 0.7); },
  start: [128, 141, Math.PI], marks: { arrive: [128, 140] }, idle: [], foes: [],
});

// ---------- the port: the sea in the east, the ship at the quay, and a few days of work ----------
const PL_SEA = 157;
const plPort = (): PlaceDef => ({
  name: 'The Port', roadsX: [152], roadsZ: [110], hq: 'harbour',
  build(k) {
    const boxes = ['container_a', 'container_b', 'container_c', 'container_a', 'container_open']; k.paint(74, 82, 105.5, 147.5, 'paved'); k.paint(114.5, 82, PL_SEA, 147.5, 'paved'); k.paint(74, 156.5, 105.5, 178, 'paved'); k.paint(114.5, 156.5, PL_SEA, 178, 'paved'); k.paint(148, 0, PL_SEA, 256, 'paved'); k.paint(PL_SEA, 0, 256, 256, 'dirt');
    for (let z = -40; z < 300; z += 16) for (let x = PL_SEA + 8; x < 330; x += 16) k.flat('water', x, z, 0); k.block(157.5, 0, 256, 256, 2); plDashes(k, [152], [110], x => x < 144);
    // the edge of the quay, and the ship with all that belongs to it
    for (let z = 10; z < 248; z += 4) k.set('quay_edge', 156.5, z, 0); for (let z = 40; z < 220; z += 9) if (Math.abs(z - 128) > 8) k.set('bollard', 155.2, z, 0); k.set('ship', 161.2, 128, 0); k.set('gangway', 154.8, 130, 0); k.set('scaffold', 155.5, 118, 0);
    k.set('crane', 149, 100, 0); k.set('crane', 149, 164, 0); k.set('crane', 149, 60, 0);
    // what people may use as cover, close to the middle
    plStand(k, [['container_b', 118, 112, PL_H], ['container_a', 125.6, 112.4, PL_H], ['container_c', 121, 144, 0.1], ['container_open', 138, 107, PL_H], ['army_truck', 107.6, 124, 0.06], ['block_army', 105, 137, PL_H], ['block_army', 105, 140, PL_H], ['sandbags', 137, 142.4, 0], ['sandbags', 139, 142.4, 0], ['crate_army', 143, 122, 0.3], ['crate_army', 143.2, 123.4, 0.1], ['pallet', 146, 135, 0.3], ['engine_block', 145.6, 113.6, 0.4], ['tyres_pile', 137, 116, 0.6], ['pipes', 149, 110, PL_H]]);
    // stacks in rows to the north and to the south, with lanes between them
    for (const [x0, z0, nx, nz] of [[118, 88, 3, 2], [118, 166, 3, 2], [84, 164, 3, 2], [118, 66, 3, 2], [118, 186, 3, 2]]) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let q = 0; q < 2; q++) if (k.rnd() < 0.86) k.put(plPick(k, boxes), x0 + i * 9.6 + q * 2.7, z0 + j * 7.2, 0, { pad: 0, zone: true });
    // the big warehouses, closed for good
    plHall(k, 78, 104, 2, 3); plHall(k, 78, 60, 3, 2); plHall(k, 84, 190, 2, 3); plHall(k, 78, 130, 2, 2); plHall(k, 120, 206, 3, 2);
    plStand(k, [['timber_yard', 132, 40, 0], ['tank_fuel', 86, 90, 0], ['tank_fuel', 97, 90, 0], ['pump_station', 92, 98, 0], ['pub', 58, 142, 0], ['terrace', 40, 141.4, 0], ['house_c', 58, 163, Math.PI], ['terrace', 40, 163, Math.PI], ['shopfront_a', 121, 24, PL_H], ['container_a', 99, 124, 0.2], ['van', 112.4, 98, 3.2], ['car_a', 107.8, 76, 0.1], ['car_wreck', 88, 149.6, 1.7], ['bus', 62, 154, 1.65], ['car_b', 112.2, 176, 3.1], ['skip', 101, 158.6, 0], ['shed', 140, 160, Math.PI], ['bin', 134, 146, 0], ['sign_town', 70, 146, PL_H], ['freezer', 116, 130, PL_H]]);
    // the fence of the port with a gate on the road
    for (let z = 34; z < 224; z += 2) if (Math.abs(z - 152) > 6 && z % 26 > 5) k.put('fence_iron', 74.5, z, PL_H, { pad: 0 }); for (const z of [145.6, 158.4]) k.set('gate_post', 74.5, z, 0, 1.3); plStand(k, [['barrier', 73, 148.8, PL_H], ['phone_box', 71, 159.6, 0]]);
    for (let z = 28; z < 236; z += 24) k.put('street_lamp', 104.4, z, PL_H, { road: true, pad: 0, zone: true }); for (let x = 30; x < 150; x += 24) k.put('street_lamp', x, 146.4, 0, { road: true, pad: 0, zone: true });
    const land = (x: number, z: number): boolean => x < 72; plStrew(k, 300, PL_TREES, 54, 122, land); plStrew(k, 70, ['tyres_pile', 'dustbins', 'cones', 'bin', 'skip', 'tyres_pile', 'crate_army', 'container_b', 'pallet'], 32, 90, x => x > 76 && x < 146); plLeaves(k, 40, x => x < 100);
  },
  base(add) { plWalls(add, 114, 139, 6, true); plWalls(add, 113, 119, 5, false, 0.5); add('gen', 134, 121, 0, 0.8); add('lamp', 134, 138, 0, 0.8); add('lamp', 121, 119, 0, 0.8); add('spikes', 111, 121, 0, 0.7); add('spikes', 111, 122, 0, 0.7); },
  start: [128, 141, Math.PI], marks: { arrive: [129, 140], ship: [151, 130], scaffold: [153.4, 118], gate: [76, 152] }, idle: [], foes: [],
});

const PL_ALL: Record<StopId, () => PlaceDef> = { checkpoint: plCheckpoint, farm: plFarm, bridge: plBridge, railyard: plRailyard, village: plVillage, port: plPort };
/** A stop of act 2. Everything that is up to chance is drawn with k.rnd, which createWorld makes from the seed. */
export function stopPlace(id: StopId, seed: number): PlaceDef { void seed; return PL_ALL[id](); }
