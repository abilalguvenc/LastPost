// Everything the parts of the game share. Plain data only, so a day can be saved, tested and later sent to a second player.
export type ResId = 'wood' | 'scrap' | 'food' | 'chem' | 'parts';
export type Stock = Record<ResId, number>;
export type Cost = Partial<Stock>;
export type Difficulty = 'easy' | 'normal' | 'hard';
export type JobId = 'rest' | 'farm' | 'craft' | 'repair' | 'trip' | 'ship';           // what somebody does right now. The rules decide it. ship = works on the ship in the port, see story.ts
export type TaskId = 'auto' | 'rest' | 'farm' | 'craft' | 'repair' | 'scout';          // what the player told them. auto = finds work alone and rests when there is none. scout = belongs to the scout team, works like auto between trips
export type RoleId = 'soldier' | 'farmer' | 'mechanic' | 'carpenter' | 'scout' | 'medic' | 'none';
export type TraitId = 'tough' | 'hungry' | 'sharp' | 'lucky' | 'quick' | 'gloomy' | 'cheerful' | 'plain';
export type WeaponId = 'pistol' | 'shotgun' | 'smg' | 'rifle';
export type AmmoId = 'shell' | 'light' | 'heavy';
export type UpgradeId = 'mags' | 'barrel' | 'stock' | 'vest';
export type PlaceId = 'store' | 'timber' | 'garage' | 'hillfarm' | 'chemist' | 'police' | 'school' | 'hospital' | 'army';
export type StructKind = 'hq' | 'wall' | 'steel' | 'gate' | 'spikes' | 'wire' | 'drum' | 'tower' | 'turret' | 'lamp' | 'gen' | 'farm' | 'bunk' | 'shop' | 'clinic' | 'mast' | 'armoury';
export type RecipeId = AmmoId | 'molotov' | 'clock' | 'medkit' | 'smg' | 'rifle' | UpgradeId | 'arms1' | 'arms2' | 'arms3';
export type Gifts = Record<'molotov' | 'clock' | 'medkit', number>;                    // what is made for nothing every evening
export interface ArmPlan { auto: boolean; want: Record<AmmoId, number> }               // want = crates a night of every kind. auto = the armoury shares them out by the guns there are
export interface ScoutPlan { auto: boolean; limit: 1 | 2 | 3 | 4 | 5; want: ResId | 'need' }   // auto = the team goes out by itself, never to a place more dangerous than limit. want = what they look for, need = what is short
export type InfectedKind = 'common' | 'crier' | 'vaulter' | 'gasser' | 'wrecker' | 'rammer' | 'spitter' | 'clogger';

export interface Person {
  id: number; name: string; role: RoleId; trait: TraitId;
  hp: number; maxHp: number;   // below 35 they cannot fight or travel
  mood: number;                // 0 to 100, below 20 they may leave
  job: JobId;
  task?: TaskId;               // missing = auto
  look: number;                // 0 to 999, picks the body and the clothes
  kit?: 'engineer' | 'pilot' | 'trooper';   // came with the helicopters: other clothes, see puppet.ts
  kills: number; nights: number;
}
export interface Trip { id: number; place: PlaceId; people: number[]; left: number; back: number }   // hours of the day
export interface Struct { id: number; kind: StructKind; x: number; y: number; rot: 0 | 1 | 2 | 3; hp: number; lvl?: 1 | 2 | 3 }   // x, y = lowest corner in metres, lvl = how far it was improved, missing = 1. See LEVELS
export interface QueueItem { recipe: RecipeId; work: number }   // work still to do, in person-hours
export interface LogLine { day: number; hour: number; kind: 'info' | 'good' | 'bad'; text: string }

