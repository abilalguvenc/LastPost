// Act three: nineteen days at sea, Cape Vesta, and the rocket. Rules on GameState like in story.ts, and the lift that takes everybody up in the last minute.
// What the engineer and the helpers get done follows the same rules as the ship, see shipJob in ship.ts.
import type { Difficulty, GameState, MissionPlan, ResId } from './types.ts';
import type { Renderer } from './render.ts';
import type { HeliSpot } from './flight.ts';
import { DAY_START, LAST_NIGHT } from './data.ts';
import { smooth } from './math.ts';
import { hlFoes } from './halls.ts';
import { eatPerDay, ecoPerson, planWork } from './economy.ts';
import { ROCKET_NEED, ROCKET_PARTS, SHIP_PARTS, shipLead, shipWork } from './ship.ts';
import { beginAct2, mapPlace, newAct2, SEA_DAYS, SHIP_NIGHT, STORY_CARRY, storyArrive, storyMorning, storyRnd, storyTeam, storyTell, TRUCK_BEDS } from './story.ts';

const CAPE_LEVEL = 8, CAPE_DAY = LAST_NIGHT + 9;   // the first night at the base is as hard as the eighth at Post 7. The day of a game that starts here
/** The fight for the launch site. Everybody who can carry a gun and is not needed for the rocket comes along, six at most. */
const capeFight = (s: GameState): MissionPlan => {
  const team = storyTeam(s, 6), seed = s.story!.seed;
  return { kind: 'clear', map: 'launch', seed, hour: DAY_START, team, raiders: hlFoes(mapPlace('launch', seed, true), team.length)!.at.length, level: 6 + (s.difficulty === 'hard' ? 1 : 0) - (s.difficulty === 'easy' ? 1 : 0), title: 'Cape Vesta', goal: 'Take the launch site' };
};
// who waited at the gate comes along, as long as there is room
const comeAlong = (s: GameState): void => { for (const v of s.visitors) if (s.people.length < TRUCK_BEDS) s.people.push({ ...v, job: 'rest', task: 'auto' }); s.visitors = []; };
/** The ship has sailed. Everybody is well again after nineteen days, and in the hold is what fits. First comes the film, then the fight. */
export function beginAct3(s: GameState): void {
  const st = s.story!, r = storyRnd(s), lead = shipLead(s), have = s.stock; comeAlong(s); s.trips = []; s.queue = []; s.lost = []; for (const p of s.people) { p.hp = p.maxHp; p.mood = Math.max(70, Math.min(100, Math.round(p.mood))); p.job = 'rest'; }
  const eat = eatPerDay(s), least: Record<ResId, number> = { wood: 40, scrap: 45, food: eat * 2, chem: 10, parts: 10 }; s.stock = { ...have }; for (const id of Object.keys(least) as ResId[]) s.stock[id] = Math.floor(Math.max(least[id], Math.min(id === 'food' ? Math.max(eat * 3, STORY_CARRY.food) : STORY_CARRY[id] * 1.5, have[id])));
  s.ammo = { shell: Math.max(90, s.ammo.shell), light: Math.max(400, s.ammo.light), heavy: Math.max(220, s.ammo.heavy) }; s.molotov = Math.max(3, s.molotov); s.clock = Math.max(2, s.clock); s.medkit = Math.max(4, s.medkit); s.arms = Math.max(2, s.arms) as GameState['arms'];
  s.day += SEA_DAYS; st.act = 3; st.drive = null; st.routes = []; st.portDay = s.day; st.level = CAPE_LEVEL; st.lastTrip = 0; st.leg = Math.min(9, st.leg + 1); st.rocket = { work: 0, need: ROCKET_NEED, parts: [], helpers: [], engineer: lead ? lead.id : 0, go: false }; st.ship.engineer = lead ? lead.id : 0;
  s.phase = 'day'; s.hour = DAY_START; storyArrive(s, 'launch', r); st.next = 'landing'; st.mission = capeFight(s); storyTell(s, 'info', 'Nineteen days at sea. The islands do not answer, but Cape Vesta does.');
}
/** A game that starts with act three: a crew that has the post, the road and the port behind it. */
export function newAct3(seed: number, difficulty: Difficulty): GameState {
  const s = newAct2(seed, difficulty), want = difficulty === 'easy' ? 14 : difficulty === 'normal' ? 13 : 12; s.day = CAPE_DAY; while (s.people.length < want) { const p = ecoPerson(s); s.people.push({ ...p, hp: p.maxHp, task: 'auto' }); }
  for (const p of s.people) { p.nights = CAPE_DAY - 1; p.kills = 35 + p.id % 40; } s.upgrades = ['mags', 'vest', 'stock']; s.arms = 3; s.ammo = { shell: 130, light: 520, heavy: 300 }; s.log = []; const st = s.story!; st.ship.parts = [...SHIP_PARTS]; st.ship.work = st.ship.need; st.leg = 3; st.told = ['fresh3', 'seen checkpoint', 'seen port']; beginAct3(s); return s;
}
/** What comes after a night, wherever we are. */
export const nextMorning = (s: GameState): void => { if (s.story?.act === 3) capeMorning(s); else storyMorning(s); };
// a night at the base is over: the crew in the tower went on working, and the next night will be louder. After the last one the rocket leaves
const capeMorning = (s: GameState): void => {
  const st = s.story!, j = st.rocket!; if (j.go) { comeAlong(s); st.next = 'liftoff'; return; } shipWork(s, SHIP_NIGHT); st.level = Math.min(11, CAPE_LEVEL + s.day - st.portDay); st.next = null;
  const lead = shipLead(s); if (lead && lead.id !== j.engineer) { j.engineer = st.ship.engineer = lead.id; storyTell(s, 'bad', lead.name + ' takes over the work on the rocket. It will be slower.'); } planWork(s);
};
/** The cheat /launch: the sea and the fight are behind us. */
export function toLaunch(s: GameState): void {
  if (!s.story) { beginAct2(s); s.day = Math.max(s.day, LAST_NIGHT + 1); } const st = s.story!; if (st.act === 3) return; for (const k of ['seen checkpoint', 'seen port']) if (!st.told.includes(k)) st.told.push(k); beginAct3(s); st.next = null; st.mission = null; s.hour = DAY_START + 0.5;
}
/** The cheat /rocket: everything is built in and the tanks are full. The button is left to the players. */
export function rocketReady(s: GameState): void { const j = s.story?.rocket; if (!j) return; j.parts = [...ROCKET_PARTS]; j.work = j.need; planWork(s); }

