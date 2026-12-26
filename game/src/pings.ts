// Pings and orders: what a player can point at and what it is called. Words and icons stand only here, night.ts does the work, ui.ts draws it
// the wheel, clockwise from the top. For every order the word and the icon
export const WHEEL = ['go', 'hit', 'mend', 'posts', 'hold', 'follow'] as const;
export type WheelOrder = typeof WHEEL[number];
export const WHEEL_LOOK: Record<WheelOrder, [string, string]> = { go: ['Go here', 'pin'], hit: ['Shoot there', 'aim'], mend: ['Repair', 'carpenter'], posts: ['To the posts', 'hq'], hold: ['Stay here', 'shield'], follow: ['Follow me', 'person'] };
// what lies under the cross. foe = a special one, crowd = the common ones, jam = a gun full of tar, mend = something damaged, raise = something that fell, up = a tower or roof one can stand on, flag = a marker, place = just there
export type PingKind = 'foe' | 'crowd' | 'raider' | 'down' | 'jam' | 'guard' | 'mend' | 'raise' | 'up' | 'flag' | 'place';
// id = of the infected, the raider, the person, the building or the marker. y = where the tip of the pin is. twice = tapped twice: danger there
export interface Aimed { kind: PingKind; id: number; x: number; y: number; z: number; twice?: boolean }
// the word at the pin and its icon. Without a word night.ts says who or what it is
export const PING_LOOK: Record<PingKind, [string, string]> = { foe: ['', 'warn'], crowd: ['Infected', 'skull'], raider: ['Raider', 'aim'], down: ['', 'medic'], jam: ['Gun jammed', 'turret'], guard: ['', 'person'], mend: ['', 'carpenter'], raise: ['', 'carpenter'], up: ['', 'arrow'], flag: ['Marker', 'pin'], place: ['', 'pin'] };
export const pingFoe = (k: PingKind): boolean => k === 'foe' || k === 'crowd' || k === 'raider';
export const PING_HOLD = 0.22, PING_SLOW = 0.5, PING_CONE = 0.045, PING_STAY = 7, PING_TWICE = 0.36;   // seconds until the wheel opens, until when letting go without a choice is still a tap, how far beside the cross something still counts (radians), seconds a pin stays, seconds between two taps that belong together
