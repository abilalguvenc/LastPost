// The morning after: one line that says how the night was, and who did something worth telling. Only words, the page is in ui.ts. Prefix: mor
// Everything here is true. What the night did not count is not said, and nobody jokes about the dead.
import type { Deeds, GameState, MorningReport, NightResult } from './types.ts';
import { HURT_LIMIT, LAST_NIGHT } from './data.ts';

export interface MorDeed { who: string; icon: string; text: string; side: 'you' | 'mate' | 'ours' | 'thing' }   // icon = the trade of a person, or a sign
export interface MorNote { icon: string; text: string; bad: boolean }

const morWords = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const morWord = (n: number): string => morWords[n] ?? String(n);
const morCap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1), morTimes = (n: number): string => n === 2 ? 'twice' : n + ' times', morOften = (n: number): string => n === 2 ? 'twice' : morWord(n) + ' times';
const morSum = (n: NightResult): number => (n.mates || []).reduce((q, m) => q + m.kills, 0);
// what fire, wire and traps did: whatever nobody shot
export const morTraps = (n: NightResult): number => Math.max(0, n.kills - n.yourKills - n.guardKills - morSum(n));

// everybody who lived, as the one in front of the screen sees them: how they are called, and what they stopped
interface MorOne { id: number; who: string; icon: string; side: MorDeed['side']; k: number; d: Deeds; nights: number }
const morAll = (n: NightResult, s: GameState): MorOne[] => s.people.map(p => {
  const m = p.id === s.you ? undefined : (s.mates || []).find(q => q.id === p.id), you = p.id === s.you;
  return { id: p.id, who: you ? 'You' : m && m.name || p.name, icon: p.role === 'none' ? 'person' : p.role, side: you ? 'you' : m ? 'mate' : 'ours', k: you ? n.yourKills : m ? (n.mates || []).find(q => q.no === m.no)?.kills ?? 0 : n.by?.[p.id] ?? 0, d: n.folk?.[p.id] || {}, nights: p.nights };
});

/** How was it? The strongest thing that happened wins. Nights that are alike get different words. */
export const morLine = (r: MorningReport, s: GameState): string => {
  const n = r.night, all = morAll(n, s), me = all.find(o => o.side === 'you'), road = !!s.story, post = road ? 'camp' : 'post', dead = r.gone.map(g => g.name), a = dead[0], b = dead[1], many = morCap(morWord(dead.length));
  const helper = all.find(o => o.side !== 'you' && o.d.lift?.includes(s.you)), best = all.slice().sort((x, y) => y.k - x.k)[0], share = best && n.kills ? best.k / n.kills : 0, big = all.some(o => o.d.big?.some(k => k === 4 || k === 5)), came = n.strangers[0]?.name, fit = all.every(o => o.d.low === undefined && !o.d.not);
  const say = (yes: unknown, ...l: string[]): string => yes ? l[n.night % l.length] : '';
  return say(dead.length && all.length === 1, 'Only you are left.')
    || say(dead.length > 2, 'We held. ' + many + ' of us did not.', many + ' graves this morning.')
    || say(dead.length === 2, 'We held. ' + a + ' and ' + b + ' did not.', 'Two beds stay empty.', a + ' and ' + b + ' are gone.')
    || say(dead.length, 'We held. ' + a + ' did not.', 'One bed stays empty.', 'The ' + post + ' stands. ' + a + ' is gone.', a + ' is not coming back.')
    || say((n.core ?? 1) < 0.25, 'Not much is left of the ' + post + '.', 'One more minute and it was over.', 'That was far too close.')
    || say((me?.d.downs ?? 0) > 1, 'Down ' + morOften(me?.d.downs ?? 0) + '. Still here.', 'You fell ' + morOften(me?.d.downs ?? 0) + '. You got up ' + morOften(me?.d.downs ?? 0) + '.')
    || say(me?.d.downs && helper, 'You fell. ' + helper?.who + ' got you up.', helper?.who + ' did not let you go.')
    || say(!road && n.night === LAST_NIGHT - 1, 'One more night.')
    || say(n.wallsLost > 14, 'The walls fell. We did not.', 'More holes than wall.', 'The walls are down. We are not.')
    || say(came, came + ' made it in.', 'One more at the fire.', 'Out of the dark came ' + came + '.')
    || say(!road && n.night === 1, 'The first night is over.')
    || say(big, 'Even the big one went down.', 'The big one is down.', 'It was big. Now it is quiet.')
    || say(n.kills > 80 && share >= 0.35 && best.side !== 'you', 'This was the night of ' + best?.who + '.', best?.who + ' held the line.')
    || say(n.kills > 80 && share >= 0.6 && best.side === 'you', 'This night was yours.', 'They came for us. They met you.')
    || say(n.kills > 40 && fit, 'Not a scratch on anybody.', 'Everybody is in one piece.')
    || say(n.kills > 40 && !n.wallsLost, 'Not one plank lost.', 'They pushed. Nothing moved.', 'Every wall still stands.')
    || say(n.kills <= 40, 'A quiet night.', 'Almost too quiet.', 'Quiet. We will take it.')
    || say(!road && n.night * 2 === LAST_NIGHT, 'Halfway there.')
    || say(n.peak >= 200, 'They came in hundreds.', 'The whole street came.', 'They filled the street. Not the ' + post + '.')
    || say(!r.left.length, 'Still here.', 'We saw the sun again.', 'Tired, but all here.', 'Everybody is still here.', 'One more night behind us.')
    || say(true, 'We saw the sun again.', 'One more night behind us.', 'We held. Not everybody stayed.');
};

