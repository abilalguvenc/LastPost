// Every number that decides how the game plays. Change them here.
import type { AmmoId, Cost, Difficulty, PlaceId, RecipeId, RoleId, StructKind, TraitId, UpgradeId, WeaponId } from './types.ts';

export const RES_NAMES = { wood: 'Wood', scrap: 'Scrap', food: 'Food', chem: 'Chemicals', parts: 'Parts' } as const;
export const DAY_START = 7, DAY_END = 19, SECONDS_PER_HOUR = 14, LAST_NIGHT = 10;
// the three sorts of townspeople: as always, fast (one bullet, but it hits hard), in armour (slow, the helmet has to go first). hp, v = metres a second, size: [least, how much more at most]
// pause = seconds between two bites, wall = damage to walls, helm = what the helmet holds, cost = what one of them costs the director
export const BREEDS = [
  { hp: [22, 28], v: [4.182, 1.836], size: [0.93, 0.14], bite: 3, pause: [0.78, 0.25], wall: 3, helm: 0, cost: 1 },
  { hp: [12, 6], v: [7.0, 0.7], size: [0.92, 0.06], bite: 7, pause: [0.70, 0.20], wall: 2, helm: 0, cost: 1 },
  { hp: [100, 30], v: [2.1, 0.4], size: [1.0, 0.06], bite: 5, pause: [1.2, 0.3], wall: 9, helm: 190, cost: 3 },
];
export const HURT_LIMIT = 35;   // below this health a person cannot fight or travel

