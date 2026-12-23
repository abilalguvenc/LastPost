// Repeats every edit from audio/raw to audio/out. Needs ffmpeg. Usage: node tools/make-audio.mjs [part of a name]
// Every layer below is a real recording. ffmpeg decodes, filters and encodes. This file only cuts, places and mixes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Where every recording comes from. The key is the folder in audio/raw. Licences were read on the pages on 22 December 2026.
const SOURCES = {
  "the-free-firearm-sound-library": {"title":"The Free Firearm Sound Library","author":"Ben Jaszczak, Brian Nelson, Kevin Heras and Matthew Nanney","licence":"CC0","page":"https://opengameart.org/content/the-free-firearm-sound-library"},
  "100-cc0-metal-and-wood-sfx": {"title":"100 CC0 metal and wood SFX","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/100-cc0-metal-and-wood-sfx"},
  "100-cc0-sfx": {"title":"100 CC0 SFX","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/100-cc0-sfx"},
  "100-cc0-sfx-2": {"title":"100 CC0 SFX #2","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/100-cc0-sfx-2"},
  "75-cc0-breaking-falling-hit-sfx": {"title":"75 CC0 breaking / falling / hit sfx","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx"},
  "25-cc0-mud-sfx": {"title":"25 CC0 mud sfx","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/25-cc0-mud-sfx"},
  "25-cc0-bang-firework-sfx": {"title":"25 CC0 bang / firework SFX","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/25-cc0-bang-firework-sfx"},
  "35-wooden-crackshitsdestructions": {"title":"35 wooden cracks/hits/destructions","author":"Independent.nu","licence":"CC0","page":"https://opengameart.org/content/35-wooden-crackshitsdestructions"},
  "68-workshop-sounds": {"title":"68 Workshop Sounds","author":"bart","licence":"CC0","page":"https://opengameart.org/content/68-workshop-sounds"},
  "fleshy-bone-breaksnap-sfx": {"title":"Fleshy Bone Break/Snap SFX","author":"Zane Little Music","licence":"CC0","page":"https://opengameart.org/content/fleshy-bone-breaksnap-sfx"},
  "deep-bone-crackbreak-sfx": {"title":"Deep Bone Crack/Break SFX","author":"Zane Little Music","licence":"CC0","page":"https://opengameart.org/content/deep-bone-crackbreak-sfx"},
  "8-wet-squish-slurp-impacts": {"title":"8 wet squish, slurp impacts","author":"Independent.nu","licence":"CC0","page":"https://opengameart.org/content/8-wet-squish-slurp-impacts"},
  "zombies-sound-pack": {"title":"Zombies Sound Pack","author":"artisticdude","licence":"CC0","page":"https://opengameart.org/content/zombies-sound-pack"},
  "male-gruntyelling-sounds": {"title":"Male Grunt/Yelling sounds","author":"HaelDB","licence":"CC0","page":"https://opengameart.org/content/male-gruntyelling-sounds"},
  "80-cc0-creature-sfx": {"title":"80 CC0 creature SFX","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/80-cc0-creature-sfx"},
  "80-cc0-creture-sfx-2": {"title":"80 CC0 creture SFX #2","author":"rubberduck","licence":"CC0","page":"https://opengameart.org/content/80-cc0-creture-sfx-2"},
  "zombie-skeleton-monster-voice-effects": {"title":"Zombie / Skeleton / Monster Voice Effects","author":"ArcadeParty","licence":"CC0","page":"https://opengameart.org/content/zombie-skeleton-monster-voice-effects"},
  "zombie-sound-effects-by-bendzer": {"title":"Zombie sound effects by bendzer","author":"Bendzer","licence":"CC BY 4.0","page":"https://opengameart.org/content/zombie-sound-effects-by-bendzer"},
  "monster-snarls": {"title":"Monster snarls","author":"Darsycho","licence":"CC0","page":"https://opengameart.org/content/monster-snarls"},
  "hungry-ghoul": {"title":"Hungry ghoul","author":"Darsycho","licence":"CC0","page":"https://opengameart.org/content/hungry-ghoul"},
  "zombie-moans": {"title":"Zombie moans","author":"Darsycho","licence":"CC0","page":"https://opengameart.org/content/zombie-moans"},
  "grunts-male-death-and-pain": {"title":"grunts of male death and pain","author":"thebardofblasphemy","licence":"CC0","page":"https://opengameart.org/content/grunts-male-death-and-pain"},
  "big-scary-troll-sounds": {"title":"Big scary troll sounds","author":"Darsycho","licence":"CC0","page":"https://opengameart.org/content/big-scary-troll-sounds"},
  "equipment-clicks-iii": {"title":"equipment clicks III","author":"LFA","licence":"CC0","page":"https://opengameart.org/content/equipment-clicks-iii"},
  "zombie-noises": {"title":"Zombie Noises","author":"DonkeyMan","licence":"CC BY 4.0","page":"https://opengameart.org/content/zombie-noises"},
  "undead-moans": {"title":"Undead Moans","author":"AntumDeluge","licence":"CC0","page":"https://opengameart.org/content/undead-moans"},
  "zombie-moans-01-by-emopreben": {"title":"Zombie Moans 01 - By EmoPreben","author":"EmoPreben","licence":"CC0","page":"https://opengameart.org/content/zombie-moans-01-by-emopreben"},
  "various-paper-sound-effects": {"title":"Various Paper Sound Effects","author":"Luckius","licence":"CC0","page":"https://opengameart.org/content/various-paper-sound-effects"},
  "female-scream-1": {"title":"Female Scream 1","author":"Nocturnal_Vanguard","licence":"CC0","page":"https://opengameart.org/content/female-scream-1"},
  "girly-scream": {"title":"Girly Scream","author":"Ferk, performed by Mariel Carmona Varo","licence":"CC0","page":"https://opengameart.org/content/girly-scream"},
  "screaming": {"title":"Screaming","author":"Dan Knoflicek (posted by Macro)","licence":"CC BY 3.0","page":"https://opengameart.org/content/screaming"},
  "female-high-pitched-scream-sfx": {"title":"Female high-pitched scream SFX","author":"WuxiaScrub","licence":"CC0","page":"https://opengameart.org/content/female-high-pitched-scream-sfx"},
  "radio-noise-1": {"title":"Radio Noise 1","author":"Kresiek The Furry","licence":"CC0","page":"https://opengameart.org/content/radio-noise-1"},
  "ambient-bird-sounds": {"title":"Ambient Bird Sounds","author":"isaiah658","licence":"CC0","page":"https://opengameart.org/content/ambient-bird-sounds"},
  "footsteps-leather-cloth-armor": {"title":"Footsteps Leather, Cloth, Armor","author":"HaelDB","licence":"CC0","page":"https://opengameart.org/content/footsteps-leather-cloth-armor"},
  "footsteps-on-different-surfaces": {"title":"Footsteps on different surfaces","author":"congusbongus, gravel steps from recordings by Ali_6868 (CC0)","licence":"CC BY 3.0","page":"https://opengameart.org/content/footsteps-on-different-surfaces"},
  "squish-sounds-effects": {"title":"Squish Sounds Effects","author":"EZduzziteh","licence":"CC0","page":"https://opengameart.org/content/squish-sounds-effects"},
  "handgun-reload-sound-effect": {"title":"Handgun Reload Sound Effect","author":"zer0_sol","licence":"CC0","page":"https://opengameart.org/content/handgun-reload-sound-effect"},
  "gun-reload-sounds": {"title":"Gun reload sounds","author":"SpringySpringo","licence":"CC0","page":"https://opengameart.org/content/gun-reload-sounds"},
  "shotgun-reload-sound-effects": {"title":"Shotgun Reload Sound effects","author":"zer0_sol","licence":"CC0","page":"https://opengameart.org/content/shotgun-reload-sound-effects"},
  "metal-impact-sounds": {"title":"Metal Impact Sounds","author":"BMacZero","licence":"CC0","page":"https://opengameart.org/content/metal-impact-sounds"},
  "zomby-sfx-pack": {"title":"Zomby sfx pack","author":"saturn91","licence":"CC0","page":"https://opengameart.org/content/zomby-sfx-pack"},
  "wooden-debris": {"title":"Wooden Debris","author":"spookymodem","licence":"CC BY 3.0","page":"https://opengameart.org/content/wooden-debris"},
  "glass-break": {"title":"Glass Break","author":"Till Behrend","licence":"CC0","page":"https://opengameart.org/content/glass-break"},
  "flare-ignition": {"title":"Flare ignition","author":"qubodup","licence":"CC0","page":"https://opengameart.org/content/flare-ignition"},
  "fireplace-sound-loop": {"title":"Fireplace Sound loop","author":"PagDev","licence":"CC0","page":"https://opengameart.org/content/fireplace-sound-loop"},
  "fire-crackling": {"title":"Fire Crackling","author":"AntumDeluge","licence":"CC0","page":"https://opengameart.org/content/fire-crackling"},
  "storm-arwen-2022": {"title":"Storm Arwen 2022","author":"Tsorthan Grove","licence":"CC0","page":"https://opengameart.org/content/storm-arwen-2022"},
  "amb-morning-sounds-perfect-loop": {"title":"AMB Morning Sounds (Perfect Loop)","author":"Kresiek The Furry","licence":"CC0","page":"https://opengameart.org/content/amb-morning-sounds-perfect-loop"},
  "wc-siren-handcrank": {"title":"Hand crank siren","author":"Work With Sounds / Technical Museum of Slovenia (recorded by Boštjan Troha)","licence":"CC BY 4.0","page":"https://commons.wikimedia.org/wiki/File:WWS_Handcranksiren.ogg"},
  "wc-alarmclock-kaiser": {"title":"Alarm clock (Kaiser, 1930s)","author":"Work With Sounds / Konrad Gutkowski and Jonathan Nicolai","licence":"CC BY 4.0","page":"https://commons.wikimedia.org/wiki/File:WWS_Alarmclock.ogg"},
  "wc-alarmclock-celje": {"title":"Alarm clock ringing (twin bell)","author":"Work With Sounds / Technical Museum of Slovenia (recorded by Boštjan Troha)","licence":"CC BY 4.0","page":"https://commons.wikimedia.org/wiki/File:WWS_Alarmclockringing.ogg"},
  "wc-andoria-diesel": {"title":"Combustion engine Andoria S 301 D (1982)","author":"Work With Sounds / Museum of Municipal Engineering (recorded by Monika Widzicka)","licence":"CC BY 4.0","page":"https://commons.wikimedia.org/wiki/File:WWS_CombustionengineAndoriaS301D.ogg"},
  "wc-heart": {"title":"Human heart beating at 61 bpm","author":"Benboncan","licence":"CC BY 3.0","page":"https://commons.wikimedia.org/wiki/File:Human_heart_beating_at_61_bpm_(Cc-by-3.0).ogg"},
  "wc-skidmore-castle": {"title":"Mussorgsky, Pictures at an Exhibition: The Old Castle","author":"Skidmore College Orchestra","licence":"CC0","first":"https://freemusicarchive.org/music/Skidmore_College_Orchestra/","page":"https://commons.wikimedia.org/wiki/File:Skidmore_College_Orchestra_-_04_-_II_Il_vecchio_castello_Andante.ogg"},
  "wc-skidmore-catacombs": {"title":"Mussorgsky, Pictures at an Exhibition: Catacombs","author":"Skidmore College Orchestra","licence":"CC0","first":"https://freemusicarchive.org/music/Skidmore_College_Orchestra/","page":"https://commons.wikimedia.org/wiki/File:Skidmore_College_Orchestra_-_12_-_VIII_Catacombae_Sepulcrum_romanum_Largo.ogg"},
  "wc-skidmore-mortuis": {"title":"Mussorgsky, Pictures at an Exhibition: Cum mortuis in lingua mortua","author":"Skidmore College Orchestra","licence":"CC0","first":"https://freemusicarchive.org/music/Skidmore_College_Orchestra/","page":"https://commons.wikimedia.org/wiki/File:Skidmore_College_Orchestra_-_13_-_Cum_mortuis_in_lingua_mortua_Andante_non_troppo_con_lamento.ogg"},
  "wc-skidmore-babayaga": {"title":"Mussorgsky, Pictures at an Exhibition: The Hut on Hen's Legs","author":"Skidmore College Orchestra","licence":"CC0","first":"https://freemusicarchive.org/music/Skidmore_College_Orchestra/","page":"https://commons.wikimedia.org/wiki/File:Skidmore_College_Orchestra_-_14_-_IX_La_Cabane_sur_des_pattes_de_poule_Allegro_con_brio_feroce_An.ogg"},
  "wc-skidmore-bydlo": {"title":"Mussorgsky, Pictures at an Exhibition: Bydlo","author":"Skidmore College Orchestra","licence":"CC0","first":"https://freemusicarchive.org/music/Skidmore_College_Orchestra/","page":"https://commons.wikimedia.org/wiki/File:Skidmore_College_Orchestra_-_07_-_IV_Bydlo_Sempre_moderato_pesante.ogg"},
  "wc-skidmore-mars": {"title":"Holst, The Planets: Mars (opening)","author":"Skidmore College Orchestra, via Musopen","licence":"CC0","page":"https://commons.wikimedia.org/wiki/File:Holst,_The_Planets,_Op._32_-_I._Mars,_the_Bringer_of_War.ogg"},
  "wc-usaf-goinhome": {"title":"Dvořák, Goin' Home (arr. Jari Villanueva)","author":"United States Air Force Band, Concert Band","licence":"Public domain (US Air Force work)","page":"https://commons.wikimedia.org/wiki/File:Goin%27_Home_-_Concert_Band_-_United_States_Air_Force_Band.mp3"},
  "wc-musopen-aase": {"title":"Grieg, Peer Gynt: The Death of Åse","author":"Musopen Symphony (musopen.org)","licence":"Public domain","page":"https://commons.wikimedia.org/wiki/File:Grieg_-_Peer_Gynt_Suite_No._1,_Op._46_-_II._The_Death_of_Aase_(Musopen_Symphony).flac"},
  "wc-alciatore-satie": {"title":"Satie, Gymnopédie No. 1","author":"Robin Alciatore, piano (musopen.org)","licence":"Public domain","page":"https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg"},
};

