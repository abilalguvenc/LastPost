// What our people say out loud: who may speak, when, and when they keep quiet. The files say_<voice>_<line>_<n>.ogg come from tools/make-voice.mjs, the words stand in audio/lines.json, audio.ts plays them.
import type { Person } from './types.ts';

export type LineId = 'reload' | 'dry' | 'hurt' | 'down' | 'pinned' | 'lift' | 'up' | 'takeover' | 'streak' | 'fire' | 'clock' | 'rebuilt' | 'night' | 'horde' | 'last' | 'breach' | 'inside' | 'post' | 'power' | 'tower' | 'crier' | 'vaulter' | 'gasser' | 'wrecker' | 'rammer' | 'spitter' | 'clogger' | 'jam' | 'clean' | 'armour' | 'runners' | 'bigdown' | 'specialdown' | 'mate' | 'lostone' | 'called' | 'roof' | 'calm' | 'stranger' | 'letme' | 'joined' | 'sunrise' | 'ogo' | 'ohold' | 'ofollow' | 'ofix' | 'olook' | 'ofire' | 'oposts' | 'otower' | 'ohelp' | 'oclean' | 'yes' | 'yeshold' | 'yesfollow' | 'yesfire' | 'yesfix' | 'yeshelp' | 'cant' | 'found' | 'empty' | 'gotkey' | 'part' | 'machine' | 'finished' | 'dropped' | 'gohome' | 'charge' | 'blown' | 'raiders' | 'more' | 'mortar' | 'raidersrun' | 'cage' | 'helis' | 'roadgo' | 'roadfind' | 'roadraid' | 'roadman' | 'roadcamp' | 'golift' | 'inlift' | 'rocketsafe';
// n = how many versions there are, prio 0 to 10, own = seconds until the same person says it again, all = seconds until anybody does, often = how often at all
interface LnRule { n: number; prio: number; own: number; all: number; often: number }
const lnRule = (n: number, prio: number, own: number, all: number, often = 1): LnRule => ({ n, prio, own, all, often });
export const LN_RULES: Record<LineId, LnRule> = {
  // your own gun and body: the computer of that player decides
  reload: lnRule(3, 2, 18, 7, 0.4), dry: lnRule(2, 5, 14, 5), hurt: lnRule(2, 4, 25, 8, 0.8), down: lnRule(2, 10, 4, 0), pinned: lnRule(2, 10, 9, 2), lift: lnRule(2, 6, 8, 3), up: lnRule(2, 6, 8, 3), takeover: lnRule(1, 8, 0, 0), streak: lnRule(2, 1, 60, 45, 0.5), fire: lnRule(1, 3, 12, 6, 0.7), clock: lnRule(1, 3, 10, 5), rebuilt: lnRule(2, 1, 30, 15, 0.5), letme: lnRule(2, 7, 0, 20), joined: lnRule(1, 6, 0, 0),
  // what everybody sees: the host picks one who says it
  night: lnRule(3, 3, 600, 600), horde: lnRule(3, 8, 0, 12), last: lnRule(2, 8, 600, 600), breach: lnRule(2, 8, 0, 20), inside: lnRule(2, 9, 0, 40), post: lnRule(2, 9, 0, 40), power: lnRule(1, 8, 0, 30), tower: lnRule(1, 8, 0, 30),
  crier: lnRule(2, 7, 0, 25), vaulter: lnRule(2, 7, 0, 25), gasser: lnRule(2, 7, 0, 25), wrecker: lnRule(2, 8, 0, 30), rammer: lnRule(2, 8, 0, 25), spitter: lnRule(2, 7, 0, 25), clogger: lnRule(2, 7, 0, 25), jam: lnRule(2, 8, 0, 15), clean: lnRule(1, 5, 0, 8), armour: lnRule(1, 6, 0, 60), runners: lnRule(1, 6, 0, 60), bigdown: lnRule(2, 5, 0, 20), specialdown: lnRule(2, 3, 0, 40, 0.5), called: lnRule(1, 8, 0, 20),
  mate: lnRule(2, 7, 0, 10), lostone: lnRule(2, 8, 0, 8), roof: lnRule(1, 6, 0, 60), calm: lnRule(3, 1, 0, 90, 0.6), stranger: lnRule(1, 6, 0, 60), sunrise: lnRule(3, 5, 0, 600),
  // orders and answers
  ogo: lnRule(2, 6, 2, 0), ohold: lnRule(1, 6, 2, 0), ofollow: lnRule(2, 6, 2, 0), ofix: lnRule(2, 6, 2, 0), olook: lnRule(2, 6, 2, 0), ofire: lnRule(2, 6, 2, 0), oposts: lnRule(1, 6, 2, 0), otower: lnRule(1, 6, 2, 0), ohelp: lnRule(1, 7, 2, 0), oclean: lnRule(1, 6, 2, 0),
  yes: lnRule(3, 5, 3, 1.5), yeshold: lnRule(1, 5, 3, 1.5), yesfollow: lnRule(1, 5, 3, 1.5), yesfire: lnRule(1, 5, 3, 1.5), yesfix: lnRule(1, 5, 3, 1.5), yeshelp: lnRule(1, 6, 3, 1.5), cant: lnRule(1, 5, 3, 1.5),
  // trips by day, the road between two places, the launch site
  found: lnRule(2, 4, 6, 4, 0.8), empty: lnRule(2, 3, 10, 7, 0.6), gotkey: lnRule(1, 6, 0, 4), part: lnRule(2, 8, 0, 12), machine: lnRule(1, 8, 0, 15), finished: lnRule(1, 4, 8, 10, 0.8), dropped: lnRule(1, 7, 0, 10), gohome: lnRule(1, 8, 0, 30), charge: lnRule(1, 9, 0, 6), blown: lnRule(1, 6, 0, 8), raiders: lnRule(2, 8, 0, 60), more: lnRule(1, 7, 0, 20), mortar: lnRule(1, 8, 0, 35, 0.9), raidersrun: lnRule(1, 6, 0, 30), cage: lnRule(1, 6, 0, 600), helis: lnRule(1, 8, 0, 600),
  roadgo: lnRule(2, 4, 0, 30), roadfind: lnRule(2, 3, 0, 14, 0.75), roadraid: lnRule(2, 8, 0, 30), roadman: lnRule(1, 6, 0, 20), roadcamp: lnRule(2, 5, 0, 60),
  golift: lnRule(1, 9, 0, 25), inlift: lnRule(1, 8, 30, 6, 0.8), rocketsafe: lnRule(1, 7, 0, 60),
};
export const LN_NOW = 9;   // from here on it cannot wait until the others have finished their sentence
const LN_PAUSE = 0.7, LN_AT_ONCE = 2, LN_SURE = 8;   // so long nobody goes on after their own line (s), so many speak at the same time, from this priority on nobody waits
const LN_SMALL = 5, LN_BREATH = 2.5, LN_TIRED = 0.88, LN_ORDERS = /^(o[a-z]+|yes[a-z]*)$/;   // small talk (below this priority) waits until nobody has spoken for so long (s), and every time it was said it gets a little rarer, down to a third. Orders and their answers get rarer too, down to a half
export interface LineOut { id: LineId; v: number; who: number; sides?: number[] }   // this goes over the line to the friends: who = id of the person, sides = 0 to 7 as in the director
export const lineIn = (v: any): LineOut | null => v && Object.hasOwn(LN_RULES, v.id) && Number.isInteger(v.v) && v.v >= 1 && v.v <= LN_RULES[v.id as LineId].n && Number.isInteger(v.who) ? { id: v.id, v: v.v, who: v.who, ...(Array.isArray(v.sides) ? { sides: v.sides.filter(Number.isInteger).slice(0, 2) } : {}) } : null;   // what comes over the line is looked at first