export interface StructDef { name: string; text: string; w: number; d: number; h: number; hp: number; cost: Cost; solid: boolean; power: number; line: boolean; group: 'defence' | 'base' }
// w, d = footprint in metres, h = how high you stand on it, power > 0 makes power, power < 0 needs it, line = drag to place a row
export const STRUCTS: Record<StructKind, StructDef> = {
  hq: { name: 'Post 7', text: 'The petrol station. If it falls, the game is over.', w: 8, d: 6, h: 3.6, hp: 3400, cost: {}, solid: true, power: 0, line: false, group: 'base' },
  wall: { name: 'Barricade', text: 'Planks and doors. You can shoot over it. A big enough crowd climbs over.', w: 1, d: 1, h: 1.25, hp: 240, cost: { wood: 2 }, solid: true, power: 0, line: true, group: 'defence' },
  steel: { name: 'Steel wall', text: 'Three times as strong as a barricade and safe from gas. Goes right over one.', w: 1, d: 1, h: 1.25, hp: 720, cost: { scrap: 1 }, solid: true, power: 0, line: true, group: 'defence' },
  gate: { name: 'Gate', text: 'Your people walk through it. The infected have to break it.', w: 3, d: 1, h: 1.25, hp: 520, cost: { wood: 6, scrap: 4 }, solid: true, power: 0, line: false, group: 'defence' },
  spikes: { name: 'Spikes', text: 'Hurts everything that stands on it. Put it right against a wall. Wears out.', w: 1, d: 1, h: 0, hp: 160, cost: { wood: 3 }, solid: false, power: 0, line: true, group: 'defence' },
  wire: { name: 'Barbed wire', text: 'Slows the infected to a crawl.', w: 1, d: 1, h: 0, hp: 140, cost: { scrap: 2 }, solid: false, power: 0, line: true, group: 'defence' },
  drum: { name: 'Fuel drum', text: 'Shoot it when they stand around it.', w: 1, d: 1, h: 1, hp: 30, cost: { scrap: 3, chem: 2 }, solid: true, power: 0, line: false, group: 'defence' },
  tower: { name: 'Watchtower', text: 'Two guards see further and shoot better from here. You can climb it.', w: 2, d: 2, h: 3.4, hp: 800, cost: { wood: 14, scrap: 4 }, solid: true, power: 0, line: false, group: 'defence' },
  turret: { name: 'Sentry gun', text: 'Shoots by itself as long as it has power.', w: 1, d: 1, h: 1.1, hp: 260, cost: { scrap: 16, parts: 5 }, solid: true, power: -2, line: false, group: 'defence' },
  lamp: { name: 'Floodlight', text: 'Guards shoot far at whatever stands in its light. Without it they see 17 m.', w: 1, d: 1, h: 3.6, hp: 130, cost: { scrap: 5, parts: 2 }, solid: true, power: -1, line: false, group: 'defence' },
  gen: { name: 'Generator', text: 'Power for six floodlights or three sentry guns. Protect it.', w: 2, d: 2, h: 1.3, hp: 320, cost: { scrap: 12, parts: 4 }, solid: true, power: 6, line: false, group: 'base' },
  farm: { name: 'Garden', text: 'Grows food if somebody looks after it for a few hours a day.', w: 4, d: 3, h: 0, hp: 120, cost: { wood: 8 }, solid: false, power: 0, line: false, group: 'base' },
  bunk: { name: 'Bunkhouse', text: 'Beds for four more people.', w: 5, d: 4, h: 3, hp: 700, cost: { wood: 20, scrap: 6 }, solid: true, power: 0, line: false, group: 'base' },
  shop: { name: 'Workshop', text: 'Crafting goes twice as fast. Needed for guns and upgrades.', w: 5, d: 4, h: 3, hp: 700, cost: { wood: 14, scrap: 12 }, solid: true, power: 0, line: false, group: 'base' },
  armoury: { name: 'Armoury', text: 'Free ammunition and bombs every evening. Click it to choose which.', w: 3, d: 3, h: 2.6, hp: 600, cost: { wood: 10, scrap: 10 }, solid: true, power: 0, line: false, group: 'base' },
  clinic: { name: 'Clinic', text: 'People heal three times as fast. Free first-aid kits every evening.', w: 4, d: 4, h: 3, hp: 600, cost: { wood: 12, scrap: 6, chem: 6 }, solid: true, power: 0, line: false, group: 'base' },
  mast: { name: 'Radio mast', text: 'Brings more strangers. Tells you early where a horde comes from.', w: 2, d: 2, h: 9, hp: 260, cost: { scrap: 12, parts: 3 }, solid: true, power: 0, line: false, group: 'base' },
};
export const BUILD_ORDER: StructKind[] = ['wall', 'steel', 'gate', 'spikes', 'wire', 'drum', 'tower', 'turret', 'lamp', 'gen', 'farm', 'bunk', 'shop', 'armoury', 'clinic', 'mast'];
export const BASE_BEDS = 5, BUNK_BEDS = 4, FARM_WORKERS = 2;
// The armoury: rounds in one crate
export const FREE_BOMBS = { molotov: [2, 3, 4], clock: [1, 1, 2], medkit: [2, 3, 4] } as const;   // every evening, by level of the armoury and of the clinic
export const ARM_CRATE: Record<AmmoId, number> = { shell: 18, light: 100, heavy: 45 };
// Buildings that can be improved twice. cost = price of level 2 and of level 3, n = what every level gives, gain = the same in words
export interface LevelDef { cost: [Cost, Cost]; n: [number, number, number]; gain: [string, string, string] }
export const LEVELS: Partial<Record<StructKind, LevelDef>> = {
  armoury: { cost: [{ scrap: 12, chem: 8 }, { scrap: 20, chem: 14, parts: 4 }], n: [6, 9, 13], gain: ['6 crates, 3 bombs', '9 crates, 4 bombs', '13 crates, 6 bombs'] },
  farm: { cost: [{ wood: 10, chem: 4 }, { wood: 16, chem: 8 }], n: [1, 1.5, 2], gain: ['About 3 food a day', 'About 5 food a day', 'About 6 food a day'] },
  bunk: { cost: [{ wood: 12, scrap: 4 }, { wood: 18, scrap: 8 }], n: [BUNK_BEDS, 6, 8], gain: ['4 beds', '6 beds', '8 beds'] },
  shop: { cost: [{ scrap: 14, parts: 4 }, { scrap: 22, parts: 8 }], n: [2, 3, 4], gain: ['Crafting twice as fast', 'Crafting three times as fast', 'Crafting four times as fast'] },
  clinic: { cost: [{ wood: 8, chem: 6 }, { wood: 14, chem: 10 }], n: [3, 4.5, 6], gain: ['Heals 3 times as fast, 2 kits', 'Heals 4.5 times as fast, 3 kits', 'Heals 6 times as fast, 4 kits'] },
  gen: { cost: [{ scrap: 10, parts: 3 }, { scrap: 18, parts: 6 }], n: [6, 9, 13], gain: ['Power 6', 'Power 9', 'Power 13'] },
  turret: { cost: [{ scrap: 12, parts: 4 }, { scrap: 20, parts: 8 }], n: [8, 11, 15], gain: ['8 shots a second', '11 shots a second', '15 shots a second'] },
};
/** What this building gives at its level, 0 = it has no levels. */
export const levelGain = (b: { kind: StructKind; lvl?: number }): number => { const l = LEVELS[b.kind]; return l ? l.n[(b.lvl ?? 1) - 1] : 0; };

