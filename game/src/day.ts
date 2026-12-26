// The day: the post seen from above. Choose, build and move, send people out, watch them work, look over the town, then start the night.
import { angleDiff, BONE, clamp, ease, hexLin, LAMP, lerp, makeRng, smooth } from './math.ts';
import type { V3 } from './math.ts';
import type { ModelPack, Renderer } from './render.ts';
import type { Audio2, BuildTool, Cost, DayInfo, DayTip, GameState, Person, PlaceId, ResId, Settings, Struct, StructKind, TownView, Trip, Ui } from './types.ts';
import { DAY_END, DECO, PLACE_ORDER, SECONDS_PER_HOUR, STRUCTS } from './data.ts';
import { footprint, MID, wallLike, ZONE } from './world.ts';
import type { World } from './world.ts';
import { advance, drawPuppet, hold, personPuppet, play } from './puppet.ts';
import type { Puppet } from './puppet.ts';
import type { Fx } from './fx.ts';
import { FIRE } from './scene.ts';
import type { Scene, Thing } from './scene.ts';
import { envAt } from './sky.ts';
import { STOP_NAMES } from './story.ts';
import { armView, beds, canPay, clearDeco, eatPerDay, forget, giveBack, lostNow, pay, power, refund, tickDay } from './economy.ts';
import { cpPart } from './cape.ts';