export interface GameState {
  version: 1; seed: number; difficulty: Difficulty;                 // seed = the dice, it changes with every roll
  town?: number;                                                    // the number the town is built from, always the same in one game
  phase: 'day' | 'night'; day: number;
  hour: number;                // 7.0 to 19.0 by day
  stock: Stock;
  ammo: Record<AmmoId, number>;
  molotov: number; clock: number; medkit: number;
  weapons: WeaponId[]; upgrades: UpgradeId[]; arms: 0 | 1 | 2 | 3;   // arms = how well the guards are armed
  people: Person[]; you: number;                                    // you = id of the person the player controls at night
  mates?: { no: number; id: number; name: string }[];               // the other players: number (0 = the host), the person they control at night, how they call themselves. Empty or missing = playing alone. On every computer you is the one in front of the screen
  arm?: ArmPlan; scouts?: ScoutPlan; // what runs by itself. Missing in old saves, load() and begin() fill them in
  lost?: Struct[];                                                  // what the night broke. It goes up again by itself when somebody is free and there is material. hp does not count
  cleared?: string[];                                               // keys of DECO in data.ts: what was taken down of the things that only stand around. A new place starts with none
  gate?: boolean;                                                   // true = strangers are let in by themselves as long as a bed is free
  fallen: { name: string; day: number; how: string }[];
  trips: Trip[]; places: Record<PlaceId, number>;                   // how much is left there, 0 to 1
  visitors: Person[];                                               // strangers waiting at the gate
  queue: QueueItem[];
  structs: Struct[]; nextId: number;
  log: LogLine[];
  total: { kills: number; found: number; built: number };
  story?: StoryState;                                               // missing = act 1, the ten nights at Post 7
  shown?: string[];                                                 // tips that come only once in a game and were there already
  cheats?: { god: boolean };                                        // missing = nobody used a cheat in this game. Otherwise it gives no achievements. god = nobody gets hurt
}

