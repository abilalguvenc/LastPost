// The story: ten nights at Post 7, the helicopters, and the way to the ship. Plain rules on GameState, no drawing and no clock of its own. The shape is in types.ts.
import type { Cost, DayEvent, Difficulty, GameState, HallId, MapId, MissionPlan, PartId, Person, PlaceDef, PlaceId, ResId, RoadEvent, RocketPartId, RouteOption, StopId, StoryRank, StoryState } from './types.ts';
import { DAY_END, DAY_START, HURT_LIMIT, LAST_NIGHT, PLACES, PLACE_ORDER, STRUCTS } from './data.ts';
import { ecoFitName, ecoPerson, newGame, planWork, refund, tickDay } from './economy.ts';
import { launchNight, PART_NAMES, SHIP_CAP, SHIP_NEED, shipDone, shipJob, shipLead, shipWork } from './ship.ts';
import { stopPlace } from './places.ts';
import { hallPlace, hlFoes } from './halls.ts';
import { rmWay } from './roads.ts';
import { placeBase } from './world.ts';
import { makeRng } from './math.ts';

export const SHIP_NIGHT = 5;   // hours of work the crew on board gets done in one night
export const HELI_SEATS = 6, TRUCK_BEDS = 24;
export const STOP_NAMES: Record<StopId, string> = { checkpoint: 'Checkpoint 12', farm: 'The farm', bridge: 'The river bridge', railyard: 'The railyard', village: 'The village', port: 'The port', launch: 'Cape Vesta' };
const STORY_ROAD: StopId[] = ['farm', 'bridge', 'railyard', 'village'];
export const SEA_DAYS = 19;   // from the port to Cape Vesta, no night to hold on the way
export const STORY_CARRY: Record<ResId, number> = { wood: 60, scrap: 60, food: 60, chem: 30, parts: 24 };   // what the trucks can take along
export const helisFor = (people: number): number => Math.max(2, Math.min(5, Math.ceil(people / HELI_SEATS)));
export const inAct2 = (s: GameState): boolean => s.story?.act === 2;
/** Are the ten nights at Post 7 behind us? True on the road, in the port and at Cape Vesta. */
export const pastPost = (s: GameState): boolean => !!s.story;
export const placeTitle = (s: GameState): string => s.story?.map ? STOP_NAMES[s.story.map] : 'Post 7';
/** How hard this night is, counted like the nights of act 1. */
export const nightLevel = (s: GameState): number => !s.story ? s.day : Math.max(1, Math.round(launchNight(s) ? Math.min(12, Math.max(11, s.story.level + 1)) : s.story.level));   // the night of the launch is the hardest one of all
/** Is this the last night at Post 7, the one that ends with the helicopters? */
export const copperNight = (s: GameState): boolean => !s.story && s.day >= LAST_NIGHT;
/** Where we are. null = Post 7 in the town. */
export const storyPlace = (s: GameState): PlaceDef | null => s.story?.map ? stopPlace(s.story.map, s.story.seed) : null;

const STORY_HALLS: string[] = ['road', 'machines', 'depot', 'coldstore', 'warehouse', 'camp', 'bay'];
/** fight = raiders still hold the place. */
export const mapPlace = (map: MapId, seed: number, fight = false): PlaceDef => STORY_HALLS.includes(map) ? hallPlace(map as HallId, seed) : stopPlace(map as StopId, seed, fight);
/** Says if two states are at the same spot, so that the world does not have to be built again. */
export const storyKey = (s: GameState): string => s.story?.map ? s.story.map + s.story.seed : 'post' + (s.town ?? s.seed);
export const storyRnd = (s: GameState): (() => number) => { s.seed = (s.seed + 0x6D2B79F5) >>> 0; return makeRng(s.seed); };   // everything random comes out of the seed of the game
const storySeed = (r: () => number): number => Math.floor(r() * 4294967295) >>> 0;
const storyFit = (p: Person): boolean => p.hp >= HURT_LIMIT;
export const storyPlayers = (s: GameState): number[] => [s.you, ...(s.mates ?? []).map(m => m.id)].filter((id, k, l) => l.indexOf(id) === k && s.people.some(p => p.id === id));
export const storyTell = (s: GameState, kind: 'info' | 'good' | 'bad', text: string): void => { s.log.push({ day: s.day, hour: Math.round(s.hour * 100) / 100, kind, text }); if (s.log.length > 120) s.log.splice(0, s.log.length - 120); };