/** At most three little awards: one for each person, and each for something else. */
export const morDeeds = (r: MorningReport, s: GameState, most = 3): MorDeed[] => {
  const n = r.night, all = morAll(n, s), out: { rank: number; key: string; kind: string; d: MorDeed }[] = [], name = (id: number): string => { const o = all.find(q => q.id === id); return !o ? 'a friend' : o.side === 'you' ? 'you' : o.who; };
  // the night moves the ranks a little, so that not every morning praises the same
  const add = (rank: number, kind: string, o: { who: string; icon: string; side: MorDeed['side']; id?: number }, text: string): void => { out.push({ rank: rank + (n.night * 5 + kind.length * 7 + (o.id ?? 0) * 3) % 12, key: o.id === undefined ? kind : 'p' + o.id, kind, d: { who: o.who, icon: o.icon, text, side: o.side } }); };
  const ours = all.filter(o => o.side === 'ours').sort((x, y) => y.k - x.k), mates = all.filter(o => o.side === 'mate').sort((x, y) => y.k - x.k), top = Math.max(0, ...all.map(o => o.k));
  for (const p of n.strangers) add(96, 'came', { who: p.name, icon: p.role === 'none' ? 'person' : p.role, side: 'ours', id: p.id }, 'came in out of the dark');
  if (ours[0]?.k > 4) add(86, 'kills', ours[0], ours[0].k + ' stopped' + (ours[0].k === top && top > 40 ? ', the most' : ''));
  if (mates[0]?.k > n.yourKills) add(88, 'mate', mates[0], mates[0].k + ' stopped, more than you'); else if (mates.length && n.yourKills > 10) add(84, 'mate', all.find(o => o.side === 'you')!, 'stopped more than ' + mates[0].who);
  for (const o of all) {
    const d = o.d, big = (d.big || []).filter(k => k === 4 || k === 5).length, small = (d.big || []).length - big, lift = [...new Set(d.lift || [])];
    if (big) add(97, 'big', o, 'stopped ' + (big > 1 ? big + ' of the big ones' : d.big!.includes(4) ? 'the Wrecker' : 'the Rammer'));
    if (small > 1) add(62 + Math.min(12, small * 2), 'small', o, 'got ' + small + ' of the special ones');
    if (lift.length) add(90 + lift.length, 'lift', o, lift.length > 1 ? 'helped ' + lift.length + ' people up' : 'helped ' + name(lift[0]) + ' up' + (d.lift!.length > 1 ? ' ' + morTimes(d.lift!.length) : ''));
    if ((d.walls ?? 0) > 1) add(72 + Math.min(16, d.walls!), 'walls', o, 'put ' + d.walls + ' walls up again');
    if ((d.downs ?? 0) > 1 && o.side !== 'you') add(80, 'downs', o, 'fell ' + morTimes(d.downs!) + ', still up');
    else if (!d.downs && (d.low ?? 99) < 16) add(74, 'low', o, 'had ' + d.low + ' health left');
    if (o.side === 'ours' && (d.shots ?? 0) > 40 && o.k < 4) add(70, 'miss', o, d.shots + ' shots, ' + (o.k || 'nobody') + ' stopped');
    else if (o.side === 'ours' && o.k === 1) add(56, 'one', o, 'stopped exactly one');
    if (o.side === 'ours' && n.folk && !d.not && !d.shots && !o.k) add(52, 'none', o, 'did not fire a shot');
    if (d.not) add(d.not === 'bed' ? 66 : 48, d.not, o, d.not === 'bed' ? 'slept through it' : 'worked on the ' + (s.story?.act === 3 ? 'rocket' : 'ship') + ' all night');
    if (o.nights > 4) add(30 + Math.min(20, o.nights), 'nights', o, o.nights + ' nights with us');
    if (o.side === 'you') { if (n.headshots >= 20) add(64 + Math.min(14, n.headshots / 6), 'head', o, n.headshots + ' hits to the head'); if (n.shots >= 60 && n.hits / n.shots >= 0.6) add(66, 'aim', o, Math.round(n.hits / n.shots * 100) + '% of your shots hit'); }
  }
  const traps = morTraps(n), guns = s.structs.filter(q => q.kind === 'turret').length; if ((n.guns ?? 0) > 14) add(68, 'guns', { who: guns > 1 ? 'The sentry guns' : 'The sentry gun', icon: 'turret', side: 'thing' }, n.guns + ' stopped'); if (traps > 14) add(60, 'traps', { who: 'Fire and traps', icon: 'molotov', side: 'thing' }, traps + ' stopped');
  const had = new Set<string>(), l: MorDeed[] = []; for (const o of out.sort((x, y) => y.rank - x.rank)) if (l.length < most && !had.has(o.key) && !had.has('k' + o.kind)) { had.add(o.key).add('k' + o.kind); l.push(o.d); }
  return l;
};

