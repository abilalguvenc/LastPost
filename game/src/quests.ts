// The work of a trip by day: what can be searched, used, taken apart, carried and blown up, in which order, and what the box in the corner says about it.
// Plain rules, no drawing, no sound and no world, so that a test can play them. The host runs act and tick. A friend has the same script and gets the state as one object, so near, goal and pins work there as well
import type { MissionPlan } from './types.ts';

export type QsPoint = [number, number];
export type QsLoot = 'shell' | 'light' | 'heavy' | 'molotov' | 'clock' | 'medkit' | 'food' | 'scrap' | 'chem' | 'none';
// box = lies in one of the boxes, use = press once, run = a machine runs by itself, race = the jobs in ends have to be done before the time is up, otherwise the trip is lost, hold = work with progress that stays, carry = bring it to the truck, blow = needs a charge, kill = the raider code says when. free = does not have to be done, quiet = no line in the corner
export interface QsJob { id: string; kind: 'box' | 'use' | 'run' | 'race' | 'hold' | 'carry' | 'blow' | 'kill'; line: string; at?: string; needs?: string[]; secs?: number; prompt?: string; lack?: string; pin?: string; said?: string; wake?: number; free?: boolean; sum?: string; hidden?: string[]; heavy?: boolean; ends?: string[]; lost?: string; quiet?: boolean;
  // fast = a job that makes this machine run twice as fast, till = nobody needs it any more once that job is done, waves = holding this button is so loud that they come like to a machine, sign = its sign is there before the job can be done, so that everybody knows where it goes, high = it lies so high, on a table, until somebody takes it
  fast?: string; till?: string; waves?: boolean; sign?: boolean; high?: number;
  // what one sees of it. thing = the model of it. It lies at the mark '_' + id, or at the spot, until somebody has it. For blow it is something of the place that is gone afterwards, after = what is left of it. early = it lies there before it can be taken, lift = and hangs that high until the machine has run
  thing?: string; after?: string; early?: boolean; lift?: number;
  // under = what it lies in, that stays there. stay = it is not taken away, only turned, like the wheel of a valve
  under?: string; stay?: boolean;
  // late = nobody hears of it before its turn has come, ask = what is said then
  late?: boolean; ask?: string }
export interface QsScript { jobs: QsJob[]; box?: { prompt: string; pin: string; empty: string[]; loot: [QsLoot, number, string][]; any?: boolean; thing?: string; after?: string };   // any = also while they still fight. thing and after = closed and open, missing = something of the place
  charges?: number; home?: string; won: string }
export interface QsState { done: string[]; prog: Record<string, number>; open: number[]; key: number; who: Record<string, number>; at: Record<string, QsPoint>; run: string; left: number; charges: number; fuses: { id: string; left: number }[]; calm: number; wave: number }
export interface QsEvent { say?: [text: string, kind: 'info' | 'good' | 'bad' | 'horde', key: string]; sound?: [name: string, x: number, z: number]; wake?: number; alert?: [number, number, number]; loot?: { who: number; kind: QsLoot; n: number }; boom?: { id: string; x: number; z: number }; won?: string; lost?: string }
export interface QsNear { id: string; i: number; prompt: string; secs: number; ready: boolean; x: number; z: number }
export interface QsBody { id: number; x: number; z: number; ok: boolean }