// ---- Act 1: what the radio says ----
const STORY_RADIO: Record<number, string> = {
  1: 'Radio: This is Copper flight to all posts. We will fetch you. Hold out for ten nights.',
  3: 'Radio: Copper flight. We are bringing people out from the south. You are on the list, Post 7.',
  6: 'Radio: Copper flight. Half of the way is done. Keep a light burning for us.',
  7: 'Radio: Copper flight. The beacon of Checkpoint 12 is lit again. We will take you there.',
  9: 'Radio: Copper flight. Two more nights, Post 7. We count the seats, tell us how many you are.',
  10: 'Radio: Copper flight. Tonight is the last one. We land at sunrise. Run for the helicopters when you see us.',
};
/** A word from outside in the morning, act 1 only. */
export const radioLine = (s: GameState): string | null => s.story ? null : STORY_RADIO[s.day] ?? null;
/** Which night of our own this is. A game that began with a later act did not hold the nights before it. */
export const ownNight = (s: GameState, night: number): number => Math.max(1, s.story?.told.includes('fresh3') ? night - s.story.portDay + 1 : night - (s.story?.told.includes('fresh') ? LAST_NIGHT : 0) - (s.story?.act === 3 ? SEA_DAYS : 0));

// ---- Act 2 begins ----
const storyNew = (): StoryState => ({ act: 2, next: 'flight', map: 'checkpoint', seed: 1, leg: 0, portDay: 0, level: 3, routes: [], mission: null, ship: { work: 0, need: SHIP_NEED, parts: [], helpers: [], engineer: 0 }, lastTrip: 0, told: [] });
const storyJoin = (s: GameState, kit: 'engineer' | 'pilot' | 'trooper'): Person => {
  const p = ecoPerson(s), max = kit === 'trooper' ? 130 : 100; Object.assign(p, { kit, role: kit === 'engineer' ? 'mechanic' : 'soldier', trait: kit === 'engineer' ? 'quick' : kit === 'trooper' ? 'tough' : 'sharp', maxHp: max, hp: kit === 'pilot' ? 62 : max - 12, mood: 75, task: 'auto', job: 'rest' }); const q = ecoFitName(s, p); s.people.push(q); return q;
};
/** The helicopters took everybody who was on board. From here on the state is act 2, first comes the flight. */
export function beginAct2(s: GameState): void {
  const r = storyRnd(s), st = storyNew(); st.seed = storySeed(r); s.story = st;
  for (const v of s.visitors) if (s.people.length < TRUCK_BEDS - 3) s.people.push({ ...v, job: 'rest', task: 'auto' });   // who waited at the gate comes along
  s.visitors = []; s.trips = []; s.queue = []; s.lost = []; s.structs = [];
  for (const p of s.people) { const hit = 5 + r() * 25; p.job = 'rest'; if (!s.cheats?.god) p.hp = Math.max(Math.min(p.hp, 45), Math.round(p.hp - hit)); p.mood = Math.max(35, Math.min(100, Math.round(p.mood + 8))); }   // the crash
  st.ship.engineer = storyJoin(s, 'engineer').id; storyJoin(s, 'pilot'); storyJoin(s, 'trooper');
  const eat = s.people.length, have = s.stock; s.stock = { wood: Math.max(26, Math.min(40, have.wood)), scrap: Math.max(28, Math.min(40, have.scrap)), food: Math.max(eat * 2, Math.min(eat * 3, have.food)), chem: Math.max(8, Math.min(16, have.chem)), parts: Math.max(8, Math.min(14, have.parts)) };
  s.ammo = { shell: Math.max(60, Math.min(160, s.ammo.shell)), light: Math.max(240, Math.min(600, s.ammo.light)), heavy: Math.max(120, Math.min(360, s.ammo.heavy)) }; s.weapons = (['pistol', 'shotgun', 'smg', 'rifle'] as const).filter(k => k === 'smg' || k === 'rifle' || s.weapons.includes(k));   // the troopers bring some of theirs
  s.molotov = Math.max(2, Math.min(6, s.molotov)); s.clock = Math.max(1, Math.min(4, s.clock)); s.medkit = Math.max(3, Math.min(6, s.medkit));
  s.arms = Math.max(1, s.arms) as GameState['arms']; s.phase = 'day'; s.hour = 8; storyArrive(s, 'checkpoint', r); st.next = 'flight';
  st.mission = storyFight(s, 'clear', r); storyTell(s, 'bad', 'The helicopters were shot down at Checkpoint 12. Somebody kept the beacon burning to lure them in.');
}
/** A game that starts with act 2: a crew that has been through a lot already. */
export function newAct2(seed: number, difficulty: Difficulty): GameState {
  const s = newGame(seed, difficulty), want = difficulty === 'easy' ? 9 : difficulty === 'normal' ? 8 : 7; s.day = LAST_NIGHT + 1;
  while (s.people.length < want) { const p = ecoPerson(s); s.people.push({ ...p, hp: p.maxHp, task: 'auto' }); }
  for (const p of s.people) { p.nights = LAST_NIGHT; p.kills = 20 + p.id % 30; } s.arms = 2; s.weapons = ['pistol', 'shotgun', 'smg', 'rifle']; s.upgrades = ['mags']; s.ammo = { shell: 110, light: 420, heavy: 200 }; s.log = []; beginAct2(s); s.story!.told.push('fresh'); return s;
}
// Everything that is new at a place: what stands there, what lies around nearby, how hard the night gets
export const storyArrive = (s: GameState, to: StopId, r: () => number, supplies = 3): void => {
  const st = s.story!, long = to === 'port' || to === 'launch';   // long = we stay for days
  st.map = to; st.seed = storySeed(r); s.structs = placeBase(stopPlace(to, st.seed), () => s.nextId++); s.lost = []; s.cleared = []; s.visitors = []; s.trips = [];
  st.mine = s.nextId; const near = PLACE_ORDER.filter(p => PLACES[p].danger <= (long ? 5 : 4)).sort(() => r() - 0.5), many = long ? near.length : 2 + supplies; PLACE_ORDER.forEach(p => { s.places[p] = 0; }); near.slice(0, many).forEach(p => { s.places[p] = long ? 1 : 0.45 + 0.1 * supplies; });
  planWork(s);
};

