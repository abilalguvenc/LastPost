// The story: ten nights at Post 7, the helicopters, and the way to the ship. Plain rules on GameState, no drawing and no clock of its own. The shape is in types.ts.
import type { DayEvent, Difficulty, GameState, MapId, MissionPlan, PartId, Person, PlaceDef, PlaceId, ResId, RouteOption, StopId, StoryRank, StoryState } from './types.ts';
import { DAY_END, DAY_START, HURT_LIMIT, LAST_NIGHT, PLACES, PLACE_ORDER, STRUCTS } from './data.ts';
import { ecoPerson, newGame, planWork, refund, tickDay } from './economy.ts';
import { PART_NAMES, SHIP_CAP, SHIP_NEED, shipDone, shipLead } from './ship.ts';
import { stopPlace } from './places.ts';
import { hallPlace } from './halls.ts';
import { placeBase } from './world.ts';
import { makeRng } from './math.ts';

export const HELI_SEATS = 6, TRUCK_BEDS = 24;
export const STOP_NAMES: Record<StopId, string> = { checkpoint: 'Checkpoint 12', farm: 'The farm', bridge: 'The river bridge', railyard: 'The railyard', village: 'The village', port: 'The port' };
const STORY_ROAD: StopId[] = ['farm', 'bridge', 'railyard', 'village'];
const STORY_CARRY: Record<ResId, number> = { wood: 60, scrap: 60, food: 60, chem: 30, parts: 24 };   // what the trucks can take along
export const helisFor = (people: number): number => Math.max(2, Math.min(5, Math.ceil(people / HELI_SEATS)));
export const inAct2 = (s: GameState): boolean => s.story?.act === 2;
export const placeTitle = (s: GameState): string => s.story?.act === 2 && s.story.map ? STOP_NAMES[s.story.map] : 'Post 7';
/** How hard this night is, counted like the nights of act 1. */
export const nightLevel = (s: GameState): number => s.story?.act === 2 ? Math.max(1, Math.round(s.story.level)) : s.day;
/** Is this the last night at Post 7, the one that ends with the helicopters? */
export const copperNight = (s: GameState): boolean => s.story?.act !== 2 && s.day >= LAST_NIGHT;
/** The last night of all: the ship is ready and leaves in the morning. */
export const sailNight = (s: GameState): boolean => inAct2(s) && shipDone(s);
/** Where we are. null = Post 7 in the town. */
export const storyPlace = (s: GameState): PlaceDef | null => s.story?.act === 2 && s.story.map ? stopPlace(s.story.map, s.story.seed) : null;
export const mapPlace = (map: MapId, seed: number): PlaceDef => map === 'road' || map === 'machines' || map === 'depot' || map === 'coldstore' ? hallPlace(map, seed) : stopPlace(map, seed);
/** Says if two states are at the same spot, so that the world does not have to be built again. */
export const storyKey = (s: GameState): string => s.story?.act === 2 && s.story.map ? s.story.map + s.story.seed : 'post' + (s.town ?? s.seed);
const storyRnd = (s: GameState): (() => number) => { s.seed = (s.seed + 0x6D2B79F5) >>> 0; return makeRng(s.seed); };   // everything random comes out of the seed of the game
const storySeed = (r: () => number): number => Math.floor(r() * 4294967295) >>> 0;
const storyFit = (p: Person): boolean => p.hp >= HURT_LIMIT;
const storyPlayers = (s: GameState): number[] => [s.you, ...(s.mates ?? []).map(m => m.id)].filter((id, k, l) => l.indexOf(id) === k && s.people.some(p => p.id === id));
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
export const radioLine = (s: GameState): string | null => inAct2(s) ? null : STORY_RADIO[s.day] ?? null;