// What every sound is made of.
// Layer: f file in audio/raw, a start (s), t length read (s), r speed and pitch, at position (s), g level (dB), d keep only so long (s),
// dec dries out the tail (time constant, s), on start at the first sample above this share of the peak (0.05 if not given, higher = straight at the hit), fi / fo fades (s), rev backwards, af ffmpeg filters. Group: db loudness of the loudest 100 ms, max length (s).
const FF = 'the-free-firearm-sound-library/x/Prepared SFX Library/';
const gun = (f, a, o) => ({ f: FF + f, a: a - 0.05, t: 1.2, ...o });
const MW = n => '100-cc0-metal-and-wood-sfx/x/' + n + '.ogg', C1 = n => '100-cc0-sfx/x/' + n + '.ogg', C2 = n => '100-cc0-sfx-2/x/sfx100v2_' + n + '.ogg';
const BF = n => '75-cc0-breaking-falling-hit-sfx/x/bfh1_' + n + '.ogg', MUD = n => '25-cc0-mud-sfx/x/mud_' + n + '.ogg', FW = n => '25-cc0-bang-firework-sfx/x/' + n + '.ogg';
const WI = n => '35-wooden-crackshitsdestructions/x/wood_impact/' + n + '.mp3.flac', WS = n => '68-workshop-sounds/x/workshop/workshop - ' + n + '.wav';
const WET = n => 'fleshy-bone-breaksnap-sfx/x/Wet Break ' + n + '.wav', DEEP = n => 'deep-bone-crackbreak-sfx/x/Deep Break ' + n + '.wav', SPL = n => '8-wet-squish-slurp-impacts/x/impsplat/impactsplat0' + n + '.mp3.flac';
const ZP = n => 'zombies-sound-pack/x/zombies/zombie-' + n + '.wav', YE = n => 'male-gruntyelling-sounds/x/yelling sounds/' + n + '.wav', CR = n => '80-cc0-creature-sfx/x/' + n + '.ogg', CS = n => '80-cc0-creture-sfx-2/x/' + n + '.ogg';
const VX = n => 'zombie-skeleton-monster-voice-effects/x/Voice Effects Zombie-Skeleton-Monster Human Male/' + n + '.wav', BZ = n => 'zombie-sound-effects-by-bendzer/x/Zombie Sound Effects/' + n + '.wav';
const SA = 'monster-snarls/monster-snarl-attack.ogg', S1 = 'monster-snarls/monster-snarls_0.ogg', S3 = 'monster-snarls/monsters-snarls-3_0.ogg', GH = 'hungry-ghoul/hungry-ghoul_0.ogg', MO = 'zombie-moans/darsycho__zombie-moans_0.ogg', PG = 'grunts-male-death-and-pain/death pain grunts.wav';
const TR = 'big-scary-troll-sounds/troll-roars_0.ogg', TS = 'big-scary-troll-sounds/scrapped-troll-sounds.ogg', TI = 'big-scary-troll-sounds/troll-idle-noises_0.ogg';
const EQ3 = 'equipment-clicks-iii/equipment_clicks3.wav', ZN = 'zombie-noises/zombie_noises_0.mp3', UD = n => 'undead-moans/x/undead-' + n + '.ogg', EP = n => 'zombie-moans-01-by-emopreben/x/ZombieMoans - Track ' + (n + 4) + ' - ZombieMoan' + n + '.wav';
const SIREN = 'wc-siren-handcrank/siren-handcrank.ogg', PAP = n => 'various-paper-sound-effects/x/WAV/Paper ' + n + '.wav', FEM = 'female-scream-1/female_scream_1.ogg', GIRL = 'girly-scream/wscream_2_0.wav', DAN = n => 'screaming/Scream ' + n + '.wav', FH = 'female-high-pitched-scream-sfx/screams_0.ogg';
const RAD = 'radio-noise-1/radio_noise_loop.wav', BIRD = 'ambient-bird-sounds/birds-isaiah658_0.ogg', LTH = n => 'footsteps-leather-cloth-armor/x/footsteps/step_' + n + '.ogg', GRV = n => 'footsteps-on-different-surfaces/x/footsteps/gravel/' + n + '.ogg';