export interface DayInput { keys: Set<string>; pressed: Set<string>; x: number; y: number; down: boolean; downNow: boolean; upNow: boolean; right: boolean; rightNow: boolean; dx: number; dy: number; wheel: number; over: boolean; grab?: boolean; twist?: number; slack?: number }   // x, y from -1 to 1, over = the mouse is over the world and not over a panel. grab = two fingers hold the ground at x, y, twist = how far they turned, slack = how far a press may slide and still be a click
export interface DayDeps { R: Renderer; pack: ModelPack; w: World; a: Audio2; ui: Ui; s: GameState; set: () => Settings; scene: Scene; fx: Fx; changed: () => void; link?: () => DayLink | null; free?: () => number[] }   // free = the part of the screen no panel covers: left, top, right, bottom from 0 to 1
// Two players: the host's computer runs the day. The friend's computer shows the same day and asks the host for everything it wants to change
export interface DayLink { readonly role: 'host' | 'guest'; ask(k: string, m: Record<string, unknown>): void; tell(k: string, m: Record<string, unknown>): void; cursor(x: number, z: number, tool: BuildTool, rot: number): void }
export interface DayCell { x: number; z: number; rot: number }
// crew + seat = with whom they work and at which place there, keep = seconds until they may want something else, roof and lift = on their way up to the roof of the station, shut = seconds they have been walled in, on = the piece they repair, far = where their street leads out of sight
interface Walker { p: Person; pup: Puppet; x: number; z: number; yaw: number; way: [number, number][]; goal: string; gx: number; gz: number; face: number; act: string; tool: string | null; out: number; hidden: boolean; visitor: boolean; crew: string; seat: number; keep: number; roof: V3 | null; lift: number; shut: number; on: number; far: [number, number] | null }
interface DayWant { goal: string; x: number; z: number; face: number; act: string; tool: string | null; roof?: V3 }
interface DayPiece { id: number; x: number; z: number; rot: number; fw: number; fd: number }
// what is in the hand: the pieces where they stood, the box around them, how often it was turned, and how far its middle is from the mouse. once = started from a card, wait = the mouse has not left that card yet
interface DayHand { list: DayPiece[]; ids: Set<number>; x0: number; z0: number; W: number; D: number; turns: number; ox: number; oz: number; once: boolean; wait: boolean }
/** How far along a ray a box is hit, -1 = not at all or behind near. x, z = its middle on the ground, hw and hd = half its width and depth, y0 to y1 = from where to where it stands, yaw = how it is turned */
const dayHit = (e: V3, d: V3, x: number, z: number, hw: number, hd: number, y0: number, y1: number, near: number, yaw = 0): number => {
  const c = Math.cos(yaw), n = Math.sin(yaw), a = e[0] - x, b = e[2] - z, o = [a * c - b * n, e[1], a * n + b * c], v = [d[0] * c - d[2] * n, d[1], d[0] * n + d[2] * c], lo = [-hw, y0, -hd], hi = [hw, y1, hd]; let t0 = 0, t1 = near;
  for (let k = 0; k < 3; k++) { if (Math.abs(v[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) return -1; continue; } const p = (lo[k] - o[k]) / v[k], q = (hi[k] - o[k]) / v[k]; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } return t0 < t1 ? t0 : -1;
};
const W_ORDER = ['wood', 'scrap', 'food', 'chem', 'parts'] as const, DAY_WORDS = { wood: 'wood', scrap: 'scrap', food: 'food', chem: 'chemicals', parts: 'parts' };
const DAY_WAIT = 0.02, DAY_SKY = 0.92, DAY_TOWN = 121, DAY_NEAR = 120, DAY_ROOF = 3.6, DAY_TURN = Math.PI;   // how steeply the camera looks down on the whole town, the radius of the town, how close it gets up there, the roof of the station
export type Day = ReturnType<typeof createDay>;
/** The name of the camp when this is one evening on the road, null = a day like any other. There the clock stands, there is no town and no trip, only a few things to put up. */
const dayCamp = (s: GameState): string | null => s.story && s.story.act === 2 && s.story.map && s.story.map !== 'port' ? STOP_NAMES[s.story.map] : null;
let dayYaw = 0, dayWorld: World | null = null;   // which way the map is turned stays from one day to the next, a new place starts from the south

export function createDay(D: DayDeps) {
  const { R, pack, w, a, ui, s, scene, fx } = D, rnd = makeRng(s.seed ^ (s.day * 31337)), amber = hexLin(LAMP), dim = hexLin(BONE).map(v => v * 0.42) as V3, info: DayInfo = { town: false, pick: 0, hand: 0, arm: armView(s), speed: 1, tool: null, beds: beds(s), powerMade: 0, powerUsed: 0, eatPerDay: 0, hint: null, holes: 0, shut: false, deco: '', only: D.w.place?.only ?? null };
  if (dayWorld !== D.w) { dayWorld = D.w; dayYaw = 0; } const view = D.w.place?.marks.view, cam = { x: view ? view[0] : MID, z: view ? view[1] : MID + 4, dist: view ? 47 : 40, goal: view ? 47 : 40, yaw: dayYaw };   /* view = where a place wants to be looked at first */ let rot = 0, hoverX = MID, hoverZ = MID, start: [number, number] | null = null, hammer = 0, uiT = 0, hintT = 0, hintText = '', spent = 0, clock = 0, wver = -1, way: [number, number][] = [], holePlaces: [number, number][] = [];
  // high over the town. k = how far the camera has flown up, far = the distance from which all of it can be seen, cx, cz = where to look then, zoom and goal = share of that distance, x, z = where it looks now, ax, az = the point that stays under the mouse
  const sky = { k: 0, far: 400, cx: MID, cz: MID, x: MID, z: MID, zoom: 1, goal: 1, ax: MID, az: MID }; let area = [0.14, 0.07, 0.8, 0.86], areaTo = area, areaT = 0;   // area = the free part of the screen
  let hot: Struct | null = null, hotThing: Thing | null = null, hotMan: Walker | null = null, over: Struct | null = null, hand: DayHand | null = null, plan: (DayPiece & { kind: StructKind; hp: number; why: string | null })[] = [], landing: { plan: typeof plan; ids: Set<number>; t: number } | null = null, press: { x: number; y: number; hx: number; hz: number; id: number; deco: string; man: number; moved: boolean; right: boolean; lx: number } | null = null, box: number[] | null = null, sawArm = false, movedOnce = false, cursor = '';
  interface Hand { x: number; z: number; tx: number; tz: number; tool: BuildTool; rot: number; t: number } const hands = new Map<number, Hand>(); let handT = 0;   // where the other players point
  const camp = dayCamp(s), most = w.place?.most ?? null; info.only = w.place?.only ?? null; if (camp) info.camp = camp;
  // how many of this can still be put up tonight. What the camp has of its own does not count
  const leftOf = (k: StructKind): number => { const m = most ? most[k] : undefined; return m === undefined ? 1e9 : Math.max(0, m - s.structs.filter(q => q.kind === k && q.hp > 0 && q.id >= (s.story?.mine ?? 0)).length); }, DAY_FULL = 'That is all there is time for tonight.';
  const line = (): DayLink | null => D.link ? D.link() : null, asking = (): boolean => { const L = line(); return !!L && L.role === 'guest'; };
  const hint = (text: string, sec = 3.5): void => { hintText = text; hintT = sec; }; const say = (text: string, kind: 'info' | 'good' | 'bad' = 'info', sound?: 'radio' | 'coins' | 'stamp'): void => { ui.say(text, kind); if (sound) a.play(sound, null, 0.7); const L = line(); if (L && L.role === 'host') L.tell('say', { text, kind, sound }); };
  const no = (text: string): void => { hint(text); a.play('deny', null, 0.6); };

  // ---------- where people work ----------
  const free = (x: number, z: number): [number, number] => { for (let r = 0; r < 8; r += 0.7) for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283 + r * 1.3, X = x + Math.cos(q) * r, Z = z + Math.sin(q) * r; if (!w.blocked(w.at(X, Z))) return [X, Z]; } return [x, z]; };
  // the ground before the gate, wherever it stands and whichever way it looks: out = metres away from it, side = metres along it. And the way they look at it from there
  const atGate = (out: number, side = 0): [number, number, number] => { const g = s.structs.find(q => q.kind === 'gate' && q.hp > 0), [x, z] = g ? w.middle(g) : [MID, MID + ZONE - 7.4], [ox, oz] = g && footprint('gate', g.rot)[0] === 1 ? [x > MID ? 1 : -1, 0] : [0, z > MID ? 1 : -1]; return [x + ox * out + oz * side, z + oz * out + ox * side, Math.atan2(-ox, -oz)]; };
  // a point on the street to a place, so far away from the post. Teams go and come there, and strangers appear there
  const onStreet = (id: PlaceId, away: number): [number, number] => { const q = w.street(id), p = q.find(o => Math.max(Math.abs(o[0] - MID), Math.abs(o[1] - MID)) > away) ?? q[q.length - 1]; return p ? [p[0], p[1]] : [MID, MID + away]; };
  // what there is to do right now: the piece the rules are working on, the gardens, the bench
  let todo: Struct[] = [], raising = false, gardens: Struct[] = [], bench: Struct | null = null;
  const lookAround = (): void => {
    const part = (q: Struct): number => q.hp / STRUCTS[q.kind].hp, hurt = s.structs.filter(q => q.hp > 0 && part(q) < 1), at = (s as GameState & { eco?: { fix?: number } }).eco?.fix;
    todo = lostNow(s); raising = todo.length > 0; if (!raising) todo = hurt.sort((p, q) => (q.id === at ? 1 : 0) - (p.id === at ? 1 : 0) || part(p) - part(q)); gardens = s.structs.filter(q => q.kind === 'farm' && q.hp > 0); bench = s.structs.find(q => q.kind === 'shop' && q.hp > 0) ?? s.structs.find(q => q.kind === 'hq') ?? null;
  };
  const crewOf = (p: Person): string => p.job === 'repair' && todo.length ? 'fix' : p.job === 'farm' && gardens.length ? 'farm' : p.job === 'craft' && bench ? 'craft' : p.job === 'ship' && w.place?.marks.scaffold ? 'ship' : 'rest';
  const atPiece = (q: Struct, seat: number): [number, number, number] => {   // walls: side by side on our side of them. Everything else: around it
    const [cx, cz] = w.middle(q), [fw, fd] = footprint(q.kind, q.rot), side = [0, 1, -1, 2, -2][seat % 5] * 0.95, east = Math.abs(cx - MID) > Math.abs(cz - MID), a2 = seat * 1.9 + 0.6;
    const [x, z] = fw * fd < 4 ? free(east ? cx - Math.sign(cx - MID) * (fw / 2 + 0.55) : cx + side, east ? cz + side : cz - Math.sign(cz - MID) * (fd / 2 + 0.55)) : free(cx + Math.cos(a2) * (fw / 2 + 0.75), cz + Math.sin(a2) * (fd / 2 + 0.75)); return [x, z, Math.atan2(cx - x, cz - z)];
  };
  const stands = (key: string): boolean => scene.things().some(q => q.d.key === key);   // is this thing of DECO still there
  const job = (k: Walker): DayWant | null => {   // null = that work is gone, they look for something else in a moment
    const n = Math.max(0, k.seat);
    if (k.crew === 'fix') {   // the rules put a fallen piece up in a second or two: everybody takes one further on, so they stand there and hammer when its turn comes. Damage they mend together
      let q = todo.find(o => o.id === k.on); if (!q) { q = todo[raising ? Math.min(todo.length - 1, n * 2 + 1) : 0]; if (!q) return null; k.on = q.id; } const [x, z, f] = atPiece(q, walkers.filter(o => o !== k && o.crew === 'fix' && o.on === k.on && o.seat < n).length); return { goal: 'fix' + q.id, x, z, face: f, act: 'hammer', tool: 'hammer' };
    }
    if (k.crew === 'farm') { if (!gardens.length) return null; const q = gardens[n % gardens.length], [cx, cz] = w.middle(q), m = Math.floor(n / gardens.length), u = [-0.9, 0.8, 0, 1.6][m % 4], v = m & 1 ? 0.55 : -0.55, side = q.rot & 1; return { goal: 'farm' + q.id + '.' + m, x: cx + (side ? v : u), z: cz + (side ? u : v), face: (side ? 0 : Math.PI / 2) + (m & 1 ? 0 : Math.PI), act: 'dig', tool: 'spade' }; }
    if (k.crew === 'craft') { if (!bench) return null; const q = bench, [mx, mz] = w.middle(q), t = q.rot * Math.PI / 2, out = STRUCTS.shop.d / 2 + 0.55, side = (n % 4 - 1.5) * 1.05, a4 = [-0.5, 1.6, 3.14, -1.75][n % 4], at = q.kind === 'shop' ? [mx + Math.sin(t) * out + Math.cos(t) * side, mz + Math.cos(t) * out - Math.sin(t) * side, t + Math.PI] : stands('table') ? [134.4 + Math.sin(a4) * 1.05, 129.6 + Math.cos(a4) * 1.05, a4 + Math.PI] : [MID - 1.5 + n % 4, MID + 4.6, Math.PI], [x, z] = free(at[0], at[1]); return { goal: 'craft' + q.id + '.' + n, x, z, face: at[2], act: s.queue.length ? 'hammer' : 'idle2', tool: s.queue.length ? 'hammer' : null }; }
    if (k.crew === 'ship') { const [sx, sz] = w.place!.marks.scaffold, [x, z] = free(sx - 0.2 - (n & 1) * 0.7, sz + [0, 1.5, -1.5, 2.8][n % 4]); return { goal: 'ship' + n, x, z, face: Math.PI / 2, act: 'hammer', tool: 'hammer' }; }
    // resting: around the fire and on the roof of the station, where a sofa stands. Up there they come through the door
    const roof = w.place ? null : n === 2 ? [126.2 - 0.4, 126.58, 0.06] : n === 4 ? [126.2 + 0.42, 126.56, 0.06] : n === 7 ? [125.1, 127.6, 0.2] : null; if (roof) { const [x, z] = free(127.4, 129.5); return { goal: 'roof' + n, x, z, face: roof[2], act: n === 2 ? 'sit' : n === 4 ? 'sitTalk' : 'idle2', tool: null, roof: [roof[0], DAY_ROOF, roof[1]] }; }
    const at = [[1.25, 0.3, -1.6, 'warm'], [1.7, 0.8, -2.4, 'sit'], null, [-1.9, 1.1, 2.4, 'sitTalk'], null, [-1.1, -0.6, 1.1, 'warm'], [-0.3, 1.3, 3.2, 'warm'], null][n] as [number, number, number, string] | null | undefined, far = n * 2.4, t = at ?? [Math.cos(far) * (2.6 + n % 3 * 0.6), Math.sin(far) * (2.6 + n % 3 * 0.6), -far - Math.PI / 2, n & 1 ? 'idle2' : 'idle'] as [number, number, number, string], [x, z] = free(FIRE[0] + t[0], FIRE[2] + t[1]), bare = t[3] === 'warm' ? !stands('fire') : (n === 1 && !stands('log1')) || (n === 3 && !stands('log2')); return { goal: 'rest' + n + ',' + Math.round(FIRE[0] * 2) + ',' + Math.round(FIRE[2] * 2), x, z, face: t[2], act: bare ? n & 1 ? 'idle2' : 'idle' : t[3], tool: null };   // nobody sits on a log that is gone
  };
  const walkers: Walker[] = []; const walker = (p: Person, x: number, z: number, visitor = false): Walker => { const pup = personPuppet(pack, R, p); hold(pup, null); return { p, pup, x, z, yaw: 0, way: [], goal: '', gx: x, gz: z, face: 0, act: 'idle', tool: null, out: 0, hidden: false, visitor, crew: '', seat: -1, keep: 0, roof: null, lift: 0, shut: 0, on: 0, far: null }; };
  const crowdSync = (): void => {   // who is here, who is new, who is gone
    const out = new Map(s.trips.flatMap(t => t.people.map(id => [id, t.place] as const))), anew = (k: Walker, o: number): void => { k.out = o; k.goal = ''; k.keep = 0; k.way = []; }; for (const p of s.people) { let k = walkers.find(q => q.p.id === p.id); if (!k) { const [x, z] = free(MID + (rnd() - 0.5) * 8, MID + 5.5 + rnd() * 2); k = walker(p, x, z); walkers.push(k); } k.p = p; if (k.visitor) { k.visitor = false; anew(k, 0); } const to = out.get(p.id); if (to && !k.hidden && k.out === 0) { k.far = onStreet(to, 37); anew(k, 2); } if (!to && (k.hidden || k.out > 0)) { if (k.hidden) { [k.x, k.z] = k.far ?? onStreet(PLACE_ORDER[0], 37); k.x += (rnd() - 0.5) * 2; k.z += (rnd() - 0.5) * 2; } k.hidden = false; anew(k, 0); } }
    s.visitors.forEach((p, i) => { if (!walkers.some(q => q.p.id === p.id)) { const [x, z] = onStreet(PLACE_ORDER[p.id % PLACE_ORDER.length], ZONE), k = walker(p, x + (i % 3 - 1) * 1.2, z, true); walkers.push(k); } }); for (let i = walkers.length - 1; i >= 0; i--) { const k = walkers[i], here = s.people.some(p => p.id === k.p.id), there = s.visitors.some(p => p.id === k.p.id); if (!here && !there) { if (k.out !== 3) { anew(k, 3); [k.gx, k.gz] = k.far = onStreet(PLACE_ORDER[k.p.id % PLACE_ORDER.length], 37); } if (Math.hypot(k.x - k.gx, k.z - k.gz) < 1 || k.hidden) walkers.splice(i, 1); } }
    // everybody keeps the place they have as long as they stay with their crew, so nobody changes seats when somebody else gets up
    for (const k of walkers) { if (k.visitor || k.out || k.hidden) { k.crew = ''; k.seat = -1; continue; } const c = crewOf(k.p); if (c !== k.crew && (!k.crew || k.keep <= 0)) { k.crew = c; k.seat = -1; } } for (const k of walkers) if (k.crew && k.seat < 0) { let n = 0; while (walkers.some(q => q !== k && q.crew === k.crew && q.seat === n)) n++; k.seat = n; }
  };
  // the way there, around everything that stands in between. Whoever is walled in waits a little and then climbs over
  const setOff = (k: Walker, x: number, z: number): void => { const p = w.path(k.x, k.z, x, z), outside = [x, z, k.x, k.z].some(v => Math.abs(v - MID) > 42); k.gx = x; k.gz = z; k.shut = 0; if (Math.hypot(x - k.x, z - k.z) < 0.15) k.way = []; else if (p) { if (p.length) p[p.length - 1] = [x, z]; else p.push([x, z]); k.way = p; } else if (k.out || k.visitor || outside) k.way = [[x, z]]; else { k.way = []; k.shut = 2.5; } };
  const walk = (dt: number): void => {
    const fast = Math.max(1, info.speed * 0.8);
    for (const k of walkers) {
      advance(k.pup, dt); if (k.hidden) continue; k.keep -= dt * fast; let want: DayWant | null;
      if (k.out) { const [x, z] = k.far ?? atGate(30); want = { goal: 'out' + k.out, x, z, face: 0, act: 'walk', tool: null }; } else if (k.visitor) { const i = s.visitors.findIndex(p => p.id === k.p.id), [x, z, f] = atGate(3 + (i / 3 | 0), (i % 3 - 1) * 1.4); want = { goal: 'gate' + i, x, z, face: f, act: (clock + i * 2.7) % 9 < 1.2 ? 'wave' : 'idle', tool: null }; } else want = job(k);
      const same = !want || want.goal === k.goal || (k.goal !== '' && k.keep > 0);
      if (k.roof) { k.pup.rate = 1; k.lift = clamp(k.lift + (same ? dt : -dt) * 2.6, 0, 1); if (!same && !k.lift) { k.roof = null; k.goal = ''; } if (k.lift > 0.5) { k.yaw = k.face; play(k.pup, k.act); hold(k.pup, null); } continue; }
      if (want && !same) { k.goal = want.goal; k.keep = 1; setOff(k, want.x, want.z); } if (want && want.goal === k.goal) { k.face = want.face; k.act = want.act; k.tool = want.tool; }
      if (k.shut > 0) { k.shut -= dt; if (k.shut <= 0) { k.x = k.gx; k.z = k.gz; } play(k.pup, 'idle'); continue; }
      if (k.way.length) { const [x, z] = k.way[0], dx = x - k.x, dz = z - k.z, l = Math.hypot(dx, dz), st = Math.min(l, 2.2 * dt * fast); if (l < 0.3 && k.way.length > 1 || l < 0.05) { k.way.shift(); if (!k.way.length) k.keep = k.crew === 'fix' ? 1.2 : 2.5; } else { k.x += dx / l * st; k.z += dz / l * st; k.yaw += angleDiff(Math.atan2(dx, dz), k.yaw) * Math.min(1, dt * 9); } play(k.pup, k.out ? 'walkSack' : 'walk'); hold(k.pup, k.out || k.visitor ? 'sack' : k.tool); k.pup.rate = 1.45 * Math.min(1.6, fast); }
      else { k.pup.rate = 1; if (k.out) k.hidden = true; k.yaw += angleDiff(k.face, k.yaw) * Math.min(1, dt * 6); play(k.pup, k.act); hold(k.pup, k.visitor ? 'sack' : k.tool); if (want && want.roof && want.goal === k.goal) k.roof = want.roof; }
    }
  };

  // ---------- building ----------
  const price = (kind: StructKind, g: GameState = s): string => { const c = STRUCTS[kind].cost; return W_ORDER.filter(r => (c[r] ?? 0) > g.stock[r]).map(r => DAY_WORDS[r]).join(' and '); };
  const worth = (c: Cost): string => { const l = W_ORDER.filter(r => c[r]).map(r => c[r] + ' ' + (c[r] === 1 && (r === 'chem' || r === 'parts') ? DAY_WORDS[r].slice(0, -1) : DAY_WORDS[r])); return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join(''); };
  const cells = (kind: StructKind): DayCell[] => {
    const [fw, fd] = footprint(kind, rot), hx = Math.floor(hoverX - (fw - 1) / 2), hz = Math.floor(hoverZ - (fd - 1) / 2); if (!STRUCTS[kind].line || !start) return [{ x: hx, z: hz, rot }]; const out: DayCell[] = [], dx = Math.floor(hoverX) - start[0], dz = Math.floor(hoverZ) - start[1], n = Math.min(40, Math.max(Math.abs(dx), Math.abs(dz))), along = Math.abs(dx) >= Math.abs(dz); for (let i = 0; i <= n; i++) out.push(along ? { x: start[0] + Math.sign(dx) * i, z: start[1], rot: 0 } : { x: start[0], z: start[1] + Math.sign(dz) * i, rot: 1 }); return out;
  };
  const onPeople = (kind: StructKind, x: number, z: number, r: number): void => { if (!STRUCTS[kind].solid) return; const [fw, fd] = footprint(kind, r); for (const k of walkers) if (k.x > x - 0.3 && k.x < x + fw + 0.3 && k.z > z - 0.3 && k.z < z + fd + 0.3) { const [X, Z] = free(k.x, k.z); k.x = X; k.z = Z; k.goal = ''; } };
  const dustOn = (q: { kind: StructKind; x: number; y: number; rot: number }, k = 1): void => { const [fw, fd] = footprint(q.kind, q.rot); fx.dust(q.x + fw / 2, 0, q.y + fd / 2, (0.4 + Math.min(1.2, fw * 0.25)) * k); }, crash = (q: Struct): void => { const [x, z] = w.middle(q); fx.breakWall(x, z, false); };
  const again = (): void => { for (const k of walkers) if (!k.roof) k.goal = ''; };   // the ground has changed: everybody looks for the way again
  // new things stand on the rubble of old ones: what lay there does not go up again. Only the host changes the list
  const onRubble = (q: Struct): void => { if (!s.lost || !s.lost.length) return; const [fw, fd] = footprint(q.kind, q.rot); s.lost = s.lost.filter(l => { const [c, d] = footprint(l.kind, l.rot); return l.x >= q.x + fw || q.x >= l.x + c || l.y >= q.y + fd || q.y >= l.y + d; }); };
  const build = (kind: StructKind): void => {
    if (!asking()) { buildAt(kind, cells(kind)); return; } const c0 = STRUCTS[kind].cost, tmp = { ...s, stock: { ...s.stock } }, good: DayCell[] = []; let why = '', room = leftOf(kind); for (const c of cells(kind)) { const bad = w.canPlace(kind, c.x, c.z, c.rot); if (bad) { why = why || bad; continue; } if (room-- < 1) { why = DAY_FULL; break; } if (!canPay(tmp, c0)) { why = 'Not enough ' + price(kind, tmp) + '.'; break; } pay(tmp, c0); good.push({ x: c.x, z: c.z, rot: c.rot & 3 }); }
    if (good.length) { line()!.ask('build', { kind, list: good }); if (!STRUCTS[kind].line) tool(null); } if (why) { hint(why); if (!good.length) a.play('deny', null, 0.6); } spent = 0.2;
  };
  const buildAt = (kind: StructKind, list: DayCell[], mine = true): void => {   // mine = false: the friend wants it
    let done = 0, why = '', room = leftOf(kind); for (const c of list) { const bad = w.canPlace(kind, c.x, c.z, c.rot); if (bad) { why = why || bad; continue; } if (room-- < 1) { why = DAY_FULL; break; } if (!canPay(s, STRUCTS[kind].cost)) { why = 'Not enough ' + price(kind) + '.'; break; } pay(s, STRUCTS[kind].cost); const under = kind === 'steel' ? w.solidStruct(w.at(c.x, c.z)) : null; if (under) { giveBack(s, refund(under), 1); s.structs.splice(s.structs.indexOf(under), 1); w.lift(under.id); } const q: Struct = { id: s.nextId++, kind, x: c.x, y: c.z, rot: under ? under.rot : (c.rot & 3) as 0 | 1 | 2 | 3, hp: STRUCTS[kind].hp }; s.structs.push(q); w.stamp(q); onRubble(q); onPeople(kind, c.x, c.z, c.rot); s.total.built++; done++; dustOn(q); }
    if (done) { a.play('place', null, 0.9); w.version.n++; D.changed(); again(); } if (why && mine && (!done || why === DAY_FULL || why.startsWith('Not enough'))) no(why); spent = 0.2; if (done && mine && !STRUCTS[kind].line) tool(null);
  };
  // taking down: everything comes back. On rubble it means: do not put this up again
  const fallen = (id: number): Struct | null => (s.lost || []).find(q => q.id === id) ?? null, standing = (id: number): Struct | null => s.structs.find(q => q.id === id && q.hp > 0) ?? null;
  const remove = (): void => { if (hotThing) clear1(hotThing.d.key); else if (!hot) hint('Nothing here to take down.'); else if (hot.kind === 'hq') no('This is the post itself.'); else takeDown(hot.id); };
  let crashT = -9; const removeId = (id: number): void => { const q = s.structs.find(o => o.id === id); if (!q || q.kind === 'hq') return; giveBack(s, refund(q), 1); if (Math.abs(clock - crashT) > 0.05) { const [x, z] = w.middle(q); gain(x, 1.4, z, refund(q)); } if (Math.abs(clock - crashT) > 0.05) { crashT = clock; crash(q); a.play('wallBreak', null, 0.5); } else dustOn(q, 0.6); s.structs.splice(s.structs.indexOf(q), 1); w.lift(q.id); D.changed(); again(); };
  const takeDown = (id: number): void => { const l = fallen(id); if (l) { if (asking()) line()!.ask('forget', { id }); else forget(s, id); dustOn(l, 0.7); a.play('paper', null, 0.6); if (info.pick === id) info.pick = 0; D.changed(); return; } if (asking()) line()!.ask('remove', { id }); else removeId(id); if (info.pick === id) info.pick = 0; };
  // what only stands around: it goes at once, gives a little and frees the ground. gain = "+1" that flies up there
  const gain = (x: number, y: number, z: number, c: Cost): void => { if (sky.k) return; const p = R.project([x, y, z]); if (p[2] > 0) ui.gain((p[0] + 1) / 2, (1 - p[1]) / 2, c); };
  const decoNews = (): void => {   // the list has changed, here or at the host
    const now = s.cleared ?? [], off = w.off(), gone = scene.things().filter(q => now.includes(q.d.key) && !off.includes(q.d.key)); if (now.length === off.length && now.every(k => off.includes(k))) return; w.sync(s.structs, s.cleared);
    for (const q of gone) { fx.dust(q.x, 0, q.z, 0.35 + Math.min(0.6, q.size[0] * 0.25)); gain(q.x, q.size[1] + 0.3, q.z, q.d.gives); } if (gone.length) a.play(gone[0].d.gives.scrap ? 'steelHit' : 'wallBreak', null, 0.4); if (info.deco && now.includes(info.deco)) info.deco = ''; hotThing = null; again(); D.changed();
  };
  const clear1 = (key: string): void => { if (asking()) { line()!.ask('clear', { key }); if (info.deco === key) info.deco = ''; return; } const why = clearDeco(s, key); if (why) no(why); else decoNews(); };
  const inFrame2 = (b: number[]): Thing[] => scene.things().filter(q => !q.d.on && q.x > b[0] && q.x < b[2] && q.z > b[1] && q.z < b[3]), gives2 = (l: Thing[]): Cost => { const sum: Cost = {}; for (const q of l) for (const r of W_ORDER) if (q.d.gives[r]) sum[r] = (sum[r] ?? 0) + q.d.gives[r]!; return sum; };
  // everything in the frame of the remove tool at once, rubble too
  const inFrame = (b: number[]): Struct[] => [...inBox(b).map(id => standing(id)!), ...(s.lost || []).filter(q => { const [x, z] = w.middle(q); return x > b[0] && x < b[2] && z > b[1] && z < b[3]; })], back2 = (l: Struct[]): Cost => { const sum: Cost = {}; for (const q of l) if (standing(q.id)) { const c = refund(q); for (const r of Object.keys(c) as ResId[]) sum[r] = (sum[r] ?? 0) + (c[r] ?? 0); } return sum; };
  const takeAll = (l: Struct[]): void => { const sum = worth(back2(l)), n = l.length; for (const q of l) takeDown(q.id); hint(n + (n > 1 ? ' pieces' : ' piece') + ' taken down.' + (sum ? ' You get back ' + sum + '.' : ''), 4); };
  // the friend's computer: the host sent a new list of everything that stands here
  const news = (list: Struct[]): void => {
    const old = s.structs; if (old.length === list.length && old.every((q, i) => q.id === list[i].id && q.x === list[i].x && q.y === list[i].y && q.rot === list[i].rot)) { old.forEach((q, i) => { q.hp = list[i].hp; q.lvl = list[i].lvl; }); return; }
    const was = new Map(old.map(q => [q.id, q])), has = new Set(list.map(q => q.id)), put = list.filter(q => { const o = was.get(q.id); return !o || o.x !== q.x || o.y !== q.y || o.rot !== q.rot; }), gone = old.filter(q => !has.has(q.id)); s.structs = list; w.sync(list, s.cleared); landing = null;
    for (const q of put) { dustOn(q, put.length > 12 ? 0.5 : 1); onPeople(q.kind, q.x, q.y, q.rot); } for (const q of gone) crash(q); if (gone.length) a.play('wallBreak', null, 0.5); if (put.length) a.play('place', null, 0.9); again(); D.changed();
  };

  // ---------- choosing ----------
  // what the mouse points at: the nearest box in its way. The station hides what stands behind it
  const tall = (kind: StructKind): number => { const p = pack.props, n = [kind, kind + '_0', kind + '_a0', kind + '_base'].find(m => p && p[m]); return Math.max(0.5, Number(n ? p[n].size[1] : STRUCTS[kind].h) || 0); };
  let nearT = 1e9; const pointAt = (e: V3, d: V3): Struct | null => {
    let best: Struct | null = null; nearT = 1e9; const try1 = (q: Struct, x0: number, z0: number, x1: number, z1: number, h: number): void => { const t = dayHit(e, d, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, h, nearT); if (t >= 0) { nearT = t; best = q; } };
    for (const q of s.structs) { if (q.hp <= 0) continue; const [fw, fd] = footprint(q.kind, q.rot), x = q.x, z = q.y; if (q.kind === 'hq') { try1(q, MID - 3.9, MID - 2.9, MID + 0.7, MID + 0.6, 3.9); try1(q, MID + 0.6, MID - 2.6, MID + 4, MID + 3, 4.2); } else if (q.kind === 'mast' || q.kind === 'lamp') { const c = q.kind === 'mast' ? 0.45 : 0.3, m = x + fw / 2, n = z + fd / 2; try1(q, x, z, x + fw, z + fd, 0.9); try1(q, m - c, n - c, m + c, n + c, q.kind === 'mast' ? tall('mast') : 4); } else try1(q, x, z, x + fw, z + fd, tall(q.kind)); }
    for (const q of s.lost || []) { const [fw, fd] = footprint(q.kind, q.rot); try1(q, q.x, q.y, q.x + fw, q.y + fd, 0.45); } return best;
  };
  // the same for what only stands around and for people, always after pointAt: only what lies nearer than the piece it found counts
  const thingAt = (e: V3, d: V3): Thing | null => { let best: Thing | null = null; for (const q of scene.things()) { if (q.d.on) continue; const t = dayHit(e, d, q.x, q.z, Math.max(0.35, q.size[0] / 2), Math.max(0.35, q.size[2] / 2), 0, Math.max(0.35, q.size[1]), nearT, q.yaw); if (t >= 0) { nearT = t; best = q; } } return best; };
  const whereIs = (k: Walker): V3 => k.roof && k.lift > 0.5 ? k.roof : [k.x, 0, k.z], manAt = (e: V3, d: V3): Walker | null => { let best: Walker | null = null; for (const k of walkers) { if (k.hidden) continue; const [x, y, z] = whereIs(k), t = dayHit(e, d, x, z, 0.36, 0.36, y, y + 1.85, nearT); if (t >= 0) { nearT = t; best = k; } } return best; };
  const pickThing = (key: string): void => { if (info.town) town(false); info.pick = 0; info.deco = scene.things().some(q => q.d.key === key) ? key : ''; };
  const pick = (id: number): void => { info.deco = ''; const q = standing(id) ?? fallen(id); if (q && info.town) town(false); info.pick = q && q.kind !== 'hq' ? id : 0; if (info.pick && q!.kind === 'armoury') sawArm = true; };

  // ---------- moving ----------
  // Pieces in the hand stay in the state where they stood until they are put down. So a save, a night or a lost friend in between loses nothing
  const letGo = (): void => { hand = null; plan = []; info.hand = 0; };
  const putBack = (): void => { const h = hand; letGo(); hintT = 0; if (h && h.once) { info.tool = null; if (h.list.length === 1) pick(h.list[0].id); } a.play('click', null, 0.4); D.changed(); };
  const take = (ids: number[], once = false): void => {
    const want = new Set(ids), list = s.structs.filter(q => want.has(q.id) && q.kind !== 'hq' && q.hp > 0).map(q => { const [fw, fd] = footprint(q.kind, q.rot); return { id: q.id, x: q.x, z: q.y, rot: q.rot as number, fw, fd }; }); if (!list.length) { no('Nothing there that can be moved.'); return; }
    const x0 = Math.min(...list.map(p => p.x)), z0 = Math.min(...list.map(p => p.z)), W = Math.max(...list.map(p => p.x + p.fw)) - x0, H = Math.max(...list.map(p => p.z + p.fd)) - z0; hand = { list, ids: new Set(list.map(p => p.id)), x0, z0, W, D: H, turns: 0, ox: x0 + W / 2 - hoverX, oz: z0 + H / 2 - hoverZ, once, wait: once }; info.hand = list.length; info.tool = 'move'; info.pick = 0; info.deco = ''; start = null; hintT = 0; lay(); a.play('click', null, 0.7); D.changed();
  };
  const move = (ids: number[]): void => { if (info.town) town(false); take(ids, true); };
  const noRoom = (x: number, z: number, fw: number, fd: number, ours: Set<number>): string | null => { for (let j = 0; j < fd; j++) for (let i = 0; i < fw; i++) { const c0 = x + i, c1 = z + j; if (Math.abs(c0 + 0.5 - MID) > ZONE || Math.abs(c1 + 0.5 - MID) > ZONE) return 'Too far from the post.'; const c = w.at(c0, c1), q = w.solidStruct(c) || w.flatStruct(c); if (w.town[c]) return 'Something is in the way.'; if (q && !ours.has(q.id)) return 'There is already something here.'; } return null; };
  // where the pieces in the hand would land. A quarter turn takes the corner x, z of a piece in a box W wide to z, W - x - width
  const lay = (): void => {
    const h = hand; if (!h) return; let W = h.W, H = h.D, l = h.list.map(p => ({ ...p, x: p.x - h.x0, z: p.z - h.z0 })); for (let n = 0; n < h.turns; n++) { const w0 = W; l = l.map(p => ({ id: p.id, x: p.z, z: w0 - p.x - p.fw, rot: (p.rot + 1) & 3, fw: p.fd, fd: p.fw })); W = H; H = w0; }
    const mx = h.wait ? h.x0 + h.W / 2 : hoverX + h.ox, mz = h.wait ? h.z0 + h.D / 2 : hoverZ + h.oz, X = Math.round(mx - W / 2 + 1e-6), Z = Math.round(mz - H / 2 + 1e-6); plan = []; for (const p of l) { const q = standing(p.id); if (q) plan.push({ ...p, x: p.x + X, z: p.z + Z, kind: q.kind, hp: q.hp, why: noRoom(p.x + X, p.z + Z, p.fw, p.fd, h.ids) }); }
  };
  const moveTo = (list: { id: number; x: number; z: number; rot: number }[], mine = true): string | null => {   // everything lands at once or nothing does. mine = false: the friend wants it
    const go = list.map(c => ({ c, q: c ? standing(c.id) : null })), ours = new Set(go.map(g => g.q && g.q.kind !== 'hq' ? g.q.id : -1)), taken = new Set<number>(); if (!go.length || ours.has(-1) || ours.size !== go.length || go.some(g => ![g.c.x, g.c.z, g.c.rot].every(Number.isInteger))) return 'It is not there any more.';
    for (const { c, q } of go) { const [fw, fd] = footprint(q!.kind, c.rot), why = noRoom(c.x, c.z, fw, fd, ours); if (why) return why; for (let j = 0; j < fd; j++) for (let i = 0; i < fw; i++) { const k = w.at(c.x + i, c.z + j); if (taken.has(k)) return 'There is already something here.'; taken.add(k); } }
    for (const { c, q } of go) { q!.x = c.x; q!.y = c.z; q!.rot = (c.rot & 3) as 0 | 1 | 2 | 3; onRubble(q!); } w.sync(s.structs, s.cleared); for (const { q } of go) { onPeople(q!.kind, q!.x, q!.y, q!.rot); dustOn(q!, go.length > 12 ? 0.5 : 1); } a.play('place', null, mine ? 0.9 : 0.7); again(); D.changed(); return null;
  };
  const putDown = (): void => {
    const h = hand!, bad = plan.find(p => p.why); if (!plan.length) { putBack(); return; } if (bad) { no(bad.why!); return; } const still = plan.every(p => h.list.some(o => o.id === p.id && o.x === p.x && o.z === p.z && o.rot === p.rot)), list = plan.map(p => ({ id: p.id, x: p.x, z: p.z, rot: p.rot }));
    if (!still && asking()) { line()!.ask('move', { list }); landing = { plan, ids: h.ids, t: 1.6 }; a.play('click', null, 0.7); } else if (!still) { const why = moveTo(list); if (why) { no(why); return; } } else a.play('click', null, 0.5); movedOnce = movedOnce || !still; letGo(); if (h.once) { info.tool = null; if (list.length === 1) pick(list[0].id); } D.changed();
  };
  // everything whose middle lies inside the frame, but never the station
  const inBox = (b: number[]): number[] => s.structs.filter(q => { if (q.kind === 'hq' || q.hp <= 0) return false; const [x, z] = w.middle(q); return x > b[0] && x < b[2] && z > b[1] && z < b[3]; }).map(q => q.id);
  const tool = (t: BuildTool): void => { if (hand) letGo(); if (t && info.town) town(false); info.tool = t; start = box = null; if (t) { info.pick = 0; info.deco = ''; } hintT = 0; if (t && t !== 'remove' && t !== 'move') hint(STRUCTS[t].line ? 'Hold the mouse button and drag for a row. R turns.' : 'Click to place. R turns. A right click lets go.', 4); }, turn = (): void => { if (hand) { hand.turns = (hand.turns + 1) & 3; lay(); a.play('click', null, 0.4); } else rot = (rot + 1) & 3; };
  // one step back: first the hand, then the tool, then the chosen building, then the view over the town
  const back = (): void => { if (hand) putBack(); else if (info.tool) { tool(null); D.changed(); } else if (info.pick || info.deco) { pick(0); D.changed(); } else if (info.town) town(false); };

  // ---------- the camera ----------
  const inPost = (x: number, z: number): boolean => Math.abs(x - MID) < ZONE && Math.abs(z - MID) < ZONE;
  // where it looks, from how far and how steeply. On the way up the point it looks at moves over as fast as the distance grows, so the flight is one straight line
  const spot = (): { x: number; z: number; d: number; p: number } => { const p = lerp(0.72, 1.0, smooth(14, 60, cam.dist)); if (sky.k <= 0) return { x: cam.x, z: cam.z, d: cam.dist, p }; const u = smooth(0, 1, sky.k), top = sky.far * sky.zoom, d = cam.dist * Math.pow(top / cam.dist, u), m = clamp((d - cam.dist) / Math.max(1, top - cam.dist), 0, 1); return { x: lerp(cam.x, sky.x, m), z: lerp(cam.z, sky.z, m), d, p: lerp(p, DAY_SKY, u) }; };
  const eyeOf = (q: { x: number; z: number; d: number; p: number }): V3 => { const r = Math.cos(q.p) * q.d; return [q.x + Math.sin(cam.yaw) * r, Math.sin(q.p) * q.d, q.z + Math.cos(cam.yaw) * r]; }, eyeAt = (): V3 => eyeOf(spot());
  // the distance from which the round of the town just fills the free part of the screen, and the point to look at for that. A few steps towards it are enough
  const fit = (): void => {
    const size = R.size(), asp = (Number(size[0]) || 1600) / (Number(size[1]) || 900), th = Math.tan(0.30), sp = Math.sin(DAY_SKY), cp = Math.cos(DAY_SKY), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), [l, t, r, b] = area; let x = sky.cx, z = sky.cz, d = sky.far;
    for (let n = 0; n < 8; n++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let k = 0; k < 20; k++) { const c = k * 0.31416, px = MID + Math.cos(c) * (DAY_TOWN + 3) - x, pz = MID + Math.sin(c) * (DAY_TOWN + 3) - z, v = px * sy + pz * cy, f = Math.max(1, d - v * cp), X = (px * cy - pz * sy) / (f * th * asp), Y = -v * sp / (f * th); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      d *= clamp(Math.max((x1 - x0) / Math.max(0.2, 2 * (r - l)), (y1 - y0) / Math.max(0.2, 2 * (b - t))), 0.5, 2); const ex = ((x0 + x1) / 2 - (l + r - 1)) * th * asp * d, ey = ((y0 + y1) / 2 - (1 - t - b)) * th * d / sp; x += cy * ex - sy * ey; z -= sy * ex + cy * ey;
    } sky.far = clamp(d, 200, 900); sky.cx = x; sky.cz = z;
  };
  const skyIn = (): void => { const reach = 24 + DAY_TOWN * (1 - sky.zoom), dx = sky.x - sky.cx, dz = sky.z - sky.cz, l = Math.hypot(dx, dz); if (l > reach) { sky.x = sky.cx + dx / l * reach; sky.z = sky.cz + dz / l * reach; } };
  const town = (on: boolean): void => {
    if (on === info.town || (on && camp)) return; if (on) { if (hand) letGo(); info.tool = null; info.pick = 0; info.deco = ''; start = box = press = null; areaT = 0.3; sky.goal = 1; if (!sky.k) { if (D.free) area = (areaTo = D.free()).slice(); sky.zoom = 1; fit(); sky.x = sky.ax = sky.cx; sky.z = sky.az = sky.cz; } for (const t of s.trips) w.street(t.place); }
    info.town = on; hintT = 0; press = null; a.play('paper', null, 0.5); D.changed();
  };
  const camera = (dt: number, i: DayInput): void => {
    const K = i.keys, mx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), mz = (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0); if (K.has('KeyQ')) cam.yaw -= dt * 1.4; if (K.has('KeyE')) cam.yaw += dt * 1.4; if (i.twist) cam.yaw += i.twist; dayYaw = cam.yaw; const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), dx = mx * cy + mz * sy, dz = mz * cy - mx * sy, wheel = i.over ? i.wheel : 0;
    sky.k = clamp(sky.k + (info.town ? dt : -dt) / 0.95, 0, 1);
    if (!info.town) {
      const sp = cam.dist * 0.75 * dt; cam.x = clamp(cam.x + dx * sp, MID - 46, MID + 46); cam.z = clamp(cam.z + dz * sp, MID - 44, MID + 50);
      if (wheel > 0 && cam.goal > 61.9 && cam.dist > 59 && !camp) town(true); else if (wheel) cam.goal = clamp(cam.goal * (wheel > 0 ? 1.12 : 0.89), 14, 62); cam.dist = ease(cam.dist, cam.goal, 9, dt); return;
    }
    if (D.free && (areaT -= dt) <= 0) { areaT = sky.k < 1 ? 0.4 : 2; areaTo = D.free(); } area = area.map((v, k) => ease(v, areaTo[k], 5, dt)); fit(); const sp = sky.far * sky.zoom * 0.5 * dt; sky.x += dx * sp; sky.z += dz * sp; if (wheel < 0 && sky.k > 0.6 && inPost(hoverX, hoverZ)) { cam.x = hoverX; cam.z = hoverZ + 2; cam.dist = cam.goal = 42; town(false); return; }
    if (wheel && sky.k > 0.6) { sky.goal = clamp(sky.goal * (wheel > 0 ? 1.18 : 0.85), Math.min(1, DAY_NEAR / sky.far), 1); sky.ax = hoverX; sky.az = hoverZ; } const was = sky.zoom; sky.zoom = ease(sky.zoom, sky.goal, 8, dt); const r = sky.zoom / was; sky.x = sky.ax + (sky.x - sky.ax) * r; sky.z = sky.az + (sky.z - sky.az) * r;
    if (sky.goal >= 1 && (!press || press.right) && !mx && !mz) { sky.x = ease(sky.x, sky.cx, 3, dt); sky.z = ease(sky.z, sky.cz, 3, dt); } skyIn();   // seen as a whole the town slides back into the middle by itself
  };

  // ---------- mouse and keys ----------
  let grip: [number, number] | null = null, hotShip = false; const nothing = (): void => { hot = over = null; hotThing = null; hotMan = null; hotShip = false; };
  const shipAt = w.items.find(q => q.m === 'ship'), shipBox = pack.props?.ship, ship = shipAt && shipBox ? { x: shipAt.x, z: shipAt.z, yaw: shipAt.yaw, hw: shipBox.size[0] / 2, hd: shipBox.size[2] / 2, h: shipBox.size[1] * 0.5 } : null;   // in the port
  let mouseX = 0.5, mouseY = 0.5; const act = (dt: number, i: DayInput): void => { mouseX = (i.x + 1) / 2; mouseY = (1 - i.y) / 2;
    const P = i.pressed; if (P.has('KeyM')) town(!info.town); if (P.has('Escape')) back(); const cut = i.rightNow && !!start; if (cut) start = null; if (P.has('KeyR')) turn(); if (P.has('Space')) speed(info.speed ? 0 : 1);
    camera(dt, i); const d = R.ray(i.x, i.y), e = eyeAt(), flying = sky.k > 0 && sky.k < 1; if (d[1] < -0.02) { const t = -e[1] / d[1]; hoverX = e[0] + d[0] * t; hoverZ = e[2] + d[2] * t; }
    const see = i.over && !info.town && !flying && !hand && (!info.tool || info.tool === 'move' || info.tool === 'remove'), point = see ? pointAt(e, d) : null, thing = see && info.tool !== 'move' ? thingAt(e, d) : null, man = see && !info.tool ? manAt(e, d) : null;
    hotMan = man; hotThing = man ? null : thing; over = man || thing ? null : point; hot = over && (info.tool === 'remove' || (over.kind !== 'hq' && !(info.tool === 'move' && fallen(over.id)))) ? over : null; hotShip = see && !info.tool && !man && !thing && !point && !!ship && dayHit(e, d, ship.x, ship.z, ship.hw, ship.hd, 0, ship.h, 1e9, ship.yaw) >= 0;
    // two fingers: the ground under them stays under them
    if (i.grab && !flying) { press = null; nothing(); if (grip) { const gx = grip[0] - hoverX, gz = grip[1] - hoverZ; if (info.town) { sky.x += gx; sky.z += gz; sky.ax += gx; sky.az += gz; skyIn(); } else { cam.x = clamp(cam.x + gx, MID - 46, MID + 46); cam.z = clamp(cam.z + gz, MID - 44, MID + 50); } hoverX = grip[0]; hoverZ = grip[1]; } else grip = [hoverX, hoverZ]; } else grip = null;
    // a press that moves pulls the ground along (or draws the frame of the move tool), a press that does not is a click
    if (i.over && !flying && (i.downNow || i.rightNow)) press = { x: i.x, y: i.y, hx: hoverX, hz: hoverZ, id: hot ? hot.id : 0, deco: hotThing ? hotThing.d.key : '', man: hotMan ? hotMan.p.id : 0, moved: false, right: !i.downNow, lx: i.x }; if (cut) press = null;
    const t = info.tool; if (hand) { if (hand.wait && i.over) { hand.wait = false; hand.ox = hand.oz = 0; } lay(); if (i.downNow && i.over) { putDown(); press = null; } }
    else if (t && t !== 'move' && t !== 'remove') { if (i.over) { if (STRUCTS[t].line) { if (i.downNow) start = [Math.floor(hoverX), Math.floor(hoverZ)]; if (i.upNow && start) { build(t); start = null; } } else if (i.downNow) build(t); } else if (i.upNow) start = null; if (press && !press.right) press = null; }
    if (!press) { box = null; } else {
      const c = press; if (!c.moved && Math.hypot((i.x - c.x) * 800, (i.y - c.y) * 450) > (i.slack || 5)) c.moved = true; const held = c.right ? i.right : i.down; if (c.moved) nothing();
      if (c.moved && c.right) { if (held && !flying) cam.yaw -= (i.x - c.lx) * DAY_TURN; c.lx = i.x; }
      else if (c.moved && (info.tool === 'move' || info.tool === 'remove')) box = [Math.floor(Math.min(c.hx, hoverX)), Math.floor(Math.min(c.hz, hoverZ)), Math.ceil(Math.max(c.hx, hoverX)), Math.ceil(Math.max(c.hz, hoverZ))];
      else if (c.moved && held && !flying) { const gx = c.hx - hoverX, gz = c.hz - hoverZ; if (info.town) { sky.x += gx; sky.z += gz; sky.ax += gx; sky.az += gz; skyIn(); } else { cam.x = clamp(cam.x + gx, MID - 46, MID + 46); cam.z = clamp(cam.z + gz, MID - 44, MID + 50); } hoverX = c.hx; hoverZ = c.hz; }
      if (!held || (i.upNow && !c.right)) {
        const b = box; press = null; box = null; if (!i.over) { /* let go over a panel: nothing happens */ } else if (c.right) { if (!c.moved && !flying && (hand || info.tool || info.pick || info.deco)) back(); }
        else if (b && info.tool === 'remove') { const l = inFrame(b), l2 = l.length ? [] : inFrame2(b); if (l.length) takeAll(l); else if (l2.length) { const sum = worth(gives2(l2)); for (const q of l2) clear1(q.d.key); hint('That gives ' + sum + '.'); } else no('Nothing in there that can be taken down.'); }
        else if (b) { const ids = inBox(b); if (ids.length) take(ids); else no('Nothing in there that can be moved.'); }
        else if (!c.moved && !flying) {
          if (info.town) { if (inPost(hoverX, hoverZ)) town(false); } else if (info.tool === 'move') { if (c.id) take([c.id]); } else if (info.tool === 'remove') remove();
          else if (!info.tool && c.man) ui.person(c.man); else if (!info.tool && (c.deco || info.deco || info.pick || c.id)) { const was = (info.deco || '') + info.pick; if (c.deco) pickThing(c.deco); else pick(c.id); if ((info.deco || '') + info.pick !== was) a.play('click', null, 0.6); D.changed(); }
        }
      }
    }
    cursor = !i.over || flying ? '' : press && press.right && press.moved ? 'ew-resize' : info.town ? (press && press.moved ? 'grabbing' : inPost(hoverX, hoverZ) ? 'pointer' : 'grab') : hand || (press && press.moved && !box) ? 'grabbing' : hotThing || (hotMan && !hotMan.visitor) || (hot && hot.kind !== 'hq') ? 'pointer' : '';
  };
  const speed = (v: 0 | 1 | 3): void => { if (asking()) line()!.ask('speed', { v }); info.speed = v; a.play('click', null, 0.4); D.changed(); };

  // ---------- time ----------
  const lvls = new Map<number, number>(); let lvlsOn = false;
  const refresh = (): void => {
    if (most) { info.left = {}; for (const k of Object.keys(most) as StructKind[]) info.left[k] = leftOf(k); } info.beds = beds(s); info.arm = armView(s); lookAround(); if (info.pick && !standing(info.pick) && !fallen(info.pick)) info.pick = 0; if (info.deco && !stands(info.deco)) info.deco = ''; const pw = power(s); info.powerMade = pw.made; info.powerUsed = pw.used; info.eatPerDay = eatPerDay(s);
    if (hand) { hand.list = hand.list.filter(p => standing(p.id)); info.hand = hand.list.length; if (!info.hand) { const once = hand.once; letGo(); if (once) info.tool = null; hint('It is not there any more.'); } }   // somebody took it down meanwhile
    for (const q of s.structs) { const l = q.lvl ?? 1; if (l > (lvls.get(q.id) ?? 1) && lvlsOn) { dustOn(q); a.play('hammer', null, 0.6); a.play('place', null, 0.6); } if (l > 1 || lvls.has(q.id)) lvls.set(q.id, l); } lvlsOn = true;
    if (wver !== w.version.n) { wver = w.version.n; const o = w.openings(); info.holes = o.n; way = o.way; holePlaces = o.places; info.shut = ![[0, 42], [42, 0], [-42, 0], [0, -42], [12, 41], [-12, 41]].some(([x, z]) => w.path(MID + x + 0.5, MID + z + 0.5, ...free(MID + 0.5, MID + 4.5))); }
    const now = hand || box || (info.tool === 'remove' && (hot || hotThing)) || info.town ? toolWords() : null; info.hint = now ?? (hintT > 0 ? hintText : toolWords() ?? lesson());
  };
  // what the tool in the hand can do right now
  const toolWords = (): string | null => {
    if (info.town) return s.day > 2 ? null : sky.goal < 1 ? 'Drag to look around. M or a click on the post goes back down.' : 'Scroll in to look closer. M or a click on the post goes back down.'; const n = hand ? hand.list.length : 0, name = hot ? STRUCTS[hot.kind].name : '';
    if (hand) return plan.find(p => p.why)?.why ?? (n > 1 ? n + ' pieces in the hand. Click to put them down, R turns, right click puts them back.' : 'Click to put it down, R turns, right click puts it back.');
    if (info.tool === 'move' && box) { const m = inBox(box).length; return m ? (m > 1 ? m + ' pieces' : 'One piece') + ' in the frame. Let go to take ' + (m > 1 ? 'them' : 'it') + '.' : 'Drag the frame around what you want to move.'; } if (info.tool === 'move') return hot ? name + '. Click to take it into the hand.' : 'Click a piece to take it, or drag a frame around several. It costs nothing.';
    if (info.tool !== 'remove') return null; if (box) { const l = inFrame(box), l2 = l.length ? [] : inFrame2(box), sum = worth(back2(l)); return l.length ? l.length + (l.length > 1 ? ' pieces' : ' piece') + ' in the frame. Let go to take ' + (l.length > 1 ? 'them' : 'it') + ' down' + (sum ? ' and get back ' + sum : '') + '.' : l2.length ? l2.length + (l2.length > 1 ? ' things' : ' thing') + ' in the frame. Let go to take ' + (l2.length > 1 ? 'them' : 'it') + ' down. That gives ' + worth(gives2(l2)) + '.' : 'Drag the frame around what should come down.'; } if (hotThing) return hotThing.d.name + '. Taking it down gives ' + worth(hotThing.d.gives) + '. It does not come back.'; if (!hot) return 'Click a piece to take it down, or drag a frame around many. Everything they cost comes back.'; if (hot.kind === 'hq') return 'This is the post itself.'; return fallen(hot.id) ? name + ' fell in the night. Click, and it stays down.' : name + '. Taking it down gives back ' + (worth(refund(hot)) || 'nothing') + '.';
  };
  // the first days explain themselves, one step after the other
  const lesson = (): string | null => {
    if (info.shut && s.hour < DAY_END) return 'Nobody can get in or out: the gate is blocked or missing.'; if (camp || s.day > 2 || s.hour >= DAY_END) return null; const fell = !!s.lost && s.lost.length > 0, theirs = 'Your people put up again what fell, as far as the material lasts.', mine = holePlaces.some(([x, z]) => !(s.lost || []).some(q => { const [a1, b1] = w.middle(q); return Math.hypot(a1 - x, b1 - z) < 3.2; }));
    if (info.holes && !mine && todo.length && raising) return theirs; if (info.holes) return info.tool === 'wall' ? 'Hold the left button and drag along the wall, through a red ring. ' + (info.holes === 1 ? 'One gap left.' : info.holes + ' gaps left.') : 'The wall has gaps, marked with red rings. Pick Barricade on the right.';
    if (s.day > 1) return fell && raising ? theirs : !movedOnce && s.hour < 11 ? 'Pick Move to put walls and buildings somewhere else. It costs nothing.' : null;
    if (!sawArm && s.structs.some(q => q.kind === 'armoury' && q.hp > 0)) return 'Your people find work by themselves. Click the armoury: it makes ammunition every evening.'; return 'Ready? Press Start the night. Or let the day run, F makes it faster. M shows the town.';
  };
  // the night never comes by itself: the clock stops shortly before it, and there is all the time in the world to build
  const waits = (): boolean => !!camp || s.hour >= DAY_END - DAY_WAIT - 1e-6; let waited = waits();
  const time = (dt: number): void => {
    clock += dt; if (hintT > 0) hintT -= dt; if (landing && (landing.t -= dt) <= 0) landing = null; if (waits() !== waited) { waited = waits(); if (waited) { a.play('radio', null, 0.7); say('It is getting dark. The clock waits until you start the night.', 'info'); } } if (!info.speed || camp) return; const dh = Math.min(dt * info.speed / SECONDS_PER_HOUR, DAY_END - DAY_WAIT - s.hour); if (dh <= 0) return; if (asking()) { s.hour += dh; return; } const had = s.structs.length; if (s.hour < DAY_END) for (const ev of tickDay(s, dh)) { say(ev.text, ev.kind === 'good' || ev.kind === 'back' || ev.kind === 'crafted' ? 'good' : ev.kind === 'bad' || ev.kind === 'lost' ? 'bad' : 'info', ev.kind === 'visitor' ? 'radio' : ev.kind === 'back' ? 'coins' : ev.kind === 'crafted' ? 'stamp' : undefined); if ((ev.kind === 'visitor' && !s.gate) || ev.kind === 'lost') { if (info.speed === 3) info.speed = 1; } }
    if (s.structs.length > had) { w.sync(s.structs, s.cleared); a.play('place', null, 0.7); for (const q of s.structs.slice(had)) { dustOn(q); onPeople(q.kind, q.x, q.y, q.rot); } again(); D.changed(); }   // what fell in the night stands again
  };
  const update = (dt: number, i: DayInput): void => {
    time(dt); info.wait = waits(); act(dt, i); crowdSync(); walk(dt); scene.flameTick(dt); fx.step(dt, cam.x, cam.z); hammer -= dt; if (hammer <= 0) { hammer = 0.5 + rnd() * 0.25; const k = walkers.find(q => !q.hidden && !q.way.length && !q.roof && q.act === 'hammer'); if (k && info.speed) a.play('hammer', { x: k.x, y: 1, z: k.z }, 0.35); } if (spent > 0) spent -= dt; const L = line(); handT -= dt; if (L && handT <= 0) { handT = 0.1; L.cursor(hoverX, hoverZ, info.tool, rot); } for (const q of hands.values()) if (q.t > 0) { q.t -= dt; q.x = ease(q.x, q.tx, 12, dt); q.z = ease(q.z, q.tz, 12, dt); } uiT -= dt; if (uiT <= 0) { uiT = 0.12; refresh(); ui.day(s, info); }
    a.ear(cam.x, 9, cam.z + 6, -Math.sin(cam.yaw), -Math.cos(cam.yaw)); const late = smooth(17.4, 19, s.hour); a.loop('birds', 0.6 * (1 - late)); a.loop('wind', 0.25 + late * 0.25 + sky.k * 0.3); const g = s.structs.find(q => q.kind === 'gen' && q.hp > 0); a.loop('generator', g ? 0.25 * (1 - sky.k * 0.8) : 0, g ? { x: g.x + 1, y: 1, z: g.y + 1 } : null); for (const l of ['crowdFar', 'crowdNear', 'heartbeat', 'gas'] as const) a.loop(l, 0); a.loop('fire', stands('fire') ? 0.25 * (1 - sky.k * 0.8) : 0, { x: FIRE[0], y: 1, z: FIRE[2] }); a.music(s.hour > 17.2 ? 'dusk' : 'day');
  };

  // ---------- the town from above ----------
  // where a team is right now: out in the first third of its trip, home in the last one, along the streets
  const teamAt = (t: Trip): [number, number, number, boolean] => { const q = w.street(t.place), f = clamp((s.hour - t.left) / Math.max(0.01, t.back - t.left), 0, 1), k = f < 1 / 3 ? f * 3 : f > 2 / 3 ? (1 - f) * 3 : 1, m = k * Math.max(0, q.length - 1), i = Math.min(q.length - 1, Math.floor(m)), j = Math.min(q.length - 1, i + 1), h = Math.max(0, i - 2), n = Math.min(q.length - 1, j + 2); return [lerp(q[i][0], q[j][0], m - i), lerp(q[i][1], q[j][1], m - i), Math.atan2(q[n][0] - q[h][0], q[n][1] - q[h][1]) + (f > 0.5 ? Math.PI : 0), f > 1 / 3 && f < 2 / 3]; };
  const seenTown: TownView = { home: { x: 0, y: 0, on: false }, places: PLACE_ORDER.map(id => ({ id, x: 0, y: 0, on: false })), teams: [] }, roofs = PLACE_ORDER.map(id => { const q = w.sites[id], m = pack.props && pack.props[q.model]; return (m ? Number(m.size[1]) || 4 : 4) + 0.5; });
  // at a place of the story all nine ways begin at the end of the same road, so the signs would hang on top of each other. There they are spread over the land around it
  const signAt = PLACE_ORDER.map((id, k): { x: number; z: number } => { const l = (w.place?.sides ?? []).flatMap(q => [q - 0.3, q, q + 0.3]); if (!l.length) return w.sites[id]; const a = l[Math.floor((k + 0.5) * l.length / PLACE_ORDER.length)] * 0.7854, r = [60, 98, 78][k % 3]; return { x: clamp(MID + Math.sin(a) * r, 24, 232), z: clamp(MID + Math.cos(a) * r, 24, 232) }; });
  const onScreen = (o: { x: number; y: number; on: boolean }, x: number, y: number, z: number): void => { const p = R.project([x, y, z]); o.x = (p[0] + 1) / 2; o.y = (1 - p[1]) / 2; o.on = p[2] > 0 && o.x >= 0 && o.x <= 1 && o.y >= 0 && o.y <= 1; };
  const townView = (): TownView | null => {   // call it right after draw(), it asks the camera of the last picture
    if (!info.town) return null; onScreen(seenTown.home, MID, 5, MID); seenTown.places.forEach((q, i) => onScreen(q, signAt[i].x, roofs[i], signAt[i].z)); const l = seenTown.teams; l.length = Math.min(l.length, s.trips.length); s.trips.forEach((t, i) => { const o = l[i] || (l[i] = { id: 0, x: 0, y: 0, on: false, people: 0 }), at = teamAt(t); o.id = t.id; o.people = t.people.length; onScreen(o, at[0], 1.5, at[1]); }); return seenTown;
  };

  // ---------- the picture ----------
  const lit = new Map<number, number>();
  const draw = (dt: number, realTime: number, view?: { eye: V3; at: V3; fov: number; hour: number }): void => {
    const hour = view ? view.hour : s.hour, q0 = spot(), e = view ? view.eye : eyeOf(q0), at: V3 = view ? view.at : [q0.x, 0.6, q0.z], up = smooth(52, 118, e[1]), env = envAt(hour); env.fogDensity *= lerp(0.6, 0.05, up); env.inkFar = lerp(90, 2400, up); env.edge = up; env.bold = clamp(e[1] / 60 - 1, 0, 4.5);   // up = how much this is the view over the whole town: hardly any haze, shadows everywhere, paper around the edge, bold = ink lines around things that are far away
    R.begin({ eye: e, at, fov: view ? view.fov : 0.60, near: Math.max(0.4, (e[1] - 30) * 0.5), far: lerp(330, 1100, up) }, env, realTime, view ? [MID, 0, MID] : [lerp(cam.x, MID, up), 0, lerp(cam.z, MID, up)], up > 0 ? lerp(50, 134, up) : 0); const night = smooth(18.2, 19.4, hour);
    const pw = new Set(s.structs.filter(q => q.hp > 0 && (q.kind === 'gen' || (night > 0.3 && info.powerMade > 0))).map(q => q.id)), open = new Set<number>(); for (const q of s.structs) if (q.kind === 'gate') { const [x, z] = w.middle(q), [fw, fd] = footprint('gate', q.rot), at = (c: number[]): boolean => Math.abs(c[0] - x) < fw / 2 && Math.abs(c[1] - z) < fd / 2; if (walkers.some(k => !k.hidden && k.way.length && Math.hypot(k.x - x, k.z - z) < 3.4 && (at([k.x, k.z]) || k.way.slice(0, 3).some(at)))) open.add(q.id); }   // it opens for whoever walks through, not for whoever walks past
    if (up > 0 && night > 0.01) { const k = up * night; R.light(MID, 11, MID, 40, 4.2 * k, 1.9 * k, 0.55 * k); }   // the only light in the whole town
    const t = view || info.town ? null : info.tool, mine = !view && !info.town; lit.clear(); if (mine) { if (info.pick) lit.set(info.pick, 1.30); if (hot && hot.kind !== 'hq') lit.set(hot.id, info.pick === hot.id ? 1.34 : 1.16); if (box) for (const q of inFrame(box)) if (info.tool === 'remove' || standing(q.id)) lit.set(q.id, info.tool === 'remove' ? 1.5 : 1.34); }
    const bright = !mine ? [] : box ? info.tool === 'remove' && !inFrame(box).length ? inFrame2(box).map(q => q.d.key) : [] : [info.deco ?? '', hotThing ? hotThing.d.key : '']; scene.draw({ night, time: realTime, power: pw, open, day: s.day, hour, broken: s.lost, eye: e, far: lerp(400, 900, up), hide: !mine ? null : hand ? hand.ids : landing ? landing.ids : null, lit, litDeco: bright, fallen: up < 0.5 }); w.place?.live?.(R, { time: realTime, dt, dark: night, part: id => cpPart(s, id), steam: fx.steam });
    const team = new Set(!view && sky.k > 0.3 ? s.trips.flatMap(t => t.people) : []);   // from up there teams are where the pins say
    for (const k of walkers) if (!k.hidden && !team.has(k.p.id)) { const high = k.roof && k.lift > 0.5 ? k.roof : null; drawPuppet(R, k.pup, high ? high[0] : k.x, high ? high[1] : 0, high ? high[2] : k.z, Math.sin(k.yaw), Math.cos(k.yaw), 0, k.roof ? Math.abs(k.lift * 2 - 1) : 1); }
    if (mine) {
      const mark = (q: Thing, c: V3, glow: number): void => { const n = R.propId.mark_1x1; if (n !== undefined) R.prop(n, q.x, 0, q.z, Math.sin(q.yaw), Math.cos(q.yaw), Math.max(0.7, Math.min(2, Math.max(q.size[0], q.size[2]))), 1, 0, c[0], c[1], c[2], glow); }, mine2 = info.deco ? scene.things().find(q => q.d.key === info.deco) : null; if (mine2) mark(mine2, amber, 0.03); if (hotThing && hotThing !== mine2 && t !== 'remove') mark(hotThing, dim, 0);
      const chosen = info.pick ? standing(info.pick) ?? fallen(info.pick) : null; if (chosen) scene.frame(chosen.kind, chosen.x, chosen.y, chosen.rot, amber, 0.03); if (hot && hot !== chosen && t !== 'remove' && hot.kind !== 'hq') scene.frame(hot.kind, hot.x, hot.y, hot.rot, dim, 0); if (box) for (let k = 0; k < 4; k++) R.area[k] = box[k];
      const p = hand ? plan : landing ? landing.plan : null; if (p) scene.ghosts(p.map(q => ({ kind: q.kind, x: q.x, z: q.z, rot: q.rot, hp: q.hp, ghost: q.why && hand ? 2 : 1 })));
    }
    if (!view && sky.k > 0.5) { const l = s.structs.filter(q => q.hp > 0).map(q => [q.x, q.y, ...footprint(q.kind, q.rot)]); if (l.length) { R.area[0] = Math.min(...l.map(q => q[0])) - 1.5; R.area[1] = Math.min(...l.map(q => q[1])) - 1.5; R.area[2] = Math.max(...l.map(q => q[0] + q[2])) + 1.5; R.area[3] = Math.max(...l.map(q => q[1] + q[3])) + 1.5; R.area[4] = info.town && inPost(hoverX, hoverZ) ? 1 : 0; } }   // from high above an amber line runs around what is ours
    if (t) { R.grid[0] = 1; R.grid[1] = ZONE; R.grid[2] = MID; R.grid[3] = MID; if (t === 'remove') { if (hotThing) scene.put(hotThing.id, hotThing.x, 0, hotThing.z, hotThing.yaw, 1, 2); if (hot && hot.kind !== 'hq') scene.structDraw(hot.kind, hot.x, hot.y, hot.rot, hot.hp || 1, 2, -1, false, false, 1); } else if (t !== 'move') { let left = leftOf(t); const c = STRUCTS[t].cost; for (const r of W_ORDER) if (c[r]) left = Math.min(left, Math.floor(s.stock[r] / c[r]!)); scene.ghosts(cells(t).map(q => ({ kind: t, x: q.x, z: q.z, rot: q.rot, hp: STRUCTS[t].hp, ghost: !w.canPlace(t, q.x, q.z, q.rot) && left-- > 0 ? 1 : 2 }))); } }
    if (mine && !sky.k) for (const q of hands.values()) if (q.t > 0) { const p = 0.5 + 0.12 * Math.sin(realTime * 4); R.particle(q.x, 0.5, q.z, p, 0.5, 1.5, 1.7, 4, 0, 0.9, 1, 0.5); R.particle(q.x, 1.7 + Math.sin(realTime * 3) * 0.08, q.z, 0.12, 0.5, 1.5, 1.7, 3, 0, 1, 1, 0.2); if (q.tool && q.tool !== 'remove' && q.tool !== 'move') { const [fw, fd] = footprint(q.tool, q.rot), hx = Math.floor(q.x - (fw - 1) / 2), hz = Math.floor(q.z - (fd - 1) / 2); scene.structDraw(q.tool, hx, hz, q.rot, STRUCTS[q.tool].hp, w.canPlace(q.tool, hx, hz, q.rot) ? 2 : 1, -1, false, false, 1); } }   // where the friend points, and what they want to build there
    // show where they could walk in
    if (mine && !sky.k && (t || info.holes) && holePlaces.length) { const pulse = 0.6 + 0.4 * Math.sin(realTime * 3); for (const [x, z] of holePlaces) R.particle(x + (e[0] - x) * 1.2 / e[1], 1.2, z + (e[2] - z) * 1.2 / e[1], 1.25 + pulse * 0.2, 0.60, 0.042, 0.018, 4, 0, 1, 1, 0.5); if (t && t !== 'remove') for (let k = 0; k < way.length; k += 3) { const f = (realTime * 1.2 + k * 0.07) % 1; R.particle(way[k][0], 0.12, way[k][1], 0.13, 2.0, 0.35, 0.16, 0, 0, 0.5 + f * 0.4, 1, 0.3); } }
    for (const k of walkers) if (k.visitor && !k.hidden && mine && !sky.k) R.particle(k.x, 2.35 + Math.sin(realTime * 4) * 0.08, k.z, 0.16, 3.4, 1.7, 0.3, 3, 0, 1, 1, 0.2);
    if (!view && sky.k > 0.3) for (const t of s.trips) { const [x, z, yaw, there] = teamAt(t); if (!there) t.people.forEach((id, i) => { const k = walkers.find(q => q.p.id === id); if (!k) return; play(k.pup, 'walkSack'); hold(k.pup, 'sack'); drawPuppet(R, k.pup, x + (i & 1 ? 0.8 : -0.8), 0, z + (i >> 1) * 1.4, Math.sin(yaw), Math.cos(yaw)); }); }
    const b = R.basis(); fx.draw(b.r, b.u); R.fx.hurt = 0; R.fx.grey = 0; R.fx.black = 0; R.end(); void dt;
  };
  // what the mouse is over, for the small card beside it: the box it fills in the picture. Call it right after draw(), it asks the camera of the last picture
  const tipNow: DayTip = { kind: 'piece', id: 0, key: '', x: 0, y: 0, box: [0, 0, 0, 0] }, tip = (): DayTip | null => {
    if (info.tool || hand || info.town || sky.k || !(hotMan || hotThing || over || hotShip)) return null; const T = tipNow; let x = 0, y = 0, z = 0, a = 0, b = 0, h = 0;
    if (hotMan) { [x, y, z] = whereIs(hotMan); a = b = 0.4; h = 1.9; T.kind = 'person'; T.id = hotMan.p.id; T.key = ''; } else if (hotThing) { x = hotThing.x; z = hotThing.z; a = b = Math.max(hotThing.size[0], hotThing.size[2]) / 2; h = hotThing.size[1]; T.kind = 'deco'; T.id = 0; T.key = hotThing.d.key; }
    else if (over) { const q = over, [fw, fd] = footprint(q.kind, q.rot); x = q.x + fw / 2; z = q.y + fd / 2; a = fw / 2; b = fd / 2; h = q.hp > 0 && standing(q.id) ? tall(q.kind) : 0.45; T.kind = standing(q.id) ? 'piece' : 'lost'; T.id = q.id; T.key = q.kind; } else if (ship) { x = ship.x; z = ship.z; a = ship.hw; b = ship.hd; h = ship.h; T.kind = 'ship'; T.id = 0; T.key = ''; }
    const B = T.box; B[0] = B[1] = 9; B[2] = B[3] = -9; for (let k = 0; k < 8; k++) { const p = R.project([x + (k & 1 ? a : -a), y + (k & 2 ? h : 0), z + (k & 4 ? b : -b)]), u = (p[0] + 1) / 2, v = (1 - p[1]) / 2; B[0] = Math.min(B[0], u); B[1] = Math.min(B[1], v); B[2] = Math.max(B[2], u); B[3] = Math.max(B[3], v); } T.x = mouseX; T.y = mouseY; return T;
  };
  const focus = (x: number, z: number, dist: number): void => { cam.x = x; cam.z = z; cam.dist = cam.goal = dist; };
  // the evening comes: whatever is in the hand goes back to its place
  const calm = (): void => { letGo(); nothing(); info.tool = null; info.pick = 0; info.deco = ''; info.town = false; landing = null; press = null; box = null; start = null; cursor = ''; refresh(); };
  w.street(PLACE_ORDER[0]);   // the first look for a way through the whole town takes a moment: better now than when the first team sets out
  w.sync(s.structs, s.cleared); scene.settle(); refresh(); crowdSync(); for (const k of walkers) { if (k.visitor) continue; if (k.out) { k.hidden = true; continue; } const j = job(k); if (!j) continue; k.goal = j.goal; k.x = k.gx = j.x; k.z = k.gz = j.z; k.yaw = k.face = j.face; k.act = j.act; k.tool = j.tool; if (j.roof) { k.roof = j.roof; k.lift = 1; } }
  const mateAt = (x: number, z: number, t: BuildTool, r: number, no: number): void => { const q = hands.get(no); if (!q || q.t <= 0) hands.set(no, { x, z, tx: x, tz: z, tool: t, rot: r & 3, t: 1.5 }); else Object.assign(q, { tx: x, tz: z, tool: t, rot: r & 3, t: 1.5 }); };
  return { pick, move, moveTo, takeDown, clear: clear1, decoNews, pickThing, tip, town, townView, news, mateAt, buildAt, removeId, say, update, draw, info, tool, turn, speed, refresh, walkers, cam, sky, eyeAt, focus, hint, build, calm, hover: (x: number, z: number) => { hoverX = x; hoverZ = z; }, get cursor() { return cursor; }, get open() { return !!(hand || info.tool || info.pick || info.deco || info.town); }, get held() { return plan; }, get rot() { return rot; }, set rot(v: number) { rot = v & 3; } };
}