// ---- The lift ----
const LIFT_HIGH = 34, LIFT_RIDE = 3.4;   // where the arm of the tower leads over to the capsule, and seconds until it is down
/** The lift of the tower. The night boards it like the helicopters of act one (createHelis in flight.ts), so it has the same handles: one of them, and its door is where one gets in. */
export function createLift(R: Renderer, at: HeliSpot, sound: (name: string, x: number, y: number, z: number, vol?: number) => void) {
  const now = { x: at.x, y: 12, z: at.z, yaw: at.yaw }, down = [false], sy = Math.sin(at.yaw), cy = Math.cos(at.yaw); let t = -1, off = -1, time = 0;
  return {
    down, get gone(): boolean { return off > 12; }, call(): void { if (t < 0) t = 0; }, leave(): void { if (off >= 0) return; t = Math.max(t, LIFT_RIDE); off = 0; now.y = 0; down[0] = false; sound('lift_door', at.x, 1.5, at.z, 1); },
    at: (_k: number): { x: number; y: number; z: number; yaw: number } => now, door: (_k: number): [number, number] => [at.x + sy * 2, at.z + cy * 2],
    hum: (_x: number, _z: number): { x: number; y: number; z: number; loud: number } | null => null,
    tick(dt: number): void { time += dt; if (t < 0) return; t += dt; if (off >= 0) { off += dt; now.y = LIFT_HIGH * smooth(0.5, 10, off); return; } now.y = 12 * (1 - smooth(0, LIFT_RIDE, t)); if (!down[0] && t >= LIFT_RIDE) { down[0] = true; sound('lift_door', at.x, 1.5, at.z, 1); } },
    draw(): void {
      const n = R.propId['crew_lift'], m = R.propId['lift_mark']; if (n !== undefined) R.prop(n, now.x, now.y, now.z, sy, cy); if (m !== undefined && off < 0) R.prop(m, at.x + sy * 2.4, 0, at.z + cy * 2.4, sy, cy);
      R.light(now.x + sy * 0.4, now.y + 2.2, now.z + cy * 0.4, 7, 2.4, 1.9, 1.1); if (off < 0) { const g = 0.75 + Math.sin(time * 4) * 0.25; R.light(at.x + sy * 2.6, 2.6, at.z + cy * 2.6, 13, 2.6 * g, 1.5 * g, 0.4 * g); R.beam([at.x + sy * 2.4, 0, at.z + cy * 2.4], [0, 1, 0], 9, 0.9, [0.12 * g, 0.06 * g, 0.01 * g]); }   // the way there can be seen from everywhere
    },
  };
}
