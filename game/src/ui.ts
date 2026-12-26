// Every screen of the game. HTML and SVG built in code, CSS at the end of the icons. Prefix: ui.
// By day: printed civil-defence forms. By night: bare BONE marks. See STYLE.md.
import { tapHelp, tapState, tapWords } from './taps.ts';
import type { Actions, AmmoId, ArmPlan, ArmView, Cost, Crew, DayInfo, Difficulty, DirectorMode, DirectorView, GameState, Hud, Gifts, JobId, LeaveView, LinkView, LobbyItem, LobbyView, MorningReport, NightResult, Person, PlaceId, PlayerRow, RecipeId, ResId, ScoutPlan, Settings, Stock, Struct, StructKind, TaskId, TogetherView, TownView, TripForecast, Ui, UpgradeId } from './types.ts';
import { BUILD_ORDER, DAY_END, DAY_START, HURT_LIMIT, LAST_NIGHT, LEVELS, PLACES, PLACE_ORDER, RECIPES, RECIPE_ORDER, RES_NAMES, ROLES, START, STRUCTS, TRAITS, WEAPONS } from './data.ts';
import { newAct2, placeTitle } from './story.ts';
import { armView, ecoArmPlan, ecoScoutPlan, improveCost, raiseCost, refund, scoutsNext, workLeft } from './economy.ts';

// ---------------------------------------------------------------- icons
// Solid pictograms on a 24 px grid. "s:" = drawn as a line. Weapons are 48 x 18.
const uiGear = (cx: number, cy: number, r1: number, r2: number, n: number): string => {
  let d = '';
  for (let i = 0; i < n * 4; i++) { const a = (i + 0.5) / (n * 4) * Math.PI * 2, r = i % 4 < 2 ? r1 : r2; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * r).toFixed(2) + ' ' + (cy + Math.sin(a) * r).toFixed(2); }
  return d + 'z';
};
const uiDisc = (cx: number, cy: number, r: number): string => 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + r * 2 + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -r * 2 + ' 0z';
const uiBullet = (x: number, w: number, top: number): string => 'M' + x + ' ' + (top + 7) + 'Q' + x + ' ' + (top + 1) + ' ' + (x + w / 2) + ' ' + top + 'Q' + (x + w) + ' ' + (top + 1) + ' ' + (x + w) + ' ' + (top + 7) + 'V19H' + x + 'zM' + x + ' 20.5h' + w + 'V23h' + -w + 'z';
// A path of straight edges, turned around the middle of the grid.
const uiTurned = (deg: number, ...shapes: number[][]): string => { const c = Math.cos(deg / 57.2958), s = Math.sin(deg / 57.2958); return shapes.map(p => { let d = ''; for (let i = 0; i < p.length; i += 2) { const x = p[i] - 12, y = p[i + 1] - 12; d += (i ? 'L' : 'M') + (12 + x * c - y * s).toFixed(2) + ' ' + (12 + x * s + y * c).toFixed(2); } return d + 'z'; }).join(''); };
const uiHouse = 'M12 1.5l11 8.2-1.4 1.9-.6-.4V22H3V11.2l-.6.4L1 9.7z';
const uiGuard = ['M5.500 8C5.500 3.500 8.300 1 12 1s6.500 2.500 6.500 7H20.500v2.200h-17V8z', 'M7.500 11.400h9c0 2.500-1.900 4.200-4.500 4.200s-4.500-1.700-4.500-4.200z', 'M2.500 23c0-4 2.300-6.200 6-6.200h.5l3 2.200 3-2.200h.5c3.700 0 6 2.200 6 6.200z'];
// the arms of the guards: a rifle, and as many rounds under it as the level
const uiArms = (n: number): string[] => { let d = ''; for (let i = 0; i < n; i++) { const x = 12 - (n * 6 - 2) / 2 + i * 6; d += 'M' + x + ' 23v-4.500q0-2.400 2-3.500 2 1.100 2 3.500V23z'; } return ['M.5 4H7l1.500-1.500H17V4h6.500v2.300h-6L17 8h-2.300l1 4.500h-3.200l-1-4.500H9.200l-1.500 4H4.500L6 7.500.5 10.500z', d]; };
// an arrow that runs clockwise around the middle: radius, width, from and to in degrees, half the width of its head and the length of it
const uiSpin = (r: number, w: number, from: number, to: number, half: number, long: number): string => {
  const at = (q: number, deg: number): string => (12 + Math.cos(deg / 57.2958) * q).toFixed(2) + ' ' + (12 + Math.sin(deg / 57.2958) * q).toFixed(2), o = r + w / 2, i = r - w / 2, big = to - from > 180 ? 1 : 0, a = to / 57.2958;
  return 'M' + at(o, from) + 'A' + o + ' ' + o + ' 0 ' + big + ' 1 ' + at(o, to) + 'L' + at(r + half, to) + 'L' + (12 + Math.cos(a) * r - Math.sin(a) * long).toFixed(2) + ' ' + (12 + Math.sin(a) * r + Math.cos(a) * long).toFixed(2) + 'L' + at(r - half, to) + 'L' + at(i, to) + 'A' + i + ' ' + i + ' 0 ' + big + ' 0 ' + at(i, from) + 'z';
};
const uiSprout = ['M10.700 20v-6.500C5 13.500 2.500 10 2.500 4.500 8 4.500 11 7 11.700 10.500 12.500 6.500 15.500 3 21.500 3c0 6.500-3 9.500-8.300 9.800V20z', 'M2 20.500h20V23H2z'];
const uiHammer = [uiTurned(40, [5, 3.5, 15.5, 3.5, 20.5, 7.5, 19.5, 9.7, 15, 8.4, 14.3, 9.5, 5, 9.5], [9.7, 10.7, 14, 10.7, 14.4, 23, 9.3, 23])];
const uiBed = 'M1.500 5H4v8h18.500v7H20v-3H4v3H1.500zM5.500 8H10v4H5.500zM11.500 8.500H19c2.300 0 3.500 1.200 3.500 3.500h-11z';
const uiCross = 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z';
const uiPerson = uiDisc(12, 6.500, 5) + 'M2.500 23v-3C2.500 15.600 5.300 13 9.300 13h5.400c4 0 6.800 2.600 6.800 7v3z';
const uiBolt = 'M14.500 1L4 14h6.500L8 23.500 20.500 9.500H13z';
const uiIcons: Record<string, string[]> = {
  ship: ['M1 14h22l-3.500 7.500H4.500z', 'M6 8.500h8V13H6zM8 3.500h2.500v4H8z', 'M16 2h1.500v11H16zM18.500 4l4 7.500h-4z'],
  wood: ['M1.500 7.500L17 3.500l5.500 2L7 9.700z', 'M1.500 9l5 2v3.500l-5-2zM8 11l14.500-4v3.500L8 14.600z', 'M1.500 15l5 2v3.500l-5-2zM8 17l14.500-4v3.500L8 20.600z'],
  scrap: ['M3 5.500L19 1.500l1.200 4.700-5.300 1.400 2.200 8.600 5.200-1.300 1.200 4.700L7.500 23.500l-1.200-4.700 5.300-1.300-2.200-8.600-5.200 1.300z'],
  food: ['M4.500 4.200C4.500 1.300 19.500 1.300 19.500 4.200V7h-15z', 'M4.500 8.500h15v8h-15zM12 10l-3.500 2.500L12 15l3.500-2.500z', 'M4.500 18h15v2c0 3-15 3-15 0z'],
  chem: ['M8.500 1.500h7V5h-7z', 'M9.500 6.300h5v3.200l5.500 9.700c1 2-.2 3.800-2.200 3.800H6.200C4.200 23 3 21.200 4 19.200l5.500-9.700zM10 13.500L7.300 18.500h9.400L14 13.500z'],
  parts: [uiGear(12, 12, 11, 7.800, 8) + uiDisc(12, 12, 3.300)],
  bed: [uiBed], power: [uiBolt], meal: ['M4 1.500h1.700V8h1.500V1.500h1.700V8h1.500V1.500H12v8L9.800 12v10.500H6.200V12L4 9.500zM15 1.500c3.500.5 5.500 5 5.500 11.500h-2.300v9.500H15z'],
  hq: ['M1 3h22v5.500H1z', 'M3 9.500h2.300V22H3zM18.700 9.500H21V22h-2.300z', 'M8 11h6.500v11H8zM9.700 12.700v3.200h3.100v-3.200zM15.500 13h1.700v7h-1.700z'],
  wall: ['M1.500 4.500L22 2.500V8L1.500 9.500zM4.500 6v1.500H6V6zM18 4.800v1.500h1.500V4.800z', 'M2.500 11l20 1.200v5L2.500 16zM5 12.700v1.500h1.500v-1.500zM18.500 13.600v1.500H20v-1.500z', 'M4.500 17.500H8V23H4.500zM16 18.300h3.500V23H16z'],
  steel: ['M2 3h3v18H2zM6.200 3h2.600v18H6.200zM10 3h4v18h-4zM15.200 3h2.600v18h-2.600zM19 3h3v18h-3z', 'M1 6h22v2H1zM1 16h22v2H1z'],
  gate: ['M1 2h3.500v20.500H1zM19.500 2H23v20.500h-3.500z', 'M5.500 5h6v16h-6zM7 7v4.500L9.700 7zM10 14.500L7.300 19H10z', 'M12.500 5h6v16h-6zM14.300 7L17 11.500V7zM14 14.500V19h2.700z'],
  spikes: ['M1 19.500h22V23H1z', 'M2 18.500L4.200 6l3.300 12.500zM8.300 18.500L12 1.500l3.700 17zM16.500 18.500L19.800 6 22 18.500z'],
  wire: ['s:M0 7.500h24M0 16.500h24', 's:M3 4l4 7M7 4l-4 7M12 4l4 7M16 4l-4 7M8 13l4 7M12 13l-4 7M17 13l4 7M21 13l-4 7'],
  drum: ['M4 1h16v3.500H4zM5 5.700h14v12.600H5zM12.300 7c.4 2.200 3.200 3.600 3.200 6.500 0 2.200-1.500 3.600-3.500 3.600s-3.500-1.400-3.500-3.600c0-1.500.9-2.400 1.500-3.600l1.200 1.200c.8-1.200 1-2.500 1.100-4.100zM4 19.500h16V23H4z'],
  tower: ['M12 .5L21 5H3z', 'M4 6h2v3h12V6h2v7H4z', 'M6 14h2.800L6.500 23.500H3.500zM15.200 14H18l2.500 9.500h-3zM8.500 17.500h7v2h-7z'],
  turret: ['M1 6.500h11V4h8v9.500h-8V11H1z', 'M14 14.500h4L23 23h-3.700L16 18l-3.300 5H9z'],
  lamp: ['M2.500 4.500L12 1l3.500 9.500-9.500 3.500z', 'M8.500 14.500h3.500V21H16v2.500H5V21h3.500z', 'M16.500 3l5.500-2 .7 2L17.300 5zM18 7.500h5.500v2.200H18zM17.500 11.500l5 2.800-1 1.900-5-2.700z'], torch: [uiTurned(45, [6.5, 7, 17.5, 7, 15, 12, 9, 12], [9.3, 13.2, 14.7, 13.2, 14.7, 23.5, 9.3, 23.5], [11.1, 15, 12.9, 15, 12.9, 18, 11.1, 18], [11, 0.5, 13, 0.5, 13, 5, 11, 5], [5.2, 2.6, 6.9, 1.7, 8.6, 4.9, 6.9, 5.8], [18.8, 2.6, 17.1, 1.7, 15.4, 4.9, 17.1, 5.8])],
  gen: ['M5 2h6v4h2.500V4H19v2h3.500v13h-21V6H5zM13.500 7.500L8 13.500h3.300L10 18l6-6.200h-3.500z', 'M3.500 20H8v3H3.500zM16 20h4.500v3H16z'],
  farm: uiSprout, bunk: [uiHouse + 'M6 11.500h1.700v3.300h9c1 0 1.500.5 1.500 1.500v3.200h-1.700v-1.700H7.700v1.700H6z'],
  shop: [uiHouse + 'M6.200 12h3.100v-1.200H18v1.900c-2.500.1-3.600 1.100-3.600 2.300h.8l2 4.500H8.300l2-4.500h.8c0-1.100-.8-1.800-2.200-1.800-1.700 0-2.700-.5-2.700-1.200z'],
  armoury: [uiHouse + 'M7 11h2v6H7zM11 11h2v6h-2zM15 11h2v6h-2z'],
  clinic: [uiHouse + 'M10.300 10.500h3.400v3.300H17v3.400h-3.300v3.300h-3.400v-3.300H7v-3.400h3.300z'],
  mast: ['M10.700 7h2.600l4.200 16h-3l-.6-2.700h-3.800L9.500 23h-3zM11.200 14.500l-.7 3.300h3z', 's:M8 8.500C6.500 6.500 6.500 4 8 2M16 8.500c1.500-2 1.500-4.500 0-6.500M4.500 11C1.500 7.500 1.500 3.500 4.500.5M19.500 11c3-3.500 3-7.500 0-10.500'],
  remove: ['M4 1.500l8 8 8-8L22.500 4l-8 8 8 8-2.500 2.500-8-8-8 8L1.500 20l8-8-8-8z'],
  move: ['M12 0l4.500 5h-3v5.500H19v-3l5 4.500-5 4.500v-3h-5.500V19h3L12 24l-4.500-5h3v-5.500H5v3L0 12l5-4.500v3h5.500V5h-3z'], plus: ['M9.800 2h4.400v7.800H22v4.400h-7.800V22H9.800v-7.800H2V9.800h7.800z'], minus: ['M2 9.800h20v4.400H2z'],
  auto: [uiSpin(8.3, 3.2, 200, 318, 4.6, 6.6), uiSpin(8.3, 3.2, 20, 138, 4.6, 6.6)],
  town: ['M.5 23V12.500L6 7.500l5.500 5V23zM3.500 13.500V16H6v-2.500zM6.500 18v5h2.500v-5z', 'M12.800 23V6.500h1.500V1.500h2.900v5h1.500V10.500h4.800V23zM14.800 8.800v2.400h2V8.800zM14.800 13.500v2.400h2v-2.400zM19.500 13v2.400h2V13zM19.500 17.500v2.400h2v-2.400z'],
  pistol: ['M11 2.500h25V8H26l-1.500 2h-3.700L18.500 17h-7.200l3-9H11zM21.500 8v.8h1.500L23.700 8z'],
  shotgun: ['M1 8.500L12 4h7l1.500-1H47v2.300H30.500V6H46v1.500h-6V10H29.500V7.700h-7l-2.700 2.800h-4L3 15.500H1z'],
  smg: ['M1 4h9v1.800h3V3h20v1.800h9V3h2v5.500h-9v1.500h-3.500V17H27v-7h-4.500l-2.300 6.500h-4.700L17.700 10H13V8.500H3.500V13H1z'],
  rifle: ['M1 5.500h12L15 3h13l1 1h9V1.500h2V4h7v2h-7.500v2.200H30l2.300 7.300h-4.800L25.500 9h-3l-2 6.500h-4.300L18 9h-3L6 13H1z'],
  shell: ['M3 4l1.300-1.500h4.400L10 4v11H3z', 'M2 16.200h9v6.300H2z', 'M14 4l1.300-1.500h4.400L21 4v11h-7z', 'M13 16.200h9v6.300h-9z'],
  light: [uiBullet(2.500, 4.500, 5), uiBullet(9.700, 4.500, 3), uiBullet(17, 4.500, 5)],
  heavy: [uiBullet(3, 7.500, 1), uiBullet(13.500, 7.500, 1)],
  molotov: ['M11 7.500C6.500 5 9.500 3 11 0c1.500 1.800 5.500 4.500 1.700 7.500z', 'M9 8.500h6v3.200l3 3.300v8.500H6V15l3-3.300zM8 16v4.500h8V16z'],
  clock: [uiDisc(12, 13, 8.700) + 'M10.900 7.500h2.200V12h4v2.200h-6.200z', 'M1.500 6.500L7 1.500l2 2.200-5.500 5zM22.500 6.500L17 1.500l-2 2.200 5.500 5zM5 20l2 1.700L5.500 24H2.700zM19 20l-2 1.700 1.500 2.300h2.800z'],
  medkit: ['M7.500 2h9v4H23v16.500H1V6h6.500zM9.700 4.200V6h4.600V4.200zM10.300 9v3.500H6.800V16h3.500v3.500h3.400V16h3.500v-3.500h-3.500V9z'],
  mags: ['M2.500 6.500h7c0 5.500 1 10 3 14.800L6 23.500C3.500 18.500 2.500 12.500 2.500 6.500zM4.800 9l.3 3h2.700l-.3-3z', 'M3.500 5.300V3.300L5 1.500h4.500v3.800z', 'M12.500 6.500h7c0 5.500 1 10 3 14.800L16 23.500c-2.500-5-3.500-11-3.500-17zM14.800 9l.3 3h2.700l-.3-3z', 'M13.500 5.300V3.300L15 1.500h4.500v3.800z'], reload: [uiSpin(9.4, 2.6, 5, 298, 3.6, 5.6), 'M9 11q0-4 3-5.500 3 1.500 3 5.500v3.300H9zM9 15.700h6v2.300H9z'],
  barrel: ['M0 9h12v6H0z', 'M13.200 6.500H23.500v11H13.200zM15.300 9v6h1.700V9zM18.700 9v6h1.700V9z'],
  stock: ['M.5 6H3v13.500H.5z', 'M4.300 6.500L14.500 5h9v5H19.500l-1.500 3.500h-3.800L4.300 19z'],
  vest: ['M8 1.500l4 3 4-3L22.500 5 21 13l-2.500-.7V22.500h-5.300V7h-2.400v15.500H5.500V12.300L3 13 1.500 5z'],
  arms1: uiArms(1), arms2: uiArms(2), arms3: uiArms(3),
  rest: [uiBed], craft: ['M1.500 4.500H7V7h15.500v3.300c-4.500.2-6.500 2-6.500 4.200h1.500L20 21H7l2.500-6.500H11c0-2-1.500-3.300-4-3.300C3.500 11.200 1.500 8.500 1.500 4.500z'], repair: uiHammer, trip: ['M6 1.500h8.500V11l6.500 3.500c1 .7 1.500 1.800 1.500 3.500H3.500C5 12.500 6 8 6 1.500z', 'M3 19.300h19.500V22.500H3z'],
  soldier: uiGuard, farmer: ['M10.500 12H5V1.500h2.500V9h3.200V1.500h2.600V9h3.200V1.500H19V12h-5.500v11.500h-3z'],
  mechanic: ['M17.700 1.800a6.800 6.800 0 00-7.500 9L1.500 19.300l3.300 3.300 8.500-8.700a6.800 6.800 0 009-7.600l-4.200 4-3.200-1-1-3.300z'],
  carpenter: [uiTurned(-42, [1, 9.5, 15, 7.5, 15, 16.5, 13.2, 13.8, 11.4, 16, 9.6, 13.3, 7.8, 15.3, 6, 12.8, 4.2, 14.4, 2.5, 12.3, 1, 13], [16.2, 6.5, 21, 6.5, 23, 9, 23, 15, 21, 17.5, 16.2, 17.5], [18.2, 9.2, 18.2, 14.8, 20, 14.8, 21, 13.8, 21, 10.2, 20, 9.2])],
  scout: ['M4.500 1.500h4.700V7h5.600V1.500h4.700l2 9.500h-19z', uiDisc(6.300, 16.500, 6) + uiDisc(6.300, 16.500, 3), uiDisc(17.700, 16.500, 6) + uiDisc(17.700, 16.500, 3)],
  medic: [uiCross], none: [uiPerson], person: [uiPerson],
  crowd: [uiDisc(4.200, 6.200, 3), uiDisc(19.800, 6.200, 3), 'M.3 19.500v-4C.3 12.300 2 10.500 4.500 10.500c1.500 0 2.700.5 3.600 1.500C5.600 13.500 4.200 16 4 19.500z', 'M23.700 19.500v-4c0-3.200-1.700-5-4.200-5-1.500 0-2.700.5-3.600 1.500 2.500 1.500 3.900 4 4.100 7.500z', uiDisc(12, 6.800, 4) + 'M5.500 23v-3.500c0-4.300 2.300-7 5.500-7h2c3.200 0 5.500 2.700 5.500 7V23z'],
  store: ['M3 2.500h18L23.500 9H.5z', 'M2 10h20v12.500H2zM4.500 12v5.500H12V12zM14 12v10.500h5.500V12z'],
  timber: [uiDisc(12, 6.500, 5) + uiDisc(12, 6.500, 1.700), uiDisc(6, 17, 5) + uiDisc(6, 17, 1.700), uiDisc(18, 17, 5) + uiDisc(18, 17, 1.700)],
  garage: ['M4 2h16l2 3v14.500H2V5zM4.500 7v6h6.700V7zM12.800 7v6h6.700V7zM4 15v2.200h3.500V15zM16.500 15v2.200H20V15z', 'M3.500 20.500H8V23H3.500zM16 20.500h4.500V23H16z'],
  hillfarm: ['M12 1l8 4 3 6h-2v11.500H3V11H1l3-6zM7 12v9l4-4.500zM8.500 11.500L12 15.500l3.500-4zM17 12l-4 4.500 4 4.500zM8.500 21.500h7L12 17.500zM10 5v3h4V5z'],
  chemist: ['M2 10h20c0 5.500-2 8.500-5.500 9.500V20h2v3h-13v-3h2v-.5C4 18.500 2 15.500 2 10z', 'M12.500 9l6-8.500 2.800 2L17 9z'],
  police: ['M12 .8L21.500 4v8c0 6-4 9.500-9.500 11.500C6.500 21.500 2.500 18 2.500 12V4zM12 5.500l-1.800 4.300-4.500.3 3.500 3-1.100 4.500 3.900-2.500 3.900 2.500-1.100-4.500 3.500-3-4.500-.3z'],
  school: ['M11 .5L18 3l-5 2v2l9.500 5.500V23h-21V12.500L11 7zM4.500 15v4H8v-4zM10 16v7h4v-7zM16 15v4h3.500v-4z'],
  hospital: ['M2.500 1.500h19v21h-19zM7 6v12h3.300v-4.500h3.400V18H17V6h-3.300v4.300h-3.400V6z'],
  army: ['M.5 5.500h23v7H.5zM3 7l-1 1v3h1.500l4-4zM11 7l-4 4h4.500l4-4zM19 7l-4 4h4.500L22 8.500V7z', 'M3.500 13.500H7V23H3.500zM17 13.500h3.500V23H17z'],
  sun: [uiDisc(12, 12, 5), 'M10.800 .5h2.400v4.300h-2.400zM10.800 19.200h2.400v4.300h-2.400zM.5 10.800h4.300v2.400H.5zM19.200 10.800h4.300v2.400h-4.300zM3 4.700L4.700 3l3 3L6 7.700zM16.300 18l1.700-1.700 3 3-1.700 1.700zM19.300 3L21 4.700l-3 3L16.300 6zM6 16.300L7.700 18l-3 3L3 19.300z'],
  moon: ['M14.500 1.500A11 11 0 1022.500 15 9.500 9.500 0 0114.500 1.500z'],
  skull: ['M12 1c6.500 0 10 4 10 8.500 0 3.500-1.500 5.500-3.500 6.500v3.500h-2.700v3.500h-2.300v-3h-3v3H8.200v-3.500H5.500V16C3.500 15 2 13 2 9.500 2 5 5.500 1 12 1zM6 9v4.500h4.500V9zM13.500 9v4.500H18V9z'],
  gap: ['M0 2.500h9L7 8H0zM0 9.300h3v5.500H0zM4.400 9.300h3.200L6 14.800H4.400zM0 16.100h7.500l2 5.500H0z', 'M24 2.500h-7.500l-1.500 5.500h9zM24 9.300h-3v5.500h3zM19.600 9.300H16l1.500 5.500h2.100zM24 16.100h-6.500l-2.500 5.500h9z'],
  mood: [uiDisc(12, 12, 11) + 'M6.500 7h3.300v4H6.500zM14.200 7h3.300v4h-3.300zM5.800 13.500h12.400c-.6 3.300-3 5-6.200 5s-5.600-1.700-6.200-5z'],
  low: [uiDisc(12, 12, 11) + 'M6.500 7h3.300v4H6.500zM14.200 7h3.300v4h-3.300zM5.800 18.500h12.400c-.6-3.300-3-5-6.200-5s-5.600 1.700-6.200 5z'],
  radio: ['M3 7.500L18.500 1l.8 2L9 7.500h13v15H2v-15zM4.500 10v10H11V10zM13 10.500v2.300h6.500v-2.300zM13 15v5h6.500v-5z'],
  copy: ['M1.500 1H15v3H4.500v13h-3z', 'M7 6.500h15.500V23H7zM10 10.500v2h9.500v-2zM10 14v2h9.500v-2zM10 17.500v2h6v-2z'], disk: ['M1.500 1.500h17.500L22.500 5v17.500h-21zM6 3v6h11V3zM12.500 4H15v4h-2.500zM5 13v7.500h14V13z'], talk: ['M1.500 2.500h21v14H12.500L7 22v-5.500H1.500zM5 6.500v2h14v-2zM5 10.500v2h9v-2z'],
  turn: [uiSpin(8.3, 3.4, 5, 292, 4.6, 7.2)],
  check: ['M1.500 13l3.300-3.300 4.700 4.500L19.300 3.500l3.200 3L9.700 20.500z'],
  pin: ['M12 0a8 8 0 00-8 8c0 6 8 16 8 16s8-10 8-16a8 8 0 00-8-8zM12 5a3.200 3.200 0 110 6.400 3.200 3.200 0 010-6.400z'], shield: ['M12 1l9.500 3v7.500c0 6-4 9.500-9.500 11.500-5.500-2-9.500-5.500-9.500-11.500V4z'],
  push: ['M3.500 7h3.200v7H3.500zM7.500 3h3.300v11H7.500zM11.600 1.500h3.300V14h-3.300zM15.700 3.500h3.200V14h-3.200z', 'M3.500 13h15.400l2-3.500 2.800 1.500-3.200 7.500-3.500 5H8L3.500 18z'],
  arrow: ['M12 1l10 13h-6.500v9h-7v-9H2z'], tri: ['M12 3l11 18H1z'], warn: ['M12 1.500L23.500 22H.5zM10.700 8.500v7h2.600v-7zM10.700 17v2.500h2.600V17z'],
  pause: ['M4 3h5.500v18H4zM14.500 3H20v18h-5.500z'], play: ['M5 2l16 10L5 22z'], fast: ['M0 4l8 8-8 8zM8 4l8 8-8 8zM16 4l8 8-8 8z'],
  aim: ['M10.800 0h2.400v8h-2.400zM10.800 16h2.400v8h-2.400zM0 10.800h8v2.400H0zM16 10.800h8v2.400h-8z', uiDisc(12, 12, 9.500) + uiDisc(12, 12, 7.200)], mouse: ['M11 1v9.500H4V8c0-4 3-7 7-7zM13 1c4 0 7 3 7 7v2.500h-7zM4 12.500h16V15c0 5-3.500 8-8 8s-8-3-8-8z'],
};
const uiWide: Record<string, boolean> = { pistol: true, shotgun: true, smg: true, rifle: true };
const uiSprite = (): string => {
  let out = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="ui-rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="3" seed="9" result="m"/><feColorMatrix in="m" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 6.200" result="k"/><feComposite in="d" in2="k" operator="in"/></filter></defs>';
  for (const k in uiIcons) out += '<symbol id="ui-i-' + k + '" viewBox="' + (uiWide[k] ? '0 0 48 18' : '0 0 24 24') + '">' + uiIcons[k].map(d => d.startsWith('s:') ? '<path d="' + d.slice(2) + '" fill="none" stroke="currentColor" stroke-width="2"/>' : '<path d="' + d + '" fill="currentColor" fill-rule="evenodd"/>').join('') + '</symbol>';
  return out + '</svg>';
};