// three women, three men, and everybody a little higher or lower. Which bodies are women stands in models/people.mjs. The bodies person_ are taken in the order a, b, d, e
const LN_WOMEN = ['mechanic', 'scout', 'medic'];
/** Is it a woman that one sees there? The voice and the name follow the body. */
export const isWoman = (p: Pick<Person, 'kit' | 'role' | 'look'>): boolean => p.kit ? p.kit === 'pilot' : p.role && p.role !== 'none' ? LN_WOMEN.includes(p.role) : !(p.look & 1);
export const lineVoice = (p: Person): { voice: string; rate: number } => { const n = Math.floor(p.look / 8); return { voice: (isWoman(p) ? 'w' : 'm') + (n % 3 + 1), rate: 0.96 + (n % 5) * 0.02 }; };
/** The files of a line, for whoever has no rules to ask: the people on the map between two places. v counts on for ever. */
export const lnFiles = (id: LineId, v: number, p: Person): string[] => ['say_' + lineVoice(p).voice + '_' + id + '_' + (v % LN_RULES[id].n + 1)];
// north = 4 in the director, the files begin with north and go round to the right
const lnSide = (s: number): number => [5, 4, 3, 2, 1, 8, 7, 6][((s % 8) + 8) % 8];

/** Which line fits to what the rules of a trip report (QsEvent in quests.ts). key = what stands there, kind = what kind of work it was, starts = a machine begins to run with it. me = whoever did it says it, otherwise the nearest. */
export function lineTrip(key: string, kind: string, loot: boolean, starts: boolean): { id: LineId; me: boolean } | null {
  if (key === 'cage') return null;   // people come out of it, that is no work
  const id: LineId | null = kind === 'box' ? 'gotkey' : kind === 'use' ? starts ? 'machine' : 'finished' : kind === 'run' || kind === 'hold' ? 'finished' : kind === 'blow' ? 'blown' : kind === 'race' ? 'rocketsafe' : kind ? null
    : key.startsWith('box') ? loot ? 'found' : 'empty' : key.startsWith('take') ? 'part' : key.startsWith('drop') ? 'dropped' : key.startsWith('fuse') ? 'charge' : key.startsWith('home') ? 'finished' : null;
  return id && { id, me: kind === 'box' || kind === 'use' || kind === 'hold' || !kind && /^(box|take|fuse)/.test(key) };
}