const PI = 'Walther PPQ/X_39P.wav', PM = 'Walther PPQ/X_31P.wav', SH = 'Nova/O_21P.wav', SM = 'Nova/O_17P.wav', K12 = 'Model 12/K_22P.wav', PP = 'PPSh/P_30P.wav', AK = 'AK-47/C_28P.wav', SW = 'Carl Gustav M45/G_31P.wav', M3 = 'Marlin 336/I_17P.wav', M9 = 'Model 1894/L_17P.wav', TK = 'Tikka/W_24P.wav', MN = 'Mosin Nagant/M_26P.wav';
const pistol = (a, b, r) => [gun(PI, a, { r, dec: 0.16, d: 0.6 }), gun(PM, b, { r: r * 0.8, g: -7, dec: 0.12, d: 0.5, af: 'lowpass=f=900' }), { f: MW('metal_spring_02'), g: -30, at: 0.05, r: 1.3 }];
const shotgun = (f, a, b, r) => [gun(f, a, { r, dec: 0.24, d: 0.9 }), gun(SM, b, { r: r * 0.62, g: -4, dec: 0.2, d: 0.9, af: 'lowpass=f=700' }), { f: FW('cannon_04'), g: -12, r: 0.8, dec: 0.2 }];
const smg = (a, r) => [gun(PP, a, { r, dec: 0.07, d: 0.3 }), gun(SW, 0.30, { r: r * 0.9, g: -9, dec: 0.06, d: 0.25, af: 'lowpass=f=1200' }), { f: MW('metal_hit_03'), g: -22, r: 1.6, d: 0.08 }];
const rifle = (a, b, r) => [gun(AK, a, { r, dec: 0.15, d: 0.6 }), gun(TK, b, { r: 0.7 * r, g: -4, dec: 0.13, d: 0.6, af: 'lowpass=f=800' }), gun(MN, 1.12, { r: 1.1 * r, g: -10, dec: 0.08, d: 0.3, af: 'highpass=f=1800' })];
const far = (f, a, r) => [gun(f, a, { r, dec: 0.2, d: 0.8, af: 'lowpass=f=3800' })];
const turret = (a, r) => [gun(SW, a, { r: 0.82 * r, dec: 0.08, d: 0.32 }), gun(MN, 6.10, { r: 0.8 * r, g: -9, dec: 0.07, d: 0.3, af: 'lowpass=f=900' }), { f: MW('metal_hit_01'), g: -13, r: 1.1 * r, d: 0.14 }];
const snap = (n, m, h, g) => [{ f: DEEP(n), r: 1.15, on: 0.6, dec: 0.09 }, { f: WET(m), g: -4, r: 1.1, on: 0.6, dec: 0.08 }, { f: 'squish-sounds-effects/squish_0' + h + '.mp3', g: -7, on: 0.4, at: 0.015, dec: 0.1 }, { f: C1('hit_0' + g), g: -2, r: 0.8, dec: 0.08 }];
const hit = (thud, wet) => [{ dec: 0.05, on: 0.3, ...thud }, { dec: 0.07, on: 0.4, g: -2, at: 0.004, ...wet }];
const wreck = (f, a, t, o, b, [f2, a2, t2]) => [{ f, a, t, r: 0.68, ...o }, { f: f2, a: a2, t: t2, r: 0.46, g: -4, at: 0.05 }, { f: TR, a: b, t: 1.1, r: 0.5, g: -4, at: 0.1, af: 'lowpass=f=1400' }];
const step = (n, h) => [{ f: LTH('lth' + n), r: 0.9 }, { f: C2('footstep_wood_0' + h), g: -7, r: 0.8 }, { f: GRV(n === '33' ? 3 : +n), g: -10 }];

