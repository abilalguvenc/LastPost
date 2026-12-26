// The ship in the port and the rocket at Cape Vesta: how the work goes on. The rules of the day use this, so it knows nothing but the state.
import type { DayEvent, GameState, PartId, Person, RocketPartId, RocketState, ShipState } from './types.ts';
import { HURT_LIMIT } from './data.ts';

export const SHIP_CAP = 3, SHIP_NEED = 84, SHIP_PARTS: PartId[] = ['shaft', 'pump', 'radio'];   // most helpers at once, hours of the engineer alone
export const ROCKET_NEED = 100, ROCKET_FUEL = 40, ROCKET_PARTS: RocketPartId[] = ['guidance', 'oxygen', 'fuel'];   // the fuel is made of so many chemicals out of our own stores
export const PART_NAMES: Record<PartId | RocketPartId, string> = { shaft: 'Shaft coupling', pump: 'Fuel pump', radio: 'Ship radio', guidance: 'Guidance computer', oxygen: 'Liquid oxygen', fuel: 'Fuel' };
const SHIP_HELP = 0.33, SHIP_MATE = 0.5;   // what a helper adds, and what a mechanic adds
const shipFit = (p: Person): boolean => p.hp >= HURT_LIMIT && p.job !== 'trip';
/** What the engineer works on here: the ship in the port, the rocket at the cape. null = nothing. Both follow the same rules. */
export const shipJob = (s: GameState): ShipState | RocketState | null => { const st = s.story; return !st ? null : st.act === 3 ? st.map === 'launch' && st.rocket ? st.rocket : null : st.map === 'port' ? st.ship : null; };
const shipSky = (s: GameState): boolean => s.story?.act === 3;
/** Is there still something to repair here? */
export const shipGoing = (s: GameState): boolean => { const j = shipJob(s); return !!j && j.work < j.need - 1e-6; };
export const shipDone = (s: GameState): boolean => { const j = shipJob(s); return !!j && j.work >= j.need - 1e-6; };
/** Without the parts the work comes to a halt at a quarter, at a half and at three quarters. */
export const shipLimit = (s: GameState): number => { const j = shipJob(s); return j ? j.need * Math.min(1, 0.25 * (1 + j.parts.length)) : 0; };
/** Who leads the work: the engineer of the helicopters, or whoever comes closest. */
export const shipLead = (s: GameState): Person | null => {
  if (!s.story) return null; const id = (shipJob(s) ?? s.story.ship).engineer, own = s.people.find(p => p.id === id); if (own) return own;
  const worth = (p: Person): number => (p.kit === 'engineer' ? 8 : 0) + (p.role === 'mechanic' ? 4 : 0) + (p.hp >= HURT_LIMIT ? 2 : 0) + (p.id === s.you ? 0 : 1);
  return s.people.length ? s.people.reduce((a, b) => worth(b) > worth(a) ? b : a) : null;
};
const shipSkill = (p: Person): number => p.kit === 'engineer' ? 1 : p.role === 'mechanic' ? 0.7 : 0.6;
export const shipHelpers = (s: GameState): Person[] => { const lead = shipLead(s); return (shipJob(s)?.helpers ?? []).map(id => s.people.find(p => p.id === id)).filter((p): p is Person => !!p && p !== lead).slice(0, SHIP_CAP); };
/** Why nobody works on the ship right now, null = they do. */
export const shipStill = (s: GameState): string | null => {
  if (!shipGoing(s)) return shipSky(s) ? 'The rocket is ready.' : 'The ship is ready.'; const lead = shipLead(s), j = shipJob(s)!;
  if (!lead) return 'Nobody is left who could do it.'; if (lead.hp < HURT_LIMIT) return lead.name + ' is hurt. The work waits.'; if (lead.job === 'trip') return lead.name + ' is out. The work waits.';
  if (j.work >= shipLimit(s) - 1e-6) return shipSky(s) && j.parts.length === 2 && !(j.parts as string[]).includes('fuel') ? 'The tanks are empty. It needs fuel.' : 'A part is missing. Fetch the next one.'; return null;
};
/** Who works on the ship now. */
export const shipCrew = (s: GameState): Person[] => shipStill(s) ? [] : [shipLead(s)!, ...shipHelpers(s).filter(shipFit)];
/** Who stays on board at night and goes on working: the crew of the day, but nobody who is played by somebody. */
export const shipNight = (s: GameState, players: number[]): Person[] => shipCrew(s).filter(p => !players.includes(p.id));
/** Hours of work done in one hour. */
export const shipRate = (s: GameState): number => shipCrew(s).reduce((n, p, k) => n + (k ? p.role === 'mechanic' ? SHIP_MATE : SHIP_HELP : shipSkill(p)), 0);
export const shipWork = (s: GameState, dt: number): void => { const r = shipRate(s), j = shipJob(s); if (r > 0 && j) j.work = Math.min(shipLimit(s), j.work + r * dt); };
/** Hours until it stands still or is finished. */
export const shipHours = (s: GameState): number => { const r = shipRate(s); return r > 0 ? (shipLimit(s) - shipJob(s)!.work) / r : 0; };
export const shipStage = (part: number): string => part < 0.25 ? 'The hull is being patched' : part < 0.5 ? 'The shaft is being lined up' : part < 0.75 ? 'The engine is being put together' : part < 1 ? 'The last tests' : 'Ready to sail';
export const rocketStage = (part: number): string => part < 0.25 ? 'The engines are being checked' : part < 0.5 ? 'Valves and cables are being fitted' : part < 0.75 ? 'The tanks are being tested' : part < 1 ? 'The last checks' : 'Ready to launch';
const SHIP_MISS: Record<PartId | RocketPartId, string> = {
  shaft: 'The work has come to a halt. The shaft needs its coupling.', pump: 'The work has come to a halt. The engine needs a fuel pump.', radio: 'The work has come to a halt. Without a radio nobody opens the harbour of the islands to us.',
  guidance: 'The work has come to a halt. The rocket needs its guidance computer.', oxygen: 'The work has come to a halt. The tanks need liquid oxygen.', fuel: 'The work has come to a halt. The rocket needs fuel. That takes ' + ROCKET_FUEL + ' chemicals.',
};
/** What is worth telling, every line once. */
export const shipNews = (s: GameState): DayEvent[] => {
  const out: DayEvent[] = [], st = s.story, j = shipJob(s), sky = shipSky(s); if (!st || !j) return out; const missing = ((sky ? ROCKET_PARTS : SHIP_PARTS) as (PartId | RocketPartId)[]).filter(p => !(j.parts as string[]).includes(p));
  for (const part of [0.25, 0.5, 0.75, 1]) { const key = (sky ? 'rocket' : 'ship') + part; if (j.work < j.need * part - 1e-6 || st.told.includes(key)) continue; st.told.push(key); if (part === 1) out.push({ kind: 'good', text: sky ? 'The rocket is ready. Launch it when everybody else is.' : 'The ship is ready. The engine has to warm up overnight. We sail at first light.' }); else if (j.parts.length < part * 4) out.push({ kind: 'good', text: SHIP_MISS[missing[0]] }); }
  return out;
};