const morFirst = ['remove', 'food', 'low', 'bed', 'repair', 'person', 'check'];
/** What waits today: at most so many, the worst first. */
export const morNotes = (r: MorningReport, most = 2): MorNote[] => r.notes.filter(l => l.icon).map(l => ({ icon: l.icon!, text: l.text, bad: l.kind === 'bad' })).sort((x, y) => Number(y.bad) - Number(x.bad) || morFirst.indexOf(x.icon) - morFirst.indexOf(y.icon)).slice(0, most);
/** Who cannot fight or travel now. */
export const morHurt = (s: GameState): string[] => s.people.filter(p => p.hp < HURT_LIMIT).map(p => p.id === s.you ? 'You' : p.name);

/** Who stopped the most in the whole game. n = a night that was lost: nobody has written it down yet. */
export const morBest = (s: GameState, n: NightResult | null, most = 3): MorDeed[] => s.people.map(p => { const o = n ? morAll(n, s).find(q => q.id === p.id) : undefined, m = p.id === s.you ? undefined : (s.mates || []).find(q => q.id === p.id); return { k: p.kills + (o?.k ?? 0), d: { who: p.id === s.you ? 'You' : m && m.name || p.name, icon: p.role === 'none' ? 'person' : p.role, text: p.kills + (o?.k ?? 0) + ' stopped', side: p.id === s.you ? 'you' : m ? 'mate' : 'ours' } as MorDeed }; }).filter(o => o.k > 0).sort((x, y) => y.k - x.k).slice(0, most).map(o => o.d);

/** The last page of a game that was lost. */
export const morLost = (s: GameState, night: number, core: boolean): string => {
  const l = (...q: string[]): string => q[(night + s.total.kills) % q.length];
  if (!s.story) { if (night >= LAST_NIGHT) return 'The helicopters found nobody.'; if (night === LAST_NIGHT - 1) return 'One night short.'; if (night === 1) return 'The first night is the longest.'; }
  return core ? l('They got in.', 'The light is out.', 'The walls were not enough.') : l('Nobody is left to keep the light on.', 'It is quiet now.', 'The light is out.');
};