const SFX = {
  pistol: { db: -13.5, drive: 26, max: 0.5, k: 64, v: [pistol(1.40, 1.08, 1), pistol(6.44, 5.24, 1.02), pistol(10.66, 1.08, 0.98), pistol(1.40, 5.24, 0.96)] },
  shotgun: { db: -9, drive: 15, max: 0.95, k: 64, v: [shotgun(SH, 0.42, 0.68, 1), shotgun(SH, 3.46, 3.70, 1), shotgun(K12, 0.84, 0.68, 0.98), shotgun(K12, 7.44, 3.70, 1.02)] },
  smg: { db: -14.5, drive: 24, max: 0.28, k: 64, v: [smg(0.96, 1), smg(4.38, 1.02), smg(8.24, 0.98), smg(11.42, 1.01), smg(15.08, 0.99)] },
  rifle: { db: -11, drive: 13, max: 0.6, k: 64, v: [rifle(0.60, 0.74, 1), rifle(3.24, 5.36, 1.01), rifle(6.02, 0.74, 0.98), rifle(9.14, 5.36, 1)] },
  guardShot: { db: -16, drive: 18, max: 0.7, v: [far(M3, 0.60, 1), far(M3, 6.84, 1.03), far(M9, 0.58, 0.97), far(M9, 4.36, 1)] },
  turret: { db: -14, drive: 20, max: 0.3, k: 64, v: [turret(0.30, 1), turret(3.50, 1.03), turret(6.72, 0.97), turret(0.30, 1.05)] },
  dry: { db: -29, max: 0.2, v: [[{ f: EQ3, a: 0.85, t: 0.3, d: 0.12 }], [{ f: EQ3, a: 9.58, t: 0.3, d: 0.12 }]] },
  magOut: { db: -26, max: 0.5, v: [[{ f: 'handgun-reload-sound-effect/reload.wav', a: 0.05, t: 0.18 }, { f: EQ3, a: 7.18, t: 0.3, at: 0.05, g: -4 }], [{ f: 'gun-reload-sounds/assaultriflereload1_0.wav', a: 0.1, t: 0.45 }]] },
  magIn: { db: -24, max: 0.5, v: [[{ f: 'handgun-reload-sound-effect/reload.wav', a: 0.56, t: 0.3 }, { f: EQ3, a: 2.76, t: 0.3, at: 0.02, g: -6 }], [{ f: 'gun-reload-sounds/assaultriflereload1_0.wav', a: 1.0, t: 0.5 }]] },
  pump: { db: -22, max: 0.6, v: [[{ f: 'gun-reload-sounds/shotguncock_0.wav' }, { f: 'shotgun-reload-sound-effects/x/ShotgunSounds/Rack.mp3', a: 0.6, t: 0.5, g: -8, af: 'lowpass=f=7000' }], [{ f: 'shotgun-reload-sound-effects/x/ShotgunSounds/Shell in Chamber.mp3', a: 1.0, t: 0.45, r: 0.94, af: 'lowpass=f=8000' }, { f: 'gun-reload-sounds/shotguncock_0.wav', g: -5, r: 0.95 }]] },
  shove: { db: -20, max: 0.5, v: [[{ f: C2('air_03'), r: 0.7, g: -8, keep: 1 }, { f: BF('hit_07'), at: 0.09 }, { f: LTH('cloth1'), g: -8, at: 0.06 }], [{ f: C2('air_03'), r: 0.8, g: -8, keep: 1 }, { f: BF('hit_08'), at: 0.08, r: 0.9 }, { f: LTH('cloth3'), g: -8, at: 0.05 }], [{ f: C2('air_03'), r: 0.62, g: -8, keep: 1 }, { f: C2('hit_02'), at: 0.1, r: 0.9 }, { f: LTH('cloth4'), g: -8, at: 0.05 }]] },
  hitFlesh: { db: -18, max: 0.3, v: [hit({ f: C2('hit_01'), r: 0.85 }, { f: 'squish-sounds-effects/squishsplat_impact.mp3' }), hit({ f: BF('hit_06'), r: 0.95 }, { f: 'squish-sounds-effects/squish_04.mp3' }), hit({ f: BF('hit_12'), r: 0.8 }, { f: SPL(8), on: 0.8, r: 1.1 }), hit({ f: BF('hit_07'), r: 1.15 }, { f: SPL(6), dec: 0.06 }), hit({ f: C2('hit_01'), r: 1.05 }, { f: SPL(3), r: 1.15 }), hit({ f: BF('wood_hit_02'), r: 0.9 }, { f: 'squish-sounds-effects/squish_06.mp3', r: 0.9 })] },
  headshot: { db: -15, max: 0.45, v: [snap(1, 2, 4, 1), snap(6, 6, 2, 2), snap(9, 10, 6, 3), snap(10, 1, '1_0', 4)] },
  hitWood: { db: -21, max: 0.35, v: [[{ f: MW('wood_hit_01') }, { f: MW('wood_cracking_02'), g: -4 }], [{ f: MW('wood_hit_03') }, { f: MW('wood_cracking_04'), g: -5 }], [{ f: MW('wood_hit_04') }, { f: MW('wood_cracking_03'), g: -2 }], [{ f: MW('wood_hit_06') }, { f: MW('wood_cracking_01'), g: -2 }]] },
  hitMetal: { db: -21, max: 0.4, v: [[{ f: MW('metal_hit_02') }], [{ f: MW('metal_hit_04') }], [{ f: MW('metal_hit_05') }, { f: 'metal-impact-sounds/clink2.wav', g: -5 }], [{ f: C2('metal_hit_02') }, { f: 'metal-impact-sounds/thud3.wav', g: -4 }]] },
  hitGround: { db: -24, max: 0.35, v: [[{ f: C2('stones_01'), d: 0.2 }, { f: MUD('10'), g: -5 }], [{ f: C2('stones_02') }, { f: MUD('13'), g: -6 }], [{ f: C2('stones_03') }, { f: MUD('24'), g: -4 }]] },
  growl: { db: -20, max: 1.8, v: [[{ f: ZP(16), r: 0.95 }], [{ f: GH, a: 5.5, t: 1.6 }], [{ f: ZP(18) }, { f: UD(1), g: -8, r: 0.8 }], [{ f: SA, a: 5.15, t: 0.9, r: 0.8 }], [{ f: 'zomby-sfx-pack/03_zombey.mp3', r: 0.95 }], [{ f: EP(2), r: 1.1 }]] },
  attack: { db: -16.5, max: 1.1, v: [[{ f: SA, a: 3.38, t: 0.85, r: 1.1 }], [{ f: SA, a: 8.75, t: 0.85, r: 1.05 }], [{ f: ZP(8), r: 1.1 }], [{ f: SA, a: 10.7, t: 1.1, r: 1.15 }], [{ f: YE('3yell8'), r: 0.86 }, { f: ZP(12), g: -6 }], [{ f: GH, a: 24.9, t: 0.95, r: 1.12 }]] },
  die: { db: -18.5, max: 1.2, v: [[{ f: PG, a: 0.5, t: 1.3, r: 0.88 }], [{ f: PG, a: 27.6, t: 0.8, r: 0.85 }, { f: MUD('08'), g: -14, at: 0.35 }], [{ f: PG, a: 36.0, t: 1.15, r: 0.86 }], [{ f: PG, a: 31.55, t: 0.95, r: 0.84 }], [{ f: ZP(10), r: 0.85 }], [{ f: PG, a: 47.45, t: 1.2, r: 0.82 }]] },
  crierScream: { db: -10, max: 3.4, fo: 0.5, k: 64, v: [
    [{ f: DAN(1), a: 4.55, t: 4, r: 0.96, fi: 0.03 }, { f: FEM, a: 0.6, t: 0.9, r: 0.5, g: -7, at: 0.1 }, { f: DAN(5), r: 0.8, g: -6, at: 0.7, fi: 0.2 }],
    [{ f: DAN(2), a: 4.55, t: 4, r: 1.08, fi: 0.03 }, { f: FEM, a: 0.6, t: 0.9, r: 0.45, g: -6, at: 0.2 }, { f: GIRL, r: 0.55, g: -8, at: 0.9, fi: 0.1 }],
    [{ f: DAN(5), r: 0.72, fi: 0.03 }, { f: DAN(1), a: 0.02, t: 3.2, r: 0.92, g: -4, at: 0.4, fi: 0.2 }, { f: FEM, a: 0.6, t: 0.9, r: 0.55, g: -7, at: 0.9 }]] },
  vaulterScreech: { db: -14, max: 1.3, v: [[{ f: FH, a: 0.02, t: 0.7, r: 0.6, af: 'highpass=f=300' }, { f: SA, a: 14.2, t: 1.2, r: 1.5, g: -3 }], [{ f: GIRL, r: 0.85 }, { f: SA, a: 16.5, t: 1, r: 1.45, g: -3 }], [{ f: FH, a: 3.4, t: 0.7, r: 0.55, af: 'highpass=f=300' }, { f: ZN, a: 3.2, t: 1.6, r: 1.5, g: -3 }]] },
  vaulterLand: { db: -17, max: 0.6, v: [[{ f: BF('hit_02'), r: 1.1 }, { f: MUD('03'), g: -5 }, { f: C2('stones_02'), g: -9, at: 0.03 }], [{ f: BF('hit_07'), r: 0.85 }, { f: MUD('14'), g: -4 }, { f: C2('stones_03'), g: -9, at: 0.03 }]] },
  // far away: dull, with the echo of the houses
  dog: { db: -27, max: 3, fo: 0.6, af: 'highpass=f=250,lowpass=f=1500,aecho=0.8:0.7:170|390:0.32|0.18,lowpass=f=1900', v: [[{ f: CR('barking_01'), r: 0.86 }, { f: CR('barking_01'), r: 0.84, at: 0.62, g: -2 }, { f: CR('barking_01'), r: 0.88, at: 1.5, g: -1 }], [{ f: CR('barking_02'), r: 0.72 }, { f: CR('barking_02'), r: 0.7, at: 0.55, g: -1 }], [{ f: CR('barking_01'), r: 0.82 }, { f: CR('barking_02'), r: 0.7, at: 0.8, g: -3 }, { f: CR('barking_01'), r: 0.84, at: 1.25, g: -2 }, { f: CR('barking_01'), r: 0.8, at: 1.75, g: -4 }]] },
  gasserGurgle: { db: -20, max: 1.9, v: [[{ f: CR('burble_01'), r: 0.62 }, { f: MUD('19'), r: 0.7, g: -5, at: 0.2 }], [{ f: BZ('Zombie Normal Burp'), r: 0.7 }, { f: CR('burble_02'), r: 0.6, g: -4, at: 0.1 }], [{ f: CR('burp_02'), r: 0.6 }, { f: CS('slime_08'), r: 0.55, g: -5, at: 0.25 }, { f: MUD('18'), r: 0.6, g: -6, at: 0.6 }]] },
  gasserBurst: { db: -11, max: 1.9, fo: 0.4, v: [[{ f: SPL(5), r: 0.75 }, { f: WET(1), r: 0.7, g: -3 }, { f: FW('cannon_01'), r: 0.6, g: -5, dec: 0.3 }, { f: C2('air_01'), g: -9, at: 0.08 }], [{ f: SPL(3), r: 0.7 }, { f: MUD('04'), r: 0.65, g: -2, at: 0.03 }, { f: FW('bang_03'), r: 0.65, g: -4, dec: 0.3 }, { f: C2('air_01'), g: -9, at: 0.08, r: 0.9 }]] },
  wreckerRoar: { db: -10.5, max: 2.6, fo: 0.4, k: 64, v: [wreck(S1, 9.7, 2.6, {}, 1.8, [S3, 12.16, 1.3]), wreck(S3, 2.9, 1.3, {}, 0.02, [S1, 4.98, 1.3]), wreck(TS, 1.6, 2.0, { r: 0.8 }, 3.55, [SA, 10.7, 1.1])] },
  wreckerStep: { db: -17, max: 0.7, v: [[{ f: BF('hit_02'), r: 0.7 }, { f: MUD('03'), r: 0.7, g: -6 }, { f: C2('stones_01'), r: 0.7, g: -12, d: 0.25 }], [{ f: C2('wood_hit_01'), r: 0.5 }, { f: MUD('05'), r: 0.7, g: -6 }, { f: C2('stones_02'), r: 0.7, g: -12 }], [{ f: MW('wood_hit_09'), r: 0.45 }, { f: MUD('12'), r: 0.7, g: -6 }, { f: C2('stones_03'), r: 0.7, g: -12 }]] },
  wreckerSmash: { db: -10.5, max: 1.7, fo: 0.4, k: 64, v: [
    [{ f: BF('hit_02'), r: 0.5 }, { f: WI('impactwood11'), r: 0.7, dec: 0.28, g: -2 }, { f: WI('crack04'), on: 0.5, r: 0.85, dec: 0.4, g: -4, at: 0.03 }, { f: MW('metal_sheet_03'), r: 0.6, g: -8, at: 0.03 }],
    [{ f: C2('wood_hit_01'), r: 0.45 }, { f: WI('impactwood08'), r: 0.72, dec: 0.28, g: -2 }, { f: WI('crack06'), on: 0.5, r: 0.85, dec: 0.4, g: -4, at: 0.03 }, { f: MW('metal_sheet_06'), r: 0.6, g: -8, at: 0.03 }],
    [{ f: BF('hit_07'), r: 0.5 }, { f: WI('impactwood12'), r: 0.7, dec: 0.3, g: -2 }, { f: WI('crack03'), on: 0.5, r: 0.85, dec: 0.45, g: -4, at: 0.03 }, { f: MW('metal_falling_01'), r: 0.7, g: -9, at: 0.05 }]] },
  wallHit: { db: -18, max: 0.55, v: [[{ f: WS('wood hammering'), a: 0.6, t: 0.3 }, { f: MW('wood_misc_03'), g: -5 }], [{ f: WI('impactwood14'), on: 0.4 }, { f: MW('wood_hit_08'), g: -4 }], [{ f: WI('impactwood07'), on: 0.5, dec: 0.15 }, { f: MW('wood_misc_04'), g: -5 }], [{ f: MW('wood_slam_01') }, { f: WS('wood on wood 2'), a: 0.66, t: 0.3, g: -2 }], [{ f: WI('impactwood11'), dec: 0.14 }, { f: C2('door_03'), g: -4 }]] },
  steelHit: { db: -18, max: 0.65, v: [[{ f: MW('metal_sheet_03'), r: 0.85 }, { f: MW('metal_slam_01'), g: -3 }], [{ f: MW('metal_sheet_06'), r: 0.8 }, { f: BF('hit_07'), g: -3 }], [{ f: MW('metal_sheet_05'), r: 0.8 }, { f: C2('metal_hit_01'), g: -4 }], [{ f: MW('metal_sheet_02'), r: 0.8 }, { f: MW('metal_slam_01'), g: -2, r: 0.85 }]] },
  wallBreak: { db: -9.5, max: 2.4, fo: 0.5, k: 64, v: [
    [{ f: BF('hit_02'), r: 0.65 }, { f: WI('crack01'), on: 0.5, dec: 0.5, g: -1 }, { f: MW('wood_breaking_01'), r: 0.8, g: -2, at: 0.03 }, { f: WI('impactwood08'), r: 0.9, dec: 0.35, g: -3 }, { f: MW('wood_falling_05'), g: -5, at: 0.6 }, { f: 'wooden-debris/Moving Wood.wav', a: 1.9, t: 1.2, g: -10, at: 1.1 }],
    [{ f: BF('hit_07'), r: 0.6 }, { f: WI('crack02'), a: 0.55, t: 1.5, dec: 0.45, g: -1, at: 0.02 }, { f: MW('wood_breaking_02'), r: 0.75, g: -2, at: 0.05 }, { f: WI('impactwood10'), r: 0.9, dec: 0.38, g: -3 }, { f: MW('wood_falling_01'), g: -5, at: 0.65 }, { f: MW('wood_falling_06'), g: -9, at: 1.2 }],
    [{ f: C2('wood_hit_02'), r: 0.6 }, { f: WI('crack05'), on: 0.5, dec: 0.5, g: -1 }, { f: BF('wood_breaking_03'), r: 0.7, g: -2, at: 0.04 }, { f: WI('impactwood12'), r: 0.85, dec: 0.38, g: -3 }, { f: MW('wood_falling_02'), g: -5, at: 0.7 }, { f: 'wooden-debris/Moving Wood.wav', a: 1.9, t: 1.2, g: -10, at: 1.0, r: 0.9 }]] },
  explosion: { db: -7.5, drive: 9, max: 2.8, fo: 0.9, k: 64, v: [[gun(TK, 0.74, { r: 0.42, t: 1.3 }), { f: FW('cannon_02'), r: 0.55, g: -2 }, { f: C2('thunder_01'), a: 0.75, t: 2.4, g: -7, at: 0.08 }, { f: BF('falling_04'), g: -17, at: 0.9 }], [gun(MN, 6.10, { r: 0.45, t: 1.3 }), { f: FW('cannon_01'), r: 0.5, g: -2 }, { f: C2('thunder_01'), a: 0.85, t: 2.4, g: -7, at: 0.06, r: 0.92 }, { f: BF('falling_01'), g: -17, at: 0.8 }], [gun(SM, 3.70, { r: 0.4, t: 1.4 }), { f: FW('fw_06'), r: 0.5, g: -2 }, { f: C2('thunder_01'), a: 0.8, t: 2.4, g: -6, at: 0.1, r: 0.85 }, { f: BF('falling_05'), g: -17, at: 1.0 }]] },
  glass: { db: -20, max: 1.1, v: [[{ f: BF('glass_breaking_01') }], [{ f: 'glass-break/glass_breaking.wav', a: 0.1, t: 0.85 }], [{ f: BF('glass_breaking_04') }, { f: BF('glass_falling_02'), g: -8, at: 0.25 }]] },
  fireStart: { db: -17, max: 1.6, fo: 0.4, v: [[{ f: 'flare-ignition/ignition.flac', r: 0.7 }, { f: C2('air_01'), r: 0.55, g: -5, af: 'lowpass=f=1200' }], [{ f: 'flare-ignition/ignition.flac', r: 0.58 }, { f: C2('air_02'), r: 0.45, g: -4, af: 'lowpass=f=1200' }]] },
  clockRing: { db: -17, max: 5.5, fo: 0.3, k: 56, v: [[{ f: 'wc-alarmclock-kaiser/alarmclock-kaiser.ogg', a: 1.6, t: 5.6 }], [{ f: 'wc-alarmclock-celje/alarmclock-celje.ogg', a: 19, t: 5.6 }]] },   // as long as the clock bomb lies there (5 s)
  hurt: { db: -18, max: 0.7, v: [[{ f: YE('3grunt3'), on: 0.35, fi: 0.01 }], [{ f: YE('3grunt4') }], [{ f: YE('3grunt5') }], [{ f: YE('3grunt2'), on: 0.4, d: 0.45, fi: 0.01 }]] },
  down: { db: -17, max: 1.4, v: [[{ f: BF('hit_02') }, { f: LTH('cloth2'), g: -7, at: 0.05 }, { f: YE('3grunt1'), r: 0.9, g: -4, at: 0.02 }, { f: C2('stones_02'), g: -13, at: 0.06 }]] },
  heal: { db: -27, max: 1.5, v: [[{ f: PAP('Ripped - 1'), r: 0.75 }, { f: LTH('cloth3'), at: 0.55, g: -2 }, { f: LTH('cloth1'), at: 0.95, g: -3 }], [{ f: PAP('Ripped - 1'), r: 0.65 }, { f: LTH('cloth4'), at: 0.6, g: -2 }, { f: LTH('cloth2'), at: 1.0, g: -3 }]] },
  step: { db: -31, max: 0.35, v: [step('1', 1), step('2', 2), step('33', 3), step('4', 4), step('2', 3), step('1', 4)] },
  stepMud: { db: -30, max: 0.4, v: [[{ f: MUD('06') }], [{ f: MUD('10') }], [{ f: MUD('13') }], [{ f: MUD('25') }], [{ f: MUD('08') }]] },
  jump: { db: -29, max: 0.35, v: [[{ f: LTH('cloth1') }, { f: LTH('lth1'), g: -5 }], [{ f: LTH('cloth4') }, { f: LTH('lth4'), g: -5 }]] },
  land: { db: -24, max: 0.45, v: [[{ f: C2('footstep_wood_01'), r: 0.75 }, { f: LTH('lth2'), g: -5 }, { f: GRV(0), g: -8 }], [{ f: C2('footstep_wood_02'), r: 0.75 }, { f: LTH('lth33'), g: -5 }, { f: GRV(4), g: -8 }]] },
  // one hand on one crank: the pitch climbs to 307 Hz, and the second piece begins where the same siren, running down, passes 307 Hz again
  siren: { db: -12, max: 6.7, fo: 2.2, k: 64, v: [[{ f: SIREN, a: 3, t: 4.2, r: 1.2, fo: 0.3, fi: 0.02, keep: 1 }, { f: SIREN, a: 54.65, t: 4.3, r: 1.2, at: 3.2, fi: 0.3, fo: 1.5, keep: 1 }]] },
  generatorStop: { db: -17, max: 5, fo: 1.5, v: [[{ f: 'wc-andoria-diesel/andoria-diesel.ogg', a: 98, t: 15, af: 'atempo=2,atempo=1.25,lowpass=f=5000' }]] },
  click: { db: -30, max: 0.15, v: [[{ f: C1('wooden_01'), d: 0.12 }, { f: C2('switch_01'), g: -5 }], [{ f: C1('wooden_02'), d: 0.12 }, { f: C2('switch_02'), g: -5 }], [{ f: C1('switch_01') }, { f: C1('wooden_01'), g: -4, r: 1.12, d: 0.1 }]] },
  paper: { db: -31, max: 0.7, v: [[{ f: PAP('Sound - 1') }], [{ f: PAP('Sound - 2') }], [{ f: PAP('Sound - 3') }], [{ f: C1('paper_01') }]] },
  stamp: { db: -21, max: 0.45, v: [[{ f: MW('wood_hammer_02'), r: 0.95 }, { f: PAP('Crushed - 2'), g: -15, d: 0.2 }, { f: MW('wood_misc_08'), g: -12, at: 0.13 }], [{ f: MW('wood_hit_07'), r: 0.85 }, { f: PAP('Crushed - 2'), g: -15, d: 0.2 }, { f: MW('wood_misc_08'), g: -12, at: 0.14, r: 0.95 }], [{ f: MW('wood_hit_09'), r: 1 }, { f: PAP('Sound - 2'), g: -14, d: 0.2 }, { f: MW('wood_misc_08'), g: -11, at: 0.12, r: 1.05 }]] },
  deny: { db: -26, max: 0.4, v: [[{ f: MW('wood_hammer_01'), r: 0.75, d: 0.12 }, { f: MW('wood_hammer_01'), r: 0.68, at: 0.13, d: 0.16 }], [{ f: MW('wood_misc_07'), r: 0.72, d: 0.12 }, { f: MW('wood_misc_07'), r: 0.65, at: 0.13, d: 0.16 }]] },
  hammer: { db: -23, max: 0.3, v: [[{ f: WS('wood hammering'), a: 1.02, t: 0.28 }, { f: MW('hammer_04'), g: -7 }], [{ f: WS('wood hammering'), a: 4.84, t: 0.28 }, { f: MW('hammer_02'), g: -7 }], [{ f: WS('wood hammering'), a: 6.52, t: 0.28 }, { f: MW('hammer_03'), g: -7 }], [{ f: WS('wood hammering'), a: 7.38, t: 0.28 }, { f: MW('hammer_04'), g: -8, r: 0.95 }]] },
  place: { db: -22, max: 0.6, v: [[{ f: MW('wood_close_02') }, { f: MW('wood_falling_04'), g: -8, at: 0.04 }], [{ f: MW('wood_slam_04') }, { f: MW('wood_falling_03'), g: -9, at: 0.04 }], [{ f: C1('wooded_box_open') }, { f: MW('wood_slam_02'), g: -5 }]] },
  coins: { db: -26, max: 0.9, v: [[{ f: WS('rummaging through nails'), a: 2.6, t: 0.75 }, { f: MW('keys_01'), g: -10 }], [{ f: WS('rummaging through nails'), a: 6.65, t: 0.7 }, { f: MW('tools_11'), g: -9 }], [{ f: WS('rummaging through nails'), a: 5.68, t: 0.6 }, { f: C2('items_02'), g: -8 }]] },
  radio: { db: -27, max: 0.6, fo: 0.02, af: 'highpass=f=450,lowpass=f=3200', v: [[{ f: C2('switch_01') }, { f: RAD, a: 3, t: 0.4, g: -6, at: 0.02, keep: 1 }, { f: C2('switch_02'), at: 0.42, g: -3 }], [{ f: C2('switch_02') }, { f: RAD, a: 21, t: 0.28, g: -6, at: 0.02, keep: 1 }, { f: C2('switch_01'), at: 0.3, g: -3 }], [{ f: C1('switch_02') }, { f: RAD, a: 40, t: 0.5, g: -7, at: 0.02, keep: 1 }, { f: C2('switch_01'), at: 0.52, g: -3 }]] },
  morning: { db: -19, max: 4.2, fo: 1.2, v: [[{ f: C1('bell_03'), r: 0.6 }, { f: BIRD, a: 3.6, t: 1.3, g: -13, at: 0.9 }, { f: BIRD, a: 11.4, t: 0.5, g: -14, at: 2.3 }, { f: C1('bell_03'), r: 0.6, g: -5, at: 1.6 }]] },
};