// ---------- the story ----------
// Act 1 are the ten nights at Post 7. At the end of the last one the helicopters come. Act 2 is the way to the port, see story.ts for the rules
export type StopId = 'checkpoint' | 'farm' | 'bridge' | 'railyard' | 'village' | 'port' | 'launch';   // where a night can be spent
export type HallId = 'road' | 'machines' | 'depot' | 'coldstore' | 'warehouse' | 'camp' | 'bay';   // where something happens by day. camp = the raiders' own, bay = the hall where rockets are put together
export type MapId = StopId | HallId;
export type PartId = 'shaft' | 'pump' | 'radio';                                           // what the ship needs
export type RocketPartId = 'guidance' | 'oxygen' | 'fuel';                                 // what the rocket needs: two trips, and fuel out of our own chemicals
export type StoryRank = 1 | 2 | 3 | 4 | 5;
export interface RouteOption { to: StopId; name: string; km: number; hours: number; infected: StoryRank; raiders: StoryRank; supplies: StoryRank; text: string; over?: 'k3' | 'k4' }   // one way to the next stop. hours = how much of the day the drive takes
// something played by day, in first person. clear = drive the raiders off the checkpoint, ambush = raiders on the road, part = fetch a part out of a hall. team = who goes, the players first
export interface MissionPlan { kind: 'clear' | 'ambush' | 'part' | 'raid'; map: MapId; seed: number; hour: number; team: number[]; raiders: number; level: number; part?: PartId | RocketPartId; title: string; goal: string }
// act three. go = the players have pressed Launch: the next night is the last one
export interface RocketState { work: number; need: number; parts: RocketPartId[]; helpers: number[]; engineer: number; go: boolean }
export interface ShipState { work: number; need: number; parts: PartId[]; helpers: number[]; engineer: number }   // work done and needed, in hours of the engineer. helpers = who lends a hand, three at most. engineer = id of the one who can do it
// a day on the road. at and len = metres on the map (roads.ts), end = the hour at which they arrive, rest = the hour up to which the rest on the trucks has healed people
export type RoadKind = 'find' | 'ambush' | 'stranger' | 'camp';   // camp = the raiders' own camp lies across the road, once in every game
export interface RoadEvent { at: number; kind: RoadKind; text: string; loot?: Partial<Record<ResId, number>>; done: boolean; took?: boolean }   // took = whoever waved there sits on the truck now
export interface DriveState { from: StopId; to: StopId; over: 'k3' | 'k4' | null; name: string; len: number; km: number; at: number; rest: number; end: number; infected: StoryRank; raiders: StoryRank; supplies: StoryRank; events: RoadEvent[] }
export interface StoryState {
  act: 1 | 2 | 3;
  next: 'flight' | 'mission' | 'route' | 'drive' | 'sail' | 'landing' | 'liftoff' | null;   // what has to be shown or played before the day goes on
  map: StopId | null; seed: number;                       // where we are, null = Post 7, and the number this place is built from
  leg: number; portDay: number;                           // stops behind us, and the day we reached the port, 0 = not yet
  level: number;                                          // how hard the next night is, counted like the nights of act 1
  routes: RouteOption[]; mission: MissionPlan | null; drive?: DriveState | null; mine?: number; ship: ShipState; rocket?: RocketState | null;
  lastTrip: number;                                       // the day of the last trip into a hall: one a day
  told: string[];                                         // chapters that were shown already
}
// What a place is made of. world.ts gives the tools, places.ts and halls.ts use them. All in metres, x to the east, z to the south, the middle is 128, 128
export interface PlaceTools {
  rnd(): number;
  put(m: string, x: number, z: number, yaw: number, o?: { road?: boolean; pad?: number; s?: number; zone?: boolean }): boolean;   // stands it there if there is room, false = no room. road: may stand on a road, zone: may stand where people build (102 to 154), pad = metres of air around it
  set(m: string, x: number, z: number, yaw: number, s?: number): void;    // stands it there without asking: walls that touch each other, ships, rows of shelves
  flat(m: string, x: number, z: number, yaw: number, s?: number, y?: number): void;   // only drawn, nobody bumps into it: roofs, water, leaves, lines on the road. y = how high it hangs. What has a y is also drawn from high above
  paint(x0: number, z0: number, x1: number, z1: number, kind: 'road' | 'paved' | 'grass' | 'dirt'): void;   // the ground
  block(x0: number, z0: number, x1: number, z1: number, how: 1 | 2): void;   // nobody gets in there. 1 = like a wall, 2 = bullets pass, for water
}
export interface PlaceSquad { n: number; post?: 'mg' | 'mortar' | 'leader'; when: 'now' | 'near' | 'late'; stop?: string }   // near = they wait until somebody comes close or shoots, late = they come when the rest is hurt
export interface PlaceDef {
  name: string; roadsX: number[]; roadsZ: number[];       // streets along x at these z, and along z at these x. They are painted and lie 9 m wide
  build(k: PlaceTools): void;
  hq: string | null;                                      // the model of what is defended there, 8 by 6 m around the middle. null = nothing, for missions
  only?: StructKind[];                                    // what can be built there. Missing = everything
  most?: Partial<Record<StructKind, number>>;             // how many of each people can put up there in one evening. Missing = as many as the material lasts for
  base(add: (kind: StructKind, x: number, z: number, rot?: 0 | 1 | 2 | 3, part?: number) => void): void;   // what stands there on arrival, x and z = lowest corner in whole metres. The hq itself is added by world.ts
  start: [number, number, number];                        // missions: where the team stands, x, z and which way it looks
  marks: Record<string, [number, number]>;                // points the rules ask for by name
  idle: [number, number, number][];                       // missions: x, z and how many infected stand around there
  foes: [number, number][];                               // missions: where raiders stand
  boxes?: [number, number][];                             // missions: what can be searched, in any order
  words?: Record<string, string>;                         // missions: what the seed decided, for the texts: { a: 'E', w: 'at the far end' }
  squads?: PlaceSquad[];                                  // missions: raiders in groups, in the order of foes
  dark?: boolean;                                         // missions: no daylight inside, only the torch
  sides?: number[];                                       // from where they come at night, 0 = south, 2 = east, 4 = north, 6 = west. Missing = from everywhere