// ---- Act three: the last part, and the button ----
/** Why the tanks cannot be filled now, null = they can. */
export const fuelWhy = (s: GameState): string | null => { const j = s.story?.rocket; return !j || !shipJob(s) || !shipSky(s) ? 'There is no rocket here.' : j.parts.includes('fuel') ? 'The tanks are full.' : s.phase !== 'day' ? 'Not at night.' : s.stock.chem < ROCKET_FUEL ? 'It takes ' + ROCKET_FUEL + ' chemicals. We have ' + Math.floor(s.stock.chem) + '.' : null; };
/** The fuel is no trip: it is made of our own chemicals. */
export const rocketFuel = (s: GameState): string | null => { const no = fuelWhy(s); if (no) return no; s.stock.chem -= ROCKET_FUEL; s.story!.rocket!.parts.push('fuel'); return null; };
/** The big button. Until dark it can be taken back. */
export const rocketGo = (s: GameState, on: boolean): string | null => { const j = s.story?.rocket; if (!j || !shipSky(s)) return 'There is no rocket here.'; if (s.phase !== 'day') return 'Not at night.'; if (on && !shipDone(s)) return 'The rocket is not ready yet.'; j.go = on; return null; };
/** The last night of all: the countdown runs. */
export const launchNight = (s: GameState): boolean => shipSky(s) && !!s.story!.rocket?.go;