const Y = (n, o) => ({ f: YE(n), ...o }), Z = [1, 2, 4, 8, 10, 12, 14, 16, 17, 18, 19, 20, 21, 22, 23].map(n => ({ f: ZP(n) }));
const VOICES = [...Z, ...[[0.18, 3.1], [4.98, 2.9], [9.76, 2.5]].map(([a, t]) => ({ f: S1, a, t })), ...[[0.36, 0.95], [2.94, 2], [6.24, 1.3], [12.16, 2.6]].map(([a, t]) => ({ f: S3, a, t })),
  ...[[0.14, 1.6], [3.22, 1.1], [5.56, 2], [8.5, 1.1], [11.98, 2], [18.4, 2.1], [26.56, 0.95]].map(([a, t]) => ({ f: GH, a, t })), ...[[0.38, 2.1], [3.72, 2.1], [6.74, 1.9]].map(([a, t]) => ({ f: MO, a, t })),
  ...[1, 2, 3].map(n => ({ f: UD(n) })), ...[1, 2, 3].map(n => ({ f: EP(n) })), ...[1, 2, 3, 6].map(n => ({ f: 'zomby-sfx-pack/0' + n + '_zombey.mp3' })),
  Y('1yell3', { r: 0.8, g: -5 }), Y('2yell2', { r: 0.75, g: -5 }), Y('3yell6', { r: 0.78, g: -5 }), Y('3yell13', { r: 0.72, g: -5 }), Y('yell1', { r: 0.7, g: -5 }), Y('yell5', { r: 0.76, g: -5 }), { f: DAN(3), r: 0.8, g: -7 }];