  live?(R: PlacePen, now: PlaceNow): void;                // what moves or shines there by itself, drawn with every picture

}
// What a place gets to draw with. The renderer has all of it
export interface PlacePen { readonly propId: Record<string, number>; prop(id: number, x: number, y: number, z: number, sin: number, cos: number, s?: number, fade?: number, ghost?: number, r?: number, g?: number, b?: number, glow?: number): void; light(x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, dx?: number, dy?: number, dz?: number, outer?: number, inner?: number): void; beam(p: [number, number, number], d: [number, number, number], len: number, half: number, c: [number, number, number]): void }
export interface PlaceNow { time: number; dt: number; dark: number; part(job: string): number; steam?(x: number, y: number, z: number, dx: number, dz: number, size: number, light?: number): void }   // dark = 0 by day to 1 at night, part = how far a job of the trip is, 0 to 1. At the base: 1 for what the rocket has on board. steam = one puff of cold vapour

export interface DayEvent { kind: 'info' | 'good' | 'bad' | 'visitor' | 'back' | 'crafted' | 'lost'; text: string; people?: number[]; loot?: Cost }
export interface TripForecast { back: number; hurt: number; lost: number; stranger: number; loot: Cost; ammo: Partial<Record<AmmoId, number>> }   // hurt, lost and stranger are chances from 0 to 1

// What somebody did in one night, for the morning page. Only what happened is there: walls put up again, who they helped up, how often they were down and came back, the least health they had, shots of a guard, the special ones they stopped (numbers of KINDS), where they were instead
export interface Deeds { walls?: number; lift?: number[]; downs?: number; low?: number; shots?: number; big?: number[]; not?: 'bed' | 'ship' }
export interface NightResult { by?: Record<number, number>; folk?: Record<number, Deeds>; guns?: number; core?: number;   // by, folk = by person id, guns = stopped by turrets, core = the least health of the post itself, 0 to 1, missing = nobody touched it
  night: number; kills: number; yourKills: number; headshots: number; shots: number; hits: number; guardKills: number;
  mates?: { no: number; name: string; kills: number }[];   // together: what the other players stopped
  peak: number;                                // most infected alive at once
  wallsLost: number; dead: { id: number; how: string }[]; hp: Record<number, number>;   // health at sunrise by person id
  strangers: Person[];                         // people who were saved during the night
  curve: { t: number; pressure: number; mode: DirectorMode }[];   // t from 0 to 1
  haul?: Cost & { folk?: number };                                 // a trip by day: what the team found for the stores at home
}
export interface MorningReport { night: NightResult; salvage: Cost; ate: number; hungry: boolean; left: string[]; gone: { name: string; how: string; nights: number }[]; lines: string[]; notes: { kind: 'info' | 'good' | 'bad'; icon?: string; text: string }[] }   // notes = the lines with a sign. None = the dead and "Post 7 holds.", which the page shows in its own way

export type DirectorMode = 'build' | 'peak' | 'fade' | 'relax';
export interface DirectorView {
  mode: DirectorMode; modeTime: number; pressure: number; peakAt: number; alive: number; max: number; budget: number;
  next: string;                                // plain words: what it is about to do and why
  parts: { name: string; value: number }[];    // what the pressure is made of
  history: number[];                           // last 60 seconds, 0 to 1
}