// what raiders shout among themselves: how many versions, how long until the next one of them says it (s), how often
export type RaidLine = 'see' | 'push' | 'load' | 'lost' | 'back' | 'run' | 'bomb';
export const LN_RAID: Record<RaidLine, [n: number, all: number, often: number]> = { see: [3, 12, 1], push: [2, 18, 0.5], load: [2, 25, 0.35], lost: [2, 15, 0.6], back: [1, 5, 1], run: [2, 5, 1], bomb: [1, 5, 1] };
/** Raiders among themselves: what one of them calls now, or null when it is better to keep quiet. Never two at once, except when it matters. */
export function createShouts(now: () => number, rnd: () => number): (id: number, what: RaidLine) => { id: number; what: RaidLine; v: number } | null {
  const last = new Map<RaidLine, { t: number; v: number }>(); let any = -9; return (id, what) => { const [n, all, often] = LN_RAID[what], t = now(), was = last.get(what); if (t - any < (often < 1 ? 3 : 1.2) || was && t - was.t < all || often < 1 && rnd() > often) return null; let v = 1 + Math.floor(rnd() * n); if (n > 1 && was && v === was.v) v = v % n + 1; last.set(what, { t, v }); any = t; return { id, what, v }; };
}
export const raidVoice = (id: number): { voice: string; rate: number } => ({ voice: 'r' + (id % 2 + 1), rate: 0.94 + (id * 7 % 5) * 0.03 });