// ---- Saving ----
const storyStops = ['checkpoint', 'farm', 'bridge', 'railyard', 'village', 'port', 'launch'], storyMaps = [...storyStops, 'road', 'machines', 'depot', 'coldstore', 'warehouse', 'camp', 'bay'], storyInt = (x: unknown, a: number, b: number): boolean => typeof x === 'number' && Number.isInteger(x) && x >= a && x <= b, storyIds = (x: unknown): boolean => Array.isArray(x) && x.every(v => storyInt(v, 0, 1e12));
const storyRoad = (o: any): boolean => !!o && storyStops.includes(o.to) && typeof o.name === 'string' && typeof o.text === 'string' && typeof o.km === 'number' && typeof o.hours === 'number' && ['infected', 'raiders', 'supplies'].every(k => storyInt(o[k], 1, 5)) && [undefined, 'k3', 'k4'].includes(o.over);
const storyDrive = (d: any): boolean => !!d && storyStops.includes(d.from) && storyStops.includes(d.to) && [null, 'k3', 'k4'].includes(d.over) && typeof d.name === 'string' && ['len', 'km', 'at', 'rest', 'end'].every(k => typeof d[k] === 'number' && d[k] >= 0) && d.len >= 1 && d.at <= d.len && d.rest <= 24 && d.end <= 24 && ['infected', 'raiders', 'supplies'].every(k => storyInt(d[k], 1, 5)) && Array.isArray(d.events) && d.events.every((e: any) => !!e && typeof e.at === 'number' && ['find', 'ambush', 'stranger', 'camp'].includes(e.kind) && typeof e.text === 'string' && typeof e.done === 'boolean' && (e.loot === undefined || Object.values(e.loot).every(n => storyInt(n, 0, 999))));
const storyPlan = (m: any): boolean => !!m && ['clear', 'ambush', 'part', 'raid'].includes(m.kind) && storyMaps.includes(m.map) && storyInt(m.seed, 0, 4294967295) && typeof m.hour === 'number' && storyIds(m.team) && m.team.length > 0 && storyInt(m.raiders, 0, 40) && storyInt(m.level, 0, 20) && typeof m.title === 'string' && typeof m.goal === 'string' && (m.part === undefined ? m.kind !== 'part' : m.part in PART_NAMES);
// the rocket of act three. A story of act two may be without one, act three may not
const storyRocket = (j: any): boolean => !!j && typeof j === 'object' && typeof j.work === 'number' && j.work >= 0 && typeof j.need === 'number' && j.need > 0 && Array.isArray(j.parts) && j.parts.every((p: RocketPartId) => ROCKET_PARTS.includes(p)) && storyIds(j.helpers) && storyInt(j.engineer, 0, 1e12) && typeof j.go === 'boolean';
/** A game of an older version that was saved on the card of a trip: the radio lies in the warehouse now, no longer in the cold store, and the pump is unbolted. */
export const storyMend = (s: GameState): void => { const m = s.story?.mission; if (!m || m.kind !== 'part') return; if (m.map === 'coldstore') { m.map = 'warehouse'; m.title = 'The mail order warehouse'; m.goal = 'Find the ship radio and a charged battery'; } else if (m.map === 'depot' && m.part === 'pump') m.goal = 'Unbolt the pump and bring it to the truck'; };
/** Is the story in this save whole? Broken ones are refused, a missing one is act 1. */
export function storyOk(s: GameState): boolean {
  const st = s.story as any; if (st === undefined) return true; if (!st || typeof st !== 'object' || st.act !== 2 && st.act !== 3 || ![null, 'flight', 'mission', 'route', 'drive', 'sail', 'landing', 'liftoff'].includes(st.next) || !storyStops.includes(st.map) || !storyInt(st.seed, 0, 4294967295)) return false;
  if (!storyInt(st.leg, 0, 9) || !storyInt(st.portDay, 0, 1e6) || typeof st.level !== 'number' || !(st.level >= 0 && st.level <= 20) || !storyInt(st.lastTrip, 0, 1e6) || !Array.isArray(st.told) || !st.told.every((t: unknown) => typeof t === 'string') || !Array.isArray(st.routes) || !st.routes.every(storyRoad)) return false;
  const h = st.ship; if (!h || typeof h.work !== 'number' || !(h.work >= 0) || typeof h.need !== 'number' || !(h.need > 0) || !Array.isArray(h.parts) || !h.parts.every((p: PartId) => SHIP_PARTS.includes(p)) || !storyIds(h.helpers) || !storyInt(h.engineer, 0, 1e12)) return false; if (st.act === 3 ? st.map !== 'launch' || !storyRocket(st.rocket) : st.map === 'launch' || st.rocket !== undefined && st.rocket !== null && !storyRocket(st.rocket)) return false;
  if (st.mission !== null && !storyPlan(st.mission) || st.drive !== undefined && st.drive !== null && !storyDrive(st.drive) || st.next === 'drive' && !st.drive || st.mine !== undefined && !storyInt(st.mine, 0, 1e12)) return false; if (st.next === 'mission' && !st.mission || st.next === 'route' && !st.routes.length) return false; return true;
}