// ---- Fights by day ----
export const storyTeam = (s: GameState, most: number): number[] => { const first = storyPlayers(s), rest = s.people.filter(p => storyFit(p) && !first.includes(p.id) && p.id !== s.story?.ship.engineer).sort((a, b) => (b.role === 'soldier' ? 200 : 0) + b.hp - (a.role === 'soldier' ? 200 : 0) - a.hp); return [...first, ...rest.map(p => p.id)].slice(0, Math.max(first.length, most)); };
const storyFight = (s: GameState, kind: 'clear' | 'ambush', r: () => number, foes = 0): MissionPlan => {
  const st = s.story!, team = storyTeam(s, 5), more = storyPlayers(s).length - 1;
  return kind === 'clear' ? { kind, map: 'checkpoint', seed: st.seed, hour: s.hour, team, raiders: hlFoes(mapPlace('checkpoint', st.seed, true), team.length)!.at.length, level: 2 + (s.difficulty === 'hard' ? 1 : 0) - (s.difficulty === 'easy' ? 1 : 0), title: 'It was a trap', goal: 'Drive the raiders out of the checkpoint' }
    : { kind, map: 'road', seed: storySeed(r), hour: s.hour, team, raiders: Math.min(12, Math.min(team.length < 3 ? 6 : team.length < 4 ? 8 : 10, foes + 2) + more), level: 2 + st.leg, title: 'Ambush', goal: 'Fight the raiders off the road' };
};
// the camp of the raiders lies across the last road. They are met there once in every game
const storyRaid = (s: GameState, r: () => number): MissionPlan => { const seed = storySeed(r), team = storyTeam(s, 5); return { kind: 'raid', map: 'camp', seed, hour: Math.min(15, s.hour), team, raiders: hlFoes(mapPlace('camp', seed), team.length)!.at.length, level: 3 + (s.difficulty === 'hard' ? 2 : 0) - (s.difficulty === 'easy' ? 1 : 0), title: 'Their camp', goal: 'Break the raiders before they follow us' }; };
const STORY_HALL: Record<PartId | 'guidance' | 'oxygen', { map: HallId; title: string; goal: string; text: string }> = {
  shaft: { map: 'machines', title: 'The machine hall', goal: 'Find the shaft coupling and carry it to the truck', text: 'A machine hall outside the port. The hoist needs a fuse, and whoever carries the coupling only has the pistol.' },
  pump: { map: 'depot', title: 'The fuel depot', goal: 'Unbolt the pump and bring it to the truck', text: 'A fuel depot in the open. Two valves to close and a dozen bolts, and every one of them can be heard.' },
  radio: { map: 'warehouse', title: 'The mail order warehouse', goal: 'Find the ship radio and a charged battery', text: 'A warehouse as long as a street. The radio is in there, and a battery that still holds. Without power it is dark.' },
  guidance: { map: 'bay', title: 'The assembly hall', goal: 'Get the guidance computer and bring it to the truck', text: 'The hall where the rockets were put together. The computer sits under a nose cone, and only the crane can lift that.' },
  oxygen: { map: 'depot', title: 'The gas works', goal: 'Fill the tank truck with liquid oxygen and drive it home', text: 'One tank truck still has air in its tyres. Filling it takes time, and it hisses so loud that everybody hears it.' },
};
export const partText = (part: PartId | RocketPartId): string => part === 'fuel' ? 'Made from our own chemicals. No trip needed.' : STORY_HALL[part].text;
const STORY_SKY = { guidance: 1, oxygen: 1, fuel: 1 };   // what belongs to the rocket and not to the ship
export const teamMost = (s: GameState): number => Math.max(4, storyPlayers(s).length);
/** Why this part cannot be fetched now, null = the team can go. */
export function fetchWhy(s: GameState, part: PartId | RocketPartId): string | null {
  const st = s.story, j = shipJob(s); if (!st || !j || (part in STORY_SKY) !== (st.act === 3)) return 'We are not at the right place for that.'; if ((j.parts as string[]).includes(part)) return 'We have it.'; if (part === 'fuel') return 'That is no trip.'; if (s.phase !== 'day') return 'Nobody goes out at night.'; if (st.lastTrip === s.day) return 'One trip a day. Go again tomorrow.'; if (s.hour > DAY_END - 4) return 'Too late for today. It takes four hours.'; return null;
}
/** Off to one of the halls. The players always come along. */
export function fetchPart(s: GameState, part: PartId | RocketPartId, ids: number[]): string | null {
  const no = fetchWhy(s, part), st = s.story; if (no || !st || part === 'fuel') return no ?? 'Not now.'; const team = [...storyPlayers(s), ...ids].filter((id, k, l) => l.indexOf(id) === k);
  if (team.length > teamMost(s)) return 'The truck takes ' + teamMost(s) + ' people.'; for (const id of team) { const p = s.people.find(q => q.id === id); if (!p) return 'That person is not here.'; if (p.job === 'trip') return p.name + ' is already out on a trip.'; if (!storyFit(p)) return p.name + ' is too badly hurt to go.'; }
  if (s.people.length > storyPlayers(s).length && s.people.filter(p => p.job !== 'trip').length <= team.length) return 'Somebody has to stay ' + (st.act === 3 ? 'at the base.' : 'at the port.');
  const h = STORY_HALL[part], r = storyRnd(s); st.lastTrip = s.day; st.mission = { kind: 'part', map: h.map, seed: storySeed(r), hour: Math.min(17, s.hour + 0.75), team, raiders: s.difficulty === 'hard' && h.map === 'depot' ? 4 : 0, level: Math.min(8, st.level), part, title: h.title, goal: h.goal }; st.next = 'mission'; storyTell(s, 'info', 'A team drives out for the ' + PART_NAMES[part].toLowerCase() + '.'); return null;
}
/** What came out of a fight or a trip. won = the goal was reached. dead and hp come from the night code, by = who stopped how many. */
export function missionDone(s: GameState, won: boolean, hp: Record<number, number>, dead: { id: number; how: string }[], kills: number, raiders: number, by: Record<number, number> = {}, haul: Cost & { folk?: number } = {}): string[] {
  const st = s.story, m = st?.mission, out: string[] = []; if (!st || !m) return out; const say = (kind: 'info' | 'good' | 'bad', text: string): void => { out.push(text); storyTell(s, kind, text); };
  for (const p of s.people) { const h = hp[p.id]; if (typeof h === 'number' && Number.isFinite(h)) p.hp = Math.max(1, Math.min(p.maxHp, Math.round(h))); p.kills += Math.max(0, Math.floor(by[p.id]) || 0); }
  s.total.kills += Math.max(0, Math.floor(kills) || 0); st.mission = null; st.next = null;
  for (const d of dead) { const p = s.people.find(q => q.id === d.id); if (!p || s.people.length < 2) continue; s.people = s.people.filter(q => q !== p); s.fallen.push({ name: p.name, day: s.day, how: d.how }); for (const j of [st.ship, st.rocket]) if (j) j.helpers = j.helpers.filter(id => id !== p.id); say('bad', p.name + ' is dead.'); }
  if (dead.length) for (const p of s.people) p.mood = Math.max(0, p.mood - Math.min(16, 7 * dead.length)); storyYou(s);
  const lose = (share: number): void => { for (const k of Object.keys(s.stock) as ResId[]) s.stock[k] = Math.floor(s.stock[k] * share); };
  if (won) { const got = (['food', 'scrap', 'chem'] as const).map(k => [k, Math.max(0, Math.min(40, Math.floor(haul[k] ?? 0)))] as const).filter(q => q[1] > 0), words = { food: 'food', scrap: 'scrap', chem: 'chemicals' }, l = got.map(([k, n]) => n + ' ' + words[k]); for (const [k, n] of got) { s.stock[k] += n; s.total.found += n; } if (l.length) say('info', 'The team brought ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]) + ' along.'); }
  if (m.map === 'launch') {   // Cape Vesta. Whoever loses this fight still gets the place, but the rocket was hit and the stores are half empty
    for (const p of s.people) p.hp = Math.min(p.maxHp, p.hp + 18); s.hour = Math.max(s.hour, 10); if (won) { s.stock.scrap += 20; s.stock.chem += 16; s.ammo.heavy += 90; s.ammo.light += 120; say('good', 'The base is ours, and the rocket stands. They left scrap, chemicals and ammunition behind.'); } else { lose(0.6); if (st.rocket) st.rocket.need = Math.round(st.rocket.need * 1.3); say('bad', 'They ran in the end, and took what they could carry. The rocket was hit, so the work takes longer.'); }
  } else if (m.kind === 'clear') { for (const p of s.people) p.hp = Math.min(p.maxHp, p.hp + Math.round(Math.max(0, ROAD_IN - s.hour) * ROAD_HEAL)); s.hour = ROAD_IN; campWhole(s); if (won) { s.stock.scrap += 10; s.ammo.heavy += 60; s.stock.food += 6; say('good', 'The checkpoint is ours. The raiders left food and ammunition behind.'); } else { lose(0.55); say('bad', 'They took what they could carry and drove off. The checkpoint is ours, and half empty.'); } }
  if (m.kind === 'ambush') { if (st.drive) st.next = 'drive'; if (won) { s.stock.scrap += 8 + raiders; s.stock.chem += 3; s.ammo.shell += 24; s.ammo.light += 60; say('good', 'The road is free. We took what the raiders had on them.'); } else { lose(0.5); say('bad', 'The raiders let us go, but they took half of our stores.'); } }
  if (m.kind === 'raid') {
    if (st.drive) st.next = 'drive'; if (won) {
      s.stock.food += 12; s.stock.scrap += 14; s.stock.chem += 6; s.ammo.light += 120; s.ammo.heavy += 90; s.ammo.shell += 30; s.clock += 1; st.told.push('camp down'); const free: string[] = []; for (let i = 0; i < Math.min(2, haul.folk ?? 0) && s.people.length < TRUCK_BEDS; i++) { const p = ecoPerson(s); s.people.push({ ...p, hp: Math.max(20, Math.round(p.maxHp * 0.6)), job: 'rest', task: 'auto' }); free.push(p.name); }
      for (const p of s.people) p.mood = Math.min(100, p.mood + 6); if (free.length) say('good', free.join(' and ') + (free.length > 1 ? ' were' : ' was') + ' locked up in their camp and ' + (free.length > 1 ? 'come' : 'comes') + ' with us.'); say('good', 'Their camp burns behind us. We loaded what they had taken from others.');
    } else { lose(0.5); say('bad', 'We had to pay to get through. They took half of our stores, and they laughed.'); }
  }
  if (m.kind === 'part' && m.part) { const back = Math.min(DAY_END - 0.25, Math.max(s.hour, m.hour + 2.5)), away = s.people.filter(p => m.team.includes(p.id)); for (const p of away) p.job = 'trip'; tickDay(s, back - s.hour); for (const p of away) p.job = 'rest'; /* at home the work went on */ const j = shipJob(s); if (won) { if (j && !(j.parts as string[]).includes(m.part)) (j.parts as string[]).push(m.part); if (m.part === 'oxygen') s.stock.chem += 10;   /* a gas works has more than gas, and the rocket still needs its fuel */ for (const p of s.people) p.mood = Math.min(100, p.mood + 5); say('good', 'We have the ' + PART_NAMES[m.part].toLowerCase() + '. The work on the ' + (st.act === 3 ? 'rocket' : 'ship') + ' can go on.'); } else say('bad', 'The team came back without the ' + PART_NAMES[m.part].toLowerCase() + '. Try again tomorrow.'); }
  planWork(s); return out;
}
// the players always are somebody who is still here
const storyYou = (s: GameState): void => { for (const who of [null, ...(s.mates ?? [])]) { const id = who ? who.id : s.you; if (s.people.some(p => p.id === id)) continue; const taken = storyPlayers(s), p = s.people.filter(q => !taken.includes(q.id)).sort((a, b) => b.hp - a.hp)[0]; if (!p) continue; if (who) who.id = p.id; else s.you = p.id; } };

// ---- The road ----
const STORY_WAYS = {   // goods = what there is most of on this road
  checkpoint: { name: '', text: '', km: [1, 1], hours: [1, 1], infected: 1, raiders: 1, supplies: 1, goods: [] },
  farm: { name: 'The valley road', text: 'Open fields around a yard. One long wall to hold, and we see them from afar. So does everybody else.', km: [70, 90], hours: [4, 5], infected: 2, raiders: 4, supplies: 3, goods: ['food', 'wood'] },
  bridge: { name: 'The river road', text: 'We sleep on the bridge. Water on both sides, and two short ends to hold.', km: [55, 70], hours: [3, 4], infected: 3, raiders: 3, supplies: 2, goods: ['wood', 'scrap'] },
  railyard: { name: 'The railway line', text: 'A lane between two goods trains. Full wagons, and they come through it in crowds.', km: [45, 60], hours: [3, 4], infected: 5, raiders: 2, supplies: 5, goods: ['scrap', 'parts'] },
  village: { name: 'The hill villages', text: 'A square between the houses. Three narrow streets lead in, and none may stay open.', km: [60, 75], hours: [4, 6], infected: 4, raiders: 3, supplies: 4, goods: ['food', 'chem'] },
  port: { name: 'The coast road', text: 'Along the coast. We are at the ship at noon, but everybody drives here.', km: [90, 110], hours: [5, 6], infected: 3, raiders: 4, supplies: 3, goods: ['scrap', 'food'] },
} as unknown as Record<StopId, { name: string; text: string; km: [number, number]; hours: [number, number]; infected: StoryRank; raiders: StoryRank; supplies: StoryRank; goods: ResId[] }>;   // no road goes to Cape Vesta
/** What a road brings most of. The longer one to the port runs through the woods. */
export const roadGoods = (o: { to: StopId; over?: 'k3' | 'k4' | null }): ResId[] => o.over === 'k3' ? ['wood'] : STORY_WAYS[o.to].goods;
const storyRank = (n: number): StoryRank => Math.max(1, Math.min(5, Math.round(n))) as StoryRank;
const storyRoutes = (s: GameState, r: () => number): RouteOption[] => {
  const st = s.story!, been = st.told.filter(t => t.startsWith('been ')).map(t => t.slice(5)), left = STORY_ROAD.filter(p => p !== st.map && !been.includes(p) && !!rmWay(st.map!, p)).sort(() => r() - 0.5);
  const way = (to: StopId, more: Partial<RouteOption> = {}): RouteOption => { const w = STORY_WAYS[to], b = (a: [number, number]): number => a[0] + r() * (a[1] - a[0]), v = (n: number): StoryRank => storyRank(n + (r() < 0.3 ? 1 : 0) - (r() < 0.3 ? 1 : 0)); const n = rmWay(st.map!, to, more.over ?? null); return { to, name: w.name, km: n ? n.km : Math.round(b(w.km)), hours: roadEnd({ to, over: more.over }) - ROAD_OUT, infected: v(w.infected), raiders: v(w.raiders), supplies: v(w.supplies), text: w.text, ...more }; };
  if (st.leg < 2) return left.slice(0, 3).map(p => way(p));
  const port = [way('port', { over: 'k4' }), way('port', { over: 'k3', name: 'The forest road', text: 'Through the woods. Nobody has driven there for weeks. We are at the ship at dusk.', infected: 4, raiders: 1, supplies: 1 })];
  return st.leg === 2 && left.length ? [...port, way(left[0])] : port;
};
/** Other roads to choose from, for a game that was saved before there was a map. */
export const newRoutes = (s: GameState): void => { s.story!.routes = storyRoutes(s, storyRnd(s)); };
/** The trucks leave after the night and are there when it gets dark, however long the way is. */
export const ROAD_OUT = 7.5, ROAD_IN = 18; const ROAD_NOON = 13, ROAD_HEAL = 2, roadEnd = (o: { to: StopId; over?: 'k3' | 'k4' | null }): number => o.to === 'port' && o.over === 'k4' ? ROAD_NOON : ROAD_IN;   // whoever takes the short road to the port has half a day more there. Heal = points an hour, like resting at a stop
const ROAD_SEEN: Record<ResId, string[]> = { wood: ['A timber yard', 'A shed by the road', 'A broken fence'], scrap: ['A wrecked van', 'An old tractor', 'A car with open doors'], food: ['A farm shop', 'A house with a full pantry', 'A field kitchen'], chem: ['A petrol pump', 'A chemist'], parts: ['A small garage', 'A broken bus'] };
// what the day brings: as much as the road promises, spread over a few places. Sometimes raiders wait, sometimes somebody waves
const roadPlan = (s: GameState, o: RouteOption, len: number, r: () => number): RoadEvent[] => {
  const n = 2 + o.supplies, many = o.supplies * 5, best = roadGoods(o), some = (id: ResId, k: number): number => Math.round(many * k * (0.5 + r() * 0.5) * (best.includes(id) ? 1.4 : 0.6)), sum: [ResId, number][] = [['wood', some('wood', 1)], ['scrap', some('scrap', 1)], ['food', some('food', 0.7)], ['chem', some('chem', 0.27)], ['parts', some('parts', 0.2)]], out: RoadEvent[] = [];
  const lots = sum.flatMap(([id, k]): [ResId, number][] => k > 5 ? [[id, Math.ceil(k / 2)], [id, Math.floor(k / 2)]] : k > 0 ? [[id, k]] : []).sort(() => r() - 0.5);
  for (let i = 0; i < n; i++) { const own = lots.filter((_, k) => k % n === i); if (!own.length) continue; const loot: Partial<Record<ResId, number>> = {}; for (const [id, k] of own) loot[id] = (loot[id] ?? 0) + k; const names = ROAD_SEEN[own[0][0]]; out.push({ at: Math.round(len * (0.1 + 0.8 * (i + 0.2 + r() * 0.6) / n)), kind: 'find', text: names[Math.floor(r() * names.length)], loot, done: false }); }
  if (o.to === 'port') { if (!s.story!.told.includes('camp')) out.push({ at: Math.round(len * 0.6), kind: 'camp', text: 'Their camp lies across the road', done: false }); }   // the last road always leads past them, so nobody else lies in wait there
  else if (r() < [0, 0.1, 0.3, 0.55, 0.8, 1][o.raiders]) out.push({ at: Math.round(len * (0.35 + r() * 0.35)), kind: 'ambush', text: 'Raiders on the road', done: false }); if (s.people.length < TRUCK_BEDS && r() < 0.35) out.push({ at: Math.round(len * (0.2 + r() * 0.6)), kind: 'stranger', text: 'Somebody waves at us', done: false });
  out.sort((a, b) => a.at - b.at); for (let i = 1; i < out.length; i++) out[i].at = Math.max(out[i].at, out[i - 1].at + 5); for (const e of out) e.at = Math.min(e.at, Math.max(1, len - 3)); return out;
};
/** The convoy packs up and leaves. Half of what the player built here comes along as material, and the trucks only take so much. */
export function setOut(s: GameState, k: number): string | null {
  const st = s.story, o = st?.routes[k]; if (!st || !st.map || !o || st.next !== 'route') return 'There is no such road.'; const r = storyRnd(s), way = rmWay(st.map, o.to, o.over ?? null), len = way ? way.len : 100;
  for (const v of s.visitors) if (s.people.length < TRUCK_BEDS) { s.people.push({ ...v, job: 'rest', task: 'auto' }); storyTell(s, 'good', v.name + ' comes along.'); } s.visitors = [];
  for (const b of s.structs) if (b.hp > 0 && b.kind !== 'hq' && b.id >= (st.mine ?? 0)) { const c = refund(b), part = 0.5 * b.hp / STRUCTS[b.kind].hp; for (const id of Object.keys(c) as ResId[]) s.stock[id] += Math.floor((c[id] ?? 0) * part + 0.35); }
  for (const id of Object.keys(s.stock) as ResId[]) s.stock[id] = Math.min(STORY_CARRY[id], Math.floor(s.stock[id])); st.told.push('been ' + st.map); st.leg++; st.routes = []; s.queue = []; for (const p of s.people) if (p.job !== 'rest') p.job = 'rest'; s.trips = []; s.lost = [];
  st.drive = { from: st.map, to: o.to, over: o.over ?? null, name: o.name, len, km: way ? way.km : o.km, at: 0, rest: ROAD_OUT, end: roadEnd(o), infected: o.infected, raiders: o.raiders, supplies: o.supplies, events: roadPlan(s, o, len, r) }; st.next = 'drive'; s.hour = ROAD_OUT; return null;
}
/** The trucks drive on. Gives back what happened on these metres. An ambush or somebody at the road stops them there. */
export function roadStep(s: GameState, metres: number): RoadEvent[] {
  const st = s.story, d = st?.drive, out: RoadEvent[] = []; if (!st || !d || st.next !== 'drive') return out; const to = Math.min(d.len, d.at + Math.max(0, metres));
  const rest = (): void => { s.hour = ROAD_OUT + (d.end - ROAD_OUT) * d.at / d.len; const n = Math.floor((s.hour - d.rest) * ROAD_HEAL); if (n > 0) { d.rest += n / ROAD_HEAL; for (const p of s.people) p.hp = Math.min(p.maxHp, p.hp + n); } };
  for (const e of d.events) {
    if (e.done || e.at > to) continue; d.at = e.at; e.done = true; out.push(e); rest();
    if (e.kind === 'find') { const got: Partial<Record<ResId, number>> = {}; for (const id of Object.keys(e.loot ?? {}) as ResId[]) { const n = Math.min(e.loot![id]!, Math.max(0, STORY_CARRY[id] - s.stock[id])); if (n > 0) { got[id] = n; s.stock[id] += n; s.total.found += n; } } e.loot = got; }
    if (e.kind === 'ambush') { st.mission = storyFight(s, 'ambush', storyRnd(s), 4 + d.raiders); st.next = 'mission'; } if (e.kind === 'camp') { st.mission = storyRaid(s, storyRnd(s)); st.next = 'mission'; st.told.push('camp'); } if (e.kind !== 'find') return out;
  }
  d.at = to; rest(); return out;
}
/** Whoever waved comes along. */
export function roadTake(s: GameState): Person | null { if (s.people.length >= TRUCK_BEDS) return null; const p = ecoPerson(s), q: Person = { ...p, hp: Math.max(20, Math.round(p.maxHp * 0.6)), job: 'rest', task: 'auto' }; s.people.push(q); storyTell(s, 'good', q.name + ' comes along.'); return q; }
// a camp has no time for repairs: what stands there already is nearly whole
const campWhole = (s: GameState): void => { for (const b of s.structs) if (b.kind !== 'hq') b.hp = Math.max(b.hp, Math.round(STRUCTS[b.kind].hp * 0.9)); };
// how a camp is held, in one line
const STOP_HOLD: Partial<Record<StopId, string>> = { farm: 'One long wall over the fields, and a way out at the back.', bridge: 'Water on both sides. Hold the two ends.', railyard: 'A lane between two trains. Close both ends of it.', village: 'Three streets lead to us. Close them.' };
/** The end of the road for today: set up the camp, it gets dark. */
export function roadThere(s: GameState): void {
  const st = s.story, d = st?.drive; if (!st || !d) return; const r = storyRnd(s); s.hour = d.end; st.level = d.to === 'port' ? 5 : 3 + st.leg + (d.infected >= 4 ? 1 : 0); if (d.to === 'port') st.portDay = s.day; for (const id of ['wood', 'scrap'] as const) s.stock[id] = Math.max(14, s.stock[id]);
  storyArrive(s, d.to, r, d.supplies); storyTell(s, 'info', d.to === 'port' ? 'We drove ' + d.km + ' km. We are at the port.' : STOP_NAMES[d.to] + '. ' + STOP_HOLD[d.to]); if (d.to !== 'port') campWhole(s); st.drive = null; st.next = null;
}
/** A game that was saved in the middle of a day at a stop, before there were camps: it is evening there, and everybody is back. */
export function campNow(s: GameState): void {
  const st = s.story; if (!st || st.act !== 2 || !st.map) return;
  // 0.8.5 and before: the walls of that save fit another place. The stop gets the walls it has now, and what stood there comes back as goods
  if (st.mine === undefined) { const back: Cost = {}; for (const b of s.structs) if (b.hp > 0 && b.kind !== 'hq') { const c = refund(b); for (const id of Object.keys(c) as ResId[]) back[id] = (back[id] ?? 0) + (c[id] ?? 0) * Math.min(1, b.hp / STRUCTS[b.kind].hp); } for (const id of Object.keys(back) as ResId[]) s.stock[id] += Math.round(back[id]!); s.structs = placeBase(stopPlace(st.map, st.seed), () => s.nextId++); s.lost = []; st.mine = s.nextId; if (!st.next && !s.trips.length) { s.phase = 'day'; s.hour = Math.min(s.hour, 12); planWork(s); }   /* time to build again before it gets dark */
    if (st.told.includes('seen ' + st.map) && (!st.next || st.mission?.kind === 'part')) st.told.push('moved ' + st.map); if (!s.weapons.includes('smg')) s.weapons.push('smg'); }
  if (st.map === 'port' || st.next || s.phase !== 'day' || s.hour >= ROAD_IN) return; for (const p of s.people) if (p.job === 'trip') p.job = 'rest'; for (const v of s.visitors) if (s.people.length < TRUCK_BEDS) s.people.push({ ...v, job: 'rest', task: 'auto' }); s.trips = []; s.visitors = []; s.hour = ROAD_IN; campWhole(s);
}
/** The whole day on the road at once, for the tests and the cheat. Raiders come at the end of it. */
export function travel(s: GameState, k: number): string | null {
  const why = setOut(s, k); if (why) return why; const st = s.story!, d = st.drive!, hit = d.events.some(e => e.kind === 'ambush'), camp = d.events.some(e => e.kind === 'camp'), foes = 4 + d.raiders; d.events = d.events.filter(e => e.kind === 'find'); while (d.at < d.len) roadStep(s, 20); roadThere(s); if (hit) { st.mission = storyFight(s, 'ambush', storyRnd(s), foes); st.next = 'mission'; } if (camp) { st.mission = storyRaid(s, storyRnd(s)); st.next = 'mission'; st.told.push('camp'); } return null;
}
/** The cheat /port: the way there is behind us, and nobody was met on it. */
export function toPort(s: GameState): void {
  if (!inAct2(s)) { beginAct2(s); s.day = Math.max(s.day, LAST_NIGHT + 1); } const st = s.story!; if (st.map === 'port') return; s.trips = []; for (const p of s.people) if (p.job === 'trip') p.job = 'rest'; if (!st.told.includes('seen checkpoint')) st.told.push('seen checkpoint');
  st.leg = Math.max(2, st.leg); st.drive = null; st.routes = [{ to: 'port', name: 'The coast road', km: 90, hours: 1, infected: 3, raiders: 1, supplies: 3, text: '' }]; st.next = 'route'; travel(s, 0); st.mission = null; st.next = null; s.hour = DAY_START + 0.5;
}
/** Called after every morning report of act 2: what comes next. */
export function storyMorning(s: GameState): void {
  const st = s.story; if (!st || st.act !== 2) return; if (st.map === 'port') shipWork(s, SHIP_NIGHT);   /* they stay on board and go on while the others fight */ if (shipDone(s)) { st.next = 'sail'; return; }
  if (st.map !== 'port') { st.routes = storyRoutes(s, storyRnd(s)); st.next = 'route'; return; } st.level = Math.min(9, 5 + s.day - st.portDay); st.next = null;
  const lead = shipLead(s); if (lead && lead.id !== st.ship.engineer) { st.ship.engineer = lead.id; storyTell(s, 'bad', lead.name + ' takes over the work on the ship. It will be slower.'); } planWork(s);
}
/** Somebody lends a hand at the ship or the rocket, or goes back to other work. */
export function shipHelp(s: GameState, id: number, on: boolean): string | null {
  const st = s.story, j = shipJob(s), p = s.people.find(q => q.id === id); if (!st || !j || !p) return 'That person is not here.'; if (s.phase !== 'day') return 'Work is given out in the morning.'; const l = j.helpers.filter(h => h !== id && s.people.some(q => q.id === h));
  if (on) { if (shipLead(s) === p) return p.name + ' leads the work already.'; if (p.job === 'trip') return p.name + ' is out on a trip.'; if (l.length >= SHIP_CAP) return 'There is only room for ' + SHIP_CAP + ' helpers ' + (st.act === 3 ? 'up there.' : 'down there.'); if (!storyFit(p)) return p.name + ' is too badly hurt to work.'; l.push(id); } j.helpers = l; planWork(s); return null;
}