export interface Hud {
  aim: number;                                 // 1 = looking over the sights: no crosshair then
  wheel: { pick: number; one: string | null; at?: string } | null;   // the wheel of orders is open: which one is chosen (-1 = none yet, see WHEEL in pings.ts), one = only for this person, at = what the player looked at and how far away it is
  low?: boolean;                               // the player crouches
  pins: { text: string; put: boolean; x: number; y: number; on: boolean; far: number; icon?: string; foe?: boolean; key?: string }[];   // what has a place out there: markers, pings, what a trip looks for. x, y = place on the screen like with friends. icon = another one than the pin, foe = red, key = a ping, it jumps up when it is new. put is not used any more
  clock: string; nightLeft: number; left: number;   // nightLeft from 1 to 0, left = seconds of the player until sunrise
  home?: string | null;                        // what is held here, null = nothing, missing = Post 7
  byDay?: string;                              // something played by day: the time of the day. Then there is no sunrise to wait for and no post to hold
  hp: number; maxHp: number; down: number | null; revive: number | null;   // seconds left while down, revive from 0 to 1
  weapon: WeaponId; mag: number; magSize: number; reserve: number | null; reload: number | null;   // reserve null = endless
  slots: { weapon: WeaponId; active: boolean; empty: boolean }[];
  molotov: number; clockBomb: number; medkit: number; holding: 'gun' | 'molotov' | 'clock' | 'medkit';
  spread: number;                              // crosshair opening in pixels
  prompt: string | null; promptFill: number;   // "E  Rebuild, 2 wood", 0 to 1 while holding the key
  guards: { id: number; name: string; hp: number; state: 'ok' | 'down' | 'pinned' | 'dead'; angle: number; order: 'go' | 'hold' | 'follow' | 'mend' | 'coming' | 'aboard' | null }[];   // angle relative to where you look, radians, 0 = ahead
  core: number; power: boolean; alive: number; kills: number;
  marks: { angle: number; kind: 'breach' | 'horde' | 'special' | 'stranger' | 'core' | 'ping'; icon?: string; text?: string }[];   // ping = what a friend points at, with an icon and a name of its own
  friends: { id: number; no: number; name: string; x: number; y: number; on: boolean; far: number; hp: number; state: 'ok' | 'down' | 'pinned' | 'dead' }[];   // the other players: place of the name tag on the screen (0 to 1 from the left and from the top), on = in the picture, far = metres away, hp from 0 to 1
  watching?: string | null;                    // you are out for tonight and look over the shoulder of this person
}

// ---------- playing together ----------
// What the sheet "Join game" shows. Every friend connects to the host: the two send each other one code each, in any chat.
export interface TogetherView {
  step: 'choose' | 'lobby' | 'making' | 'invite' | 'join' | 'answer' | 'linking' | 'open' | 'failed';
  role: 'host' | 'guest' | null;               // host = this computer runs the game
  code: string;                                // invite: the code for the friend. answer: the code to send back
  error: string | null;                        // plain words, shown in every step where it is set
  ping: number | null; names: string[]; more: boolean; playing: boolean; lobby: 'no' | 'can' | 'opening' | 'open' | 'join'; link: string;   // lobby: can = the list of lobbies answers, join = this computer comes in through one. link = what brings a friend into the open lobby. names = everybody else who is connected, '' = not given. more = the host can invite another friend. playing = a game is running on the host
}
// ---------- open lobbies ----------
// Only on the website, where games.bilalguvenc.com answers. off = nobody can join, private = only with the link, which is set in the overlay of that site
export type Crew = 'public' | 'friends' | 'off';
export interface LobbyItem { code: string; host: string; detail: string; players: number; max: number; friend: boolean; same: boolean }   // same = the same version of the game
export interface LobbyView { see: Crew | 'private'; busy: boolean; account: boolean; overlay: boolean; link?: string; error: string; list: LobbyItem[] | null }   // busy = it is being opened. account = signed in, overlay = Shift and Tab open something, list = the lobbies of other people, null = not known yet
export interface LinkView { role: 'host' | 'guest'; ping: number; ready: boolean; others: { no: number; name: string; ready: boolean }[] }   // ready = pressed Start the night and waits for the rest. others = the other players, name '' = not given

export interface Settings { sensitivity: number; volume: number; music: number; quality: 'low' | 'medium' | 'high' | 'auto'; fov: number; shake: number; fps: number; name: string; talk: string; voice: number; lines: number; mic: string; notes: boolean; mute: boolean }   // fps: 60, 120 or 0 = as fast as the screen. name: how the player wants to be called, '' = not said yet. talk: the key to hold for talking, voice: how loud the friends are, lines: how loud our people call out, mic: the chosen microphone, '' = the usual one, notes: the game may send notes for balancing
export type LeaveView = { kind: 'leave'; players: { no: number; name: string }[]; night: boolean; when?: string; busy: string; note: string } | { kind: 'offer'; from: string; day: number; own: number; busy: string };   // leave: the host wants to go, busy = what it waits for, note = why it did not work, when = when the other one takes over, at sunrise if it is missing. offer: the host goes and I shall go on with the game, own = the day of my own saved game, which it replaces, 0 = none
export interface PlayerRow { no: number; name: string; plays: string; me: boolean; talking: boolean; loud: number; mute: boolean; ready: boolean }   // one line of the list of players. loud: 0.2 to 2
export type BuildTool = StructKind | 'remove' | 'move' | null;

