// The rules of the day: people, food, crafting, trips, strangers, saving. Plain functions on GameState, no drawing.
// Everything random goes through s.seed, so a loaded game goes on exactly as it would have.
import type { AmmoId, Cost, DayEvent, Difficulty, GameState, JobId, LogLine, MorningReport, NightResult, Person, PlaceId, RecipeId, ResId, RoleId, StructKind, TraitId, Trip, TripForecast, UpgradeId, WeaponId } from './types.ts';
import { BASE_BEDS, BUNK_BEDS, DAY_END, DAY_START, FARM_WORKERS, HURT_LIMIT, NAMES, PLACES, PLACE_ORDER, RECIPES, RES_NAMES, ROLES, START, STRUCTS, TRAITS, UPGRADES, WEAPONS } from './data.ts';

// ---- Numbers of the day ----
const ECO_FARM_RATE = 0.2;            // food per person and hour in a garden
const ECO_REPAIR_RATE = 80;           // health points of walls per person and hour
const ECO_REST_HEAL = 2;              // health per hour of rest
const ECO_NIGHT_HEAL = 12;            // health for everybody overnight, if they ate
const ECO_REST_MOOD = 0.8;            // mood per hour of rest
const ECO_TIRED = 8;                  // mood everybody loses each night, so nobody can work ten days without a break
const ECO_CLINIC = 3, ECO_MEDIC = 1.4;
const ECO_LATEST_BACK = 21;           // no team may plan to come back later than this
const ECO_VISIT = 0.02, ECO_VISIT_MAST = 0.1;              // chance per hour that a stranger comes, 8:00 to 17:00
const ECO_MAX_VISITORS = 3;
const ECO_LEAVE_MOOD = 20, ECO_LEAVE_CHANCE = 0.5;
const ECO_HURT = [0, 0.04, 0.1, 0.18, 0.28, 0.4];          // chance per healthy person to get hurt, by danger
const ECO_DIE = [0, 0, 0.02, 0.06, 0.11, 0.18];            // how many of the hurt do not come back, by danger
const ECO_TEAM_RISK = [0, 1.4, 1, 0.8, 0.7], ECO_TEAM_LOOT = [0, 0.6, 1, 1.35, 1.65];
const ECO_RES: ResId[] = ['wood', 'scrap', 'food', 'chem', 'parts'];
const ECO_AMMO: AmmoId[] = ['shell', 'light', 'heavy'];
const ECO_AMMO_NAMES: Record<AmmoId, string> = { shell: 'shells', light: 'light rounds', heavy: 'heavy rounds' };
const ECO_JOBS: JobId[] = ['rest', 'farm', 'craft', 'repair', 'trip'];
const ECO_EPS = 1e-9;