// ---------------------------------------------------------------- small helpers
type UiKid = Node | string | null;
const uiNS = 'http://www.w3.org/2000/svg';
export const uiEl = (cls: string, ...kids: UiKid[]): HTMLElement => { const [tag, ...c] = cls.split('.'); const e = document.createElement(tag || 'div'); if (c.length) e.className = c.map(x => 'ui-' + x).join(' '); for (const k of kids) if (k !== null) e.append(k); return e; };
export const uiIcon = (name: string, cls = ''): SVGSVGElement => { const s = document.createElementNS(uiNS, 'svg'), u = document.createElementNS(uiNS, 'use'); s.setAttribute('class', 'ui-ic' + (uiWide[name] ? ' ui-icw' : '') + (cls ? ' ui-' + cls : '')); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#ui-i-' + name); s.append(u); return s; };
// The name of the game as a drawing: the space between the two words is an open door with the light on, and the keeper stands in it
const uiLogo = '<path fill="var(--amber)" d="M441 39L559 39L559 42L576 42L576 437L573 437L573 440L1063 578L1063 590L0 590L0 578L444 440L444 437L441 437Z"/><path fill="var(--ink)" d="M0 440L90.95 440L94.84 398L47 398L47 0L0 0ZM150.41 440L158.72 350.2L181.28 350.2L189.59 440L238 440L197.26 0L142.74 0L102 440ZM170 228.42L177.78 312.4L162.22 312.4ZM243 198.63A48 48 0 0 0 283.91 246.11L302.33 248.86A9 9 0 0 1 310 257.76L310 389A9 9 0 0 1 301 398L290 398L290 368L243 368L243 398A42 42 0 0 0 285 440L309 440A48 48 0 0 0 357 392L357 241.37A48 48 0 0 0 316.09 193.89L297.67 191.15A9 9 0 0 1 290 182.24L290 51A9 9 0 0 1 299 42L310 42L310 72L357 72L357 42A42 42 0 0 0 315 0L291 0A48 48 0 0 0 243 48ZM367 42L397 42L397 440L444 440L444 42L562 42L562 0L367 0ZM638 237.6A48 48 0 0 0 686 189.6L686 48A48 48 0 0 0 638 0L573 0L573 440L620 440L620 237.6ZM630 195.6L620 195.6L620 42L630 42A9 9 0 0 1 639 51L639 186.6A9 9 0 0 1 630 195.6ZM697 392A48 48 0 0 0 745 440L764 440A48 48 0 0 0 812 392L812 48A48 48 0 0 0 764 0L745 0A48 48 0 0 0 697 48ZM744 389L744 51A9 9 0 0 1 753 42L756 42A9 9 0 0 1 765 51L765 389A9 9 0 0 1 756 398L753 398A9 9 0 0 1 744 389ZM823 198.63A48 48 0 0 0 863.91 246.11L882.33 248.86A9 9 0 0 1 890 257.76L890 389A9 9 0 0 1 881 398L870 398L870 368L823 368L823 398A42 42 0 0 0 865 440L889 440A48 48 0 0 0 937 392L937 241.37A48 48 0 0 0 896.09 193.89L877.67 191.15A9 9 0 0 1 870 182.24L870 51A9 9 0 0 1 879 42L890 42L890 72L937 72L937 42A42 42 0 0 0 895 0L871 0A48 48 0 0 0 823 48ZM947 42L981.5 42L981.5 440L1028.5 440L1028.5 42L1063 42L1063 0L947 0Z"/><path fill="var(--ink)" d="M491.59 268.22L496.68 275.13L496.68 275.17L489.57 275.17L476.24 283.25L469.37 292.54L462.91 306.68L460.08 322.84L471.39 343.85L475.43 344.25L476.24 351.12L474.22 382.23L477.31 382.75L480.68 425.86L471.8 433.54L470.99 440L464.91 448.02L466.21 457.53L417.81 510.99L413.34 511.64L383.42 550.21L375.08 558.73L368.79 559.23L328.83 585.28L325.65 590L449.3 590L452.88 569.25L447.82 567.74L455.26 555.22L493.91 507.63L486.84 508.68L515.23 461.04L538.84 449.02L545.73 440L544.11 432.73L528.76 423.03L530.54 384.61L535.63 385.46L529.16 347.08L529.57 336.98L533.61 335.77L539.67 318.8L538.05 295.37L537.58 294.45L540.07 286.48L557.44 212.14L551.79 210.53L529.96 282.53L516.64 275.17L509.41 275.17L509.41 275.13L514.14 268.22L515.95 260.22L517.77 255.86L516.68 250.4L513.41 243.86L506.86 239.49L498.86 239.49L492.32 243.86L489.05 250.4L487.96 255.86L489.77 260.22ZM494.42 440L496.04 433.13L495.23 423.84L498.3 386.29L505.33 387.48L509.37 386.01L514.22 425.86L515.83 440L501.98 457.53L461.4 506.95L457.67 505.12L447.79 506.6L479.8 460.04L489.5 448.52Z"/>';
const uiSvg = (cls: string, box: string, inner: string): SVGSVGElement => { const s = document.createElementNS(uiNS, 'svg'); s.setAttribute('class', 'ui-' + cls); s.setAttribute('viewBox', box); s.innerHTML = inner; return s; };
export const uiBtn = (cls: string, click: () => void, ...kids: UiKid[]): HTMLButtonElement => {
  const b = uiEl('button' + (cls ? '.' + cls : ''), ...kids) as HTMLButtonElement; b.type = 'button';
  // a mouse click must not leave the focus on the button, or Space would press it again later
  b.addEventListener('click', e => { if (e.detail > 0) b.blur(); click(); }); return b;
};
// Remembers what was written last, so that the page is only touched when a value is new.
const uiMem = new WeakMap<object, Record<string, unknown>>();
const uiNew = (e: object, key: string, v: unknown): boolean => { let m = uiMem.get(e); if (!m) uiMem.set(e, m = {}); if (m[key] === v) return false; m[key] = v; return true; };
export const uiTx = (e: Element, v: string | number): void => { if (uiNew(e, 't', v)) e.textContent = tapWords(String(v)); };
export const uiCl = (e: Element, cls: string, on: boolean): void => { if (uiNew(e, cls, on)) e.classList.toggle('ui-' + cls, on); };
const uiSt = (e: HTMLElement | SVGElement, prop: string, v: string): void => { if (uiNew(e, prop, v)) e.style.setProperty(prop, v); };
export const uiSh = (e: HTMLElement | SVGElement, on: boolean): void => uiSt(e, 'display', on ? '' : 'none');
export const uiUse = (s: SVGSVGElement, name: string): void => { if (uiNew(s, 'use', name)) { (s.firstChild as Element).setAttribute('href', '#ui-i-' + name); s.classList.toggle('ui-icw', !!uiWide[name]); } };
const uiOff = (b: HTMLButtonElement, off: boolean): void => { if (uiNew(b, 'off', off)) b.disabled = off; };
// Keeps one element per key: nothing that is still there is ever built again or moved without need.
const uiList = <T,>(box: HTMLElement, items: T[], key: (t: T) => string | number, make: (t: T) => HTMLElement, update: (e: HTMLElement, t: T, i: number) => void): void => {
  const have = new Map<string, HTMLElement>();
  for (const c of [...box.children] as HTMLElement[]) if (c.dataset.k !== undefined) have.set(c.dataset.k, c);
  const want = new Set(items.map(t => String(key(t))));
  for (const [k, c] of have) if (!want.has(k)) c.remove();
  items.forEach((t, i) => {
    const k = String(key(t)); let e = have.get(k);
    if (!e) { e = make(t); e.dataset.k = k; }
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
    update(e, t, i);
  });
};
const uiRefs = new WeakMap<HTMLElement, Record<string, any>>();
const uiR = (e: HTMLElement): Record<string, any> => uiRefs.get(e) as Record<string, any>;
const uiHour = (h: number): string => { const m = Math.floor(h * 12 + 0.001) * 5, x = ((m % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
const uiPct = (x: number): string => Math.round(x * 100) + '%';
const uiMany = (n: number, one: string, many: string): string => n + ' ' + (n === 1 ? one : many);
const uiRES: ResId[] = ['wood', 'scrap', 'food', 'chem', 'parts'];
const uiAMMO: AmmoId[] = ['shell', 'light', 'heavy'];
const uiROUNDS: Record<AmmoId, string> = { shell: 'shells', light: 'light', heavy: 'heavy' };
const uiJobs: Record<JobId, string> = { rest: 'Resting', farm: 'In the garden', craft: 'Crafting', repair: 'Repairing', trip: 'Out', ship: 'At the ship' };
// the six orders. text = what they do with it, in one line
const uiTasks: { id: TaskId; icon: string; name: string; text: string }[] = [{ id: 'auto', icon: 'auto', name: 'By itself', text: 'Finds work alone and rests when there is none.' }, { id: 'rest', icon: 'rest', name: 'Rest', text: 'Rests all day, whatever there is to do.' }, { id: 'farm', icon: 'farm', name: 'Garden', text: 'Only the garden. Rests when it is done for today.' }, { id: 'craft', icon: 'craft', name: 'Craft', text: 'Only the bench. Rests when nothing is on it.' }, { id: 'repair', icon: 'repair', name: 'Repair', text: 'Only repairs. Rests when everything is whole.' }, { id: 'scout', icon: 'trip', name: 'Scouts', text: 'Goes out with the scout team, helps at home in between.' }];
// what a building does, for its card. Only where the text of the build tile speaks of the first level
const uiDoes: Partial<Record<StructKind, string>> = { armoury: 'Free ammunition and bombs every evening.', shop: 'Faster crafting. Needed for guns and upgrades.', bunk: 'Beds, so more people can stay.', clinic: 'Faster healing, and first-aid kits every evening.', gen: 'Power for floodlights and sentry guns.' };
const uiGO = 8;   // the hour at which the scout team leaves, ECO_GO in economy.ts
const uiMood = (m: number): string => m < 20 ? 'About to leave' : m < 40 ? 'Low' : m < 65 ? 'Steady' : m < 85 ? 'Good' : 'High';
const uiDanger = ['', 'Quiet', 'Careful', 'Risky', 'Dangerous', 'A gamble'];
// the keys the game itself needs. Everything else can be the key for talking
const uiTaken = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyX', 'KeyC', 'KeyZ', 'KeyB', 'KeyM', 'KeyG', 'KeyU', 'KeyP', 'KeyO', 'KeyY', 'KeyN', 'KeyL', 'KeyT', 'Space', 'Enter', 'NumpadEnter', 'Tab', 'ShiftLeft', 'ShiftRight', 'F3', 'F5', 'F11', 'F12', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'MetaLeft', 'MetaRight', ...'0123456789'.split('').flatMap(d => ['Digit' + d, 'Numpad' + d])]);
const uiKeyName = (c: string): string => c.replace(/^(Key|Digit)/, '').replace(/^(Control|Alt|Shift)(Left|Right)$/, (_, k: string, s: string) => s + ' ' + (k === 'Control' ? 'Ctrl' : k)).replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2');
// Shown under Controls, on a drawn keyboard: what stands on the key, and what it does. The game has to use the same keys. M1, M2, MW = the mouse
type UiKeys = Record<string, [string, string]>;
const uiPicks = (from: number, to: number, l: string, t: string): UiKeys => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => ['Digit' + (from + i), [l, t] as [string, string]]));
const uiBoth: UiKeys = { KeyT: ['Write', 'Write to your friends. Enter sends it. /help lists the cheats'], Tab: ['Players', 'Hold it to see all players, and how loud you hear each of them. On the website, Shift and Tab open your friends and all lobbies'], Escape: ['Menu', 'Opens the menu and closes it again. Alone it stops the game'] };
const uiControls: { night: UiKeys; day: UiKeys } = {
  night: { ...uiBoth, KeyW: ['Forward', 'Walk'], KeyA: ['Left', 'Walk'], KeyS: ['Back', 'Walk'], KeyD: ['Right', 'Walk'], ShiftLeft: ['Run', 'Hold it to run'], ShiftRight: ['Run', 'Hold it to run'], Space: ['Jump', 'Jump, or pull yourself up'], KeyR: ['Reload', 'Reload your gun'], KeyX: ['Shove', 'Shove them back'], KeyZ: ['Crouch', 'Crouch, and get up again. You walk slower and aim better'], KeyE: ['Use', 'Hold it to repair or to help somebody up. Tap it to climb the roof or a tower'], KeyQ: ['Last gun', 'Back to the gun you had before'],
    Digit1: ['Pistol', 'Take the pistol'], Digit2: ['Shotgun', 'Take the shotgun'], Digit3: ['Sub gun', 'Take the submachine gun, once you have made it'], Digit4: ['Rifle', 'Take the army rifle, once you have made it'], Digit5: ['Petrol bomb', 'Take a petrol bomb, then throw it'], Digit6: ['Clock bomb', 'Take a clock bomb, then throw it. It calls them'], Digit7: ['First aid', 'Take a first-aid kit, then hold the left button'],
    KeyC: ['Orders', 'Opens the wheel of orders for your guards. The left button gives the order. Look at one guard first and it is only for them'], KeyF: ['Torch', 'Torch on and off'], F3: ['Director', 'Look into the head of the director'], M1: ['Shoot', 'Shoot, throw, use'], M2: ['Aim', 'Hold it to look over the sights'], MW: ['Next gun', 'The next gun'] },
  day: { ...uiBoth, KeyW: ['Up', 'Move over the post'], KeyA: ['Left', 'Move over the post'], KeyS: ['Down', 'Move over the post'], KeyD: ['Right', 'Move over the post'], KeyQ: ['Turn view', 'Turn the view'], KeyE: ['Turn view', 'Turn the view'], KeyR: ['Turn piece', 'Turn the piece in your hand'], Space: ['Stop the clock', 'Stop the clock, and let it run again'], KeyF: ['Faster', 'Three times as fast, and back'], KeyB: ['Build', 'What you can build. Once more changes to the other pieces'], KeyC: ['Craft', 'What you can make'], KeyM: ['Town', 'The town from above, and back'], ...uiPicks(1, 9, 'Pick', 'Picks what lies open: pieces, orders, things to craft, places in town'),
    KeyG: ['Move', 'Pick up what stands there and put it somewhere else'], KeyX: ['Take down', 'Take pieces down. You get back what they cost'], KeyU: ['Improve', 'Improve the chosen building'], KeyP: ['Next person', 'The next one of your people'], KeyO: ['Scouting', 'Automatic scouting on or off'], KeyY: ['Let in', 'Let the stranger at the gate in'], KeyN: ['Send away', 'Send the stranger at the gate away'], KeyL: ['Radio', 'Everything the radio has said today'], Enter: ['Start the night', 'Start the night. Alone you press it twice'], M1: ['Build', 'Build, or drag for a row of walls. Click a building to change it'], M2: ['Let go', 'Let go of the piece. Hold it to move the view'], MW: ['Zoom', 'Closer, further, up to the whole town'] },
};
// one row after the other: code, width, and what is printed on it if that is not in the code. A code without letters is a gap
const uiBoard: [string, number, string?][][] = [
  [['Escape', 1, 'Esc'], ['', 1], ...[1, 2, 3, 4].map(n => ['F' + n, 1] as [string, number]), ['', 0.5], ...[5, 6, 7, 8].map(n => ['F' + n, 1] as [string, number]), ['', 0.5], ...[9, 10, 11, 12].map(n => ['F' + n, 1] as [string, number])],
  [['Backquote', 1, ' '], ...[...'1234567890'].map(d => ['Digit' + d, 1] as [string, number]), ['Minus', 1, '-'], ['Equal', 1, '='], ['Backspace', 2, ' ']],
  [['Tab', 1.5], ...[...'QWERTYUIOP'].map(c => ['Key' + c, 1] as [string, number]), ['BracketLeft', 1, '['], ['BracketRight', 1, ']'], ['Backslash', 1.5, ' ']],
  [['CapsLock', 1.75, 'Caps'], ...[...'ASDFGHJKL'].map(c => ['Key' + c, 1] as [string, number]), ['Semicolon', 1, ';'], ['Quote', 1, "'"], ['Enter', 2.25]],
  [['ShiftLeft', 2.25, 'Shift'], ...[...'ZXCVBNM'].map(c => ['Key' + c, 1] as [string, number]), ['Comma', 1, ','], ['Period', 1, '.'], ['Slash', 1, '/'], ['ShiftRight', 2.75, 'Shift']],
  [['ControlLeft', 1.25, 'Ctrl'], ['MetaLeft', 1.25, ' '], ['AltLeft', 1.25, 'Alt'], ['Space', 6.25], ['AltRight', 1.25, 'Alt'], ['MetaRight', 1.25, ' '], ['ContextMenu', 1.25, ' '], ['ControlRight', 1.25, 'Ctrl']]];

// ---------------------------------------------------------------- the poster picture: fog, the post, the crowd
const uiScene = (kind: 'menu' | 'lost' | 'won'): string => {
  let s = 7; const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const lampY = kind === 'menu' ? 56 : kind === 'won' ? 98 : 72, sky = kind === 'won' ? '#C9BC9C' : '#1C313D', fog = kind === 'won' ? ['#B5AE95', '#93A09A'] : ['#28444F', '#355963'], lit = kind === 'lost' ? '#12161C' : '#F4A62A';
  // one of them, seen from the side: arms out, head forward, coat in rags. d = 1 looks right, f = where the feet stand
  const man = (x: number, f: number, k: number, d: number, eye = false): string => {
    const tilt = (r() * 9 - 1) / 57.3, c = Math.cos(tilt), n = Math.sin(tilt), a = r() * 26 - 15, b = a + 8 + r() * 14, hang = r() < 0.22, step = r() * 8;
    const p = (...q: number[]): string => { let o = ''; for (let i = 0; i < q.length; i += 2) o += (i ? 'L' : 'M') + (x + (q[i] * c - q[i + 1] * n) * k * d).toFixed(1) + ' ' + (f + (q[i] * n + q[i + 1] * c) * k).toFixed(1); return o + 'z'; };
    if (eye) return p(24, -122, 29, -121.5, 28.5, -118, 24, -118.5);
    const arm = (h: number, w: number): string => p(8, -103, 30, -101 + h * 0.4, 47, -99 + h, 63, -106 + h, 70, -112 + h, 69, -105 + h, 78, -107 + h, 71, -100 + h, 77, -96 + h, 66, -96 + h, 48, -99 + h + w, 28, -101 + h * 0.4 + w, 10, -86);
    return p(13, -104, 11, -118, 15, -128, 25, -131, 32, -125, 32, -118, 35, -115, 31, -112, 30, -105, 22, -103) + p(2, -104, 15, -109, 26, -101, 26, -84, 20, -60, 24, -40, 16, -47, 11, -35, 4, -46, -4, -33, -7, -45, -16, -42, -10, -64, -8, -92)
      + arm(a, 11) + (hang ? p(0, -100, 12, -98, 16, -74, 24, -52, 20, -42, 15, -50, 11, -46, 4, -70) : arm(b, 10)) + p(2, -52, 18, -52, 25 + step, -28, 22 + step, -6, 33 + step, -1, 33 + step, 1, 12 + step, 1, 12 + step, -28) + p(-9, -52, 6, -52, 2, -28, -15 - step, -8, -11 - step, 1, -29 - step, -4, -27 - step, -10, -12, -30);
  };
  // they come from both sides and look at the light
  let far = '', near = '', eyes = ''; const row = (n: number, gap: number, put: (x: number, d: number) => void): void => { for (let i = 0; i < n; i++) { const x = (i + 0.3 + r() * 0.5) / n * 640; if (Math.abs(x - 340) > gap) put(x, x < 340 ? 1 : -1); } };
  row(kind === 'lost' ? 26 : 30, kind === 'lost' ? 12 : 142, (x, d) => { const z = r(); far += man(x, 248 + z * 26, 0.4 + z * 0.13, d); });
  row(12, kind === 'lost' ? 20 : 66, (x, d) => { const f = (kind === 'lost' ? 366 : 398) + r() * 34 - Math.abs(x - 340) * 0.07, k = 0.98 + r() * 0.2, keep = s; near += man(x, f, k, d); const after = s; s = keep; eyes += man(x, f, k, d, true); s = after; });
  const post = '<path fill="#12161C" d="M214 128h250v22H214zM228 150h9v84h-9zM440 150h9v84h-9zM300 160h112v74H300zM256 176h24v58h-24zM330 128v-26h64v26zM470 234V' + (lampY + 4) + 'h5V234z"/>'
    + '<path fill="' + lit + '" d="M312 172h26v26h-26zM344 172h26v26h-26zM378 172h22v62h-22zM240 150h38v6h-38zM404 150h30v6h-30zM260 182h16v12h-16zM338 108h48v13h-48z"/><path fill="#12161C" d="M324 172h2v26h-2zM312 184h26v2h-26zM356 172h2v26h-2zM344 184h26v2h-26z"/><path fill="' + lit + '" d="M462 ' + lampY + 'h22v9h-22z"/>';
  const hills = 'M0 150L60 120 130 138 190 104 262 132 330 96 420 126 500 92 570 120 640 100V340H0z', houses = 'M0 196V160l18-14 18 14v-4h22v-16l16-12 16 12v26h34v-14l20-14 20 14v40h60v80H0zM640 200V150l-18-14-18 14v8h-20v-20l-16-12-16 12v28h-30v-8l-20-14v60h138z';
  return '<path fill="' + sky + '" d="M0 0h640v340H0z"/>' + (kind === 'won' ? '<path fill="#E8DCC0" d="M320 30l52 14 38 38 14 52-14 52H230l-14-52 14-52 38-38z"/>' : '') + '<path fill="' + fog[0] + '" d="' + hills + '"/><path fill="' + fog[1] + '" d="' + houses + '"/>'
    + (kind === 'won' ? '' : '<path fill="#4F7C84" d="M0 214l90-6 130 5 150-8 140 7 130-6v60H0z"/>') + post + (kind === 'won' ? '<path fill="#12161C" d="M0 234h640v106H0z"/>' : '<path fill="#1C313D" d="' + far + '"/><path fill="#1C313D" d="M0 258h640v84H0z"/><path fill="#12161C" d="' + near + '"/><path fill="#D63B26" d="' + eyes + '"/>');
};

// ---------------------------------------------------------------- the look. "14u" = 14 px at 1080p, "14h" = the same for whole-page sheets. No letters under 12.5 px
const uiGrain = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .2 0 0 0 0 .16 0 0 0 0 .1 0 0 0 .5 -.17"/></filter><rect width="220" height="220" filter="url(#g)"/></svg>') + '")';
export const uiLook = (css: string): string => css.replace(/var\(--grain\)/g, uiGrain).replace(/(font-size:|font:\d+ )(\d*\.?\d+)([uh])/g, (_, f, n, k) => f + 'max(12.5px,calc(var(--' + k + ')*' + n + '))').replace(/(-?\d*\.?\d+)([uh])\b/g, (_, n, k) => 'calc(var(--' + k + ')*' + n + ')');
const uiCss = uiLook(`
.ui-root{--ink:#12161C;--night:#1C313D;--mist:#4F7C84;--bone:#E8DCC0;--bone2:#CFC2A2;--rule:#A2977C;--red:#D63B26;--redt:#B52C19;--amber:#F4A62A;--moss:#6F7F4B;--rust:#8C4A2F;
 position:absolute;inset:0;overflow:hidden;pointer-events:none;font:400 15u/1.25 Bahnschrift,"DIN Condensed","Arial Narrow",sans-serif;color:var(--ink);user-select:none;-webkit-user-select:none;font-variant-numeric:tabular-nums}
.ui-root *{box-sizing:border-box;margin:0;padding:0}
.ui-root .ui-on{pointer-events:auto}
.ui-layer{position:absolute;inset:0;isolation:isolate}
.ui-ic{width:1.35em;height:1.35em;flex:none;display:block}.ui-icw{width:2.7em;height:1.01em}
.ui-root button{font:inherit;color:inherit;background:none;border:0;text-align:left;cursor:pointer;border-radius:0}
.ui-root button:disabled{cursor:default}
.ui-root button:focus-visible,.ui-range:focus-visible{outline:3u solid var(--mist);outline-offset:1u}
.ui-root h1,.ui-root h2,.ui-root h3,.ui-root h4,.ui-root b{font-stretch:75%;font-weight:700}
.ui-root h4{font-size:16u;line-height:1.2;border-bottom:2u solid var(--ink);padding-bottom:3u;margin-bottom:7u}
.ui-root small{font-size:14u}
.ui-root em{font-style:normal}
.ui-root kbd.ui-key{font-size:12u;padding:1u 4u;border-width:1.300u;margin-left:auto;opacity:.72;align-self:center}.ui-root .ui-tab .ui-key,.ui-root .ui-rem .ui-key{margin-left:2u}.ui-root .ui-tab .ui-ic{width:22u;height:22u}.ui-root .ui-tile .ui-num{position:absolute;left:5u;top:5u;margin:0}.ui-root .ui-job .ui-num{position:absolute;left:4u;top:4u;margin:0}.ui-job,.ui-plab{position:relative}.ui-root .ui-plab .ui-num{position:absolute;left:2u;top:2u;margin:0;color:var(--bone);font-size:11u;padding:0 3u}.ui-root .ui-opt .ui-key{margin-left:6u}.ui-hitk{filter:brightness(1.25)}
.ui-root .ui-start .ui-key{position:absolute;right:9u;bottom:7u;font-size:13u}
.ui-root kbd{font:700 15u/1 Bahnschrift,sans-serif;font-stretch:75%;display:inline-block;border:2u solid currentColor;padding:3u 6u;white-space:pre}
.ui-strip,.ui-people .ui-phd,.ui-card,.ui-pbody,.ui-tab,.ui-full,.ui-visit,.ui-radio,.ui-sheet,.ui-poster,.ui-form{background:var(--bone) var(--grain)}
.ui-root ::-webkit-scrollbar{width:9u}.ui-root ::-webkit-scrollbar-track{background:var(--bone2)}.ui-root ::-webkit-scrollbar-thumb{background:var(--ink);border:2u solid var(--bone2)}
.ui-bad{color:var(--redt)}
.ui-err{color:var(--redt);font-weight:700;font-stretch:87%;min-height:0}.ui-err:empty{display:none}
.ui-bar,.ui-nbar{display:block;position:relative;height:7u;background:var(--bone2);box-shadow:inset 0 0 0 1u var(--ink);overflow:hidden}.ui-bar i{display:block;height:100%;background:var(--ink)}
.ui-bar.ui-hp i{background:var(--moss)}.ui-hurt .ui-bar.ui-hp i,.ui-sad .ui-bar.ui-mood i{background:var(--red)}
.ui-costs{display:flex;flex-wrap:wrap;gap:1u 9u}.ui-res{display:inline-flex;align-items:center;gap:3u;font-weight:600;font-stretch:80%;white-space:nowrap}.ui-res .ui-ic{width:1.15em;height:1.15em}.ui-res .ui-icw{width:2.3em}
.ui-few{color:var(--redt)}
.ui-role{display:flex;align-items:center;justify-content:center;background:var(--ink);color:var(--bone);flex:none}
.ui-slab{display:inline-flex;align-items:center;justify-content:center;gap:10u;background:var(--ink)!important;color:var(--bone)!important;font-size:19u!important;font-weight:700!important;font-stretch:75%;padding:9u 18u;transition:transform .12s,background-color .12s}
.ui-slab:hover:not(:disabled){background:var(--night)!important;transform:translateY(-2u)}.ui-slab:active:not(:disabled){transform:translateY(1u)}
.ui-slab.ui-ghost{background:none!important;color:var(--ink)!important;box-shadow:inset 0 0 0 2u var(--ink)}.ui-slab.ui-ghost:hover{background:var(--bone2)!important}
.ui-slab.ui-wide{width:100%}.ui-slab:disabled{background:var(--bone2)!important;color:#5d563f!important}.ui-slab.ui-sel:disabled{background:var(--amber)!important;color:var(--ink)!important}
.ui-x{padding:6u!important;font-size:14u!important;line-height:0}.ui-x:hover{background:var(--ink)!important;color:var(--bone)!important}
/* menu */
.ui-poster{position:absolute;left:0;top:0;bottom:0;width:600h;display:flex;flex-direction:column;-webkit-mask:radial-gradient(circle at 100% 50%,transparent 5h,#000 5.500h) 0 0/100% 20h repeat-y}
.ui-ppad{padding:30h 46h 0 46h;position:relative;flex:1;display:flex;flex-direction:column}
.ui-phead{display:flex;justify-content:space-between;font-size:20h;font-weight:600;font-stretch:80%;border-top:6h solid var(--ink);border-bottom:2h solid var(--ink);padding:6h 0 5h}
.ui-title{font-size:273h;line-height:.735;letter-spacing:-.012em;margin:26h 0 0 -10h!important;white-space:nowrap}.ui-title>span{display:block}
.ui-logo{flex:none;width:420h;margin:0 0 44h!important;line-height:0}.ui-logop{display:block;width:100%;height:auto}
.ui-poster nav{display:flex;flex-direction:column}.ui-menu .ui-ppad:before,.ui-menu .ui-ppad:after{content:"";flex:1}.ui-menu .ui-ppad{padding:30h 56h;min-height:0}
@media(max-height:480px){.ui-menu .ui-scene{display:none}.ui-logo{width:320h;margin-bottom:34h!important}.ui-menu .ui-ppad{padding-top:24h;padding-bottom:24h}.ui-root .ui-menu .ui-poster .ui-mbt.ui-main{font-size:36h!important;white-space:nowrap}.ui-root .ui-menu .ui-poster .ui-mbt.ui-main>small{font-size:17h!important;padding:6h 8h 3h}}
.ui-menu .ui-poster nav{gap:4h}.ui-root .ui-menu .ui-poster .ui-mbt{position:relative;display:flex;align-items:center;justify-content:space-between;height:58h;padding:0 14h 0 0!important;margin:0!important;border:0!important;background:none!important;color:var(--ink)!important;font-size:34h!important;text-align:left;transition:padding .13s,margin .13s,color .13s}
.ui-mbt>small:empty{display:none}.ui-mbt>span,.ui-mbt>small{position:relative;line-height:1;padding-top:4h}.ui-root .ui-mbt:before{content:"";position:absolute;left:-56h;top:9h;bottom:9h;width:0;background:var(--amber);transition:width .16s cubic-bezier(.2,.8,.3,1),top .1s,bottom .1s}
.ui-root .ui-menu .ui-poster .ui-mbt.ui-main{height:70h;font-size:46h!important}.ui-root .ui-mbt.ui-main:before{width:40h}.ui-root .ui-menu .ui-poster .ui-mbt.ui-main>small{font-size:20h!important;font-weight:700;background:var(--ink);color:var(--bone);padding:7h 11h 4h}
.ui-root .ui-menu .ui-poster .ui-mbt.ui-less{height:44h;font-size:24h!important;color:#2C4A53!important}.ui-root .ui-mbt:not(.ui-less)+.ui-less{margin-top:47h!important}.ui-root .ui-mbt:not(.ui-less)+.ui-less:after{content:"";position:absolute;left:0;top:-23h;width:72h;height:3h;background:var(--ink)}
.ui-root .ui-menu .ui-poster .ui-mbt:hover:not(:disabled){padding-left:12h!important;margin-right:-12h!important;color:var(--ink)!important}.ui-root .ui-mbt:hover:not(:disabled):before,.ui-root .ui-mbt.ui-sel:before{width:56h}.ui-root .ui-menu .ui-poster nav .ui-mbt.ui-sel:before{top:0;bottom:0;width:calc(100% + 56h)}.ui-root .ui-menu .ui-poster .ui-mbt.ui-sel{padding-left:12h!important;background:none!important;color:var(--ink)!important}.ui-root .ui-menu .ui-poster .ui-mbt.ui-sel:hover:not(:disabled){background:none!important;padding-left:22h!important;margin-right:-10h!important}.ui-root .ui-menu nav:is(:hover,:has(.ui-sel)) .ui-mbt.ui-main:not(:hover):not(.ui-sel):before{width:0}
.ui-ask{display:flex;flex-direction:column;align-items:flex-start;gap:14h}.ui-ask h3{font-size:28h}.ui-ask .ui-namei{width:100%}.ui-ask .ui-slab{font-size:26h!important;padding:10h 34h!important}


.ui-crew{display:flex;flex-direction:column;align-items:flex-start;gap:20h;max-width:700h;font-size:19h}.ui-crew .ui-togcb{width:100%}.ui-psheet nav .ui-mi{flex-wrap:wrap}.ui-psheet nav .ui-mi>*{white-space:nowrap}.ui-mic p:empty,.ui-lnk small:empty,.ui-srt small:empty,.ui-about p:empty,.ui-pwait:empty{display:none}
.ui-namei{min-width:0;font:700 24h/1.1 Bahnschrift,sans-serif;font-stretch:80%;color:var(--ink);background:var(--bone2);border:2h solid var(--ink);padding:6h 10h;outline:none;user-select:text}.ui-namei:focus{box-shadow:0 0 0 3h var(--amber)}.ui-setr .ui-namei{grid-column:2/4;font-size:20h}
.ui-mi{display:flex;justify-content:space-between;align-items:baseline;font-size:28h!important;font-weight:700!important;font-stretch:75%;padding:4h 8h!important;margin:0 -8h!important;border-top:2h solid var(--ink)!important;transition:padding .13s}
.ui-mi small{font-size:20h!important;font-weight:400}.ui-mi:hover:not(:disabled){background:var(--ink)!important;color:var(--bone)!important;padding-left:18h!important}.ui-mi.ui-sel{background:var(--amber)!important;color:var(--ink)!important}.ui-mi:disabled{color:#776d52!important}
.ui-scene{display:block;width:100%;flex:none}
.ui-sheet{position:absolute;left:640h;bottom:60h;width:700h;max-height:calc(100% - 120h);padding:26h 32h 32h;display:flex;flex-direction:column;overflow:hidden}
.ui-sheet header{display:flex;justify-content:space-between;align-items:center;border-bottom:4h solid var(--ink);margin-bottom:18h;padding-bottom:6h}.ui-sheet h2{font-size:42h;line-height:1}
.ui-diff{position:relative;display:block;width:100%;padding:12h 14h 13h 14h!important;border-bottom:2h solid var(--ink)!important;font-size:19h!important}.ui-diff h3{font-size:34h;line-height:1.1}.ui-diff p{margin-bottom:7h!important}.ui-diff em{position:absolute;right:14h;top:16h;font-weight:600;font-stretch:80%;display:flex;align-items:center;gap:4h}.ui-diff em .ui-ic{width:24h;height:24h}.ui-pale{opacity:.25}.ui-diff .ui-costs{gap:2h 13h;font-size:18h}.ui-over1{position:relative;font-size:19h;font-weight:600;padding:0 0 14h 14h!important;margin-top:-6h!important}.ui-actx{font-size:19h;font-weight:600;margin:8h 0 4h!important}.ui-over1:before{content:"";display:block;height:12h;margin:0 0 9h -14h;background:repeating-linear-gradient(115deg,var(--amber) 0 13h,var(--ink) 13h 26h)}.ui-diff .ui-go{position:absolute;right:18h;bottom:12h;width:30h;height:30h;transform:rotate(90deg);opacity:0}
.ui-diff:hover{background:var(--ink)!important;color:var(--bone)!important}.ui-diff:hover .ui-go{opacity:1}
.ui-set{display:flex;flex-direction:column;gap:4h}.ui-setr{display:grid;grid-template-columns:150h 1fr 96h;align-items:center;gap:14h;font-size:19h;min-height:44h;border-bottom:1h solid var(--rule)}.ui-setv{text-align:right;font-size:20h}
.ui-range{appearance:none;-webkit-appearance:none;width:100%;height:24h;background:none;cursor:pointer}.ui-range::-webkit-slider-runnable-track{height:8h;background:linear-gradient(to right,var(--ink) var(--f,50%),var(--bone2) var(--f,50%));box-shadow:0 0 0 1.500h var(--ink)}.ui-range::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:14h;height:26h;margin-top:-9h;background:var(--ink);box-shadow:0 0 0 3h var(--bone)}
.ui-seg{grid-column:2/4;display:flex;box-shadow:inset 0 0 0 2h var(--ink)}.ui-seg button{flex:1;text-align:center!important;padding:6h 4h!important;font-stretch:80%!important}.ui-seg button+button{border-left:2h solid var(--ink)!important}.ui-seg button:hover{background:var(--bone2)!important}.ui-seg .ui-sel{background:var(--amber)!important;font-weight:700!important}
.ui-sheet.ui-wide{width:1210h;left:min(640h,calc(100% - 1234h))}.ui-psheet .ui-set{max-width:700h}.ui-ktabs{display:flex;gap:6h;border-bottom:3h solid var(--ink);margin-bottom:14h}.ui-root .ui-ktab{display:flex;align-items:center;gap:9h;font-size:23h;font-weight:700;font-stretch:75%;padding:8h 24h 7h 18h;background:var(--bone2);clip-path:polygon(0 0,calc(100% - 12h) 0,100% 12h,100% 100%,0 100%)}.ui-root .ui-ktab .ui-ic{width:23h;height:23h}.ui-root .ui-ktab:hover{background:#dccfae}.ui-root .ui-ktab.ui-sel{background:var(--ink);color:var(--bone)}
.ui-kbox{display:flex;flex-direction:column;gap:5h}.ui-krow{display:flex;gap:5h}.ui-krow:first-child{margin-bottom:9h}.ui-kkey,.ui-kgap{width:calc(var(--w)*76h - 5h);flex:none;height:max(66h,51px)}.ui-krow:first-child>*{height:max(50h,38px)}@media (max-width:1400px){.ui-root .ui-kkey i{font-size:11.3px;letter-spacing:-.045em}.ui-root .ui-kkey{padding-left:3px;padding-right:2px}}@media (max-width:1150px){.ui-root .ui-kkey i{font-size:10px}}.ui-kkey{border:2h solid #14181e40;color:#14181e70;padding:5h 6h;line-height:1.02;overflow:hidden}.ui-kkey b{display:block;font-size:17h;font-weight:700;font-stretch:80%}.ui-kkey.ui-on{background:var(--amber);border-color:var(--ink);color:var(--ink);box-shadow:0 3h 0 var(--ink)}.ui-kkey.ui-on b{font-size:20h}.ui-kkey i{display:block;font-style:normal;font-size:16h;font-weight:600;font-stretch:75%;margin-top:2h}.ui-krow:first-child .ui-kkey i{margin-top:0}.ui-kkey.ui-on:hover{background:var(--ink);color:var(--amber)}
.ui-kfoot{display:grid;grid-template-columns:auto 270h 1fr;gap:22h;align-items:center;margin-top:16h}.ui-kmouse svg{display:block;height:124h;width:86h}.ui-kmouse path,.ui-kmouse rect{fill:none;stroke:var(--ink);stroke-width:3}.ui-kmouse .on{fill:var(--amber)}.ui-kmr{display:flex;justify-content:space-between;gap:10h;font-size:19h;padding:7h 6h;border-bottom:1h solid var(--rule)}.ui-kmr:hover{background:var(--ink);color:var(--amber)}.ui-ksay{align-self:stretch;background:var(--ink);color:var(--bone);padding:14h 20h;display:flex;flex-direction:column;justify-content:center;min-height:96h}.ui-ksay b{font-size:26h;line-height:1.1;font-stretch:75%;color:var(--amber)}.ui-ksay b:empty{display:none}.ui-ksay p{margin:0;font-size:20h;line-height:1.25}
.ui-credits{font-size:18h;line-height:1.4;overflow-wrap:anywhere;overflow-y:auto;max-height:620h;padding-right:14h!important;user-select:text;-webkit-user-select:text}.ui-maker{display:flex;flex-direction:column;padding-bottom:12h;border-bottom:3h solid var(--ink)}.ui-maker b{font-size:38h;line-height:1.15;font-weight:700}.ui-credits h4{font-size:21h!important;margin-top:18h!important}.ui-credits h4:first-child{margin-top:0!important}.ui-credits p{border-bottom:1h solid var(--rule);padding:4h 0!important}
/* day */
.ui-strip{position:absolute;left:0;right:0;top:0;height:62u;padding:0 12u 7u 0;display:flex;align-items:stretch;-webkit-mask:radial-gradient(circle at 50% 100%,transparent 3.500u,#000 4u) 0 0/14u 100% repeat-x}
.ui-dayn{background:var(--ink);color:var(--bone);padding:0 16u;display:flex;flex-direction:column;justify-content:center;min-width:104u}.ui-dayn b{font-size:27u;line-height:1}.ui-dayn small{line-height:1.1;font-stretch:80%}.ui-dayn small,.ui-dayn b,.ui-stk small,.ui-stk b{white-space:nowrap}
.ui-time{display:flex;align-items:center;gap:22u;padding:0 22u 0 14u;position:relative}.ui-clk{font-size:31u;min-width:66u}
.ui-sunl{position:relative;width:170u;height:3u;background:var(--rule)}.ui-sundone{position:absolute;left:0;top:0;height:3u;background:var(--ink)}.ui-sundusk{position:absolute;right:0;top:-5u;width:8.33%;height:13u;background:repeating-linear-gradient(115deg,var(--ink) 0 3u,transparent 3u 6u)}.ui-sunm{position:absolute;top:50%;width:26u;height:26u;margin:-13u 0 0 -13u}
.ui-time .ui-sunm{color:var(--ink);paint-order:stroke;stroke:var(--bone);stroke-width:3}
.ui-dusk{position:absolute;left:102u;bottom:0;font-size:14u;line-height:1.1;font-weight:700;font-stretch:80%;color:var(--redt)}
.ui-spds{display:flex;align-items:center;border-left:2u solid var(--ink);border-right:2u solid var(--ink)}.ui-spd{height:100%;padding:0 13u!important;font-size:15u!important}.ui-spd:hover{background:var(--bone2)!important}.ui-spd.ui-sel{background:var(--amber)!important}
.ui-stock{display:flex;align-items:stretch}.ui-stk{position:relative;display:grid;grid-template-columns:auto auto;grid-template-rows:auto auto;column-gap:8u;align-content:center;justify-content:start;padding:0 16u;min-width:104u;border-right:1u solid var(--rule)}.ui-stk .ui-ic{grid-row:1/3;width:30u;height:30u;align-self:center}.ui-stk b{font-size:24u;line-height:1}.ui-stk small{line-height:1.05;font-stretch:80%}.ui-stk:last-child{border:0}
.ui-delta{position:absolute;left:54u;right:2u;bottom:6u;padding-bottom:2u;line-height:1.05;background:var(--bone);font-style:normal;font-weight:700;font-size:16u;opacity:0;color:#55643a}.ui-delta.ui-bad{color:var(--redt)}.ui-right{margin-left:auto;border-left:2u solid var(--ink)}
.ui-people{position:absolute;left:12u;top:74u;width:228u;max-height:calc(100% - 86u);display:flex;flex-direction:column;pointer-events:none!important}.ui-people>*{pointer-events:auto}
.ui-phd{align-self:flex-start;padding:4u 12u 3u;display:flex;gap:8u;font-size:16u}.ui-plist{display:flex;flex-direction:column;gap:5u;overflow-y:auto;overflow-x:hidden}
.ui-root .ui-card{display:flex;position:relative;flex:none;height:72u;background:var(--bone) var(--grain);transition:transform .13s;width:216u}.ui-card:hover{transform:translateX(6u)}.ui-card.ui-open{transform:translateX(12u)}
.ui-card .ui-role{width:44u;font-size:22u}.ui-cb{flex:1;min-width:0;padding:4u 9u 6u;display:flex;flex-direction:column;justify-content:space-between}.ui-cn{display:flex;align-items:baseline;gap:7u;border-bottom:1u solid var(--rule)}.ui-cn b{font-size:21u;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ui-cn small{font-stretch:80%;white-space:nowrap}
.ui-cj{display:flex;align-items:center;gap:6u;font-size:14u;font-stretch:87%;white-space:nowrap}.ui-cj .ui-ic{width:16u;height:16u}.ui-ord{margin-left:auto;display:flex;align-items:center;font-stretch:75%;font-weight:600;line-height:1;padding:1u 5u;box-shadow:inset 0 0 0 1u var(--ink)}.ui-ord.ui-team2{box-shadow:none;padding:0}.ui-bars{display:grid;grid-template-columns:11u 1.6fr 13u 1fr;gap:4u;align-items:center}.ui-bars .ui-ic{width:100%;height:auto;aspect-ratio:1}.ui-bars .ui-bar{height:8u}.ui-bars svg:nth-child(3){margin-left:1u}.ui-sad .ui-bars svg:nth-child(3){color:var(--redt)}.ui-sad .ui-bar.ui-mood i{min-width:5u}
.ui-card>em{display:none;position:absolute;right:0;top:0;background:var(--amber);font-weight:700;font-size:14u;font-stretch:80%;padding:1u 7u}.ui-card.ui-you>em{display:block}.ui-card.ui-you .ui-role{background:var(--amber);color:var(--ink)}.ui-card.ui-out .ui-cb,.ui-card.ui-out .ui-role{opacity:.72}.ui-card.ui-hurt .ui-cj{color:var(--redt);font-weight:700}
.ui-tight .ui-plist{gap:3u}.ui-tight .ui-card{height:62u}
.ui-full{position:absolute;left:256u;top:106u;width:306u;padding:14u;display:flex;flex-direction:column;gap:9u}.ui-full header,.ui-hd{display:flex;align-items:center;gap:11u;border-bottom:3u solid var(--ink);padding-bottom:8u}.ui-full header .ui-role,.ui-hd .ui-role{width:40u;height:40u;font-size:21u}.ui-full h2,.ui-hd h2{font-size:30u;line-height:1;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ui-frow{display:grid;grid-template-columns:52u 1fr 92u;gap:8u;align-items:center}.ui-frow b{text-align:right}.ui-fnum{display:flex;gap:22u}.ui-fnum b{font-size:19u}.ui-full h4{margin:0!important}
.ui-jobs{display:grid;grid-template-columns:repeat(3,1fr);gap:4u}.ui-job{display:flex;flex-direction:column;align-items:center;gap:4u;padding:7u 0 5u!important;font-stretch:80%!important;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-job .ui-ic{width:24u;height:24u}.ui-job:hover:not(:disabled){background:var(--bone2)!important}.ui-job.ui-sel{background:var(--amber)!important;font-weight:700!important}.ui-job:disabled:not(.ui-sel){opacity:.42}
.ui-side{position:absolute;right:12u;top:74u;width:326u;max-height:calc(100% - 200u);display:flex;flex-direction:column;pointer-events:none!important}.ui-side>*{pointer-events:auto}
.ui-tabs{display:flex;gap:4u;pointer-events:none}.ui-root .ui-tab{pointer-events:auto;flex:1 1 auto;min-width:0;display:flex;align-items:center;justify-content:center;gap:5u;font-weight:700;font-stretch:75%;font-size:18u;padding:7u 9u 6u 7u;background:var(--bone2) var(--grain);clip-path:polygon(0 0,calc(100% - 10u) 0,100% 10u,100% 100%,0 100%)}.ui-tab:hover{background-color:#dccfae!important}.ui-tab.ui-sel{background-color:var(--bone)!important;box-shadow:inset 0 5u 0 var(--amber)}
.ui-pbody{overflow-y:auto;overflow-x:hidden;min-height:0}.ui-pane{padding:12u;display:flex;flex-direction:column;gap:11u}
.ui-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:5u}.ui-tile{position:relative;display:flex;flex-direction:column;align-items:center;gap:3u;padding:8u 3u 6u!important;box-shadow:inset 0 0 0 1.500u var(--ink);min-height:90u;text-align:center!important;transition:transform .12s}.ui-tile>.ui-ic{width:36u;height:36u}.ui-tile>span{line-height:1.05;font-weight:600;font-stretch:78%}.ui-tile .ui-costs{justify-content:center;margin-top:auto;gap:1u 7u}
.ui-tile:hover:not(:disabled),.ui-row:hover:not(:disabled){background:var(--bone2)!important}.ui-tile.ui-sel{background:var(--amber)!important;box-shadow:inset 0 0 0 3u var(--ink)}
.ui-poor>.ui-ic,.ui-poor>span:not(.ui-costs),.ui-poor .ui-res:not(.ui-few){opacity:.45}
.ui-rems{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5u}.ui-rem{display:flex;align-items:center;justify-content:center;gap:6u;padding:7u 4u!important;font-weight:700!important;font-stretch:80%;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-rem .ui-ic{width:16u;height:16u}.ui-rem kbd{padding:1u 4u!important;font-size:14u!important;border-width:1.500u!important}.ui-rem:hover:not(:disabled){background:var(--bone2)!important}.ui-rem.ui-sel{background:var(--amber)!important}.ui-rem:disabled{opacity:.42}
.ui-about{position:sticky;bottom:0;z-index:1;min-height:92u;margin:0 -12u -12u!important;padding:9u 12u 10u!important;background:var(--bone) var(--grain);box-shadow:inset 0 2u 0 var(--ink)}.ui-about b{font-size:18u}
.ui-own{position:absolute;right:7u;top:5u;font-weight:700;font-stretch:80%}.ui-row{position:relative;display:grid;grid-template-columns:44u 1fr auto;gap:0 10u;align-items:center;width:100%;padding:6u 6u!important;border-bottom:1u solid var(--rule)!important;min-height:49u}.ui-row>.ui-ic{width:30u;height:30u;justify-self:center}.ui-row>.ui-icw{width:44u;height:17u}.ui-rn{display:flex;flex-direction:column;line-height:1.12}.ui-rn>span{font-weight:700;font-stretch:78%;font-size:16u}.ui-rn small{font-stretch:80%}.ui-row .ui-costs{flex-direction:column;align-items:flex-start;min-width:44u}.ui-row .ui-own{position:static;grid-column:3;grid-row:1}
.ui-row.ui-done .ui-costs,.ui-row.ui-busy .ui-costs{display:none}.ui-row.ui-done .ui-own{box-shadow:inset 0 0 0 2u var(--ink);padding:2u 8u;transform:rotate(-5deg)}.ui-row:not(.ui-done) .ui-own{display:none}.ui-row.ui-done{opacity:.6}.ui-why{grid-column:2/4;font-size:14u;font-weight:700;font-stretch:80%;color:var(--redt)}.ui-busy .ui-why{color:inherit}.ui-why:empty{display:none}
.ui-float{position:sticky;top:0;z-index:2;background:var(--bone) var(--grain);margin:0 -12u!important;padding:7u 12u!important;box-shadow:inset 0 -2u 0 var(--redt)}
.ui-q{display:grid;grid-template-columns:24u 1fr auto auto;gap:3u 8u;align-items:center;margin-bottom:6u}.ui-q .ui-ic{width:20u;height:20u}.ui-q>.ui-icw{width:24u;height:12u}.ui-q .ui-x .ui-ic{width:11u;height:11u}.ui-q>span{font-weight:600;font-stretch:80%}.ui-q .ui-bar{grid-column:1/5}.ui-note{font-size:14u;line-height:1.2}
.ui-pips{display:flex;gap:2u}.ui-pips i{width:8u;height:8u;background:#b5a984}.ui-pips i.ui-on1{background:var(--red)}
.ui-sendb{position:sticky;bottom:0;margin:-4u -12u -12u;padding:4u 12u 12u;background:var(--bone) var(--grain)}.ui-sendb button{width:100%;box-sizing:border-box}.ui-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:4u}.ui-chips.ui-two2{grid-template-columns:1fr 1fr}.ui-chip{display:flex;align-items:center;gap:4u;padding:4u 5u!important;font-weight:600!important;font-stretch:75%;box-shadow:inset 0 0 0 1.500u var(--ink);overflow:hidden;white-space:nowrap}.ui-chip span{overflow:hidden;text-overflow:ellipsis}.ui-pane>h4{margin:0!important}.ui-chip .ui-ic{width:15u;height:15u}.ui-chip:hover:not(:disabled){background:var(--bone2)!important}.ui-chip.ui-sel{background:var(--amber)!important}.ui-chip:disabled{opacity:.42}
.ui-frs{display:grid;grid-template-columns:1fr 1fr;gap:3u 18u}.ui-fr{display:flex;align-items:center;gap:6u;border-bottom:1u solid var(--rule)}.ui-fr .ui-ic{width:15u;height:15u}.ui-fr span{font-stretch:78%}.ui-fr b{margin-left:auto;font-size:17u}.ui-fc{display:flex;flex-direction:column;gap:8u}.ui-fc.ui-none>:not(.ui-note){display:none}
.ui-pane2,.ui-arm{display:flex;flex-direction:column;gap:9u}.ui-arm{gap:6u}.ui-arm .ui-srow:nth-child(5),.ui-grp .ui-srow:last-child{border-bottom:0}.ui-pane hr{border:0;border-top:1u solid var(--rule);margin:2u 0}
/* the card of a building. Rows with minus and plus, a choice of a few, boxes to tick */
.ui-lvl{display:flex;gap:4u}.ui-lvl i{flex:1;height:9u;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-lvl i.ui-on1{background:var(--ink)}.ui-gain{font-size:18u;line-height:1.15;font-weight:700;font-stretch:78%}.ui-root .ui-h4r{display:flex;justify-content:space-between;align-items:baseline;gap:10u}.ui-h4r span{font-weight:600;font-stretch:80%;font-size:15u;white-space:nowrap}
.ui-srow{display:grid;grid-template-columns:32u 1fr auto;gap:0 9u;align-items:center;padding:6u 0;border-bottom:1u solid var(--rule)}.ui-srow>.ui-ic{width:28u;height:28u;justify-self:center}.ui-srt{display:flex;flex-direction:column;gap:1u;min-width:0;line-height:1.14}.ui-srt b{font-size:17u;font-stretch:78%}.ui-srt small{font-stretch:80%}.ui-srt .ui-costs{font-size:14u;margin-top:1u}
.ui-step{display:grid;grid-template-columns:28u 27u 28u;align-items:center;text-align:center}.ui-step b{font-size:22u;line-height:1}.ui-root .ui-stb{width:28u;height:28u;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-stb .ui-ic{width:12u;height:12u}.ui-root .ui-stb:hover:not(:disabled){background:var(--bone2)}.ui-stb:disabled{opacity:.35}.ui-step.ui-fix .ui-stb{visibility:hidden}.ui-quiet>.ui-ic,.ui-quiet .ui-srt{opacity:.55}
.ui-opts{display:flex;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-root .ui-opt{flex:1 1 auto;display:flex;align-items:center;justify-content:center;padding:6u 5u;font-weight:600;font-stretch:78%;line-height:1.1;white-space:nowrap}.ui-root .ui-opt+.ui-opt{border-left:1.500u solid var(--ink)}.ui-opt .ui-ic{width:19u;height:19u}.ui-root .ui-opt:hover{background:var(--bone2)}.ui-root .ui-opt.ui-sel{background:var(--amber);font-weight:700}.ui-root .ui-lims .ui-opt{flex:none;width:27u;padding:5u 0;font-size:16u}.ui-root .ui-lims .ui-opt.ui-sel{background:var(--red);color:#fff4dc}
.ui-root .ui-tick{display:flex;align-items:center;gap:8u;font-weight:600;font-stretch:80%;line-height:1.1}.ui-tbox{flex:none;width:20u;height:20u;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 2u var(--ink)}.ui-tbox .ui-ic{width:13u;height:13u;visibility:hidden}.ui-tick.ui-sel .ui-tbox{background:var(--amber)}.ui-tick.ui-sel .ui-ic{visibility:visible}.ui-root .ui-tick:hover .ui-tbox:not(.ui-sel *){background:var(--bone2)}
.ui-root .ui-lnk{display:flex;align-items:center;gap:9u;width:100%;padding:7u 9u 7u 4u;border-top:1u solid var(--rule);border-bottom:1u solid var(--rule);line-height:1.15}.ui-lnk>.ui-ic{width:26u;height:26u}.ui-lnk>.ui-ic:last-child{width:11u;height:11u}.ui-lnk>span{flex:1;display:flex;flex-direction:column}.ui-lnk b{font-size:16u}.ui-root .ui-lnk:hover{background:var(--bone2)}
.ui-root .ui-cup{justify-content:flex-start;padding:9u 13u}.ui-cup .ui-costs{margin-left:auto;flex-wrap:nowrap;font-size:17u}.ui-cup>.ui-ic{width:19u;height:19u}.ui-back{display:flex;flex-wrap:wrap;align-items:center;gap:2u 9u;font-size:14u}.ui-back .ui-costs{font-size:14u}
.ui-lost{display:flex;align-items:center;gap:8u;font-weight:600;font-stretch:80%;line-height:1.12;margin-bottom:-3u}.ui-lost>.ui-ic{width:19u;height:19u}.ui-lost span{flex:1}.ui-lost .ui-x .ui-ic{width:11u;height:11u}
.ui-scr{display:flex;align-items:center;justify-content:space-between;gap:8u}.ui-scr>b{font-size:16u;white-space:nowrap}.ui-scr>span{white-space:nowrap;font-stretch:87%}.ui-chip.ui-mem{padding-right:7u!important}.ui-chip.ui-mem .ui-ic:last-child{width:9u;height:9u;margin-left:auto}.ui-chip.ui-mem .ui-ic:first-child{width:17u;height:17u}.ui-where{display:flex;align-items:center;gap:8u;font-weight:600;font-stretch:87%;line-height:1.15}.ui-where .ui-ic{width:20u;height:20u}
.ui-tinfo{display:flex;flex-direction:column;gap:8u}.ui-facts{display:grid;grid-template-columns:52u 1fr auto;gap:5u 9u;align-items:center}.ui-facts b{text-align:right;white-space:nowrap}.ui-facts .ui-pips i{flex:1;height:10u}.ui-tl{display:flex;flex-direction:column;gap:2u}
/* the town from above: signs on the places, a mark for every team that is out */
.ui-pins{position:absolute;inset:0;overflow:hidden}.ui-pin{position:absolute;left:0;top:0;width:0;height:0;will-change:transform}.ui-pin.ui-sel{z-index:1}.ui-pin:hover,.ui-pin:focus-within{z-index:2}
.ui-need{position:absolute;left:-7u;bottom:0;width:14u;height:18u;background:var(--ink);clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:50% 100%}.ui-pin.ui-edge .ui-need{visibility:hidden}
.ui-root .ui-plab{position:absolute;left:0;bottom:0;display:flex;align-items:stretch;white-space:nowrap;background:var(--bone) var(--grain);box-shadow:0 0 0 2u var(--ink);will-change:transform}.ui-root .ui-plab:hover{background-color:#F4EBD5}.ui-root .ui-sel .ui-plab{background-color:var(--amber)}.ui-plab .ui-role{width:35u;font-size:19u}.ui-ptx{display:flex;flex-direction:column;justify-content:center;gap:4u;padding:5u 9u 6u 8u}.ui-ptx b{font-size:17u;line-height:1}.ui-prow{display:flex;align-items:center;gap:8u}.ui-prow .ui-bar{width:42u;height:8u}.ui-prow small{line-height:1;font-stretch:80%}
.ui-pin.ui-ours .ui-role{background:var(--amber);color:var(--ink)}.ui-pin.ui-empty .ui-role{background:#6d654f}.ui-pin.ui-empty .ui-ptx b{opacity:.6}
.ui-pteam,.ui-tm{display:flex;align-items:center;gap:3u;background:var(--amber);color:var(--ink);box-shadow:0 0 0 2u var(--ink);font-weight:700;font-stretch:75%;line-height:1.1}.ui-pteam{position:absolute;right:-7u;top:-12u;padding:1u 5u;font-size:15u}.ui-pteam .ui-ic{width:13u;height:13u}.ui-tm{position:absolute;left:0;top:0;transform:translate(-50%,-50%);padding:3u 7u 3u 5u;font-size:18u}.ui-tm .ui-ic{width:17u;height:17u}
.ui-visit{position:absolute;left:50%;top:74u;transform:translateX(-50%);width:560u;display:flex}.ui-visit:before{content:"";position:absolute;left:0;right:0;bottom:-7u;height:7u;background:repeating-linear-gradient(115deg,var(--amber) 0 11u,var(--ink) 11u 22u)}.ui-visit>.ui-role{width:62u;font-size:32u}.ui-vtx{flex:1;padding:9u 13u 10u}.ui-vtx>div{display:flex;align-items:baseline;gap:10u}.ui-vh h4{border:0!important;margin:0!important;padding:0!important;flex:1}.ui-vtx>div>b{font-size:25u;line-height:1.1}.ui-vtx>.ui-tick{margin-top:6u;font-size:14u}.ui-vbt{width:142u;padding:9u 10u 10u;display:flex;flex-direction:column;gap:6u;justify-content:center;border-left:2u dashed var(--ink)}.ui-vbt .ui-slab{padding:7u 8u!important;font-size:18u!important}.ui-vbeds{text-align:center;font-weight:600;font-stretch:80%}
.ui-radio{position:absolute;left:50%;bottom:12u;transform:translateX(-50%);width:660u}.ui-rbtn{display:flex;width:100%;align-items:center;gap:14u;padding:7u 14u!important;min-height:66u}.ui-rbtn>.ui-ic{width:32u;height:32u}.ui-rls{flex:1;min-width:0}.ui-rl{display:flex;gap:10u;line-height:1.28}.ui-rl time{flex:none;min-width:40u;font-stretch:80%}.ui-rls .ui-rl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ui-rls .ui-rl:nth-child(3){font-weight:700;font-stretch:90%;font-size:17u}.ui-rls .ui-rl:nth-child(3) span{white-space:normal}.ui-rl.ui-bad{color:var(--redt)}.ui-rl.ui-good{color:#4d5b30}.ui-rall{max-height:300u;overflow-y:auto;padding:10u 14u;border-bottom:2u solid var(--ink)}.ui-rall .ui-rl time{min-width:98u}.ui-rls .ui-rshut{font-weight:700;font-stretch:90%;font-size:17u}
.ui-nbox{position:absolute;right:12u;bottom:12u;width:326u;pointer-events:none!important}.ui-root .ui-start{pointer-events:auto;width:100%;min-height:98u;display:flex;flex-wrap:wrap;align-items:center;align-content:center;justify-content:center;gap:5u 14u;background:var(--ink);color:var(--bone);font-size:32u;line-height:1.05;font-weight:700;font-stretch:75%;padding:9u 10u;transform:rotate(-1.200deg);box-shadow:inset 0 0 0 4u var(--ink),inset 0 0 0 6u var(--bone);transition:transform .13s,background-color .13s,color .13s}.ui-start:hover{background:var(--amber)!important;color:var(--ink)!important;transform:rotate(-1.200deg) scale(1.03);box-shadow:inset 0 0 0 4u var(--amber),inset 0 0 0 6u var(--ink)!important}.ui-start:active{transform:rotate(-1.200deg) scale(.98)!important}.ui-start .ui-ic{width:30u;height:30u}
.ui-nwarn{background:var(--red);color:#fff4dc;font-weight:700;padding:2u 9u!important;font-size:15u;line-height:1.15;flex:0 1 auto}
.ui-nleft2,.ui-nammo{font-size:16u;line-height:1.1;font-weight:600;flex:0 0 100%;text-align:center}.ui-nammo{font-stretch:80%}
.ui-hint{position:absolute;left:50%;bottom:calc(100% + 9u);transform:translateX(-50%);background:var(--ink);color:var(--bone);padding:5u 14u!important;font-size:17u;font-weight:600;font-stretch:87%;white-space:nowrap}
/* chosen stays amber under the mouse, or a click would seem to do nothing */
.ui-root .ui-on button.ui-sel:is(.ui-tile,.ui-chip,.ui-job,.ui-rem,.ui-spd,.ui-mi):hover:not(:disabled),.ui-root .ui-seg button.ui-sel:hover{background:var(--amber)!important;color:var(--ink)!important}
/* night */
.ui-night{color:var(--bone);font-weight:600}.ui-night .ui-nbar{background:rgba(18,22,28,.62);box-shadow:0 0 0 1.500u var(--ink)}.ui-night .ui-nbar i{display:block;height:100%;background:var(--bone);transform-origin:0 50%}
.ui-nleft,.ui-nright,.ui-prom,.ui-words,.ui-down{-webkit-text-stroke:3.500u var(--ink);paint-order:stroke fill}.ui-night .ui-ic{paint-order:stroke;stroke:var(--ink);stroke-width:2.600;overflow:visible}.ui-night .ui-icw{stroke-width:2.200}
.ui-night>svg.ui-shards{position:absolute;inset:0;width:100%;height:100%;fill:var(--red);opacity:0;transition:opacity .15s}.ui-iris{position:absolute;left:50%;top:50%;width:120vmax;height:120vmax;margin:-60vmax;fill:var(--ink);opacity:.93;overflow:visible}
.ui-cross{position:absolute;left:50%;top:50%}.ui-cross i{position:absolute;background:var(--bone);box-shadow:0 0 0 1px var(--ink)}.ui-cross{--c:max(2px,2.5u)}.ui-cross i:nth-child(1),.ui-cross i:nth-child(2){width:var(--c);height:10u}.ui-cross i:nth-child(3),.ui-cross i:nth-child(4){height:var(--c);width:10u}.ui-cross .ui-dot{width:var(--c);height:var(--c);margin:calc(var(--c)/-2)}.ui-cross.ui-only i:not(.ui-dot){display:none}.ui-cross.ui-only .ui-dot{width:5u;height:5u;margin:-2.500u}
.ui-hitm{position:absolute;left:50%;top:50%;width:46u;height:46u;opacity:0;transform:translate(-50%,-50%);filter:drop-shadow(0 0 0 #000)}.ui-hitm path{stroke:var(--bone);stroke-width:2.200;fill:none}.ui-hitm .ui-hh{stroke-width:4}.ui-hitm .ui-hk{stroke:var(--red);stroke-width:4.500}
.ui-arc{position:absolute;left:50%;top:50%;width:400u;height:400u;opacity:0;fill:var(--red);stroke:var(--ink);stroke-width:2.500}
.ui-nleft{position:absolute;left:34u;bottom:28u;width:300u;display:flex;flex-direction:column;gap:8u}.ui-big{font-size:62u;line-height:.8}.ui-nhp{display:flex;align-items:center;gap:13u}.ui-nhp .ui-ic{width:32u;height:32u}.ui-nhp .ui-nbar{flex:1;height:13u}.ui-nhp .ui-big{min-width:82u}.ui-nhp.ui-low{color:var(--red)}.ui-nhp.ui-low i,.ui-nco.ui-low i{background:var(--red)!important}.ui-nhp.ui-low .ui-big{animation:ui-beat .7s infinite;transform-origin:0 60%}
.ui-nco{display:flex;align-items:center;gap:10u;font-size:17u;margin-bottom:8u}.ui-nco .ui-ic{width:23u;height:23u;margin:0 5u}.ui-nco .ui-nbar{width:118u;height:7u}.ui-nco.ui-low{color:var(--red)}.ui-nopow{display:flex;align-items:center;gap:15u;color:var(--red);font-size:19u;font-weight:700;margin-left:5u}.ui-nopow .ui-ic{width:23u;height:23u}
.ui-guards{display:flex;flex-direction:column;gap:3u;margin-bottom:10u}.ui-gd{display:grid;grid-template-columns:17u 92u 60u auto;gap:9u;align-items:center;font-size:16u;height:22u;padding-left:5u;width:max-content}.ui-gd>.ui-ic{width:13u;height:13u}.ui-gd .ui-nbar{height:5u}.ui-gd>span:nth-child(2){white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-stretch:80%}.ui-gd.ui-weak .ui-nbar i{background:var(--red)}
.ui-gd.ui-low{background:var(--red);height:30u;font-size:19u;font-weight:700;padding-right:12u;-webkit-text-stroke:0;color:#fff4dc;margin:3u 0;animation:ui-ring .8s infinite}.ui-gd.ui-low .ui-ic{stroke:none}.ui-gd.ui-dead{opacity:.6;text-decoration:line-through}.ui-gd.ui-dead .ui-ic,.ui-gd.ui-dead .ui-nbar{visibility:hidden}.ui-gd em:empty{display:none}
.ui-wheel{position:absolute;left:50%;top:50%;font-size:18u}.ui-whsvg{position:absolute;width:500u;height:500u;left:-250u;top:-250u;overflow:visible}.ui-whsvg path,.ui-whsvg circle{fill:rgba(21,24,26,.84)}.ui-whsvg path.ui-sel,.ui-whsvg .ui-whn{fill:var(--amber)}.ui-whi{position:absolute;display:flex;flex-direction:column;align-items:center;gap:7u;width:112u;text-align:center;line-height:1.1;font-weight:600;font-stretch:80%;color:var(--bone)}.ui-whi .ui-ic{width:34u;height:34u}.ui-whi.ui-sel{color:var(--ink)}.ui-whc{position:absolute;transform:translate(-50%,-50%);width:150u;text-align:center;color:var(--bone);line-height:1.1}.ui-whc small{display:block;font-size:15u;opacity:.8;margin-bottom:3u}.ui-whc b{font-size:23u;font-stretch:80%}.ui-wheel>p{position:absolute;top:262u;transform:translateX(-50%);white-space:pre;font-size:18u;padding:5u 14u;background:rgba(21,24,26,.84);color:var(--bone)}
.ui-pinm{position:absolute;left:0;top:0;width:0;height:0;color:var(--amber);contain:layout style;-webkit-text-stroke:3u var(--ink);paint-order:stroke fill}.ui-pinm .ui-ic{position:absolute;width:28u;height:28u;left:-14u;top:-28u}.ui-pinm>div{position:absolute;left:0;bottom:31u;transform:translateX(-50%);display:flex;gap:7u;white-space:nowrap;font-size:19u;line-height:1;font-stretch:80%;color:var(--bone)}.ui-pinm.ui-put .ui-ic{width:38u;height:38u;left:-19u;top:-38u}.ui-pinm.ui-put>div{bottom:42u;font-size:20u}
.ui-gift{display:flex;align-items:center;gap:10u;padding:5u 0}.ui-gift .ui-ic{width:22u;height:22u}.ui-gift small{margin-left:auto}
.ui-nright{position:absolute;right:34u;bottom:28u;display:flex;flex-direction:column;align-items:flex-end;gap:11u}.ui-wpn{display:flex;align-items:flex-end;gap:22u;font-size:17u}.ui-wpn>div:first-child{display:flex;flex-direction:column;align-items:flex-end;gap:5u}.ui-wpn .ui-gun{width:118u;height:44u}.ui-mags{display:flex;align-items:baseline;gap:9u;min-width:130u;justify-content:flex-end}.ui-resv{font-size:24u;font-stretch:80%}.ui-low{color:var(--red)}
.ui-rl2{width:252u;height:7u!important}.ui-slots,.ui-thrs{display:flex;gap:16u;align-items:center}.ui-slot,.ui-thr{display:flex;align-items:center;gap:5u;padding-bottom:4u;border-bottom:3u solid transparent}.ui-slot .ui-ic{width:46u;height:18u}.ui-slot small,.ui-thr small{font-size:14u}.ui-slot:not(.ui-sel){opacity:.72}.ui-slot.ui-sel,.ui-thr.ui-sel{border-color:var(--amber);color:var(--amber)}.ui-slot.ui-low{color:var(--red)}.ui-thr .ui-ic{width:23u;height:23u}.ui-thr b{font-size:21u}.ui-thr.ui-none{opacity:.45}
.ui-nclk{display:flex;align-items:center;gap:18u;font-size:21u}.ui-nclk .ui-sunl{width:150u;background:rgba(232,220,192,.45)}.ui-nclk .ui-sundone{background:var(--bone)}.ui-nclk .ui-sunm{width:20u;height:20u;margin:-10u}.ui-nclk>.ui-ic{width:23u;height:23u}.ui-nkil{display:flex;gap:7u;align-items:center;font-size:19u}
.ui-nleft,.ui-nright,.ui-cross,.ui-mark,.ui-prom,.ui-words,.ui-down{contain:layout style}
.ui-prom{position:absolute;left:50%;top:60%;transform:translateX(-50%);display:grid;grid-template-columns:auto auto;gap:7u 10u;align-items:center;font-size:20u;white-space:nowrap}.ui-prom kbd{font-size:20u;background:var(--bone);color:var(--ink);border:0;padding:5u 9u 4u;-webkit-text-stroke:0}.ui-prom .ui-nbar{grid-column:1/3;height:6u}
.ui-words{position:absolute;left:50%;bottom:52u;transform:translateX(-50%);width:760u;display:flex;flex-direction:column;align-items:center;gap:5u;font-size:23u;font-stretch:90%}.ui-word{display:flex;align-items:center;gap:10u}.ui-word i{width:11u;height:20u;background:var(--red);box-shadow:0 0 0 2u var(--ink)}.ui-w-good i{background:var(--moss)}
.ui-horde{position:absolute;left:50%;top:21%;transform:translateX(-50%);background:var(--ink);padding:19u 0;text-align:center;font-size:54u;line-height:1;font-weight:700;font-stretch:75%;white-space:nowrap}.ui-horde span{padding:12u 44u;display:block}.ui-horde:before,.ui-horde:after{content:"";position:absolute;left:0;right:0;height:16u;background:repeating-linear-gradient(115deg,var(--amber) 0 18u,var(--ink) 18u 36u)}.ui-horde:before{top:0}.ui-horde:after{bottom:0}
.ui-mark{position:absolute;left:50%;top:50%;width:0;height:0}.ui-mk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:8u;white-space:nowrap;font-size:20u;font-weight:700;font-stretch:80%}.ui-mark:not(.ui-m-call) .ui-mk{flex-direction:column;gap:2u;font-size:17u;-webkit-text-stroke:3.500u var(--ink);paint-order:stroke fill;transform:translate(-50%,-18u)}.ui-mk .ui-ic{width:36u;height:36u}.ui-mark>.ui-mar{position:absolute;width:15u;height:15u;margin:-7.500u;transform-origin:50% 50%}.ui-m-breach,.ui-m-horde,.ui-m-special,.ui-m-core{color:var(--red)}.ui-m-call .ui-mk{background:var(--red);color:#fff4dc;padding:6u 12u;-webkit-text-stroke:0;animation:ui-ring .8s infinite}.ui-m-call .ui-mk .ui-ic{width:23u;height:23u;stroke:none}.ui-m-call{color:var(--red)}.ui-m-call .ui-mk{top:36u}.ui-m-call>.ui-mar{width:26u!important;height:26u!important;margin:-13u!important}
.ui-down{position:absolute;left:50%;top:66%;transform:translateX(-50%);text-align:center;font-size:21u}.ui-down h2{font-size:42u;line-height:1}.ui-down>b{display:block;font-size:92u;line-height:.95;color:var(--red)}.ui-down .ui-nbar{width:270u;height:11u;margin:9u auto 0}
@keyframes ui-due{0%,49%{background-color:var(--ink);color:var(--bone);box-shadow:inset 0 0 0 4u var(--ink),inset 0 0 0 6u var(--bone)}50%,100%{background-color:var(--amber);color:var(--ink);box-shadow:inset 0 0 0 4u var(--amber),inset 0 0 0 6u var(--ink)}}.ui-root .ui-start.ui-due{animation:ui-due 1.1s infinite}.ui-root .ui-slab.ui-due{animation:ui-due 1.1s 3s infinite}.ui-root .ui-due:hover{animation:none}.ui-evening{position:absolute;left:50%;top:31%;transform:translateX(-50%) rotate(-1.200deg);background:var(--ink);color:var(--bone);text-align:center;padding:18u 40u 22u!important;box-shadow:inset 0 0 0 4u var(--ink),inset 0 0 0 6u var(--amber);pointer-events:none!important;white-space:nowrap}.ui-evening b{display:block;font-size:52u;line-height:1.1;font-weight:700;font-stretch:75%;color:var(--amber)}.ui-evening p{margin:0;font-size:21u;line-height:1.3;font-weight:600;font-stretch:87%}@keyframes ui-beat{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}@keyframes ui-ring{0%,49%{box-shadow:0 0 0 3u var(--ink),0 0 0 3u var(--ink)}50%,100%{box-shadow:0 0 0 1u var(--ink),0 0 0 4u #fff4dc}}
/* forms */
.ui-report,.ui-over,.ui-pause{background:rgba(18,22,28,.66)}
.ui-form{position:absolute;left:50%;top:50%;width:1180h;max-height:calc(100% - 24h);margin-left:-590h;translate:0 -50%;padding:28h 46h 28h;font-size:19h;display:flex;flex-direction:column;gap:16h;overflow-y:auto}.ui-form small{font-size:18h!important}.ui-form h4,.ui-endc h4{font-size:21h!important;border-bottom-width:3h!important}
.ui-fhead{display:flex;justify-content:space-between;align-items:flex-start;border-top:6h solid var(--ink);padding-top:10h}.ui-fhead h1{font-size:86h;line-height:.95}
.ui-stamp{border:5h solid currentColor;outline:2h solid currentColor;outline-offset:3h;padding:10h 22h 8h;transform:rotate(-5deg);text-align:center;margin:2h 14h 0 0!important;filter:url(#ui-rough);color:var(--night)}.ui-stamp b{display:block;font-size:46h;line-height:1}.ui-stamp span{font-size:20h;font-weight:600}.ui-stamp.ui-bad{color:var(--redt)}
.ui-fcols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:36h}.ui-rrow{display:flex;align-items:baseline;gap:7h;line-height:1.4}.ui-rrow b{font-size:23h}.ui-dots{flex:1;border-bottom:2h dotted var(--rule)}.ui-root .ui-rlist.ui-bad p{color:var(--redt)}.ui-form .ui-rlist{margin-bottom:12h}.ui-roll{display:grid;grid-template-columns:1fr 1fr;gap:0 22h}.ui-form p{line-height:1.38}.ui-col{gap:2h 16h!important;margin:4h 0 8h!important;font-size:20h}
.ui-chartb{border-top:3h solid var(--ink);padding-top:8h}.ui-ch{display:flex;justify-content:space-between;align-items:baseline}.ui-ch h4{border:0!important;margin:0!important}.ui-chart{display:block;width:100%}.ui-chart text{font-size:16px;fill:var(--ink);font-stretch:85%}.ui-grid{stroke:var(--rule);stroke-width:1;fill:none;stroke-dasharray:2 4}.ui-base{stroke:var(--ink);stroke-width:2;fill:none}.ui-area{fill:#CFC2A2}.ui-line{fill:none;stroke:var(--ink);stroke-width:2.500;stroke-linejoin:round}.ui-md-build{fill:var(--mist)}.ui-md-peak{fill:var(--red)}.ui-md-fade{fill:var(--rule)}.ui-md-relax{fill:#D9CDAE;stroke:var(--ink);stroke-width:1}.ui-look circle{fill:var(--ink);stroke:var(--bone);stroke-width:2}.ui-lookl{stroke:var(--ink);stroke-width:1.500}.ui-legend{margin-top:9h;display:flex;gap:26h;font-size:18h}.ui-legend span{display:flex;align-items:center;gap:8h}.ui-lk{width:20h;height:13h}
.ui-form footer{position:sticky;bottom:-28h;background:var(--bone) var(--grain);margin:-6h 0 -28h;padding:6h 0 28h;display:flex;justify-content:space-between;align-items:center}.ui-form .ui-slab,.ui-end .ui-slab{font-size:26h!important;padding:12h 28h!important}
.ui-poster.ui-end{left:50%;transform:translateX(-50%);width:860h;-webkit-mask:none}.ui-end .ui-ppad{min-height:0}.ui-title.ui-t2{font-size:168h;line-height:.82;margin:20h 0 0 -5h!important}.ui-title.ui-t3{font-size:118h;line-height:.92}.ui-end .ui-t3~.ui-stamp{top:200h}@media (max-height:480px){.ui-end>.ui-scene{display:none}}.ui-won .ui-t2{font-size:150h}.ui-end .ui-stamp{position:absolute;right:40h;top:108h}
.ui-sums{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;border-top:3h solid var(--ink);border-bottom:3h solid var(--ink);margin-top:24h;padding:8h 0 7h;flex:none}.ui-sums div{display:flex;align-items:baseline;gap:8h;font-size:18h}.ui-sums b{font-size:32h;line-height:1}
.ui-endc{flex:1;min-height:0;overflow-y:auto;margin-top:16h;font-size:18h;line-height:1.36}.ui-two{display:grid;grid-template-columns:1fr 1.12fr;gap:34h}.ui-endc p{display:flex;gap:7h;align-items:baseline}.ui-endc p span{flex:1;min-width:0}.ui-endc p em{white-space:nowrap;font-weight:600;font-stretch:80%}.ui-endb{display:flex;gap:14h;padding:14h 0 18h;flex:none}
.ui-psheet{left:50%;top:50%;bottom:auto;transform:translate(-50%,-50%);width:1522h}.ui-sheet.ui-psheet{height:min(max(852h,560px),calc(100% - 40px));max-height:none}.ui-pcols{display:grid;grid-template-columns:270h 1fr;grid-template-rows:minmax(0,1fr);gap:42h;flex:1;min-height:0}.ui-pcols .ui-pbox{overflow-y:auto;overflow-x:hidden;min-height:0;margin-left:-4h;padding:3h 0 3h 4h}
.ui-pcols nav{display:block;margin:0 -12h 0 -32h;padding:0 12h 0 32h;overflow:hidden auto}.ui-root .ui-pcols nav .ui-mi{position:relative;width:100%;align-items:center;min-height:52h;padding:4h 12h 2h 0!important;margin:0 0 4h!important;border:0!important;background:none!important;color:var(--ink)!important;transition:padding .13s,width .13s}.ui-root .ui-pcols nav .ui-mi>*{position:relative}.ui-root .ui-pcols nav .ui-mi:before{content:"";position:absolute;left:-32h;top:8h;bottom:8h;width:0;background:var(--amber);transition:width .16s cubic-bezier(.2,.8,.3,1),top .1s,bottom .1s}
.ui-root .ui-pcols nav .ui-mi:hover:not(:disabled){padding-left:12h!important;width:calc(100% + 12h)}.ui-root .ui-pcols nav .ui-mi:is(:hover,.ui-sel):before{width:32h}.ui-root .ui-pcols nav .ui-key{font-size:14.5h}.ui-root .ui-pcols nav .ui-mi.ui-sel{padding-left:12h!important;background:none!important}.ui-root .ui-pcols nav .ui-mi.ui-sel:hover:not(:disabled){background:none!important;padding-left:22h!important;width:calc(100% + 10h)}.ui-root .ui-pcols nav .ui-mi.ui-sel:before{top:0;bottom:0;width:calc(100% + 32h)}
.ui-dir{position:absolute;left:14u;top:14u;width:346u;background:rgba(18,22,28,.88);color:var(--bone);padding:11u 13u;font-size:14u;display:flex;flex-direction:column;gap:7u}.ui-dir .ui-nbar{background:#3A3F42}.ui-dir .ui-nbar i{display:block;height:100%;background:var(--bone)}.ui-dir .ui-nbar i.ui-pk{position:absolute;top:0;width:2u;background:var(--red)}.ui-dtop{display:flex;justify-content:space-between;font-size:17u}.ui-hot .ui-dtop b:last-child{color:#ff6a52}.ui-dhist{width:100%;height:60u}.ui-dhist polyline{fill:none;stroke:var(--bone);stroke-width:2}.ui-dhist .ui-grid{stroke:#6C7679}.ui-dparts>div{display:grid;grid-template-columns:138u 1fr 30u;gap:8u;align-items:center}.ui-dparts b{text-align:right}.ui-dir>.ui-nbar{overflow:visible}
/* two players. MIST is the friend, by night a pale tone of it */
.ui-root{--mate:#9CCBD1}.ui-tog.ui-dim{background:rgba(18,22,28,.66)}.ui-pause.ui-under>*{visibility:hidden}
.ui-togsh{overflow-y:auto;font-size:19h;line-height:1.3;max-height:calc(100% - 70h)}.ui-tog.ui-mid .ui-togsh{left:50%;top:50%;bottom:auto;translate:-50% -50%}.ui-togsh h3{font-size:28h;line-height:1.1}.ui-togsh .ui-slab{font-size:23h!important;padding:9h 22h!important}.ui-togsh .ui-err{font-size:20h;line-height:1.25}
.ui-togp{display:flex;align-items:stretch;width:100%;margin-bottom:14h;box-shadow:inset 0 0 0 3h var(--ink);transition:transform .12s}.ui-togp .ui-role{width:98h;font-size:42h}.ui-togp>.ui-ic{align-self:center;width:24h;height:24h;margin-right:22h}.ui-togpt{flex:1;padding:15h 20h 17h;font-size:20h}.ui-togpt h3{font-size:36h}.ui-root .ui-togp:hover{background:var(--ink);color:var(--bone);transform:translateX(6h)}
.ui-togsh p,.ui-togsh h3{text-wrap:pretty}.ui-togx{display:flex;align-items:center;gap:14h;margin-top:9h;overflow-wrap:anywhere}.ui-togx .ui-ic{width:26h;height:26h}
.ui-togl{list-style:none}.ui-togs{display:grid;grid-template-columns:46h 1fr;gap:16h;padding:13h 0;border-bottom:2h solid var(--ink)}.ui-togs:first-child{padding-top:0}.ui-togt>h3{line-height:46h}.ui-later h3{color:#6d654f}
.ui-togn{display:flex;align-items:center;justify-content:center;width:46h;height:46h;box-shadow:inset 0 0 0 3h var(--ink);font-size:32h;line-height:1}.ui-togn .ui-ic{display:none;width:27h;height:27h}.ui-now>.ui-togn{background:var(--amber)}.ui-done>.ui-togn{background:var(--ink);color:var(--bone)}.ui-done>.ui-togn b{display:none}.ui-done>.ui-togn .ui-ic{display:block}
.ui-togb,.ui-togcb{display:flex;flex-direction:column;gap:10h}.ui-togb:has(>.ui-togcb>.ui-err:not(:empty))>p{display:none}.ui-togbt{display:flex;flex-wrap:wrap;align-items:center;gap:12h}
.ui-togc,.ui-togf{display:block;width:100%;font:inherit;font-size:17h;font-stretch:80%;line-height:1.35;letter-spacing:.02em;color:inherit;padding:9h 12h;border:2h solid var(--ink);border-radius:0;outline:0;resize:none;word-break:break-all;overflow-y:auto;user-select:text;-webkit-user-select:text;field-sizing:content;min-height:calc(3lh + 22h);max-height:calc(8lh + 22h)}.ui-togc{background:var(--bone2);border-style:dashed}.ui-togf{background:#F7F0DE}.ui-togf:focus{box-shadow:0 0 0 4h var(--amber)}.ui-togf::placeholder{color:#6d654f;opacity:1}.ui-togc::selection,.ui-togf::selection{background:var(--amber);color:var(--ink)}
.ui-togc.ui-tog1{min-height:calc(1lh + 22h)}.ui-togsh>.ui-err{margin:-4h 0 14h}.ui-later .ui-togw{display:none}.ui-endb .ui-togwt{flex:1;font-size:20h}.ui-togwt{display:flex;align-items:center;gap:14h}.ui-togw{display:flex;gap:6h}.ui-togw i{width:13h;height:13h;background:var(--rule);animation:ui-togw 1.2s infinite}.ui-togw i:nth-child(2){animation-delay:.4s}.ui-togw i:nth-child(3){animation-delay:.8s}@keyframes ui-togw{0%,33%{background:var(--ink)}34%,100%{background:var(--rule)}}
.ui-togend{display:grid;grid-template-columns:1fr auto;align-items:start;gap:20h 24h;padding:6h 0 20h;border-bottom:2h solid var(--ink)}.ui-togend>.ui-togbt{grid-column:1/3}.ui-togtx{flex:1;display:flex;flex-direction:column;gap:12h}.ui-togend .ui-stamp{flex:none;margin:6h 8h 0 0!important}.ui-togft{display:flex;justify-content:space-between;align-items:center;gap:14h;padding-top:18h}
.ui-lobs{margin:4h 0 18h}.ui-lobs h4{font-size:24h;margin-bottom:0}.ui-lobs>p{padding:10h 0}.ui-lob{display:grid;grid-template-columns:1fr auto 150h;align-items:center;gap:18h;padding:8h 0;border-bottom:2h solid var(--rule)}.ui-lob b{display:block;font-size:24h;line-height:1.1}.ui-lob small{font-size:18h}.ui-lobn{font-size:20h}.ui-togsh .ui-lob .ui-slab{padding:7h 12h!important;font-size:20h!important}
.ui-who2{display:flex;flex-direction:column;gap:7h}.ui-who2 .ui-seg{min-width:430h}.ui-who2 .ui-seg button{font-size:20h;padding:8h 12h!important}.ui-whor{display:grid;grid-template-columns:auto 1fr auto;align-items:start;gap:26h;padding-bottom:14h;margin-bottom:14h;border-bottom:2h solid var(--ink);font-size:18h}.ui-whor h3{font-size:28h;line-height:42h}.ui-whor .ui-who2{flex-direction:row;align-items:center;gap:22h}.ui-whor .ui-seg{flex:none}.ui-whor .ui-slab{font-size:20h!important;padding:7h 16h!important}.ui-whor kbd{font-size:15h;border-width:2h;padding:3h 6h}
.ui-whos{font-size:19h;line-height:1.3}
.ui-togr{display:flex;gap:5u;pointer-events:none!important}.ui-togr>*{flex:none;pointer-events:auto;white-space:nowrap}.ui-toglk{display:flex;align-items:center;gap:8u;padding-right:11u;font-size:16u;white-space:nowrap;background:var(--bone) var(--grain)}.ui-toglk .ui-role{align-self:stretch;width:28u;background:var(--mist);font-size:13u}
/* a long name keeps its place beside the mark, the trade then goes: the picture on the left says it too */
.ui-card:is(.ui-you,.ui-mate) .ui-cn{flex:none;flex-wrap:wrap;height:24.500u;overflow:hidden;padding-right:26u}.ui-card.ui-mate .ui-cn{padding-right:43u}
.ui-psheet>.ui-over1{padding-left:0!important}.ui-psheet>.ui-over1:before{margin-left:0}
.ui-card.ui-mate>em{display:block;background:var(--mist);color:#fff4dc}.ui-card.ui-mate .ui-role{background:var(--mist)}.ui-slab.ui-mate:disabled{background:var(--mist)!important;color:#fff4dc!important}
.ui-root .ui-start.ui-sel{background:var(--amber);color:var(--ink);box-shadow:inset 0 0 0 4u var(--amber),inset 0 0 0 6u var(--ink)}.ui-togrd{background:var(--mist);color:#fff4dc;font-weight:700;padding:2u 9u;font-size:15u;line-height:1.15}.ui-togtall .ui-start{font-size:26u;line-height:1;padding:9u 10u 9u;gap:2u 14u}.ui-togtall .ui-start .ui-ic{width:25u;height:25u}.ui-tall .ui-side{max-height:calc(100% - 216u)}.ui-togtall .ui-side{max-height:calc(100% - 220u)}
.ui-leave{z-index:39;background:rgba(18,22,28,.66)}.ui-sheet.ui-lesh{left:50%;top:50%;bottom:auto;transform:translate(-50%,-50%);width:620h;font-size:20h;line-height:1.3}.ui-lesh .ui-err:empty{display:none}.ui-lesh .ui-err{margin-top:10h}.ui-lebt{display:flex;flex-direction:column;gap:10h;margin-top:18h}
.ui-pllay{position:absolute;inset:0;z-index:40;pointer-events:none}.ui-players{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:620u;padding:18u 22u;pointer-events:auto;background:var(--bone) var(--grain);color:var(--ink)}.ui-players h2{font-size:30u}.ui-players>p{font-size:15u;margin-top:12u;line-height:1.25}
.ui-plr{display:grid;grid-template-columns:34u 1fr auto auto;align-items:center;gap:12u;padding:9u 0;border-top:1.500u solid var(--rule);min-height:58u}.ui-plr b{font-size:20u;display:block}.ui-plr small{font-size:15u}.ui-plm{opacity:.25;width:30u;height:30u;display:grid;place-items:center}.ui-plm .ui-ic{width:22u;height:22u}.ui-talk .ui-plm{opacity:1;background:var(--amber)}.ui-mute>div:nth-child(2){opacity:.5}.ui-plc{display:flex;align-items:center;gap:4u}.ui-root .ui-pls{width:34u;height:34u;text-align:center;font-size:21u;font-weight:700;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-plc .ui-plv{width:58u;text-align:center;font-size:17u}.ui-root .ui-plmu{height:34u;padding:0 14u;font-weight:700;font-size:16u;box-shadow:inset 0 0 0 1.500u var(--ink)}.ui-root .ui-plmu.ui-sel{background:var(--red)!important;color:#fff4dc}.ui-root .ui-hov,.ui-root .ui-pls:hover,.ui-root .ui-plmu:hover{background:var(--amber)}
.ui-plcur{position:absolute;left:0;top:0;width:0;height:0;border-left:16u solid var(--ink);border-bottom:16u solid transparent;filter:drop-shadow(0 0 1.500u #fff)}
.ui-voices{position:absolute;left:50%;top:86u;transform:translateX(-50%);display:flex;gap:8u;pointer-events:none;z-index:41}.ui-voices>div{display:flex;align-items:center;gap:7u;padding:5u 11u 4u 8u;font-size:17u;background:var(--ink);color:var(--bone)}.ui-voices .ui-ic{width:18u;height:18u;color:var(--amber)}
.ui-chat{position:absolute;left:350u;bottom:140u;width:440u;z-index:42;display:flex;flex-direction:column;gap:5u;pointer-events:none}.ui-inmenu .ui-chat{left:auto;right:24u;bottom:24u}.ui-chlines{display:flex;flex-direction:column;align-items:flex-start;gap:4u}.ui-chl{max-width:100%;box-sizing:border-box;padding:5u 11u;font-size:18u;line-height:1.25;overflow-wrap:anywhere;background:rgba(18,22,28,.86);color:var(--bone)}.ui-chl b{color:var(--mate);margin-right:8u}.ui-chl.ui-chme b{color:var(--amber)}.ui-chl.ui-chbad{border-left:6u solid var(--red)}.ui-chold{display:none}.ui-chopen .ui-chold{display:block}.ui-chform{display:flex;align-items:center;gap:10u;padding:7u 11u;background:var(--bone);color:var(--ink);font-size:18u;pointer-events:auto;box-shadow:0 0 0 3u var(--ink)}.ui-chform input{flex:1;min-width:0;font:600 18u/1.2 Bahnschrift,sans-serif;font-stretch:87%;color:var(--ink);background:none;border:0;outline:none;user-select:text}.ui-chform input::placeholder{color:#6b6248;font-weight:400}
.ui-mic{grid-column:2/4;display:flex;flex-direction:column;gap:7h;padding:5h 0}.ui-mic .ui-seg{grid-column:auto}.ui-mic p{font-size:17h;line-height:1.25}.ui-mic select{font:600 17h/1.2 Bahnschrift,sans-serif;color:var(--ink);background:var(--bone2);border:2h solid var(--ink);padding:5h 8h;max-width:100%}.ui-micb{height:14h;box-shadow:inset 0 0 0 2h var(--ink)}.ui-micb i{display:block;height:100%;background:var(--moss);transform:scaleX(0);transform-origin:0 50%}
.ui-togln{display:flex;align-items:center;gap:9u;padding-left:3u;font-size:16u;color:var(--mate)}.ui-togln .ui-ic{width:17u;height:17u}.ui-togln .ui-bad{color:var(--red)}.ui-gd.ui-mate:not(.ui-low){color:var(--mate)}.ui-gd.ui-mate:not(.ui-low):not(.ui-weak) .ui-nbar i{background:var(--mate)}
.ui-togtag{position:absolute;left:0;top:0;width:0;height:0;color:var(--mate);contain:layout style}.ui-togtg{position:absolute;left:0;bottom:7u;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:5u;font-size:21u;line-height:1;white-space:nowrap;-webkit-text-stroke:3.500u var(--ink);paint-order:stroke fill}.ui-togtg>span{display:flex;align-items:center;gap:8u}.ui-togtg .ui-ic{display:none;width:23u;height:23u;stroke:none}.ui-togtg .ui-nbar{width:66u;height:5u}.ui-togtag .ui-nbar i{background:var(--mate)}.ui-togtag.ui-weak .ui-nbar i{background:var(--red)}
.ui-togtag.ui-low .ui-togtg{background:var(--red);color:#fff4dc;padding:7u 12u;-webkit-text-stroke:0;animation:ui-ring .8s infinite}.ui-togtag.ui-low .ui-ic{display:block}.ui-togtag.ui-low .ui-nbar{display:none}
.ui-togout{position:absolute;left:50%;bottom:20u;transform:translateX(-50%);font-size:20u;white-space:nowrap;-webkit-text-stroke:3.500u var(--ink);paint-order:stroke fill;contain:layout style}.ui-nright.ui-out>:is(.ui-thrs,.ui-slots,.ui-wpn,.ui-rl2){display:none}
.ui-fade{position:absolute;inset:0;background:var(--ink)}
@media (prefers-reduced-motion:reduce){.ui-root *{animation:none!important;transition:none!important}}
`);

// ---------------------------------------------------------------- two players: the sheet "Join game"
// Both computers show the same three numbered steps. Everything is built once and only switched on and off, so a field keeps its text and the focus whatever the game reports.
const uiTogText = (cls: string, name: string, rows: number): HTMLTextAreaElement => {
  const t = uiEl('textarea.' + cls) as HTMLTextAreaElement; t.rows = rows; t.spellcheck = false; t.autocomplete = 'off'; t.setAttribute('aria-label', name);
  t.addEventListener('contextmenu', e => e.stopPropagation()); return t;   // the right button offers Copy and Paste here
};
const uiTogCopy = async (box: HTMLTextAreaElement): Promise<boolean> => {
  try { await Promise.race([navigator.clipboard.writeText(box.value), new Promise((_, no) => setTimeout(no, 900))]); return true; } catch { /* the browser says no: the old way */ }
  box.focus({ preventScroll: true }); box.select(); try { return document.execCommand('copy'); } catch { return false; }
};
export const uiTogWait = (t: UiKid): HTMLElement => uiEl('p.togwt', uiEl('span.togw', uiEl('i'), uiEl('i'), uiEl('i')), t);   // three squares take turns: it is on its way
// 'Ayo, Kit and Rhys'. Somebody without a name is your friend
const uiSum = (l: { kills: number }[] | undefined): number => (l || []).reduce((n, m) => n + m.kills, 0);
const uiNames = (l: string[]): string => { const n = l.map(q => q || 'your friend'), t = n.length < 2 ? n[0] || 'your friend' : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; return t[0].toUpperCase() + t.slice(1); };
// who can join: a row of buttons, in the menu of the game and in the sheet. off = the word for nobody, '' = without that button
const uiWho = (act: Actions, off: string): { e: HTMLElement; up(v: LobbyView): void } => {
  let V: LobbyView | null = null; const bs = ([['public', 'Public'], ['friends', 'Friends only'], ['off', off]] as [Crew, string][]).filter(x => x[1]).map(([w, t]) => ({ w, b: uiBtn('', () => { if (!V || V.see === w) return; act.sound('click'); if (w === 'friends' && !V.account) act.overlay(); else act.who(w); }, t) })), seg = uiEl('div.seg', ...bs.map(x => x.b)), note = uiEl('p');
  seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Who can join');
  return { e: uiEl('div.who2', seg, note), up: v => {
    V = v; for (const x of bs) { uiCl(x.b, 'sel', x.w === v.see); uiOff(x.b, v.busy); x.b.setAttribute('aria-pressed', String(x.w === v.see)); } uiCl(note, 'bad', !!v.error);
    uiTx(note, v.error || (v.busy ? 'One moment.' : v.see === 'public' ? 'You are on the list of open lobbies.' : v.see === 'friends' ? 'Only your friends see your lobby.' : v.see === 'private' ? 'Only people with your link or an invitation can join.' : 'Nobody can join.') + (v.account || v.error || v.busy ? '' : ' For friends only you have to sign in.'));
  } };
};
const uiTogSheet = (act: Actions, version: string, newGame: () => void, land: (stamp: HTMLElement, wait: number) => void): { e: HTMLElement; up(v: TogetherView, first?: boolean): void; lobby(v: LobbyView): void } => {
  let V: TogetherView = { step: 'choose', role: null, code: '', error: null, ping: null, names: [], more: false, playing: false, lobby: 'no', link: '' }, seen: string | null = null, told = '';
  let busy = 0; const once = (f: () => void) => (): void => { const n = performance.now(); if (n < busy) return; busy = n + 500; f(); };   // a double click counts once, until the next step is there
  // a code to send away: a click marks all of it
  const give = (name: string, label: string, after: () => void, rows = 4) => {
    const box = uiTogText(rows === 1 ? 'togc.tog1' : 'togc', name, rows), ic = uiIcon('copy'), lb = uiEl('span'), no = uiEl('p.err'); let timer = 0;
    const face = (t: string, i: string): void => { uiTx(lb, t); uiUse(ic, i); };
    const done = (): void => { c.sent = true; uiTx(no, ''); face('Copied', 'check'); clearTimeout(timer); timer = window.setTimeout(() => face('Copy again', 'copy'), 8000); up(V); };
    const b = uiBtn('slab', () => { void uiTogCopy(box).then(ok => { act.sound(ok ? 'click' : 'deny'); if (ok) { done(); after(); } else uiTx(no, 'The browser does not let the game copy. The code is marked, press Ctrl C.'); }); }, ic, lb);
    const c = { e: uiEl('div.togcb', box, no, uiEl('div.togbt', b)), sent: false, set: (v: string): boolean => { if (box.value === v) return false; const old = box.value; box.value = v; c.sent = false; clearTimeout(timer); face(label, 'copy'); uiTx(no, ''); return old !== ''; } };
    box.readOnly = true; box.addEventListener('click', () => box.select()); box.addEventListener('copy', () => { if (box.selectionEnd - box.selectionStart >= box.value.length) setTimeout(done); }); face(label, 'copy'); return c;
  };
  const pick = (icon: string, name: string, text: string, go: () => void): HTMLElement => uiBtn('togp', once(() => { act.sound('paper'); go(); }), uiEl('span.role', uiIcon(icon)), uiEl('span.togpt', uiEl('h3', name), text), uiIcon('play'));
  const list = pick('hq', 'Open a lobby', 'Anybody can join from the list, friends with your link.', () => act.openLobby());
  // the lobbies of other people. A line stays where it is while the list is asked for again
  const rows = uiEl('div'), none = uiEl('p'), lobs = uiEl('div.lobs', uiEl('h4', 'Open lobbies'), rows, none), who = uiWho(act, '');
  const lobby = (v: LobbyView): void => {
    who.up(v); const l = v.list; uiTx(none, !l ? 'Looking for lobbies.' : l.length ? '' : 'None right now.'); uiSh(none, !l || !l.length);
    uiList(rows, l || [], x => x.code, x => { const n = uiEl('b'), d = uiEl('small'), c = uiEl('span.lobn'), b = uiBtn('slab', once(() => { act.sound('stamp'); act.enter(x.code); }), 'Join'), e = uiEl('div.lob', uiEl('div', n, d), c, b); uiRefs.set(e, { n, d, c, b }); return e; },
      (e, x) => { const r = uiR(e), full = x.players >= x.max; uiTx(r.n, x.host); uiTx(r.d, (x.friend ? 'Your friend. ' : '') + x.detail); uiTx(r.c, x.players + ' of ' + x.max); uiTx(r.b, !x.same ? 'Other version' : full ? 'Full' : 'Join'); uiOff(r.b as HTMLButtonElement, full || !x.same); });
  };
  const away = uiEl('p.note', 'You can join games on lastpost.bilalguvenc.com.'), choose = uiEl('div', lobs, list, away), long = 'This can take half a minute.';
  const ping = uiEl('span'), stamp = uiEl('div.stamp', uiEl('b', 'Connected'), ping), oT = uiEl('h3'), oX = uiEl('p'), oW = uiTogWait('Waiting for the game.'), contT = uiEl('span'), contB = uiBtn('slab', () => { act.sound('stamp'); act.closeTogether(); act.continueGame(); }, contT), oB = uiEl('div.togbt', uiBtn('slab', newGame, 'New game'), contB), openP = uiEl('div.togend', uiEl('div.togtx', oT, oX, oW), stamp, oB);
  const link = give('The link to your lobby', 'Copy the link', () => {}, 1), lT = uiEl('h3'), lX = uiEl('p'), lW = uiTogWait('This takes a few seconds.'), lCT = uiEl('span'), lC = uiBtn('slab', () => { act.sound('stamp'); act.closeTogether(); act.continueGame(); }, lCT), lB = uiEl('div.togbt', uiBtn('slab', newGame, 'New game'), lC), lobbyP = uiEl('div.togend', uiEl('div.togtx', lT, lX, who.e, lW), lB), linkP = uiEl('div.togend', uiEl('div.togtx', uiEl('p', 'Send friends this link.'), link.e));
  const jP = uiEl('div.togend', uiEl('div.togtx', uiEl('h3', 'Joining'), uiTogWait(long)));
  const fT = uiEl('h3'), fX = uiEl('p'), failP = uiEl('div.togend', uiEl('div.togtx', fT, fX), uiEl('div.stamp.bad', uiEl('b', 'No contact')));
  const top = uiEl('p.err'), backT = uiEl('span'), goT = uiEl('span'), goB = uiBtn('slab', once(() => {
    if (V.step !== 'failed') { act.sound('click'); act.closeTogether(); act.resume(); return; }
    const r = V.role, l = V.lobby; act.sound('paper'); if (l === 'join') { act.joinAgain(); return; } act.unlink(); if (r === 'host') act.openLobby();
  }), goT), foot = uiEl('footer.togft', uiBtn('slab.ghost', () => { act.sound('paper'); act.unlink(); }, backT), goB);
  const headT = uiEl('h2'), e = uiEl('section.sheet.togsh', uiEl('header', headT, uiBtn('x', () => { act.sound('paper'); act.closeTogether(); }, uiIcon('remove'))), top, choose, lobbyP, jP, openP, linkP, failP, foot); e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Join game'); for (const x of [top, fT]) x.setAttribute('role', 'alert');
  const up = (v: TogetherView, first = false): void => {   // first: the sheet was closed until now
    const st = v.step, busyNow = st === 'making' || st === 'linking', guest = v.role === 'guest', turn = uiNew(e, 'step', st + guest), start = st === 'open' && !guest && !v.playing, idle = st === 'open' && guest && (!v.playing || !!v.error), other = uiNew(oB, 'start', start); V = v; if (turn || v.error) busy = 0; uiTx(headT, st === 'lobby' || (st === 'open' && !guest) ? 'Your lobby' : 'Join game');
    uiSh(list, v.lobby !== 'no'); uiSh(lobs, v.lobby !== 'no'); uiSh(away, v.lobby === 'no'); uiSh(who.e, !!v.link); uiSh(jP, busyNow); uiSh(lobbyP, st === 'lobby'); uiSh(linkP, (st === 'lobby' || (st === 'open' && v.more)) && !!v.link);
    if (st === 'lobby') { const old = v.playing ? null : act.saveInfo(); uiTx(lT, v.link ? 'Your lobby is open' : v.lobby === 'opening' ? 'Opening the lobby' : 'No lobby is open'); uiSh(lW, v.lobby === 'opening'); uiTx(lX, v.playing ? 'Whoever joins comes straight into your game.' : 'You can start already. They join by day.'); uiSh(lX, !!v.link); if (v.link) link.set(v.link); uiSh(lB, !!v.link && !v.playing); uiSh(lC, !!old); if (old) uiTx(lCT, 'Continue, day ' + old.day); }
    uiSh(choose, st === 'choose'); uiSh(openP, st === 'open'); uiSh(failP, st === 'failed'); uiSh(foot, st !== 'choose');
    if (st === 'open') {   // here v.error is only news: it is night, the friend went to the menu
      uiTx(ping, v.ping === null ? (v.names.length + 1) + ' players' : 'Ping ' + Math.round(v.ping) + ' ms');
      { const n = v.names.length, who = uiNames(v.names); uiTx(oT, who + (n > 1 ? ' are' : ' is') + (v.playing && !v.error ? ' in the game' : ' on the line')); } uiTx(oX, v.error || (v.playing ? 'You hold Post 7 together now.' : start ? 'Start a game now. It opens for your friend too.' : 'Your friend starts a game now. It opens here by itself.')); uiSh(oB, start); uiSh(oW, idle); if (start && (first || turn || other)) { const old = act.saveInfo(); uiSh(contB, !!old); if (old) uiTx(contT, 'Continue, day ' + old.day); }
    } else if (st === 'failed') { uiTx(fT, v.error || 'The two computers did not find each other.'); uiTx(fX, v.lobby === 'join' ? 'Go back to see the other open lobbies.' : guest ? 'Go back to see the open lobbies.' : 'Open the lobby again.'); uiTx(goT, 'Try again'); }
    uiSh(goB, st === 'failed' || ((st === 'open' || st === 'lobby') && v.playing && !idle)); if (st === 'open' || st === 'lobby') uiTx(goT, 'Continue playing'); uiTx(backT, st === 'lobby' && v.lobby !== 'can' ? 'Close the lobby' : st === 'open' ? 'End the connection' : busyNow ? 'Stop' : 'Back');
    const er = v.error && v.error !== seen && st !== 'open' ? v.error : '', at = st === 'failed' ? fT : top; uiTx(top, at === top ? er : '');
    if (er && er !== told) { act.sound('deny'); at.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 160 }); } told = er;
    if (turn && st === 'open') land(stamp, 120);
  };
  return { e, up, lobby };
};

const uiNameField = (): HTMLInputElement => { const i = uiEl('input.namei') as HTMLInputElement; i.maxLength = 16; i.spellcheck = false; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Your name'); return i; };
// ---------------------------------------------------------------- the screens
// the frame all of them stand in: the look, the icons and the size of everything. The page that says the game could not start uses it too
export const uiFrame = (root: HTMLElement, sized: (w: number, h: number, u: number) => void = () => {}): HTMLElement => {
  const style = document.createElement('style'); style.textContent = uiCss;
  const ui = uiEl('div.root'); ui.insertAdjacentHTML('afterbegin', uiSprite());
  root.append(style, ui);
  const size = (): void => {
    const W = window.innerWidth || 1920, H = window.innerHeight || 1080, U = Math.max(0.82, Math.min(W / 1920, H / 1080)); ui.style.setProperty('--u', U.toFixed(4) + 'px');
    ui.style.setProperty('--h', Math.max(0.5, Math.min(W / 1720, H / 1080)).toFixed(4) + 'px'); sized(W, H, U);
  };
  size(); window.addEventListener('resize', size); return ui;
};
export function createUi(root: HTMLElement, act: Actions, credits: string, version: string): Ui {
  let W = 1920, H = 1080, U = 1; const tell = act.tell, ui = uiFrame(root, (w, h, u) => { W = w; H = h; U = u; });
  // turning the wheel over a panel scrolls the panel, not the world
  const panel = (e: HTMLElement): HTMLElement => { e.classList.add('ui-on'); e.addEventListener('wheel', x => x.stopPropagation(), { passive: true }); e.addEventListener('contextmenu', x => x.preventDefault()); return e; };
  const try_ = (why: string | null, where: HTMLElement | null, ok: 'click' | 'paper' | 'stamp' = 'click'): boolean => {
    act.sound(why === null ? ok : 'deny');
    if (where) { uiTx(where, why || ''); if (why) setTimeout(() => { if (where.textContent === why) uiTx(where, ''); }, 5000); if (why) where.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 160 }); }
    return why === null;
  };
  const layers: Record<string, HTMLElement> = {};
  const layer = (name: string): HTMLElement => { const e = layers[name] = uiEl('div.layer.' + name); e.style.display = 'none'; ui.append(e); return e; };
  let shown = '';
  const show = (name: string): void => { if (shown === name) return; shown = name; for (const n of ['menu', 'day', 'night', 'report', 'over']) uiSh(layers[n], n === name); uiCl(ui, 'inmenu', name === 'menu'); pauseOff(); togPlace(); const f = document.activeElement; if (f instanceof HTMLElement && ui.contains(f) && !togL.contains(f) && !chE.contains(f) && !tell?.on) f.blur(); };
  const slab = (cls: string, icon: string | null, text: string, click: () => void): HTMLButtonElement => uiBtn('slab' + cls, click, icon ? uiIcon(icon) : null, uiEl('span', text));

  // ------------------------------------------------ sheets used by the menu and by the pause
  let keyAsk = false, muteShow = (): void => {}; const settingsSheet = (): HTMLElement => {
    const now = act.settings(), box = uiEl('div.set');
    const slide = (name: string, k: 'sensitivity' | 'volume' | 'music' | 'voice' | 'fov' | 'shake', a: number, b: number, step: number, say: (v: number) => string): void => {
      const i = document.createElement('input'), out = uiEl('b.setv', say(now[k])); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = String(step); i.value = String(now[k]); i.className = 'ui-range';
      const fill = (): void => i.style.setProperty('--f', ((Number(i.value) - a) / (b - a) * 100).toFixed(1) + '%'); fill();
      i.addEventListener('input', () => { const v = Number(i.value); out.textContent = say(v); fill(); act.set({ [k]: v } as Partial<Settings>); });
      i.addEventListener('change', () => { act.sound('click'); i.blur(); });
      box.append(uiEl('label.setr', uiEl('span', name), i, out));
    };
    const yesNo = (name: string, k: 'notes' | 'mute', text: string): void => { const seg3 = uiEl('div.seg'), two = [false, true].map(v => { const b = uiBtn('', () => { act.set({ [k]: v }); act.sound('click'); for (const x of two) uiCl(x.b, 'sel', x.v === v); }, v ? 'On' : 'Off'); uiCl(b, 'sel', now[k] === v); seg3.append(b); return { v, b }; }); if (k === 'mute') muteShow = () => { for (const x of two) uiCl(x.b, 'sel', x.v === act.settings().mute); }; box.append(uiEl('div.setr', uiEl('span', name), uiEl('div.mic', seg3, uiEl('p', text)))); };
    if (!act.signedIn()) { const i = uiNameField(); i.value = now.name || ''; i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') i.blur(); }); i.addEventListener('blur', () => { if (i.value.trim()) act.set({ name: i.value }); i.value = act.settings().name || ''; }); box.append(uiEl('div.setr', uiEl('span', 'Name'), i)); }
    slide(tapState.on ? 'Look speed' : 'Mouse speed', 'sensitivity', 0.2, 3, 0.05, v => v.toFixed(2)); slide('Field of view', 'fov', 60, 100, 1, v => v + '°'); slide('Screen shake', 'shake', 0, 1, 0.05, uiPct);
    yesNo('Mute', 'mute', ''); slide('Volume', 'volume', 0, 1, 0.02, uiPct); slide('Music', 'music', 0, 1, 0.02, uiPct); slide('Voices', 'voice', 0, 1.5, 0.05, uiPct);
    const seg = uiEl('div.seg'), all = (['auto', 'low', 'medium', 'high'] as Settings['quality'][]).map(q => { const b = uiBtn('', () => { act.set({ quality: q }); act.sound('click'); for (const x of all) uiCl(x.b, 'sel', x.q === q); }, { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' }[q]); uiCl(b, 'sel', now.quality === q); seg.append(b); return { q, b }; });
    const seg2 = uiEl('div.seg'), rates = [60, 120, 0].map(v => { const b = uiBtn('', () => { act.set({ fps: v }); act.sound('click'); for (const x of rates) uiCl(x.b, 'sel', x.v === v); }, v ? String(v) : 'No limit'); uiCl(b, 'sel', now.fps === v); seg2.append(b); return { v, b }; });
    box.append(uiEl('div.setr', uiEl('span', 'Quality'), seg), uiEl('div.setr', uiEl('span', 'Frame rate'), seg2)); const keyB = uiBtn('', () => { if (keyAsk) return; keyAsk = true; act.sound('click'); keyB.textContent = 'Press a key'; uiCl(keyB, 'sel', true); const stop = (t: string): void => { keyAsk = false; window.removeEventListener('keydown', hear, true); window.removeEventListener('mousedown', off, true); keyB.textContent = t; uiCl(keyB, 'sel', false); }, off = (): void => stop(uiKeyName(act.settings().talk)), hear = (e: KeyboardEvent): void => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape') { off(); return; } if (uiTaken.has(e.code) || !e.code) { act.sound('deny'); keyB.textContent = uiKeyName(e.code) + ' is taken, press another'; return; } act.set({ talk: e.code }); act.sound('click'); off(); }; window.addEventListener('keydown', hear, true); setTimeout(() => { if (keyAsk) window.addEventListener('mousedown', off, true); }, 0); }, uiKeyName(now.talk)); box.append(uiEl('div.setr', uiEl('span', 'Hold to talk'), uiEl('div.seg', keyB)));
    // the microphone: a bar that moves when it hears something says more than any text
    const micT = uiEl('p'), micB = uiEl('i'), micBar = uiEl('div.micb', micB), micS = document.createElement('select'); let micOn = false, micI = 0, most = 0; const micOff = (text: string): void => { micOn = false; clearInterval(micI); void act.micTest(false); micGo.textContent = 'Test it'; uiCl(micGo, 'sel', false); uiSh(micS, false); uiSh(micBar, false); uiTx(micT, text); };
    const micIn = (r: string | { id: string; name: string }[]): void => { if (!micOn) return; if (typeof r === 'string') { micOff(r); return; } micS.replaceChildren(...r.map(d => { const e = document.createElement('option'); e.value = d.id; e.textContent = d.name; return e; })); micS.value = act.settings().mic || (r[0] ? r[0].id : ''); uiSh(micS, r.length > 0); uiSh(micBar, true); most = 0; uiTx(micT, 'Say something. The bar has to move.'); clearInterval(micI); micI = window.setInterval(() => { if (!box.isConnected || !box.offsetParent) { micOff(''); return; } const v = act.micLevel(); most = Math.max(most, v); micB.style.transform = 'scaleX(' + Math.min(1, Math.sqrt(Math.max(0, v)) * 2.4).toFixed(3) + ')'; if (most > 0.01) uiTx(micT, 'It hears you. Your friends will too.'); }, 60); };
    const micGo = uiBtn('', () => { act.sound('click'); if (micOn) { micOff(''); return; } micOn = true; micGo.textContent = 'Stop'; uiCl(micGo, 'sel', true); uiTx(micT, 'The browser asks now. Choose Allow at the top of the window.'); void act.micTest(true).then(micIn); }, 'Test it'); micS.addEventListener('change', () => { micS.blur(); void act.micPick(micS.value).then(micIn); }); uiSh(micS, false); uiSh(micBar, false);
    box.append(uiEl('div.setr', uiEl('span', 'Microphone'), uiEl('div.mic', uiEl('div.seg', micGo), micS, micBar, micT)));
    // what may leave this computer by itself: nothing, until somebody says On
    if (tell) yesNo('Play notes', 'notes', 'Sent without your name, to balance the nights: the night you reached, what killed the post, what was built, the frame rate and your graphics card.'); return box;
  };
  const controlsSheet = (): HTMLElement => {   // a keyboard and a mouse, one page for the night and one for the day. The key under the pointer says more
    const talk = act.settings().talk, box = uiEl('div.kbox'), tabs: [string, HTMLButtonElement][] = [];
    const show = (t: 'night' | 'day'): void => {
      if (tapState.on) { box.replaceChildren(...tapHelp[t].map(([a, b, c]) => uiEl('div.tkh', uiEl('b', c ? uiIcon(c) : null, a), uiEl('span', b)))); for (const [n, b] of tabs) uiCl(b, 'sel', n === t); return; }
      const map: UiKeys = { ...uiControls[t], ...(tell ? { Digit8: ['Shift: Feedback', 'With Shift: write to the maker of the game, with a picture of this moment. The 8 of the number pad does the same' + (t === 'day' ? '. Without Shift it picks what lies open' : '')] as [string, string] } : {}), [talk]: ['Talk', 'Hold it to talk to your friends. You can choose another key in the settings'] }, big = uiEl('b'), text = uiEl('p'), say = (name: string, what: string): void => { uiTx(big, name); uiTx(text, what); }, rest = (): void => say('', 'Point at a key to read more.');
      const over = (e: HTMLElement, name: string, k: [string, string] | undefined): void => { if (!k) return; e.addEventListener('mouseenter', () => say(name, k[1])); e.addEventListener('mouseleave', rest); };
      const rows = uiBoard.map(r => uiEl('div.krow', ...r.map(([code, w, print]) => { const k = code ? map[code] : undefined, name = print ?? uiKeyName(code), e = code ? uiEl('div.kkey' + (k ? '.on' : ''), uiEl('b', name), k ? uiEl('i', k[0]) : null) : uiEl('div.kgap'); e.style.setProperty('--w', String(w)); over(e, name, k); return e; })));
      const mouse = uiEl('div.kmouse'); mouse.innerHTML = '<svg viewBox="0 0 90 130"><path d="M44 3H40Q8 3 6 40V52H44Z" class="on"/><path d="M46 3H50Q82 3 84 40V52H46Z" class="on"/><path d="M6 56V86Q8 127 45 127T84 86V56Z"/><rect x="38" y="16" width="14" height="27" rx="7" class="on"/></svg>';
      const lines = uiEl('div.kml', ...([['M1', 'Left button'], ['MW', 'Wheel'], ['M2', 'Right button']] as const).map(([c, name]) => { const e = uiEl('div.kmr', uiEl('span', name), uiEl('b', map[c][0])); over(e, name, map[c]); return e; }));
      box.replaceChildren(...rows, uiEl('div.kfoot', mouse, lines, uiEl('div.ksay', big, text))); rest(); for (const [n, b] of tabs) uiCl(b, 'sel', n === t);
    };
    for (const [n, name] of [['night', 'Combat'], ['day', 'Day']] as const) tabs.push([n, uiBtn('ktab', () => { act.sound('click'); show(n); }, uiIcon(n === 'night' ? 'moon' : 'sun'), uiEl('span', name))]);
    show(shown === 'day' ? 'day' : 'night'); return uiEl('div.keys2', uiEl('div.ktabs', ...tabs.map(t => t[1])), box);
  };
  const menuSettings = (): HTMLElement => { const box = settingsSheet(); box.append(uiEl('div.setr', uiEl('span', 'Keys'), uiEl('div.seg', uiBtn('', () => openSheet('Controls', controlsSheet), 'Controls')))); return box; };
  const creditsSheet = (): HTMLElement => {
    const box = uiEl('div.credits', uiEl('div.maker', uiEl('span', 'Created and directed by'), uiEl('b', 'Bilal Güvenç')), uiEl('p', 'Version ' + version)); let first = true;
    for (const raw of credits.split('\n')) {
      const l = raw.trim(); if (!l || /^\|?[\s:|-]+$/.test(l)) continue;
      const head = /^#+ /.test(l) || /^\*\*[^*]+\*\*$/.test(l), text = (l.startsWith('|') ? l.split('|').map(c => c.trim()).filter(c => c).join(', ') : l).replace(/^#+ /, '').replace(/^[-*] /, '').replace(/\*\*/g, '');
      if (head && first && /^credits$/i.test(text)) continue; first = false;
      box.append(uiEl(head ? 'h4' : 'p', text));
    }
    if (first) box.append(uiEl('p', 'Nothing listed yet.')); return box;
  };

  // ------------------------------------------------ 1. menu
  const menuL = layer('menu');
  const sheet = panel(uiEl('section.sheet')); uiSh(sheet, false);
  let sheetName = '';
  const twice = (): boolean => window.event instanceof MouseEvent && window.event.detail > 1;   // the second click of a double click
  const fill = (name: string, title: string, body: HTMLElement): void => sheet.replaceChildren(uiEl('header', uiEl('h2', title), uiBtn('x', () => { if (name === 'Controls') openSheet('Settings', menuSettings); else openSheet(name, () => body); }, uiIcon('remove'))), body);
  const openSheet = (name: string, make: () => HTMLElement, title = name): void => {
    if (sheetName === name && twice()) return; if (togOn) act.closeTogether(); tell?.close(); act.sound('paper');
    if (sheetName === name) { sheetName = ''; uiSh(sheet, false); } else {
      sheetName = name; asked = null; uiCl(sheet, 'wide', name === 'Controls'); fill(name, title, make()); uiSh(sheet, true); docks();
      sheet.animate([{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
    }
    for (const b of menuB) uiCl(b.b, 'sel', b.name === (sheetName === 'Controls' ? 'Settings' : sheetName));
  };
  // beside the menu a sheet begins where its button is, and moves up only as far as it has to. On a small phone it fills the height
  const dock = (e: HTMLElement | null, b: HTMLElement | null | undefined): void => { if (!e) return; const free = shown !== 'menu' || !b || ui.classList.contains('ui-small'); let top = ''; if (!free) { const h = e.offsetHeight, at = b.getBoundingClientRect().top; if (h) top = Math.max(16, Math.min(at, H - h - 24)).toFixed(0) + 'px'; } uiSt(e, 'top', top); uiSt(e, 'bottom', top ? 'auto' : ''); };
  const docks = (): void => { if (sheetName) dock(sheet, menuB.find(b => b.name === (sheetName === 'Controls' ? 'Settings' : sheetName))?.b); dock(tog.e, togOn ? togB : null); const f = tell ? ui.querySelector<HTMLElement>('.ui-fbs') : null; if (f) dock(f, tell!.on ? tellB : null); };
  if (typeof ResizeObserver !== 'undefined') { const o = new ResizeObserver(() => docks()); setTimeout(() => { o.observe(sheet); o.observe(tog.e); }); } window.addEventListener('resize', () => docks());
  window.addEventListener('keydown', e => { if (e.code === 'Escape' && sheetName && !togOn) { act.sound('paper'); sheetName = ''; uiSh(sheet, false); for (const b of menuB) uiCl(b.b, 'sel', false); } });
  // Before a game starts: who can join? Only where there are lobbies, and not when a lobby is open already or somebody is connected
  let LV: LobbyView | null = null, asked: (() => void) | null = null; const mayAsk = (): boolean => !!LV && !L && LV.see === 'off';   // asked = draws the question again
  const whoSheet = (go: (w: Crew) => void): HTMLElement => {
    const box = uiEl('div.whos'), opt = (w: Crew, icon: string, t: string, text: string): HTMLElement => uiBtn('togp', () => { if (twice()) return; if (w === 'friends' && !LV?.account) { act.sound('paper'); act.overlay(); return; } act.sound('stamp'); go(w); }, uiEl('span.role', uiIcon(icon)), uiEl('span.togpt', uiEl('h3', t), text), uiIcon('play'));
    asked = () => box.replaceChildren(opt('public', 'crowd', 'Public', 'Anybody can join from the list.'), opt('friends', 'radio', 'Friends only', LV?.account ? 'Only your friends can join.' : 'Sign in on games.bilalguvenc.com first.'), opt('off', 'person', 'Solo', 'Nobody can join.'));
    asked(); return box;
  };
  const start = (name: string, go: (w?: Crew) => void): void => { if (!mayAsk()) { act.sound('stamp'); go(); return; } act.sound('paper'); fill(name, 'Who can join?', whoSheet(go)); };
  let act2 = false; const newSheet = (): HTMLElement => { const rows: HTMLElement[][] = [], actX = uiEl('p.actx'), actB = [false, true].map(v => ({ v, b: uiBtn('', () => { act2 = v; act.sound('click'); actShow(); }, v ? 'Act two' : 'Act one') })), actShow = (): void => { for (const x of actB) uiCl(x.b, 'sel', x.v === act2); for (const r of rows) r.forEach((e, k) => uiSh(e, (k === 1) === act2)); uiTx(actX, act2 ? 'Post 7 is behind you. The flight, the road and the ship, with a crew that has seen ten nights.' : 'Ten nights at Post 7, until the helicopters come. Then act two.'); }; actShow(); const old = act.saveInfo() || act.stopInfo(), guest = !!L && L.role === 'guest', w = old ? 'Replaces your saved game, day ' + old.day + '.' + (guest ? ' Also ends the connection to your friend.' : '') : guest ? 'A new game ends the connection to your friend.' : ''; return uiEl('div.diffs', w ? uiEl('p.over1', w) : null, uiEl('div.setr', uiEl('span', 'Start with'), uiEl('div.seg', ...actB.map(x => x.b))), actX, ...([['easy', 'Easy', 1], ['normal', 'Normal', 2], ['hard', 'Hard', 3]] as [Difficulty, string, number][]).map(([d, name, crowd]) => {
    const amount = (icon: string, n: number, what: string): HTMLElement => { const e = uiEl('span.res', uiIcon(icon), String(n)); e.title = n + ' ' + what; return e; }, many = uiEl('em', 'Crowd'); for (let i = 0; i < 3; i++) many.append(uiIcon('crowd', i < crowd ? '' : 'pale')); const later = newAct2(1, d), costs = [START[d], { people: later.people.length, stock: later.stock }].map((st, k) => { const e = uiEl('div.costs', amount('person', st.people, 'people'), ...uiRES.map(r => amount(r, st.stock[r], RES_NAMES[r].toLowerCase()))); uiSh(e, (k === 1) === act2); return e; }); rows.push(costs);
    return uiBtn('diff', () => { if (!twice()) start('New game', w => act.newGame(d, w, act2)); }, uiEl('h3', name), ...costs, many, uiIcon('arrow', 'go'));
  })); };
  const menuB: { name: string; b: HTMLButtonElement }[] = [];
  const menuBtn = (name: string, make: () => HTMLElement): HTMLButtonElement => { const b = uiBtn('mi', () => openSheet(name, make), uiEl('span', name)); menuB.push({ name, b }); return b; };
  const noSheet = (): void => { if (sheetName) { sheetName = ''; uiSh(sheet, false); for (const b of menuB) uiCl(b.b, 'sel', false); } };
  const togInfo = uiEl('small'), togB = uiBtn('mi', () => { if (twice()) return; act.sound('paper'); if (togOn) act.closeTogether(); else act.together(); }, uiEl('span', 'Join game'), togInfo);
  const contInfo = uiEl('small'), contB = uiBtn('mi', () => { if (!act.saveInfo() && act.stopInfo()) { if (twice()) return; act.sound('stamp'); act.tryAgain(); return; } if (mayAsk()) openSheet('Continue', () => whoSheet(w => act.continueGame(w)), 'Who can join?'); else { act.sound('stamp'); act.continueGame(); } }, uiEl('span', 'Continue'), contInfo), newInfo = uiEl('small'), newB = menuBtn('New game', newSheet); newB.append(newInfo); menuB.push({ name: 'Continue', b: contB });
  // while two are connected, the friend waits here and sees what would end the connection
  const togMenu = (): void => { const i = act.saveInfo(), back = i ? null : act.stopInfo(), guest = !!L && L.role === 'guest', end = 'Ends the connection'; uiSh(contB, !!i || !!back); uiCl(contB, 'main', !!i || !!back); uiCl(newB, 'main', !i && !back); uiTx(contB.children[0] as HTMLElement, back ? 'Try again' : 'Continue'); uiTx(contInfo, !i && !back ? '' : guest ? end : back ? back.name + ', day ' + back.day : 'Day ' + i!.day); uiTx(newInfo, guest ? end : ''); const open = LV && LV.list ? LV.list.filter(x => x.same && x.players < x.max).length : 0; uiTx(togInfo, !L ? (open ? open + ' open' : '') : guest ? 'Your friend starts the game' : 'Connected'); };
  // your name: a guest is asked once, before the menu. Who has an account is called what the account says
  const whoI = uiNameField(), whoB = uiBtn('slab', () => { if (!whoI.value.trim()) { act.sound('deny'); whoI.focus({ preventScroll: true }); return; } act.sound('stamp'); act.set({ name: whoI.value }); if (!act.settings().name) { whoI.value = ''; whoI.focus({ preventScroll: true }); } }, 'Play'), whoE = uiEl('div.ask', uiEl('h3', 'Your name'), whoI, whoB); uiSh(whoE, false);
  whoI.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') whoB.click(); });
  const naming = (how: 'wait' | 'ask' | 'known'): void => { uiSh(menuN, how === 'known'); uiSh(whoE, how === 'ask'); if (how === 'ask') { noSheet(); if (!tapState.on) whoI.focus({ preventScroll: true }); } };
  const tellB = tell ? uiBtn('mi', () => { if (twice()) return; if (tell.on) { act.sound('paper'); tell.close(); } else tell.open(); }, uiEl('span', 'Feedback')) : null;   // only in a game that has a key for it
  const title = uiEl('h1.logo', uiSvg('logop', '0 0 1063 590', uiLogo)); title.setAttribute('aria-label', 'Last Post');
  const mark = (b: HTMLElement | null, small = false): HTMLElement | null => { if (b) { uiCl(b, 'mbt', true); uiCl(b, 'less', small); } return b; };
  const menuN = uiEl('nav', mark(contB), mark(newB), mark(togB), mark(menuBtn('Settings', menuSettings), true), mark(tellB, true), mark(menuBtn('Credits', creditsSheet), true));
  menuL.append(panel(uiEl('section.poster', uiEl('div.ppad', title, whoE, menuN), uiSvg('scene', '0 44 640 296', uiScene('menu')))), sheet);

  // ------------------------------------------------ 2. day
  const dayL = layer('day');
  type Tab = 'build' | 'craft' | 'town' | ''; let S: GameState | null = null, I: DayInfo | null = null, openId = 0, tab: Tab = 'build', wasDay = 0, reportB: HTMLElement | null = null;
  // what was just asked for counts until the answer is there: on the friend's computer that takes a moment, and two quick clicks must count twice
  const hope = <T,>(): { ask(v: T): T; now(v: T): T } => { let want: T | null = null, till = 0; return { ask: v => { want = v; till = performance.now() + 1200; return v; }, now: v => { if (want !== null && (performance.now() > till || JSON.stringify(v) === JSON.stringify(want))) want = null; return want ?? v; } }; };
  const armH = hope<ArmPlan>(), scoutH = hope<ScoutPlan>(), gateH = hope<boolean>();
  // a box to tick, and minus and plus around a number
  const tick = (text: string, click: () => void): HTMLButtonElement => { const b = uiBtn('tick', () => { act.sound('click'); click(); refresh(); }, uiEl('span.tbox', uiIcon('check')), uiEl('span', text)); b.setAttribute('role', 'checkbox'); return b; }, upTick = (b: HTMLElement, on: boolean): void => { uiCl(b, 'sel', on); if (uiNew(b, 'ac', on)) b.setAttribute('aria-checked', String(on)); };
  const stepRow = (icon: string, name: string, step: (d: -1 | 1) => void, ...more: UiKid[]): { e: HTMLElement; n: HTMLElement; box: HTMLElement; less: HTMLButtonElement; plus: HTMLButtonElement } => {
    const n = uiEl('b'), b = (d: -1 | 1, i: string, t: string): HTMLButtonElement => { const x = uiBtn('stb', () => { act.sound('click'); step(d); refresh(); }, uiIcon(i)); x.title = t; x.setAttribute('aria-label', name + ', ' + t.toLowerCase()); return x; }, less = b(-1, 'minus', 'One less'), plus = b(1, 'plus', 'One more'), box = uiEl('span.step', less, n, plus);
    return { e: uiEl('div.srow', uiIcon(icon), uiEl('span.srt', uiEl('b', name), ...more), box), n, box, less, plus };
  };
  // top strip
  const dNum = uiEl('b'), dOf = uiEl('small'), clockT = uiEl('b.clk'), sunI = uiIcon('sun', 'sunm'), sunDone = uiEl('i.sundone'), dusk = uiEl('span.dusk', 'Dusk soon');
  const speeds = ([[0, 'pause', 'Pause'], [1, 'play', 'Normal speed'], [3, 'fast', 'Three times as fast']] as [0 | 1 | 3, string, string][]).map(([v, i, t]) => { const b = uiBtn('spd', () => { act.sound('click'); act.speed(v); }, uiIcon(i)); b.title = t; b.setAttribute('aria-label', t); return { v, b }; });
  const resE = uiRES.map(r => { const n = uiEl('b'), d = uiEl('i.delta'), e = uiEl('div.stk', uiIcon(r), n, uiEl('small', RES_NAMES[r]), d); e.title = RES_NAMES[r]; return { r, n, d, e, last: NaN }; });
  const meter = (icon: string, name: string): { e: HTMLElement; n: HTMLElement } => { const n = uiEl('b'); return { n, e: uiEl('div.stk', uiIcon(icon), n, uiEl('small', name)) }; };
  const bedsE = meter('bed', 'Beds used'), powE = meter('power', 'Power used'), eatE = meter('meal', 'Food a day');
  const strip = panel(uiEl('header.strip', uiEl('div.dayn', dNum, dOf), uiEl('div.time', clockT, uiEl('div.sunl', uiEl('i.sundusk'), sunDone, sunI), dusk), uiEl('div.spds', ...speeds.map(x => x.b)), uiEl('div.stock', ...resE.map(x => x.e)), uiEl('div.stock.right', bedsE.e, powE.e, eatE.e)));
  // people
  const linkSign = (cls: string, ...mark: UiKid[]): { e: HTMLElement; ms: HTMLElement; who: HTMLElement } => { const ms = uiEl('span'), who = uiEl('b', 'Friend connected'), e = uiEl('div.' + cls, ...mark, who, ms); uiSh(e, false); return { e, ms, who }; }, linkD = linkSign('toglk', uiEl('span.role', uiIcon('radio')));
  const plHead = uiEl('span'), plist = uiEl('div.plist'), people = panel(uiEl('section.people', uiEl('div.togr', uiEl('div.phd', uiEl('b', 'People'), plHead), linkD.e), plist));
  const tripOf = (s: GameState, id: number): GameState['trips'][number] | undefined => s.trips.find(t => t.people.includes(id));
  const jobText = (s: GameState, p: Person): [string, string] => { const t = tripOf(s, p.id); return t ? ['trip', 'Back at ' + uiHour(t.back)] : [p.job, uiJobs[p.job] || uiJobs.rest]; };
  const inTeam = (s: GameState): Person[] => s.people.filter(p => p.task === 'scout'), nameList = (l: { name: string }[]): string => l.length < 2 ? l.map(p => p.name).join('') : l.slice(0, -1).map(p => p.name).join(', ') + ' and ' + l[l.length - 1].name;
  const mkPerson = (p: Person): HTMLElement => {
    const r: Record<string, any> = { role: uiIcon(p.role), name: uiEl('b'), trade: uiEl('small'), ji: uiIcon('rest'), jt: uiEl('span'), hp: uiEl('i'), mood: uiEl('i'), face: uiIcon('mood'), you: uiEl('em', 'You'), ord: uiEl('span'), boot: uiIcon('trip') }; r.tag = uiEl('span.ord', r.boot, r.ord);
    const e = uiBtn('card', () => { if (twice()) return; act.sound('paper'); openId = openId === p.id ? 0 : p.id; refresh(); }, uiEl('span.role', r.role), uiEl('span.cb', uiEl('span.cn', r.name, r.trade), uiEl('span.cj', r.ji, r.jt, r.tag), uiEl('span.bars', uiIcon('medic'), uiEl('span.bar.hp', r.hp), r.face, uiEl('span.bar.mood', r.mood))), r.you);
    uiRefs.set(e, r); return e;
  };
  const upPerson = (e: HTMLElement, p: Person): void => {
    const s = S as GameState, r = uiR(e), [j, t] = jobText(s, p);
    uiTx(r.name, p.name); uiTx(r.trade, ROLES[p.role].name); uiUse(r.role, p.role); uiUse(r.ji, j); uiTx(r.jt, p.hp < HURT_LIMIT ? 'Wounded, resting' : t);
    const o = p.task ?? 'auto', team = o === 'scout'; uiSh(r.tag, o !== 'auto' && !(team && j === 'trip')); uiSh(r.boot, team); uiSh(r.ord, !team); uiCl(r.tag, 'team2', team); if (uiNew(r.tag, 'o', o)) { const q = uiTasks.find(x => x.id === o) || uiTasks[0]; uiTx(r.ord, q.name); r.tag.title = team ? 'Scout team' : 'Order: ' + q.name; }
    uiSt(r.hp, 'width', Math.round(p.hp / p.maxHp * 100) + '%'); uiSt(r.mood, 'width', Math.round(p.mood) + '%'); uiCl(e, 'hurt', p.hp < HURT_LIMIT); uiCl(e, 'sad', p.mood < 20); uiUse(r.face, p.mood < 40 ? 'low' : 'mood');
    if (uiNew(e, 'tt', Math.round(p.hp) + uiMood(p.mood))) e.title = 'Health ' + Math.round(p.hp) + ' of ' + p.maxHp + '. Mood: ' + uiMood(p.mood).toLowerCase() + '.'; uiCl(e, 'you', p.id === s.you); const them = s.mates?.find(m => m.id === p.id), mate = !!them; uiCl(e, 'mate', mate); uiTx(r.you, them ? them.name || 'Friend' : 'You'); uiCl(e, 'open', p.id === openId); uiCl(e, 'out', j === 'trip');
  };
  // the full card
  const fN = uiEl('h2'), fRole = uiIcon('none'), fTr = uiEl('p'), fTt = uiEl('p'), fHp = uiEl('b'), fHpB = uiEl('i'), fMo = uiEl('b'), fMoB = uiEl('i'), fK = uiEl('b'), fNi = uiEl('b'), fErr = uiEl('p.err'), fYou = uiEl('span'), fOrd = uiEl('p');
  const fJobs = uiTasks.map(j => ({ j, b: uiBtn('job', () => { try_(act.task(openId, j.id), fErr); refresh(); }, uiIcon(j.icon), uiEl('span', j.name)) }));
  const fPlay = uiBtn('slab.wide', () => { try_(act.playAs(openId), fErr, 'stamp'); refresh(); }, uiIcon('aim'), fYou);
  const full = panel(uiEl('section.full', uiEl('header', uiEl('span.role', fRole), fN, uiBtn('x', () => { act.sound('paper'); openId = 0; refresh(); }, uiIcon('remove'))), uiEl('div.ftxt', fTr, fTt),
    uiEl('div.frow', uiEl('span', 'Health'), uiEl('span.bar.hp', fHpB), fHp), uiEl('div.frow', uiEl('span', 'Mood'), uiEl('span.bar.mood', fMoB), fMo), uiEl('div.fnum', uiEl('span', 'Stopped ', fK), uiEl('span', 'Nights ', fNi)),
    uiEl('h4', 'Orders'), uiEl('div.jobs', ...fJobs.map(x => x.b)), fOrd, fErr, fPlay));
  const upFull = (s: GameState): void => {
    const p = s.people.find(x => x.id === openId); uiSh(full, !!p); if (!p) { openId = 0; return; }
    if (uiNew(full, 'id', p.id)) { uiTx(fErr, ''); full.animate([{ transform: 'translateX(-24px)' }, { transform: 'none' }], { duration: 140, easing: 'ease-out' }); }
    const [j] = jobText(s, p), out = j === 'trip', hurt = p.hp < HURT_LIMIT;
    uiTx(fN, p.name); uiUse(fRole, p.role); uiTx(fTr, ROLES[p.role].name + '. ' + ROLES[p.role].text + '.'); uiTx(fTt, TRAITS[p.trait].name + '. ' + TRAITS[p.trait].text + '.');
    uiTx(fHp, Math.round(p.hp) + ' / ' + p.maxHp); uiSt(fHpB, 'width', Math.round(p.hp / p.maxHp * 100) + '%'); uiTx(fMo, uiMood(p.mood)); uiSt(fMoB, 'width', Math.round(p.mood) + '%'); uiCl(full, 'hurt', hurt); uiCl(full, 'sad', p.mood < 20); uiTx(fK, p.kills); uiTx(fNi, p.nights);
    for (const x of fJobs) { const on = (p.task ?? 'auto') === x.j.id; uiCl(x.b, 'sel', on); if (on) uiTx(fOrd, x.j.text); }
    const you = p.id === s.you, them = s.mates?.find(m => m.id === p.id), mate = !!them; uiTx(fYou, hurt && !out ? 'Too badly hurt to fight' : you ? 'You play ' + p.name + ' tonight' : them ? (them.name || 'Your friend') + ' plays ' + p.name : out ? p.name + ' is out' : 'Play as ' + p.name + ' tonight'); uiCl(fPlay, 'sel', you); uiCl(fPlay, 'mate', mate); uiOff(fPlay, you || mate || out || hurt);
  };
  // costs
  const mkCost = (c: Cost): HTMLElement => { const e = uiEl('span.costs'); for (const k of uiRES) if (c[k]) { const x = uiEl('span.res', uiIcon(k), String(c[k])); x.dataset.r = k; e.append(x); } return e; };
  const upCost = (e: HTMLElement, c: Cost, st: Stock): boolean => { let ok = true; for (const x of e.children as unknown as HTMLElement[]) { const k = x.dataset.r as ResId, few = Math.floor(st[k]) < (c[k] || 0); if (few) ok = false; uiCl(x, 'few', few); } return ok; };
  // what is missing for it: "4 more parts and 2 more wood"
  const short = (c: Cost, st: Stock): string => { const m = uiRES.map(k => [k, Math.ceil(c[k] || 0) - Math.floor(st[k])] as [ResId, number]).filter(x => x[1] > 0).map(([k, n]) => n + ' more ' + (n === 1 ? RES_NAMES[k].toLowerCase().replace(/s$/, '') : RES_NAMES[k].toLowerCase())); return m.length < 2 ? m.join('') : m.slice(0, -1).join(', ') + ' and ' + m[m.length - 1]; };
  // what the armoury makes tonight: "36 shells, 72 light"
  const rounds = (v: ArmView): string => uiAMMO.filter(a => v.rounds[a] > 0).map(a => v.rounds[a] + ' ' + uiROUNDS[a]).join(', ').replace(/(light|heavy)$/, '$1 rounds');
  // build
  let peek: StructKind | null = null;
  const bT = uiEl('b'), bX = uiEl('p'), bE = uiEl('p.err');
  const builds = BUILD_ORDER.map(k => {
    const d = STRUCTS[k], c = mkCost(d.cost);
    const b = uiBtn('tile', () => { const i = I, s = S; if (!i || !s) return; uiTx(bE, ''); if (i.tool === k) { if (twice()) return; act.sound('click'); act.tool(null); } else if (!upCost(c, d.cost, s.stock)) try_('Needs ' + short(d.cost, s.stock) + '.', bE); else { act.sound('paper'); act.tool(k); } refresh(); }, uiIcon(k), uiEl('span', d.name), c);
    b.addEventListener('pointerenter', () => { peek = k; upBuildText(); }); b.addEventListener('pointerleave', () => { if (peek === k) peek = null; upBuildText(); }); b.addEventListener('focus', () => { peek = k; upBuildText(); }); b.addEventListener('blur', () => { peek = null; upBuildText(); });
    return { k, d, b, c };
  });
  const toolBtn = (t: 'move' | 'remove', name: string): HTMLButtonElement => uiBtn('rem', () => { if (twice()) return; act.sound('click'); act.tool(I && (I.tool === t || (t === 'move' && I.hand > 0)) ? null : t); refresh(); }, uiIcon(t), uiEl('span', name));
  const moveB = toolBtn('move', 'Move'), remB = toolBtn('remove', 'Remove'), turnB = uiBtn('rem', () => { act.sound('click'); act.rotate(); }, uiIcon('turn'), uiEl('span', 'Turn'), uiEl('kbd', 'R'));
  const upBuildText = (): void => {
    const t = I ? I.tool : null, n = I ? I.hand : 0, k = n ? null : peek || (t && t !== 'remove' && t !== 'move' ? t : null), d = k ? STRUCTS[k] : null, them = n > 1 ? 'them' : 'it';
    uiTx(bT, d ? d.name : n ? uiMany(n, 'piece', 'pieces') + ' in your hand' : t === 'move' ? 'Move' : t === 'remove' ? 'Remove' : 'Pick something to build');
    uiTx(bX, d ? d.text + (d.power < 0 ? ' Needs ' + -d.power + ' power.' : '') + (d.line ? ' Drag to place a row.' : '') + (t === k ? ' The right button lets go.' : '') : n ? 'R turns ' + them + ', the right button puts ' + them + ' back.' : t === 'move' ? 'Click a piece or drag around several.' : t === 'remove' ? 'Click a piece or drag around several. Everything they cost comes back.' : '');
  };
  // what the night broke and what is not up again yet
  const lostT = uiEl('span'), lostX = uiBtn('x', () => { act.sound('paper'); for (const q of [...(S && S.lost || [])]) act.forget(q.id); refresh(); }, uiIcon('remove')), lostE = uiEl('div.lost', uiIcon('repair'), lostT, lostX); lostX.title = 'Do not put them up again'; lostX.setAttribute('aria-label', lostX.title);
  const upLost = (s: GameState): void => {
    const l = s.lost || [], need: Cost = {}; uiSh(lostE, l.length > 0); if (!l.length) return; for (const q of l) for (const k of uiRES) { const c = raiseCost(q.kind)[k]; if (c) need[k] = (need[k] || 0) + c; }
    const few = short(need, s.stock), one = l.length === 1; uiTx(lostT, uiMany(l.length, 'fallen piece', 'fallen pieces') + (few ? (one ? ' waits for ' : ' wait for ') + few + '.' : one ? ' goes up again by itself.' : ' go up again by themselves.')); uiCl(lostE, 'bad', !!few);
  };
  const group = (t: string, ...kids: HTMLElement[]): HTMLElement => uiEl('div.grp', uiEl('h4', t), uiEl('div.tiles', ...kids));   // B changes which of the two the numbers belong to
  const buildP = uiEl('div.pane', lostE, uiEl('div.rems', moveB, remB, turnB), group('Defence', ...builds.filter(x => x.d.group === 'defence').map(x => x.b)), group('Base', ...builds.filter(x => x.d.group === 'base').map(x => x.b)), uiEl('div.about', bT, bX, bE));
  // the card of a building that was clicked, it takes the place of the tiles
  const cdIc = uiIcon('hq'), cdN = uiEl('h2'), cdX = uiEl('p'), cdHpB = uiEl('i'), cdHp = uiEl('b'), cdLv = [1, 2, 3].map(() => uiEl('i')), cdLvT = uiEl('b'), cdLvR = uiEl('div.frow', uiEl('span', 'Level'), uiEl('span.lvl', ...cdLv), cdLvT), cdGain = uiEl('p.gain'), cdNote = uiEl('p'), cdE = uiEl('p.err');
  const cdUpT = uiEl('span'), cdCost = uiEl('span.costs'), cdWhy = uiEl('p.err'), cdUpB = uiBtn('slab.wide.cup', () => { if (!I || twice()) return; try_(act.improve(I.pick), cdE, 'stamp'); refresh(); }, uiIcon('arrow'), uiEl('span', 'Improve'), cdCost), cdUp = uiEl('div.pane2', uiEl('h4.h4r', 'Next level', cdUpT), cdUpB, cdWhy);
  const cdBack = uiEl('span.costs'), cdGive = uiEl('p.back', 'Gives back', cdBack), cdDo = uiEl('div.rems', uiBtn('rem', () => { if (!I) return; act.sound('paper'); act.move([I.pick]); refresh(); }, uiIcon('move'), uiEl('span', 'Move')), uiBtn('rem', () => { if (!I) return; act.sound('paper'); act.takeDown(I.pick); refresh(); }, uiIcon('remove'), uiEl('span', 'Take down')));
  const gateNow = (s: GameState): boolean => gateH.now(!!s.gate), gateTick = (): HTMLButtonElement => tick('Let everybody in while a bed is free', () => { if (S) act.gate(gateH.ask(!gateNow(S))); }), cdGate = gateTick();
  // the armoury: it decides by itself, or crate by crate by hand. What is not chosen it shares out anyway
  const armNow = (s: GameState): ArmPlan => armH.now(s.arm ?? ecoArmPlan()), armHand = (p: ArmPlan, crates: number): { of: Record<AmmoId, number>; left: number } => { const of = { shell: 0, light: 0, heavy: 0 }; let left = crates; for (const a of uiAMMO) { of[a] = Math.min(left, p.want[a]); left -= of[a]; } return { of, left }; };
  const armB = [true, false].map(auto => ({ auto, b: uiBtn('opt', () => { const s = S; if (!s) return; act.sound('click'); const p = armNow(s); if (p.auto !== auto) act.arm(armH.ask({ auto, want: auto ? p.want : armView({ ...s, arm: p }).split })); refresh(); }, auto ? 'Automatic' : 'By hand') }));   // by hand starts with what it had decided
  const armR = uiAMMO.map(a => { const gun = Object.values(WEAPONS).find(w => w.ammo === a), t1 = uiEl('small'), t2 = uiEl('small'); return { a, gun: gun ? gun.name.charAt(0).toLowerCase() + gun.name.slice(1) : '', t1, t2, r: stepRow(a, RECIPES[a].name, d => { const s = S; if (!s) return; const p = armNow(s), h = armHand(p, armView({ ...s, arm: p }).crates); h.of[a] = Math.max(0, h.of[a] + d); act.arm(armH.ask({ auto: false, want: h.of })); }, t1, t2) }; });
  const armN = uiEl('span'), armX = uiEl('p.note'), armP = uiEl('div.arm', uiEl('h4.h4r', 'Tonight', armN), uiEl('div.opts', ...armB.map(x => x.b)), ...armR.map(x => x.r.e), armX);
  const upArm = (s: GameState): void => {
    const p = armNow(s), v = armView({ ...s, arm: p }), h = armHand(p, v.crates); for (const x of armB) uiCl(x.b, 'sel', x.auto === p.auto); uiTx(armN, p.auto ? uiMany(v.crates, 'crate', 'crates') : v.crates - h.left + ' of ' + uiMany(v.crates, 'crate', 'crates'));
    for (const x of armR) { const gun = s.weapons.some(w => WEAPONS[w].ammo === x.a); uiTx(x.r.n, p.auto ? v.split[x.a] : h.of[x.a]); uiCl(x.r.box, 'fix', p.auto); uiOff(x.r.less, !h.of[x.a]); uiOff(x.r.plus, !h.left); uiCl(x.r.e, 'quiet', !gun); uiTx(x.t1, gun ? 'For the ' + x.gun : 'No gun yet'); uiTx(x.t2, Math.floor(s.ammo[x.a]) + ' in store' + (v.rounds[x.a] ? ', +' + v.rounds[x.a] + ' tonight' : '')); }
    uiTx(armX, !h.left ? '' : h.left === 1 ? 'The last one goes where the least is left.' : 'The other ' + h.left + ' go where the least is left.'); uiSh(armX, !p.auto && h.left > 0);
  };
  const cardP = uiEl('div.pane.bcard', uiEl('div.hd', uiEl('span.role', cdIc), cdN, uiBtn('x', () => { act.sound('paper'); act.pick(0); refresh(); }, uiIcon('remove'))), cdX, cdLvR, uiEl('div.frow', uiEl('span', 'Health'), uiEl('span.bar.hp', cdHpB), cdHp), cdGain, cdNote, cdGate, armP, cdUp, cdE, cdDo, cdGive);
  // one line about what goes on in there right now. true = it is bad news
  const cardNote = (s: GameState, i: DayInfo, b: Struct): [string, boolean] => {
    if (b.kind === 'farm') { const h = workLeft({ ...s, structs: [b] }).farm, w = s.people.filter(p => p.job === 'farm'), many = s.structs.filter(q => q.kind === 'farm' && q.hp > 0).length > 1; return [h < 0.01 ? 'Done for today.' : (w.length ? nameList(w) + (w.length > 1 ? ' work' : ' works') + (many ? ' in the gardens. ' : ' here. ') : 'Nobody works here right now. ') + uiMany(Math.ceil(h - 0.01), 'hour', 'hours') + ' left to do today.', false]; }
    if (b.kind === 'shop') { const q = s.queue[0]; return [q ? 'On the bench: ' + low1(RECIPES[q.recipe].name) + ', ' + workH(q.work) + ' left' + (s.queue.length > 1 ? ', ' + (s.queue.length - 1) + ' more waiting' : '') + '.' : 'Nothing is on the bench.', false]; }
    if (b.kind === 'bunk' || b.kind === 'hq') return [s.people.length + ' people, ' + uiMany(i.beds, 'bed', 'beds') + ' at the post.', s.people.length > i.beds];
    if (b.kind === 'clinic') { const n = s.people.filter(p => p.hp < p.maxHp).length; return [(n ? uiMany(n, 'person is', 'people are') + ' not well yet.' : 'Everybody is well.') + ' First-aid kits: ' + giftT(s, i, 'medkit') + '.', false]; }
    if (b.kind === 'gen') return [i.powerUsed > i.powerMade ? i.powerUsed + ' power is needed, only ' + i.powerMade + ' is there.' : i.powerUsed + ' of ' + i.powerMade + ' power is used.', i.powerUsed > i.powerMade];
    if (b.kind === 'turret' || b.kind === 'lamp') { let left = i.powerMade, got = false; for (const k of ['turret', 'lamp'] as const) for (const q of s.structs) if (q.kind === k && q.hp > 0 && left >= -STRUCTS[k].power) { left += STRUCTS[k].power; got = got || q === b; } return ['Uses ' + -STRUCTS[b.kind].power + ' power' + (got ? ' and gets it.' : '. There is not enough for it.'), !got]; }   // the night hands it out in this order
    return ['', false];
  };
  const upCard = (s: GameState, i: DayInfo, b: Struct): void => {
    const d = STRUCTS[b.kind], lv = LEVELS[b.kind], l = b.lvl ?? 1, up = improveCost(b), [note, bad] = cardNote(s, i, b);
    if (uiNew(cardP, 'id', b.id)) { uiTx(cdE, ''); bodyP.scrollTop = 0; cardP.animate([{ transform: 'translateX(24px)' }, { transform: 'none' }], { duration: 140, easing: 'ease-out' }); }
    uiUse(cdIc, b.kind); uiTx(cdN, d.name); uiTx(cdX, uiDoes[b.kind] || d.text); uiSt(cdHpB, 'width', Math.round(b.hp / d.hp * 100) + '%'); uiTx(cdHp, Math.ceil(b.hp) + ' / ' + d.hp); uiCl(cardP, 'hurt', b.hp < d.hp * 0.4);
    uiSh(cdLvR, !!lv); uiSh(cdGain, !!lv && b.kind !== 'armoury');   // there the list below says it
     if (lv) { cdLv.forEach((e, j) => uiCl(e, 'on1', j < l)); uiTx(cdLvT, l + ' of 3'); uiTx(cdGain, lv.gain[l - 1]); }
    uiTx(cdNote, note); uiSh(cdNote, !!note); uiCl(cdNote, 'bad', bad); uiSh(cdGate, b.kind === 'gate'); upTick(cdGate, gateNow(s)); uiSh(armP, b.kind === 'armoury'); if (b.kind === 'armoury') { upArm(s); uiTx(armG, 'Petrol bombs: ' + giftT(s, i, 'molotov') + '. Clock bombs: ' + giftT(s, i, 'clock') + '.'); }
    uiSh(cdUp, !!up); if (up && lv) { if (uiNew(cdCost, 'k', b.kind + l)) cdCost.replaceChildren(...mkCost(up).children); const ok = upCost(cdCost, up, s.stock); uiTx(cdUpT, lv.gain[l as 1 | 2]); uiOff(cdUpB, !ok); uiTx(cdWhy, ok ? '' : 'Needs ' + short(up, s.stock) + '.'); }
    uiSh(cdDo, b.kind !== 'hq'); uiSh(cdGive, b.kind !== 'hq'); if (uiNew(cdBack, 'k', b.kind + l)) cdBack.replaceChildren(...lootKids(refund(b)));   // the station itself stays where it is
  };
  const picked1 = (s: GameState, i: DayInfo): Struct | null => (i.pick && !i.tool && !i.hand && !i.town && s.structs.find(b => b.id === i.pick && b.hp > 0)) || null;
  // craft
  const gNote = uiEl('p.note.bad', 'Build a workshop to make these.'), cE = uiEl('p.err.float'), qBox = uiEl('div.queue'), qNote = uiEl('p.note'), workH = (w: number): string => (Math.ceil(w * 10) / 10).toFixed(1) + ' h';
  const have = (s: GameState, r: RecipeId): boolean => r === 'smg' || r === 'rifle' ? s.weapons.includes(r) : r === 'arms1' ? s.arms >= 1 : r === 'arms2' ? s.arms >= 2 : r === 'arms3' ? s.arms >= 3 : s.upgrades.includes(r as UpgradeId);
  const crafts = RECIPE_ORDER.filter(k => RECIPES[k].group === 'gun').map(k => {
    const d = RECIPES[k], c = mkCost(d.cost), own = uiEl('em.own'), why = uiEl('em.why');
    const b = uiBtn('row', () => { const s = S; if (!s) return; try_(act.craft(k), cE, 'paper'); refresh(); }, uiIcon(k), uiEl('span.rn', uiEl('span', d.name), uiEl('small', d.text)), c, own, why);
    b.title = d.text + '. ' + d.work + ' hours of work for one person.'; return { k, d, b, c, own, why };
  });
  // bombs and bandages come by themselves, for nothing
  const giftRows = (['molotov', 'clock', 'medkit'] as const).map(k => { const st = uiEl('small'); return { k, st, e: uiEl('div.gift', uiIcon(k), uiEl('span', RECIPES[k].name), st) }; }), giftT = (s: GameState, i: DayInfo, k: keyof Gifts): string => Math.floor(s[k]) + (i.arm.gifts[k] ? ' (+' + i.arm.gifts[k] + ' tonight)' : ' (full)');
  const armG = uiEl('p.note'); armP.append(armG);
  // ammunition is not crafted: the way to the armoury
  const amT = uiEl('b'), amX = uiEl('small'), amB = uiBtn('lnk', () => { const q = S && S.structs.find(b => b.kind === 'armoury' && b.hp > 0); act.sound('paper'); if (q) act.pick(q.id); else setTab('build'); refresh(); }, uiIcon('armoury'), uiEl('span', amT, amX), uiIcon('play'));
  const craftP = uiEl('div.pane', uiEl('div.qbox', uiEl('h4', 'On the bench'), qBox, qNote), cE, amB, uiEl('div.grp', uiEl('h4', 'Free every evening'), ...giftRows.map(x => x.e)), uiEl('div.grp', uiEl('h4', 'Guns and gear'), gNote, ...crafts.map(x => x.b)));
  const upCraft = (s: GameState, i: DayInfo): void => {
    const shop = s.structs.some(x => x.kind === 'shop' && x.hp > 0), makers = s.people.filter(p => p.job === 'craft' && !tripOf(s, p.id)).length;
    // one line per place in the queue, so that a click on "cancel" always means that place
    uiList(qBox, s.queue.slice(0, 5), q => s.queue.indexOf(q) + q.recipe, q => { const f = uiEl('i'), l = uiEl('small'), n = s.queue.indexOf(q), e = uiEl('div.q', uiIcon(q.recipe), uiEl('span', RECIPES[q.recipe].name), l, uiBtn('x', () => { act.sound('paper'); act.cancelCraft(n); refresh(); }, uiIcon('remove')), uiEl('span.bar', f)); (e.children[3] as HTMLElement).title = 'Cancel, everything comes back'; uiRefs.set(e, { f, l }); return e; }, (e, q) => { const r = uiR(e), w = RECIPES[q.recipe].work; uiSt(r.f, 'width', Math.round((1 - q.work / w) * 100) + '%'); const wait = RECIPES[q.recipe].needsShop && !shop; uiTx(r.l, wait ? 'Needs a workshop' : workH(q.work)); uiCl(r.l, 'bad', wait); });
    uiTx(qNote, !s.queue.length ? 'Nothing right now.' : (s.queue.length > 5 ? s.queue.length - 5 + ' more waiting. ' : '') + (!makers ? 'Nobody is free for it right now.' : uiMany(makers, 'person', 'people') + ' crafting.'));
    const arms = s.structs.some(b => b.kind === 'armoury' && b.hp > 0), night = rounds(i.arm); uiTx(amT, !arms ? 'No armoury' : night ? 'Tonight ' + night : 'No ammunition tonight'); uiTx(amX, arms ? '' : 'Build one, it makes ammunition for free.');
    for (const x of giftRows) uiTx(x.st, arms || x.k === 'medkit' ? giftT(s, i, x.k) : Math.floor(s[x.k]) + ' in store, no armoury');
    uiSh(gNote, !shop); for (const x of crafts) {
      const done = have(s, x.k), busy = s.queue.some(q => q.recipe === x.k), ok = upCost(x.c, x.d.cost, s.stock), noShop = x.d.needsShop && !shop, before = !!x.d.needs && !have(s, x.d.needs);
      uiSh(x.b, !(x.k === 'arms2' && !have(s, 'arms1')) && !(x.k === 'arms3' && !have(s, 'arms2')) && !(x.k === 'arms1' && s.arms > 1) && !(x.k === 'arms2' && s.arms > 2));
      uiTx(x.own, done ? 'Done' : ''); uiCl(x.b, 'done', done); uiCl(x.b, 'busy', busy); uiCl(x.b, 'poor', !done && !busy && (!ok || noShop || before)); uiOff(x.b, done || busy);
      uiTx(x.why, done ? '' : busy ? 'On the bench' : before && x.d.needs ? 'Needs ' + low1(RECIPES[x.d.needs].name) : '');
    }
  };
  // the town: the scout team goes out by itself, everybody else when told to
  let place: PlaceId | null = null, fcKey = '', own = false, adding = false; const picked = new Set<number>();   // own = the player chose who goes, until then it is the scout team
  const planNow = (s: GameState): ScoutPlan => scoutH.now(s.scouts ?? ecoScoutPlan()), planTo = (x: Partial<ScoutPlan>): void => { if (S) act.scouts(scoutH.ask({ ...planNow(S), ...x })); };
  const canGo = (s: GameState, p: Person): boolean => p.hp >= HURT_LIMIT && !tripOf(s, p.id), chipIcon = (s: GameState, p: Person): string => tripOf(s, p.id) ? 'trip' : p.hp < HURT_LIMIT ? 'bed' : p.role;
  const scM = uiEl('div.chips'), scA = uiEl('div.chips'), scE = uiEl('p.err'), scI = uiIcon('trip'), scW = uiEl('span');
  const optB = (what: string | SVGSVGElement, title: string, x: Partial<ScoutPlan>): HTMLButtonElement => { const b = uiBtn('opt', () => { act.sound('click'); planTo(x); refresh(); }, what); b.title = title; return b; };
  const optRow = (name: string, cls: string, btns: HTMLButtonElement[]): { e: HTMLElement; w: HTMLElement; btns: HTMLButtonElement[] } => { const w = uiEl('small'); return { w, btns, e: uiEl('div.scr', uiEl('span.srt', uiEl('b', name), w), uiEl('div.opts' + cls, ...btns)) }; };
  const scSw = optRow('Automatic scouting', '.sw', [optB('On', 'They go out by themselves', { auto: true }), optB('Off', 'They go only when you send them', { auto: false })]);
  const limR = optRow('Not further than', '.lims', ([1, 2, 3, 4, 5] as ScoutPlan['limit'][]).map(n => optB(String(n), uiDanger[n], { limit: n })));
  const looks: ScoutPlan['want'][] = ['need', ...uiRES], lookR = optRow('Look for', '.looks', looks.map(r => optB(uiIcon(r === 'need' ? 'auto' : r), r === 'need' ? 'What is short' : RES_NAMES[r], { want: r })));
  const addB = uiBtn('chip.padd', () => { act.sound('click'); adding = !adding; refresh(); }, uiIcon('plus'), uiEl('span', 'Add'));
  const teamChip = (p: Person, join: boolean): HTMLElement => { const r = { i: uiIcon(p.role), n: uiEl('span') }, e = uiBtn(join ? 'chip' : 'chip.mem', () => { if (twice()) return; try_(act.task(p.id, join ? 'scout' : 'auto'), scE, 'click'); refresh(); }, r.i, r.n, join ? null : uiIcon('remove')); e.title = p.name + (join ? ', into the scout team' : ', out of the scout team'); uiRefs.set(e, r); return e; };
  const upChip = (s: GameState, e: HTMLElement, p: Person): void => { const r = uiR(e); uiTx(r.n, p.name); uiUse(r.i, chipIcon(s, p)); uiCl(e, 'bad', p.hp < HURT_LIMIT); };
  // where they are, or what they do next
  const scoutLine = (s: GameState, plan: ScoutPlan, team: Person[]): [string, string] => {
    const t = s.trips.find(x => x.people.some(id => team.some(p => p.id === id))), tired = (s as GameState & { eco?: { weary?: number[] } }).eco?.weary || [], open = PLACE_ORDER.filter(k => PLACES[k].danger <= plan.limit && (s.places[k] ?? 1) >= 0.12);
    if (t) return ['trip', 'Out at the ' + low1(PLACES[t.place].name) + ', back at ' + uiHour(t.back) + '.'];
    if (!team.length) return ['person', 'Nobody is in it yet. Add up to four.'];
    if (!team.some(p => p.hp >= HURT_LIMIT && !tired.includes(p.id))) return ['bed', team.length > 1 ? 'They rest until they feel better.' : team[0].name + ' rests and goes again later.'];
    if (!plan.auto) return ['hq', 'At home, waiting for your word.'];
    const next = scoutsNext({ ...s, scouts: plan }); if (next) return ['trip', 'Next: ' + PLACES[next].name + (s.hour < uiGO ? ', at ' + uiHour(uiGO) + '.' : ', any moment now.')];
    return ['hq', open.length && open.every(k => Math.max(s.hour, uiGO) + PLACES[k].hours > DAY_END) ? 'At home. Too late for today.' : 'At home. Nothing worth the walk' + (plan.limit < 5 ? ', let them go further.' : '.')];
  };
  const scP = uiEl('div.pane2', uiEl('h4', 'Scout team'), scSw.e, scM, scA, scE, uiEl('div.where', scI, scW), limR.e, lookR.e);
  // the place that was clicked
  const tE = uiEl('p.err'), tIc = uiIcon('hq'), tN = uiEl('h2'), tX = uiEl('p'), tLB = uiEl('i'), tLv = uiEl('b'), tPi = [1, 2, 3, 4, 5].map(() => uiEl('i')), tD = uiEl('b'), tH = uiEl('b'), tL = uiEl('div.costs'), chips = uiEl('div.chips'), fcs = uiEl('div.fc'), sendT = uiEl('span');
  const sendB = uiBtn('slab.wide.send', () => { if (!place || twice()) return; if (try_(act.trip(place, [...picked]), tE, 'stamp')) { picked.clear(); own = false; } refresh(); }, uiIcon('trip'), sendT), sendX = uiEl('div.sendb', sendB);
  const fcRow = (icon: string, name: string): { e: HTMLElement; v: HTMLElement } => { const v = uiEl('b'); return { v, e: uiEl('span.fr', uiIcon(icon), uiEl('span', name), v) }; };
  const fB = fcRow('trip', 'Back at'), fH = fcRow('medic', 'Someone hurt'), fLo = fcRow('skull', 'Someone lost'), fS = fcRow('person', 'A stranger'), fLoot = uiEl('div.costs'), fTxt = uiEl('p.note');
  fcs.append(fTxt, uiEl('div.frs', fB.e, fS.e, fH.e, fLo.e), uiEl('div.tl', uiEl('small', 'They should bring'), fLoot));
  const tLoot = uiEl('div.tl', uiEl('small', 'Two people would bring'), tL), tGo = uiEl('div.pane2', uiEl('h4', 'Who goes, up to four'), chips, fcs, tE), tOut = uiEl('div.where', uiIcon('trip'), uiEl('span'));
  const tInfo = uiEl('div.pane2', uiEl('div.hd', uiEl('span.role', tIc), tN, uiBtn('x', () => { act.sound('paper'); choose(null); }, uiIcon('remove'))), tX, uiEl('div.facts', uiEl('span', 'Danger'), uiEl('span.pips', ...tPi), tD, uiEl('span', 'Left'), uiEl('span.bar', tLB), tLv, uiEl('span', 'Takes'), uiEl('span'), tH), tLoot, tOut, tGo);
  const tNone = uiEl('p.note', tapWords('Click a place to see what is there and to send people.')), townP = uiEl('div.pane', scP, uiEl('hr'), tNone, tInfo, sendX);
  const choose = (k: PlaceId | null): void => { place = place === k ? null : k; own = false; picked.clear(); uiTx(tE, ''); refresh(); if (place) bodyP.scrollTop = scP.offsetHeight; };
  const upTown = (s: GameState): void => {
    const plan = planNow(s), team = inTeam(s), others = s.people.filter(p => p.task !== 'scout'), full = team.length >= 4 || !others.length, [ic, text] = scoutLine(s, plan, team); if (full) adding = false;
    uiList<Person | null>(scM, full ? team : [...team, null], p => p ? p.id : 0, p => p ? teamChip(p, false) : addB, (e, p) => { if (p) upChip(s, e, p); else uiCl(e, 'sel', adding); });
    uiSh(scA, adding); if (adding) uiList(scA, others, p => p.id, p => teamChip(p, true), (e, p) => upChip(s, e, p));
    uiUse(scI, ic); uiTx(scW, text); scSw.btns.forEach((b, i) => uiCl(b, 'sel', plan.auto === !i)); uiTx(scSw.w, ''); uiSh(limR.e, plan.auto); uiSh(lookR.e, plan.auto); uiTx(limR.w, uiDanger[plan.limit]); limR.btns.forEach((b, i) => uiCl(b, 'sel', i < plan.limit)); uiTx(lookR.w, plan.want === 'need' ? 'What is short' : RES_NAMES[plan.want]); lookR.btns.forEach((b, i) => uiCl(b, 'sel', looks[i] === plan.want));
    for (const p of pins) { const left = s.places[p.k] ?? 1, t = s.trips.find(x => x.place === p.k); uiCl(p.p.e, 'sel', p.k === place); uiSt(p.left, 'width', Math.round(left * 100) + '%'); uiCl(p.p.e, 'empty', left < 0.08); uiSh(p.tag, !!t); if (t) uiTx(p.tagN, t.people.length); }
    const d = place ? PLACES[place] : null, out = s.trips.find(t => t.place === place); uiSh(tNone, !d); uiSh(tInfo, !!d); uiSh(sendX, !!d && !out); if (!d || !place) return;
    const left = s.places[place] ?? 1, part = (o: object): Record<string, number> => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * left]));
    uiUse(tIc, place); uiTx(tN, d.name); uiTx(tX, d.text); tPi.forEach((e, i) => uiCl(e, 'on1', i < d.danger)); uiTx(tD, uiDanger[d.danger]); uiCl(tD, 'bad', d.danger > 2); uiSt(tLB, 'width', Math.round(left * 100) + '%'); uiTx(tLv, uiPct(left)); uiTx(tH, d.hours + ' hours');
    if (uiNew(tL, 'k', place + ' ' + left)) tL.replaceChildren(...lootKids(part(d.loot), part(d.ammo))); uiSh(tGo, !out); uiSh(tOut, !!out);
    if (out) { fcKey = ''; uiSh(tLoot, false); const l = s.people.filter(p => out.people.includes(p.id)); uiTx(tOut.lastChild as HTMLElement, nameList(l) + (l.length > 1 ? ' are' : ' is') + ' out there, back at ' + uiHour(out.back) + '.'); return; }
    if (!own) { picked.clear(); for (const p of team) if (canGo(s, p) && picked.size < 4) picked.add(p.id); } else for (const id of [...picked]) { const p = s.people.find(x => x.id === id); if (!p || !canGo(s, p)) picked.delete(id); }
    uiList(chips, s.people, p => p.id, p => { const r = { i: uiIcon(p.role), n: uiEl('span') }, e = uiBtn('chip', () => { if (twice()) return; uiTx(tE, ''); own = true; if (picked.has(p.id)) { picked.delete(p.id); act.sound('click'); } else if (picked.size >= 4) try_('Four people at most.', tE); else { picked.add(p.id); act.sound('click'); } refresh(); }, r.i, r.n); uiRefs.set(e, r); return e; }, (e, p) => { const away = !!tripOf(s, p.id); upChip(s, e, p); uiCl(e, 'sel', picked.has(p.id)); uiOff(e as HTMLButtonElement, !canGo(s, p)); if (uiNew(e, 'tt', away ? 1 : p.hp < HURT_LIMIT ? 2 : 0)) e.title = p.name + '. ' + (away ? 'Already out' : p.hp < HURT_LIMIT ? 'Wounded, cannot travel' : ROLES[p.role].text) + '.'; });
    const ids = [...picked], ready = ids.length > 0; let fc: TripForecast | string | null = null;
    const key = ready ? place + ids.join() + Math.floor(s.hour * 12) + left : '';
    if (key !== fcKey || !ready) { fcKey = key; if (ready) fc = act.forecast(place, ids); const f = fc && typeof fc === 'object' ? fc : null; uiCl(fcs, 'none', !f); uiSh(fTxt, !f); uiSh(tLoot, !f);
      uiTx(fTxt, typeof fc === 'string' ? fc : 'Choose who goes.'); uiCl(fTxt, 'bad', typeof fc === 'string');
      if (f) { uiTx(fB.v, uiHour(f.back)); uiCl(fB.e, 'bad', f.back > DAY_END); uiTx(fH.v, uiPct(f.hurt)); uiCl(fH.e, 'bad', f.hurt >= 0.25); uiTx(fLo.v, f.lost > 0 && f.lost < 0.01 ? 'under 1%' : uiPct(f.lost)); uiCl(fLo.e, 'bad', f.lost >= 0.01); uiTx(fS.v, uiPct(f.stranger)); fLoot.replaceChildren(...lootKids(f.loot, f.ammo)); }
      uiOff(sendB, !f); uiTx(sendT, !ids.length ? 'Send a team' : 'Send ' + uiMany(ids.length, 'person', 'people')); }
  };
  // the signs over the town. The day view says for every picture where they belong, here they only get out of each other's way and out from under the panels
  type Sign = { e: HTMLElement; lab: HTMLButtonElement; need: HTMLElement; w: number; h: number; on: boolean; ax: number; ay: number; x: number; y: number; ox: number; oy: number };
  const mkSign = (icon: string, name: string, click: () => void, ...more: UiKid[]): Sign => {
    const need = uiEl('i.need'), lab = uiBtn('plab', () => { if (twice()) return; act.sound('paper'); click(); }, uiEl('span.role', uiIcon(icon)), uiEl('span.ptx', uiEl('b', name), ...more)), e = panel(uiEl('div.pin', need, lab)); e.style.display = 'none';
    e.addEventListener('wheel', x => { if (x.deltaY < 0 && I && I.town) act.town(false); }, { passive: true }); return { e, lab, need, w: 0, h: 0, on: false, ax: 0, ay: 0, x: 0, y: 0, ox: 0, oy: 0 };
  };
  const pins = PLACE_ORDER.map(k => { const d = PLACES[k], left = uiEl('i'), tagN = uiEl('b'), tag = uiEl('span.pteam', uiIcon('trip'), tagN), p = mkSign(k, d.name, () => choose(k), uiEl('span.prow', uiEl('span.pips', ...[1, 2, 3, 4, 5].map(n => uiEl(n <= d.danger ? 'i.on1' : 'i'))), uiEl('span.bar', left))); p.lab.append(tag); p.lab.title = 'Danger: ' + uiDanger[d.danger].toLowerCase() + '. The bar is what is left.'; return { k, p, left, tag, tagN }; });
  const homeP = mkSign('hq', 'Post 7', () => act.town(false), uiEl('small', 'Back to the post')), signs = [...pins.map(p => p.p), homeP]; homeP.e.classList.add('ui-ours');
  const teamP = PLACE_ORDER.map(() => { const n = uiEl('b'), e = uiEl('div.pin', uiEl('span.tm', uiIcon('trip'), n)); e.style.display = 'none'; return { e, n }; });
  const pinL = uiEl('div.pins', ...teamP.map(t => t.e), ...signs.map(p => p.e)); pinL.style.display = 'none'; let laid = 0, townT = 0, cardNew = true, cX = 0, cY = 0;   // cX, cY: what the card of a stranger covers, half its width and its lower edge
  const topOf = (q: Sign, y0: number): number => cY && q.x < W / 2 + cX && q.x + q.w > W / 2 - cX ? cY : y0;
  const put = (q: Sign, x: number, y: number, on: boolean, x0: number, x1: number, y0: number, y1: number): void => {
    q.on = on; uiSh(q.e, on); if (!on) return; const fx = x * W, fy = y * H, st = 18 * U; q.ax = Math.max(x0 + 6, Math.min(x1 - 6, fx)); q.ay = Math.max(y0 + q.h + st, Math.min(y1, fy)); uiCl(q.e, 'edge', Math.abs(q.ax - fx) + Math.abs(q.ay - fy) > 3);
    q.x = Math.max(x0, Math.min(x1 - q.w, q.ax - q.w / 2)); q.y = Math.max(topOf(q, y0), q.ay - st - q.h);
  };
  const townAt = (v: TownView | null): void => {
    const on = !!v && shown === 'day'; uiSh(pinL, on); if (!v || !on) { laid = 0; return; }
    const small = ui.classList.contains('ui-small'), x0 = small ? 64 : 252 * U, x1 = W - (small ? 286 : 350 * U), y0 = 74 * U, y1 = H - 112 * U, now = performance.now(), fresh = laid !== W * 10000 + H; if (fresh) { laid = W * 10000 + H; for (const q of signs) { uiSh(q.e, true); q.w = q.lab.offsetWidth; q.h = q.lab.offsetHeight; } } if (fresh || cardNew) { cardNew = false; cX = visit.offsetWidth / 2 + 6 * U; cY = visit.offsetHeight ? visit.offsetTop + visit.offsetHeight + 13 * U : 0; }
    put(homeP, v.home.x, v.home.y, v.home.on, x0, x1, y0, y1); for (const p of pins) { const q = v.places.find(o => o.id === p.k); put(p.p, q ? q.x : 0, q ? q.y : 0, !!q && q.on, x0, x1, y0, y1); }
    // two signs on top of each other push each other away, along the shorter way
    const gap = 6 * U; for (let round = 0; round < 40; round++) for (let i = 0; i < signs.length; i++) { const a = signs[i]; if (!a.on) continue; for (let j = i + 1; j < signs.length; j++) {
      const b = signs[j]; if (!b.on) continue; const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap, dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap; if (dx <= 0 || dy <= 0) continue;
      if (dy <= dx) { const m = (a.y + a.h / 2 <= b.y + b.h / 2 ? -dy : dy) / 2; a.y += m; b.y -= m; } else { const m = (a.x + a.w / 2 <= b.x + b.w / 2 ? -dx : dx) / 2; a.x += m; b.x -= m; }
      a.x = Math.max(x0, Math.min(x1 - a.w, a.x)); b.x = Math.max(x0, Math.min(x1 - b.w, b.x)); a.y = Math.max(topOf(a, y0), Math.min(y1 - a.h, a.y)); b.y = Math.max(topOf(b, y0), Math.min(y1 - b.h, b.y));
    } }
    const k = fresh ? 1 : 1 - Math.exp(-Math.min(100, now - townT) / 70); townT = now;
    for (const q of signs) {
      if (!q.on) { q.ox = q.oy = 1e9; continue; } const tx = q.x - q.ax, ty = q.y + q.h - q.ay, m = q.ox > 1e8 ? 1 : k; q.ox += (tx - q.ox) * m; q.oy += (ty - q.oy) * m; if (m === 1) { q.ox = tx; q.oy = ty; }
      uiSt(q.e, 'transform', 'translate(' + Math.round(q.ax) + 'px,' + Math.round(q.ay) + 'px)'); uiSt(q.lab, 'transform', 'translate(' + Math.round(q.ox) + 'px,' + Math.round(q.oy) + 'px)');
      const nx = Math.max(q.ox + 9 * U, Math.min(q.ox + q.w - 9 * U, 0)), ny = q.oy <= 0 ? q.oy : Math.max(0, q.oy - q.h), far = Math.hypot(nx, ny); uiSt(q.need, 'transform', 'rotate(' + Math.atan2(nx, -ny).toFixed(2) + 'rad) scaleY(' + (far / (18 * U)).toFixed(2) + ')');
    }
    teamP.forEach((t, i) => { const q = v.teams[i], x = q ? q.x * W : 0, y = q ? q.y * H : 0, see = !!q && q.on && x > x0 && x < x1 && y > y0 && y < y1; uiSh(t.e, see); if (see) { uiTx(t.n, q.people); uiSt(t.e, 'transform', 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'); } });
  };
  // tabs. The town is open as long as the camera is up there, also when somebody got there with M or with the wheel
  const tabDef: [Exclude<Tab, ''>, string, string, HTMLElement][] = [['build', 'wall', 'Build', buildP], ['craft', 'craft', 'Craft', craftP], ['town', 'town', 'Town', townP]]; let before: Tab = 'build', wasUp = false, tabTill = 0, picks = 0;
  const go = (t: Tab): void => {
    const i = I; if (tab !== 'town') before = tab; tab = t; tabTill = performance.now() + 3000; upTabs(); if (!i) return;
    if (t !== 'build') { if (i.tool || i.hand) act.tool(null); if (i.pick) act.pick(0); } if (i.town !== (t === 'town')) act.town(t === 'town');
  };
  const setTab = (t: Tab): void => { go(t); refresh(); };
  const tabs = tabDef.map(([id, icon, name, pane]) => ({ id, pane, b: uiBtn('tab', () => { if (twice()) return; act.sound('paper'); if (tab !== id) setTab(id); else if (id === 'town') setTab(before); else if (id === 'build' && S && I && picked1(S, I)) { act.pick(0); refresh(); } else setTab(''); }, uiIcon(icon), uiEl('span', name)) }));
  const bodyP = uiEl('div.pbody', cardP, buildP, craftP, townP), side = panel(uiEl('aside.side', uiEl('div.tabs', ...tabs.map(t => t.b)), bodyP));
  const upTabs = (): void => { for (const t of tabs) { uiCl(t.b, 'sel', t.id === tab); uiSh(t.pane, t.id === tab); } uiSh(cardP, false); uiSh(bodyP, tab !== ''); if (tab === 'town') openId = 0; };
  upTabs();
  // strangers
  const vN = uiEl('b'), vR = uiEl('p'), vT = uiEl('p'), vH = uiEl('p'), vI = uiIcon('none'), vC = uiEl('small'), vE = uiEl('p.err'), vB = uiEl('span.vbeds'), vAll = gateTick();
  const answer = (yes: boolean): void => { const v = S && S.visitors[0]; if (!v || twice()) return; try_(act.visitor(v.id, yes), vE, 'stamp'); refresh(); };
  const vYes = [slab('', 'gate', 'Let in', () => answer(true)), slab('.ghost', null, 'Send away', () => answer(false))];
  const visit = panel(uiEl('section.visit', uiEl('span.role', vI), uiEl('div.vtx', uiEl('div.vh', uiEl('h4', 'A stranger at the gate'), vC), uiEl('div', vN, vH), vR, vT, vE, vAll), uiEl('div.vbt', vB, ...vYes)));
  const upVisit = (s: GameState, i: DayInfo): void => {
    const v = s.visitors[0]; uiSh(visit, !!v); if (!v) { if (uiNew(visit, 'id', 0)) cardNew = true; return; }
    if (uiNew(visit, 'id', v.id)) { cardNew = true; uiTx(vE, ''); visit.animate([{ transform: 'translate(-50%,-30px)' }, { transform: 'translate(-50%,0)' }], { duration: 160, easing: 'ease-out' }); }
    uiTx(vN, v.name); uiUse(vI, v.role); uiTx(vR, ROLES[v.role].name + '. ' + ROLES[v.role].text + '.'); uiTx(vT, TRAITS[v.trait].name + '. ' + TRAITS[v.trait].text + '.'); uiTx(vH, v.hp < HURT_LIMIT ? 'Wounded, health ' + Math.round(v.hp) : 'Health ' + Math.round(v.hp)); uiCl(vH, 'bad', v.hp < HURT_LIMIT);
    upTick(vAll, gateNow(s)); uiTx(vC, s.visitors.length > 1 ? s.visitors.length - 1 + ' more waiting' : ''); const f = i.beds - s.people.length; uiTx(vB, f > 0 ? uiMany(f, 'bed free', 'beds free') : 'No free bed'); uiCl(vB, 'bad', f <= 0);
  };
  // the radio and the night button
  const rLines = [0, 1, 2].map(() => { const t = uiEl('time'), x = uiEl('span'); return { t, x, e: uiEl('div.rl', t, x) }; }), rNone = uiEl('span.rnone', 'Nothing on the radio yet.'), rAll = uiEl('div.rall'), rShut = uiEl('span.rshut', tapWords('Radio log. Click to fold it up.')); let rOpen = false, said: { text: string; kind: string; till: number }[] = [];
  const radio = panel(uiEl('section.radio', rAll, uiBtn('rbtn', () => { if (twice()) return; act.sound('paper'); rOpen = !rOpen; refresh(); }, uiIcon('radio'), uiEl('span.rls', ...rLines.map(l => l.e), rNone, rShut)))); (radio.lastChild as HTMLElement).title = 'Show older messages';
  const upRadio = (s: GameState): void => {
    const now = performance.now(), n = s.log.length, tail = s.log.slice(-3).map(l => ({ t: uiHour(l.hour), text: l.text, kind: l.kind as string })); said = said.filter(x => x.till > now);
    const recent = s.log.slice(-8); for (const x of said) if (!recent.some(l => l.text === x.text)) tail.push({ t: 'Now', text: x.text, kind: x.kind });
    const show3 = tail.slice(-3); rLines.forEach((l, i) => { const m = show3[show3.length - 3 + i]; uiSh(l.e, !!m && !rOpen); if (!m) return; uiTx(l.t, m.t); uiTx(l.x, m.text); uiCl(l.e, 'bad', m.kind === 'bad' || m.kind === 'horde'); uiCl(l.e, 'good', m.kind === 'good'); });
    uiSh(rAll, rOpen); uiSh(rShut, rOpen); uiSh(rNone, !rOpen && !show3.length); if (rOpen && uiNew(rAll, 'sig', n + (n ? s.log[n - 1].text : ''))) { const low = rAll.scrollHeight - rAll.scrollTop - rAll.clientHeight < 40 || !rAll.childElementCount; rAll.replaceChildren(...s.log.slice(-80).map(l => { const e = uiEl('div.rl', uiEl('time', 'Day ' + l.day + ', ' + uiHour(l.hour)), uiEl('span', l.text)); if (l.kind !== 'info') e.classList.add('ui-' + l.kind); return e; })); if (low) rAll.scrollTop = rAll.scrollHeight; }
  };
  let nGo = 0;   // for two players the button is a switch: the second half of a double click must not take it back
  const nW = uiEl('em.nwarn'), nA = uiEl('em.nammo'), nL = uiEl('em.nleft2'), nI = uiIcon('moon'), nT = uiEl('span'), nM = uiEl('em.togrd', 'Your friend is ready and waits for you'), nB = uiBtn('start', () => { const n = performance.now(); if (n < nGo) return; nGo = n + 500; act.sound('stamp'); act.startNight(); }, nI, nT, nM, nW, nA, nL), nBox = panel(uiEl('section.nbox', nB)), hint = uiEl('div.hint'), duskE = uiEl('div.evening', uiEl('b', 'The day is over'), uiEl('p', 'The clock has stopped. Build as long as you like,'), uiEl('p', 'then press Start the night.')); let duskAt = 0; dayL.append(duskE); uiSh(duskE, false);   // the clock has stopped: said big once, and the button flashes until it is pressed
  // ---- keys. A small badge on the button says which one. The key presses the button, so both always do the same
  const hot: { code: string; b: HTMLElement; run?: () => void }[] = [], badge = (b: HTMLElement, t: string): HTMLElement => { const k = uiEl('kbd.key', t); b.append(k); return k; };
  const key = (code: string, b: HTMLElement, t = code.replace(/^Key|^Digit/, '')): HTMLElement => { hot.push({ code, b }); return badge(b, t); };
  const keyRun = (code: string, run: () => void): void => { hot.push({ code, b: dayL, run }); };
  key('KeyG', moveB); key('KeyX', remB); key('KeyG', cdDo.children[0] as HTMLElement); key('KeyX', cdDo.children[1] as HTMLElement); key('KeyU', cdUpB); key('KeyG', sendB); key('KeyL', radio.lastChild as HTMLElement); key('KeyB', tabs[0].b); key('KeyC', tabs[1].b); badge(tabs[2].b, 'M'); key('KeyO', scSw.btns[0]);
  key('KeyY', vYes[0]); key('KeyN', vYes[1]); key('Enter', nB, 'Enter'); speeds.forEach(x => { x.b.title += x.v === 0 ? ' (Space)' : ' (F)'; });
  keyRun('KeyF', () => { act.sound('click'); act.speed(I && I.speed === 1 ? 3 : 1); }); keyRun('KeyP', () => { const l = S ? S.people : [], n = l.findIndex(p => p.id === openId) + 1; act.sound('paper'); if (tab === 'town') setTab(before); openId = n < l.length ? l[n].id : 0; refresh(); });
  keyRun('KeyO', () => { if (!S) return; const on = !planNow(S).auto; act.sound('click'); planTo({ auto: on }); said.push({ text: on ? 'The scouts go out by themselves again.' : 'The scouts stay at home until you send them.', kind: 'info', till: performance.now() + 5000 }); refresh(); });
  // 1 to 9 pick what lies open: the orders of a person, the pieces of one group, things to craft, places in the town
  let digitB: HTMLElement[] = [], part = 0; const groups = ['defence', 'base'].map(g => builds.filter(x => x.d.group === g).map(x => x.b as HTMLElement)), nums = new Map<HTMLElement, HTMLElement>();
  const upDigits = (): void => {
    const l = openId ? fJobs.map(x => x.b as HTMLElement) : tab === 'build' ? (I && picked1(S!, I) ? [] : groups[part]) : tab === 'craft' ? crafts.filter(x => !(x.b as HTMLButtonElement).disabled && x.b.style.display !== 'none').map(x => x.b as HTMLElement) : tab === 'town' ? pins.map(p => p.p.lab as HTMLElement) : [];
    if (l.length === digitB.length && l.every((b, i) => b === digitB[i])) return; for (const b of digitB) uiSh(nums.get(b)!, false); digitB = l.slice(0, 9); digitB.forEach((b, i) => { let k = nums.get(b); if (!k) { k = badge(b, ''); k.classList.add('ui-num'); nums.set(b, k); } uiTx(k, String(i + 1)); uiSh(k, true); });
  };
  let sureT = 0; window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || togOn || (shown !== 'day' && shown !== 'report') || pauL.style.display !== 'none' || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName || '')) return; const code = e.code.replace('Numpad', e.code === 'NumpadEnter' ? '' : 'Digit');
    if (shown === 'report') { if (code === 'Enter' && reportB) { e.preventDefault(); reportB.click(); } return; } if (!S || !I) return;
    const hit = (b: HTMLElement): void => { e.preventDefault(); b.click(); b.classList.add('ui-hitk'); setTimeout(() => b.classList.remove('ui-hitk'), 130); };
    if (/^Digit[1-9]$/.test(code)) { const b = digitB[Number(code.slice(5)) - 1]; if (b) hit(b); return; }
    if (code === 'KeyB' && tab === 'build' && !picked1(S, I) && !openId) { part = 1 - part; act.sound('click'); refresh(); return; } if (code === 'KeyB' && openId) openId = 0;
    if (code === 'Enter' && !L) { const now = performance.now(); if (now > sureT) { sureT = now + 3000; act.sound('click'); refresh(); setTimeout(refresh, 3050); e.preventDefault(); return; } sureT = 0; }   // alone nobody else has to agree: ask once more
    for (let i = hot.length - 1; i >= 0; i--) { const h = hot[i]; if (h.code !== code) continue; if (h.run) { e.preventDefault(); h.run(); return; } if (h.b.offsetParent !== null && !(h.b as HTMLButtonElement).disabled) { hit(h.b); return; } }
  });
  dayL.append(pinL, strip, people, full, side, visit, radio, nBox); radio.append(hint);
  const upDay = (s: GameState, i: DayInfo): void => {
    // a building was clicked, in the world or here: its card opens. The town is opened and left from outside too
    if (i.pick !== picks) { picks = i.pick; if (i.pick && tab !== 'build') go('build'); }
    if (i.town !== wasUp || performance.now() > tabTill) { wasUp = i.town; if (i.town !== (tab === 'town')) { if (i.town) before = tab; tab = i.town ? 'town' : before; upTabs(); } }
    uiTx(dNum, 'Day ' + s.day); { const b = homeP.lab.children[1]?.children[0] as HTMLElement | undefined; if (b) uiTx(b, s.story ? placeTitle(s) : 'Post 7'); } uiTx(dOf, s.story ? placeTitle(s) : s.day >= LAST_NIGHT ? 'The last day' : 'of ' + LAST_NIGHT); uiTx(clockT, uiHour(s.hour)); const f = Math.max(0, Math.min(1, (s.hour - DAY_START) / (DAY_END - DAY_START)));
    uiSt(sunI, 'left', (f * 100).toFixed(1) + '%'); uiSt(sunDone, 'width', (f * 100).toFixed(1) + '%'); uiSh(dusk, s.hour >= DAY_END - 1); for (const x of speeds) uiCl(x.b, 'sel', x.v === i.speed);
    for (const x of resE) { const v = Math.floor(s.stock[x.r]); if (v !== x.last) { const by = v - x.last; uiTx(x.n, v); if (!Number.isNaN(by) && wasDay === s.day) { uiTx(x.d, (by > 0 ? '+' : '') + by); uiCl(x.d, 'bad', by < 0); x.d.animate([{ opacity: 1, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, transform: 'none', offset: 0.88 }, { opacity: 0, transform: 'none' }], { duration: 1400 }); x.n.animate([{ transform: 'translateY(-3px)' }, { transform: 'none' }], 150); } x.last = v; } uiCl(x.e, 'bad', x.r === 'food' ? v < i.eatPerDay : false); }
    wasDay = s.day; uiTx(bedsE.n, s.people.length + ' / ' + i.beds); uiCl(bedsE.e, 'bad', s.people.length > i.beds); uiTx(powE.n, i.powerUsed + ' / ' + i.powerMade); uiCl(powE.e, 'bad', i.powerUsed > i.powerMade); uiTx(eatE.n, Math.round(i.eatPerDay * 10) / 10);
    const out = s.trips.reduce((a, t) => a + t.people.length, 0); uiTx(plHead, s.people.length + (out ? ', ' + out + ' out' : '')); uiCl(people, 'tight', s.people.length > 9); uiList(plist, s.people, p => p.id, mkPerson, upPerson); upFull(s);
    const card = tab === 'build' ? picked1(s, i) : null; uiSh(cardP, !!card); uiSh(buildP, tab === 'build' && !card); if (!card) uiNew(cardP, 'id', 0);
    if (card) upCard(s, i, card); else if (tab === 'build') { upLost(s); for (const b of builds) { uiCl(b.b, 'sel', i.tool === b.k); uiCl(b.b, 'poor', !upCost(b.c, b.d.cost, s.stock) && i.tool !== b.k); } uiCl(moveB, 'sel', i.tool === 'move' || i.hand > 0); uiCl(remB, 'sel', i.tool === 'remove'); uiOff(turnB, !i.hand && (!i.tool || i.tool === 'remove' || i.tool === 'move')); upBuildText(); } else if (tab === 'craft') upCraft(s, i); else if (tab === 'town') upTown(s);
    upVisit(s, i); upRadio(s);
    const w: string[] = []; if (i.holes) w.push(uiMany(i.holes, 'gap', 'gaps') + ' in the wall.'); if (i.shut) w.push('The gate is blocked.'); if (out) w.push(uiMany(out, 'person', 'people') + (w.length ? ' still out.' : ' still out, back by dark.')); uiTx(nW, w.join(' ')); const rest = Math.floor(DAY_END - s.hour + 0.001), me = !!L && L.ready, waits = L && !me ? L.others.filter(o => o.ready).map(o => o.name) : [], mate = waits.length > 0, slow = L ? L.others.filter(o => !o.ready).map(o => o.name) : [];
    upDigits(); uiTx(nT, me ? 'You are ready' : performance.now() < sureT ? 'Enter again to start' : 'Start the night'); uiUse(nI, me ? 'check' : 'moon'); uiCl(nB, 'sel', me); uiCl(nB, 'due', !!i.wait && !me); if (!i.wait) duskAt = 0; else if (!duskAt) duskAt = performance.now(); uiSh(duskE, !!i.wait && !me && performance.now() - duskAt < 8000); if (uiNew(nB, 'tt', me)) nB.title = me ? 'Press again to take it back' : ''; uiSh(nM, mate); if (mate) uiTx(nM, uiNames(waits) + (waits.length > 1 ? ' are ready' : ' is ready') + (slow.length ? '' : waits.length > 1 ? ' and wait for you' : ' and waits for you')); uiSh(nW, w.length > 0 && !me); const arms = s.structs.some(b => b.kind === 'armoury' && b.hp > 0), night = rounds(i.arm); uiTx(nA, !arms ? 'No armoury, no new ammunition' : 'Tonight ' + (night || 'no new ammunition')); uiSh(nA, !me); uiCl(dayL, 'togtall', mate && w.length > 0); uiCl(dayL, 'tall', w.length > 2 && !me); uiSh(nL, me || (!mate && !w.length && rest > 0)); uiTx(nL, me ? 'Waiting for ' + uiNames(slow).replace(/^Your/, 'your') : uiMany(rest, 'hour', 'hours') + ' of light left');
    uiSh(hint, !!i.hint); if (i.hint) uiTx(hint, i.hint);
  };
  const refresh = (): void => { if (S && I && shown === 'day') upDay(S, I); };

  // ------------------------------------------------ 3. night: only bare marks
  const nightL = layer('night');
  const shards = uiSvg('shards', '0 0 1600 900', '<path d="M0 0H1600V900H0zM26 26L12 210 27 400 10 620 25 876 330 888 610 875 850 890 1130 876 1360 889 1575 874 1588 610 1572 430 1590 240 1574 24 1290 12 1040 25 780 10 500 24 270 11z" fill-rule="evenodd"/>'); shards.setAttribute('preserveAspectRatio', 'none');
  const iris = uiSvg('iris', '-1000 -1000 2000 2000', '<path fill-rule="evenodd" d="M-9000-9000H9000V9000H-9000zM-330-660L300-690 640-340 700 290 350 660-310 700-690 330-650-300z"/>');
  const cross = uiEl('div.cross'), ticks = [0, 1, 2, 3].map(() => { const t = uiEl('i'); cross.append(t); return t; }), dot = uiEl('i.dot'); cross.append(dot);
  const hitE = uiSvg('hitm', '-20 -20 40 40', '<path d="M-14-14l7 7M14-14l-7 7M-14 14l7-7M14 14l-7-7"/>'), headE = uiSvg('hitm', '-20 -20 40 40', '<path class="ui-hh" d="M-16-16l10 10M16-16l-10 10M-16 16l10-10M16 16l-10-10"/>'), killE = uiSvg('hitm', '-20 -20 40 40', '<path class="ui-hk" d="M-18-18l11 11M18-18l-11 11M-18 18l11-11M18 18l-11-11"/>');
  const arcs = [0, 1, 2, 3, 4, 5].map(() => uiSvg('arc', '-200 -200 400 400', '<path d="M-62-168L-22-182 26-181 64-167 57-146 22-158-20-159-56-147z"/>')); let arcAt = 0;
  // health and the post
  const hpN = uiEl('b.big'), hpB = uiEl('i'), hpX = uiEl('div.nhp', uiIcon('medic'), hpN, uiEl('span.nbar', hpB)), coN = uiEl('b'), coB = uiEl('i'), coT = uiEl('span', 'Post 7'), coX = uiEl('div.nco', uiIcon('hq'), uiEl('span.nbar', coB), coN, coT), noP = uiEl('div.nopow', uiIcon('power'), 'No power');
  const guardE = Array.from({ length: 14 }, () => { const n = uiEl('span'), b = uiEl('i'), st = uiEl('em'), a = uiIcon('arrow'), e = uiEl('div.gd', a, n, uiEl('span.nbar', b), st); e.style.display = 'none'; return { e, n, b, st, a }; });
  const linkN = linkSign('togln', uiIcon('radio')), left = uiEl('div.nleft', linkN.e, uiEl('div.guards', ...guardE.map(g => g.e)), noP, coX, hpX);
  // weapon
  const wI = uiIcon('pistol', 'gun'), wN = uiEl('span'), mag = uiEl('b.big'), resv = uiEl('span.resv'), rl = uiEl('i'), rlB = uiEl('div.nbar.rl2', rl), slotE = [0, 1, 2, 3].map(i => { const ic = uiIcon('pistol'), e = uiEl('div.slot', uiEl('small', String(i + 1)), ic); return { e, ic }; });
  const thr = ([['molotov', 'molotov', '5'], ['clock', 'clock', '6'], ['medkit', 'medkit', '7']] as [Hud['holding'], string, string][]).map(([h, ic, key]) => { const n = uiEl('b'); return { h, n, e: uiEl('div.thr', uiEl('small', key), uiIcon(ic), n) }; });
  const nClk = uiEl('b'), nSun = uiIcon('moon', 'sunm'), nDone = uiEl('i.sundone'), nKil = uiEl('span'), nWay = uiEl('div.sunl', nDone, nSun), nUp = uiIcon('sun');
  const right = uiEl('div.nright', uiEl('div.nclk', nClk, nWay, nUp), uiEl('div.nkil', uiIcon('skull'), nKil), uiEl('div.thrs', ...thr.map(t => t.e)), uiEl('div.slots', ...slotE.map(s => s.e)), uiEl('div.wpn', uiEl('div', wI, wN), uiEl('div.mags', mag, resv)), rlB);
  // key prompt, words, marks, down
  const prK = uiEl('kbd'), prT = uiEl('span'), prF = uiEl('i'), prom = uiEl('div.prom', prK, prT, uiEl('span.nbar', prF));
  const words = uiEl('div.words'), horde = uiEl('div.horde', uiEl('span')); uiSh(horde, false);
  const mIcon: Record<string, string> = { breach: 'gap', horde: 'crowd', special: 'warn', stranger: 'person', core: 'hq' }, mWord: Record<string, string> = { breach: 'Breach', horde: 'Horde', special: 'Danger', stranger: 'Stranger', core: 'Post 7' };
  const mkMark = (): { e: HTMLElement; ic: SVGSVGElement; ar: SVGSVGElement; tx: HTMLElement } => { const ic = uiIcon('gap'), ar = uiIcon('arrow', 'mar'), tx = uiEl('span'), e = uiEl('div.mark', ar, uiEl('div.mk', ic, tx)); e.style.display = 'none'; return { e, ic, ar, tx }; };
  const marks = Array.from({ length: 12 }, mkMark), calls = Array.from({ length: 8 }, mkMark);
  const dnN = uiEl('b'), dnT = uiEl('p'), dnR = uiEl('i'), dnB = uiEl('div.nbar', dnR), downE = uiEl('div.down', uiEl('h2', 'Hold on'), dnN, dnT, dnB);
  // together: the names above the heads of the others, and the line for somebody who is out
  const outE = uiEl('div.togout'); uiSh(outE, false); const mkTag = () => { const tagN = uiEl('b'), tagB = uiEl('i'), tagI = uiIcon('medic'), tagX = uiEl('div.togtg', uiEl('span', tagI, tagN), uiEl('div.nbar', tagB)), tag = uiEl('div.togtag', tagX); let tagW = 0; uiSh(tag, false);
  const upTag = (f: Hud['friends'][number] | undefined): void => {
    const on = !!f && f.on && f.state !== 'dead'; uiSh(tag, on); if (!f || !on) return;
    const bad = f.state !== 'ok', name = f.name + (f.state === 'down' ? ' is down' : bad ? ' is pinned' : ''), k = Math.round(Math.max(bad ? 0.85 : 0.7, 12.5 / (21 * U), Math.min(1, 1.12 - f.far * 0.012)) * 50) / 50;
    uiTx(tagN, name); uiUse(tagI, f.state === 'pinned' ? 'warn' : 'medic'); uiCl(tag, 'low', bad); uiCl(tag, 'weak', f.hp < 0.35); uiSt(tagB, 'transform', 'scaleX(' + Math.max(0, Math.min(1, Math.round(f.hp * 100) / 100)) + ')');
    if (uiNew(tag, 'w', name + W)) tagW = tagX.offsetWidth / 2 + 6 * U;   // measured only when the words change: the tag stays inside the picture
    const x = Math.max(tagW * k, Math.min(W - tagW * k, f.x * W)), y = Math.max(48 * U * k, Math.min(H, f.y * H)), at = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k + ')'; if (uiNew(tag, 'at', at)) tag.style.transform = at;
  }; return { e: tag, up: upTag }; }, tags = [mkTag(), mkTag(), mkTag()];
  nightL.append(shards, iris, ...arcs, ...marks.map(m => m.e), ...tags.map(t => t.e), ...calls.map(m => m.e), cross, hitE, headE, killE, left, right, prom, words, outE, horde, downE);
  const setMark = (m: ReturnType<typeof mkMark>, a: number, icon: string, kind: string, text: string): void => {
    uiSh(m.e, true); uiUse(m.ic, icon); if (uiNew(m.e, 'kind', kind)) m.e.className = 'ui-mark ui-m-' + kind; uiTx(m.tx, text); uiSh(m.tx, text !== '');
    // behind you = closer to the middle, because the lower corners belong to the numbers
    const c = Math.cos(a), x = Math.round(Math.sin(a) * W * (c < 0 ? 0.4 - 0.18 * Math.min(1, c * -2) : 0.4)), y = Math.round(-c * H * 0.33 - H * 0.03), d = Math.round(a * 57.3);
    if (uiNew(m.e, 'xy', x * 10000 + y)) m.e.style.transform = 'translate(' + x + 'px,' + y + 'px)'; if (uiNew(m.ar, 'd', d)) m.ar.style.transform = 'rotate(' + d + 'deg)' + (kind === 'call' ? '' : ' translateY(calc(var(--u) * ' + (c < -0.2 ? -52 : -36) + '))');
  };
  // C: the wheel of orders. One field for every order, in the same places as in WHEEL (night.ts)
  const whW: [string, string][] = [['Cover this place', 'pin'], ['Keep position', 'shield'], ['Follow me', 'person'], ['Repair', 'carpenter'], ['Back to the posts', 'hq']], whA = 6.2832 / whW.length, whP = (r: number, a: number): string => (Math.sin(a) * r).toFixed(1) + ' ' + (-Math.cos(a) * r).toFixed(1);
  const whD = (tag: string, d: string): SVGElement => { const e = document.createElementNS(uiNS, tag) as SVGElement; e.setAttribute(tag === 'circle' ? 'r' : 'd', d); return e; }, whF = whW.map((_, i) => { const a = (i - 0.5) * whA, b = (i + 0.5) * whA, o = 1.8 / 240, n = 1.8 / 96; return whD('path', 'M' + whP(240, a + o) + 'A240 240 0 0 1 ' + whP(240, b - o) + 'L' + whP(96, b - n) + 'A96 96 0 0 0 ' + whP(96, a + n) + 'z'); }), whN = whD('path', 'M0-88L11-72H-11z'), whS = uiSvg('whsvg', '-250 -250 500 500', ''); whN.setAttribute('class', 'ui-whn'); whS.append(...whF, whD('circle', '90'), whN);
  const whI = whW.map(([text, icon], i) => { const e = uiEl('div.whi', uiIcon(icon), uiEl('span', text)); e.style.transform = 'translate(-50%,-50%) translate(calc(var(--u) * ' + Math.round(Math.sin(i * whA) * 168) + '),calc(var(--u) * ' + Math.round(-Math.cos(i * whA) * 168) + '))'; return e; }), whO = uiEl('b'), whT = uiEl('p', uiEl('b', 'Left button'), ' gives the order.  ', uiEl('b', 'Right button'), ' closes.'), wheelE = uiEl('div.wheel', whS, uiEl('div.whc', uiEl('small', 'Order for'), whO), ...whI, whT); uiSh(wheelE, false);
  // the markers on the ground, with the names of who covers them
  const pinE = Array.from({ length: 6 }, () => { const n = uiEl('b'), d = uiEl('span'), e = uiEl('div.pinm', uiIcon('pin'), uiEl('div', n, d)); uiSh(e, false); return { e, n, d }; }); nightL.append(...pinE.map(q => q.e), wheelE);
  let downMax = 1, hordeT = 0;
  const hud = (h: Hud): void => {
    const px = Math.round(h.spread + 4), hpF = h.hp / Math.max(1, h.maxHp), low = hpF < 0.35, down = h.down !== null, gun = h.holding === 'gun', out = !!h.watching;
    tags.forEach((t, i) => t.up(h.friends[i])); uiSh(outE, out); if (out) uiTx(outE, 'You are out until sunrise. You are watching ' + h.watching + '.'); uiSh(cross, !out && h.aim < 0.5 && !h.wheel); uiSh(hpX, !out); uiCl(right, 'out', out);
    if (uiNew(cross, 'px', px)) { ticks[0].style.transform = 'translate(-50%,-100%) translateY(' + -px + 'px)'; ticks[1].style.transform = 'translate(-50%,0) translateY(' + px + 'px)'; ticks[2].style.transform = 'translate(-100%,-50%) translateX(' + -px + 'px)'; ticks[3].style.transform = 'translate(0,-50%) translateX(' + px + 'px)'; }
    uiSh(wheelE, !!h.wheel); if (h.wheel) { const pick = h.wheel.pick; uiTx(whO, h.wheel.one || 'Everybody'); whI.forEach((e, i) => { uiCl(e, 'sel', i === pick); whF[i].setAttribute('class', i === pick ? 'ui-sel' : ''); }); uiSt(whN, 'display', pick < 0 ? 'none' : ''); if (pick >= 0) whN.setAttribute('transform', 'rotate(' + Math.round(pick * 360 / whW.length) + ')'); }
    pinE.forEach((q, i) => { const p = h.pins[i], on = !!p && p.on; uiSh(q.e, on); if (!p || !on) return; uiCl(q.e, 'put', p.put); uiTx(q.n, p.text); uiTx(q.d, Math.round(p.far) + ' m'); const at = 'translate(' + (p.x * W).toFixed(1) + 'px,' + (p.y * H).toFixed(1) + 'px)'; if (uiNew(q.e, 'at', at)) q.e.style.transform = at; });
    uiCl(cross, 'only', !gun || h.reload !== null);
    uiTx(hpN, Math.max(0, Math.ceil(h.hp))); uiSt(hpB, 'transform', 'scaleX(' + Math.max(0, Math.min(1, Math.round(hpF * 100) / 100)) + ')'); uiCl(hpX, 'low', low); uiSt(shards, 'opacity', down || out ? '0' : low ? (Math.round((1 - hpF / 0.35) * 8 + 3) / 10).toFixed(1) : '0');
    uiTx(coN, Math.max(0, Math.ceil(h.core * 100)) + '%'); uiSt(coB, 'transform', 'scaleX(' + Math.max(0, Math.min(1, Math.round(h.core * 100) / 100)) + ')'); uiCl(coX, 'low', h.core < 0.35); uiSh(coX, h.home !== null); uiTx(coT, h.home || 'Post 7'); mWord.core = h.home || 'Post 7'; uiSh(noP, !h.power && h.home !== null);
    let c = 0;
    for (let i = 0; i < guardE.length; i++) {
      const g = guardE[i], d = h.guards[i]; if (!d) { uiSh(g.e, false); continue; }
      uiSh(g.e, true); { const f = h.friends.find(q => q.id === d.id); uiTx(g.n, f ? f.name : d.name); } uiSt(g.b, 'transform', 'scaleX(' + Math.max(0, Math.min(1, Math.round(d.hp) / 100)) + ')'); uiTx(g.st, d.state === 'down' ? 'Down' : d.state === 'pinned' ? 'Pinned' : d.state === 'dead' ? 'Dead' : d.order === 'go' ? 'At the marker' : d.order === 'hold' ? 'Keeps position' : d.order === 'follow' ? 'Follows' : d.order === 'mend' ? 'Repairs' : '');
      const bad = d.state === 'down' || d.state === 'pinned', mate = h.friends.find(f => f.id === d.id), his = !!mate || d.name === h.watching; uiCl(g.e, 'mate', his); uiCl(g.e, 'low', bad); uiCl(g.e, 'dead', d.state === 'dead'); uiCl(g.e, 'weak', d.state === 'ok' && d.hp < HURT_LIMIT);
      if (d.state !== 'dead') { const a = Math.round(d.angle * 14.3) * 4; if (uiNew(g.a, 'd', a)) g.a.style.transform = 'rotate(' + a + 'deg)'; }
      if (bad && c < calls.length && !(his && mate && mate.on)) setMark(calls[c++], d.angle, d.state === 'down' ? 'medic' : 'warn', 'call', d.name + (d.state === 'down' ? ' is down' : ' is pinned'));
    }
    for (; c < calls.length; c++) uiSh(calls[c].e, false);
    for (let i = 0; i < marks.length; i++) { const m = h.marks[i]; if (m) setMark(marks[i], m.angle, mIcon[m.kind], m.kind, mWord[m.kind]); else uiSh(marks[i].e, false); }
    const held = h.holding === 'molotov' ? h.molotov : h.holding === 'clock' ? h.clockBomb : h.medkit; uiUse(wI, h.holding === 'gun' ? h.weapon : h.holding); uiTx(wN, gun ? WEAPONS[h.weapon].name : h.holding === 'molotov' ? 'Petrol bomb in hand' : h.holding === 'clock' ? 'Clock bomb in hand' : 'First-aid kit in hand'); uiTx(mag, gun ? h.mag : held); uiTx(resv, !gun ? '' : h.reserve === null ? 'no limit' : '/ ' + h.reserve); uiCl(mag, 'low', gun ? h.mag <= h.magSize * 0.2 : held === 0); uiCl(resv, 'low', h.reserve === 0);
    uiSh(rlB, h.reload !== null && gun); if (h.reload !== null) uiSt(rl, 'transform', 'scaleX(' + (Math.round(h.reload * 100) / 100) + ')');
    for (let i = 0; i < 4; i++) { const s = h.slots[i], e = slotE[i]; uiSh(e.e, !!s); if (s) { uiUse(e.ic, s.weapon); uiCl(e.e, 'sel', s.active && gun); uiCl(e.e, 'low', s.empty); } }
    for (const t of thr) { const n = t.h === 'molotov' ? h.molotov : t.h === 'clock' ? h.clockBomb : h.medkit; uiTx(t.n, n); uiCl(t.e, 'none', n === 0); uiCl(t.e, 'sel', h.holding === t.h); }
    uiSh(nWay, !h.byDay); uiTx(nClk, h.byDay ? h.byDay : h.left ? Math.floor(h.left / 60) + ':' + String(h.left % 60).padStart(2, '0') + ' left' : 'Sunrise'); const f = (Math.round((1 - h.nightLeft) * 200) / 2) + '%'; uiSt(nSun, 'left', f); uiSt(nDone, 'width', f); uiTx(nKil, h.kills);
    uiSh(prom, h.prompt !== null); if (h.prompt !== null) { if (uiNew(prom, 'p', h.prompt)) { const cut = h.prompt.indexOf('  '); prK.textContent = cut > 0 ? h.prompt.slice(0, cut) : ''; prK.style.display = cut > 0 ? '' : 'none'; prT.textContent = tapWords(cut > 0 ? h.prompt.slice(cut + 2) : h.prompt); } uiSt(prF, 'transform', 'scaleX(' + Math.round(h.promptFill * 50) / 50 + ')'); }
    uiSh(iris, down); uiSh(downE, down);
    if (h.down !== null) { if (uiNew(downE, 'on', true)) downMax = Math.max(1, h.down); downMax = Math.max(downMax, h.down); uiSt(iris, 'transform', 'scale(' + (0.62 + 0.9 * Math.round(h.down / downMax * 200) / 200).toFixed(3) + ')'); uiTx(dnN, Math.ceil(h.down)); uiTx(dnT, h.revive !== null ? 'Somebody is getting you up.' : 'You are down. You can still shoot, but every bite counts.'); uiSh(dnB, h.revive !== null); if (h.revive !== null) uiSt(dnR, 'transform', 'scaleX(' + Math.round(h.revive * 50) / 50 + ')'); } else uiNew(downE, 'on', false);
  };
  const say = (text: string, kind: 'info' | 'good' | 'bad' | 'horde'): void => {
    text = tapWords(text);
    if (shown === 'day' || shown === 'report') { said.push({ text, kind, till: shown === 'day' ? performance.now() + 9000 : Infinity }); if (S) upRadio(S); return; }
    if (kind === 'horde') { (horde.firstChild as Element).textContent = text; uiSh(horde, true); horde.animate([{ transform: 'translateX(-50%) scale(1.25)', opacity: 0 }, { transform: 'translateX(-50%) scale(.98)', opacity: 1, offset: 0.7 }, { transform: 'translateX(-50%)', opacity: 1 }], 180); clearTimeout(hordeT); hordeT = window.setTimeout(() => uiSh(horde, false), 4800); return; }
    for (const c of [...words.children]) if (c.lastChild && c.lastChild.textContent === text) c.remove();
    const e = uiEl('div.word', kind === 'info' ? null : uiEl('i'), uiEl('span', text)); if (kind !== 'info') e.classList.add('ui-w-' + kind); words.append(e); while (words.children.length > 3) (words.firstChild as Element).remove();
    e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 140); setTimeout(() => e.remove(), 4600);
  };
  const flash = (e: Element, ms: number, from: number): void => { e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 1, transform: 'translate(-50%,-50%) scale(' + from + ')' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.4 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], ms); };
  const hit = (k: 'hit' | 'head' | 'kill'): void => { if (k === 'hit') flash(hitE, 150, 0.8); else if (k === 'head') flash(headE, 240, 1.35); else flash(killE, 340, 1.5); };
  const hurt = (angle: number, amount: number): void => {
    const a = arcs[arcAt = (arcAt + 1) % arcs.length], t = 'translate(-50%,-50%) rotate(' + Math.round(angle * 57.3) + 'deg) scale(', k = 0.9 + Math.min(1, amount / 40) * 0.25;
    a.getAnimations().forEach(x => x.cancel()); a.animate([{ opacity: 1, transform: t + (k + 0.12) + ')' }, { opacity: 1, transform: t + k + ')', offset: 0.15 }, { opacity: 0, transform: t + k + ')' }], { duration: 700 + Math.min(700, amount * 18) });
  };

  // ------------------------------------------------ 4. morning report
  const repL = layer('report'), overL = layer('over');
  const lootKids = (l: Cost, a?: Partial<Record<AmmoId, number>>): HTMLElement[] => {
    const o: HTMLElement[] = []; for (const k of uiRES) { const n = Math.round(l[k] || 0); if (n) { const e = uiEl('span.res', uiIcon(k), n + ' ' + (n === 1 ? RES_NAMES[k].toLowerCase().replace(/s$/, '') : RES_NAMES[k].toLowerCase())); o.push(e); }  }
    if (a) for (const k of uiAMMO) { const n = Math.round(a[k] || 0); if (n) o.push(uiEl('span.res', uiIcon(k), n + ' ' + (k === 'shell' ? 'shells' : k === 'light' ? 'light rounds' : 'heavy rounds'))); }
    return o.length ? o : [uiEl('span', 'Nothing')];
  };
  const row = (a: string, b: string | number, cls = ''): HTMLElement => uiEl('div.rrow' + cls, uiEl('span', a), uiEl('i.dots'), uiEl('b', String(b)));
  const nightClock = (t: number): string => uiHour(DAY_END + t * (24 - DAY_END + DAY_START));
  const chart = (n: NightResult): HTMLElement => {
    const c = n.curve, X = (t: number): number => 40 + t * 920, Y = (p: number): number => 172 - Math.max(0, Math.min(1, p)) * 146, names: Record<DirectorMode, string> = { build: 'Building up', peak: 'All out', fade: 'Easing off', relax: 'Quiet' };
    let s = ''; for (const g of [0.5, 1]) s += '<path class="ui-grid" d="M40 ' + Y(g) + 'H960"/>'; s += '<text x="32" y="' + (Y(1) + 6) + '" text-anchor="end">100</text><text x="32" y="' + (Y(0.5) + 6) + '" text-anchor="end">50</text><text x="32" y="' + (Y(0) + 5) + '" text-anchor="end">0</text>';
    if (c.length > 1) {
      s += '<path class="ui-area" d="M' + X(c[0].t) + ' ' + Y(0) + c.map(p => 'L' + X(p.t).toFixed(1) + ' ' + Y(p.pressure).toFixed(1)).join('') + 'L' + X(c[c.length - 1].t) + ' ' + Y(0) + 'z"/>';
      for (let i = 0; i < c.length;) { let j = i; while (j < c.length && c[j].mode === c[i].mode) j++; const a = X(c[i].t), b = X(c[Math.min(j, c.length - 1)].t); if (b - a > 2) { s += '<path class="ui-md ui-md-' + c[i].mode + '" d="M' + (a + 1).toFixed(1) + ' 178H' + (b - 1).toFixed(1) + 'V190H' + (a + 1).toFixed(1) + 'z"/>'; } i = j; }
      s += '<path class="ui-line" d="M' + c.map(p => X(p.t).toFixed(1) + ' ' + Y(p.pressure).toFixed(1)).join('L') + '"/>';
    }
    s += '<path class="ui-base" d="M40 ' + Y(0) + 'H960"/>'; for (const t of [0, 0.25, 0.5, 0.75, 1]) s += '<text x="' + X(t) + '" y="211" text-anchor="' + (t === 0 ? 'start' : t === 1 ? 'end' : 'middle') + '">' + nightClock(t) + '</text>';
    s += '<g class="ui-look" style="display:none"><path class="ui-lookl"/><circle r="5"/></g>';
    const svg = uiSvg('chart', '0 0 970 216', s), read = uiEl('span.read'), top = c.reduce((a, p) => p.pressure > a.pressure ? p : a, c[0] || { t: 0, pressure: 0, mode: 'relax' as DirectorMode }), rest = c.length ? 'Hardest at ' + nightClock(top.t) + ', ' + Math.round(top.pressure * 100) + ' of 100' : 'No record of this night.'; read.textContent = rest;
    const look = svg.querySelector('.ui-look') as SVGGElement;
    svg.addEventListener('pointermove', e => { if (!c.length) return; const b = svg.getBoundingClientRect(), t = ((e.clientX - b.left) / b.width * 970 - 40) / 920, p = c.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a, c[0]); look.style.display = ''; (look.firstChild as Element).setAttribute('d', 'M' + X(p.t) + ' 20V172'); const o = look.lastChild as Element; o.setAttribute('cx', String(X(p.t))); o.setAttribute('cy', String(Y(p.pressure))); read.textContent = nightClock(p.t) + '. ' + names[p.mode] + ', ' + Math.round(p.pressure * 100) + ' of 100'; });
    svg.addEventListener('pointerleave', () => { look.style.display = 'none'; read.textContent = rest; });
    return uiEl('div.chartb', uiEl('div.ch', uiEl('h4', 'How hard it pushed you'), read), svg, uiEl('div.legend', ...(['build', 'peak', 'fade', 'relax'] as DirectorMode[]).map(m => { const k = uiSvg('lk', '0 0 18 12', '<path class="ui-md ui-md-' + m + '" d="M0 0h18v12H0z"/>'); return uiEl('span', k, names[m]); })));
  };
  const low1 = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
  const land = (e: HTMLElement, wait: number): HTMLElement => { e.animate([{ opacity: 0, transform: 'rotate(-5deg) scale(1.7)' }, { opacity: 1, transform: 'rotate(-5deg) scale(.95)', offset: 0.75 }, { opacity: 1, transform: 'rotate(-5deg) scale(1)' }], { duration: 170, delay: wait, fill: 'backwards', easing: 'ease-in' }); window.setTimeout(() => { if (e.isConnected) act.sound('stamp'); }, wait + 130); return e; };
  const report = (r: MorningReport, s: GameState): void => {
    const n = r.night, name = (id: number): string => (s.people.find(p => p.id === id) || { name: 'Somebody' }).name, aim = n.shots ? n.hits / n.shots : 0;
    // the dead of this night are already out of s.people, startDay put them at the end of s.fallen
    const fell = n.dead.length ? s.fallen.slice(-n.dead.length) : [], dead = fell.length ? fell.map(f => ({ name: f.name, how: f.how })) : n.dead.map(d => ({ name: name(d.id), how: d.how }));
    const list = (t: string, rows: UiKid[], cls = ''): HTMLElement | null => rows.length ? uiEl('div.rlist' + cls, uiEl('h4', t), ...rows) : null;
    // the stamp and the lists already say these, and at most seven lines fit
    const said2 = r.lines.filter(l => l !== 'Post 7 holds.' && l !== 'We held.' && !/ (is dead|left before sunrise|wants? to stay)\.$/.test(l)).slice(0, 7);
    const stamp = uiEl('div.stamp' + (dead.length ? '.bad' : ''), uiEl('b', dead.length ? 'Held, with losses' : s.story ? 'We held' : 'Post 7 holds'), uiEl('span', 'Night ' + n.night + ', 07:00'));
    const paper = panel(uiEl('section.form', uiEl('div.fhead', uiEl('div', uiEl('small', 'Morning report'), uiEl('h1', 'Night ' + n.night)), stamp), uiEl('div.fcols',
      uiEl('div', uiEl('h4', 'The night'), row('Infected stopped', n.kills), row('By you', n.yourKills), ...(n.mates || []).map(m => row('By ' + (m.name || 'your friend'), m.kills)), row('By the guards', n.guardKills), n.kills > n.yourKills + n.guardKills + uiSum(n.mates) ? row('By fire and traps', n.kills - n.yourKills - n.guardKills - uiSum(n.mates)) : null, row('Most at once', n.peak), row('Your aim', n.shots ? uiPct(aim) : 'No shots'), row('Hits to the head', n.headshots), row('Walls lost', n.wallsLost, n.wallsLost ? '.bad' : '')),
      uiEl('div', dead.length || r.left.length ? null : list('Fell', [uiEl('p', 'Nobody.')]), list('Fell', dead.map(d => uiEl('p', uiEl('b', d.name), ', ' + low1(d.how))), '.bad'), list('Left during the night', r.left.map(x => uiEl('p', uiEl('b', x)))), list('At sunrise', s.people.length ? [uiEl('div.roll', ...s.people.map(p => row(p.name, Math.round(p.hp), p.hp < HURT_LIMIT ? '.bad' : '')))] : []), list('Waiting for your answer', s.visitors.map(p => uiEl('p', uiEl('b', p.name), ', ' + ROLES[p.role].name.toLowerCase()))), null),
      uiEl('div', uiEl('h4', 'Stores'), uiEl('small', 'Picked up in the street'), uiEl('div.costs.col', ...lootKids(r.salvage)), row(r.hungry ? 'Eaten, too little' : 'Eaten', Math.round(r.ate), r.hungry ? '.bad' : ''), ...said2.map(l => uiEl('p', l)))),
      chart(n), uiEl('footer', uiEl('small', n.night >= LAST_NIGHT ? '' : uiMany(LAST_NIGHT - n.night, 'night', 'nights') + ' to go.'), reportB = slab('', 'sun', 'Start day ' + s.day, () => { act.sound('paper'); act.closeReport(); })))); reportB.classList.add('ui-due');
    repL.replaceChildren(paper); show('report'); paper.animate([{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' }); land(stamp, 420);
  };
  // ------------------------------------------------ 5. end, pause, F3
  const over = (won: boolean, s: GameState, n: NightResult | null): void => {
    const again = won || !s.story ? null : act.stopInfo(), night = n ? n.night : s.day, line = (name: string, what: string, more = ''): HTMLElement => uiEl('p', uiEl('b', name), uiEl('span', what), more ? uiEl('em', more) : null);
    const alive = won ? s.people.map(p => line(p.name, ROLES[p.role].name.toLowerCase(), p.kills + ' stopped')) : [], fell = s.fallen.map(f => line(f.name, low1(f.how).replace(/\.$/, ''), 'Day ' + f.day)), sum = (a: string, b: number): HTMLElement => uiEl('div', uiEl('b', String(b)), uiEl('span', a));
    const stamp = uiEl('div.stamp' + (won ? '' : '.bad'), uiEl('b', won ? 'Relieved' : 'Post lost'), uiEl('span', won ? 'After ' + uiMany(LAST_NIGHT, 'night', 'nights') : 'Night ' + night));
    const p = panel(uiEl('section.poster.end' + (won ? '.won' : ''), uiEl('div.ppad', uiEl('div.phead', uiEl('span', 'Civil defence'), uiEl('span', won ? 'Last notice' : n && n.dead.length < s.people.length ? s.story ? 'The camp was overrun' : 'The station was torn down' : 'Nobody is left')), uiEl('h1.title.t2' + (s.story ? '.t3' : ''), uiEl('span', s.story ? placeTitle(s) : 'Post 7'), uiEl('span', won ? 'held' : 'has fallen')), stamp,
      uiEl('div.sums', sum('Nights held', won ? LAST_NIGHT : Math.max(0, night - 1)), sum('Infected stopped', s.total.kills), sum('Goods found', s.total.found), sum('Pieces built', s.total.built)),
      uiEl('div.endc' + (alive.length ? '.two' : ''), alive.length ? uiEl('div', uiEl('h4', 'Still standing'), ...alive) : null, uiEl('div', uiEl('h4', 'Fallen'), ...(fell.length ? fell : [uiEl('p', 'Nobody.')]))),
      uiEl('div.endb', ...(L && L.role === 'guest' ? [uiTogWait('Your friend starts the next game. It opens here by itself.')] : [again ? slab('', 'turn', 'Again from ' + again.name + ', day ' + again.day, () => { act.sound('stamp'); act.tryAgain(); }) : null, slab(again ? '.ghost' : '', again ? null : 'turn', won ? 'Play again' : 'New game from day 1', () => { act.sound('stamp'); act.newGame(s.difficulty); })]), slab('.ghost', null, 'Menu', () => { act.sound('paper'); act.toMenu(); }))), uiSvg('scene', won ? '0 88 640 158' : '0 62 640 236', uiScene(won ? 'won' : 'lost'))));
    overL.replaceChildren(p); show('over'); p.animate([{ transform: 'translate(-50%,40px)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: 180 }); land(stamp, 500);
  };
  const pauL = uiEl('div.layer.pause'); pauL.style.display = 'none'; ui.append(pauL); panel(pauL);
  const pauseOff = (): void => { if (pauL.style.display !== 'none') { pauL.style.display = 'none'; tell?.close(true); pauL.replaceChildren(); togPlace(); } };
  const pauH = uiEl('h2'), pauN = uiEl('p.over1'), pauW = uiWho(act, 'Solo'), pauF = uiBtn('slab.ghost', () => { act.sound('paper'); act.overlay(); }, 'Friends', uiEl('kbd', 'Shift Tab')), pauK = uiTogText('togc.tog1', 'The link to your lobby', 1), pauKT = uiEl('span', 'Copy the link'), pauL2 = uiEl('div.togcb', pauK, uiEl('div.togbt', uiBtn('slab', () => { void uiTogCopy(pauK).then(ok => { act.sound(ok ? 'click' : 'deny'); if (!ok) return; uiTx(pauKT, 'Copied'); setTimeout(() => uiTx(pauKT, 'Copy the link'), 4000); }); }, uiIcon('copy'), pauKT))), pauR = uiEl('div.crew', pauW.e, pauL2, pauF); pauK.readOnly = true; uiSh(pauL2, false);
  let crewB: HTMLButtonElement | null = null, fbIn = false, pauFb: (on: boolean) => HTMLElement | null = () => null;   // crewB: only for who runs the game. pauFb = the form came into the pause menu, or went
  const lobby = (v: LobbyView | null): void => { const old = LV; LV = v; if (crewB) uiSh(crewB, !!v); if (v) { pauW.up(v); uiSh(pauF, v.overlay); uiSh(pauL2, !!v.link); if (pauK.value !== (v.link || '')) pauK.value = v.link || ''; tog.lobby(v); } uiTx(pauX, exitName()); if (asked && sheetName && (!v || !old || v.account !== old.account)) { if (v) asked(); else noSheet(); } if (shown === 'menu') togMenu(); };
  // a friend who came in the middle of the night waits for the morning. Until then the game still stops
  const pauX = uiEl('span'), exitName = (): string => L || LV?.link ? 'Leave lobby' : 'Leave game';
  const upPause = (): void => { uiTx(pauX, exitName()); const guest = !!L && L.role === 'guest', two = guest || (!!L && !!S && !!S.mates?.length); uiTx(pauH, two ? 'Menu' : 'Paused'); uiSh(pauN, two); uiTx(pauN, 'The game goes on while this is open.' + (guest ? ' Leave lobby ends the connection.' : '')); };
  const pause = (on: boolean): void => {
    if (!on) { pauseOff(); return; } if (pauL.style.display !== 'none') return;
    const body = uiEl('div.pbox'), bs: { n: string; b: HTMLButtonElement }[] = [], open = (n: string, make: () => HTMLElement, first = false): void => { if (!first) act.sound('paper'); body.replaceChildren(make()); for (const x of bs) uiCl(x.b, 'sel', x.n === n); };
    const t = (n: string, make: () => HTMLElement): HTMLButtonElement => { const b = uiBtn('mi', () => { tell?.close(true); open(n, make); }, uiEl('span', n)); bs.push({ n, b }); return b; };
    const tellP = tell ? uiBtn('mi', () => tell.open(), uiEl('span', 'Feedback'), uiEl('kbd.key', 'Shift+8')) : null; if (tellP) bs.push({ n: 'Feedback', b: tellP });
    pauFb = on => { if (on) for (const x of bs) uiCl(x.b, 'sel', x.n === 'Feedback'); else open('Settings', settingsSheet, true); return body; };
    crewB = t('Who can join', () => pauR); uiSh(crewB, !!LV);
    const s = uiEl('section.sheet.psheet', uiEl('header', pauH), pauN, uiEl('div.pcols', uiEl('nav', uiBtn('mi', () => { act.sound('click'); tell?.close(true); act.resume(); }, uiEl('span', 'Continue'), uiEl('kbd.key', 'Esc')), t('Settings', settingsSheet), t('Controls', controlsSheet), crewB, tellP, uiBtn('mi', () => { act.sound('paper'); act.leave(); }, pauX, shown === 'night' && !(L && L.role === 'guest') ? uiEl('small', 'Night restarts') : null)), body));
    upPause(); pauL.replaceChildren(s); pauL.style.display = ''; togPlace(); open('Settings', settingsSheet, true); s.animate([{ transform: 'translate(-50%,-46%)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1 }], 140);
  };
  // ------------------------------------------------ 6. two players
  let togOn = false, L: LinkView | null = null; const togL = layer('tog'), tog = uiTogSheet(act, version, () => { act.closeTogether(); openSheet('New game', newSheet); sheet.style.pointerEvents = 'none'; setTimeout(() => { sheet.style.pointerEvents = ''; }, 400); /* it opens under the mouse: the second half of a double click must not start a game */ }, (e, w) => { land(e, w); }); togL.append(panel(tog.e));
  // in the menu it lies where the other sheets lie, everywhere else in the middle and over everything
  const togPlace = (): void => { const mid = shown !== 'menu', paused = pauL.style.display !== 'none'; uiCl(togL, 'mid', mid); uiCl(togL, 'on', mid); uiCl(togL, 'dim', mid && !paused); uiCl(pauL, 'under', togOn && paused); uiCl(togB, 'sel', togOn); if (tell) { if (tell.on && !mid) noSheet(); if (tellB) uiCl(tellB, 'sel', tell.on && !mid); const into = tell.on && paused, was = fbIn; fbIn = into; tell.place(mid, mid && !paused, into ? pauFb(true) : null); if (was && !into && paused) pauFb(false); } docks(); };
  const together = (v: TogetherView | null): void => {
    const first = !!v && !togOn; togOn = !!v; uiSh(togL, togOn); if (first) { noSheet(); tell?.close(); } togPlace(); if (v) tog.up(v, first);
    if (first) tog.e.animate([{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
  };
  // the game must not hear what is typed here. Escape closes the sheet and nothing else
  togL.addEventListener('keydown', e => e.stopPropagation()); window.addEventListener('keydown', e => { if (togOn && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); act.sound('paper'); act.closeTogether(); } }, true);
  // ---- the host leaves: who goes on with the game? The same sheet asks the player who was chosen
  const leL = layer('leave'), leH = uiEl('h2'), leP = uiEl('p'), leN = uiEl('p.err'), leB = uiEl('div.lebt'), leS = panel(uiEl('section.sheet.lesh', uiEl('header', leH), leP, leN, leB)); leL.append(leS); let leV: LeaveView | null = null, leKey = '';
  const leave = (v: LeaveView | null): void => {
    leV = v; uiSh(leL, !!v); uiCl(leL, 'on', !!v); const key = JSON.stringify(v); if (!v || key === leKey) { leKey = v ? key : ''; return; } leKey = key; const b = (cls: string, text: string, f: () => void, off = false): HTMLButtonElement => { const e = uiBtn('slab.wide' + cls, () => { act.sound('paper'); f(); }, text); uiOff(e, off); return e; };
    if (v.kind === 'leave') { uiTx(leH, 'Leave the game?'); uiTx(leP, v.busy || (v.night ? 'Choose who goes on as the host. They take over at sunrise, and you leave then.' : 'Choose who goes on as the host. They get the whole game as it is.')); uiTx(leN, v.note); leB.replaceChildren(...(v.busy ? [] : v.players.map(p => b('', 'Hand over to ' + (p.name || 'Player ' + (p.no + 1)), () => act.handTo(p.no)))), b('.ghost', 'Close the game for everybody', () => act.closePost()), b('.ghost', v.busy ? 'Cancel' : 'Stay', () => act.stay())); }
    else { uiTx(leH, 'Take over the post?'); uiTx(leP, v.busy || (v.from || 'The host') + ' leaves and wants you to go on as the host, on day ' + v.day + '.'); uiTx(leN, v.busy || !v.own ? '' : 'It replaces your own saved game, day ' + v.own + '.'); leB.replaceChildren(...(v.busy ? [] : [b('', 'Take over', () => act.takeOver(true)), b('.ghost', 'No', () => act.takeOver(false))])); }
  };
  window.addEventListener('keydown', e => { if (leV && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (leV.kind === 'leave') act.stay(); else if (!leV.busy) act.takeOver(false); } }, true);
  const link = (l: LinkView | null): void => { const was = L ? JSON.stringify([L.ready, L.others]) : '', now = l ? JSON.stringify([l.ready, l.others]) : '', who = L ? L.role : ''; L = l; if (who !== (l ? l.role : '')) togMenu(); for (const x of [linkD, linkN]) { uiSh(x.e, !!l); if (l) { uiTx(x.who, l.others.length ? l.others.map(o => o.name || 'Friend').join(', ') : 'Connected'); uiTx(x.ms, Math.round(l.ping) + ' ms'); uiCl(x.ms, 'bad', l.ping >= 250); } } upPause(); if (was !== now) refresh(); };
  const dM = uiEl('b'), dP = uiEl('b'), dA = uiEl('span'), dNx = uiEl('p'), dBar = uiEl('i'), dPk = uiEl('i.pk'), dParts = uiEl('div.dparts'), dSvg = uiSvg('dhist', '0 0 300 60', '<path class="ui-grid" d="M0 1H300M0 30H300M0 59H300"/><polyline points=""/>'), dirE = uiEl('div.dir', uiEl('div.dtop', dM, dP), uiEl('div.nbar', dBar, dPk), dSvg, dParts, dA, dNx); dirE.style.display = 'none'; ui.append(dirE);
  const modeName: Record<DirectorMode, string> = { build: 'Building up', peak: 'All out', fade: 'Easing off', relax: 'Quiet' }; let dirT = 0;
  const director = (d: DirectorView | null): void => {
    uiSh(dirE, !!d); if (!d) return; const now = performance.now(); if (now - dirT < 100) return; dirT = now;
    uiTx(dM, modeName[d.mode] + ', ' + Math.floor(d.modeTime) + ' s'); uiTx(dP, 'Pressure ' + Math.round(d.pressure * 100)); uiSt(dBar, 'width', Math.round(Math.min(1, d.pressure) * 100) + '%'); uiSt(dPk, 'left', Math.round(Math.min(1, d.peakAt) * 100) + '%'); uiCl(dirE, 'hot', d.pressure >= d.peakAt);
    uiTx(dA, 'Alive ' + d.alive + ' of ' + d.max + '. Budget ' + Math.round(d.budget) + '.'); uiTx(dNx, d.next); const n = d.history.length; (dSvg.lastChild as Element).setAttribute('points', d.history.map((v, i) => (n > 1 ? i / (n - 1) * 300 : 0).toFixed(1) + ',' + (59 - Math.max(0, Math.min(1, v)) * 58).toFixed(1)).join(' '));
    uiList(dParts, d.parts, p => p.name, p => { const v = uiEl('b'), f = uiEl('i'), e = uiEl('div', uiEl('span', p.name), uiEl('span.nbar', f), v); uiRefs.set(e, { v, f }); return e; }, (e, p) => { uiTx(uiR(e).v, Math.round(p.value * 100)); uiSt(uiR(e).f, 'width', Math.round(Math.max(0, Math.min(1, p.value)) * 100) + '%'); });
  };
  // ---- the list of players, while Tab is held, and the sign that says who talks
  const plB = uiEl('div.plrows'), plT = uiEl('p'), plC = uiEl('div.plcur'), plE = panel(uiEl('section.players', uiEl('header', uiEl('h2', 'Players')), plB, plT)), plL = uiEl('div.pllay', plE, plC); plL.style.display = 'none'; ui.append(plL); let plHov: Element | null = null;
  const players = (l: PlayerRow[] | null): void => {
    uiSh(plL, !!l); uiSh(plC, false); if (!l) return; const alone = l.length < 2; uiTx(plT, alone ? 'You play alone. Let friends in from the menu.' : 'Hold ' + uiKeyName(act.settings().talk) + ' to talk, press T to write.');
    uiList(plB, l, p => String(p.no), p => {
      const mark = uiEl('span.plm', uiIcon('radio')), n = uiEl('b'), w = uiEl('small'), v = uiEl('b.plv'), e = uiEl('div.plr', mark, uiEl('div', n, w)), row = { ...p }, go = (loud: number, mute: boolean): void => { act.sound('click'); act.hear(row.no, loud, mute); };
      const less = uiBtn('pls', () => go(Math.round((row.loud - 0.2) * 5) / 5, false), '−'), more = uiBtn('pls', () => go(Math.round((row.loud + 0.2) * 5) / 5, false), '+'), mu = uiBtn('plmu', () => go(row.loud, !row.mute), 'Mute'); less.title = 'Quieter'; more.title = 'Louder'; if (!p.me) e.append(uiEl('div.plc', less, v, more), mu); uiRefs.set(e, { mark, n, w, v, mu, row: row as unknown as HTMLElement }); return e;
    }, (e, p) => { const r = uiR(e); Object.assign(r.row, p); uiTx(r.n, p.name + (p.me ? ' (you)' : '')); uiTx(r.w, [p.plays ? 'plays ' + p.plays : '', p.ready ? 'ready for the night' : '', p.mute ? 'you do not hear them' : p.talking ? 'talking' : ''].filter(x => x).join(', ') || 'here'); uiTx(r.v, p.mute ? '0%' : Math.round(p.loud * 100) + '%'); uiCl(r.mu, 'sel', p.mute); uiCl(e, 'talk', p.talking && !p.mute); uiCl(e, 'mute', p.mute); });
  };
  const point = (x: number, y: number, click: boolean): void => { uiSh(plC, true); plC.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)'; const b = document.elementFromPoint(x, y)?.closest('button') || null; if (b !== plHov) { plHov?.classList.remove('ui-hov'); b?.classList.add('ui-hov'); plHov = b; } if (click && b && plE.contains(b)) b.click(); };
  const voL = uiEl('div.voices'); ui.append(voL); const voices = (names: string[]): void => uiList(voL, names.map((n, i) => ({ n, i })), x => x.n + x.i, x => uiEl('div', uiIcon('radio'), uiEl('b', x.n)), () => {});
  // ---- what the players write. The last lines stay for a while, all of them come back while somebody writes
  const chL = uiEl('div.chlines'), chI = document.createElement('input'), chF = uiEl('div.chform', uiEl('b', 'Write'), chI), chE = uiEl('div.chat', chL, chF); chI.maxLength = 160; chI.type = 'text'; chI.autocomplete = 'off'; chI.spellcheck = false; chI.placeholder = 'Enter sends, Esc closes'; uiSh(chF, false); ui.append(chE); let chOn = false;
  const chat: Ui['chat'] = {
    add: (who, text, kind) => { const e = uiEl('div.chl', who ? uiEl('b', who) : null, uiEl('span', text)); if (kind !== 'friend') e.classList.add('ui-ch' + kind); if (chL.lastChild && chL.lastChild.textContent === e.textContent && !who) (chL.lastChild as Element).remove(); chL.append(e); while (chL.children.length > 9) (chL.firstChild as Element).remove(); setTimeout(() => e.classList.add('ui-chold'), 14000); },
    open: on => { if (on === chOn) return; chOn = on; uiSh(chF, on); uiCl(chE, 'chopen', on); if (on) { chI.value = ''; chI.focus({ preventScroll: true }); } else chI.blur(); }, get typing() { return chOn; },
  };
  chI.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { const t = chI.value; chat.open(false); act.chat(t); } else if (e.key === 'Escape') chat.open(false); else if (e.key === 'Tab') e.preventDefault(); }); chI.addEventListener('keyup', e => e.stopPropagation()); chI.addEventListener('blur', () => chat.open(false));
  const black = uiEl('div.fade'); ui.append(black); let fadeN = 0;
  const fade = (to: 'black' | 'clear', ms: number): Promise<void> => { const me = ++fadeN; black.style.transition = 'opacity ' + ms + 'ms linear'; black.style.display = ''; void black.offsetWidth; black.style.opacity = to === 'black' ? '1' : '0'; return new Promise(done => setTimeout(() => { if (me === fadeN && to === 'clear') black.style.display = 'none'; done(); }, ms + 20)); };
  black.style.display = 'none'; black.style.opacity = '0';
  return { town: townAt, chat,
    menu: () => { togMenu(); noSheet(); show('menu'); }, naming,
    day: (s, i) => { if (shown !== 'day') { if (shown === 'film' || shown === 'report') nGo = performance.now() + 1500; if (wasDay !== s.day || !S || S.seed !== s.seed) { said = !S || S.seed === s.seed ? said.filter(x => x.till === Infinity) : []; openId = 0; picked.clear(); place = null; own = adding = false; fcKey = ''; wasDay = 0; for (const x of resE) x.last = NaN; } for (const x of said) if (x.till === Infinity) x.till = performance.now() + 9000;   /* said while the report lay on top */ S = s; I = i; show('day'); } S = s; I = i; upDay(s, i); },
    film: () => { words.replaceChildren(); show('film'); },   // nothing of the game: a card, a film or a map of the story is up
    night: () => { words.replaceChildren(); uiSh(horde, false); show('night'); const bad = said.filter(q => q.kind === 'bad' && q.till > performance.now()).map(q => q.text).join(' '); if (bad) say(bad, 'bad'); }, hud, say, hit, hurt, report, over, pause, muted: () => muteShow(), director, fade, together, link, leave, lobby, players, point, voices, frame: ui, place: togPlace, get asking() { return keyAsk; },
  };
}
