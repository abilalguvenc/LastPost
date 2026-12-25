// The director. It watches how hard the night is for you and decides what comes next, from where, and when to leave you alone.
// Idea (as published for co-op horde games): build up until the player is at the limit, hold it for a moment, let go, give a rest, begin again.
import { clamp, makeRng } from './math.ts';
import type { Difficulty, DirectorMode, DirectorView, InfectedKind } from './types.ts';

export type Order =
  | { do: 'spawn'; kind: InfectedKind; n: number; side: number; far: number; spread: number }   // side 0 to 7: 0 = +z = south, 2 = +x = east, 4 = north, 6 = west
  | { do: 'say'; text: string; kind: 'info' | 'bad' | 'horde' } | { do: 'cry'; side: number } | { do: 'stranger' } | { do: 'mark'; side: number } | { do: 'calm' } | { do: 'wake' };   // calm: those who are still far away stop in the fog and wait
export interface Watch {             // what the director may know about the night
  t: number; length: number; alive: number; idle: number; near4: number; near9: number; inside: number; atWalls: number; sector: ArrayLike<number>; specials: number; wreckers: number;
  hp: number; down: boolean; pinned: boolean; guards: number; guardsDown: number; core: number; lookSide: number; weakSide: number; strongSide: number; holes: number; mast: boolean;
}
export interface Director { step(dt: number, w: Watch): Order[]; feel: { hurt(share: number): void; kill(distance: number): void; down(): void; pinned(): void; guardDown(): void; guardDead(): void; breach(): void; core(share: number): void }; view(w: Watch): DirectorView; readonly mode: DirectorMode; readonly pressure: number; curve: { t: number; pressure: number; mode: DirectorMode }[]; readonly last: boolean; plan: { total: number; atOnce: number } }
const SIDES = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
export const sideName = (s: number): string => SIDES[((s % 8) + 8) % 8];

