// People made of bones: picks a body for every person and plays its clips, by day and by night.
import type { ClipInfo, ModelPack, Renderer } from './render.ts';
import type { Person } from './types.ts';

export interface Puppet { id: number; look: number; clips: Record<string, ClipInfo>; bones: string[]; clip: string; c: ClipInfo; t: number; rowB: number; blend: number; rate: number; hide: number; again: number; held: string | null }
const PUPPET_ALT: Record<string, string[]> = { idle2: ['idle'], run: ['walk'], walkSack: ['walk'], aim: ['idle'], aimWalk: ['walk', 'aim'], aimDown: ['aim', 'idle'], shoot: ['aim'], reload: ['aim', 'idle'], melee: ['push', 'attack', 'aim'], hurt: ['stagger', 'idle'], down: ['sit', 'crawl', 'dieBack', 'idle'], fallDown: ['dieBack', 'down'], revive: ['sit', 'idle'], getUp: ['idle'], pinned: ['down', 'dieBack'], die: ['dieBack', 'idle'], hammer: ['attack', 'idle'], dig: ['hammer', 'attack', 'idle'], sit: ['idle'], sitTalk: ['sit', 'idle'], wave: ['idle'], carryBox: ['walk'], warm: ['idle'] };
const PROPS_IN_HAND = ['gun', 'hammer', 'spade', 'sack'];
const findClip = (clips: Record<string, ClipInfo>, name: string, depth = 0): ClipInfo | null => clips[name] || (depth < 6 ? (PUPPET_ALT[name] || ['idle']).map(a => a === name ? null : findClip(clips, a, depth + 1)).find(Boolean) || null : null);
export function makePuppet(pack: ModelPack, R: Pick<Renderer, 'charId'>, look: number): Puppet {
  const names = Object.keys(pack.chars), own = names.filter(n => n.startsWith('person_')), list = own.length ? own : names, name = list[look % list.length], m = pack.chars[name], c = findClip(m.clips, 'idle') || Object.values(m.clips)[0];
  return { id: R.charId[name], look: m.looks[0] + Math.floor(look / list.length) % m.looks[1], clips: m.clips, bones: m.bones, clip: 'idle', c, t: (look * 0.37) % c.dur, rowB: 0, blend: 0, rate: 1, hide: 0, again: 0, held: null };
}
// what is in the hands: nothing, 'gun', 'hammer', 'spade' or 'sack'
export function hold(p: Puppet, what: string | null): void { p.held = what; let m = 0; for (const h of PROPS_IN_HAND) if (h !== what) { const k = p.bones.indexOf(h); if (k >= 0) m |= 1 << k; } p.hide = m; }
export const puppetRow = (p: Puppet): number => { const u = p.t / p.c.dur; return p.c.row + (p.c.loop ? u - Math.floor(u) : u < 1 ? u : 1) * p.c.n; };
export function play(p: Puppet, clip: string, restart = false): void { if (p.clip === clip && !restart) return; if (restart) p.again ^= 1; p.rowB = puppetRow(p); p.blend = 1; p.clip = clip; p.c = findClip(p.clips, clip) || p.c; p.t = 0; }
export const ended = (p: Puppet): boolean => !p.c.loop && p.t >= p.c.dur;
export function advance(p: Puppet, dt: number): void { p.t += dt * p.rate; if (p.blend > 0) p.blend = Math.max(0, p.blend - dt * 7); }
export const drawPuppet = (R: Pick<Renderer, 'char'>, p: Puppet, x: number, y: number, z: number, sin: number, cos: number, flash = 0, fade = 1): void => R.char(p.id, x, y, z, 1, sin, cos, 0, 0, puppetRow(p), p.rowB, p.blend, p.look, p.hide, flash, 0, fade);
export const personPuppet = (pack: ModelPack, R: Pick<Renderer, 'charId'>, p: Person): Puppet => makePuppet(pack, R, p.look);
