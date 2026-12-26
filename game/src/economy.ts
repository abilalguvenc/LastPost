// The rules of the day: people, food, crafting, trips, strangers, saving. Plain functions on GameState, no drawing.
// Everything random goes through s.seed, so a loaded game goes on exactly as it would have.
import type { Gifts, AmmoId, ArmPlan, ArmView, Cost, DayEvent, Difficulty, GameState, JobId, LogLine, MorningReport, NightResult, Person, PlaceId, RecipeId, ResId, RoleId, ScoutPlan, Struct, StructKind, TaskId, TraitId, Trip, TripForecast, UpgradeId, WeaponId } from './types.ts';
import { isWoman } from './lines.ts';
import { ROCKET_FUEL, SHIP_CAP, shipCrew, shipNews, shipWork, storyMend, storyOk } from './ship.ts';
import { ARM_CRATE, FREE_BOMBS, BASE_BEDS, BUILD_ORDER, DAY_END, DAY_START, DECO, FARM_WORKERS, HURT_LIMIT, LEVELS, NAMES, NAMES_BOTH, NAMES_MEN, PLACES, PLACE_ORDER, RECIPES, RES_NAMES, ROLES, START, STRUCTS, TRAITS, UPGRADES, WEAPONS, levelGain } from './data.ts';

// ---- Numbers of the day ----
const ECO_FARM_RATE = 0.5;            // food per person and hour in a garden
const ECO_FARM_CARE = 6;              // hours of work one garden needs a day, then it is done until tomorrow
const ECO_REPAIR_RATE = 80;           // health points of walls per person and hour
const ECO_REST_HEAL = 2;              // health per hour of rest
const ECO_NIGHT_HEAL = 12;            // health for everybody overnight, if they ate
const ECO_REST_MOOD = 0.5;            // mood per hour of rest
const ECO_TIRED = 3;                  // mood everybody loses each night. A few hours of rest a day make up for it, working until dark every day costs a little
const ECO_MEDIC = 1.4;
const ECO_RAISE = 0.25;               // hours until a fallen piece stands again. It costs the same as a new one
const ECO_STATION = 0.4;              // below this share of its health the station itself is mended before the walls
const ECO_WEAK = 0.6;                 // below this share a wall is weak. The scouts stay at home if the others cannot do the weak ones alone

const ECO_LATEST_BACK = 21;           // no team may plan to come back later than this
const ECO_VISIT = 0.02, ECO_VISIT_MAST = 0.1;              // chance per hour that a stranger comes, 8:00 to 17:00
const ECO_MAX_VISITORS = 3;
const ECO_LEAVE_MOOD = 20, ECO_LEAVE_CHANCE = 0.5;
const ECO_HURT = [0, 0.04, 0.1, 0.18, 0.28, 0.4];          // chance per healthy person to get hurt, by danger
const ECO_DIE = [0, 0, 0.02, 0.06, 0.11, 0.18];            // how many of the hurt do not come back, by danger
const ECO_TEAM_RISK = [0, 1.4, 1, 0.8, 0.7], ECO_TEAM_LOOT = [0, 0.6, 1, 1.35, 1.65];
const ECO_DRAIN = 0.66;                // what is left in a place after a visit, plus up to 0.1
const ECO_RES: ResId[] = ['wood', 'scrap', 'food', 'chem', 'parts'];
const ECO_AMMO: AmmoId[] = ['shell', 'light', 'heavy'];
const ECO_AMMO_NAMES: Record<AmmoId, string> = { shell: 'shells', light: 'light rounds', heavy: 'heavy rounds' };
const ECO_JOBS: JobId[] = ['rest', 'farm', 'craft', 'repair', 'trip', 'ship'], ECO_TRUCK_BEDS = 24, ECO_TRUCK_CRATES = 6;   // act 2: the trucks have room for so many, and bring so many crates every evening
const ECO_TASKS: TaskId[] = ['auto', 'rest', 'farm', 'craft', 'repair', 'scout'];
const ECO_WORK = ['repair', 'craft', 'farm'] as const;     // in this order: walls first, a garden can wait
const ECO_HUNGRY = ['farm', 'repair', 'craft'] as const;   // unless there is hardly anything left to eat
const ECO_TRADE = { repair: 'carpenter', craft: 'mechanic', farm: 'farmer' } as const;
const ECO_UP: StructKind[] = ['wall', 'steel', 'gate', 'gen', 'armoury', 'turret', 'tower', 'lamp', 'spikes', 'wire', 'drum'];   // what fell goes up again in this order, everything else after it
const ECO_TEAM = 4, ECO_GO = 8;        // most people in the scout team, hour at which it leaves
const ECO_AMMO_TASTE: Record<AmmoId, number> = { shell: 1, light: 1.6, heavy: 1.3 };   // how fast the guns eat, for sharing out the crates
const ECO_GOODS: Record<ResId, number> = { wood: 1, scrap: 1, food: 0.8, chem: 2, parts: 3 };   // what one piece is worth on the way home
const ECO_TRIP = 2.2;                  // a trip has to bring goods worth this much an hour, or the scouts do not go by themselves
const ECO_PLENTY = 5;                  // days of food at which nobody gardens by themselves any more, and food is no reason to go out
const ECO_EPS = 1e-9, ECO_CRUMB = 1e-6;   // crumbs left over from adding up many small steps must not decide anything

// Parts of whole numbers that are still growing (half a potato), and news that wait for the next look. Saved with the game, not part of the contract.
// care = hours of work every garden had today, fix = what is being repaired, weary = who rests until they feel better, open = at the last look 1 something was damaged, 2 something had fallen
// made and well = what was finished and who can work again since the last look, told = what was already said today
interface EcoRest { raise: number; food: number; heal: Record<string, number>; mood: Record<string, number>; care: Record<string, number>; fix: number; weary: number[]; open: 0 | 1 | 2; made: RecipeId[]; well: number[]; told: string[] }
const ecoRest = (s: GameState): EcoRest => {
  const x = s as GameState & { eco?: EcoRest };
  return x.eco ?? (x.eco = { raise: 0, food: 0, heal: {}, mood: {}, care: {}, fix: 0, weary: [], open: 0, made: [], well: [], told: [] });
};