const QS_FINDS: [QsLoot, number, string][] = [['shell', 8, 'shotgun shells'], ['light', 40, 'pistol rounds'], ['heavy', 30, 'rifle rounds'], ['medkit', 1, 'bandage kit'], ['molotov', 1, 'petrol bomb'], ['food', 6, 'food for home'], ['scrap', 5, 'scrap for home'], ['chem', 3, 'chemicals for home']];
const QS_NOTHING = ['Nails and rags.', 'Empty. Somebody was here before us.', 'Old papers and dust.'], QS_CRATE = { thing: 'crate_army', after: 'crate_open' };
export const QS_SCRIPTS: Record<string, QsScript> = {
  shaft: { won: 'We have it. Everybody on the truck.', home: 'Bring it to the truck', box: { prompt: 'Search the crate', pin: 'Crate', empty: QS_NOTHING, loot: QS_FINDS, ...QS_CRATE }, jobs: [
    { id: 'fuse', kind: 'box', line: 'Find a fuse for the hoist', said: 'A fuse. The switch box is next to the door of the store.' },
    { id: 'switch', kind: 'use', at: 'fuse', needs: ['fuse'], secs: 1.2, line: 'Put the fuse into the switch box', prompt: 'Put the fuse in', lack: 'The fuse is missing', pin: 'Switch box', said: 'The light is on, and the hoist lets the coupling down. Hold out.', wake: 14 },
    { id: 'hoist', kind: 'run', at: 'part', needs: ['switch'], secs: 45, line: 'Hold out until the coupling is down', pin: 'Hoist', said: 'It is down. Two people carry it faster than one.' },
    { id: 'shaft', kind: 'carry', at: 'part', needs: ['hoist'], line: 'Take the shaft coupling', prompt: 'Take the shaft coupling', pin: 'Shaft coupling', wake: 14, heavy: true, thing: 'part_shaft', early: true, lift: 3.6 }] },
  pump: { won: 'We have it. Everybody on the truck.', home: 'Bring it to the truck', box: { prompt: 'Search the tool chest', pin: 'Tool chest', empty: ['Files and a broken saw.', 'A hose, full of holes.', 'Empty. Somebody was here before us.'], loot: QS_FINDS, ...QS_CRATE }, jobs: [
    { id: 'wrench', kind: 'box', line: 'Find a wrench', said: 'A wrench, big enough for the bolts of the pump.' },
    { id: 'valve1', kind: 'use', at: 'valve1', secs: 2.2, thing: 'valve_wheel', early: true, stay: true, sum: 'Close the valves', line: 'Close the first valve', prompt: 'Close the valve', pin: 'Valve', said: 'That valve is shut.', wake: 6 },
    { id: 'valve2', kind: 'use', at: 'valve2', secs: 2.2, thing: 'valve_wheel', early: true, stay: true, sum: 'Close the valves', line: 'Close the second valve', prompt: 'Close the valve', pin: 'Valve', said: 'That valve is shut.', wake: 6 },
    { id: 'bolts', kind: 'hold', at: 'pump', needs: ['wrench', 'valve1', 'valve2'], secs: 12, line: 'Unbolt the pump', prompt: 'Unbolt the pump', lack: 'First a wrench, and both valves shut', pin: 'Pump', said: 'The pump is loose. What is left in the pipe runs out on the ground.', wake: 16 },
    { id: 'pump', kind: 'carry', at: 'part', needs: ['bolts'], line: 'Take the fuel pump', prompt: 'Take the fuel pump', pin: 'Fuel pump', wake: 12, thing: 'part_pump' }] },
  radio: { won: 'We have both. Everybody on the truck.', home: 'Bring both to the truck', box: { prompt: 'Open the parcel', pin: '', empty: ['A lamp shade.', 'Shoes, all for the same foot.', 'Twelve alarm clocks. None of them runs.'], loot: [...QS_FINDS, ['clock', 1, 'clock bomb']], ...QS_CRATE }, jobs: [
    { id: 'power', kind: 'use', at: 'power', free: true, secs: 1.5, line: 'Turn the power on', prompt: 'Turn the power on', pin: 'Switch room', said: 'The lamps go on, row by row. Everybody in there has seen it too.', wake: 18 },
    { id: 'desk', kind: 'use', at: 'desk', free: true, needs: ['power'], secs: 1.5, line: 'Look up the radio in the office', prompt: 'Look it up', lack: 'Without power the screen stays dark', pin: 'Office', said: 'Ship radio: aisle %a, %w.' },
    { id: 'radio', kind: 'carry', at: 'part', hidden: ['desk'], line: 'Take the ship radio', prompt: 'Take the ship radio', pin: 'Ship radio', wake: 12, thing: 'part_radio', early: true, under: 'parcel_open' },
    { id: 'battery', kind: 'carry', at: 'battery', hidden: ['power'], line: 'Take a charged battery', prompt: 'Take the battery', pin: 'Battery', wake: 12, heavy: true, thing: 'part_battery', early: true }] },
  clear: { won: 'The beacon is out. The checkpoint is ours.', charges: 2, jobs: [
    { id: 'charges', kind: 'use', at: 'charges', free: true, secs: 1, line: 'Take the charges out of the wreck', prompt: 'Take the charges', pin: 'Charges', thing: 'charge', early: true, said: 'Two charges with a clock. Put one next to the machine gun.' },
    { id: 'nest', kind: 'blow', at: 'nest', free: true, needs: ['charges'], secs: 2, line: 'Blow up the machine gun', prompt: 'Place the charge', lack: 'It takes a charge. They are at the wreck', pin: 'Machine gun', thing: 'mg_nest', after: 'nest_hurt', said: 'The machine gun is gone. Now the rest of them.' },
    { id: 'men', kind: 'kill', line: 'Drive the raiders off' },
    { id: 'beacon', kind: 'use', at: 'beacon', needs: ['men'], secs: 2, line: 'Put out the beacon', prompt: 'Put out the beacon', lack: 'Not as long as they shoot at us', pin: 'Beacon' }] },
  ambush: { won: 'The road is free. We drive on.', box: { prompt: 'Search the vehicle', pin: 'Their vehicle', empty: ['Nothing but rubbish in there.'], loot: QS_FINDS }, jobs: [
    { id: 'men', kind: 'kill', line: 'Fight the raiders off the road', said: 'They are gone. Look into their vehicles before we drive on.' },
    { id: 'back', kind: 'use', at: 'exit', needs: ['men'], secs: 1, line: 'Drive on when you are ready', prompt: 'Drive on', pin: 'Our trucks' }] },
  launch: { won: 'The launch site is ours, and the rocket stands.', charges: 2, jobs: [
    { id: 'nest', kind: 'blow', at: 'nest', secs: 2, thing: 'mg_nest', after: 'nest_hurt', line: 'Blow up the gun at the gate', prompt: 'Place the charge', lack: 'We are out of charges. A clock bomb does it too', pin: 'Machine gun', said: 'The gate is free. They have put charges under the rocket. Take them off, fast.' },
    { id: 'clock', kind: 'race', quiet: true, needs: ['nest'], ends: ['c1', 'c2', 'c3'], secs: 150, line: 'Before their clock runs out', said: 'The rocket is safe. Now the control room.', lost: 'Their charges went off, and the rocket was hit.' },
    { id: 'c1', kind: 'hold', at: 'charge1', needs: ['nest'], secs: 4, thing: 'cape_charge', early: true, sum: 'Take their charges off', line: 'Take off the first charge', prompt: 'Take the charge off', pin: 'Charge' },
    { id: 'c2', kind: 'hold', at: 'charge2', needs: ['nest'], secs: 4, thing: 'cape_charge', early: true, sum: 'Take their charges off', line: 'Take off the second charge', prompt: 'Take the charge off', pin: 'Charge' },
    { id: 'c3', kind: 'hold', at: 'charge3', needs: ['nest'], secs: 4, thing: 'cape_charge', early: true, sum: 'Take their charges off', line: 'Take off the third charge', prompt: 'Take the charge off', pin: 'Charge' },
    { id: 'men', kind: 'kill', needs: ['clock'], line: 'Take the control room' }] },
  guidance: { won: 'We have it. Everybody on the truck.', home: 'Bring it to the truck', box: { prompt: 'Search the tool chest', pin: 'Tool chest', empty: ['Screws, sorted by size.', 'Gloves, and a photo of the whole crew.', 'Empty. Somebody was here before us.'], loot: QS_FINDS }, jobs: [
    { id: 'fuse1', kind: 'box', sum: 'Find fuses for the crane', line: 'Find a fuse for the crane', said: 'A fuse. The crane takes two of them.' },
    { id: 'fuse2', kind: 'box', sum: 'Find fuses for the crane', line: 'Find the second fuse', said: 'The second fuse. The switch of the crane stands next to the nose cone.' },
    { id: 'switch', kind: 'use', at: 'crane', needs: ['fuse1', 'fuse2'], secs: 1.5, line: 'Put the fuses into the switch box', prompt: 'Put the fuses in', lack: 'It takes two fuses. They are in the tool chests', sign: true, pin: 'Crane', said: 'The crane has power. It only moves while somebody holds the button.', wake: 12 },
    { id: 'crane', kind: 'hold', at: 'crane', needs: ['switch'], secs: 30, waves: true, line: 'Hold the button until the cone is off', prompt: 'Hold the button', pin: 'Crane', said: 'The cone is off. The guidance computer lies on the table under it.' },
    { id: 'guidance', kind: 'carry', at: 'part', needs: ['crane'], line: 'Take the guidance computer', prompt: 'Take the computer', pin: 'Guidance computer', wake: 14, heavy: true, thing: 'part_guidance', early: true, high: 1.08 }] },
  oxygen: { won: 'The tank truck is full. We drive.', jobs: [
    { id: 'hose', kind: 'use', at: 'hose', secs: 2.5, line: 'Connect the hose to the tank truck', prompt: 'Connect the hose', pin: 'Hose', said: 'The hose is tight. Now the valve at the tank.', wake: 6 },
    { id: 'valve', kind: 'use', at: 'valve', needs: ['hose'], secs: 2, line: 'Open the valve at the tank', prompt: 'Open the valve', lack: 'First the hose, or it all runs out on the ground', pin: 'Valve', said: 'It runs, and it hisses. That can be heard far away.', wake: 14 },
    { id: 'fill', kind: 'run', at: 'hose', needs: ['valve'], secs: 80, fast: 'more', line: 'Hold out until the tank truck is full', pin: 'Tank truck', said: 'The tank truck is full. Shut the valve and take the hose off.' },
    { id: 'more', kind: 'use', at: 'more', free: true, quiet: true, needs: ['valve'], till: 'fill', secs: 1.5, line: 'Open the second valve', prompt: 'Open the second valve', pin: 'Second valve', said: 'Twice as fast now, and twice as loud.', wake: 16 },
    { id: 'shut', kind: 'use', at: 'valve', needs: ['fill'], secs: 1.5, sum: 'Valve shut, hose off', line: 'Shut the valve', prompt: 'Shut the valve', pin: 'Valve' },
    { id: 'off', kind: 'use', at: 'hose', needs: ['fill'], secs: 2, sum: 'Valve shut, hose off', line: 'Take the hose off', prompt: 'Take the hose off', pin: 'Hose' },
    { id: 'go', kind: 'use', at: 'cab', needs: ['shut', 'off'], secs: 1, line: 'Get into the tank truck', prompt: 'Get in', pin: 'Tank truck' }] },
  raid: { won: 'Nobody waits for us on this road any more.', charges: 4, box: { prompt: 'Search the crate', pin: '', empty: QS_NOTHING, loot: QS_FINDS, any: true, ...QS_CRATE }, jobs: [
    { id: 'nest', kind: 'blow', at: 'nest', secs: 2, thing: 'mg_nest', after: 'nest_hurt', line: 'Blow up the machine gun', prompt: 'Place the charge', lack: 'We are out of charges. A clock bomb does it too', pin: 'Machine gun', said: 'The machine gun is gone. The gate is free.' },
    { id: 'mortar', kind: 'blow', at: 'mortar', secs: 2, thing: 'mortar_pit', after: 'mortar_hurt', line: 'Blow up the mortar', prompt: 'Place the charge', lack: 'We are out of charges. A clock bomb does it too', pin: 'Mortar', said: 'The mortar is quiet.' },
    { id: 'fuel', kind: 'blow', at: 'fuel', secs: 2, thing: 'fuel_store', after: 'fuel_burnt', line: 'Burn their fuel', prompt: 'Place the charge', lack: 'We are out of charges. Fire does it too', pin: 'Fuel', said: 'Their fuel burns. They will not follow anybody.' },
    { id: 'mast', kind: 'blow', at: 'mast', secs: 2, free: true, thing: 'mast', after: 'mast_down', line: 'Blow up the radio mast before more of them come', prompt: 'Place the charge', lack: 'We are out of charges. A clock bomb does it too', pin: 'Radio mast', said: 'The mast is down. Nobody hears them any more.' },
    { id: 'men', kind: 'kill', line: 'Get their leader', said: 'Their leader is dead.' },
    { id: 'cage', kind: 'use', at: 'cage', free: true, quiet: true, secs: 2, thing: 'container_shut', after: 'container_open', line: 'Let the prisoners out', prompt: 'Open the container', pin: 'Somebody is knocking', said: 'Two people who can still walk. They come with us.' },
    { id: 'back', kind: 'use', at: 'exit', needs: ['nest', 'mortar', 'fuel', 'men'], secs: 1, late: true, ask: 'The camp is ours. Look around before we drive on.', line: 'Drive on when you are ready', prompt: 'Drive on', pin: 'Our trucks' }] },
};
/** Which work belongs to this trip: by the part, by the kind, and by the map for the launch site and for a raid that is not their camp. */
export const qsScript = (p: MissionPlan): QsScript | null => QS_SCRIPTS[p.kind === 'part' ? p.part! : p.map === 'launch' || (p.kind === 'raid' && p.map !== 'camp') ? p.map : p.kind] ?? null;
export const qsNew = (S: QsScript, rnd: () => number): QsState => ({ done: [], prog: {}, open: [], key: 1 + Math.floor(rnd() * 3), who: {}, at: {}, run: '', left: 0, charges: 0, fuses: [], calm: 0, wave: 8 });
export type Quest2 = ReturnType<typeof createQuest>;
/** S = the script, s = its state, marks and boxes = where things stand, team = how many went along. */
export function createQuest(S: QsScript, s: QsState, marks: Record<string, QsPoint>, boxes: QsPoint[], rnd: () => number, level = 3, words: Record<string, string> = {}) {
  const has = (id: string): boolean => s.done.includes(id), open = (j: QsJob): boolean => (j.needs ?? []).every(has), exit = marks.exit ?? [128, 128], job = (id: string): QsJob | undefined => S.jobs.find(j => j.id === id), says = (t: string): string => t.replace(/%(\w)/g, (_, k) => words[k] ?? '');
  const spot = (j: QsJob): QsPoint | null => s.at[j.id] ?? (j.at ? marks[j.at] ?? (j.free ? null : exit) : null), finds = S.jobs.filter(j => j.kind === 'box'), lookFor = finds[0], canOpen = (): boolean => !!S.box && (!!lookFor || !!S.box.any || !S.jobs.some(j => j.kind === 'kill' && !has(j.id))), load = (): QsJob[] => S.jobs.filter(j => j.kind === 'carry'), carries = (who: number): QsJob | undefined => load().find(j => s.who[j.id] === who);
  // a free job that only helps to find something is settled when that is found: whoever walks the aisles with a torch needs no power and no list
  const settled = (j: QsJob): boolean => has(j.id) || !!s.who[j.id] || !!s.at[j.id] || moot(j), moot = (j: QsJob): boolean => { if (!j.free) return false; const l = S.jobs.filter(q => (q.hidden ?? []).includes(j.id) || (q.free && (q.needs ?? []).includes(j.id))); return l.some(q => q.hidden) && l.every(settled); };
  if (S.charges && !S.jobs.some(j => j.id === 'charges') && !s.done.length) s.charges = S.charges;
  const gone = (j: QsJob): boolean => !!j.till && has(j.till);
  // what somebody who stands here can do. ready = false: only a line that says what is missing
  const near = (x: number, z: number, who: number): QsNear | null => {
    const hand = carries(who); let best: QsNear | null = null, bd = 9; const ask = (id: string, i: number, prompt: string, secs: number, ready: boolean, p: QsPoint, r: number, first = 0): void => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < r && d + first < bd) { bd = d + first; best = { id, i, prompt, secs, ready, x: p[0], z: p[1] }; } };
    for (const j of S.jobs) { if (has(j.id) || gone(j) || j.kind === 'box' || j.kind === 'run' || j.kind === 'race' || j.kind === 'kill') continue; const p = spot(j); if (!p) continue;
      if (j.kind === 'carry') { if (!s.who[j.id] && !hand && open(j)) ask(j.id, 0, j.prompt!, 0.8, true, p, 2.6, -0.5); continue; }
      if (j.kind === 'blow') { if (s.fuses.some(f => f.id === j.id)) continue; const ok = open(j) && s.charges > 0; ask(j.id, 0, ok ? j.prompt! : j.lack!, j.secs!, ok, p, 3.4); continue; }
      const ok = open(j); if (ok || j.lack) ask(j.id, 0, ok ? j.prompt! : j.lack!, j.secs!, ok, p, 2.6); }
    if (canOpen() && !hand) boxes.forEach((p, i) => { if (!s.open.includes(i)) ask('box', i, S.box!.prompt, 1.4, true, p, 2.3); }); return best;
  };
  const finish = (j: QsJob, out: QsEvent[], x: number, z: number): void => { s.done.push(j.id); s.calm = 0; if (j.said) out.push({ say: [says(j.said), 'good', j.id] }); if (j.wake) out.push({ wake: j.wake + level, alert: [x, z, 45] }); if (j.id === 'charges') s.charges = S.charges ?? 0; for (const n of S.jobs) if (n.ask && n.needs?.includes(j.id) && open(n)) out.push({ say: [n.ask, 'good', 'ask' + n.id] }); for (const n of S.jobs) if ((n.kind === 'run' || n.kind === 'race') && !has(n.id) && open(n) && !s.run) { s.run = n.id; s.left = n.secs!; s.wave = 5; } };
  /** On the host: somebody has held E long enough. hold jobs come once a second with dt = 1. */
  const act = (id: string, i: number, f: QsBody, dt = 1): QsEvent[] => {
    const out: QsEvent[] = []; if (!f.ok) return out;
    if (id === 'box') { const p = boxes[i]; if (!p || !S.box || !canOpen() || s.open.includes(i) || carries(f.id) || Math.hypot(p[0] - f.x, p[1] - f.z) > 4) return out; s.open.push(i); s.calm = 0; out.push({ sound: ['place', p[0], p[1]], ...(S.box.any ? {} : { wake: 2 + Math.round(level * 0.6) }), alert: [p[0], p[1], 28] });
      const miss = finds.filter(j => !has(j.id)), n0 = finds.length - miss.length; if (miss.length && (s.open.length > s.key + n0 * 2 || boxes.length - s.open.length < miss.length)) { finish(miss[0], out, p[0], p[1]); return out; }   // the second thing lies at least two boxes further
      if (rnd() < 0.7) { const [kind, n, text] = S.box.loot[Math.floor(rnd() * S.box.loot.length)]; out.push({ loot: { who: f.id, kind, n }, say: ['+' + n + ' ' + text, 'info', 'box' + i] }); } else out.push({ say: [S.box.empty[Math.floor(rnd() * S.box.empty.length)], 'info', 'box' + i] }); return out; }
    const j = job(id); if (!j || has(id) || !open(j)) return out; const p = spot(j); if (!p || Math.hypot(p[0] - f.x, p[1] - f.z) > 4.4) return out;
    if (j.kind === 'carry') { if (s.who[id] || carries(f.id)) return out; s.who[id] = f.id; s.calm = 0; s.wave = 12; out.push({ sound: ['part_up', f.x, f.z], say: ['%n has the ' + j.pin!.toLowerCase() + '. Back to the truck.', 'good', 'take' + id], wake: (j.wake ?? 8) + level, alert: [f.x, f.z, 45] }); return out; }
    if (j.kind === 'hold') { s.prog[id] = Math.min(1, (s.prog[id] ?? 0) + dt / j.secs!); s.calm = 0; out.push(j.waves ? { alert: [p[0], p[1], 60] } : { sound: ['hammer', p[0], p[1]], alert: [p[0], p[1], 30] }); if (j.waves && (s.wave -= dt) <= 0) { s.wave = 9; out.push({ wake: 9 + Math.round(level * 1.6) }); } if (s.prog[id] >= 0.999) finish(j, out, p[0], p[1]); return out; }
    if (j.kind === 'blow') { if (s.charges < 1 || s.fuses.some(q => q.id === id)) return out; s.charges--; s.fuses.push({ id, left: 6 }); out.push({ sound: ['clockRing', p[0], p[1]], say: ['Six seconds. Get away from it.', 'horde', 'fuse' + id] }); return out; }
    if (j.kind === 'use') { out.push({ sound: ['place', p[0], p[1]] }); finish(j, out, p[0], p[1]); } return out;
  };
  /** Something went off or burns here: it does the work of a charge. fire only counts for fuel. */
  const blast = (x: number, z: number, r: number, fire = false): QsEvent[] => { const out: QsEvent[] = []; for (const j of S.jobs) { if (j.kind !== 'blow' || has(j.id) || (fire && j.id !== 'fuel')) continue; const p = spot(j); if (p && Math.hypot(p[0] - x, p[1] - z) < r) { s.fuses = s.fuses.filter(f => f.id !== j.id); finish(j, out, p[0], p[1]); out.push({ boom: { id: j.id, x: p[0], z: p[1] } }); } } return out; };
  const drop = (who: number, x: number, z: number): QsEvent[] => { const j = carries(who); if (!j) return []; delete s.who[j.id]; s.at[j.id] = [x, z]; return [{ say: ['The ' + j.pin!.toLowerCase() + ' lies on the ground. Somebody has to pick it up.', 'bad', 'drop' + j.id] }]; };
  /** On the host with every step. menGone = the raider code says that nobody of them fights any more (raid: that the squad of the leader is gone). */
  const tick = (dt: number, bodies: QsBody[], menGone = true): QsEvent[] => {
    const out: QsEvent[] = []; s.calm += dt; const men = S.jobs.find(j => j.kind === 'kill'); if (men && menGone && open(men) && !has(men.id)) finish(men, out, exit[0], exit[1]);
    for (const f of s.fuses.slice()) if ((f.left -= dt) <= 0) { const p = spot(job(f.id)!)!; s.fuses = s.fuses.filter(q => q !== f); if (!has(f.id)) { finish(job(f.id)!, out, p[0], p[1]); out.push({ boom: { id: f.id, x: p[0], z: p[1] } }); } }
    if (s.run && job(s.run)!.kind === 'race') { const j = job(s.run)!; if ((j.ends ?? []).every(has)) { s.run = ''; finish(j, out, exit[0], exit[1]); } else if ((s.left -= dt) <= 0) { s.left = 0; return [...(j.ends ?? []).filter(id => !has(id)).map((id): QsEvent => { const p = spot(job(id)!) ?? exit; return { boom: { id, x: p[0], z: p[1] } }; }), { say: [j.lost!, 'bad', 'late'] }, { lost: j.lost! }]; }   /* one sees and hears what was not taken off in time */ }
    else if (s.run) { const j = job(s.run)!, p = spot(j) ?? exit; const two = !!j.fast && has(j.fast); s.left = Math.max(0, s.left - dt * (two ? 2 : 1)); if ((s.wave -= dt) <= 0) { s.wave = two ? 7 : 10; out.push({ wake: 10 + Math.round(level * 1.8), alert: [p[0], p[1], 70] }); } if (!s.left) { s.run = ''; finish(j, out, p[0], p[1]); } }
    for (const j of load()) { const who = s.who[j.id]; if (!who || has(j.id)) continue; const b = bodies.find(q => q.id === who); if (!b) { delete s.who[j.id]; continue; } s.at[j.id] = [b.x, b.z]; if (b.ok && Math.hypot(b.x - exit[0], b.z - exit[1]) < 5) { delete s.who[j.id]; s.done.push(j.id); s.calm = 0; out.push({ sound: ['part_up', b.x, b.z] }); if (!left()) break; out.push({ say: ['The ' + j.pin!.toLowerCase() + ' is on the truck.', 'good', 'home' + j.id] }); } }
    if (!s.run && Object.keys(s.who).length && (s.wave -= dt) <= 0) { s.wave = 10; out.push({ wake: 8 + Math.round(level * 1.4) }); } else if (!s.run && !Object.keys(s.who).length && !men && s.calm > 60) { s.calm = 30; out.push({ wake: 4 + Math.round(level * 0.6) }); }
    if (!left()) out.push({ won: S.won }); return out;
  };
  /** How far a job is, 0 to 1. For the pictures. */
  const part = (id: string): number => has(id) ? 1 : s.run === id ? 1 - s.left / job(id)!.secs! : s.prog[id] ?? 0;
  const left = (): number => S.jobs.filter(j => !j.free && !has(j.id)).length;
  const goal = (menLeft = 0): { lines: { text: string; done: boolean }[]; timer?: string; bar?: number } => {
    const l: { text: string; done: boolean }[] = [], seen = new Set<string>(); for (const j of S.jobs) { if (j.quiet || (j.late && !open(j))) continue; if (!j.sum) { l.push({ text: j.line, done: has(j.id) || moot(j) || (j.kind === 'carry' && !!s.who[j.id]) }); continue; } if (seen.has(j.sum)) continue; seen.add(j.sum); const all = S.jobs.filter(q => q.sum === j.sum), n = all.filter(q => has(q.id)).length; l.push({ text: j.sum + ', ' + n + ' of ' + all.length, done: n === all.length }); }
    const c = load(); if (c.length) { const n = c.filter(j => has(j.id)).length; l.push({ text: S.home + (c.length > 1 ? ', ' + n + ' of ' + c.length : ''), done: n === c.length }); }
    while (l.length > 5) { const k = l.findIndex(q => q.done); if (k < 0) break; l.splice(k, 1); }   // there is room for five
    if (s.run) return { lines: l, timer: Math.floor(s.left / 60) + ':' + String(Math.floor(s.left % 60)).padStart(2, '0'), bar: s.left / job(s.run)!.secs! }; const h = S.jobs.find(j => j.kind === 'hold' && !has(j.id) && (s.prog[j.id] ?? 0) > 0); if (h) return { lines: l, timer: Math.round(s.prog[h.id] * 100) + '%', bar: s.prog[h.id] }; return menLeft ? { lines: l, timer: menLeft + ' left' } : { lines: l };
  };
  // the little signs in the picture. Boxes only glow, they get no sign: whoever searches decides where
  const pins = (who: number): { text: string; x: number; z: number }[] => { const hand = carries(who); if (hand) return [{ text: 'Truck', x: exit[0], z: exit[1] }]; const l: { text: string; x: number; z: number }[] = []; for (const j of S.jobs) { if (has(j.id) || gone(j) || !j.pin || !(open(j) || j.sign) || s.who[j.id] || moot(j) || (!s.at[j.id] && (j.hidden ?? []).some(h => !has(h)))) continue; const p = spot(j); if (p) l.push({ text: j.pin, x: p[0], z: p[1] }); } if (Object.keys(s.who).length) l.push({ text: 'Truck', x: exit[0], z: exit[1] }); return l; };
  const glows = (): QsPoint[] => canOpen() ? boxes.filter((_, i) => !s.open.includes(i)) : [];
  /** The cheat /win: everything is done, the next tick says won. */
  const all = (): void => { for (const j of S.jobs) if (!has(j.id)) s.done.push(j.id); s.who = {}; s.run = ''; s.left = 0; s.fuses = []; };
  return { S, s, near, act, blast, drop, tick, goal, pins, glows, carries, load, spot, has, ready: open, job, left, all, part };
}