// Parts of whole numbers that are still growing (half a potato). Saved with the game, not part of the contract.
interface EcoRest { food: number; heal: Record<string, number>; mood: Record<string, number> }
const ecoRest = (s: GameState): EcoRest => {
  const x = s as GameState & { eco?: EcoRest };
  return x.eco ?? (x.eco = { food: 0, heal: {}, mood: {} });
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
const ecoGone = (s: GameState, p: Person, how: string, day: number): void => {   // dead people leave every list
  s.people = s.people.filter(q => q !== p);
  s.fallen.push({ name: p.name, day, how });
  ecoForget(s, p.id);
};
const ecoForget = (s: GameState, id: number): void => { const x = ecoRest(s); delete x.heal[id]; delete x.mood[id]; };
const ecoNewYou = (s: GameState): { kind: 'info'; text: string }[] => {   // you always are somebody who is still here
  const out: { kind: 'info'; text: string }[] = [];
  for (const who of s.mate ? ['you', 'mate'] as const : ['you'] as const) {   // two players never get the same person
    if (!s.people.length || ecoFind(s, s[who]!)) continue;
    const free = s.people.filter(q => q.id !== (who === 'you' ? s.mate : s.you));
    if (!free.length) { free.push(ecoPerson(s)); s.people.push(free[0]); }
    const p = free.reduce((a, b) => b.hp > a.hp ? b : a);
    s[who] = p.id;
    out.push({ kind: 'info', text: s.mate ? 'One of you is ' + p.name + ' now.' : 'You carry on as ' + p.name + '.' });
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
/** A new stranger with a free name and id. The night can use it for people who are saved. */
export function ecoPerson(s: GameState): Person {
  const roles: RoleId[] = ['soldier', 'farmer', 'mechanic', 'carpenter', 'scout', 'medic', 'none', 'none'];
  const role = ecoPick(s, roles), trait = ecoPick(s, Object.keys(TRAITS) as TraitId[]);
  const maxHp = trait === 'tough' ? 130 : 100;
  return { id: s.nextId++, name: ecoFreeName(s), role, trait, hp: Math.round(maxHp * (0.55 + 0.45 * ecoRnd(s))), maxHp, mood: 55 + Math.floor(ecoRnd(s) * 21), job: 'rest', look: Math.floor(ecoRnd(s) * 1000), kills: 0, nights: 0 };
}

export function newGame(seed: number, difficulty: Difficulty): GameState {
  const start = START[difficulty], from = Number.isFinite(seed) ? seed >>> 0 : 1;
  const s: GameState = {
    version: 1, seed: from, town: from, difficulty, phase: 'day', day: 1, hour: DAY_START,
    stock: { ...start.stock }, ammo: { shell: 40, light: 0, heavy: 0 }, molotov: 2, clock: 1, medkit: 1,
    weapons: ['pistol', 'shotgun'], upgrades: [], arms: 0, people: [], you: 1, fallen: [], trips: [],
    places: Object.fromEntries(PLACE_ORDER.map(p => [p, 1])) as Record<PlaceId, number>,
    visitors: [], queue: [], structs: [], nextId: 1000, log: [], total: { kills: 0, found: 0, built: 0 },
  };
  const roles = ecoShuffle(s, ['soldier', 'farmer', 'mechanic', 'carpenter', 'scout', 'medic'] as RoleId[]);
  const traits = ecoShuffle(s, (Object.keys(TRAITS) as TraitId[]).filter(t => t !== 'hungry'));
  for (let i = 0; i < start.people; i++) {
    const p = ecoPerson(s), maxHp = traits[i] === 'tough' ? 130 : 100;
    s.people.push({ ...p, id: i + 1, role: roles[i], trait: traits[i], hp: maxHp, maxHp, mood: 65 });
  }
  s.nextId = 1000;
  ecoLog(s, [{ kind: 'info', text: 'Post 7 is ours. ' + start.people + ' people, food for ' + Math.floor(s.stock.food / eatPerDay(s)) + ' days.' }]);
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
export function beds(s: GameState): number { return BASE_BEDS + BUNK_BEDS * built(s, 'bunk'); }
export function power(s: GameState): { made: number; used: number } {
  let made = 0, used = 0;
  for (const b of s.structs) if (b.hp > 0) { const w = STRUCTS[b.kind].power; if (w > 0) made += w; else used -= w; }
  return { made, used };
}
export function eatPerDay(s: GameState): number { return s.people.reduce((n, p) => n + (p.trait === 'hungry' ? 2 : 1), 0); }

// ---- Jobs ----
export function setJob(s: GameState, id: number, job: JobId): string | null {
  const p = ecoFind(s, id);
  if (!p) return 'That person is not here.';
  if (s.phase !== 'day') return 'Jobs are given out in the morning.';
  if (p.job === 'trip') return p.name + ' is out on a trip.';
  if (job === 'trip') return 'Choose a place on the map first.';
  if (!ECO_JOBS.includes(job)) return 'There is no such job.';
  if (p.job === job) return null;
  if (job !== 'rest' && !ecoFit(p)) return p.name + ' is badly hurt and has to rest.';
  if (job === 'farm') {
    const places = built(s, 'farm') * FARM_WORKERS;
    if (!places) return 'Build a garden first.';
    if (s.people.filter(q => q.job === 'farm').length >= places) return 'The gardens are full. Build another one.';
  }
  p.job = job;
  return null;
}
export function repairPerHour(s: GameState): number {
  return s.people.reduce((n, p) => n + (p.job === 'repair' && ecoFit(p) ? ECO_REPAIR_RATE * (p.role === 'carpenter' ? 2 : 1) : 0), 0);
}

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
  if (ecoAny(lost) < 0.01 || s.people.length <= team.length) lost.fill(0);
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
const ecoStrangerChance = (s: GameState, place: PlaceId): number => PLACES[place].stranger * (0.4 + 0.6 * s.places[place]);

export function sendTrip(s: GameState, place: PlaceId, ids: number[]): string | null {
  const team = ecoTeam(s, place, ids);
  if (typeof team === 'string') return team;
  for (const p of team) p.job = 'trip';
  s.trips.push({ id: s.nextId++, place, people: [...ids], left: s.hour, back: ecoBack(s, place) });
  ecoLog(s, [{ kind: 'info', text: ecoList(team.map(p => p.name)) + (team.length > 1 ? ' are' : ' is') + ' on the way to ' + ecoThe(place) + '.' }]);
  return null;
}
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
    ev.push({ kind: 'back', text: ecoList(home.map(p => p.name)) + (home.length > 1 ? ' are' : ' is') + ' back from ' + ecoThe(t.place) + ' with ' + (what || 'nothing') + '.', people: home.map(p => p.id), loot });
  }
  if (hurt.length) ev.push({ kind: 'bad', text: ecoList(hurt.map(p => p.name)) + (hurt.length > 1 ? ' are' : ' is') + ' hurt.', people: hurt.map(p => p.id) });
  for (const p of dead) {
    ecoGone(s, p, 'lost at ' + ecoThe(t.place), s.day);
    ev.push({ kind: 'lost', text: p.name + ' did not come back from ' + ecoThe(t.place) + '.', people: [p.id] });
  }
  if (dead.length) { for (const p of s.people) ecoMood(p, -8 * dead.length); ev.push(...ecoNewYou(s)); }
  if (home.length && ecoRnd(s) < ecoStrangerChance(s, t.place)) ecoArrive(s, ev, ' came back with the team.');
  const left = s.places[t.place] * (0.6 + 0.1 * ecoRnd(s));
  s.places[t.place] = left < 0.1 ? 0 : left;
};

// ---- Crafting ----
export function canCraft(s: GameState, recipe: RecipeId): string | null {
  const r = RECIPES[recipe];
  if (!ecoKey(recipe, RECIPES)) return 'Nobody knows how to make that.';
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
  return null;
}
export function cancelCraft(s: GameState, index: number): void {
  const q = s.queue[index];
  if (!q) return;
  s.queue.splice(index, 1);
  giveBack(s, RECIPES[q.recipe].cost, 1);
}
const ecoFinish = (s: GameState, id: RecipeId, ev: DayEvent[]): void => {
  const r = RECIPES[id];
  if (id === 'shell' || id === 'light' || id === 'heavy') s.ammo[id] += r.gives;
  else if (id === 'molotov' || id === 'clock' || id === 'medkit') s[id] += r.gives;
  else if (id === 'smg' || id === 'rifle') { if (!s.weapons.includes(id)) s.weapons.push(id); }
  else if (id === 'arms1' || id === 'arms2' || id === 'arms3') s.arms = Math.max(s.arms, Number(id.slice(4))) as GameState['arms'];
  else if (!s.upgrades.includes(id)) s.upgrades.push(id);
  ev.push({ kind: 'crafted', text: 'On the shelf: ' + (r.gives > 1 ? r.gives + ' ' : '') + ecoLow(r.name) + '.' });
};

// ---- Strangers ----
const ecoArrive = (s: GameState, ev: DayEvent[], tail: string): void => {
  const p = ecoPerson(s);
  s.visitors.push(p);
  ev.push({ kind: 'visitor', text: p.name + (p.role === 'none' ? '' : ', ' + ecoLow(ROLES[p.role].name) + ',') + tail, people: [p.id] });
};
export function answerVisitor(s: GameState, id: number, letIn: boolean): string | null {
  const p = s.visitors.find(v => v.id === id);
  if (!p) return 'Nobody is waiting at the gate.';
  if (s.phase !== 'day') return 'The gate stays shut at night.';
  if (letIn) {
    if (s.people.length && s.people.every(q => q.job === 'trip')) return 'Nobody is home to open the gate.';
    if (s.people.length >= beds(s)) return 'No free bed. Build a bunkhouse first.';
    p.job = 'rest';
    s.people.push(p);
    ecoNewYou(s);
  }
  s.visitors = s.visitors.filter(v => v !== p);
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
const ecoWork = (s: GameState, dt: number, ev: DayEvent[]): void => {
  if (dt <= 0) return;
  const x = ecoRest(s);
  // Gardens. Somebody whose garden is gone stops.
  let places = built(s, 'farm') * FARM_WORKERS, grow = 0, hands = 0;
  for (const p of s.people) {
    if (p.job !== 'rest' && p.job !== 'trip' && !ecoFit(p)) p.job = 'rest';
    if (p.job === 'farm') { if (places-- > 0) grow += ECO_FARM_RATE * (p.role === 'farmer' ? 1.5 : 1); else p.job = 'rest'; }
    if (p.job === 'craft') hands += p.role === 'mechanic' ? 1.5 : 1;
  }
  x.food += grow * dt;
  const crop = Math.floor(x.food + ECO_EPS);
  if (crop > 0) { s.stock.food += crop; x.food = Math.max(0, x.food - crop); }
  // Rest heals.
  const heal = ECO_REST_HEAL * ecoCare(s);
  for (const p of s.people) if (p.job === 'rest') {
    const h = (x.heal[p.id] ?? 0) + heal * dt, m = (x.mood[p.id] ?? 0) + ECO_REST_MOOD * dt;
    const hn = Math.floor(h + ECO_EPS), mn = Math.floor(m + ECO_EPS), was = ecoFit(p);
    x.heal[p.id] = Math.max(0, h - hn); x.mood[p.id] = Math.max(0, m - mn);
    if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + hn);
    p.mood = Math.min(100, p.mood + mn);
    if (!was && ecoFit(p)) ev.push({ kind: 'good', text: p.name + ' can work again.', people: [p.id] });
  }
  // The bench: one thing after the other, leftover time goes into the next.
  const shop = built(s, 'shop') > 0;
  let work = hands * dt * (shop ? 2 : 1);
  while (work > ECO_EPS) {
    const q = s.queue.find(i => shop || !RECIPES[i.recipe].needsShop);
    if (!q) break;
    const used = Math.min(work, q.work);
    q.work -= used; work -= used;
    if (q.work > 1e-6) continue;
    s.queue = s.queue.filter(i => i !== q);
    ecoFinish(s, q.recipe, ev);
    if (!s.queue.length) ev.push({ kind: 'info', text: 'The bench is empty.' });
  }
};
const ecoCare = (s: GameState): number => (built(s, 'clinic') ? ECO_CLINIC : 1) * (s.people.some(p => p.role === 'medic' && p.job !== 'trip') ? ECO_MEDIC : 1);

// Goes forward from event to event and writes the log, so one big step and many small ones give the same day.
const ecoRun = (s: GameState, until: number): DayEvent[] => {
  const ev: DayEvent[] = [];
  while (s.hour < until) {   // compared exactly: with a tolerance here, 7.9999999 would jump over 8:00 and its stranger
    const from = ev.length, whole = Math.floor(s.hour) + 1;
    let next = Math.min(until, whole);
    for (const t of s.trips) if (t.back > s.hour && t.back < next) next = t.back;
    ecoWork(s, next - s.hour, ev);
    s.hour = next;
    for (const t of s.trips.filter(o => o.back <= s.hour)) ecoComeBack(s, t, ev);
    if (next === whole && whole >= 8 && whole <= 17) {
      const first = s.day === 2 && whole === 10 && !s.visitors.length;   // everybody meets one stranger early
      const chance = built(s, 'mast') ? ECO_VISIT_MAST : ECO_VISIT;
      if ((ecoRnd(s) < chance || first) && s.visitors.length < ECO_MAX_VISITORS) ecoArrive(s, ev, ' is at the gate.');
    }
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
  const waiting = [...s.visitors];
  let fix = repairPerHour(s) * Math.max(0, DAY_END - s.hour);   // whoever repairs works on until dark, too
  for (const q of s.structs.filter(o => o.hp > 0 && o.hp < STRUCTS[o.kind].hp).sort((a, b) => a.hp / STRUCTS[a.kind].hp - b.hp / STRUCTS[b.kind].hp)) { const add = Math.min(fix, STRUCTS[q.kind].hp - q.hp); q.hp += add; fix -= add; }
  const ev = ecoRun(s, DAY_END);   // starting the night early still lets the afternoon pass
  s.hour = DAY_END;
  const from = ev.length;
  s.visitors = s.visitors.filter(p => !waiting.includes(p));   // whoever came in the skipped hours stays until morning, nobody could answer them
  if (waiting.length) ev.push({ kind: 'info', text: ecoList(waiting.map(p => p.name)) + ' did not wait for the dark.' + ecoShame(s) });
  for (const t of [...s.trips]) ecoComeBack(s, t, ev);   // strangers they bring now wait inside until morning
  for (const p of s.people) p.job = 'rest';
  s.phase = 'night';
  ecoLog(s, ev.slice(from));
  return ev;
}

// ---- Morning ----
export function startDay(s: GameState, night: NightResult): MorningReport {
  if (s.phase === 'day' || s.trips.length) endDay(s);
  const lines: { kind: 'info' | 'good' | 'bad'; text: string }[] = [];
  const count = (x: number): number => Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
  // Kills: yours to you, those of the guards shared out, soldiers get more.
  const you = ecoFind(s, s.you), mate = s.mate ? ecoFind(s, s.mate) : undefined, kills = count(night.kills);
  s.total.kills += kills;
  if (you) you.kills += count(night.yourKills);
  if (mate && mate !== you) mate.kills += count(night.mateKills ?? 0);
  const guards = s.people.filter(p => p !== you && p !== mate && ecoFit(p)), weight = (p: Person): number => p.role === 'soldier' ? 4 : 3;
  const all = guards.reduce((n, p) => n + weight(p), 0);
  let sum = 0, given = 0;
  for (const p of guards) { sum += weight(p); const upTo = Math.floor(count(night.guardKills) * sum / all + ECO_EPS); p.kills += upTo - given; given = upTo; }
  // Health, then the dead.
  for (const p of s.people) {
    const hp = night.hp[p.id];
    if (typeof hp === 'number' && Number.isFinite(hp)) p.hp = ecoClamp(Math.round(hp), 1, p.maxHp);
    p.nights++;
  }
  let dead = 0;
  for (const d of night.dead) {
    const p = ecoFind(s, d.id);
    if (!p) continue;
    dead++;
    ecoGone(s, p, d.how || 'killed in the night', s.day);
    lines.push({ kind: 'bad', text: p.name + ' is dead.' });
  }
  lines.push(...ecoNewYou(s));
  s.day++; s.hour = DAY_START; s.phase = 'day'; s.trips = [];
  // What the bodies had on them grows slower than the pile.
  const salvage: Cost = {}, root = Math.sqrt(kills);
  const found: Cost = { scrap: kills ? 1 + ecoRound(s, root * 0.6) : 0, parts: ecoRound(s, root / 14), chem: ecoRound(s, root / 11) };
  for (const r of ECO_RES) { const n = found[r] ?? 0; if (n > 0) { salvage[r] = n; s.stock[r] += n; s.total.found += n; } }
  // People who were saved in the night wait inside for your answer.
  for (const p of night.strangers) {
    if ([...s.visitors, ...s.people].some(v => v.id === p.id && v.name === p.name)) continue;
    const id = ecoFind(s, p.id) || s.visitors.some(v => v.id === p.id) ? s.nextId++ : p.id;
    s.visitors.push({ ...p, id, job: 'rest', hp: ecoClamp(Math.round(p.hp), 1, p.maxHp) });
  }
  if (s.visitors.length) lines.push({ kind: 'info', text: ecoList(s.visitors.map(p => p.name)) + (s.visitors.length > 1 ? ' want' : ' wants') + ' to stay.' });
  // Breakfast.
  const need = eatPerDay(s), ate = Math.min(need, Math.floor(s.stock.food)), hungry = ate < need, short = need ? 1 - ate / need : 0;
  s.stock.food -= ate;
  if (hungry) lines.push({ kind: 'bad', text: ate ? 'Not enough food for everybody.' : 'There is nothing to eat.' });
  else if (need && s.stock.food < need) lines.push({ kind: 'bad', text: 'That was the last full meal.' });
  // Mood and health.
  const cheer = s.people.some(p => p.trait === 'cheerful') ? 3 : 0, noBed = s.people.length > beds(s), care = ecoCare(s), healed: string[] = [];
  const warned = new Set(s.people.filter(p => p.mood < ECO_LEAVE_MOOD));   // only somebody who was already low the day before
  for (const p of s.people) {
    ecoMood(p, -ECO_TIRED - (hungry ? 4 + 10 * short : 0) + cheer - Math.min(18, 8 * dead) - (noBed ? 5 : 0) - (ecoFit(p) ? 0 : 4) + (count(night.wallsLost) ? 0 : 2) + (dead ? 0 : 1));
    const was = ecoFit(p);
    if (hungry) p.hp = Math.max(Math.min(p.hp, HURT_LIMIT), Math.round(p.hp - 10 * short));   // hunger alone never puts anybody to bed
    else p.hp = Math.min(p.maxHp, p.hp + Math.round(ECO_NIGHT_HEAL * care));
    if (!was && ecoFit(p)) healed.push(p.name);
  }
  if (healed.length) lines.push({ kind: 'good', text: ecoList(healed) + ' can work again.' });
  if (noBed) lines.push({ kind: 'bad', text: 'Some people slept on the floor.' });
  // At most one person leaves in a night, never you, and never without a day of warning.
  const left: string[] = [];
  for (const p of ecoShuffle(s, s.people.filter(q => q.id !== s.you && q.id !== s.mate && warned.has(q) && q.mood < ECO_LEAVE_MOOD))) {
    if (left.length || ecoRnd(s) >= ECO_LEAVE_CHANCE) continue;
    s.people = s.people.filter(q => q !== p);
    ecoForget(s, p.id);
    left.push(p.name);
    lines.push({ kind: 'bad', text: p.name + ' left before sunrise.' });
  }
  const sad = s.people.filter(p => p.id !== s.you && p.id !== s.mate && p.mood < ECO_LEAVE_MOOD).map(p => p.name);
  if (sad.length) lines.push({ kind: 'bad', text: ecoList(sad) + (sad.length > 1 ? ' are' : ' is') + ' thinking about leaving.' });
  if (s.people.length && !dead && !left.length) lines.unshift({ kind: 'good', text: 'Post 7 holds.' });
  ecoLog(s, lines);
  return { night, salvage, ate, hungry, left, lines: lines.map(l => l.text) };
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
  && ecoNum(p.maxHp, 1) && ecoNum(p.hp, 0, p.maxHp) && ecoNum(p.mood, 0, 100) && ECO_JOBS.includes(p.job as JobId) && ecoNum(p.look) && ecoNum(p.kills) && ecoNum(p.nights);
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
    const g = s as unknown as GameState;
    if (g.phase === 'night' && g.trips.length) return null;
    // Everybody once, and on a trip exactly if a trip lists them.
    const ids = [...g.people, ...g.visitors].map(p => p.id), out = g.trips.flatMap(t => t.people);
    if (new Set(ids).size !== ids.length || new Set(out).size !== out.length) return null;
    if (out.some(id => ecoFind(g, id)?.job !== 'trip') || g.people.some(p => p.job === 'trip' && !out.includes(p.id))) return null;
    if (g.people.length && !ecoFind(g, g.you)) return null;
    g.nextId = [...ids, ...g.trips.map(t => t.id), ...g.structs.map(b => b.id)].reduce((n, id) => Math.max(n, id + 1), g.nextId);   // never the same id twice
    for (const p of [...g.people, ...g.visitors]) p.hp = Math.max(1, p.hp);
    const x = s.eco, map = (m: unknown): boolean => ecoObj(m) && Object.values(m).every(v => ecoNum(v, 0, 1));
    if (!ecoObj(x) || !ecoNum(x.food, 0, 1) || !map(x.heal) || !map(x.mood)) delete s.eco;
    return g;
  } catch { return null; }
}
