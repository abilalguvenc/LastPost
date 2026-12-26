// Cheats, written into the chat (T): /win and the others. Only the computer that runs the game takes them, and the friends read which one it was.
// A game in which one was used gives no achievements any more, see honour() in main.ts. What /win, /god, /heal and /ammo do at night stands in night.ts.
import type { GameState, ResId } from './types.ts';
import { LAST_NIGHT } from './data.ts';
import { pastPost, toPort } from './story.ts';
import { SHIP_PARTS, shipDone } from './ship.ts';
import { rocketReady, toLaunch } from './launch.ts';

export const CHEAT_LIST: [string, string][] = [
  ['/win', 'Wins the night, the fight or the trip.'], ['/god', 'Nobody gets hurt. Once more turns it off.'], ['/heal', 'Everybody is healthy.'], ['/ammo', 'Full ammunition, bombs and first aid.'],
  ['/goods', 'Full stores.'], ['/day 10', 'Jump to day 10, or any day before it.'], ['/port', 'Jump to the port.'], ['/ship', 'Jump to the port, with the ship ready.'],
  ['/launch', 'Jump to Cape Vesta, act three.'], ['/rocket', 'Jump to Cape Vesta, with the rocket ready.'],
];
// what everybody has in their bag after /ammo, and the stores after /goods
export const CHEAT_BAG = { shell: 200, light: 600, heavy: 400, molotov: 9, clock: 9, medkit: 9 }, CHEAT_STOCK = 300;

/** What the game lends to a cheat. games = the running game, and while a trip is on also the one that waits at home. when null = a film or a fade, not now. */
export interface CheatDeps {
  games: GameState[]; when: 'day' | 'report' | 'night' | null; players: number;
  night: { win(): string | null; heal(): void; load(): void } | null;
  say(text: string, bad?: boolean, name?: string): void;   // name = in colour before the text
  go(how: (s: GameState) => void, then?: (s: GameState) => void): void;   // darkens the picture, changes the game and opens the day again
}
/** Does what the line says. True = one was used. */
export function cheat(line: string, D: CheatDeps): boolean {
  const [word = '', arg = ''] = line.slice(1).trim().toLowerCase().split(/\s+/), s = D.games[0], no = (text: string): boolean => { D.say(text, true); return false; };
  if (!word || word === 'help' || word === 'cheats') { for (const [k, v] of CHEAT_LIST) D.say(v, false, k); D.say('A game with cheats gives no achievements.'); return false; }
  if (!CHEAT_LIST.some(([k]) => k.split(' ')[0] === '/' + word)) return no('There is no /' + word + '. Write /help to see all cheats.');
  if (!s) return no('Start a game first.'); if (!D.when) return no('Not now. Try it again in a moment.');
  const used = (): { god: boolean } => { const c = s.cheats ?? { god: false }; for (const g of D.games) g.cheats = c; return c; }, heal = (): void => { for (const g of D.games) for (const p of [...g.people, ...g.visitors]) p.hp = p.maxHp; D.night?.heal(); };
  if (word === 'win') { const t = D.night ? D.night.win() : null; if (!t) return no('There is nothing to win right now. It works at night, in a fight and on a trip.'); used(); D.say(t); return true; }
  if (word === 'god') { const c = used(); c.god = !c.god; if (c.god) heal(); D.say(c.god ? 'Nobody gets hurt from now on, and the post holds. Write /god again to end it.' : 'Everybody can get hurt again.'); return true; }
  if (word === 'heal') { used(); heal(); D.say('Everybody is healthy.'); return true; }
  if (word === 'ammo') { used(); if (D.night) D.night.load(); else { const n = Math.max(1, D.players), B = CHEAT_BAG; for (const a of ['shell', 'light', 'heavy'] as const) s.ammo[a] = Math.max(s.ammo[a], B[a] * n); for (const b of ['molotov', 'clock', 'medkit'] as const) s[b] = Math.max(s[b], B[b] * n); } D.say('The bags are full.'); return true; }
  if (word === 'goods') { used(); for (const g of D.games) for (const r of Object.keys(g.stock) as ResId[]) g.stock[r] = Math.max(g.stock[r], CHEAT_STOCK); D.say('The stores are full.'); return true; }
  // the rest moves the game to another day or place, and that needs an open day
  if (D.when === 'night') return no('That works by day only. /win ends the night.'); if (D.when === 'report') return no('Close the report first.');
  if (word === 'day') { const n = Number(arg); if (pastPost(s)) return no('The first ten days are behind us. Write ' + (s.story!.act === 3 ? '/rocket.' : '/port, /ship or /launch.')); if (!arg || !Number.isInteger(n) || n < 1 || n > LAST_NIGHT) return no('Write a day from 1 to ' + LAST_NIGHT + ', for example /day ' + LAST_NIGHT + '.'); used(); s.day = n; D.say('It is day ' + n + '.'); return true; }
  const cape = s.story?.act === 3, fly = (g: GameState): void => { rocketReady(g); D.say('The rocket is ready. Press Launch on its sheet.'); };
  if (word === 'launch') { if (cape) return no('We are at Cape Vesta already.'); used(); D.say('On to Cape Vesta.'); D.go(toLaunch); return true; }
  if (word === 'rocket') { if (cape && shipDone(s)) return no('The rocket is ready already.'); used(); if (cape) fly(s); else { D.say('On to Cape Vesta.'); D.go(toLaunch, fly); } return true; }
  if (cape) return no('The port is far behind us. Write /rocket.');
  const there = pastPost(s) && s.story!.map === 'port', ready = (g: GameState): void => { const h = g.story!.ship; h.parts = [...SHIP_PARTS]; h.work = h.need; D.say('The ship is ready. She sails after the next night.'); };
  if (word === 'port') { if (there) return no('We are at the port already.'); used(); D.say('On to the port.'); D.go(toPort); return true; }
  if (there && shipDone(s)) return no('The ship is ready already.'); used(); if (there) ready(s); else { D.say('On to the port.'); D.go(toPort, ready); } return true;
}