const CROWDS = {
  crowdNear: { sec: 18, seed: 7, count: 125, slow: 0.78, fast: 1.15, depth: 16, db: -20, voices: VOICES, af: 'highpass=f=90' },
  crowdFar: { sec: 24, seed: 11, count: 105, slow: 0.65, fast: 0.98, depth: 20, db: -23, voices: VOICES, af: 'highpass=f=80,lowpass=f=1300,aecho=0.8:0.6:110|230:0.25|0.15,lowpass=f=1700', k: 40 },
};
const LOOPS = {
  fire: { sec: 14, db: -24, l: [{ f: 'fireplace-sound-loop/fire.wav', a: 2, t: 16, af: 'highpass=f=70' }],
    over: { seed: 5, fi: 0.002, count: 34, slow: 0.8, fast: 1.25, depth: 14, g: 1, voices: [[0.2, 0.18], [0.42, 0.2], [0.78, 0.2], [1.1, 0.2], [1.59, 0.25], [2, 0.15], [2.25, 0.25]].map(([a, t]) => ({ f: 'fire-crackling/fire-1.wav', a, t, af: 'highpass=f=350' })) } },   // single crackles, never in the same order
  wind: { sec: 24, db: -27, k: 40, l: [{ f: 'storm-arwen-2022/storm_arwen_2022.flac', a: 40, t: 28, xf: 3, af: 'highpass=f=110,lowpass=f=4000' }] },
  heartbeat: { sec: 4, db: -20, k: 40, l: [{ f: 'wc-heart/heart.ogg', a: 1.85, t: 5.4, r: 1.2375, xf: 0.1, af: 'highpass=f=35,lowpass=f=700,equalizer=f=75:t=q:w=1:g=5' }] },
  generator: { sec: 10, db: -21, l: [{ f: 'wc-andoria-diesel/andoria-diesel.ogg', a: 30, t: 13, xf: 1.5 }] },
  birds: { sec: 28, db: -27, l: [{ f: BIRD, a: 0.3, t: 30, xf: 2, af: 'highpass=f=900' }, { f: 'amb-morning-sounds-perfect-loop/amb_morning_0.ogg', a: 5, t: 31, xf: 2.5, g: -8, af: 'highpass=f=200,lowpass=f=6000' }] },
  gas: { sec: 12, db: -24, l: [], over: { seed: 3, count: 11, slow: 0.45, fast: 0.65, depth: 4, g: 0, fade: 0.9, voices: [{ f: C2('air_01') }, { f: C2('air_01'), a: 0.5, r: 1.2 }, { f: C2('air_02'), r: 0.8 }] },
    under: { seed: 9, count: 15, slow: 0.55, fast: 0.95, depth: 10, g: -9, voices: ['04', '05', '08', '12', '18', '19'].map(n => ({ f: MUD(n) })) } },
};
// real performances: f file, a start, t length, lufs loudness
const MUSIC = {
  menu: { f: 'wc-skidmore-castle/skidmore-castle.ogg', a: 0, t: 77, lufs: -21, fi: 0.3, fo: 3, af: 'afftdn=nr=6:nf=-55' },
  day: { f: 'wc-alciatore-satie/alciatore-satie.ogg', a: 2.15, t: 88.2, lufs: -20, fi: 0.03, fo: 1, k: 64, af: 'acompressor=threshold=-34dB:ratio=1.8:attack=60:release=1200' },
  dusk: { f: 'wc-skidmore-catacombs/skidmore-catacombs.ogg', a: 0, t: 80, lufs: -21, fi: 0.3, fo: 3, af: 'afftdn=nr=6:nf=-55,acompressor=threshold=-38dB:ratio=2.5:attack=80:release=1500' },
  quiet: { f: 'wc-skidmore-mortuis/skidmore-mortuis.ogg', a: 32.8, t: 76, lufs: -26, fi: 1, fo: 6, k: 64, af: 'afftdn=nr=8:nf=-60' },
  tension: { f: 'wc-skidmore-mars/skidmore-mars.ogg', a: 2.8, t: 58.2, lufs: -21, fi: 0.3, fo: 3, af: "volume='if(lt(t,3.8),2.4,if(lt(t,5.2),2.4-(t-3.8),1))':eval=frame,acompressor=threshold=-40dB:ratio=2.8:attack=120:release=1500" },
  horde: { f: 'wc-skidmore-babayaga/skidmore-babayaga.ogg', a: 0.6, t: 69.4, lufs: -16.5, fi: 0.03, fo: 1.5, k: 80, af: 'acompressor=threshold=-34dB:ratio=2.4:attack=90:release=1100' },
  wrecker: { f: 'wc-skidmore-bydlo/skidmore-bydlo.ogg', a: 50, t: 62, lufs: -17, fi: 0.4, fo: 5, af: 'acompressor=threshold=-32dB:ratio=2.5:attack=80:release=900' },
  dawn: { f: 'wc-usaf-goinhome/usaf-goinhome.mp3', a: 0, t: 75.6, lufs: -20, fi: 0.3, fo: 3 },
  lost: { f: 'wc-musopen-aase/musopen-aase.flac', a: 0, t: 66.8, lufs: -21, fi: 0.3, fo: 2.5, af: 'acompressor=threshold=-38dB:ratio=2:attack=150:release=1800' },
};

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'audio');
const RAW = path.join(ROOT, 'raw'), OUT = path.join(ROOT, 'out');
const SR = 48000;
const only = process.argv[2] || '';
fs.mkdirSync(OUT, { recursive: true });

