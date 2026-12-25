// The ship in the port: how the repair goes on. The rules of the day use this, so it knows nothing but the state.
import type { DayEvent, GameState, PartId, Person } from './types.ts';
import { HURT_LIMIT } from './data.ts';

export const SHIP_CAP = 3, SHIP_NEED = 60, SHIP_PARTS: PartId[] = ['shaft', 'pump', 'radio'];   // most helpers at once, hours of the engineer alone
export const PART_NAMES: Record<PartId, string> = { shaft: 'Shaft coupling', pump: 'Fuel pump', radio: 'Ship radio' };
const SHIP_HELP = 0.33, SHIP_MATE = 0.5;   // what a helper adds, and what a mechanic adds
const shipFit = (p: Person): boolean => p.hp >= HURT_LIMIT && p.job !== 'trip';
/** Is there still something to repair here? */
export const shipGoing = (s: GameState): boolean => !!s.story && s.story.act === 2 && s.story.map === 'port' && s.story.ship.work < s.story.ship.need - 1e-6;
export const shipDone = (s: GameState): boolean => !!s.story && s.story.act === 2 && s.story.map === 'port' && s.story.ship.work >= s.story.ship.need - 1e-6;
/** Without the parts the work comes to a halt at a quarter, at a half and at three quarters. */
export const shipLimit = (s: GameState): number => s.story ? s.story.ship.need * Math.min(1, 0.25 * (1 + s.story.ship.parts.length)) : 0;
/** Who leads the work: the engineer of the helicopters, or whoever comes closest. */
export const shipLead = (s: GameState): Person | null => {
  if (!s.story) return null; const own = s.people.find(p => p.id === s.story!.ship.engineer); if (own) return own;
  const worth = (p: Person): number => (p.kit === 'engineer' ? 8 : 0) + (p.role === 'mechanic' ? 4 : 0) + (p.hp >= HURT_LIMIT ? 2 : 0) + (p.id === s.you ? 0 : 1);
  return s.people.length ? s.people.reduce((a, b) => worth(b) > worth(a) ? b : a) : null;
};
const shipSkill = (p: Person): number => p.kit === 'engineer' ? 1 : p.role === 'mechanic' ? 0.7 : 0.6;
export const shipHelpers = (s: GameState): Person[] => { const lead = shipLead(s); return (s.story?.ship.helpers ?? []).map(id => s.people.find(p => p.id === id)).filter((p): p is Person => !!p && p !== lead).slice(0, SHIP_CAP); };
/** Why nobody works on the ship right now, null = they do. */
export const shipStill = (s: GameState): string | null => {
  if (!shipGoing(s)) return 'The ship is ready.'; const lead = shipLead(s), st = s.story!;
  if (!lead) return 'Nobody is left who could do it.'; if (lead.hp < HURT_LIMIT) return lead.name + ' is hurt. The work waits.'; if (lead.job === 'trip') return lead.name + ' is out. The work waits.';
  if (st.ship.work >= shipLimit(s) - 1e-6) return 'A part is missing. Fetch the next one.'; return null;
};
/** Who works on the ship now. */
export const shipCrew = (s: GameState): Person[] => shipStill(s) ? [] : [shipLead(s)!, ...shipHelpers(s).filter(shipFit)];
/** Hours of work done in one hour. */
export const shipRate = (s: GameState): number => shipCrew(s).reduce((n, p, k) => n + (k ? p.role === 'mechanic' ? SHIP_MATE : SHIP_HELP : shipSkill(p)), 0);
export const shipWork = (s: GameState, dt: number): void => { const r = shipRate(s); if (r > 0) s.story!.ship.work = Math.min(shipLimit(s), s.story!.ship.work + r * dt); };
/** Hours until it stands still or is finished. */
export const shipHours = (s: GameState): number => { const r = shipRate(s); return r > 0 ? (shipLimit(s) - s.story!.ship.work) / r : 0; };
export const shipStage = (part: number): string => part < 0.25 ? 'The hull is being patched' : part < 0.5 ? 'The shaft is being lined up' : part < 0.75 ? 'The engine is being put together' : part < 1 ? 'The last tests' : 'Ready to sail';
const SHIP_MISS: Record<PartId, string> = { shaft: 'The work has come to a halt. The shaft needs its coupling.', pump: 'The work has come to a halt. The engine needs a fuel pump.', radio: 'The work has come to a halt. Without a radio nobody opens the harbour of the islands to us.' };
const SHIP_SAID: [number, string][] = [[0.25, 'The hull is tight. Now the shaft needs its coupling.'], [0.5, 'The shaft turns. Now the engine needs a fuel pump.'], [0.75, 'The engine runs. Without a radio nobody opens the harbour of the islands to us.'], [1, 'The ship is ready. The engine has to warm up overnight. We sail at first light.']];
/** What is worth telling, every line once. */
export const shipNews = (s: GameState): DayEvent[] => { const out: DayEvent[] = [], st = s.story; if (!st || st.act !== 2 || st.map !== 'port') return out; for (const [part, text] of SHIP_SAID) { const key = 'ship' + part; if (st.ship.work >= st.ship.need * part - 1e-6 && !st.told.includes(key)) { st.told.push(key); if (part === 1) out.push({ kind: 'good', text }); else if (st.ship.parts.length < part * 4) out.push({ kind: 'good', text: SHIP_MISS[SHIP_PARTS.filter(p => !st.ship.parts.includes(p))[0]] }); } } return out; };