export interface WeaponDef { name: string; damage: number; pellets: number; rpm: number; auto: boolean; mag: number; ammo: AmmoId | null; reload: number; spread: number; kick: number; pierce: number; knock: number; range: number }
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: { name: 'Pistol', damage: 30, pellets: 1, rpm: 400, auto: false, mag: 12, ammo: null, reload: 1.25, spread: 0.6, kick: 1.1, pierce: 1, knock: 0.5, range: 70 },
  shotgun: { name: 'Shotgun', damage: 19, pellets: 9, rpm: 82, auto: false, mag: 8, ammo: 'shell', reload: 2.6, spread: 3.6, kick: 4.2, pierce: 2, knock: 1.5, range: 30 },
  smg: { name: 'Submachine gun', damage: 24, pellets: 1, rpm: 820, auto: true, mag: 36, ammo: 'light', reload: 1.7, spread: 1.3, kick: 0.75, pierce: 1, knock: 0.4, range: 60 },
  rifle: { name: 'Army rifle', damage: 52, pellets: 1, rpm: 620, auto: true, mag: 30, ammo: 'heavy', reload: 2.1, spread: 0.7, kick: 1.25, pierce: 3, knock: 0.8, range: 110 },
};
export const HEAD_BONUS = 4;

export interface RecipeDef { name: string; text: string; cost: Cost; work: number; gives: number; once: boolean; needsShop: boolean; needs?: RecipeId; group: 'ammo' | 'throw' | 'gun' }
export const RECIPES: Record<RecipeId, RecipeDef> = {
  shell: { name: 'Shotgun shells', text: '18 shells', cost: { scrap: 2, chem: 1 }, work: 1, gives: 18, once: false, needsShop: false, group: 'ammo' },
  light: { name: 'Light rounds', text: '100 rounds for the submachine gun', cost: { scrap: 2, chem: 1 }, work: 1, gives: 100, once: false, needsShop: false, group: 'ammo' },
  heavy: { name: 'Heavy rounds', text: '45 rounds for the army rifle', cost: { scrap: 3, chem: 2 }, work: 1.5, gives: 45, once: false, needsShop: false, group: 'ammo' },
  molotov: { name: 'Petrol bomb', text: 'Burns a piece of street for 12 seconds', cost: { chem: 2, wood: 1 }, work: 1, gives: 1, once: false, needsShop: false, group: 'throw' },
  clock: { name: 'Clock bomb', text: 'Rings, pulls the crowd in, then explodes', cost: { scrap: 3, chem: 2, parts: 1 }, work: 1.5, gives: 1, once: false, needsShop: false, group: 'throw' },
  medkit: { name: 'First-aid kit', text: 'Heals 60', cost: { chem: 3 }, work: 1, gives: 1, once: false, needsShop: false, group: 'throw' },
  smg: { name: 'Submachine gun', text: 'Fast, light, forgiving', cost: { scrap: 12, parts: 3 }, work: 4, gives: 1, once: true, needsShop: true, group: 'gun' },
  rifle: { name: 'Army rifle', text: 'One bullet goes through three of them', cost: { scrap: 24, parts: 7 }, work: 8, gives: 1, once: true, needsShop: true, group: 'gun' },
  mags: { name: 'Taped magazines', text: '50% more rounds in every gun', cost: { scrap: 10, parts: 3 }, work: 4, gives: 1, once: true, needsShop: true, group: 'gun' },
  barrel: { name: 'Better barrels', text: '20% more damage', cost: { scrap: 14, parts: 6 }, work: 6, gives: 1, once: true, needsShop: true, group: 'gun' },
  stock: { name: 'Wooden stocks', text: 'A third less kick', cost: { wood: 6, scrap: 6 }, work: 4, gives: 1, once: true, needsShop: true, group: 'gun' },
  vest: { name: 'Leather jacket', text: '40 more health for you', cost: { scrap: 8, chem: 3 }, work: 4, gives: 1, once: true, needsShop: true, group: 'gun' },
  arms1: { name: 'Reworked guns for the guards', text: 'Guards do 50% more damage', cost: { scrap: 14, parts: 3 }, work: 5, gives: 1, once: true, needsShop: true, group: 'gun' },
  arms2: { name: 'Fast actions for the guards', text: 'Guards shoot twice as fast', cost: { scrap: 22, parts: 6 }, work: 7, gives: 1, once: true, needsShop: true, needs: 'arms1', group: 'gun' },
  arms3: { name: 'Hard rounds for the guards', text: 'Guards shoot through the first body', cost: { scrap: 34, parts: 12 }, work: 9, gives: 1, once: true, needsShop: true, needs: 'arms2', group: 'gun' },
};
export const RECIPE_ORDER: RecipeId[] = ['smg', 'rifle', 'mags', 'barrel', 'stock', 'vest', 'arms1', 'arms2', 'arms3'];
export const UPGRADES: UpgradeId[] = ['mags', 'barrel', 'stock', 'vest'];