// ---- Act 2 begins ----
const storyNew = (): StoryState => ({ act: 2, next: 'flight', map: 'checkpoint', seed: 1, leg: 0, portDay: 0, level: 3, routes: [], mission: null, ship: { work: 0, need: SHIP_NEED, parts: [], helpers: [], engineer: 0 }, lastTrip: 0, told: [] });
const storyJoin = (s: GameState, kit: 'engineer' | 'pilot' | 'trooper'): Person => {
  const p = ecoPerson(s), max = kit === 'trooper' ? 130 : 100; Object.assign(p, { kit, role: kit === 'engineer' ? 'mechanic' : 'soldier', trait: kit === 'engineer' ? 'quick' : kit === 'trooper' ? 'tough' : 'sharp', maxHp: max, hp: kit === 'pilot' ? 62 : max - 12, mood: 75, task: 'auto', job: 'rest' }); s.people.push(p); return p;
};
/** The helicopters took everybody who was on board. From here on the state is act 2, first comes the flight. */
export function beginAct2(s: GameState): void {
  const r = storyRnd(s), st = storyNew(); st.seed = storySeed(r); s.story = st;
  for (const v of s.visitors) if (s.people.length < TRUCK_BEDS - 3) s.people.push({ ...v, job: 'rest', task: 'auto' });   // who waited at the gate comes along
  s.visitors = []; s.trips = []; s.queue = []; s.lost = []; s.structs = [];
  for (const p of s.people) { const hit = 5 + r() * 25; p.job = 'rest'; if (!s.cheats?.god) p.hp = Math.max(Math.min(p.hp, 45), Math.round(p.hp - hit)); p.mood = Math.max(35, Math.min(100, Math.round(p.mood + 8))); }   // the crash
  st.ship.engineer = storyJoin(s, 'engineer').id; storyJoin(s, 'pilot'); storyJoin(s, 'trooper');
  const eat = s.people.length, have = s.stock; s.stock = { wood: Math.max(26, Math.min(40, have.wood)), scrap: Math.max(28, Math.min(40, have.scrap)), food: Math.max(eat * 2, Math.min(eat * 3, have.food)), chem: Math.max(8, Math.min(16, have.chem)), parts: Math.max(8, Math.min(14, have.parts)) };
  s.ammo = { shell: Math.max(60, Math.min(160, s.ammo.shell)), light: Math.max(s.weapons.includes('smg') ? 200 : 0, Math.min(600, s.ammo.light)), heavy: Math.max(120, Math.min(360, s.ammo.heavy)) }; if (!s.weapons.includes('rifle')) s.weapons.push('rifle');   // the troopers bring some of theirs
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
const storyArrive = (s: GameState, to: StopId, r: () => number, supplies = 3): void => {
  const st = s.story!; st.map = to; st.seed = storySeed(r); s.structs = placeBase(stopPlace(to, st.seed), () => s.nextId++); s.lost = []; s.visitors = []; s.trips = [];
  const near = PLACE_ORDER.filter(p => PLACES[p].danger <= (to === 'port' ? 5 : 4)).sort(() => r() - 0.5), many = to === 'port' ? near.length : 2 + supplies; PLACE_ORDER.forEach(p => { s.places[p] = 0; }); near.slice(0, many).forEach(p => { s.places[p] = to === 'port' ? 1 : 0.45 + 0.1 * supplies; });
  planWork(s);
};

// ---- Fights by day ----
const storyTeam = (s: GameState, most: number): number[] => { const first = storyPlayers(s), rest = s.people.filter(p => storyFit(p) && !first.includes(p.id) && p.id !== s.story?.ship.engineer).sort((a, b) => (b.role === 'soldier' ? 200 : 0) + b.hp - (a.role === 'soldier' ? 200 : 0) - a.hp); return [...first, ...rest.map(p => p.id)].slice(0, Math.max(first.length, most)); };
const storyFight = (s: GameState, kind: 'clear' | 'ambush', r: () => number, foes = 0): MissionPlan => {
  const st = s.story!, team = storyTeam(s, 5), more = storyPlayers(s).length - 1;
  return kind === 'clear' ? { kind, map: 'checkpoint', seed: st.seed, hour: s.hour, team, raiders: Math.min(12, (team.length < 3 ? 5 : team.length < 4 ? 7 : 8) + more + (s.difficulty === 'hard' ? 1 : 0) - (s.difficulty === 'easy' ? 1 : 0)), level: 2, title: 'It was a trap', goal: 'Drive the raiders out of the checkpoint' }
    : { kind, map: 'road', seed: storySeed(r), hour: s.hour, team, raiders: Math.min(12, Math.min(team.length < 3 ? 5 : team.length < 4 ? 7 : 8, foes) + more), level: 2 + st.leg, title: 'Ambush', goal: 'Fight the raiders off the road' };
};
const STORY_HALL: Record<PartId, { map: 'machines' | 'depot' | 'coldstore'; title: string; goal: string; text: string }> = {
  shaft: { map: 'machines', title: 'The machine hall', goal: 'Find the shaft coupling and carry it to the truck', text: 'A machine hall outside the port. The hoist needs a fuse, and whoever carries the coupling only has the pistol.' },
  pump: { map: 'depot', title: 'The fuel depot', goal: 'Start the pump, hold out, take it to the truck', text: 'A fuel depot in the open. The pump has to run dry before it comes off, and it is loud.' },
  radio: { map: 'coldstore', title: 'The cold store', goal: 'Find the radio in the dark and bring it to the truck', text: 'A cold store without power. The harbour radio was kept there. Take a torch, and stay quiet.' },
};
export const partText = (part: PartId): string => STORY_HALL[part].text;
export const teamMost = (s: GameState): number => Math.max(4, storyPlayers(s).length);
/** Why this part cannot be fetched now, null = the team can go. */
export function fetchWhy(s: GameState, part: PartId): string | null {
  const st = s.story; if (!st || st.map !== 'port') return 'We are not at the port.'; if (st.ship.parts.includes(part)) return 'We have it.'; if (s.phase !== 'day') return 'Nobody goes out at night.'; if (st.lastTrip === s.day) return 'One trip a day. Go again tomorrow.'; if (s.hour > DAY_END - 4) return 'Too late for today. It takes four hours.'; return null;
}
/** Off to one of the halls. The players always come along. */
export function fetchPart(s: GameState, part: PartId, ids: number[]): string | null {
  const no = fetchWhy(s, part), st = s.story; if (no || !st) return no ?? 'Not now.'; const team = [...storyPlayers(s), ...ids].filter((id, k, l) => l.indexOf(id) === k);
  if (team.length > teamMost(s)) return 'The truck takes ' + teamMost(s) + ' people.'; for (const id of team) { const p = s.people.find(q => q.id === id); if (!p) return 'That person is not here.'; if (p.job === 'trip') return p.name + ' is already out on a trip.'; if (!storyFit(p)) return p.name + ' is too badly hurt to go.'; }
  if (s.people.length > storyPlayers(s).length && s.people.filter(p => p.job !== 'trip').length <= team.length) return 'Somebody has to stay at the port.';
  const h = STORY_HALL[part], r = storyRnd(s); st.lastTrip = s.day; st.mission = { kind: 'part', map: h.map, seed: storySeed(r), hour: Math.min(17, s.hour + 0.75), team, raiders: s.difficulty === 'hard' && part === 'pump' ? 4 : 0, level: Math.min(8, st.level), part, title: h.title, goal: h.goal }; st.next = 'mission'; storyTell(s, 'info', 'A team drives out for the ' + PART_NAMES[part].toLowerCase() + '.'); return null;
}
/** What came out of a fight or a trip. won = the goal was reached. dead and hp come from the night code, by = who stopped how many. */
export function missionDone(s: GameState, won: boolean, hp: Record<number, number>, dead: { id: number; how: string }[], kills: number, raiders: number, by: Record<number, number> = {}): string[] {
  const st = s.story, m = st?.mission, out: string[] = []; if (!st || !m) return out; const say = (kind: 'info' | 'good' | 'bad', text: string): void => { out.push(text); storyTell(s, kind, text); };
  for (const p of s.people) { const h = hp[p.id]; if (typeof h === 'number' && Number.isFinite(h)) p.hp = Math.max(1, Math.min(p.maxHp, Math.round(h))); p.kills += Math.max(0, Math.floor(by[p.id]) || 0); }
  s.total.kills += Math.max(0, Math.floor(kills) || 0); st.mission = null; st.next = null;
  for (const d of dead) { const p = s.people.find(q => q.id === d.id); if (!p || s.people.length < 2) continue; s.people = s.people.filter(q => q !== p); s.fallen.push({ name: p.name, day: s.day, how: d.how }); st.ship.helpers = st.ship.helpers.filter(id => id !== p.id); say('bad', p.name + ' is dead.'); }
  if (dead.length) for (const p of s.people) p.mood = Math.max(0, p.mood - Math.min(16, 7 * dead.length)); storyYou(s);
  const lose = (share: number): void => { for (const k of Object.keys(s.stock) as ResId[]) s.stock[k] = Math.floor(s.stock[k] * share); };
  if (m.kind === 'clear') { s.hour = Math.max(s.hour, 10); if (won) { s.stock.scrap += 10; s.ammo.heavy += 60; s.stock.food += 6; say('good', 'The checkpoint is ours. The raiders left food and ammunition behind.'); } else { lose(0.55); say('bad', 'They took what they could carry and drove off. The checkpoint is ours, and half empty.'); } }
  if (m.kind === 'ambush') { if (won) { s.stock.scrap += 8 + raiders; s.stock.chem += 3; s.ammo.shell += 24; s.ammo.light += 60; say('good', 'The road is free. We took what the raiders had on them.'); } else { lose(0.5); say('bad', 'The raiders let us go, but they took half of our stores.'); } }
  if (m.kind === 'part' && m.part) { const back = Math.min(DAY_END - 0.25, Math.max(s.hour, m.hour + 2.5)), away = s.people.filter(p => m.team.includes(p.id)); for (const p of away) p.job = 'trip'; tickDay(s, back - s.hour); for (const p of away) p.job = 'rest'; /* at home the work went on */ if (won) { if (!st.ship.parts.includes(m.part)) st.ship.parts.push(m.part); for (const p of s.people) p.mood = Math.min(100, p.mood + 5); say('good', 'We have the ' + PART_NAMES[m.part].toLowerCase() + '. The work on the ship can go on.'); } else say('bad', 'The team came back without the ' + PART_NAMES[m.part].toLowerCase() + '. Try again tomorrow.'); }
  planWork(s); return out;
}
// the players always are somebody who is still here
const storyYou = (s: GameState): void => { for (const who of [null, ...(s.mates ?? [])]) { const id = who ? who.id : s.you; if (s.people.some(p => p.id === id)) continue; const taken = storyPlayers(s), p = s.people.filter(q => !taken.includes(q.id)).sort((a, b) => b.hp - a.hp)[0]; if (!p) continue; if (who) who.id = p.id; else s.you = p.id; } };

// ---- The road ----
const STORY_WAYS: Record<StopId, { name: string; text: string; km: [number, number]; hours: [number, number]; infected: StoryRank; raiders: StoryRank; supplies: StoryRank }> = {
  checkpoint: { name: '', text: '', km: [1, 1], hours: [1, 1], infected: 1, raiders: 1, supplies: 1 },
  farm: { name: 'The valley road', text: 'Open fields and one farm that still has a roof. Few infected, but anybody can see us from afar.', km: [70, 90], hours: [4, 5], infected: 2, raiders: 4, supplies: 3 },
  bridge: { name: 'The river road', text: 'Along the water to the old bridge. The river guards one side for us.', km: [55, 70], hours: [3, 4], infected: 3, raiders: 3, supplies: 2 },
  railyard: { name: 'The railway line', text: 'Next to the rails into a goods yard. Full wagons, and full of infected.', km: [45, 60], hours: [3, 4], infected: 5, raiders: 2, supplies: 5 },
  village: { name: 'The hill villages', text: 'A slow road through small places. Houses give cover, and hide whoever waits in them.', km: [60, 75], hours: [4, 6], infected: 4, raiders: 3, supplies: 4 },
  port: { name: 'The coast road', text: 'Straight to the port.', km: [90, 110], hours: [5, 6], infected: 3, raiders: 4, supplies: 3 },
};
const storyRank = (n: number): StoryRank => Math.max(1, Math.min(5, Math.round(n))) as StoryRank;
const storyRoutes = (s: GameState, r: () => number): RouteOption[] => {
  const st = s.story!, been = st.told.filter(t => t.startsWith('been ')).map(t => t.slice(5)), left = STORY_ROAD.filter(p => p !== st.map && !been.includes(p)).sort(() => r() - 0.5);
  const way = (to: StopId, more: Partial<RouteOption> = {}): RouteOption => { const w = STORY_WAYS[to], b = (a: [number, number]): number => a[0] + r() * (a[1] - a[0]), v = (n: number): StoryRank => storyRank(n + (r() < 0.3 ? 1 : 0) - (r() < 0.3 ? 1 : 0)); return { to, name: w.name, km: Math.round(b(w.km)), hours: Math.round(b(w.hours) * 2) / 2, infected: v(w.infected), raiders: v(w.raiders), supplies: v(w.supplies), text: w.text, ...more }; };
  if (st.leg < 2) return left.slice(0, 3).map(p => way(p));
  const port = [way('port'), way('port', { name: 'The forest road', text: 'Longer, but nobody has driven there for weeks. We only arrive in the afternoon.', km: 130, hours: 8, infected: 4, raiders: 1, supplies: 1 })];
  return st.leg === 2 && left.length ? [...port, way(left[0])] : port;
};
/** The convoy packs up and leaves. What was built gives half of its material back, and the trucks only take so much. */
export function travel(s: GameState, k: number): string | null {
  const st = s.story, o = st?.routes[k]; if (!st || !o || st.next !== 'route') return 'There is no such road.'; const r = storyRnd(s);
  for (const v of s.visitors) if (s.people.length < TRUCK_BEDS) { s.people.push({ ...v, job: 'rest', task: 'auto' }); storyTell(s, 'good', v.name + ' comes along.'); } s.visitors = [];
  for (const b of s.structs) if (b.hp > 0 && b.kind !== 'hq') { const c = refund(b), part = 0.5 * b.hp / STRUCTS[b.kind].hp; for (const id of Object.keys(c) as ResId[]) s.stock[id] += Math.floor((c[id] ?? 0) * part + 0.35); }
  for (const id of Object.keys(s.stock) as ResId[]) s.stock[id] = Math.min(STORY_CARRY[id], Math.floor(s.stock[id])); st.told.push('been ' + (st.map ?? '')); st.leg++; st.routes = []; s.queue = [];
  const found = o.supplies * 5; s.stock.wood = Math.max(s.stock.wood, 14) + Math.round(found * (0.5 + r() * 0.5)); s.stock.scrap = Math.max(s.stock.scrap, 14) + Math.round(found * (0.5 + r() * 0.5)); s.stock.food += Math.round(found * 0.5); s.stock.parts += Math.round(o.supplies * r()); s.stock.chem += o.supplies;
  const fight = r() < [0, 0.1, 0.3, 0.55, 0.8, 1][o.raiders]; s.hour = Math.min(15, DAY_START + 0.5 + o.hours); st.level = o.to === 'port' ? 5 : 3 + st.leg + (o.infected >= 4 ? 1 : 0); if (o.to === 'port') st.portDay = s.day; storyArrive(s, o.to, r, o.supplies);
  storyTell(s, 'info', 'We drove ' + o.km + ' km. ' + (o.to === 'port' ? 'We are at the port.' : STOP_NAMES[o.to] + ' has to do for the night.')); st.mission = fight ? storyFight(s, 'ambush', r, 4 + o.raiders) : null; st.next = fight ? 'mission' : null; return null;
}
/** The cheat /port: the way there is behind us, and nobody was met on it. */
export function toPort(s: GameState): void {
  if (!inAct2(s)) { beginAct2(s); s.day = Math.max(s.day, LAST_NIGHT + 1); } const st = s.story!; if (st.map === 'port') return; s.trips = []; for (const p of s.people) if (p.job === 'trip') p.job = 'rest'; if (!st.told.includes('seen checkpoint')) st.told.push('seen checkpoint');
  st.leg = Math.max(2, st.leg); st.routes = [{ to: 'port', name: 'The coast road', km: 90, hours: 1, infected: 3, raiders: 1, supplies: 3, text: '' }]; st.next = 'route'; travel(s, 0); st.mission = null; st.next = null;
}
/** Called after every morning report of act 2: what comes next. */
export function storyMorning(s: GameState): void {
  const st = s.story; if (!st || st.act !== 2) return; if (shipDone(s)) { st.next = 'sail'; return; }
  if (st.map !== 'port') { st.routes = storyRoutes(s, storyRnd(s)); st.next = 'route'; return; } st.level = Math.min(9, 5 + s.day - st.portDay); st.next = null;
  const lead = shipLead(s); if (lead && lead.id !== st.ship.engineer) { st.ship.engineer = lead.id; storyTell(s, 'bad', lead.name + ' takes over the work on the ship. It will be slower.'); } planWork(s);
}
/** Somebody lends a hand at the ship, or goes back to other work. */
export function shipHelp(s: GameState, id: number, on: boolean): string | null {
  const st = s.story, p = s.people.find(q => q.id === id); if (!st || !p) return 'That person is not here.'; if (s.phase !== 'day') return 'Work is given out in the morning.'; const l = st.ship.helpers.filter(h => h !== id && s.people.some(q => q.id === h));
  if (on) { if (shipLead(s) === p) return p.name + ' leads the work already.'; if (p.job === 'trip') return p.name + ' is out on a trip.'; if (l.length >= SHIP_CAP) return 'There is only room for ' + SHIP_CAP + ' helpers down there.'; if (!storyFit(p)) return p.name + ' is too badly hurt to work.'; l.push(id); } st.ship.helpers = l; planWork(s); return null;
}