// ---- Saving ----
const storyStops = ['checkpoint', 'farm', 'bridge', 'railyard', 'village', 'port'], storyMaps = [...storyStops, 'road', 'machines', 'depot', 'coldstore'], storyInt = (x: unknown, a: number, b: number): boolean => typeof x === 'number' && Number.isInteger(x) && x >= a && x <= b, storyIds = (x: unknown): boolean => Array.isArray(x) && x.every(v => storyInt(v, 0, 1e12));
const storyRoad = (o: any): boolean => !!o && storyStops.includes(o.to) && typeof o.name === 'string' && typeof o.text === 'string' && typeof o.km === 'number' && typeof o.hours === 'number' && ['infected', 'raiders', 'supplies'].every(k => storyInt(o[k], 1, 5));
const storyPlan = (m: any): boolean => !!m && ['clear', 'ambush', 'part'].includes(m.kind) && storyMaps.includes(m.map) && storyInt(m.seed, 0, 4294967295) && typeof m.hour === 'number' && storyIds(m.team) && m.team.length > 0 && storyInt(m.raiders, 0, 20) && storyInt(m.level, 0, 20) && typeof m.title === 'string' && typeof m.goal === 'string' && (m.part === undefined ? m.kind !== 'part' : SHIP_PARTS.includes(m.part));
/** Is the story in this save whole? Broken ones are refused, a missing one is act 1. */
export function storyOk(s: GameState): boolean {
  const st = s.story as any; if (st === undefined) return true; if (!st || typeof st !== 'object' || st.act !== 2 || ![null, 'flight', 'mission', 'route', 'sail'].includes(st.next) || !storyStops.includes(st.map) || !storyInt(st.seed, 0, 4294967295)) return false;
  if (!storyInt(st.leg, 0, 9) || !storyInt(st.portDay, 0, 1e6) || typeof st.level !== 'number' || !(st.level >= 0 && st.level <= 20) || !storyInt(st.lastTrip, 0, 1e6) || !Array.isArray(st.told) || !st.told.every((t: unknown) => typeof t === 'string') || !Array.isArray(st.routes) || !st.routes.every(storyRoad)) return false;
  const h = st.ship; if (!h || typeof h.work !== 'number' || !(h.work >= 0) || typeof h.need !== 'number' || !(h.need > 0) || !Array.isArray(h.parts) || !h.parts.every((p: PartId) => SHIP_PARTS.includes(p)) || !storyIds(h.helpers) || !storyInt(h.engineer, 0, 1e12)) return false;
  if (st.mission !== null && !storyPlan(st.mission)) return false; if (st.next === 'mission' && !st.mission || st.next === 'route' && !st.routes.length) return false; return true;
}