export function createDirector(seed: number, night: number, crowd: number, difficulty: Difficulty): Director {
  const rnd = makeRng(seed ^ (night * 7919)), pickOf = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)], hard = difficulty === 'hard' ? 1.2 : difficulty === 'easy' ? 0.95 : 1;
  // how much there is to spend: 160 on the first night, about 490 on the fifth, 1,240 on the tenth, and up to half as much again if you cope well
  const total = Math.round((160 + 52 * (night - 1) + 7.5 * (night - 1) * (night - 1)) * crowd), atOnce = Math.round(Math.min(1500, (58 + 33 * (night - 1) + 4.2 * (night - 1) * (night - 1)) * Math.sqrt(crowd)));
  let mode: DirectorMode = 'build', modeT = 0, P = 0, spent = 0, mobT = 7, trickleT = 1.5, specialT = night < 2 ? 55 : 22, bossT = 0, bossLeft = night === 4 ? 1 : night >= 6 ? 1 + Math.floor((night - 6) / 2) : 0, calm = 0, lastSide = -1, mobs = 0, peaks = 0, quietAsked = 0, strangers = 0, grown = 0, lastCap = 0, nextSide = -1, final = false, finalCried = false, idea = 'Letting you look around first.', shown = new Set<string>(), sampleT = 0, histT = 0, near = 0;
  const parts = { hurt: 0, close: 0, breach: 0, people: 0, post: 0 }, history: number[] = new Array(60).fill(0), curve: Director['curve'] = [], queue: { at: number; order: Order }[] = []; let clock = 0;
  const peakAt = clamp(0.80 + (hard - 1) * 0.4 + night * 0.006, 0.7, 0.96);
  const add = (k: keyof typeof parts, v: number): void => { const x = v * (difficulty === 'easy' ? 1.1 : difficulty === 'hard' ? 0.85 : 1); parts[k] = clamp(parts[k] + x, 0, 1.2); };
  const feel: Director['feel'] = {
    hurt: s => add('hurt', s * 1.05), kill: d => { if (d < 9) add('close', 0.030 * (1 - d / 9)); }, down: () => add('hurt', 0.55), pinned: () => add('hurt', 0.35),
    guardDown: () => add('people', 0.22), guardDead: () => add('people', 0.35), breach: () => add('breach', 0.13), core: s => add('post', s * 5),
  };
  const later = (sec: number, order: Order): void => { queue.push({ at: clock + sec, order }); };
  const go = (m: DirectorMode): void => { mode = m; modeT = 0; };
  void quietAsked;

  // where should it come from
  const chooseSide = (w: Watch, wish: 'weak' | 'behind' | 'strong' | 'same' | 'any'): number => { if (wish === 'weak') return w.weakSide; if (wish === 'behind') return (w.lookSide + 4 + Math.floor(rnd() * 3) - 1) & 7; if (wish === 'strong') return w.strongSide; if (wish === 'same' && lastSide >= 0) return lastSide; return Math.floor(rnd() * 8); };
  const spawn = (out: Order[], kind: InfectedKind, n: number, side: number, far = 0, spread = 1): void => { const left = kind === 'common' ? Math.max(0, (final ? lastCap : total * (1 + grown)) - spent) : n, m = Math.round(Math.min(n, left)); if (m <= 0) return; spent += kind === 'common' ? m : kind === 'wrecker' ? 40 : 10; out.push({ do: 'spawn', kind, n: m, side: side & 7, far, spread }); };
  const first = (k: string): boolean => { if (shown.has(k)) return false; shown.add(k); return true; };
  const sendSpecial = (w: Watch, out: Order[]): void => {
    const can: InfectedKind[] = []; if (night >= 2) can.push('crier'); if (night >= 2) can.push('vaulter'); if (night >= 3) can.push('gasser', 'gasser'); if (night >= 5) can.push('vaulter', 'crier'); if (!can.length) return; const k = pickOf(can), side = chooseSide(w, k === 'gasser' ? 'strong' : k === 'vaulter' ? 'behind' : 'any');
    spawn(out, k, k === 'vaulter' && night >= 7 && rnd() < 0.5 ? 2 : 1, side, 0, 0.4); idea = k === 'gasser' ? 'Your strongest wall is in the ' + sideName(side) + '. A Gasser is on its way there.' : k === 'vaulter' ? 'You are looking the other way. A Vaulter comes from the ' + sideName(side) + '.' : 'A Crier walks in from the ' + sideName(side) + '. It will call the others if it sees you.';
    if (first(k)) out.push({ do: 'say', kind: 'info', text: k === 'gasser' ? 'Something fat out there. Do not let it burst at the wall.' : k === 'vaulter' ? 'Something on all fours. It jumps over walls.' : 'Someone is crying out there. Shoot it before it screams.' });
  };
  const sendMob = (w: Watch, out: Order[], size: number): void => {
    if ((final ? lastCap : total * (1 + grown)) - spent < 6) return; mobs++; const calmBonus = clamp(calm / 30, 0, 1), wishes: ('weak' | 'behind' | 'strong' | 'same' | 'any')[] = mobs === 1 ? ['weak'] : calmBonus > 0.5 ? ['weak', 'behind', 'weak'] : ['weak', 'behind', 'same', 'any', 'strong'], wish = pickOf(wishes), side = nextSide >= 0 ? nextSide : chooseSide(w, wish), two = (night >= 3 && rnd() < 0.18 + night * 0.035) || (grown > 0.2 && mobs > 2 && rnd() < 0.4); lastSide = side; nextSide = -1; const n = size * (1 + calmBonus * 0.45);
    out.push({ do: 'cry', side }); later(1.2, { do: 'mark', side });
    if (two) { const other = (side + 3 + Math.floor(rnd() * 3)) & 7; spawn(out, 'common', n * 0.6, side); spawn(out, 'common', n * 0.5, other); later(1.2, { do: 'mark', side: other }); later(0.8, { do: 'say', kind: 'horde', text: 'From two sides. ' + cap(sideName(side)) + ' and ' + sideName(other) + '.' }); idea = 'Two hordes at once, ' + sideName(side) + ' and ' + sideName(other) + '. It wants to pull your people apart.'; }
    else { spawn(out, 'common', n, side); later(0.8, { do: 'say', kind: 'horde', text: 'They are coming from the ' + sideName(side) + '.' }); idea = wish === 'weak' ? 'The ' + sideName(side) + ' is your weakest side. That is where they come.' : wish === 'behind' ? 'You were not looking ' + sideName(side) + '. That is why they come from there.' : wish === 'same' ? 'The same side again, the ' + sideName(side) + ', while the wall is still hurt.' : wish === 'strong' ? 'Testing your strongest side, the ' + sideName(side) + '.' : 'A horde from the ' + sideName(side) + '.'; }
  };
  const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

  const step = (dt: number, w: Watch): Order[] => {
    const out: Order[] = []; clock += dt; modeT += dt; for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= clock) { out.push(queue[i].order); queue.splice(i, 1); }
    // pressure: rises with what happens to you, falls only when nothing is at your throat
    near = w.near4 * 0.014 + w.near9 * 0.004; parts.close = clamp(parts.close + near * dt, 0, 1); if (w.inside > 0) parts.breach = clamp(parts.breach + Math.min(0.10, 0.02 + w.inside * 0.004) * dt, 0, 0.8); if (w.down) parts.hurt = Math.max(parts.hurt, 0.75); if (w.guardsDown) parts.people = Math.max(parts.people, Math.min(0.5, 0.16 * w.guardsDown));
    const engaged = w.near4 > 0 || w.inside > 2 || w.down || w.pinned, fall = engaged ? 0.006 : w.near9 > 0 ? 0.018 : mode === 'relax' ? 0.055 : 0.038; for (const k of Object.keys(parts) as (keyof typeof parts)[]) parts[k] = Math.max(0, parts[k] - fall * dt * (k === 'close' ? 1.4 : 1)); P = clamp(parts.hurt + parts.close + parts.breach + parts.people + parts.post + w.atWalls * 0.0012, 0, 1);
    histT += dt; if (histT >= 1) { histT -= 1; history.push(P); if (history.length > 60) history.shift(); } sampleT += dt; if (sampleT >= w.length / 120) { sampleT = 0; curve.push({ t: clamp(w.t / w.length, 0, 1), pressure: P, mode: label() }); }
    calm = P < 0.3 ? calm + dt : Math.max(0, calm - dt * 3);
    const progress = w.t / w.length, room = atOnce - (w.alive - w.idle), plan = final ? lastCap : total * (0.12 + 0.72 * progress) * (1 + grown), behind = plan - spent;   // behind > 0: fewer were sent than planned. The last fifth is kept for the end
    // too easy for you: it sends more than planned, up to half as much again. Too hard: it never takes back what it already sent
    if (mode === 'build' && calm > 14 && progress > 0.08) grown = Math.min((night < 5 ? 0.6 : 0.45) * hard, grown + dt * 0.009); else if (P > 0.5) grown = Math.max(0, grown - dt * 0.012);
    // the last push before sunrise
    if (!final && w.length - w.t < 38) { final = true; lastCap = spent + total * (P > 0.5 || w.hp < 0.4 ? 0.18 : 0.28 + grown * 0.25); go('build'); out.push({ do: 'wake' }); mobT = 0.5;   // whoever struggled all night does not get everything that was held back
      out.push({ do: 'say', kind: 'bad', text: 'One more. Then it gets light.' }); idea = 'Sunrise is close. One last push with what it kept back.'; }
    const stop = w.length - w.t < 9;

    if (mode === 'build') {
      trickleT -= dt; if (trickleT <= 0 && room > 4 && !stop) { trickleT = 2.6 + rnd() * 2.6 - Math.min(1.8, night * 0.2); const n = 2 + Math.floor(rnd() * (3 + night * 0.9)) + (behind > total * 0.12 ? 4 : 0); if (behind > -total * 0.06) spawn(out, 'common', n, rnd() < 0.45 ? chooseSide(w, 'behind') : chooseSide(w, 'any'), 0, 0.7); }
      mobT -= dt * (behind > total * 0.15 ? 1.6 : 1) * (1 + grown * 0.7); if (w.mast && nextSide < 0 && mobT < 8 && mobT > 1 && !stop && !final) { nextSide = chooseSide(w, pickOf(['weak', 'behind', 'weak', 'any'] as const)); out.push({ do: 'say', kind: 'info', text: 'Radio: a crowd is moving in the ' + sideName(nextSide) + '.' }, { do: 'mark', side: nextSide }); } if (mobT <= 0 && !stop && room > atOnce * 0.2) { const size = Math.min(room, atOnce * (0.42 + rnd() * 0.22) * (final ? 1.35 : 1), Math.max(atOnce * (night > 3 && behind < 0 ? 0.12 : 0.24), behind + total * 0.07)); sendMob(w, out, size); mobT = (final ? 11 : 19 + rnd() * 8 - Math.min(5, night * 0.6)) / hard; }
      specialT -= dt; if (specialT <= 0 && !stop) { if (w.specials < 1 + Math.floor(night / 3) && night >= 2) sendSpecial(w, out); specialT = (25 - Math.min(13, night * 1.6)) * (0.7 + rnd() * 0.6) / hard; }
      if (bossLeft > 0 && progress > (bossLeft > 1 ? 0.35 : 0.52) + bossT && P < 0.55 && w.wreckers === 0 && !w.down) { bossLeft--; bossT = 0.12; const side = chooseSide(w, 'strong'); spawn(out, 'wrecker', 1, side); idea = 'You held well so far. The Wrecker comes from the ' + sideName(side) + '.'; out.push({ do: 'say', kind: 'bad', text: first('wrecker') ? 'Something big. The ground shakes. Aim for its head.' : 'The big one is back.' }); later(1, { do: 'mark', side }); mobT = Math.max(mobT, 12); }
      if (P >= peakAt && !final) { peaks++; go('peak'); idea = 'You are at your limit. It holds this for a few seconds, then lets go.'; }
      else if (modeT > (P > 0.5 ? 55 : 70) && !final) { go('fade'); out.push({ do: 'calm' }); idea = P > 0.5 ? 'You have been fighting for almost a minute. It lets go early.' : 'Over a minute without a pause. You get a short one.'; }
    } else if (mode === 'peak') { if (modeT > 3 + rnd() * 2) { go('fade'); out.push({ do: 'calm' }); idea = 'It lets go. Those still far away stop in the fog and wait.'; } }
    else if (mode === 'fade') { if (final && modeT > 6) go('build'); else if ((P < 0.42 && w.near9 < 6) || modeT > 18) { go('relax'); const rest = (w.hp < 0.35 || w.down ? 20 : 14 - Math.min(4, night * 0.4)) * (difficulty === 'easy' ? 1.15 : difficulty === 'hard' ? 0.75 : 1); mobT = rest * 0.35 + 3; quietAsked = rest; idea = w.hp < 0.35 ? 'You are badly hurt. A longer rest: patch yourself up.' : 'A rest of about ' + Math.round(rest) + ' seconds. Repair something.'; } }
    else { if (strangers < (night >= 2 ? 1 : 0) + (night >= 6 ? 1 : 0) && modeT > 3 && w.hp > 0.4 && !w.down && progress > 0.15 && progress < 0.8 && rnd() < dt * 0.09) { strangers++; out.push({ do: 'stranger' }); idea = 'It is quiet, so it sends somebody who needs you.'; } if (final || modeT > quietAsked || (behind > total * 0.3 && modeT > 9)) { go('build'); out.push({ do: 'wake' }); idea = 'Rest is over. Those who waited in the fog are coming.'; } }
    return out;
  };
  const label = (): DirectorMode => final && mode === 'build' ? 'peak' : mode;   // the last push before sunrise holds nothing back, whatever the pressure says
  const view = (w: Watch): DirectorView => ({ mode: label(), modeTime: modeT, pressure: P, peakAt, alive: w.alive, max: atOnce, budget: Math.max(0, Math.round(total - spent)), next: (grown > 0.12 && mode === 'build' ? 'You cope well, so it sends ' + Math.round(grown * 100) + '% more. ' : '') + (mode === 'build' && mobT > 0 && mobT < 40 && !final ? idea + ' Next horde in about ' + Math.max(1, Math.round(mobT)) + ' s.' : idea), parts: [{ name: 'Wounds', value: parts.hurt }, { name: 'Close to you', value: parts.close }, { name: 'Inside the walls', value: parts.breach }, { name: 'Your people', value: parts.people }, { name: 'The post', value: parts.post }], history });
  return { step, feel, view, curve, plan: { total, atOnce }, get mode() { return mode; }, get pressure() { return P; }, get last() { return final; } };
}