// ---- Small helpers ----
// The same generator as makeRng in math.ts, but its state lives in s.seed.
const ecoRnd = (s: GameState): number => {
  s.seed = (s.seed + 0x6D2B79F5) >>> 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ecoPick = <T>(s: GameState, list: readonly T[]): T => list[Math.floor(ecoRnd(s) * list.length)];
const ecoShuffle = <T>(s: GameState, list: readonly T[]): T[] => {
  const o = [...list];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(ecoRnd(s) * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
};
const ecoRound = (s: GameState, x: number): number => Math.floor(x + ecoRnd(s));   // 2.3 becomes 2 or 3, on average 2.3
const ecoClamp = (x: number, a: number, b: number): number => x < a ? a : x > b ? b : x;
const ecoFind = (s: GameState, id: number): Person | undefined => s.people.find(p => p.id === id);
const ecoFit = (p: Person): boolean => p.hp >= HURT_LIMIT;
const ecoList = (names: string[]): string => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
const ecoLow = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const ecoThe = (place: PlaceId): string => 'the ' + ecoLow(PLACES[place].name);
const ecoTime = (h: number): string => { const m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
const ecoRes = (r: ResId, n: number): string => n === 1 && r === 'parts' ? 'part' : n === 1 && r === 'chem' ? 'chemical' : ecoLow(RES_NAMES[r]);
const ecoLootText = (loot: Cost, ammo: Partial<Record<AmmoId, number>>): string => {
  const bits: string[] = [];
  for (const r of ECO_RES) if (loot[r]) bits.push(loot[r] + ' ' + ecoRes(r, loot[r] ?? 0));
  for (const a of ECO_AMMO) if (ammo[a]) bits.push(ammo[a] + ' ' + ECO_AMMO_NAMES[a]);
  return ecoList(bits);
};
const ecoMood = (p: Person, change: number): void => { p.mood = ecoClamp(Math.round(p.mood + (change < 0 && p.trait === 'gloomy' ? change * 1.5 : change)), 0, 100); };
const ecoHour = (s: GameState): number => Math.round(s.hour * 100) / 100;
const ecoLog = (s: GameState, list: { kind: DayEvent['kind']; text: string }[]): void => {
  for (const e of list) {
    const kind: LogLine['kind'] = e.kind === 'bad' || e.kind === 'lost' ? 'bad' : e.kind === 'info' || e.kind === 'visitor' ? 'info' : 'good';
    s.log.push({ day: s.day, hour: ecoHour(s), kind, text: e.text });
  }
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
};
const ecoOnce = (s: GameState, ev: DayEvent[], key: string, kind: DayEvent['kind'], text: string | null): void => { const x = ecoRest(s); if (!text || x.told.includes(key)) return; x.told.push(key); ev.push({ kind, text }); };   // the same trouble is told once a day
const ecoGone = (s: GameState, p: Person, how: string, day: number): void => {   // dead people leave every list
  s.people = s.people.filter(q => q !== p);
  s.fallen.push({ name: p.name, day, how });
  ecoForget(s, p.id);
};
const ecoForget = (s: GameState, id: number): void => { const x = ecoRest(s); delete x.heal[id]; delete x.mood[id]; x.weary = x.weary.filter(i => i !== id); x.well = x.well.filter(i => i !== id); };
const ecoTask = (p: Person): TaskId => p.task ?? 'auto';
const ecoScouts = (s: GameState): Person[] => s.people.filter(p => ecoTask(p) === 'scout');
// the first scout team: two people, first of all those who are least needed at home, and never the ones the players are at night
const ecoFirstTeam = (s: GameState): void => {
  const out: RoleId[] = ['scout', 'soldier', 'medic', 'none', 'mechanic', 'farmer', 'carpenter'];
  for (const p of s.people.filter(q => !played(s, q.id)).sort((a, b) => out.indexOf(a.role) - out.indexOf(b.role)).slice(0, 2)) p.task = 'scout';
};
// what runs by itself when nobody has said anything yet
export const ecoArmPlan = (): ArmPlan => ({ auto: true, want: { shell: 2, light: 1, heavy: 1 } });
export const ecoScoutPlan = (): ScoutPlan => ({ auto: true, limit: 2, want: 'need' });
/** Is this one of the persons the players control? */
const played = (s: GameState, id: number): boolean => id === s.you || !!s.mates?.some(m => m.id === id);
const ecoNewYou = (s: GameState): { kind: 'info'; text: string }[] => {   // you always are somebody who is still here
  const out: { kind: 'info'; text: string }[] = [];
  for (const who of [null, ...(s.mates || [])]) {   // two players never get the same person. null = you
    if (!s.people.length || ecoFind(s, who ? who.id : s.you)) continue;
    const free = s.people.filter(q => !played(s, q.id));
    if (!free.length) { free.push(ecoPerson(s)); s.people.push(free[0]); }
    const p = free.reduce((a, b) => b.hp > a.hp ? b : a);
    if (who) who.id = p.id; else s.you = p.id;
    out.push({ kind: 'info', text: s.mates?.length ? (who && who.name ? who.name : 'One of you') + ' is ' + p.name + ' now.' : 'You carry on as ' + p.name + '.' });
  }
  return out;
};

// ---- People ----
const ecoFreeName = (s: GameState): string => {
  const used = new Set([...s.people, ...s.visitors, ...s.fallen].map(p => p.name));
  const free = NAMES.filter(n => !used.has(n));
  if (free.length) return ecoPick(s, free);
  const here = new Set([...s.people, ...s.visitors].map(p => p.name)), again = NAMES.filter(n => !here.has(n));
  if (again.length) return ecoPick(s, again);
  let n = 2; while (here.has('Ada ' + n)) n++;
  return 'Ada ' + n;
};
/** A name somebody typed or sent: one line, no odd signs, not too long. */
export const plainName = (t: unknown): string => typeof t === 'string' ? [...t.replace(/[^\p{L}\p{M}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim() : '';
/** Is this a name from the list? Up to 0.7.13 the person you played was given the name of the player. */
const ecoListed = (name: string): boolean => NAMES.includes(name) || /^Ada [0-9]+$/.test(name);
/** People talk, so the name has to fit the body and the voice. This takes no luck, everything else of a game stays as it was. */
export const ecoFitName = (s: GameState, p: Person): Person => {
  const woman = isWoman(p), fits = (n: string): boolean => NAMES_BOTH.includes(n) || NAMES_MEN.includes(n) !== woman; if (!NAMES.includes(p.name) || fits(p.name)) return p;
  const used = new Set([...s.people, ...s.visitors, ...s.fallen].map(q => q.name)), free = NAMES.filter(n => fits(n) && !used.has(n)); return free.length ? { ...p, name: free[p.look % free.length] } : p;
};
/** A new stranger with a free name and id. The night can use it for people who are saved. */
export function ecoPerson(s: GameState): Person {
  const roles: RoleId[] = ['soldier', 'farmer', 'mechanic', 'carpenter', 'scout', 'medic', 'none', 'none'];
  const role = ecoPick(s, roles), trait = ecoPick(s, Object.keys(TRAITS) as TraitId[]);
  const maxHp = trait === 'tough' ? 130 : 100;
  return ecoFitName(s, { id: s.nextId++, name: ecoFreeName(s), role, trait, hp: Math.round(maxHp * (0.55 + 0.45 * ecoRnd(s))), maxHp, mood: 55 + Math.floor(ecoRnd(s) * 21), job: 'rest', look: Math.floor(ecoRnd(s) * 1000), kills: 0, nights: 0 });
}

export function newGame(seed: number, difficulty: Difficulty): GameState {
  const start = START[difficulty], from = Number.isFinite(seed) ? seed >>> 0 : 1;
  const s: GameState = {
    version: 1, seed: from, town: from, difficulty, phase: 'day', day: 1, hour: DAY_START,
    stock: { ...start.stock }, ammo: { shell: 40, light: 0, heavy: 0 }, molotov: 2, clock: 1, medkit: 1,
    weapons: ['pistol', 'shotgun'], upgrades: [], arms: 0, people: [], you: 1, fallen: [], trips: [],
    places: Object.fromEntries(PLACE_ORDER.map(p => [p, 1])) as Record<PlaceId, number>,
    visitors: [], queue: [], structs: [], nextId: 1000, log: [], total: { kills: 0, found: 0, built: 0 },
    arm: ecoArmPlan(), scouts: ecoScoutPlan(), lost: [], gate: false,
  };
  const roles = ecoShuffle(s, ['soldier', 'farmer', 'mechanic', 'carpenter', 'scout', 'medic'] as RoleId[]);
  const traits = ecoShuffle(s, (Object.keys(TRAITS) as TraitId[]).filter(t => t !== 'hungry'));
  if (roles[0] === 'scout') [roles[0], roles[1]] = [roles[1], roles[0]];   // the first one is you and stays at home: whoever is a scout by trade belongs in the team
  for (let i = 0; i < start.people; i++) {
    const p = ecoPerson(s), maxHp = traits[i] === 'tough' ? 130 : 100;
    s.people.push(ecoFitName(s, { ...p, id: i + 1, role: roles[i], trait: traits[i], hp: maxHp, maxHp, mood: 65, task: 'auto' }));
  }
  ecoFirstTeam(s);
  s.nextId = 1000;
  ecoLog(s, [{ kind: 'info', text: 'Post 7 is ours. ' + start.people + ' people, food for ' + Math.floor(s.stock.food / eatPerDay(s)) + ' days.' }]);
  planWork(s);
  return s;
}

// ---- Stock ----
export function canPay(s: GameState, cost: Cost): boolean { return ECO_RES.every(r => s.stock[r] >= (cost[r] ?? 0)); }
export function pay(s: GameState, cost: Cost): void { for (const r of ECO_RES) s.stock[r] = Math.max(0, s.stock[r] - (cost[r] ?? 0)); }
export function giveBack(s: GameState, cost: Cost, share: number): void {
  const k = share > 0 ? Math.min(1, share) : 0;
  for (const r of ECO_RES) s.stock[r] += Math.floor((cost[r] ?? 0) * k + ECO_EPS);
}
const ecoMissing = (s: GameState, cost: Cost): string =>
  'Needs ' + ecoList(ECO_RES.filter(r => s.stock[r] < (cost[r] ?? 0)).map(r => { const n = Math.ceil((cost[r] ?? 0) - s.stock[r]); return n + ' more ' + ecoRes(r, n); })) + '.';

export function built(s: GameState, kind: StructKind): number { return s.structs.reduce((n, b) => n + (b.kind === kind && b.hp > 0 ? 1 : 0), 0); }
const ecoRoad = (s: GameState): boolean => !!s.story, ecoCape = (s: GameState): boolean => s.story?.act === 3;   // on the way to the ship, or later at the rocket: beds, light and crates come along
export function beds(s: GameState): number { if (ecoRoad(s)) return ECO_TRUCK_BEDS; return s.structs.reduce((n, b) => n + (b.kind === 'bunk' && b.hp > 0 ? levelGain(b) : 0), BASE_BEDS); }
export function power(s: GameState): { made: number; used: number } {
  let made = ecoRoad(s) ? 2 : 0, used = 0;   // in act 2 the trucks feed two floodlights
  for (const b of s.structs) if (b.hp > 0) { const w = b.kind === 'gen' ? levelGain(b) : STRUCTS[b.kind].power; if (w > 0) made += w; else used -= w; }
  return { made, used };
}
export function eatPerDay(s: GameState): number { return s.people.reduce((n, p) => n + (p.trait === 'hungry' ? 2 : 1), 0); }

// ---- Work ----
// The player says what somebody is there for, the rules find the work. Whoever has the trade for it comes first, and when nothing is left to do they rest.
export function setTask(s: GameState, id: number, task: TaskId): string | null {
  const p = ecoFind(s, id);
  if (!p) return 'That person is not here.';
  if (s.phase !== 'day') return 'Work is given out in the morning.';
  if (!ECO_TASKS.includes(task)) return 'There is no such work.';
  if (task === 'scout' && ecoTask(p) !== 'scout' && ecoScouts(s).length >= ECO_TEAM) return 'The scout team is full. Four people at most.';
  p.task = task;
  planWork(s);
  return null;
}
export function repairPerHour(s: GameState): number {
  return s.people.reduce((n, p) => n + (p.job === 'repair' && ecoFit(p) ? ECO_REPAIR_RATE * (p.role === 'carpenter' ? 2 : 1) : 0), 0);
}
const ecoBest = (s: GameState, kind: StructKind): number => s.structs.reduce((n, b) => b.kind === kind && b.hp > 0 ? Math.max(n, levelGain(b)) : n, 1);   // what the best building of this kind gives, 1 = there is none
const ecoGardens = (s: GameState): Struct[] => { const x = ecoRest(s); return s.structs.filter(b => b.kind === 'farm' && b.hp > 0 && (x.care[b.id] ?? 0) < ECO_FARM_CARE - ECO_EPS); };   // those that still need somebody today
const ecoFull = (s: GameState): boolean => s.stock.food >= ECO_PLENTY * eatPerDay(s);   // a full larder: the gardens wait until some of it is eaten
/** How much of its care a garden has had today, 0 to 1. 1 = done until tomorrow. */
export const gardenCare = (s: GameState, b: Struct): number => ecoClamp((ecoRest(s).care[b.id] ?? 0) / ECO_FARM_CARE + ECO_EPS, 0, 1);
// ---- What the night broke ----
const ecoSize = (q: Struct): [number, number] => { const d = STRUCTS[q.kind]; return q.rot & 1 ? [d.d, d.w] : [d.w, d.d]; };
const ecoHits = (q: Struct, x: number, y: number, w: number, d: number): boolean => { const [qw, qd] = ecoSize(q); return q.x < x + w && x < q.x + qw && q.y < y + d && y < q.y + qd; };
const ecoOver = (a: Struct, b: Struct): boolean => { const [w, d] = ecoSize(b); return ecoHits(a, b.x, b.y, w, d); };
// Is the ground of a fallen piece free. Nothing is bigger than 8 m, so most of the others need no closer look. The roof over the pumps of the station is open: one can build there
const ecoFree = (s: GameState, q: Struct): boolean => !s.structs.some(o => o.hp > 0 && Math.abs(o.x - q.x) < 9 && Math.abs(o.y - q.y) < 9 && (o.kind === 'hq' && !o.rot ? ecoHits(q, o.x, o.y, 8, 4) || ecoHits(q, o.x + 4, o.y + 4, 4, 2) : ecoOver(o, q)));
const ecoRound2 = (q: Struct): number => Math.atan2(q.y - 128, q.x - 128);   // one after another around the post, so that whoever repairs can walk along
const ecoRank = (q: Struct): number => { const i = ECO_UP.indexOf(q.kind); return i < 0 ? ECO_UP.length + BUILD_ORDER.indexOf(q.kind) : i; };
/** What it costs to put a fallen piece up again: walls half, rounded up. */
export const raiseCost = (kind: StructKind): Cost => { const c = STRUCTS[kind].cost; return kind === 'wall' || kind === 'steel' ? Object.fromEntries(Object.entries(c).map(([r, n]) => [r, Math.ceil(n / 2)])) : c; };
/** Fallen pieces that can stand again with what lies in store, as many as it lasts for: the ground is free. Walls first. */
export const lostNow = (s: GameState): Struct[] => {
  const have = { ...s.stock }, out: Struct[] = [];
  for (const q of [...(s.lost ?? [])].sort((a, b) => ecoRank(a) - ecoRank(b) || ecoRound2(a) - ecoRound2(b))) {
    const cost = raiseCost(q.kind);
    if (ECO_RES.some(r => have[r] < (cost[r] ?? 0)) || !ecoFree(s, q) || out.some(o => ecoOver(o, q))) continue;
    for (const r of ECO_RES) have[r] -= cost[r] ?? 0;
    out.push(q);
  }
  return out;
};
const ecoUp = (s: GameState): Struct | null => { let best: Struct | null = null; for (const q of s.lost ?? []) if ((!best || ecoRank(q) < ecoRank(best) || (ecoRank(q) === ecoRank(best) && ecoRound2(q) < ecoRound2(best))) && canPay(s, raiseCost(q.kind)) && ecoFree(s, q)) best = q; return best; };   // the first of them, asked for many times a second
// What is missing for the pieces that stay on the ground
const ecoShort = (s: GameState, of = 0): string | null => {   // of = in the morning, right after "7 fallen pieces."
  const up = lostNow(s), rest = (s.lost ?? []).filter(q => !up.includes(q) && ecoFree(s, q)), have = { ...s.stock };
  for (const q of up) for (const r of ECO_RES) have[r] -= raiseCost(q.kind)[r] ?? 0;
  const no = ECO_RES.filter(r => rest.some(q => (raiseCost(q.kind)[r] ?? 0) > have[r]));
  const steel = no.length === 1 && no[0] === 'wood' && rest.some(q => q.kind === 'wall') && have.scrap >= 12 ? ' Steel walls need no wood.' : '';
  return no.length ? 'Not enough ' + ecoList(no.map(r => ecoLow(RES_NAMES[r]))) + ' for ' + (of ? rest.length < of ? rest.length + ' of them.' : of > 1 ? 'any of them.' : 'it.' : rest.length > 1 ? rest.length + ' fallen pieces.' : 'one fallen piece.') + steel : null;
};
export function forget(s: GameState, id: number): void { s.lost = (s.lost ?? []).filter(q => q.id !== id); }
/** Takes down something that only stands around, see DECO. Always a new list, so that friends are told about it. */
export function clearDeco(s: GameState, key: string): string | null {
  const d = DECO.find(q => q.key === key), off = s.cleared ?? [];
  if (!d || d.on || (d.home && s.story?.map)) return 'That is not here.';
  if (s.phase !== 'day') return 'There is no time for that at night.';
  if (off.includes(key)) return 'That is gone already.';
  s.cleared = [...off, key]; giveBack(s, d.gives, 1); return null;
}
/** What is left to do today, in hours for one person. */
export function workLeft(s: GameState): Record<typeof ECO_WORK[number], number> {
  const x = ecoRest(s), shop = built(s, 'shop') > 0;
  return {
    repair: lostNow(s).length * ECO_RAISE + s.structs.reduce((n, b) => n + (b.hp > 0 ? Math.max(0, STRUCTS[b.kind].hp - b.hp) : 0), 0) / ECO_REPAIR_RATE,
    craft: s.queue.reduce((n, q) => n + (shop || !RECIPES[q.recipe].needsShop ? q.work : 0), 0) / ecoBest(s, 'shop'),
    farm: ecoGardens(s).reduce((n, b) => n + ECO_FARM_CARE - (x.care[b.id] ?? 0), 0),
  };
}
// The worst piece first, and one is finished before the next is begun. The station is huge: it waits for all the others unless it is about to fall.
const ecoLowHq = (b: Struct): boolean => b.kind === 'hq' && b.hp < STRUCTS.hq.hp * ECO_STATION - 1e-6;
const ecoMend = (s: GameState): Struct | null => {
  const fix = ecoRest(s).fix; let best: Struct | null = null, low = 9;
  for (const b of s.structs) {
    const full = STRUCTS[b.kind].hp;
    if (b.hp <= 0 || b.hp >= full) continue;
    const part = ecoLowHq(b) ? -2 : b.kind === 'hq' ? 1 + b.hp / full : b.id === fix ? -1 : b.hp / full;
    if (part < low) { low = part; best = b; }
  }
  return best;
};
/** The piece that is being worked on right now: something that goes up again, or else something that is mended. */
export const workAt = (s: GameState): Struct | null => ecoUp(s) ?? ecoMend(s);
// Below half of their health, or with hardly any heart left, people lie down by themselves and stay down until they feel better.
const ecoWeary = (s: GameState, p: Person): boolean => {
  const x = ecoRest(s), was = x.weary.includes(p.id), now = !ecoFit(p) || p.hp < p.maxHp * (was ? 0.7 : 0.5) || p.mood < (was ? 40 : 25);
  if (now !== was) x.weary = now ? [...x.weary, p.id] : x.weary.filter(i => i !== p.id);
  return now;
};
export function planWork(s: GameState): void {
  if (s.phase !== 'day') return;
  const left = workLeft(s), light = Math.max(1, DAY_END - 1 - s.hour), some = (h: number, inHours: number): number => h > ECO_EPS ? Math.max(1, Math.ceil(h / inHours - 0.25 - ECO_CRUMB)) : 0;
  // hands wanted: walls and the bench as soon as possible, the garden until the evening, so the farmer can do it alone
  const hands = { repair: some(left.repair, 3), craft: Math.min(4, some(left.craft, 3)), farm: ecoFull(s) ? 0 : Math.min(ecoGardens(s).length * FARM_WORKERS, some(left.farm, light)) };
  const days = s.stock.food / Math.max(1, eatPerDay(s)), order = days < 2 ? ECO_HUNGRY : ECO_WORK, free: Person[] = [], was = new Map<number, JobId>();
  let diggers = 0; const ship = shipCrew(s);
  for (const p of s.people) {
    if (p.job === 'trip') continue; if (ship.includes(p)) { p.job = 'ship'; continue; }
    const t = ecoTask(p), auto = t === 'auto' || t === 'scout'; was.set(p.id, p.job);
    if (t === 'rest' || !ecoFit(p) || (auto && ecoWeary(s, p))) p.job = 'rest';
    else if (auto) free.push(p);
    else if (left[t] > ECO_EPS && (t !== 'farm' || diggers++ < ecoGardens(s).length * FARM_WORKERS)) { p.job = t; hands[t]--; }
    else p.job = 'rest';
  }
  const give = (p: Person, j: typeof ECO_WORK[number]): void => { p.job = j; hands[j]--; free.splice(free.indexOf(p), 1); };
  for (const j of ECO_WORK) for (const p of free.filter(q => q.role === ECO_TRADE[j])) if (hands[j] > 0) give(p, j);
  const fits = (p: Person, j: JobId): number => (was.get(p.id) === j ? 8 : 0) + (p.role === 'none' ? 4 : 0) + (ecoTask(p) === 'scout' ? 0 : 2) + p.mood / 100;   // whoever is already at it stays at it
  for (const j of order) while (hands[j] > 0 && free.length) give(free.reduce((a, b) => fits(b, j) > fits(a, j) ? b : a), j);
  for (const p of free) p.job = 'rest';
}

// ---- The armoury ----
/** What it makes tonight. Crates nobody has decided about go where the least lies, and only to guns there are. */
export function armView(s: GameState): ArmView {
  const plan = s.arm ?? ecoArmPlan(), split: Record<AmmoId, number> = { shell: 0, light: 0, heavy: 0 }, rounds = { ...split };
  const crates = s.structs.reduce((n, b) => n + (b.kind === 'armoury' && b.hp > 0 ? levelGain(b) : 0), ecoRoad(s) ? ECO_TRUCK_CRATES : 0);
  let left = crates;
  if (!plan.auto) for (const a of ECO_AMMO) { split[a] = Math.min(left, Math.max(0, Math.floor(plan.want[a]) || 0)); left -= split[a]; }
  const guns = ECO_AMMO.filter(a => s.weapons.some(w => WEAPONS[w].ammo === a)), full = (a: AmmoId): number => (s.ammo[a] / ARM_CRATE[a] + split[a]) / ECO_AMMO_TASTE[a];
  while (left > 0 && guns.length) { split[guns.reduce((a, b) => full(b) < full(a) ? b : a)]++; left--; }
  for (const a of ECO_AMMO) rounds[a] = split[a] * ARM_CRATE[a];
  return { crates, split, rounds, gifts: gifts(s) };
}
/** What comes for nothing every evening: bombs out of the armoury, first-aid kits out of the clinic (one also without). More with every level and for every player, until the shelf is full. */
export function gifts(s: GameState): Gifts {
  const more = s.mates?.length ?? 0, room = (have: number): number => Math.max(0, 8 + 3 * more - have), sum = (kind: StructKind, n: readonly number[]): number => { const l = s.structs.filter(b => b.kind === kind && b.hp > 0); return l.length ? l.reduce((m, b) => m + n[(b.lvl ?? 1) - 1], more) : ecoRoad(s) ? n[0] + more : 0; };
  return { molotov: Math.min(room(s.molotov), sum('armoury', FREE_BOMBS.molotov)), clock: Math.min(room(s.clock), sum('armoury', FREE_BOMBS.clock)), medkit: Math.min(room(s.medkit), sum('clinic', FREE_BOMBS.medkit) || 1 + more) };
}
export function setArm(s: GameState, plan: ArmPlan): void { const n = (a: AmmoId): number => ecoClamp(Math.floor(Number(plan?.want?.[a])) || 0, 0, 99); s.arm = { auto: !!plan?.auto, want: { shell: n('shell'), light: n('light'), heavy: n('heavy') } }; }
export function improveCost(b: Struct): Cost | null { const l = b.lvl ?? 1, up = LEVELS[b.kind]; return up && l < 3 ? up.cost[l - 1] : null; }
export function improve(s: GameState, id: number): string | null {
  const b = s.structs.find(q => q.id === id && q.hp > 0), cost = b ? improveCost(b) : null;
  if (s.phase !== 'day') return 'Nobody builds at night.';
  if (!b || !cost) return 'There is nothing to improve here.';
  if (!canPay(s, cost)) return ecoMissing(s, cost);
  pay(s, cost); b.lvl = ((b.lvl ?? 1) + 1) as 2 | 3;
  ecoLog(s, [{ kind: 'good', text: STRUCTS[b.kind].name + ' improved. ' + LEVELS[b.kind]!.gain[b.lvl - 1] + '.' }]);
  planWork(s);
  return null;
}
/** Taking something down gives back everything that went into it. */
export function refund(b: Struct): Cost {
  const sum: Cost = { ...STRUCTS[b.kind].cost };
  for (let l = 1; l < (b.lvl ?? 1); l++) for (const r of ECO_RES) { const n = LEVELS[b.kind]?.cost[l - 1][r]; if (n) sum[r] = (sum[r] ?? 0) + n; }
  return sum;
}
const ecoFill = (s: GameState, ev: DayEvent[]): void => {
  const v = armView(s), what = ecoLootText({}, v.rounds);
  if (!v.crates) ev.push({ kind: 'bad', text: 'No armoury, so no new ammunition.' });
  else if (what) { for (const a of ECO_AMMO) s.ammo[a] += v.rounds[a]; ev.push({ kind: 'crafted', text: (ecoRoad(s) && !built(s, 'armoury') ? ecoCape(s) ? 'Out of the stores of the base came ' : 'Out of the trucks came ' : 'The armoury filled ') + v.crates + ' crates: ' + what + '.' }); }
  const g = v.gifts, n = (k: number, one: string, more: string): string[] => k ? [k + ' ' + (k > 1 ? more : one)] : [], bombs = [...n(g.molotov, 'petrol bomb', 'petrol bombs'), ...n(g.clock, 'clock bomb', 'clock bombs')], kits = n(g.medkit, 'first-aid kit', 'first-aid kits'); s.molotov += g.molotov; s.clock += g.clock; s.medkit += g.medkit;
  if (bombs.length) ev.push({ kind: 'crafted', text: (ecoRoad(s) && !built(s, 'armoury') ? 'Somebody made ' : 'The armoury also made ') + bombs.join(' and ') + '.' }); if (kits.length) ev.push({ kind: 'crafted', text: (built(s, 'clinic') ? 'The clinic packed ' : 'Somebody packed ') + kits[0] + '.' });
};

// ---- Trips ----
interface EcoRisk { hurt: number[]; lost: number[] }   // one chance per person, lost is part of hurt
const ecoRisk = (s: GameState, place: PlaceId, team: Person[], back: number): EcoRisk => {
  const d = PLACES[place].danger;
  const dark = back > DAY_END + ECO_EPS ? 1.3 + 0.25 * (back - DAY_END) : 1;   // arriving after 19:00
  const scout = team.some(p => p.role === 'scout') ? 0.7 : 1;
  const hurt: number[] = [], lost: number[] = [];
  for (const p of team) {
    const wound = ecoClamp(1 - p.hp / p.maxHp, 0, 1);
    const h = Math.min(0.9, ECO_HURT[d] * ECO_TEAM_RISK[team.length] * scout * dark * (1 + wound) * (p.trait === 'lucky' ? 0.4 : 1));
    hurt.push(h); lost.push(h * Math.min(0.6, ECO_DIE[d] * (1 + 3 * wound)));
  }
  // The forecast shows whole percent. A chance it would show as 0 is 0. And the last person alive always crawls home.
  if (ecoAny(lost) < 0.01 || s.people.length <= team.length) lost.fill(0); if (s.cheats?.god) { hurt.fill(0); lost.fill(0); }
  return { hurt, lost };
};
const ecoAny = (chances: number[]): number => 1 - chances.reduce((n, c) => n * (1 - c), 1);
const ecoBack = (s: GameState, place: PlaceId): number => Math.min(ECO_LATEST_BACK, s.hour + PLACES[place].hours);   // leaving at the last minute must not give 21.0000001
const ecoTeam = (s: GameState, place: PlaceId, ids: number[]): Person[] | string => {
  const def = PLACES[place];
  if (!ecoKey(place, PLACES)) return 'That place is not on the map.';
  if (s.phase !== 'day') return 'Nobody goes out at night.';
  if (!ids.length) return 'Choose who goes.';
  if (ids.length > 4) return 'Four people at most.';
  if (new Set(ids).size !== ids.length) return 'Nobody can go twice.';
  const team: Person[] = [];
  for (const id of ids) {
    const p = ecoFind(s, id);
    if (!p) return 'That person is not here.';
    if (p.job === 'trip') return p.name + ' is already out on a trip.';
    if (!ecoFit(p)) return p.name + ' is too badly hurt to travel.';
    team.push(p);
  }
  if (s.trips.some(t => t.place === place)) return 'A team is already on its way there.';
  if (s.places[place] <= 0) return 'Nothing is left there.';
  if (s.hour + def.hours > ECO_LATEST_BACK + ECO_EPS) return 'Too late for today. Teams have to leave by ' + ecoTime(ECO_LATEST_BACK - def.hours) + '.';
  if (s.people.length > 1 && s.people.filter(p => p.job !== 'trip').length <= team.length) return 'Somebody has to stay at the post.';
  return team;
};
const ecoCarry = (s: GameState, place: PlaceId, team: Person[], lost: number[]): number =>   // how much of the listed loot to expect
  ECO_TEAM_LOOT[team.length] * (team.some(p => p.role === 'scout') ? 1.2 : 1) * s.places[place] * (1 - lost.reduce((a, b) => a + b, 0) / team.length);

export function forecast(s: GameState, place: PlaceId, ids: number[]): TripForecast | string {
  const team = ecoTeam(s, place, ids);
  if (typeof team === 'string') return team;
  const def = PLACES[place], back = ecoBack(s, place), risk = ecoRisk(s, place, team, back), k = ecoCarry(s, place, team, risk.lost);
  const loot: Cost = {}, ammo: TripForecast['ammo'] = {};
  for (const r of ECO_RES) { const n = Math.round((def.loot[r] ?? 0) * k); if (n) loot[r] = n; }
  for (const a of ECO_AMMO) { const n = Math.round((def.ammo[a] ?? 0) * k); if (n) ammo[a] = n; }
  return { back, hurt: ecoAny(risk.hurt), lost: ecoAny(risk.lost), stranger: ecoStrangerChance(s, place) * (1 - risk.lost.reduce((n, c) => n * c, 1)), loot, ammo };
}
/** What a team that is out right now should bring home, and what so many people would find there: for the cards in the town. */
export const tripBrings = (s: GameState, t: Trip): Pick<TripForecast, 'loot' | 'ammo'> => { const team = s.people.filter(p => t.people.includes(p.id)); return ecoBrings(t.place, team.length ? ecoCarry(s, t.place, team, []) : 0); };
export const placeBrings = (s: GameState, place: PlaceId, n = 2): Pick<TripForecast, 'loot' | 'ammo'> => ecoBrings(place, ECO_TEAM_LOOT[n] * s.places[place]);
const ecoBrings = (place: PlaceId, k: number): Pick<TripForecast, 'loot' | 'ammo'> => {
  const def = PLACES[place], loot: Cost = {}, ammo: TripForecast['ammo'] = {};
  for (const r of ECO_RES) { const n = Math.round((def.loot[r] ?? 0) * k); if (n) loot[r] = n; } for (const a of ECO_AMMO) { const n = Math.round((def.ammo[a] ?? 0) * k); if (n) ammo[a] = n; } return { loot, ammo };
};
/** What the gardens give in a day when somebody looks after them. */
export const gardenFood = (s: GameState): number => s.structs.reduce((n, b) => n + (b.kind === 'farm' && b.hp > 0 ? ECO_FARM_RATE * ECO_FARM_CARE * levelGain(b) : 0), 0);
const ecoStrangerChance = (s: GameState, place: PlaceId): number => PLACES[place].stranger * (0.4 + 0.6 * s.places[place]);

export function sendTrip(s: GameState, place: PlaceId, ids: number[]): string | null {
  const team = ecoTeam(s, place, ids);
  if (typeof team === 'string') return team;
  ecoLog(s, [{ kind: 'info', text: ecoLeave(s, place, team) }]);
  planWork(s);
  return null;
}
// the scout team is called by its name, everybody else by theirs
const ecoWho = (s: GameState, team: Person[]): string => team.length > 1 && team.every(p => ecoTask(p) === 'scout') ? 'The scouts are' : ecoList(team.map(p => p.name)) + (team.length > 1 ? ' are' : ' is');
const ecoLeave = (s: GameState, place: PlaceId, team: Person[]): string => {
  const back = ecoBack(s, place);
  for (const p of team) p.job = 'trip';
  s.trips.push({ id: s.nextId++, place, people: team.map(p => p.id), left: s.hour, back });
  return ecoWho(s, team) + ' on the way to ' + ecoThe(place) + ', back at ' + ecoTime(back) + '.';
};
// The scout team goes out by itself: together, by daylight, never further than it is allowed to, to the place that has most of what is missing.
export function setScouts(s: GameState, plan: ScoutPlan): void {
  s.scouts = { auto: !!plan?.auto, limit: ecoClamp(Math.floor(Number(plan?.limit)) || 1, 1, 5) as ScoutPlan['limit'], want: plan && plan.want !== 'need' && ECO_RES.includes(plan.want) ? plan.want : 'need' };
}
const ecoGoal = (s: GameState): Record<ResId, number> => {   // so much of everything one would like to have
  const goal = { wood: 40, scrap: 45, food: 3 * eatPerDay(s), chem: ecoCape(s) && !s.story!.rocket?.parts.includes('fuel') ? 14 + ROCKET_FUEL : 14, parts: 10 };
  for (const q of s.lost ?? []) for (const r of ECO_RES) goal[r] += raiseCost(q.kind)[r] ?? 0;
  return goal;
};
const ecoNeed = (s: GameState): Record<ResId, number> => {   // what one more of each is worth today. Something is always wanted, only food can be enough
  const goal = ecoGoal(s), worth = { wood: 1, scrap: 1.2, food: s.stock.food < 1.5 * eatPerDay(s) ? 5 : 2, chem: 2.2, parts: 3 }, out = {} as Record<ResId, number>;
  for (const r of ECO_RES) out[r] = worth[r] * ecoClamp((goal[r] - s.stock[r]) / Math.max(1, goal[r]), r === 'food' ? 0.02 : 0.15, 1);
  return out;
};
// Who of the scouts can go right now. One person always stays at the post: first of all you, then whoever is hurt most.
const ecoReady = (s: GameState): Person[] => {
  const x = ecoRest(s), home = s.people.filter(p => p.job !== 'trip').length, last = (p: Person): number => played(s, p.id) ? -1 : p.hp / p.maxHp;
  const ship = shipCrew(s), team = ecoScouts(s).filter(p => p.job !== 'trip' && ecoFit(p) && !x.weary.includes(p.id) && !ship.includes(p) && !((s.story?.map === 'port' || ecoCape(s)) && played(s, p.id)));   // who works at the ship does not walk off
  while (team.length && (team.length >= home || team.length > ECO_TEAM)) team.splice(team.indexOf(team.reduce((a, b) => last(b) < last(a) ? b : a)), 1);
  return team;
};
// What a trip there is worth an hour, by what is short today. 0 = too little is left there to go for
const ecoGain = (s: GameState, place: PlaceId, team: Person[], need: Record<ResId, number>, only: ResId | null): number => {
  const def = PLACES[place], k = ecoCarry(s, place, team, []), risk = ecoRisk(s, place, team, s.hour);
  let goods = 0, gain = s.people.length < beds(s) ? ecoStrangerChance(s, place) * 6 : 0;
  for (const r of ECO_RES) { const n = (def.loot[r] ?? 0) * k; gain += n * need[r]; if (only ? r === only : r !== 'food' || !ecoFull(s)) goods += n * ECO_GOODS[r]; }
  for (const a of ECO_AMMO) if (s.weapons.some(w => WEAPONS[w].ammo === a)) { const n = (def.ammo[a] ?? 0) * k / ARM_CRATE[a]; gain += n * 3; if (!only) goods += n * 3; }
  return goods < ECO_TRIP * def.hours ? 0 : Math.max(0.01, (gain - ecoAny(risk.hurt) * 6 - ecoAny(risk.lost) * 60) / def.hours);
};
const ecoBestTrip = (s: GameState, team: Person[], ok: (d: typeof PLACES[PlaceId]) => boolean): PlaceId | null => {
  const want = (s.scouts ?? ecoScoutPlan()).want, need = ecoNeed(s);
  const best = (only: ResId | null): PlaceId | null => {
    let place: PlaceId | null = null, top = 0;
    for (const p of PLACE_ORDER) { if (s.places[p] <= 0 || !ok(PLACES[p]) || s.trips.some(t => t.place === p)) continue; const g = ecoGain(s, p, team, only ? { ...{ wood: 0.1, scrap: 0.1, food: 0.05, chem: 0.1, parts: 0.1 }, [only]: 2 } : need, only); if (g > top) { top = g; place = p; } }
    return place;
  };
  return (want === 'need' ? null : best(want)) ?? best(null);   // nothing left of what they look for: then whatever is short
};
/** Where the scout team would go next by itself, or null. */
export function scoutsNext(s: GameState): PlaceId | null {
  const plan = s.scouts ?? ecoScoutPlan(), team = ecoReady(s), hour = Math.max(s.hour, ECO_GO);
  if (!plan.auto || !team.length || ecoScouts(s).some(p => p.job === 'trip')) return null;
  return ecoBestTrip(s, team, d => d.danger <= plan.limit && hour + d.hours <= DAY_END + ECO_EPS);
}
// Something is badly short, nobody finds enough of it within the limit any more, but further out there is some
const ecoBeyond = (s: GameState, team: Person[], limit: number): ResId | null => {
  const goal = ecoGoal(s), some = (r: ResId, ok: (danger: number) => boolean): boolean => PLACE_ORDER.some(p => ok(PLACES[p].danger) && (PLACES[p].loot[r] ?? 0) * ecoCarry(s, p, team, []) * ECO_GOODS[r] >= ECO_TRIP * PLACES[p].hours);
  return ECO_RES.find(r => s.stock[r] < goal[r] * 0.3 && !some(r, d => d <= limit) && some(r, d => d > limit)) ?? null;
};
/** What keeps the scout team from bringing what is needed, in plain words. null = all is well, or it is only too late for today. */
export function scoutsWhy(s: GameState): string | null {
  const plan = s.scouts ?? ecoScoutPlan(), all = ecoScouts(s), team = ecoReady(s), far = ' left within reach. Let the scouts go further out.';
  if (!plan.auto || s.people.length < 2 || all.some(p => p.job === 'trip')) return null;
  if (!all.length) return 'Nobody is in the scout team. Choose who goes out.';
  if (!team.length) return 'The scouts need a rest and stay at home.';
  if (!ecoBestTrip(s, team, d => d.danger <= plan.limit)) return ecoBestTrip(s, team, () => true) ? 'Nothing' + far : 'Nothing left in the whole town. The scouts stay at home.';
  const no = ecoBeyond(s, team, plan.limit);
  return no ? 'Hardly any ' + ecoLow(RES_NAMES[no]) + far : null;
}
// Walls first: as long as the others cannot do them before dark, the scouts stay and help. An empty larder is worse than a broken wall.
const ecoHold = (s: GameState): boolean => {
  const x = ecoRest(s), left = lostNow(s).length * ECO_RAISE + s.structs.reduce((n, b) => n + (b.hp > 0 && (b.kind === 'wall' || b.kind === 'steel' || b.kind === 'gate') ? Math.max(0, STRUCTS[b.kind].hp * ECO_WEAK - b.hp) : 0), 0) / ECO_REPAIR_RATE;
  const hands = s.people.reduce((n, p) => n + (p.job !== 'trip' && (ecoTask(p) === 'auto' || ecoTask(p) === 'repair') && ecoFit(p) && !x.weary.includes(p.id) ? p.role === 'carpenter' ? 2 : 1 : 0), 0);
  return left > hands * (DAY_END - s.hour) + ECO_CRUMB && s.stock.food >= eatPerDay(s);
};
const ecoScoutsGo = (s: GameState, ev: DayEvent[], from: number): void => {
  if (s.hour < ECO_GO - ECO_EPS || !(s.scouts ?? ecoScoutPlan()).auto) return;
  for (const p of ecoScouts(s)) if (p.job !== 'trip') ecoWeary(s, p);
  const place = scoutsNext(s);
  ecoOnce(s, ev, 'scouts', 'info', scoutsWhy(s));
  if (!place) return;
  if (ecoHold(s)) { ecoOnce(s, ev, 'hold', 'info', 'The scouts stay and help with the walls first.'); return; }
  const team = ecoTeam(s, place, ecoReady(s).map(p => p.id));
  if (typeof team === 'string') return;
  const home = ev.slice(from).find(e => e.kind === 'back' && e.people?.length === team.length && team.every(p => e.people!.includes(p.id))), off = ecoLeave(s, place, team);
  if (home) home.text += ' Next ' + ecoThe(place) + ', back at ' + ecoTime(s.trips[s.trips.length - 1].back) + '.'; else ev.push({ kind: 'info', text: off });
};
const ecoComeBack = (s: GameState, t: Trip, ev: DayEvent[]): void => {
  s.trips = s.trips.filter(o => o !== t);
  const team = t.people.map(id => ecoFind(s, id)).filter((p): p is Person => !!p), def = PLACES[t.place];
  if (!team.length) return;
  const risk = ecoRisk(s, t.place, team, t.back), dead: Person[] = [], hurt: Person[] = [];
  team.forEach((p, i) => {
    const r = ecoRnd(s);
    p.job = 'rest';
    if (r < risk.lost[i]) dead.push(p);
    else if (r < risk.hurt[i]) { hurt.push(p); p.hp = Math.max(Math.min(p.hp, 8), Math.round(p.hp - 10 - ecoRnd(s) * (8 + def.danger * 8))); }
  });
  const home = team.filter(p => !dead.includes(p));
  if (home.length) {
    const k = ecoCarry(s, t.place, team, []) * home.length / team.length, loot: Cost = {}, ammo: Partial<Record<AmmoId, number>> = {};
    for (const r of ECO_RES) { const n = ecoRound(s, (def.loot[r] ?? 0) * k * (0.8 + 0.4 * ecoRnd(s))); if (n > 0) { loot[r] = n; s.stock[r] += n; s.total.found += n; } }
    for (const a of ECO_AMMO) { const n = ecoRound(s, (def.ammo[a] ?? 0) * k * (0.8 + 0.4 * ecoRnd(s))); if (n > 0) { ammo[a] = n; s.ammo[a] += n; } }
    const what = ecoLootText(loot, ammo);
    ev.push({ kind: 'back', text: ecoWho(s, home) + ' back from ' + ecoThe(t.place) + ' with ' + (what || 'nothing') + '.', people: home.map(p => p.id), loot });
  }
  if (hurt.length) ev.push({ kind: 'bad', text: ecoList(hurt.map(p => p.name)) + (hurt.length > 1 ? ' are' : ' is') + ' hurt.', people: hurt.map(p => p.id) });
  for (const p of dead) {
    ecoGone(s, p, 'lost at ' + ecoThe(t.place), s.day);
    ev.push({ kind: 'lost', text: p.name + ' did not come back from ' + ecoThe(t.place) + '.', people: [p.id] });
  }
  if (dead.length) { for (const p of s.people) ecoMood(p, -8 * dead.length); ev.push(...ecoNewYou(s)); }
  if (home.length && ecoRnd(s) < ecoStrangerChance(s, t.place)) ecoArrive(s, ev, ' came back with the team.');
  const left = s.places[t.place] * (ECO_DRAIN + 0.1 * ecoRnd(s));
  s.places[t.place] = left < 0.1 ? 0 : left;
};

// ---- Crafting ----
export function canCraft(s: GameState, recipe: RecipeId): string | null {
  const r = RECIPES[recipe];
  if (!ecoKey(recipe, RECIPES)) return 'Nobody knows how to make that.';
  if (r.group === 'ammo' || recipe === 'molotov' || recipe === 'clock') return 'The armoury makes that.'; if (recipe === 'medkit') return 'The clinic makes that.';
  if (r.once && ecoOwns(s, recipe)) return 'You already have this.';
  if (r.once && s.queue.some(q => q.recipe === recipe)) return 'Already on the bench.';
  if (r.needsShop && !built(s, 'shop')) return 'Needs a workshop.';
  if (r.needs && !ecoOwns(s, r.needs)) return 'Make this first: ' + ecoLow(RECIPES[r.needs].name) + '.';
  return canPay(s, r.cost) ? null : ecoMissing(s, r.cost);
}
const ecoOwns = (s: GameState, r: RecipeId): boolean =>
  r === 'arms1' ? s.arms >= 1 : r === 'arms2' ? s.arms >= 2 : r === 'arms3' ? s.arms >= 3
    : s.weapons.includes(r as WeaponId) || s.upgrades.includes(r as UpgradeId);
export function craft(s: GameState, recipe: RecipeId): string | null {
  const no = canCraft(s, recipe);
  if (no) return no;
  pay(s, RECIPES[recipe].cost);
  s.queue.push({ recipe, work: RECIPES[recipe].work });
  planWork(s);
  return null;
}
export function cancelCraft(s: GameState, index: number): void {
  const q = s.queue[index];
  if (!q) return;
  s.queue.splice(index, 1);
  giveBack(s, RECIPES[q.recipe].cost, 1);
  planWork(s);
}
const ecoFinish = (s: GameState, id: RecipeId): void => {
  const r = RECIPES[id];
  if (id === 'shell' || id === 'light' || id === 'heavy') s.ammo[id] += r.gives;
  else if (id === 'molotov' || id === 'clock' || id === 'medkit') s[id] += r.gives;
  else if (id === 'smg' || id === 'rifle') { if (!s.weapons.includes(id)) s.weapons.push(id); }
  else if (id === 'arms1' || id === 'arms2' || id === 'arms3') s.arms = Math.max(s.arms, Number(id.slice(4))) as GameState['arms'];
  else if (!s.upgrades.includes(id)) s.upgrades.push(id);
  ecoRest(s).made.push(id);
};

// ---- Strangers ----
const ecoArrive = (s: GameState, ev: DayEvent[], tail: string): void => {
  const p = ecoPerson(s);
  s.visitors.push(p);
  ev.push({ kind: 'visitor', text: p.name + (p.role === 'none' ? '' : ', ' + ecoLow(ROLES[p.role].name) + ',') + tail, people: [p.id] });
};
const ecoLetIn = (s: GameState, p: Person): string | null => {
  if (s.people.length && s.people.every(q => q.job === 'trip')) return 'Nobody is home to open the gate.';
  if (s.people.length >= beds(s)) return ecoRoad(s) ? (ecoCape(s) ? 'The rocket has no more seats.' : 'The trucks are full.') + ' There is no room for anybody else.' : 'No free bed. Build a bunkhouse first.';
  p.job = 'rest';
  p.task = p.role === 'scout' && ecoScouts(s).length < ECO_TEAM ? 'scout' : 'auto';
  s.people.push(p);
  s.visitors = s.visitors.filter(v => v !== p);
  ecoNewYou(s);
  return null;
};
export function answerVisitor(s: GameState, id: number, letIn: boolean): string | null {
  const p = s.visitors.find(v => v.id === id);
  if (!p) return 'Nobody is waiting at the gate.';
  if (s.phase !== 'day') return 'The gate stays shut at night.';
  if (letIn) { const no = ecoLetIn(s, p); if (no) return no; planWork(s); } else s.visitors = s.visitors.filter(v => v !== p);
  ecoLog(s, [letIn ? { kind: 'good', text: p.name + ' is one of us now.' } : { kind: 'info', text: p.name + ' walks on.' + ecoShame(s) }]);
  return null;
}
// Sending somebody away, or letting them wait until dark, costs mood only if there was a bed.
const ecoShame = (s: GameState): string => {
  if (!s.people.length || s.people.length >= beds(s)) return '';
  for (const q of s.people) ecoMood(q, -2);
  return ' We had a bed free.';
};

// ---- The clock ----
const ecoWork = (s: GameState, dt: number): void => {   // says nothing itself: what is worth telling waits for the next look
  if (dt <= 0) return;
  const x = ecoRest(s), shop = built(s, 'shop') > 0, bench = ecoBest(s, 'shop'), heal = ECO_REST_HEAL * ecoCare(s);   // looked up before anything goes up again: a new clinic heals from the next step on
  // Gardens: every garden wants a few hours of care, then it is done for today.
  let hands = 0;
  for (const p of s.people) { if (p.job !== 'rest' && p.job !== 'trip' && !ecoFit(p)) p.job = 'rest'; if (p.job === 'craft') hands += p.role === 'mechanic' ? 1.5 : 1; }
  const farmers = s.people.filter(p => p.job === 'farm');
  if (farmers.length) {
    let care = 0, grown = 0; for (const b of ecoGardens(s)) { const add = Math.min(farmers.length * dt - care, ECO_FARM_CARE - (x.care[b.id] ?? 0)); x.care[b.id] = (x.care[b.id] ?? 0) + add; care += add; grown += add * levelGain(b); if (care > farmers.length * dt - ECO_EPS) break; }
    x.food += ECO_FARM_RATE * grown * farmers.reduce((n, p) => n + (p.role === 'farmer' ? 1.5 : 1), 0) / farmers.length;
    const crop = Math.floor(x.food + ECO_EPS);
    if (crop > 0) { s.stock.food += crop; x.food = Math.max(0, x.food - crop); }
  }
  // What fell in the night stands up again first, then repairs: one piece is finished before the next is begun.
  for (let hours = repairPerHour(s) / ECO_REPAIR_RATE * dt; hours > ECO_EPS;) {
    const q = ecoUp(s);
    if (q) {
      const add = Math.min(hours, ECO_RAISE - x.raise); x.raise += add; hours -= add;
      if (x.raise < ECO_RAISE - ECO_EPS) break;
      x.raise = 0; pay(s, raiseCost(q.kind)); forget(s, q.id); s.structs.push({ ...q, hp: STRUCTS[q.kind].hp });
      continue;
    }
    const b = ecoMend(s);
    if (!b) break;
    const full = STRUCTS[b.kind].hp * (ecoLowHq(b) ? ECO_STATION : 1), add = Math.min(hours * ECO_REPAIR_RATE, full - b.hp);
    x.fix = b.id; b.hp += add; hours -= add / ECO_REPAIR_RATE;
    if (full - b.hp < 1e-6) b.hp = full;
  }
  shipWork(s, dt);
  // Rest heals.
  for (const p of s.people) if (p.job === 'rest') {
    const h = (x.heal[p.id] ?? 0) + heal * dt, m = (x.mood[p.id] ?? 0) + ECO_REST_MOOD * dt;
    const hn = Math.floor(h + ECO_EPS), mn = Math.floor(m + ECO_EPS), was = ecoFit(p);
    x.heal[p.id] = Math.max(0, h - hn); x.mood[p.id] = Math.max(0, m - mn);
    if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + hn);
    p.mood = Math.min(100, p.mood + mn);
    if (!was && ecoFit(p)) x.well.push(p.id);
  }
  // The bench: one thing after the other, leftover time goes into the next.
  let work = hands * dt * bench;
  while (work > ECO_EPS) {
    const q = s.queue.find(i => shop || !RECIPES[i.recipe].needsShop);
    if (!q) break;
    const used = Math.min(work, q.work);
    q.work -= used; work -= used;
    if (q.work > 1e-6) continue;
    s.queue = s.queue.filter(i => i !== q);
    ecoFinish(s, q.recipe);
  }
};
const ecoCare = (s: GameState): number => ecoBest(s, 'clinic') * (s.people.some(p => p.role === 'medic' && p.job !== 'trip') ? ECO_MEDIC : 1);

// Every quarter of an hour somebody looks around: what is broken, what is short, who has nothing to do. Most of what the radio says is said here, so that small steps and big ones tell the same story.
const ecoLook = (s: GameState, ev: DayEvent[], from: number): void => {
  const x = ecoRest(s), well = s.people.filter(p => x.well.includes(p.id)), made = x.made, shop = built(s, 'shop') > 0;
  x.well = [];
  if (well.length) ev.push({ kind: 'good', text: ecoList(well.map(p => p.name)) + ' can work again.', people: well.map(p => p.id) });
  // Small things wait until the bench is empty and are told together.
  if (made.length && (made.some(r => RECIPES[r].once) || s.hour > DAY_END - ECO_EPS || !s.queue.some(q => shop || !RECIPES[q.recipe].needsShop))) {
    x.made = [];
    ev.push({ kind: 'crafted', text: 'On the shelf: ' + ecoList(made.filter((r, i) => made.indexOf(r) === i).map(r => { const n = made.filter(o => o === r).length * RECIPES[r].gives, name = ecoLow(RECIPES[r].name); return n > 1 ? n + ' ' + name + (RECIPES[r].gives > 1 ? '' : 's') : name; })) + '.' });
  }
  if (s.lost?.length) s.lost = s.lost.filter(q => ecoFree(s, q));   // something else stands there now
  // An open gate: whoever comes and finds a bed is one of us.
  if (s.gate) for (const v of [...s.visitors]) {
    const came = ev.slice(from).find(e => e.kind === 'visitor' && e.people?.[0] === v.id);
    if (ecoLetIn(s, v)) {
      if (!came) ecoOnce(s, ev, 'bed', 'info', v.name + (ecoRoad(s) ? ' finds the gate open, but ' + (ecoCape(s) ? 'every bed is taken.' : 'the trucks are full.') : ' finds the gate open, but no free bed. Build a bunkhouse.'));
      else { came.text = came.text.slice(0, -1) + ', but no bed is free.' + (ecoRoad(s) || x.told.includes('bed') ? '' : ' Build a bunkhouse.'); x.told.push('bed'); }
      continue;
    }
    if (came) { came.kind = 'good'; came.text = came.text.replace(' is at the gate.', ' came to the gate.').replace(/\.$/, ' and is one of us now.'); } else ev.push({ kind: 'good', text: v.name + ' is one of us now.', people: [v.id] });
  }
  ecoScoutsGo(s, ev, from); ev.push(...shipNews(s)); planWork(s);
  const left = workLeft(s), was = x.open;
  x.open = s.lost?.length ? 2 : left.repair > ECO_EPS ? 1 : 0;
  if (x.open === 2 && !ecoUp(s)) ecoOnce(s, ev, 'short', 'bad', ecoShort(s));
  if (!x.open && left.craft <= ECO_EPS && (left.farm <= ECO_EPS || ecoFull(s)) && s.people.some(p => p.job === 'rest')) ecoOnce(s, ev, 'done', 'good', !shipCrew(s).length ? 'All work is done for today. Everybody rests.' : shipCrew(s).length <= SHIP_CAP ? 'Nothing is left to repair here. Whoever is free can help at the ' + (ecoCape(s) ? 'rocket.' : 'ship.') : 'Only the ' + (ecoCape(s) ? 'rocket' : 'ship') + ' is left to do. The others rest.');
  else if (was === 2 && x.open < 2 && s.hour >= 8) ecoOnce(s, ev, 'fixed', 'good', x.open ? 'What fell in the night stands again.' : 'Everything is repaired.');   // what is done before eight is not worth a word
};
// Goes forward from event to event and writes the log, so one big step and many small ones give the same day.
const ecoRun = (s: GameState, until: number): DayEvent[] => {
  const ev: DayEvent[] = [];
  while (s.hour < until) {   // compared exactly: with a tolerance here, 7.9999999 would jump over 8:00 and its stranger
    const from = ev.length, whole = Math.floor(s.hour) + 1, look = (Math.floor(s.hour * 4) + 1) / 4;
    let next = Math.min(until, look);
    for (const t of s.trips) if (t.back > s.hour && t.back < next) next = t.back;
    const crew = s.lost?.length && ecoUp(s) ? repairPerHour(s) / ECO_REPAIR_RATE : 0;   // stops for a moment at every piece that stands again: it may be a workshop
    if (crew) next = Math.min(next, s.hour + Math.max(ECO_EPS, ECO_RAISE - ecoRest(s).raise) / crew);
    ecoWork(s, next - s.hour);
    s.hour = next;
    for (const t of s.trips.filter(o => o.back <= s.hour)) ecoComeBack(s, t, ev);
    if (next === whole && whole >= 8 && whole <= 17) {
      const first = s.day === 2 && whole === 10 && !s.visitors.length;   // everybody meets one stranger early
      const chance = built(s, 'mast') ? ECO_VISIT_MAST : ECO_VISIT;
      if ((ecoRnd(s) < chance || first) && s.visitors.length < ECO_MAX_VISITORS) ecoArrive(s, ev, ' is at the gate.');
    }
    if (next === look) ecoLook(s, ev, from);
    ecoLog(s, ev.slice(from));
  }
  return ev;
};
export function tickDay(s: GameState, dtHours: number): DayEvent[] {
  if (s.phase !== 'day' || !(dtHours > 0)) return [];
  return ecoRun(s, Math.min(DAY_END, s.hour + dtHours));
}
export function endDay(s: GameState): DayEvent[] {
  if (s.phase !== 'day' && !s.trips.length) return [];
  const early = s.visitors.map(p => p.id), ev = ecoRun(s, DAY_END);   // starting the night early still lets the afternoon pass
  s.hour = DAY_END;
  const from = ev.length, waiting = s.visitors.filter(p => early.includes(p.id));   // some of them may have found the gate open
  s.visitors = s.visitors.filter(p => !early.includes(p.id));   // whoever came in the skipped hours stays until morning, nobody could answer them
  if (waiting.length) ev.push({ kind: 'info', text: ecoList(waiting.map(p => p.name)) + ' did not wait for the dark.' + ecoShame(s) });
  for (const t of [...s.trips]) ecoComeBack(s, t, ev);   // strangers they bring now wait inside until morning
  ecoFill(s, ev);
  for (const p of s.people) p.job = 'rest';
  s.phase = 'night';
  ecoLog(s, ev.slice(from));
  return ev;
}

// ---- Morning ----
export function startDay(s: GameState, night: NightResult): MorningReport {
  if (s.phase === 'day' || s.trips.length) endDay(s);
  const lines: { kind: 'info' | 'good' | 'bad'; icon?: string; text: string }[] = [];   // icon = the sign in front of it on the morning page. None = that page says it in its own way
  const count = (x: number): number => Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
  // Kills: yours to you, and each guard gets what they stopped. A night that was not counted by person is shared out, soldiers get more.
  const you = ecoFind(s, s.you), kills = count(night.kills);
  s.total.kills += kills;
  if (you) you.kills += count(night.yourKills);
  for (const m of night.mates || []) { const q = s.mates?.find(o => o.no === m.no), p = q && q.id !== s.you ? ecoFind(s, q.id) : undefined; if (p) p.kills += count(m.kills); }
  const guards = s.people.filter(p => !played(s, p.id) && ecoFit(p)), weight = (p: Person): number => p.role === 'soldier' ? 4 : 3;
  const all = guards.reduce((n, p) => n + weight(p), 0);
  let sum = 0, given = 0;
  if (night.by) { for (const p of s.people) if (!played(s, p.id)) p.kills += count(night.by[p.id] ?? 0); } else for (const p of guards) { sum += weight(p); const upTo = Math.floor(count(night.guardKills) * sum / all + ECO_EPS); p.kills += upTo - given; given = upTo; }
  // Health, then the dead.
  for (const p of s.people) {
    const hp = night.hp[p.id];
    if (typeof hp === 'number' && Number.isFinite(hp)) p.hp = ecoClamp(Math.round(hp), 1, p.maxHp);
    p.nights++;
  }
  let dead = 0; const gone: MorningReport['gone'] = [];
  for (const d of night.dead) {
    const p = ecoFind(s, d.id);
    if (!p) continue;
    dead++; gone.push({ name: p.name, how: d.how || 'killed in the night', nights: p.nights });
    ecoGone(s, p, d.how || 'killed in the night', s.day);
    lines.push({ kind: 'bad', text: p.name + ' is dead.' });
  }
  lines.push(...ecoNewYou(s).map(l => ({ ...l, icon: 'person' })));
  s.day++; s.hour = DAY_START; s.phase = 'day'; s.trips = [];
  // Of two fallen pieces on the same ground the newer one counts, the night puts it first.
  const fell: Struct[] = []; for (const q of s.lost ?? []) if (ecoFree(s, q) && !fell.some(o => ecoOver(o, q))) fell.push(q);
  s.lost = fell;
  { const x = ecoRest(s); x.care = {}; x.told = []; x.made = []; x.well = []; x.open = fell.length ? 2 : s.structs.some(b => b.hp > 0 && b.hp < STRUCTS[b.kind].hp) ? 1 : 0; }
  // What the bodies had on them grows slower than the pile.
  const salvage: Cost = {}, root = Math.sqrt(kills);
  const found: Cost = { scrap: kills ? 1 + ecoRound(s, root * 0.35) : 0, parts: ecoRound(s, root / 14), chem: ecoRound(s, root / 11) };
  for (const r of ECO_RES) { const n = found[r] ?? 0; if (n > 0) { salvage[r] = n; s.stock[r] += n; s.total.found += n; } }
  // People who were saved in the night wait inside for your answer.
  for (const p of night.strangers) {
    if ([...s.visitors, ...s.people].some(v => v.id === p.id && v.name === p.name)) continue;
    const id = ecoFind(s, p.id) || s.visitors.some(v => v.id === p.id) ? s.nextId++ : p.id;
    s.visitors.push({ ...p, id, job: 'rest', hp: ecoClamp(Math.round(p.hp), 1, p.maxHp) });
  }
  if (fell.length) {
    const no = ecoShort(s, fell.length), all = fell.length > 1 ? fell.length + ' fallen pieces' : 'One fallen piece';
    if (no) ecoRest(s).told.push('short');
    lines.push(no ? { kind: 'bad', icon: 'repair', text: all + '. ' + no } : { kind: 'info', icon: 'repair', text: all + (fell.length > 1 ? ' go' : ' goes') + ' up again today.' });
  }
  if (s.visitors.length && !(s.gate && s.people.length < beds(s))) lines.push({ kind: 'info', icon: 'person', text: ecoList(s.visitors.map(p => p.name)) + (s.visitors.length > 1 ? ' want' : ' wants') + ' to stay.' });
  // Breakfast.
  const need = eatPerDay(s), ate = Math.min(need, Math.floor(s.stock.food)), hungry = ate < need, short = need ? 1 - ate / need : 0;
  s.stock.food -= ate;
  if (hungry) lines.push({ kind: 'bad', icon: 'food', text: ate ? 'Not enough food for everybody.' : 'There is nothing to eat.' });
  else if (need && s.stock.food < need) lines.push({ kind: 'bad', icon: 'food', text: 'That was the last full meal.' });
  // Mood and health.
  const cheer = s.people.some(p => p.trait === 'cheerful') ? 3 : 0, noBed = !ecoRoad(s) && s.people.length > beds(s), care = ecoCare(s), healed: string[] = [];
  const warned = new Set(s.people.filter(p => p.mood < ECO_LEAVE_MOOD));   // only somebody who was already low the day before
  for (const p of s.people) {
    ecoMood(p, -ECO_TIRED - (hungry ? 4 + 10 * short : 0) + cheer - Math.min(18, 8 * dead) - (noBed ? 5 : 0) - (ecoFit(p) ? 0 : 4) + (count(night.wallsLost) ? 0 : 2) + (dead ? 0 : 1));
    const was = ecoFit(p);
    if (hungry) p.hp = s.cheats?.god ? p.hp : Math.max(Math.min(p.hp, HURT_LIMIT), Math.round(p.hp - 10 * short));   // hunger alone never puts anybody to bed
    else p.hp = Math.min(p.maxHp, p.hp + Math.round(ECO_NIGHT_HEAL * care));
    if (!was && ecoFit(p)) healed.push(p.name);
  }
  if (healed.length) lines.push({ kind: 'good', icon: 'check', text: ecoList(healed) + ' can work again.' });
  if (noBed) lines.push({ kind: 'bad', icon: 'bed', text: 'Some people slept on the floor.' });
  // At most one person leaves in a night, never you, and never without a day of warning.
  const left: string[] = [];
  for (const p of ecoShuffle(s, s.people.filter(q => !played(s, q.id) && warned.has(q) && q.mood < ECO_LEAVE_MOOD))) {
    if (left.length || ecoRnd(s) >= ECO_LEAVE_CHANCE) continue;
    s.people = s.people.filter(q => q !== p);
    ecoForget(s, p.id);
    left.push(p.name);
    lines.push({ kind: 'bad', icon: 'remove', text: p.name + ' left before sunrise.' });
  }
  const sad = s.people.filter(p => !played(s, p.id) && p.mood < ECO_LEAVE_MOOD).map(p => p.name);
  if (sad.length) lines.push({ kind: 'bad', icon: 'low', text: ecoList(sad) + (sad.length > 1 ? ' are' : ' is') + ' thinking about leaving.' });
  if (s.people.length && !dead && !left.length) lines.unshift({ kind: 'good', text: ecoRoad(s) ? 'We held.' : 'Post 7 holds.' });
  ecoLog(s, lines);
  planWork(s);
  return { night, salvage, ate, hungry, left, gone, lines: lines.map(l => l.text), notes: lines };
}

// ---- Saving ----
export function save(s: GameState): string { return JSON.stringify(s); }
type EcoAny = Record<string, unknown>;
const ecoObj = (x: unknown): x is EcoAny => typeof x === 'object' && x !== null && !Array.isArray(x);
const ecoNum = (x: unknown, a = 0, b = 1e12): x is number => typeof x === 'number' && x >= a && x <= b;
const ecoInt = (x: unknown, a = 0, b = 1e12): x is number => ecoNum(x, a, b) && Number.isInteger(x);
const ecoArr = (x: unknown, ok: (v: EcoAny) => boolean): boolean => Array.isArray(x) && x.every(v => ecoObj(v) && ok(v));
const ecoKey = (x: unknown, table: object): boolean => typeof x === 'string' && Object.hasOwn(table, x);
const ecoIsPerson = (p: EcoAny): boolean => ecoInt(p.id) && typeof p.name === 'string' && ecoKey(p.role, ROLES) && ecoKey(p.trait, TRAITS)
  && (p.task === undefined || ECO_TASKS.includes(p.task as TaskId)) && ecoNum(p.maxHp, 1) && ecoNum(p.hp, 0, p.maxHp) && ecoNum(p.mood, 0, 100) && ECO_JOBS.includes(p.job as JobId) && ecoNum(p.look) && ecoNum(p.kills) && ecoNum(p.nights) && (p.kit === undefined || p.kit === 'engineer' || p.kit === 'pilot' || p.kit === 'trooper');
export function load(text: string): GameState | null {
  try {
    const s: unknown = JSON.parse(text);
    if (!ecoObj(s) || s.version !== 1 || !ecoInt(s.seed, 0, 4294967295) || !ecoKey(s.difficulty, START) || (s.phase !== 'day' && s.phase !== 'night')) return null;
    if (!ecoInt(s.day, 1) || !ecoNum(s.hour, 0, 48) || !ecoInt(s.nextId, 1) || !ecoInt(s.you) || !ecoInt(s.arms, 0, 3)) return null;
    if (!ecoInt(s.town, 0, 4294967295)) s.town = s.seed;   // saved before the town had a number of its own
    for (const k of ['molotov', 'clock', 'medkit'] as const) if (ecoNum(s[k], -99, 0)) s[k] = 0;   // two players once could take the last one at the same time
    if (!ecoNum(s.molotov) || !ecoNum(s.clock) || !ecoNum(s.medkit)) return null;
    const { stock, ammo, places, total } = s;
    if (!ecoObj(stock) || !ECO_RES.every(r => ecoNum(stock[r])) || !ecoObj(ammo) || !ECO_AMMO.every(a => ecoNum(ammo[a]))) return null;
    if (!ecoObj(places) || !PLACE_ORDER.every(p => ecoNum(places[p], 0, 1)) || !ecoObj(total) || !['kills', 'found', 'built'].every(k => ecoNum(total[k]))) return null;
    if (!Array.isArray(s.weapons) || !s.weapons.includes('pistol') || !s.weapons.every(w => ecoKey(w, WEAPONS)) || !Array.isArray(s.upgrades) || !s.upgrades.every(u => UPGRADES.includes(u))) return null;
    if (!ecoArr(s.people, ecoIsPerson) || !ecoArr(s.visitors, ecoIsPerson)) return null;
    if (!ecoArr(s.fallen, f => typeof f.name === 'string' && ecoNum(f.day) && typeof f.how === 'string')) return null;
    if (!ecoArr(s.queue, q => ecoKey(q.recipe, RECIPES) && ecoNum(q.work))) return null;
    if (!ecoArr(s.structs, b => ecoInt(b.id) && ecoKey(b.kind, STRUCTS) && ecoNum(b.x, -1e4, 1e4) && ecoNum(b.y, -1e4, 1e4) && ecoInt(b.rot, 0, 3) && ecoNum(b.hp))) return null;
    if (!ecoArr(s.log, l => ecoNum(l.day) && ecoNum(l.hour) && (l.kind === 'info' || l.kind === 'good' || l.kind === 'bad') && typeof l.text === 'string')) return null;
    if (!ecoArr(s.trips, t => ecoInt(t.id) && ecoKey(t.place, PLACES) && ecoNum(t.left, 0, DAY_END) && ecoNum(t.back, t.left, ECO_LATEST_BACK) && Array.isArray(t.people) && t.people.length > 0 && t.people.length <= 4)) return null;
    const g = s as unknown as GameState; if (!storyOk(g)) return null; storyMend(g);
    if (g.phase === 'night' && g.trips.length) return null;
    // Everybody once, and on a trip exactly if a trip lists them.
    const ids = [...g.people, ...g.visitors].map(p => p.id), out = g.trips.flatMap(t => t.people);
    if (new Set(ids).size !== ids.length || new Set(out).size !== out.length) return null;
    if (out.some(id => ecoFind(g, id)?.job !== 'trip') || g.people.some(p => p.job === 'trip' && !out.includes(p.id))) return null;
    if (g.people.length && !ecoFind(g, g.you)) return null;
    g.nextId = [...ids, ...g.trips.map(t => t.id), ...g.structs.map(b => b.id)].reduce((n, id) => Math.max(n, id + 1), g.nextId);   // never the same id twice
    for (const p of [...g.people, ...g.visitors]) p.hp = Math.max(1, p.hp);
    for (const p of g.people) if (!ecoListed(p.name)) p.name = ecoFreeName(g);
    for (const b of g.structs) if (!LEVELS[b.kind] || !ecoInt(b.lvl, 1, 3)) delete b.lvl;
    if (!ecoArr(s.lost, b => ecoInt(b.id) && ecoKey(b.kind, STRUCTS) && b.kind !== 'hq' && ecoNum(b.x, -1e4, 1e4) && ecoNum(b.y, -1e4, 1e4) && ecoInt(b.rot, 0, 3))) delete g.lost;
    for (const b of g.lost ?? []) if (!LEVELS[b.kind] || !ecoInt(b.lvl, 1, 3)) delete b.lvl;
    g.nextId = (g.lost ?? []).reduce((n, b) => Math.max(n, b.id + 1), g.nextId);
    if (s.mates !== undefined && !ecoArr(s.mates, m => ecoInt(m.no) && ecoInt(m.id) && typeof m.name === 'string')) delete g.mates;
    if (s.cleared !== undefined) { const c = s.cleared; g.cleared = Array.isArray(c) ? DECO.map(d => d.key).filter(k => c.includes(k)) : []; }
    g.gate = s.gate === true; if (s.cheats !== undefined) g.cheats = { god: ecoObj(s.cheats) && s.cheats.god === true };
    // What runs by itself. Saves from before that get the usual orders, and their scouts become the scout team. arm stays open: begin() then gives them an armoury.
    if (!ecoObj(s.scouts)) { g.scouts = ecoScoutPlan(); if (!ecoScouts(g).length) ecoFirstTeam(g); } else setScouts(g, g.scouts!);
    for (const p of ecoScouts(g).slice(ECO_TEAM)) p.task = 'auto';
    delete (g as unknown as EcoAny).keep;   // from the time when bombs were made on the bench
    if (ecoObj(s.arm) && ecoObj(s.arm.want)) setArm(g, g.arm!); else delete g.arm;
    delete (g as unknown as EcoAny).jobs;
    const x = s.eco, map = (m: unknown): boolean => ecoObj(m) && Object.values(m).every(v => ecoNum(v, 0, 1));
    if (!ecoObj(x) || !ecoNum(x.food, 0, 1) || !ecoNum(x.raise, 0, 1) || !map(x.heal) || !map(x.mood) || !ecoObj(x.care) || !Object.values(x.care).every(v => ecoNum(v, 0, ECO_FARM_CARE)) || !ecoNum(x.fix) || !Array.isArray(x.weary) || !x.weary.every(v => ecoInt(v))
      || !ecoInt(x.open, 0, 2) || !Array.isArray(x.made) || !x.made.every(v => ecoKey(v, RECIPES)) || !Array.isArray(x.well) || !x.well.every(v => ecoInt(v)) || !Array.isArray(x.told) || !x.told.every(v => typeof v === 'string')) delete s.eco;
    return g;
  } catch { return null; }
}