// The game gives these to the screens. Each returns null when it worked, or the reason in plain words.
export interface Actions {
  newGame(d: Difficulty, who?: Crew, act2?: boolean | 3): void; stopInfo(): { name: string; day: number } | null; tryAgain(): void; continueGame(who?: Crew): void;   // act2 = the story starts with the flight, 3 = with act three, false = with act 1 and its film, left out = act 1 at once, for whoever has just lost. tryAgain = once more from the last place of act 2 we came to
  saveInfo(): { day: number; people: number } | null;
  tool(t: BuildTool): void; rotate(): void;
  task(person: number, task: TaskId): string | null;
  trip(place: PlaceId, people: number[]): string | null; forecast(place: PlaceId, people: number[]): TripForecast | string;
  craft(r: RecipeId): string | null; cancelCraft(index: number): void;
  arm(plan: ArmPlan): void;                    // what the armoury makes every evening
  improve(id: number): string | null;          // the next level of a building, see LEVELS
  forget(id: number): void;                    // do not put this fallen piece up again
  gate(on: boolean): void;                     // let strangers in by themselves while a bed is free
  scouts(plan: ScoutPlan): void;
  pick(id: number): void;                      // choose a building, 0 = none. A click on a building in the world does the same
  move(ids: number[]): void;                   // take buildings into the hand, the next click puts them down. They keep their damage and cost nothing
  takeDown(id: number): void;                  // everything it cost comes back
  clear(key: string): void;                    // take down something that only stands around, see DECO in data.ts
  town(on: boolean): void;                     // fly up until the whole town can be seen, or back down to the post
  visitor(person: number, letIn: boolean): string | null;
  playAs(person: number): string | null;
  speed(s: 0 | 1 | 3): void; startNight(): void; closeReport(): void;
  canQuit(): boolean; quit(): void;            // Quit game: only where the game runs in a window of its own
  resume(): void; toMenu(): void; leave(): void; handTo(no: number): void; closePost(): void; stay(): void; takeOver(yes: boolean): void;   // leave = the button Leave game or Leave lobby: a host with friends is asked first. handTo = this player goes on with the game, closePost = the game ends for everybody, stay = neither. takeOver = my answer when the host asks me
  settings(): Settings; set(change: Partial<Settings>): void; signedIn(): boolean;   // signedIn = with an account of the website, the name comes from there
  sound(name: 'click' | 'paper' | 'stamp' | 'deny'): void;
  // two players
  together(): void;                            // open the sheet "Join game" (from the menu and from the pause menu)
  invite(): void; join(): void;                // the choices in step 'choose'
  openLobby(): void; joinAgain(): void;        // on the website: put this post on the list of lobbies, and try the same lobby once more
  who(w: Crew): void; enter(code: string): void; overlay(): void;   // who can join from now on, go into this lobby, and open friends and lobbies of the website over the game
  answer(invitation: string): void;            // friend: the pasted invitation, step 'join'
  connect(answer: string): void;               // host: the pasted answer, step 'invite'
  unlink(): void;                              // stop: ends the connection or gives up trying
  hear(no: number, loud: number, mute: boolean): void;   // how I hear this player
  chat(text: string): void;                    // write to everybody
  micTest(on: boolean): Promise<string | { id: string; name: string }[]>; micPick(id: string): Promise<string | { id: string; name: string }[]>; micLevel(): number;   // the microphone in the settings. A text says what is wrong
  closeTogether(): void;                       // put the sheet away, the connection stays
  tell?: Feedback;                             // the form for the maker of the game. Missing = this game has no key for it, then nothing points to it
}
// ---------- feedback ----------
// See feedback.ts
export interface Feedback {
  open(): void; close(stay?: boolean): void; readonly on: boolean;   // closing keeps every word. stay = the pause menu stays open
  shoot(): void;                               // keeps a picture of the game for it, without the pause menu. F8 does the same with everything that is on the screen
  place(mid: boolean, dim: boolean, into?: HTMLElement | null): void;   // in the menu it lies where the other sheets lie, in the pause menu it is one of its pages (into), everywhere else it lies in the middle. dim = over the game itself, not over the pause menu
}
export interface ArmView { crates: number; split: Record<AmmoId, number>; rounds: Record<AmmoId, number>; gifts: Gifts }   // tonight: how many crates, how they are shared out, how many rounds that makes
// The town from above. All places on the screen from 0 to 1, from the left and from the top. on = in the picture
export interface TownView { home: { x: number; y: number; on: boolean }; places: { id: PlaceId; x: number; y: number; on: boolean }[]; teams: { id: number; x: number; y: number; on: boolean; people: number }[] }
export interface DayInfo { town: boolean; pick: number; hand: number; arm: ArmView;   // town = the camera is high over the town. pick = id of the chosen building, 0 = none. hand = how many buildings are in the hand
  left?: Partial<Record<StructKind, number>>;   // a camp on the road: how many of each thing can still be put up tonight, see most in PlaceDef
  speed: 0 | 1 | 3; tool: BuildTool; beds: number; powerMade: number; powerUsed: number; eatPerDay: number; hint: string | null; holes: number; shut: boolean; wait?: boolean; deco?: string; only?: StructKind[] | null; camp?: string }   // holes = gaps in the outer wall, shut = no way through a gate to the street, wait = evening, the clock has stopped until the player starts the night. deco = key of the chosen thing that only stands around. only = what can be built here, null = everything. camp = the name of this stop on the road: no town, no bench, the clock stands

