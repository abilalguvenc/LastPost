// Open lobbies. games.bilalguvenc.com lists who waits for players, and the codes that friends send each other by hand travel through it by themselves. The game itself still goes straight from one computer to the other.
// Only the game on a website asks for it. The file on your own disk stays alone, and without an answer everything works as before.
import type { GameState, NightResult } from './types.ts';

export interface LobbyLine { name: string; send(t: string): Promise<unknown>; receive(ms?: number): Promise<string> }   // carries texts to one other player until the direct line is there
export interface LobbyNews { players: number; state: 'waiting' | 'playing'; detail: string }
export interface LobbyRoom { code: string; link: string; lobby?: { visibility: string }; line: LobbyLine; on(what: 'guest' | 'closed' | 'update', f: (x: any) => void): unknown; update(n: Partial<LobbyNews> & { visibility?: 'public' | 'friends' }): Promise<unknown>; close(): void; handOver?(): string }   // handOver = gives the lobby to another player, with the key it returns. A browser can still have the SDK from before there was one
export interface LobbyEntry { code: string; host: { name: string }; detail: string; state: string; version: string; players: number; max_players: number; friend: boolean; mine: boolean }
export interface LobbyHub {
  online: boolean; player: { name: string; signedIn: boolean; id?: string | null; username?: string | null; owner?: boolean }; joinCode: string | null;   // joinCode = somebody came here with an invitation or from the list
  lobbies(): Promise<LobbyEntry[]>; overlay?(): boolean; hasOverlay?: boolean; on(what: 'player' | 'overlay' | 'join' | 'mute', f: (x: any) => void): unknown;   // overlay = friends and lobbies over the game, Shift and Tab open it too. A browser can still have the SDK from before there was one
  host(o: { visibility: 'public' | 'friends'; maxPlayers: number; title: string; name?: string; detail: string; state: string; signalOnly: true }): Promise<LobbyRoom>; join(code: string, o: { signalOnly: true; name?: string }): Promise<LobbyRoom>; canQuit?: boolean; quit?(): void;   // only in the Windows app: closes the window of the game
  takeOver?(key: string, o: { signalOnly: true; name?: string }): Promise<LobbyRoom>; unlock(key: string): Promise<boolean>; inLobby?(code: string | null): void; mute?(on: boolean): void;   // inLobby = a guest is in this lobby, so the website can show it
  easyqa?: { numbers(): Promise<any>; allow(code: string): Promise<any> } | null;   // only for the account that made this game (player.owner), see feedback.ts. Both are a help for the screen and prove nothing
}

const LOBBY_HOME = 'https://games.bilalguvenc.com';
export const findLobbies = (version: string): Promise<LobbyHub | null> => new Promise(done => {
  if (!/^https?:$/.test(location.protocol)) { done(null); return; }
  const s = document.createElement('script'); s.src = LOBBY_HOME + '/sdk/v1.js'; s.onerror = () => done(null);
  s.onload = () => { (window as any).GamesSDK.init({ game: 'last-post', version }).then((h: LobbyHub) => done(h.online ? h : null), () => done(null)); }; document.head.append(s);
});

// What a night was worth. The names are the ones in the list on the website. s = the post after the night, lived = somebody saw the sunrise
export const medalsFor = (lived: boolean, s: GameState, n: NightResult, together: boolean, last: number): string[] => {
  const l: string[] = [], give = (key: string, yes: boolean): void => { if (yes) l.push(key); };
  give('sharp-eye', n.headshots >= 40); give('one-hundred', n.yourKills >= 100); give('a-thousand-less', s.total.kills >= 1000); if (!lived) return l;
  give('first-light', true); give('halfway', n.night >= 5); give('ten-nights', n.night >= last); give('not-alone', together); give('open-gate', n.strangers.length > 0);
  give('nobody-lost', n.night >= 3 && !n.dead.length); give('not-one-plank', n.night >= 3 && !n.wallsLost); give('full-house', s.people.length >= 10); give('last-one', s.people.length === 1); return l;
};
