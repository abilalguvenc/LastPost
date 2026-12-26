// People made of bones: picks a body for every person and plays its clips, by day and by night.
import type { ClipInfo, ModelPack, Renderer } from './render.ts';
import type { Person } from './types.ts';

export interface Puppet { id: number; look: number; clips: Record<string, ClipInfo>; bones: string[]; clip: string; c: ClipInfo; t: number; rowB: number; blend: number; rate: number; hide: number; again: number; held: string | null; fade: number }
const PUPPET_ALT: Record<string, string[]> = { idle2: ['idle'], run: ['walk'], walkSack: ['walk'], aim: ['idle'], aimWalk: ['walk', 'aim'], aimDown: ['aim', 'idle'], shoot: ['aim'], reload: ['aim', 'idle'], melee: ['push', 'attack', 'aim'], hurt: ['stagger', 'idle'], down: ['sit', 'crawl', 'dieBack', 'idle'], fallDown: ['dieBack', 'down'], revive: ['sit', 'idle'], getUp: ['idle'], pinned: ['down', 'dieBack'], die: ['dieBack', 'down', 'idle'], dieBack: ['die'], dieFront: ['die'], crouch: ['revive'], crouchWalk: ['walk'], crouchAim: ['crouch', 'aim'], hammer: ['attack', 'idle'], dig: ['hammer', 'attack', 'idle'], sit: ['idle'], sitTalk: ['sit', 'idle'], wave: ['idle'], carryBox: ['walk'], warm: ['idle'] };
const PROPS_IN_HAND = ['gun', 'hammer', 'spade', 'sack', 'shotgun', 'smg', 'pistol', 'molotov', 'clock', 'medkit'];
// a mask of the things in the hands that are not drawn. Empty hands hide them all, also from the first moment on
const hideAllBut = (bones: string[], what: string | null): number => { let m = 0; for (const h of PROPS_IN_HAND) if (h !== what) { const k = bones.indexOf(h); if (k >= 0) m |= 1 << k; } return m; };
const GAITS = ['walk', 'run', 'aimWalk', 'walkSack'];
const findClip = (clips: Record<string, ClipInfo>, name: string, depth = 0): ClipInfo | null => clips[name] || (depth < 6 ? (PUPPET_ALT[name] || ['idle']).map(a => a === name ? null : findClip(clips, a, depth + 1)).find(Boolean) || null : null);
// one of the bodies whose name starts with kind, chosen by look. What is left of look chooses the colours. Without such a body it is one of person_, and without those any
export function makePuppet(pack: ModelPack, R: Pick<Renderer, 'charId'>, look: number, kind = 'person_'): Puppet {
  const names = Object.keys(pack.chars), of = (k: string): string[] => names.filter(n => n.startsWith(k)), own = of(kind), folk = own.length ? own : of('person_'), list = folk.length ? folk : names, name = list[look % list.length], m = pack.chars[name], c = findClip(m.clips, 'idle') || Object.values(m.clips)[0];
  return { id: R.charId[name], look: m.looks[0] + Math.floor(look / list.length) % m.looks[1], clips: m.clips, bones: m.bones, clip: 'idle', c, t: (look * 0.37) % c.dur, rowB: 0, blend: 0, rate: 1, hide: hideAllBut(m.bones, null), again: 0, held: null, fade: 7 };
}
// a pistol is held with both hands in front, everything else at the shoulder
const clipOf = (p: Puppet, clip: string): ClipInfo => (p.held === 'pistol' && p.clips[clip + '_p']) || findClip(p.clips, clip) || p.c;
// what is in the hands: nothing, a weapon, a bomb, 'medkit', 'hammer', 'spade' or 'sack'. The bone of the army rifle is called 'gun'
export function hold(p: Puppet, what: string | null): void { if (what === p.held) return; p.held = what; if (what === 'rifle') what = 'gun'; const c = clipOf(p, p.clip); if (c !== p.c) { p.rowB = puppetRow(p); p.blend = 1; p.fade = 7; p.t = p.t / p.c.dur * c.dur; p.c = c; } p.hide = hideAllBut(p.bones, what); }
export const puppetRow = (p: Puppet): number => { const u = p.t / p.c.dur; return p.c.row + (p.c.loop ? u - Math.floor(u) : u < 1 ? u : 1) * p.c.n; };
export function play(p: Puppet, clip: string, restart = false): void { if (p.clip === clip && !restart) return; if (restart) p.again ^= 1; p.rowB = puppetRow(p); p.blend = 1; const c = clipOf(p, clip), on = GAITS.includes(clip) && GAITS.includes(p.clip), u = p.t / p.c.dur; p.fade = on ? 4 : 7; p.clip = clip; p.t = on ? (u - Math.floor(u)) * c.dur : 0; p.c = c; }   // from walking to running the feet go on where they are
export const ended = (p: Puppet): boolean => !p.c.loop && p.t >= p.c.dur;
export function advance(p: Puppet, dt: number): void { p.t += dt * p.rate; if (p.blend > 0) p.blend = Math.max(0, p.blend - dt * p.fade); }
export const drawPuppet = (R: Pick<Renderer, 'char'>, p: Puppet, x: number, y: number, z: number, sin: number, cos: number, flash = 0, fade = 1): void => R.char(p.id, x, y, z, 1, sin, cos, 0, 0, puppetRow(p), p.rowB, p.blend, p.look, p.hide, flash, 0, fade);
// clothes tell the trade: the crew of the helicopter has its own (kit), everybody else those of the role, and who has no role wears what is there
export function personPuppet(pack: ModelPack, R: Pick<Renderer, 'charId'>, p: Person): Puppet { const kit = (p as { kit?: string }).kit, body = kit && pack.chars['squad_' + kit] ? 'squad_' + kit : p.role && p.role !== 'none' && pack.chars['role_' + p.role] ? 'role_' + p.role : 'person_'; return makePuppet(pack, R, p.look, body); }
// people who come to take what is ours
export const raiderPuppet = (pack: ModelPack, R: Pick<Renderer, 'charId'>, look: number): Puppet => makePuppet(pack, R, look, 'raider_');