function ff(args, input) {
  return new Promise((ok, bad) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    const parts = []; let err = '';
    p.stdout.on('data', d => parts.push(d)); p.stderr.on('data', d => { err += d; });
    p.on('error', bad);
    p.on('close', c => c ? bad(new Error('ffmpeg ' + args.join(' ') + '\n' + err)) : ok(Buffer.concat(parts)));
    p.stdin.on('error', () => {}); p.stdin.end(input);
  });
}
const floats = b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
const db = x => 20 * Math.log10(Math.max(x, 1e-7)), lin = d => 10 ** (d / 20);

// one layer: f file, a start s, t length s, r speed and pitch together, af more ffmpeg filters
async function layer(l, ch = 1) {
  const file = path.join(RAW, l.f);
  if (!fs.existsSync(file)) throw new Error('missing ' + l.f);
  const af = ['aformat=sample_fmts=flt:channel_layouts=' + (ch === 1 ? 'mono' : 'stereo'), 'aresample=' + SR];
  if (l.r && l.r !== 1) af.push('asetrate=' + Math.round(SR * l.r), 'aresample=' + SR);
  if (l.rev) af.push('areverse');
  if (l.af) af.push(l.af);
  const x = floats(await ff([...(l.a ? ['-ss', String(l.a)] : []), ...(l.t ? ['-t', String(l.t)] : []), '-i', file, '-af', af.join(','), '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-']));
  if (!x.length) throw new Error('empty layer ' + l.f + ' at ' + l.a);
  return x;
}
const peak = x => { let p = 0; for (const v of x) { const a = Math.abs(v); if (a > p) p = a; } return p; };
function fades(x, fi, fo) {
  const n = x.length, a = Math.min(n, Math.round(fi * SR)), b = Math.min(n, Math.round(fo * SR));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) { const k = i / b; x[n - 1 - i] *= k * k * (3 - 2 * k); }
  return x;
}
// first sample that is clearly part of the sound
function onset(x, rel = 0.05) { const t = peak(x) * rel; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > t) return i; return 0; }
// loudest 100 ms, with the deep part (which small speakers cannot play and ears hardly hear) counted less
function loud(x) {
  const w = SR / 10 | 0, k = 1 - Math.exp(-2 * Math.PI * 140 / SR); let lp = 0, s = 0, m = 0; const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { lp += k * (x[i] - lp); y[i] = x[i] - 0.75 * lp; }
  for (let i = 0; i < y.length; i++) { s += y[i] * y[i]; if (i >= w) s -= y[i - w] * y[i - w]; if (s > m) m = s; }
  return Math.sqrt(m / w);
}
// look-ahead limiter, so that nothing is ever cut flat
function limit(x, ceil = 0.84, ch = 1) {
  const n = x.length / ch | 0, la = SR * 0.0015 | 0, g = new Float32Array(n + la + 1).fill(1);
  for (let i = 0; i < n; i++) { let a = 0; for (let c = 0; c < ch; c++) a = Math.max(a, Math.abs(x[i * ch + c])); if (a > ceil) { const need = ceil / a; for (let k = 0; k <= la && i - k >= 0; k++) g[i - k] = Math.min(g[i - k], need); } }
  const rel = 1 - Math.exp(-1 / (SR * 0.04)), att = 1 - Math.exp(-1 / (SR * 0.0003)); let c0 = 1;
  for (let i = 0; i < n; i++) { c0 += (g[i] - c0) * (g[i] < c0 ? att : rel); for (let c = 0; c < ch; c++) { let v = x[i * ch + c] * c0; if (v > 0.98) v = 0.98; if (v < -0.98) v = -0.98; x[i * ch + c] = v; } }
  return x;
}
async function encode(x, name, kbit, ch = 1) {
  const f = path.join(OUT, name + '.ogg');
  await ff(['-f', 'f32le', '-ar', String(SR), '-ac', String(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', kbit + 'k', '-vbr', 'on', '-application', 'audio', '-f', 'ogg', f], Buffer.from(x.buffer, x.byteOffset, x.byteLength));
  return fs.statSync(f).size;
}

// effects: layers are put on top of each other. at = when it starts (s), g = level in dB after each layer was brought to the same peak
async function effect(name, v, group) {
  const parts = [];
  for (const l of v.l) {
    let x = await layer(l);
    if (!l.keep) x = x.subarray(Math.max(0, onset(x, l.on) - 24));                     // each layer starts with its own attack
    if (l.d) x = x.subarray(0, Math.min(x.length, Math.round(l.d * SR)));
    x = Float32Array.from(x); fades(x, l.fi || 0.0004, l.fo ?? Math.min(0.12, x.length / SR * 0.4));
    if (l.dec) for (let i = 0; i < x.length; i++) x[i] *= Math.exp(-i / SR / l.dec);   // dries out a long tail
    const p = peak(x) || 1, g = lin(l.g || 0) / p; for (let i = 0; i < x.length; i++) x[i] *= g;
    parts.push([Math.round((l.at || 0) * SR), x]);
  }
  const n = Math.max(...parts.map(([o, x]) => o + x.length)); let m = new Float32Array(n);
  for (const [o, x] of parts) for (let i = 0; i < x.length; i++) m[o + i] += x[i];
  if (v.af || group.af) { const b = await ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-af', [v.af, group.af].filter(Boolean).join(','), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], Buffer.from(m.buffer)); m = floats(b); }
  // cut the silence at both ends
  const pk = peak(m); let a = Math.max(0, onset(m, 0.07) - 24), b = m.length;
  while (b > a + 480 && Math.abs(m[b - 1]) < pk * 0.0025) b--;
  m = Float32Array.from(m.subarray(a, Math.min(b, a + Math.round((group.max || 9) * SR))));
  fades(m, 0.0005, group.fo ?? Math.min(0.05, m.length / SR * 0.3));
  if (group.drive) { const q = peak(m), k = lin(group.drive); for (let i = 0; i < m.length; i++) m[i] = Math.tanh(m[i] / q * k); fades(m, 0.0005, 0.05); }   // like tape pushed hard: the shot gets a body, not only a tip
  const g = lin(group.db) / loud(m); for (let i = 0; i < m.length; i++) m[i] *= g;
  return encode(limit(m, group.drive ? 0.7 : 0.8), name, group.k || 56);
}

// loops. The file holds 0.1 s of the end, then the loop, then 0.1 s of the start. The game jumps inside the borders, so no codec edge is ever heard.
const PAD = SR / 10 | 0;
function bordered(x) { const n = x.length, y = new Float32Array(n + 2 * PAD); for (let i = 0; i < y.length; i++) y[i] = x[(i - PAD + n * 2) % n]; return y; }
function level(x, d) { let s = 0; for (const v of x) s += v * v; const g = lin(d) / Math.sqrt(s / x.length); for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
async function loopFx(x, af) {   // filters with a tail go round the loop as well: play it twice, keep the second time
  if (!af) return x; const two = new Float32Array(x.length * 2); two.set(x); two.set(x, x.length);
  const y = floats(await ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-af', af, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], Buffer.from(two.buffer)));
  return Float32Array.from(y.subarray(x.length, x.length * 2));
}
async function plainLoop(c) {   // cut, then blend the part after the end into the beginning
  const n = c.sec * SR, m = new Float32Array(n);
  for (const l of c.l) {
    const xf = Math.round((l.xf || 1.5) * SR); let x = await layer(l); if (x.length < n + xf) {   // too short: lay it end to end with blends first
      const base = x, bx = Math.min(xf, base.length / 4 | 0), st = base.length - bx, y = new Float32Array(n + xf + base.length);
      for (let o = 0; o < n + xf; o += st) for (let i = 0; i < base.length; i++) { const w = i < bx ? Math.sin(i / bx * Math.PI / 2) : i >= st ? Math.cos((i - st) / bx * Math.PI / 2) : 1; if (o + i < y.length) y[o + i] += base[i] * (o === 0 && i < bx ? 1 : w); }
      x = y;
    }
    const y = new Float32Array(n); for (let i = 0; i < n; i++) { if (i < xf) { const k = i / xf * Math.PI / 2; y[i] = x[i] * Math.sin(k) + x[n + i] * Math.cos(k); } else y[i] = x[i]; }
    level(y, l.g || 0); for (let i = 0; i < n; i++) m[i] += y[i];
  }
  for (const o of [c.over, c.under]) if (o) { const y = level(await crowd({ ...o, sec: c.sec }), o.g); for (let i = 0; i < n; i++) m[i] += y[i]; }   // single sounds strewn over the loop
  return m;
}
// a crowd: many single voices put on a ring, each with its own time, pitch and distance
async function crowd(c) {
  let s = c.seed; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const n = c.sec * SR, m = new Float32Array(n), bank = [];
  for (const v of c.voices) { const x = await layer(v); const o = onset(x, 0.04); const y = Float32Array.from(x.subarray(o)); fades(y, c.fade || c.fi || 0.02, c.fade || Math.min(0.25, y.length / SR * 0.3)); const g = lin(v.g || 0) / loud(y); bank.push(y.map(q => q * g)); }
  const order = []; for (let i = 0; i < c.count; i++) { if (i % bank.length === 0) { order.push(...bank.map((_, k) => k).sort(() => rnd() - 0.5)); } }
  for (let i = 0; i < c.count; i++) {
    const x = bank[order[i]], r = c.slow + rnd() * (c.fast - c.slow), at = Math.floor(((i + rnd()) / c.count) * n), far = lin(-rnd() * c.depth), len = Math.floor(x.length / r) - 1;
    for (let k = 0; k < len; k++) { const p = k * r, j = p | 0, f = p - j; m[(at + k) % n] += (x[j] * (1 - f) + (x[j + 1] || 0) * f) * far; }
  }
  return m;
}

const jobs = [];
for (const [name, g] of Object.entries(SFX)) g.v.forEach((v, i) => jobs.push([name + '_' + (i + 1), () => effect(name + '_' + (i + 1), Array.isArray(v) ? { l: v } : v, g)]));
for (const [name, c] of Object.entries(CROWDS)) jobs.push(['loop_' + name, async () => encode(limit(bordered(level(await loopFx(await crowd(c), c.af), c.db))), 'loop_' + name, c.k || 56)]);
for (const [name, c] of Object.entries(LOOPS)) jobs.push(['loop_' + name, async () => encode(limit(bordered(level(await loopFx(await plainLoop(c), c.af), c.db))), 'loop_' + name, c.k || 56)]);
for (const [name, c] of Object.entries(MUSIC)) jobs.push(['music_' + name, async () => {
  const f = 'music_' + name; const src = path.join(RAW, c.f);
  if (!fs.existsSync(src)) throw new Error('missing ' + c.f);
  // measure the cut first, then set the level in one step, so the quiet and loud places of the performance stay as they were played
  const cut = ['-ss', String(c.a), '-t', String(c.t), '-i', src];
  const probe = await new Promise(ok => { const p = spawn('ffmpeg', ['-hide_banner', ...cut, '-af', (c.af ? c.af + ',' : '') + 'ebur128', '-f', 'null', '-']); let e = ''; p.stderr.on('data', d => e += d); p.on('close', () => ok(e)); });
  const lufs = parseFloat((probe.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop().slice(2));
  const x = floats(await ff([...cut, '-af', [c.af, 'volume=' + (c.lufs - lufs).toFixed(2) + 'dB', 'afade=t=in:d=' + c.fi, 'afade=t=out:st=' + (c.t - c.fo) + ':d=' + c.fo].filter(Boolean).join(','), '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-']));
  return encode(limit(x, 0.72, 2), f, c.k || 76, 2);
}]);

const todo = jobs.filter(([n]) => n.includes(only)); let bytes = 0, bad = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) { const [n, f] = todo.shift(); try { const b = await f(); bytes += b; } catch (e) { bad++; console.log('FAILED ' + n + ': ' + e.message); } } }));
if (!only) for (const f of fs.readdirSync(OUT)) if (!jobs.some(([n]) => n + '.ogg' === f)) { fs.unlinkSync(path.join(OUT, f)); console.log('removed old ' + f); }
// credits come from the recipes themselves, so nothing can be forgotten
{
  const LINKS = { 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/' }, rows = [], people = new Map(), needed = new Set();
  const add = (out, layers, extra, mixed) => {
    const by = new Map(); for (const l of layers) { const k = l.f.split('/')[0]; if (!by.has(k)) by.set(k, []); by.get(k).push(l); }
    for (const [k, ls] of by) {
      const s = SOURCES[k]; if (!s) { console.log('NO SOURCE for ' + k + ' in ' + out); bad++; continue; } needed.add(k);
      const r = ls.map(l => l.r || 1), lo = Math.min(...r), hi = Math.max(...r), did = ['cut', 'loudness'];
      if (lo !== 1 || hi !== 1) did.push('pitch and speed x' + (lo === hi ? lo.toFixed(2) : lo.toFixed(2) + ' to ' + hi.toFixed(2)));
      if (ls.some(l => l.af)) did.push('filtered'); if (ls.some(l => l.dec)) did.push('tail shortened'); if (mixed) did.push('layered'); if (extra) did.push(extra);
      rows.push('| ' + [out, s.title, s.author, LINKS[s.licence] ? '[' + s.licence + '](' + LINKS[s.licence] + ')' : s.licence, s.page + (s.first ? ' (first published, as public domain, on ' + s.first + ')' : ''), did.join(', ')].map(t => t.replace(/\|/g, '/')).join(' | ') + ' |');
    }
  };
  for (const [n, g] of Object.entries(SFX)) { const vs = g.v.map(v => Array.isArray(v) ? v : v.l); add(vs.length > 1 ? n + '_1 to ' + n + '_' + vs.length : n + '_1', vs.flat(), g.drive ? 'compressed' : '', vs.some(v => v.length > 1)); }
  for (const [n, c] of Object.entries(CROWDS)) add('loop_' + n, c.voices, 'many copies at different times and pitches', true);
  for (const [n, c] of Object.entries(LOOPS)) { const all = [...c.l, ...(c.over ? c.over.voices : []), ...(c.under ? c.under.voices : [])]; add('loop_' + n, all, 'made into a loop' + (c.over ? ', many copies at different times and pitches' : ''), all.length > 1); }
  for (const [n, c] of Object.entries(MUSIC)) add('music_' + n, [c], 'faded', false);
  for (const k of needed) { const s = SOURCES[k]; if (!s.licence.startsWith('CC0')) people.set(k, '- "' + s.title + '" by ' + s.author + '. ' + s.licence + (LINKS[s.licence] ? ' (' + LINKS[s.licence] + ')' : '') + '. ' + s.page + ' Changed for this game.'); }
  const free = [...new Set([...needed].filter(k => SOURCES[k].licence === 'CC0').map(k => SOURCES[k].author))].sort((a, b) => a.localeCompare(b));
  fs.writeFileSync(path.join(ROOT, 'CREDITS.md'), '# Sound and music credits\n\nEvery sound in the game is a real recording. The music is played by real people. Nothing was generated.\n\n## These have to be named in the game\n\n' + [...people.values()].join('\n') + '\n\n## Given to everybody (CC0), with thanks\n\n' + free.join('; ') + '.\n\n## Every file\n\n| File | Title | Author | Licence | Page | What was changed |\n|---|---|---|---|---|---|\n' + rows.join('\n') + '\n');
}
console.log(jobs.length + ' files known, wrote ' + (bytes / 1048576).toFixed(2) + ' MB, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