// What the mouse is over in the world by day: a building, a fallen piece, something of DECO, a person, the ship in the port. x, y = the mouse, box = what it fills in the picture: left, top, right, bottom. All from 0 to 1
export interface DayTip { kind: 'piece' | 'lost' | 'deco' | 'person' | 'ship'; id: number; key: string; x: number; y: number; box: [number, number, number, number] }

export interface Ui {
  chat: { add(who: string, text: string, kind: 'me' | 'friend' | 'info' | 'bad'): void; open(on: boolean): void; readonly typing: boolean };   // what the players write. who '' = a note from the game itself
  naming(how: 'wait' | 'ask' | 'known'): void;   // on the title page: nothing yet, ask a guest for a name, or the menu
  menu(): void;
  day(s: GameState, i: DayInfo): void;                  // called about 8 times a second and after every action
  town(v: TownView | null): void;                       // every picture while the town is seen from above, has to be very cheap. null = the camera is down at the post
  tip(t: DayTip | null): void;                          // every picture by day: the small card beside whatever the mouse is over. null = nothing in the world. Buttons and signs know it themselves
  person(id: number): void;                             // open the card of this person, a click on them in the world
  gain(x: number, y: number, c: Cost): void;            // "+1 wood" flies up at this point of the picture, 0 to 1
  night(): void;                                        // switch to the night screen
  film(): void;                                         // nothing of the game: a card, a film or a map of the story is up
  hud(h: Hud): void;                                    // every frame, has to be very cheap
  say(text: string, kind: 'info' | 'good' | 'bad' | 'horde'): void;   // radio line, works by day and by night
  hit(kind: 'hit' | 'head' | 'kill'): void; hurt(angle: number, amount: number): void;
  report(r: MorningReport, s: GameState): void;
  over(won: boolean, s: GameState, night: NightResult | null): void;
  pause(on: boolean): void; muted(): void;              // muted: the mute setting was changed from outside, show it
  director(d: DirectorView | null): void;               // F3 view
  fade(to: 'black' | 'clear', ms: number): Promise<void>;
  together(v: TogetherView | null): void;               // the sheet "Join game", over the menu or the pause menu. null = put it away. Called again whenever something changes: must not wipe what somebody is typing
  lobby(v: LobbyView | null): void;                     // called whenever something about it changes. null = there are no lobbies here, or this computer is a guest
  leave(v: LeaveView | null): void;                     // the question before a host leaves, and the one to the player who takes over. null = put it away
  players(l: PlayerRow[] | null): void;                 // the list of all players, while Tab is held. null = away
  point(x: number, y: number, click: boolean): void;    // at night the mouse belongs to the game: a pointer of our own over that list, in pixels
  voices(names: string[]): void;                        // who talks right now
  link(l: LinkView | null): void;                       // small sign on the day and night screen: a friend is connected. null = playing alone
  readonly frame: HTMLElement; place(): void; readonly asking: boolean;   // for the feedback form: where it hangs, that it came or went, and whether the settings wait for a key
}