// play: starts these files one after the other as the voice of this person, cuts what they were saying, and says how long it takes (s)
export function createLines(D: { now: () => number; rnd: () => number; play: (files: string[], p: Person, rate: number) => number }) {
  const lastAll = new Map<string, number>(), lastOwn = new Map<string, number>(), lastV = new Map<string, number>(), times = new Map<string, number>(), speaks = new Map<number, { till: number; prio: number }>(), queue: { at: number; go: () => void }[] = []; let begun = -9, still = -9;
  const worn = (id: LineId, small: boolean): number => { const n = times.get(id) ?? 0; return small ? Math.max(0.35, LN_TIRED ** n) : LN_ORDERS.test(id) ? Math.max(0.5, 0.97 ** n) : 1; };   // what was said often tonight is said less often
  const quiet = (p: Person, prio: number, t: number): boolean => { const s = speaks.get(p.id); return !s || t >= s.till + LN_PAUSE || prio > s.prio && (prio >= LN_SURE || t >= s.till); };   // what matters cuts what does not
  const begin = (o: LineOut, p: Person): number => { const t = D.now(), q = lineVoice(p), files = ['say_' + q.voice + '_' + o.id + '_' + o.v, ...(o.sides || []).slice(0, 2).map(s => 'say_' + q.voice + '_side_' + lnSide(s))], sec = D.play(files, p, q.rate) || 0; speaks.set(p.id, { till: t + sec, prio: LN_RULES[o.id].prio }); lastAll.set(o.id, t); lastOwn.set(p.id + o.id, t); lastV.set(o.id, o.v); times.set(o.id, (times.get(o.id) ?? 0) + 1); begun = t; still = Math.max(still, t + sec); return sec; };
  // may this person say it now? Then they do, and what comes back goes to the friends
  const say = (id: LineId, p: Person, sides?: number[]): LineOut | null => {
    const r = LN_RULES[id], t = D.now(); if (!r || t - (lastAll.get(id) ?? -1e9) < r.all || t - (lastOwn.get(p.id + id) ?? -1e9) < r.own || !quiet(p, r.prio, t)) return null; const small = r.prio < LN_SMALL; if (small && t < still + LN_BREATH) return null;
    if (r.prio < LN_SURE) { let n = 0; for (const s of speaks.values()) if (s.till > t) n++; if (n >= LN_AT_ONCE) return null; } const often = r.often * worn(id, small); if (often < 1 && D.rnd() > often) { lastOwn.set(p.id + id, t - r.own * 0.5); return null; }
    let v = 1 + Math.floor(D.rnd() * r.n); if (r.n > 1 && v === lastV.get(id)) v = v % r.n + 1; const o: LineOut = sides && sides.length ? { id, v, who: p.id, sides } : { id, v, who: p.id }; begin(o, p); return o;
  };
  return {
    say,
    // a friend's computer has decided it: play it, unless this person is saying something more important here
    take(o: LineOut, p: Person): void { const r = LN_RULES[o.id], s = speaks.get(p.id); if (!r || !(o.v >= 1 && o.v <= r.n) || s && s.till > D.now() && s.prio > r.prio) return; begin(o, p); },
    later(sec: number, go: () => void): void { if (queue.length < 8) queue.push({ at: D.now() + sec, go }); },
    tick(): void { const t = D.now(); for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= t) queue.splice(i, 1)[0].go(); },
    get fresh(): boolean { return D.now() - begun < 0.25; },   // somebody has just begun to speak: the click of the radio is not needed
    busy(who: number): boolean { const s = speaks.get(who); return !!s && D.now() < s.till + LN_PAUSE; },
    get talking(): boolean { return D.now() < still; },   // somebody of us is in the middle of a sentence
    clear(): void { queue.length = 0; speaks.clear(); still = -9; },
  };
}
export type Lines = ReturnType<typeof createLines>;