export interface PlaceDef { name: string; text: string; danger: 1 | 2 | 3 | 4 | 5; hours: number; loot: Cost; ammo: Partial<Record<AmmoId, number>>; stranger: number; x: number; y: number }
// loot = what one trip of two people brings back while the place is still full. x, y = where it is on the paper map, 0 to 100
export const PLACES: Record<PlaceId, PlaceDef> = {
  store: { name: 'Corner shop', text: 'Tins, mostly. Close by.', danger: 1, hours: 3, loot: { food: 9, scrap: 3 }, ammo: {}, stranger: 0.12, x: 60, y: 38 },
  timber: { name: 'Timber yard', text: 'Planks, beams, nails.', danger: 1, hours: 3, loot: { wood: 24, scrap: 4 }, ammo: {}, stranger: 0.08, x: 30, y: 58 },
  garage: { name: 'Bus garage', text: 'Steel, engines, batteries.', danger: 2, hours: 4, loot: { scrap: 17, parts: 6 }, ammo: {}, stranger: 0.1, x: 68, y: 66 },
  hillfarm: { name: 'Hill farm', text: 'A long walk, but a full barn.', danger: 1, hours: 6, loot: { food: 10, wood: 12 }, ammo: {}, stranger: 0.2, x: 14, y: 22 },
  chemist: { name: 'Chemist', text: 'Medicine and strong cleaner.', danger: 2, hours: 3, loot: { chem: 11 }, ammo: {}, stranger: 0.1, x: 44, y: 28 },
  police: { name: 'Police station', text: 'The armoury was never emptied.', danger: 3, hours: 4, loot: { scrap: 10, parts: 3 }, ammo: { shell: 24, light: 80 }, stranger: 0.15, x: 78, y: 48 },
  school: { name: 'School shelter', text: 'Somebody painted "alive inside" on the roof. Desks and floorboards for years.', danger: 3, hours: 5, loot: { food: 5, wood: 18 }, ammo: {}, stranger: 0.65, x: 24, y: 78 },
  hospital: { name: 'Hospital', text: 'Full of medicine, and full.', danger: 4, hours: 5, loot: { chem: 16, parts: 5 }, ammo: {}, stranger: 0.3, x: 54, y: 84 },
  army: { name: 'Army roadblock', text: 'Nobody came back from there yet.', danger: 5, hours: 6, loot: { scrap: 20, parts: 12 }, ammo: { heavy: 150 }, stranger: 0.1, x: 88, y: 16 },
};
// What only stands around at the post, for the looks. Taking it down gives a little and frees the ground, see clearDeco in economy.ts. key = what the saved game remembers, home = only at Post 7,
// fire = x and z count from the fire, which makes room when somebody builds there, on = it stands on that other thing and goes with it
export interface Deco { key: string; m: string; x: number; z: number; yaw: number; name: string; gives: Cost; home?: boolean; fire?: boolean; on?: string }
export const DECO: Deco[] = [
  { key: 'crates', m: 'crates', x: 122.6, z: 130.2, yaw: 0.3, name: 'Old crates', gives: { wood: 2 } },
  { key: 'table', m: 'table_map', x: 134.4, z: 129.6, yaw: 1.2, name: 'Map table', gives: { wood: 1 } },
  { key: 'line', m: 'washing_line', x: 121.2, z: 123.4, yaw: 1.57, name: 'Washing line', gives: { wood: 1 }, home: true },
  { key: 'bike', m: 'bike', x: 133.2, z: 126.2, yaw: 1.4, name: 'Bicycle', gives: { scrap: 1 }, home: true },
  { key: 'barrow', m: 'barrow', x: 116.6, z: 123.7, yaw: 0.6, name: 'Wheelbarrow', gives: { scrap: 1 }, home: true },
  { key: 'pallet', m: 'pallet', x: 120.4, z: 127.6, yaw: 0.2, name: 'Pallet', gives: { wood: 1 } },
  { key: 'tyres', m: 'tyres', x: 135.8, z: 124.2, yaw: 0, name: 'Old tyres', gives: { scrap: 1 } },
  { key: 'box', m: 'w_crate', x: 123, z: 132, yaw: 0.7, name: 'Crate', gives: { wood: 1 } },
  { key: 'ammobox', m: 'w_ammobox', x: 134.9, z: 130.6, yaw: 0.2, name: 'Empty ammunition box', gives: { scrap: 1 } },
  { key: 'lantern', m: 'w_lantern', x: 134.3, z: 129.4, yaw: 0, name: 'Lantern', gives: {}, on: 'table' },
  { key: 'fire', m: 'firebarrel', x: 0, z: 0, yaw: 0, name: 'Fire barrel', gives: { scrap: 2 }, fire: true },
  { key: 'log1', m: 'bench_log', x: 1.7, z: 1.2, yaw: 0.9, name: 'Log', gives: { wood: 1 }, fire: true },
  { key: 'log2', m: 'bench_log', x: -1.9, z: 1.5, yaw: -0.5, name: 'Log', gives: { wood: 1 }, fire: true },
];
// where they really stand in the town, in metres. yaw = where the door looks. models: the first one there is gets built. street = stands on the road itself
export const SITES: Record<PlaceId, { x: number; z: number; yaw: number; models: string[]; street?: boolean }> = {
  store: { x: 167, z: 131, yaw: 0, models: ['corner_shop', 'shopfront_a'] },
  timber: { x: 88, z: 122, yaw: Math.PI / 2, models: ['timber_yard', 'garage_hall'] },
  garage: { x: 206, z: 172, yaw: -Math.PI / 2, models: ['garage_hall'] },
  hillfarm: { x: 36, z: 92, yaw: Math.PI / 2, models: ['hill_farm', 'silo'] },
  chemist: { x: 126, z: 57, yaw: 0, models: ['chemist', 'shopfront_b'] },
  police: { x: 201, z: 118, yaw: -Math.PI / 2, models: ['police_station', 'shopfront_b'] },
  school: { x: 74, z: 186, yaw: Math.PI / 2, models: ['school'] },
  hospital: { x: 140, z: 219, yaw: Math.PI, models: ['hospital', 'school'] },
  army: { x: 188, z: 36, yaw: 0, models: ['roadblock', 'barrier'], street: true },
};
export const PLACE_ORDER: PlaceId[] = ['store', 'timber', 'garage', 'hillfarm', 'chemist', 'police', 'school', 'hospital', 'army'];