export type Sfx = 'pistol' | 'shotgun' | 'smg' | 'rifle' | 'guardShot' | 'turret' | 'dry' | 'magOut' | 'magIn' | 'pump' | 'shove' | 'hitFlesh' | 'headshot' | 'hitWood' | 'hitMetal' | 'hitGround'
  | 'growl' | 'attack' | 'die' | 'crierScream' | 'vaulterScreech' | 'vaulterLand' | 'gasserGurgle' | 'gasserBurst' | 'wreckerRoar' | 'wreckerStep' | 'wreckerSmash' | 'rammerBellow' | 'rammerCharge' | 'rammerHit' | 'spitterCough' | 'spitLand' | 'tarRattle' | 'tarLand' | 'gunClean'
  | 'wallHit' | 'steelHit' | 'wallBreak' | 'explosion' | 'glass' | 'fireStart' | 'clockRing' | 'hurt' | 'down' | 'heal' | 'step' | 'stepMud' | 'jump' | 'land' | 'generatorStop' | 'nightfall' | 'sunrise' | 'radioOn' | 'hordeCry' | 'railAlarm'
  | 'dog' | 'click' | 'paper' | 'stamp' | 'deny' | 'hammer' | 'place' | 'coins' | 'radio'
  | 'heli_hit' | 'heli_crash' | 'truck_start' | 'ship_horn' | 'ship_start' | 'raider_shout' | 'raider_hurt' | 'raider_flee' | 'bullet_crack' | 'ricochet' | 'part_up' | 'radio_call' | 'chapter'
  | 'mortar' | 'shell' | 'rocket_start' | 'lift_door' | 'find' | 'ping' | 'ping_foe' | SaidSfx;
export type SaidSfx = 'copper_open' | 'copper_tenth' | 'copper_beacon' | 'copper_read' | 'copper_hit' | 'copper_down' | 'copper_land' | 'cape_radio' | 'mars_voice' | 'count';   // voices on the radio
export type Loop = 'crowdFar' | 'crowdNear' | 'fire' | 'wind' | 'heartbeat' | 'generator' | 'birds' | 'gas' | 'heli_loop' | 'heli_far' | 'truck_loop' | 'ship_loop' | 'pump_loop' | 'weld_loop' | 'sea_loop' | 'rocket_burn';
export type Track = 'none' | 'menu' | 'day' | 'dusk' | 'quiet' | 'tension' | 'horde' | 'wrecker' | 'dawn' | 'lost';
export interface Audio2 {
  start(): Promise<void>;                               // after the first click
  volume(all: number, music: number, lines?: number): void;   // lines: what our people say
  ear(x: number, y: number, z: number, fx: number, fz: number): void;
  play(name: Sfx, at?: { x: number; y: number; z: number } | null, gain?: number, rate?: number): void;   // no position = in your head
  loop(name: Loop, level: number, at?: { x: number; y: number; z: number } | null): void;                 // 0 to 1, called every frame, smooths itself
  music(track: Track): void;                            // cross-fades
  line(who: number, files: string[], at?: { x: number; y: number; z: number } | null, gain?: number, rate?: number, air?: boolean): number;   // person who says these files one after the other and stops what they were saying. air = never over the radio, however far away. Gives the length in seconds, 0 = nothing to hear
  hush(who?: number): void;                             // be quiet, all of them or one
}