export const ROLES: Record<RoleId, { name: string; text: string }> = {
  soldier: { name: 'Soldier', text: 'Shoots a third better as a guard' },
  farmer: { name: 'Farmer', text: 'Gardens first, and grows 50% more' },
  mechanic: { name: 'Mechanic', text: 'Crafts first, and 50% faster' },
  carpenter: { name: 'Carpenter', text: 'Repairs first, twice as much' },
  scout: { name: 'Scout', text: 'Trips are safer and bring back more' },
  medic: { name: 'Medic', text: 'Everybody heals and gets up faster' },
  none: { name: 'No trade', text: 'Does whatever is left' },
};
export const TRAITS: Record<TraitId, { name: string; text: string }> = {
  tough: { name: 'Tough', text: '30 more health' }, hungry: { name: 'Always hungry', text: 'Eats for two' }, sharp: { name: 'Sharp eyes', text: 'Shoots further as a guard' },
  lucky: { name: 'Lucky', text: 'Rarely gets hurt on trips' }, quick: { name: 'Quick', text: 'Runs faster' }, gloomy: { name: 'Gloomy', text: 'Loses heart faster' },
  cheerful: { name: 'Cheerful', text: 'Lifts everybody a little' }, plain: { name: 'Quiet', text: 'Says little' },
};
export const START: Record<Difficulty, { stock: Record<'wood' | 'scrap' | 'food' | 'chem' | 'parts', number>; people: number; crowd: number }> = {
  easy: { stock: { wood: 70, scrap: 36, food: 20, chem: 12, parts: 10 }, people: 5, crowd: 0.95 },
  normal: { stock: { wood: 50, scrap: 26, food: 14, chem: 8, parts: 7 }, people: 4, crowd: 1 },
  hard: { stock: { wood: 34, scrap: 16, food: 9, chem: 5, parts: 4 }, people: 3, crowd: 1.3 },
};
// What the people in the game are called. The name of a player never goes in here, that is something else. Plain letters, seven at most, or the cards get too narrow
export const NAMES = [
  'Ada', 'Agnes', 'Alma', 'Anton', 'Arlo', 'Astrid', 'Beata', 'Birgit', 'Boris', 'Bram', 'Bruno', 'Celia', 'Clara', 'Cleo', 'Conrad',
  'Cyril', 'Daria', 'Dennis', 'Dora', 'Dov', 'Dunya', 'Edda', 'Edith', 'Elias', 'Emil', 'Enid', 'Ezra', 'Farid', 'Felix', 'Fern',
  'Flora', 'Floyd', 'Gerda', 'Gideon', 'Greta', 'Gus', 'Gwen', 'Hana', 'Harold', 'Hedda', 'Hollis', 'Hugo', 'Ida', 'Igor', 'Ines',
  'Iris', 'Ivo', 'Jasper', 'Joan', 'Jonah', 'Judit', 'Juno', 'Karim', 'Kaya', 'Keith', 'Kit', 'Kurt', 'Lars', 'Leif', 'Lena',
  'Lorne', 'Lotte', 'Luka', 'Mabel', 'Magda', 'Malik', 'Marta', 'Mina', 'Morris', 'Nadia', 'Nell', 'Niko', 'Nils', 'Nora', 'Odette',
  'Olaf', 'Olga', 'Omar', 'Otis', 'Paula', 'Pavel', 'Percy', 'Petra', 'Pia', 'Quinn', 'Rafe', 'Ralph', 'Ramona', 'Rosa', 'Runa',
  'Ruth', 'Selma', 'Signe', 'Silas', 'Sully', 'Sven', 'Tariq', 'Thea', 'Tilda', 'Tobias', 'Tomas', 'Ulla', 'Umar', 'Ursula', 'Vera',
  'Victor', 'Viggo', 'Vilma', 'Walter', 'Wanda', 'Wendell', 'Willa', 'Xenia', 'Yara', 'Yusuf', 'Yvonne', 'Zelda', 'Zeno', 'Zora', 'Zygmunt',
];
// which of them are men, and which can be both. All others are women
export const NAMES_MEN = 'Anton Arlo Boris Bram Bruno Conrad Cyril Dennis Dov Elias Emil Ezra Farid Felix Floyd Gideon Gus Harold Hugo Igor Ivo Jasper Jonah Karim Keith Kurt Lars Leif Lorne Luka Malik Morris Niko Nils Olaf Omar Otis Pavel Percy Rafe Ralph Silas Sven Tariq Tobias Tomas Umar Victor Viggo Walter Wendell Yusuf Zeno Zygmunt'.split(' '), NAMES_BOTH = ['Hollis', 'Kit', 'Quinn', 'Sully'];
