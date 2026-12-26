// Repeats every edit from audio/raw to audio/out. Needs ffmpeg. Usage: node tools/make-audio.mjs [part of a name, or story]
// Every layer below is a real recording, only the sounds in STORY are made by the computer, some of them out of the finished sounds in audio/out. ffmpeg decodes, filters and encodes. This file only cuts, places and mixes.
// The spoken lines (say_*.ogg) come from make-voice.mjs, the sounds of the Rammer, the Spitter and the Clogger from make-kinds-audio.mjs. This file leaves them alone and only names them in the credits.
import { spawn, spawnSync } from 'node:child_process';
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
const PAP = n => 'various-paper-sound-effects/x/WAV/Paper ' + n + '.wav', FEM = 'female-scream-1/female_scream_1.ogg', GIRL = 'girly-scream/wscream_2_0.wav', DAN = n => 'screaming/Scream ' + n + '.wav', FH = 'female-high-pitched-scream-sfx/screams_0.ogg';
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
  generatorStop: { db: -17, max: 5, fo: 1.5, v: [[{ f: 'wc-andoria-diesel/andoria-diesel.ogg', a: 98, t: 15, af: 'atempo=2,atempo=1.25,lowpass=f=5000' }]] },
  click: { db: -30, max: 0.15, v: [[{ f: C1('wooden_01'), d: 0.12 }, { f: C2('switch_01'), g: -5 }], [{ f: C1('wooden_02'), d: 0.12 }, { f: C2('switch_02'), g: -5 }], [{ f: C1('switch_01') }, { f: C1('wooden_01'), g: -4, r: 1.12, d: 0.1 }]] },
  paper: { db: -31, max: 0.7, v: [[{ f: PAP('Sound - 1') }], [{ f: PAP('Sound - 2') }], [{ f: PAP('Sound - 3') }], [{ f: C1('paper_01') }]] },
  stamp: { db: -21, max: 0.45, v: [[{ f: MW('wood_hammer_02'), r: 0.95 }, { f: PAP('Crushed - 2'), g: -15, d: 0.2 }, { f: MW('wood_misc_08'), g: -12, at: 0.13 }], [{ f: MW('wood_hit_07'), r: 0.85 }, { f: PAP('Crushed - 2'), g: -15, d: 0.2 }, { f: MW('wood_misc_08'), g: -12, at: 0.14, r: 0.95 }], [{ f: MW('wood_hit_09'), r: 1 }, { f: PAP('Sound - 2'), g: -14, d: 0.2 }, { f: MW('wood_misc_08'), g: -11, at: 0.12, r: 1.05 }]] },
  deny: { db: -26, max: 0.4, v: [[{ f: MW('wood_hammer_01'), r: 0.75, d: 0.12 }, { f: MW('wood_hammer_01'), r: 0.68, at: 0.13, d: 0.16 }], [{ f: MW('wood_misc_07'), r: 0.72, d: 0.12 }, { f: MW('wood_misc_07'), r: 0.65, at: 0.13, d: 0.16 }]] },
  hammer: { db: -23, max: 0.3, v: [[{ f: WS('wood hammering'), a: 1.02, t: 0.28 }, { f: MW('hammer_04'), g: -7 }], [{ f: WS('wood hammering'), a: 4.84, t: 0.28 }, { f: MW('hammer_02'), g: -7 }], [{ f: WS('wood hammering'), a: 6.52, t: 0.28 }, { f: MW('hammer_03'), g: -7 }], [{ f: WS('wood hammering'), a: 7.38, t: 0.28 }, { f: MW('hammer_04'), g: -8, r: 0.95 }]] },
  place: { db: -22, max: 0.6, v: [[{ f: MW('wood_close_02') }, { f: MW('wood_falling_04'), g: -8, at: 0.04 }], [{ f: MW('wood_slam_04') }, { f: MW('wood_falling_03'), g: -9, at: 0.04 }], [{ f: C1('wooded_box_open') }, { f: MW('wood_slam_02'), g: -5 }]] },
  coins: { db: -26, max: 0.9, v: [[{ f: WS('rummaging through nails'), a: 2.6, t: 0.75 }, { f: MW('keys_01'), g: -10 }], [{ f: WS('rummaging through nails'), a: 6.65, t: 0.7 }, { f: MW('tools_11'), g: -9 }], [{ f: WS('rummaging through nails'), a: 5.68, t: 0.6 }, { f: C2('items_02'), g: -8 }]] },
  radio: { db: -27, max: 0.6, fo: 0.02, af: 'highpass=f=450,lowpass=f=3200', v: [[{ f: C2('switch_01') }, { f: RAD, a: 3, t: 0.4, g: -6, at: 0.02, keep: 1 }, { f: C2('switch_02'), at: 0.42, g: -3 }], [{ f: C2('switch_02') }, { f: RAD, a: 21, t: 0.28, g: -6, at: 0.02, keep: 1 }, { f: C2('switch_01'), at: 0.3, g: -3 }], [{ f: C1('switch_02') }, { f: RAD, a: 40, t: 0.5, g: -7, at: 0.02, keep: 1 }, { f: C2('switch_01'), at: 0.52, g: -3 }]] },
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

// ---------- story mode: these sounds are made by the computer, no recording is behind them ----------
// Every recipe gives plain samples. db = the same loudness scale as above, loop = whole seconds that fit end to end (everything in it is laid round the ring)
const stRnd = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const stNew = sec => new Float32Array(Math.round(sec * SR));
const stNoise = (sec, r) => { const x = stNew(sec); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; };
const stUnit = x => { let s = 0; for (const v of x) s += v * v; const g = 1 / Math.sqrt(s / x.length || 1); for (let i = 0; i < x.length; i++) x[i] *= g; return x; };   // to loudness 1
const stShape = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i / SR); return x; };
const stEnv = (...p) => t => { if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t < p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; };
function stAdd(m, x, g = 1, at = 0, ring = false) { let o = Math.round(at * SR); const n = m.length; if (ring) o = ((o % n) + n) % n; for (let i = 0; i < x.length; i++) { const k = o + i; if (ring) m[k % n] += x[i] * g; else if (k >= 0 && k < n) m[k] += x[i] * g; } return m; }
// one filter: lp, hp, bp. f may move with the time. ring = go round twice and keep the second time, so that the seam is clean
function stFilt(x, type, f, q = 0.71, ring = false) {
  const n = x.length, y = new Float32Array(n); let a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n * (ring ? 2 : 1); i++) {
    const k = i % n; if (i === 0 || (typeof f === 'function' && i % 32 === 0)) {
      const w = 2 * Math.PI * Math.min(SR * 0.45, Math.max(10, typeof f === 'function' ? f(k / SR) : f)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -1 - c; b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    const v = b0 * x[k] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[k]; y2 = y1; y1 = v; y[k] = v;
  }
  return y;
}
// a tone whose pitch moves, with a list of harmonics [number, level]. On a ring the pitch must fit whole turns
function stTone(sec, f, parts = [[1, 1]]) { const x = stNew(sec); let p = 0; for (let i = 0; i < x.length; i++) { const w = typeof f === 'function' ? f(i / SR) : f; p += 2 * Math.PI * w / SR; let v = 0; for (const [h, g] of parts) if (h * w < 18000) v += Math.sin(p * h) * g; x[i] = v; } return x; }
// struck steel: a few crooked tones that die away, the high ones first, and the knock itself
function stSteel(sec, f, r, ring = 0.25, knock = 0.6) {
  const x = stNew(sec), hs = [1, 1.51, 2.13, 2.76, 3.62, 4.7, 5.9, 7.3]; for (const h of hs) { const w = 2 * Math.PI * f * h * (0.97 + r() * 0.06) / SR, d = ring / (0.6 + h * 0.4) * SR, g = (0.5 + r() * 0.7) / Math.sqrt(h), p = r() * 6; if (f * h < 14000) for (let i = 0; i < x.length; i++) x[i] += Math.sin(w * i + p) * g * Math.exp(-i / d) * Math.min(1, i / 40); }
  const n = stFilt(stNoise(Math.min(sec, 0.08), r), 'bp', Math.min(5000, f * 3), 0.6); stShape(n, t => Math.exp(-t / 0.012)); return stAdd(x, n, knock * 4);
}
// the place around it: a tail of noise from many echoes. wet = how much, tail = how long (s)
function stRoom(x, wet, tail, dark = 3000, ring = false, seed = 5) {
  const r = stRnd(seed), dry = x, n = x.length, y = new Float32Array(n), src = stFilt(x, 'lp', dark, 0.6, ring), taps = 260;
  for (let k = 0; k < taps; k++) { const at = 0.012 + r() * tail, g = Math.exp(-at / tail * 3) * (r() < 0.5 ? -1 : 1), o = at * SR | 0; for (let i = ring ? 0 : o; i < n; i++) y[i] += src[(i - o + n) % n] * g; }
  const k = wet / Math.sqrt(taps / 8); for (let i = 0; i < n; i++) y[i] = dry[i] + y[i] * k; return y;
}
const stBite = (x, k) => { const p = peak(x) || 1; for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] / p * k); return x; };
// a throat: pulses of the vocal cords with a rough edge, breath, and four hollows of the mouth that move. v = [time, f1, f2, f3] over the length, pitch in Hz
function stVoice(sec, pitch, vowels, loudAt, r, rough = 0.5, breath = 0.25) {
  const n = sec * SR | 0, src = new Float32Array(n), air = stFilt(stNoise(sec, r), 'hp', 700); let p = 0, jit = 0, sub = 0, turn = 1, y1 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; if (i % 64 === 0) jit += (r() * 2 - 1) * 0.02 - jit * 0.1; p += pitch(t) * (1 + jit * (0.4 + rough)) / SR; if (p >= 1) { p -= 1; sub = 1 - sub; turn = 1 - rough * (sub * 0.45 + r() * 0.4); }
    const open = 0.55, g = p < open ? Math.sin(Math.PI * p / open) ** 2 * (1 + 0.8 * p / open) : 0, raw = g * turn, d = raw - y1; y1 = raw; src[i] = d * 14 + raw * 0.12 + air[i] * breath * (0.25 + g);
  }
  stShape(src, loudAt); const m = new Float32Array(n), lane = k => stEnv(...vowels.map(v => [v[0], v[k]]));
  for (const [k, q, g] of [[1, 4, 0.9], [2, 6, 1.7], [3, 7, 1.9]]) stAdd(m, stFilt(src, 'bp', lane(k), q), g * 3);
  stAdd(m, stFilt(src, 'bp', 3900, 4), 5); stAdd(m, src, 0.12); return m;
}
// strokes of an engine on a ring or on a line: list of [time, strength], each one a thump of the pipe and a rattle of the valves
function stStrokes(m, list, r, o, ring) {
  for (const [t, g] of list) {
    const a = stNew(o.len), w = 2 * Math.PI * o.f * (0.97 + r() * 0.06) / SR; for (let i = 0; i < a.length; i++) { const s = i / SR; a[i] = (Math.sin(w * i) + 0.5 * Math.sin(w * i * 2.03) + 0.25 * Math.sin(w * i * 3.1)) * Math.exp(-s / o.len * 5) * Math.min(1, s / 0.002); }
    stAdd(m, a, g, t, ring); const b = stFilt(stNoise(Math.min(o.len, 0.09), r), 'bp', o.tick, 0.9); stShape(b, s => Math.exp(-s / o.dry)); stAdd(m, b, g * o.rattle * (0.6 + r() * 0.8), t, ring);
    const c = stFilt(stNoise(o.len, r), 'lp', o.f * 6); stShape(c, s => Math.exp(-s / o.len * 6)); stAdd(m, c, g * (o.puff || 1), t, ring);
  }
  return m;
}
// n blades a second beat the air. slap = how hard, whine = how much of the turbine is heard
function stRotor(sec, hz, slap, whine, r) {
  const m = stNew(sec), n = Math.round(hz * sec), air = stUnit(stFilt(stFilt(stNoise(sec, r), 'bp', 420, 0.6, true), 'lp', 1800, 0.7, true));
  stShape(air, t => { const p = (t * n / sec) % 1; return 0.25 + 0.95 * Math.exp(-p * 5); }); stAdd(m, air, 0.5);
  for (let i = 0; i < n; i++) {
    const g = (i % 2 ? 0.86 : 1) * (0.93 + r() * 0.14), a = stNew(0.085); for (let k = 0; k < a.length; k++) { const s = k / SR, u = (s - 0.012) / 0.0075; a[k] = -u * Math.exp(-u * u / 2) * 1.6 + Math.sin(2 * Math.PI * 62 * s) * Math.exp(-s / 0.028) * 0.9 * Math.min(1, s / 0.004); }
    stAdd(m, a, g, i / n * sec, true); const c = stFilt(stNoise(0.05, r), 'bp', 900, 0.7); stShape(c, s => Math.exp(-s / 0.011) * Math.min(1, s / 0.002)); stAdd(m, c, g * slap * 5, i / n * sec + 0.006, true);
  }
  const whole = f => Math.round(f * sec) / sec;   // so that it fits the ring
  if (whine) { stAdd(m, stTone(sec, whole(58), [[1, 1], [2, 0.8], [3, 0.55], [4, 0.4], [6, 0.25], [8, 0.15]]), 0.11); for (const [f, g] of [[2890, 1], [3410, 0.7], [5780, 0.35], [7230, 0.22]]) stAdd(m, stShape(stTone(sec, whole(f)), t => 0.8 + 0.2 * Math.sin(2 * Math.PI * t * n / sec)), 0.07 * g * whine); stAdd(m, stUnit(stFilt(stNoise(sec, r), 'bp', 3300, 1.4, true)), 0.12 * whine); }
  return m;
}
function stBoom(sec, r, low = 48) { const x = stFilt(stNoise(sec, r), 'lp', t => 3800 * Math.exp(-t * 3.2) + 130); stUnit(x); stShape(x, t => Math.exp(-t / (sec * 0.2)) * Math.min(1, t / 0.002)); stAdd(x, stTone(sec, t => low + 70 * Math.exp(-t * 14)).map((v, i) => v * Math.exp(-i / SR / 0.35)), 1.6); return x; }
// steel that is torn: a dry squeal that jumps, under it the rasp
function stTear(sec, r, f = 620) {
  const pts = []; for (let t = 0; t < sec + 0.1; t += 0.03 + r() * 0.09) pts.push([t, f * (0.7 + r() * 0.9)]); const w = stEnv(...pts), x = stTone(sec, w, [[1, 1], [2.02, 0.7], [3.05, 0.6], [4.4, 0.45], [6.1, 0.3]]), gr = stFilt(stNoise(sec, r), 'lp', 55); stUnit(gr);
  for (let i = 0; i < x.length; i++) x[i] *= Math.min(1.6, Math.abs(gr[i])); return stAdd(x, stUnit(stFilt(stNoise(sec, r), 'bp', t => w(t) * 2.6, 1.6)).map((v, i) => v * Math.min(1.5, Math.abs(gr[i]))), 0.9);
}
const stShout = (seed, sec, p, v, e, room = 0.35) => () => { const r = stRnd(seed), m = stNew(sec + 0.35), x = stVoice(sec, stEnv(...p), v, stEnv(...e), r, 0.75, 0.32); stAdd(m, stBite(x, 1.9)); return stRoom(stFilt(stFilt(m, 'hp', 170), 'lp', 5200), room, 0.3, 2200, false, seed); };
const stCrack = (seed, side, len) => () => { const r = stRnd(seed), m = stNew(len), c = stNew(0.004); for (let i = 0; i < c.length; i++) c[i] = 1 - 2 * i / c.length; stAdd(m, c, 1.1); const k = stFilt(stNoise(0.05, r), 'hp', 1500); stAdd(m, stShape(k, t => Math.exp(-t / 0.006)), 1.2, 0.0005); const z = stUnit(stFilt(stNoise(len, r), 'bp', t => side * (0.4 + 0.6 * Math.exp(-t * 11)), 3)); stAdd(m, stShape(z, t => Math.min(1, t / 0.004) * Math.exp(-t / (len * 0.22))), 0.2); return stRoom(m, 0.22, 0.16, 4000, false, seed); };
const stRico = (seed, f, len) => () => { const r = stRnd(seed), m = stNew(len); stAdd(m, stSteel(0.3, 1350, r, 0.07, 0.9), 0.5); const w = t => f * (0.42 + 0.58 * Math.exp(-t * 4.2)) * (1 + 0.012 * Math.sin(2 * Math.PI * 47 * t)), z = stTone(len, w, [[1, 1], [2, 0.3], [3, 0.12]]); stAdd(z, stUnit(stFilt(stNoise(len, r), 'bp', w, 9)), 0.8); stAdd(m, stShape(z, t => Math.min(1, t / 0.02) * Math.exp(-t / (len * 0.26)) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 31 * t))), 0.42); return stRoom(m, 0.3, 0.3, 4000, false, seed); };
const ST_MOUTH = { a: [760, 1250, 2500], o: [520, 900, 2450], e: [500, 1750, 2500], i: [340, 2100, 2800], u: [360, 800, 2300], n: [280, 1300, 2300] };
// somebody talks on a bad radio: syllables of no language, first the click, at the end the noise falls shut
const stCall = (seed, base, says) => () => {
  const r = stRnd(seed), sec = 2, end = 1.8, m = stNew(sec), v = stNew(sec); let t = 0.2;
  const n = says.length, one = (end - 0.24) / n; for (const s of says) { if (s !== ' ') { const len = one * (0.75 + r() * 0.35), a = ST_MOUTH[s], b = ST_MOUTH['aeoiun'[r() * 6 | 0]], p = base * (0.9 + r() * 0.3) * (1.08 - 0.12 * t), x = stVoice(len, stEnv([0, p], [len * 0.4, p * 1.08], [len, p * 0.86]), [[0, ...ST_MOUTH.n], [len * 0.25, ...a], [len * 0.7, ...a], [len, ...b]], stEnv([0, 0], [0.02, 1], [len * 0.7, 0.8], [len, 0]), r, 0.25, 0.2); stAdd(v, x, 1 / peak(x), t); if (r() < 0.6) { const h = stFilt(stNoise(0.05, r), 'hp', 1900); stAdd(v, stShape(h, q => Math.sin(q / 0.05 * Math.PI)), 0.35, t - 0.03); } } t += one; }
  stAdd(m, stBite(v, 2.6), 1); const hiss = stUnit(stNoise(sec, r)), drop = stEnv([0, 0], [0.004, 1], [0.13, 0.8], [0.17, 0.12], [0.7, 0.1], [0.74, 0.34], [0.8, 0.1], [end - 0.06, 0.12], [end - 0.05, 0.9], [end + 0.09, 0.8], [end + 0.1, 0], [sec, 0]); stAdd(m, stShape(hiss, drop), 0.42);
  let y = stFilt(stFilt(stFilt(stFilt(m, 'hp', 480), 'hp', 420), 'lp', 2700), 'lp', 3000); y = stBite(y, 2); for (const at of [0.0, end + 0.1]) stAdd(y, stShape(stFilt(stNoise(0.02, r), 'bp', 1700, 1), q => Math.exp(-q / 0.003)), 2.2, at); return y;
};
// ---------- a finished recording as raw material for a new sound: the folder raw is not needed for that. a, t = seconds, r = speed and pitch
const stOut = (name, a, t, r = 1) => { const q = spawnSync('ffmpeg', ['-v', 'error', ...(a ? ['-ss', String(a)] : []), '-t', String(t), '-i', path.join(OUT, name + '.ogg'), '-ac', '1', '-af', 'asetrate=' + Math.round(SR * r) + ',aresample=' + SR, '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); if (q.status || !q.stdout.length) throw new Error('missing ' + name + '.ogg'); return floats(q.stdout); };
const stTo = (x, d) => { const g = lin(d) / (peak(x) || 1); return x.map(v => v * g); };   // brings the tip to d dB
// a group of low strings: notes = [Hz, level, start]. rise and fall in seconds
function stBows(sec, notes, rise, fall, r) {
  const m = stNew(sec); for (const [f, g, at] of notes) for (let v = 0; v < 5; v++) { const d = sec - at, w = f * 2 ** ((v - 2) * 5 / 1200), p0 = r() * 6, hs = []; for (let h = 1; h < 14 && h * f < 7000; h++) hs.push([h, 1 / h ** 1.25]); const x = stTone(d, t => w * (1 + 0.003 * Math.sin(2 * Math.PI * (4.8 + v * 0.2) * t + p0) * Math.min(1, t)), hs); stAdd(m, stShape(x, stEnv([0, 0], [rise * (0.9 + v * 0.07), 1], [Math.max(rise * 1.3, fall), 0.75], [d, 0])), g * 0.07, at + r() * 0.03); }
  const bow = stUnit(stFilt(stNoise(sec, r), 'bp', 1900, 0.6)); stAdd(m, stShape(bow, stEnv([0, 0], [rise, 1], [fall, 0.7], [sec, 0])), 0.006); return m;
}
// a horn without valves: the overtones open up when the blow gets stronger, the lip slides up into the note
function stHorn(sec, hz, r, bright = 1) {
  const n = sec * SR | 0, x = new Float32Array(n), amp = stEnv([0, 0], [0.012, 0.3], [0.06, 1], [0.24, 0.82], [Math.max(0.25, sec * 0.7), 0.74], [Math.max(0.26, sec - 0.15), 0.5], [sec, 0]), H = Math.min(18, Math.floor(9000 / hz)), lv = [], ph = []; let p = 0, j = 0, to = 0;
  for (let h = 1; h <= H; h++) { const f = h * hz; lv.push((0.35 + 1 / (1 + ((f - 1150) / 620) ** 2)) * (f > 2600 ? (2600 / f) ** 1.6 : 1)); ph.push(r() * 0.6); }
  for (let i = 0; i < n; i++) { const t = i / SR, a = amp(t); if (i % 64 === 0) { if (i % 1920 === 0) to = (r() * 2 - 1) * 0.0032; j += (to - j) * 0.08; } p += hz * (1 - 0.045 * Math.exp(-t / 0.022) - 0.012 * Math.max(0, (t - sec + 0.14) / 0.14) + (t > 0.5 ? 0.0042 * Math.min(1, (t - 0.5) * 2) * Math.sin(2 * Math.PI * 5.2 * t) : 0) + j) / SR; let v = 0; for (let h = 1; h <= H; h++) v += lv[h - 1] * a ** (0.75 + 0.2 * h / bright) * Math.sin(2 * Math.PI * p * h + ph[h - 1]); x[i] = v; }
  const air = stUnit(stFilt(stNoise(sec, r), 'bp', Math.min(4000, hz * 4), 0.7)); stAdd(x, stShape(air, t => (0.03 + 0.22 * Math.exp(-t / 0.018)) * amp(t)), 0.5); return x;
}
const stDrum = (hz, len, r) => { const x = stTone(len, t => hz * (1 + 0.12 * Math.exp(-t * 30)), [[1, 1], [1.5, 0.5], [1.98, 0.35], [2.44, 0.2]]).map((v, i) => v * Math.exp(-i / SR / (len * 0.27))); return stAdd(x, stShape(stFilt(stNoise(0.06, r), 'lp', 900), t => Math.exp(-t / 0.012)), 1.2); };
const stFar = (x, wet, tail, dark, seed, echo) => { let y = stRoom(x, wet, tail, dark, false, seed); const z = stFilt(x, 'lp', dark * 0.8); for (const [at, g] of echo) stAdd(y, z, g, at); return y; };   // the houses around answer
// the gate: the leaf falls shut, the bolt slides, the bolt sits. Out of real clicks and knocks, played slower
const stGateShut = r => { const m = stNew(2.4); stAdd(m, stTo(stOut('steelHit_1', 0, 0.5, 0.5), 0), 0.8); stAdd(m, stTo(stOut('place_2', 0, 0.5, 0.5), 0), 0.9, 0.012); stAdd(m, stShape(stBoom(0.6, r, 44), t => Math.exp(-t / 0.16)), 0.22); stAdd(m, stTo(stOut('pump_1', 0, 0.6, 0.44), 0), 0.5, 0.36); stAdd(m, stTo(stOut('magIn_2', 0, 0.6, 0.4), 0), 0.62, 0.98); stAdd(m, stSteel(0.7, 172, r, 0.16, 0.5), 0.2, 1.0); return m; };
const stGateOpen = r => { const m = stNew(1.6); stAdd(m, stTo(stOut('magOut_2', 0, 0.6, 0.42), 0), 0.6); stAdd(m, stTo(stOut('pump_2', 0, 0.6, 0.5), 0), 0.55, 0.1); stAdd(m, stSteel(0.5, 205, r, 0.12, 0.4), 0.16, 0.1); const w = stEnv([0, 420], [0.18, 560], [0.34, 505], [0.62, 690]), q = stShape(stTone(0.62, w, [[1, 1], [2.02, 0.6], [3.05, 0.4], [4.4, 0.2]]), t => Math.sin(t / 0.62 * Math.PI) ** 0.8 * (0.55 + 0.45 * Math.sin(2 * Math.PI * (24 + 14 * t) * t))); stAdd(m, q, 0.05, 0.62); stAdd(m, stTo(stOut('place_1', 0, 0.5, 0.6), 0), 0.22, 1.2); return m; };

// a big rocket engine: a deep roar that never stands still, and over it the crackle, hundreds of small hard knocks a second. ring = for a loop
const stRoar = (sec, r, knocks, ring = false) => {
  const m = stNew(sec), n = m.length, slow = stUnit(stFilt(stNoise(sec, r), 'lp', 5, 0.7, ring)), quick = stUnit(stFilt(stNoise(sec, r), 'lp', 28, 0.7, ring)), move = stNew(sec); for (let i = 0; i < n; i++) move[i] = 1 + 0.16 * Math.max(-2, Math.min(2, slow[i])) + 0.12 * Math.max(-2, Math.min(2, quick[i]));
  for (const [type, f, q, g] of [['lp', 85, 0.8, 0.75], ['bp', 170, 0.6, 0.8], ['bp', 520, 0.5, 0.62], ['bp', 1500, 0.5, 0.26]]) stAdd(m, stUnit(stFilt(stNoise(sec, r), type, f, q, ring)), g); for (let i = 0; i < n; i++) m[i] *= move[i];
  const c = stNew(sec); for (let k = 0, all = Math.round(knocks * sec); k < all; k++) { const at = r() * n | 0, d = (0.0008 + 0.004 * r() ** 2) * SR, g = (0.25 + r() ** 4 * 2.6) * move[at], len = Math.min(n, d * 6 | 0); for (let i = 0; i < len; i++) { const j = at + i; if (!ring && j >= n) break; c[j % n] += g * (Math.exp(-i / d) - 0.28 * Math.exp(-i / d / 3.4)); } }
  return stAdd(m, stFilt(c, 'hp', 140, 0.7, ring), 0.95);
};
// two short tones out of the small radio everybody carries
const stPing = (a, b) => { const r = stRnd(157), m = stNew(0.34); for (const [f, at] of [[a, 0], [b, 0.085]]) stAdd(m, stShape(stTone(0.2, f, [[1, 1], [2, 0.3], [3, 0.12]]), t => Math.min(1, t / 0.003) * Math.exp(-t / 0.055)), 0.7, at); stAdd(m, stShape(stFilt(stNoise(0.03, r), 'bp', 2100, 1), t => Math.exp(-t / 0.003)), 0.9); return stBite(stFilt(stFilt(m, 'hp', 420), 'lp', 3400), 1.3); };
const stThroats = seed => () => {   // sixty growls and barks out of the finished recordings, slower and higher, over each other
  const r = stRnd(seed), m = stNew(4.2), pack = [1, 2, 3, 4, 5, 6].flatMap(i => [stTo(stOut('growl_' + i, 0, 3), 0), stTo(stOut('attack_' + i, 0, 2), 0)]);
  for (let i = 0; i < 64; i++) { const s = pack[r() * pack.length | 0], v = 0.62 + r() * 0.42, len = Math.floor(s.length / v), x = new Float32Array(len); for (let k = 0; k < len; k++) { const p = k * v, j = p | 0, f = p - j; x[k] = s[j] * (1 - f) + (s[j + 1] || 0) * f; } const at = i < 6 ? r() * 0.35 : 0.15 + 2.3 * r() ** 1.5, far = 0.25 + r() * 0.75; stAdd(m, far < 0.5 ? stFilt(x, 'lp', 1300) : x, far * (at < 1.4 ? 1 : 0.6), at); }
  let y = stFilt(stFilt(m, 'hp', 170), 'lp', 3400); y = stFar(y, 0.7, 1.1, 1600, 11, [[0.42, 0.25], [0.88, 0.12]]); const feet = stUnit(stFilt(stFilt(stNoise(4.2, r), 'lp', 95), 'hp', 34)), roll = stUnit(stFilt(stNoise(4.2, r), 'lp', 7));
  stAdd(y, stShape(feet.map((q, i) => q * (0.7 + 0.3 * Math.max(-2, Math.min(2, roll[i])))), stEnv([0, 0], [1.2, 1], [2.6, 0.9], [4.2, 0])), 0.6); return stShape(y, stEnv([0, 0.7], [0.5, 1], [2.2, 0.8], [4.2, 0]));
};
const STORY = {
  // the start and the end of a night, and what is heard in between. Cut and pasted out of our own finished sounds: the way the gate shuts and opens, never a siren, that would only call them
  nightfall: { from: 'steelHit, place, pump, magIn, click, loop_wind', db: -17, fo: 1.4, k: 64, make() {   // the gate falls shut, the bolt slides home, two lamps clack on, low strings on B sink away into the wind
    const r = stRnd(101), m = stNew(5); stAdd(m, stFar(stGateShut(r), 0.28, 0.5, 1800, 7, [[0.31, 0.12]]), 0.95);
    for (const [at, g] of [[1.62, 1], [1.98, 0.6]]) { stAdd(m, stTo(stOut('click_1', 0, 0.3, 0.45), 0), 0.3 * g, at); stAdd(m, stShape(stTone(1.6, 100, [[1, 0.3], [2, 1], [3, 0.4], [4, 0.6], [6, 0.35], [8, 0.2], [12, 0.12]]), stEnv([0, 0], [0.01, 1], [0.05, 0.15], [0.12, 0.8], [0.5, 0.6], [1.6, 0])), 0.014 * g, at + 0.01); }
    const s = stFilt(stBows(4.8, [[61.74, 0.55, 0], [92.5, 0.4, 0.1], [123.47, 1, 0.05], [185, 0.75, 0.35], [246.94, 0.5, 0.6]], 0.9, 1.9, r), 'lp', stEnv([0, 300], [1.4, 1900], [4.8, 280])); stAdd(m, stRoom(s, 0.45, 0.9, 1500), 0.95, 0.1); stAdd(m, stDrum(61.74, 1.6, r), 0.22, 0.02); stAdd(m, stDrum(61.74, 1.4, r), 0.15, 1.02);
    stAdd(m, stShape(stTo(stOut('loop_wind', 1, 4.6), 0), stEnv([0, 0], [1.4, 0.8], [2.6, 1], [4.6, 0])), 0.13, 0.3); return m; } },
  sunrise: { from: 'magOut, pump, place, loop_birds', db: -18, fo: 1.3, k: 72, make() {   // the bolt is drawn, the gate opens, and with it a warm chord in C: the first chord of the music that follows
    const r = stRnd(111), m = stNew(4.6); stAdd(m, stFar(stGateOpen(r), 0.25, 0.4, 2400, 7, []), 0.5); const s = stFilt(stBows(4, [[130.81, 0.8, 0], [196, 0.7, 0.05], [261.63, 0.6, 0.12], [329.63, 0.6, 0.35], [392, 0.45, 0.6], [523.25, 0.32, 0.9]], 0.8, 2.1, r), 'lp', stEnv([0, 380], [1.5, 3400], [2.6, 2600], [4, 600])); stAdd(m, stRoom(s, 0.45, 1.1, 2200), 0.85, 0.55);
    stAdd(m, stShape(stTo(stOut('loop_birds', 2.2, 4), 0), stEnv([0, 0], [0.4, 0.8], [1.4, 1], [3.2, 0.9], [4, 0])), 0.36, 0.3); return m; } },
  radioOn: { from: 'click', db: -24, fo: 0.35, k: 48, make() {   // for the start of a game by day: the old radio is switched on, somebody turns the knob, then the music is there
    const r = stRnd(121), m = stNew(1.9), v = stNew(1.9); stAdd(m, stTo(stOut('click_2', 0, 0.2, 0.6), 0), 0.5); stAdd(m, stShape(stTone(0.5, 50, [[1, 0.4], [2, 1], [3, 0.4], [4, 0.3]]), stEnv([0, 0], [0.02, 1], [0.5, 0])), 0.05, 0.02);
    const w = stEnv([0, 2500], [0.16, 900], [0.24, 260], [0.33, 1100], [0.5, 1900], [0.62, 1500], [0.8, 420], [0.92, 90], [1.0, 60]); stAdd(v, stShape(stTone(1, w, [[1, 1], [2, 0.25]]), stEnv([0, 0], [0.05, 0.8], [0.3, 0.5], [0.6, 0.9], [0.9, 0.3], [1, 0])), 0.16, 0.12); const his = stUnit(stNoise(1.8, r)), slow = stUnit(stFilt(stNoise(1.8, r), 'lp', 9)); stAdd(v, his.map((q, i) => q * (0.65 + 0.3 * Math.max(-2, Math.min(2, slow[i])))), 0.2, 0.04); stShape(v, stEnv([0, 0], [0.06, 1], [0.95, 1], [1.2, 0.35], [1.8, 0]));
    let y = stFilt(stFilt(stFilt(v, 'hp', 420), 'lp', 2900), 'lp', 3100); stAdd(m, stBite(y, 1.6), 0.4); return m; } },
  hordeCry_1: { from: 'growl, attack', db: -15, fo: 1.1, k: 56, make: stThroats(131) }, hordeCry_2: { from: 'growl, attack', db: -15, fo: 1.1, k: 56, make: stThroats(132) },   // many throats far away, all at once, and the ground under their feet. Played at the side they come from, so one hears where
  railAlarm: { db: -14, fo: 0.5, k: 56, make() {   // somebody beats on a piece of rail as fast as they can: they are inside
    const r = stRnd(141), m = stNew(2.7), t0 = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35, 1.5, 1.65]; t0.forEach((t, i) => { const g = (i % 2 ? 0.74 : 1) * (0.85 + r() * 0.25), at = t + (r() - 0.5) * 0.018; const x = stNew(0.6), f = 735; for (const [h, q, d] of [[1, 0.8, i === 11 ? 0.3 : 0.085], [2.76, 0.8, i === 11 ? 0.15 : 0.06], [5.4, 0.55, 0.04], [8.93, 0.3, 0.02]]) { const w = 2 * Math.PI * f * h / SR; for (let k = 0; k < x.length; k++) x[k] += Math.sin(w * k) * q * Math.exp(-k / SR / d) * Math.min(1, k / 20); } stAdd(x, stShape(stFilt(stNoise(0.03, r), 'bp', 3400, 0.7), s => Math.exp(-s / 0.004)), 3.4); stAdd(m, x, g * 0.4, at); });
    return stFar(m, 0.3, 0.45, 3200, 13, [[0.29, 0.14]]); } },
  heli_loop: { loop: 3, db: -17, make() { const r = stRnd(11); return stRotor(3, 11, 1, 1, r); } },
  heli_far: { loop: 4, db: -23, k: 40, make() { const r = stRnd(12), m = stFilt(stRotor(4, 11, 0.8, 0, r), 'hp', 45, 0.7, true); return stShape(stRoom(stFilt(stFilt(m, 'lp', 520, 0.7, true), 'lp', 900, 0.7, true), 0.6, 0.35, 500, true), t => 0.85 + 0.15 * Math.sin(2 * Math.PI * t / 4) + 0.08 * Math.sin(2 * Math.PI * t / 4 * 3)); } },
  heli_hit: { db: -13, fo: 0.4, k: 64, make() {
    const r = stRnd(13), m = stNew(2); for (const [t, f, g] of [[0, 520, 1], [0.085, 690, 0.8], [0.17, 430, 1], [0.27, 810, 0.7], [0.36, 560, 0.95]]) { stAdd(m, stSteel(0.4, f, r, 0.1, 1.1), g * 0.75, t); stAdd(m, stShape(stFilt(stNoise(0.12, r), 'lp', 900), s => Math.exp(-s / 0.03)), g * 2.6, t); }
    const w = t => 3300 * Math.exp(-Math.max(0, t - 0.3) * 0.85) * (1 + 0.03 * Math.sin(2 * Math.PI * 13 * t) + 0.02 * Math.sin(2 * Math.PI * 31 * t)); stAdd(m, stShape(stTone(2, w, [[0.5, 0.6], [1, 1], [1.5, 0.35], [2, 0.35]]), stEnv([0, 0], [0.3, 0.6], [0.6, 1], [1.5, 0.8], [2, 0])), 0.13);
    stAdd(m, stShape(stUnit(stFilt(stNoise(2, r), 'bp', w, 2)), t => stEnv([0, 0], [0.4, 0.8], [1.4, 0.8], [2, 0])(t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 17 * t))), 0.2); stAdd(m, stShape(stTear(1.3, r, 380), stEnv([0, 0], [0.2, 1], [0.8, 0.7], [1.3, 0])), 0.13, 0.5);
    for (const t of [0.62, 0.86, 1.02, 1.31]) stAdd(m, stShape(stBoom(0.4, r, 70), s => 1), 0.3, t); return stRoom(m, 0.2, 0.25, 2500); } },
  heli_crash: { db: -8.5, fo: 0.8, k: 64, make() {
    const r = stRnd(14), m = stNew(4); for (const [t, g] of [[0, 0.7], [0.07, 0.8], [0.15, 0.6]]) stAdd(m, stSteel(0.5, 260 + r() * 200, r, 0.14, 1.3), g, t);
    stAdd(m, stBoom(3, r, 42), 1.25, 0.16); stAdd(m, stBoom(1.4, r, 60), 0.7, 0.62); stAdd(m, stShape(stTear(1.9, r, 430), stEnv([0, 0], [0.1, 1], [0.9, 0.8], [1.9, 0])), 0.42, 0.24); stAdd(m, stShape(stTear(1.1, r, 880), stEnv([0, 0], [0.05, 0.8], [1.1, 0])), 0.2, 1.1);
    for (let i = 0; i < 34; i++) { const t = 0.45 + 2.7 * r() ** 1.5; stAdd(m, stSteel(0.6, 240 + r() * r() * 2300, r, 0.05 + r() * 0.15, 1), (0.12 + 0.4 * r()) * Math.exp(-(t - 0.4) * 0.65), t); } stAdd(m, stSteel(1, 150, r, 0.3, 1), 0.55, 1.75); stAdd(m, stSteel(0.9, 190, r, 0.24, 1), 0.35, 2.25);
    const sand = stUnit(stFilt(stNoise(3.4, r), 'hp', 1800)); stAdd(m, stShape(sand, t => (r() < 0.02 ? 3 : 0.35) * Math.exp(-t / 0.9)), 0.16, 0.5); return stRoom(m, 0.35, 0.7, 2200); } },
  truck_loop: { loop: 4, db: -20, make() {
    const r = stRnd(15), m = stNew(4), n = 46 * 6, own = [1, 0.82, 0.94, 0.75, 1.05, 0.86], list = []; for (let i = 0; i < n; i++) list.push([(i + (r() - 0.5) * 0.1) / n * 4, own[i % 6] * (0.9 + r() * 0.2) * 0.4]); stStrokes(m, list, r, { f: 72, len: 0.06, tick: 2300, dry: 0.006, rattle: 4.5, puff: 2 }, true);
    stAdd(m, stTone(4, 11.5, [[1, 0.3], [3, 0.5], [6, 0.7], [9, 0.25], [12, 0.4], [18, 0.2]]), 0.25); stAdd(m, stShape(stTone(4, t => 612 + 5 * Math.sin(2 * Math.PI * t / 2), [[1, 1], [2, 0.5], [3, 0.25]]), t => 0.7 + 0.3 * Math.sin(2 * Math.PI * t * 11.5)), 0.08);   // the gearbox sings
    stAdd(m, stShape(stUnit(stFilt(stFilt(stNoise(4, r), 'lp', 900, 0.7, true), 'hp', 90, 0.7, true)), t => 0.8 + 0.25 * Math.sin(2 * Math.PI * t / 4 * 3)), 0.3); for (let i = 0; i < 15; i++) stAdd(m, stSteel(0.25, 350 + r() * 900, r, 0.035, 1), 0.08 + 0.16 * r(), r() * 4, true); return stFilt(m, 'lp', 5500, 0.7, true); } },
  truck_start: { db: -16, fo: 0.7, make() {
    const r = stRnd(16), m = stNew(3.2), crank = stShape(stTone(1.35, t => 175 + 26 * Math.sin(2 * Math.PI * 5.2 * t) + 18 * t, [[1, 1], [2, 0.7], [3, 0.6], [4, 0.4], [6, 0.3], [9, 0.2]]), t => (0.65 + 0.35 * Math.sin(2 * Math.PI * 5.2 * t)) * stEnv([0, 0], [0.03, 1], [1.2, 1], [1.35, 0])(t)); stAdd(m, stSteel(0.2, 480, r, 0.04, 1), 0.5); stAdd(m, crank, 0.16, 0.03); stAdd(m, stShape(stUnit(stFilt(stNoise(1.3, r), 'bp', 1500, 0.8)), t => (0.6 + 0.4 * Math.sin(2 * Math.PI * 5.2 * t)) * stEnv([0, 0], [0.03, 1], [1.15, 1], [1.3, 0])(t)), 0.13, 0.03);
    const list = []; let t = 0.12, i = 0; while (t < 1.1) { list.push([t, 0.35]); t += 0.19; } t = 1.02; while (t < 3.2) { const run = Math.min(1, (t - 1) / 0.6), hz = 11 + 62 * run * run - 22 * Math.max(0, Math.min(1, (t - 1.7) / 0.7)); list.push([t, (i++ % 3 ? 0.55 : 0.75) * (0.8 + r() * 0.4) * (t < 1.4 ? 1.2 : 0.8)]); t += 1 / hz * (0.93 + r() * 0.14); }
    stStrokes(m, list, r, { f: 70, len: 0.075, tick: 2100, dry: 0.007, rattle: 3.5, puff: 2 }, false); return stFilt(stRoom(m, 0.12, 0.2, 2000), 'lp', 6000); } },
  ship_horn: { db: -11, fo: 0.8, k: 64, make() {
    const r = stRnd(17), m = stNew(4), hs = []; for (let h = 1; h < 26; h++) hs.push([h, (h < 7 ? 1 : (7 / h) ** 1.6) / h ** 0.45 * (h % 2 ? 1 : 0.8)]);
    for (const [f, g, at, d] of [[87.3, 1, 0, 2.95], [116.5, 0.85, 0.12, 2.78]]) { const x = stTone(d, t => f * (1 - 0.06 * Math.exp(-t * 16)) * (1 + 0.0015 * Math.sin(2 * Math.PI * 5 * t)), hs); stAdd(m, stShape(x, stEnv([0, 0], [0.09, 0.7], [0.3, 1], [d - 0.16, 0.93], [d, 0])), g * 0.2, at); }
    stAdd(m, stShape(stUnit(stFilt(stNoise(3, r), 'bp', 700, 0.7)), stEnv([0, 0], [0.05, 1], [0.4, 0.5], [2.8, 0.5], [3, 0])), 0.07); let y = stFilt(m, 'lp', 1900); y = stRoom(y, 0.45, 0.9, 1000); return stAdd(y, stFilt(m, 'lp', 600), 0.2, 0.62); } },
  ship_loop: { loop: 4, db: -20, make() {
    const r = stRnd(18), m = stNew(4), n = 24, list = []; for (let i = 0; i < n; i++) list.push([i / n * 4 + (r() - 0.5) * 0.006, [1, 0.8, 0.92, 0.76, 0.97, 0.84][i % 6]]); stStrokes(m, list, r, { f: 47, len: 0.2, tick: 1300, dry: 0.016, rattle: 3, puff: 2.6 }, true); for (const [t, g] of list) stAdd(m, stSteel(0.12, 900, r, 0.02, 1), 0.2 * g, t + 0.07, true);
    stAdd(m, stTone(4, 24, [[1, 0.6], [2, 1], [3, 0.5], [4, 0.35], [6, 0.3], [8, 0.2]]), 0.16); stAdd(m, stTone(4, 395, [[1, 1], [2, 0.4]]), 0.04); stAdd(m, stUnit(stFilt(stNoise(4, r), 'bp', 420, 0.5, true)), 0.24); return stRoom(m, 0.35, 0.3, 900, true); } },
  ship_start: { db: -13.5, fo: 0.9, k: 64, make() {
    const r = stRnd(19), m = stNew(5), hiss = stUnit(stFilt(stNoise(5, r), 'bp', 2600, 0.5)), list = [], puffs = []; let t = 0.5; while (t < 4.95) { const hz = 1.7 + 4.4 * Math.min(1, Math.max(0, (t - 0.6) / 2.6)); (t < 2 ? puffs : list).push([t, t < 2.6 ? 1.15 : 0.9 + 0.2 * r()]); t += 1 / hz; }
    stAdd(m, stSteel(0.4, 300, r, 0.09, 1), 0.5); stAdd(m, stShape(hiss, s => { let v = 0.25 * stEnv([0, 0], [0.05, 1], [2, 0.8], [2.4, 0])(s); for (const [q] of puffs) if (s > q) v += Math.exp(-(s - q) / 0.12); return v; }), 0.22);
    stStrokes(m, puffs.map(([q]) => [q, 0.6]), r, { f: 38, len: 0.3, tick: 700, dry: 0.02, rattle: 1, puff: 1.6 }, false); stStrokes(m, list, r, { f: 47, len: 0.24, tick: 1300, dry: 0.016, rattle: 2.5, puff: 2.6 }, false); for (const [q] of [...puffs, ...list]) stAdd(m, stSteel(0.2, 720, r, 0.03, 1), 0.16, q + 0.05);
    stAdd(m, stShape(stTone(5, s => 8 + 16 * Math.min(1, s / 3.2), [[2, 1], [3, 0.6], [4, 0.5], [8, 0.3]]), stEnv([0, 0], [1, 0.3], [3, 1], [5, 1])), 0.13); stAdd(m, stShape(stUnit(stFilt(stNoise(5, r), 'bp', 480, 0.5)), stEnv([0, 0], [1.5, 0.3], [3.2, 1], [5, 1])), 0.13); return stRoom(m, 0.35, 0.45, 1200); } },
  pump_loop: { loop: 3, db: -19, make() {
    const r = stRnd(20), m = stNew(3); stAdd(m, stTone(3, 50, [[1, 0.5], [2, 1], [4, 0.55], [6, 0.4], [8, 0.2], [12, 0.15]]), 0.2); stAdd(m, stShape(stTone(3, 24 * 7, [[1, 1], [2, 0.7], [3, 0.5], [4, 0.45], [5, 0.3], [7, 0.25], [11, 0.15]]), t => 0.75 + 0.25 * Math.sin(2 * Math.PI * 24 * t)), 0.17); stAdd(m, stTone(3, 1176, [[1, 1], [2, 0.4]]), 0.025);
    const flow = stUnit(stFilt(stNoise(3, r), 'bp', 850, 0.7, true)), slow = stUnit(stFilt(stNoise(3, r), 'lp', 9, 0.7, true)); stAdd(m, flow.map((v, i) => v * (0.7 + 0.25 * Math.max(-2, Math.min(2, slow[i])))), 0.24); for (let i = 0; i < 72; i++) stAdd(m, stShape(stFilt(stNoise(0.03, r), 'bp', 2400, 1.2), t => Math.exp(-t / 0.004)), 0.35 * (i % 2 ? 0.6 : 1) * (0.8 + 0.4 * r()), i / 24, true);
    return stRoom(m, 0.15, 0.12, 2500, true); } },
  weld_loop: { loop: 4, db: -26, k: 48, make() {
    const r = stRnd(21), m = stNew(4), arc = stFilt(stNoise(4, r), 'hp', 1600, 0.7, true); let lv = 0, fall = 0.99; for (let k = 0; k < 2; k++) for (let i = 0; i < arc.length; i++) { if (r() < 95 / SR) { lv = 0.4 + r() * 1.2; fall = Math.exp(-1 / SR / (0.002 + 0.008 * r())); } lv *= fall; if (k) m[i] = arc[i] * (lv + 0.12); }
    const on = stEnv([0, 1], [1.5, 1], [1.53, 0], [2.2, 0], [2.22, 1.3], [2.3, 1], [4, 1]); stShape(m, on); stAdd(m, stShape(stTone(4, 100, [[1, 0.6], [2, 1], [3, 0.7], [4, 0.6], [6, 0.4], [10, 0.25]]), on), 0.05);
    for (const [t, g] of [[0.35, 0.8], [0.86, 1], [1.37, 0.9], [1.9, 1], [2.75, 0.55], [3.1, 0.5], [3.45, 0.6]]) { stAdd(m, stSteel(0.9, 235, r, 0.22, 0.9), 0.34 * g, t, true); } return stFilt(stRoom(m, 0.5, 0.5, 2000, true), 'lp', 6500, 0.7, true); } },
  raider_shout_1: { db: -15, fo: 0.15, make: stShout(31, 0.62, [[0, 175], [0.12, 265], [0.35, 250], [0.62, 150]], [[0, 420, 1500, 2500], [0.12, 780, 1350, 2550], [0.45, 800, 1250, 2500], [0.62, 560, 1000, 2400]], [[0, 0], [0.03, 0.8], [0.12, 1], [0.42, 0.85], [0.62, 0]]) },
  raider_shout_2: { db: -15, fo: 0.15, make: stShout(32, 0.88, [[0, 190], [0.09, 215], [0.24, 170], [0.3, 210], [0.45, 290], [0.7, 245], [0.88, 160]], [[0, 560, 1100, 2400], [0.2, 640, 1200, 2450], [0.29, 330, 1500, 2300], [0.42, 560, 950, 2450], [0.88, 500, 850, 2350]], [[0, 0], [0.02, 0.9], [0.18, 0.8], [0.27, 0.08], [0.33, 0.9], [0.65, 1], [0.88, 0]]) },
  raider_shout_3: { db: -15, fo: 0.15, make: stShout(33, 0.74, [[0, 150], [0.1, 200], [0.2, 185], [0.27, 230], [0.4, 240], [0.74, 130]], [[0, 380, 1900, 2600], [0.16, 480, 1700, 2500], [0.24, 300, 1300, 2300], [0.34, 740, 1300, 2450], [0.74, 640, 1150, 2400]], [[0, 0], [0.02, 1], [0.15, 0.7], [0.22, 0.06], [0.27, 1], [0.5, 0.8], [0.74, 0]]) },
  raider_hurt: { db: -16.5, fo: 0.15, make: stShout(34, 0.46, [[0, 250], [0.06, 285], [0.2, 190], [0.46, 105]], [[0, 700, 1400, 2500], [0.15, 660, 1200, 2450], [0.46, 440, 1050, 2300]], [[0, 0], [0.012, 1], [0.14, 0.85], [0.3, 0.4], [0.46, 0]], 0.25) },
  raider_flee: { db: -15.5, fo: 0.2, make: stShout(35, 1.25, [[0, 230], [0.1, 300], [0.3, 270], [0.42, 260], [0.52, 340], [0.72, 300], [0.8, 280], [0.95, 335], [1.25, 190]], [[0, 520, 1700, 2500], [0.12, 740, 1400, 2500], [0.38, 400, 1500, 2400], [0.5, 760, 1350, 2500], [0.76, 380, 1400, 2400], [0.9, 640, 1150, 2450], [1.25, 480, 950, 2350]], [[0, 0], [0.02, 0.9], [0.3, 0.8], [0.38, 0.06], [0.46, 1], [0.68, 0.85], [0.77, 0.06], [0.85, 1], [1.0, 0.8], [1.25, 0]], 0.45) },
  bullet_crack_1: { db: -17, make: stCrack(41, 5200, 0.34) }, bullet_crack_2: { db: -17, make: stCrack(42, 4200, 0.4) }, bullet_crack_3: { db: -17, make: stCrack(43, 6400, 0.3) },
  ricochet_1: { db: -19, fo: 0.2, make: stRico(44, 3300, 0.75) }, ricochet_2: { db: -19, fo: 0.2, make: stRico(45, 2500, 0.9) },
  part_up: { db: -19, fo: 0.2, make() { const r = stRnd(46), m = stNew(1.15), s = stUnit(stFilt(stFilt(stNoise(0.4, r), 'bp', stEnv([0, 700], [0.4, 1300]), 2.2), 'hp', 300)); stAdd(m, stSteel(0.6, 210, r, 0.12, 1.2), 0.8); stAdd(m, stShape(s, t => Math.sin(t / 0.4 * Math.PI) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 38 * t))), 0.22, 0.12); stAdd(m, stSteel(0.6, 310, r, 0.1, 0.9), 0.5, 0.5); for (let i = 0; i < 5; i++) stAdd(m, stSteel(0.15, 1300 + r() * 1100, r, 0.03, 0.7), 0.13, 0.55 + i * 0.06 + r() * 0.03); stAdd(m, stTone(0.3, t => 85 - 60 * t).map((v, i) => v * Math.exp(-i / SR / 0.06)), 0.8); return stRoom(m, 0.2, 0.2, 2500); } },
  radio_call_1: { db: -24, fo: 0.02, make: stCall(51, 125, 'ae oa ieu') }, radio_call_2: { db: -24, fo: 0.02, make: stCall(52, 148, 'oi aeo ae') },
  sea_loop: { loop: 10, db: -28, k: 48, make() {
    const r = stRnd(61), m = stNew(10), water = (f, q, g, swell) => stAdd(m, stShape(stUnit(stFilt(stNoise(10, r), 'bp', f, q, true)), swell), g); water(260, 0.5, 0.6, t => 0.75 + 0.25 * Math.sin(2 * Math.PI * t / 5)); water(900, 0.6, 0.3, t => 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * t / 10 * 3)) ** 2);
    for (let i = 0; i < 26; i++) { const len = 0.15 + r() * 0.35, f = 350 + r() * 700, x = stUnit(stFilt(stNoise(len, r), 'bp', t => f * (1 + 0.5 * t / len), 3.5)); stAdd(m, stShape(x, t => Math.sin(t / len * Math.PI) ** 2), 0.15 + 0.35 * r(), r() * 10, true); }   // it laps at the quay
    const birds = stNew(10); for (const [at, n, f, g] of [[1.1, 4, 1150, 1], [4.6, 2, 980, 0.55], [7.2, 5, 1240, 0.75]]) for (let i = 0; i < n; i++) { const len = i ? 0.26 : 0.5, x = stTone(len, t => f * (0.78 + 0.34 * Math.sin(Math.min(1, t / len * 1.15) * Math.PI)) * (1 + 0.006 * Math.sin(2 * Math.PI * 70 * t)), [[1, 0.6], [2, 1], [3, 0.7], [4, 0.35], [5, 0.15]]); stAdd(birds, stShape(x, t => Math.sin(t / len * Math.PI) ** 0.7), g * (1 - i * 0.12), at + (i ? 0.28 + i * 0.36 : 0), true); }
    return stAdd(m, stRoom(stFilt(birds, 'lp', 3600, 0.7, true), 0.7, 0.8, 2400, true), 0.42); } },
  // act three: the rocket, the lift, and what is new in the camps
  rocket_start: { db: -9.5, fo: 1.6, k: 64, make() {   // the valves open, it catches fire, the roar fills everything, then it climbs away and gets duller
    const r = stRnd(151), m = stNew(12), hiss = stUnit(stFilt(stNoise(1.2, r), 'hp', 1500)); stAdd(m, stShape(hiss, stEnv([0, 0], [0.05, 0.6], [0.45, 1], [0.8, 0.3], [1.2, 0])), 0.16); stAdd(m, stBoom(2.4, r, 36), 0.9, 0.42); stAdd(m, stBoom(1.6, r, 52), 0.5, 0.72);
    const body = stRoar(12, r, 230); stShape(body, stEnv([0, 0], [0.4, 0], [0.62, 0.55], [1.5, 0.9], [3, 1], [6.2, 0.86], [9.5, 0.5], [12, 0.2])); stAdd(m, stFilt(body, 'lp', stEnv([0, 5200], [4, 4200], [7, 1900], [12, 520])), 1);
    return stFar(m, 0.25, 0.8, 900, 17, [[0.36, 0.2], [0.8, 0.12]]); } },
  rocket_burn: { loop: 5, db: -15, k: 64, make() { const r = stRnd(152); return stFilt(stRoar(5, r, 190, true), 'lp', 3600, 0.7, true); } },
  lift_door: { db: -17, fo: 0.3, k: 56, make() {   // the grating of a lift for heavy things: the motor pulls, the leaves rattle along the rail, both fall into the lock
    const r = stRnd(153), m = stNew(1.9); stAdd(m, stTo(stOut('click_1', 0, 0.3, 0.5), 0), 0.4); stAdd(m, stShape(stTone(1.2, t => 96 + 14 * Math.min(1, t * 3), [[1, 0.5], [2, 1], [3, 0.6], [5, 0.35], [8, 0.2]]), stEnv([0, 0], [0.08, 1], [1.02, 0.9], [1.2, 0])), 0.1, 0.05);
    for (let t = 0.12, i = 0; t < 1.12; t += 0.052 + r() * 0.02, i++) stAdd(m, stSteel(0.14, 620 + r() * 500, r, 0.022, 1), 0.14 + 0.16 * r() * (i % 4 ? 0.6 : 1), t); stAdd(m, stShape(stUnit(stFilt(stNoise(1.05, r), 'bp', stEnv([0, 900], [1.05, 1700]), 1.6)), stEnv([0, 0], [0.1, 0.8], [0.9, 1], [1.05, 0])), 0.1, 0.1);
    stAdd(m, stTo(stOut('steelHit_2', 0, 0.5, 0.6), 0), 0.85, 1.16); stAdd(m, stSteel(0.7, 190, r, 0.17, 0.8), 0.32, 1.17); return stFar(m, 0.25, 0.35, 2200, 9, [[0.19, 0.12]]); } },
  mortar: { db: -13, fo: 0.4, k: 56, make() {   // a tube on the ground coughs a shell up into the sky
    const r = stRnd(154), m = stNew(1.5); stAdd(m, stTone(0.5, t => 58 + 120 * Math.exp(-t * 22), [[1, 1], [2, 0.4]]).map((v, i) => v * Math.exp(-i / SR / 0.11)), 1.3); stAdd(m, stShape(stFilt(stNoise(0.3, r), 'bp', 430, 0.8), t => Math.exp(-t / 0.06)), 7); stAdd(m, stShape(stFilt(stNoise(0.3, r), 'bp', 1100, 0.8), t => Math.exp(-t / 0.025)), 4); stAdd(m, stShape(stTone(0.5, 236, [[1, 1], [2.7, 0.5]]), t => Math.exp(-t / 0.1)), 0.7, 0.01);   /* the tube rings, so that small speakers have something of it too */ return stFar(m, 0.4, 0.6, 1300, 21, [[0.27, 0.22], [0.61, 0.1]]); } },
  shell: { db: -17, fo: 0.02, k: 48, make() {   // it comes down: 2.2 seconds, then the explosion of the game
    const r = stRnd(155), sec = 2.2, w = t => 1750 - 950 * (t / sec) ** 1.6, m = stNew(sec); stAdd(m, stTone(sec, w, [[1, 1], [2, 0.18]]), 0.3); stAdd(m, stUnit(stFilt(stNoise(sec, r), 'bp', t => w(t) * 1.02, 7)), 0.5); stAdd(m, stUnit(stFilt(stNoise(sec, r), 'bp', 700, 0.7)), 0.12); return stShape(m, t => Math.min(1, t / 0.3) * (0.12 + 0.88 * (t / sec) ** 2.2)); } },
  // on the map something jumps on board: it lands on the loading floor, and a small glad sound
  find: { from: 'place, coins', db: -21, fo: 0.25, k: 48, make() { const r = stRnd(156), m = stNew(0.95); stAdd(m, stTo(stOut('place_3', 0, 0.4, 0.8), 0), 0.75); stAdd(m, stTo(stOut('coins_2', 0, 0.5, 0.9), 0), 0.12, 0.05); for (const [f, at, g] of [[523.25, 0.05, 1], [783.99, 0.14, 0.8]]) stAdd(m, stShape(stTone(0.75, f, [[1, 1], [2, 0.35], [3.01, 0.16], [5.4, 0.06]]), t => Math.min(1, t / 0.004) * Math.exp(-t / 0.17)), 0.26 * g, at); return stRoom(m, 0.12, 0.16, 3000); } },
  // somebody points at something: up for a place, down for an enemy
  ping: { db: -22, fo: 0.08, k: 48, make: () => stPing(988, 1319) }, ping_foe: { db: -21, fo: 0.08, k: 48, make: () => stPing(1319, 831) },
  chapter: { db: -18, fo: 1.1, k: 72, make() {   // low strings and a drum in D minor
    const r = stRnd(71), m = stNew(3.6); for (const [f, g, at] of [[36.71, 0.8, 0], [73.42, 1, 0], [110, 0.75, 0], [146.8, 0.5, 0.05], [174.6, 0.5, 0.75], [220, 0.32, 0.8]]) for (let v = 0; v < 5; v++) {
      const d = 3.6 - at, w = f * 2 ** ((v - 2) * 5 / 1200), p0 = r() * 6, hs = []; for (let h = 1; h < 14; h++) hs.push([h, 1 / h ** 1.25]); const x = stTone(d, t => w * (1 + 0.003 * Math.sin(2 * Math.PI * (4.8 + v * 0.2) * t + p0) * Math.min(1, t)), hs); stAdd(m, stShape(x, stEnv([0, 0], [0.16 + v * 0.02, 0.85], [0.7, 1], [2.2, 0.7], [d, 0])), g * 0.07, at + r() * 0.03); }
    let y = stFilt(m, 'lp', stEnv([0, 350], [1, 1700], [3.6, 420])); for (const [at, g] of [[0, 1], [0.76, 0.5]]) { const drum = stTone(1.6, t => 73.4 * (1 + 0.12 * Math.exp(-t * 30)), [[1, 1], [1.5, 0.5], [1.98, 0.35], [2.44, 0.2]]).map((v, i) => v * Math.exp(-i / SR / 0.42)); stAdd(drum, stShape(stFilt(stNoise(0.06, r), 'lp', 900), t => Math.exp(-t / 0.012)), 1.2); stAdd(y, drum, g * 0.4, at); } return stRoom(y, 0.5, 1.1, 1300); } },
};
async function storySound(name, c) {
  let m = c.make(); const file = (c.loop ? 'loop_' : '') + name, clean = 'highpass=f=28';
  if (c.loop) { if (m.length !== c.loop * SR) throw new Error('the loop has a wrong length'); return encode(limit(bordered(level(await loopFx(m, clean), c.db))), file, c.k || 56); }
  m = stFilt(m, 'hp', 28); const pk = peak(m); let b = m.length; while (b > 480 && Math.abs(m[b - 1]) < pk * 0.0025) b--;
  m = Float32Array.from(m.subarray(0, b)); fades(m, 0.0005, c.fo ?? 0.05); const g = lin(c.db) / loud(m); for (let i = 0; i < m.length; i++) m[i] *= g;
  return encode(limit(m, 0.8), file, c.k || 56);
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

for (const [name, c] of Object.entries(STORY)) jobs.push([(c.loop ? 'loop_' : '') + name, () => storySound(name, c), true]);
const todo = jobs.filter(([n, , story]) => only === 'story' ? story : n.includes(only)); let bytes = 0, bad = 0;   // story = only the sounds made by the computer, they need no recordings
await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) { const [n, f] = todo.shift(); try { const b = await f(); bytes += b; } catch (e) { bad++; console.log('FAILED ' + n + ': ' + e.message); } } }));
const foreign = /^(say_|copper_|cape_|mars_|count|rammer|spit|tar|gunClean)/;   // made by other tools
if (!only) for (const f of fs.readdirSync(OUT)) if (!foreign.test(f) && !jobs.some(([n]) => n + '.ogg' === f)) { fs.unlinkSync(path.join(OUT, f)); console.log('removed old ' + f); }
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
  // the short list for the credits inside the game: only what a licence asks for, and who plays the music
  const card = k => ({ title: SOURCES[k].title, by: SOURCES[k].author, licence: SOURCES[k].licence, terms: LINKS[SOURCES[k].licence] || '', page: SOURCES[k].page }), tunes = [...new Set(Object.values(MUSIC).map(c => c.f.split('/')[0]))];
  fs.writeFileSync(path.join(ROOT, 'credits.json'), JSON.stringify({ sounds: [...needed].filter(k => SOURCES[k].licence.startsWith('CC BY') && !tunes.includes(k)).map(card), music: tunes.map(card) }, null, 1) + '\n');
  const free = [...new Set([...needed].filter(k => SOURCES[k].licence === 'CC0').map(k => SOURCES[k].author))].sort((a, b) => a.localeCompare(b));
  for (const [n, c] of Object.entries(STORY)) rows.push('| ' + (c.loop ? 'loop_' : '') + n + ' | Made for this game | tools/make-audio.mjs | Own work | none | ' + (c.from ? 'made by synthesis and out of these sounds of this list: ' + c.from : 'made by synthesis, no recording') + ' |');
  const kinds = fs.readdirSync(OUT).filter(f => /^(rammer|spit|tar|gunClean)/.test(f)).length; if (kinds) rows.push('| rammer*, spit*, tar*, gunClean, ' + kinds + ' files | The Rammer, the Spitter and the Clogger | tools/make-kinds-audio.mjs | layered from the sounds above | see there | cut, slowed down, layered |');
  const spoken = f => fs.readdirSync(OUT).filter(q => f.test(q)).length, kokoro = ' | tools/make-voice.mjs | Own work, spoken by the computer with Kokoro-82M by hexgrad (Apache 2.0, https://www.apache.org/licenses/LICENSE-2.0) | https://huggingface.co/hexgrad/Kokoro-82M | no recording of a person'; rows.push('| say_*, ' + spoken(/^say_/) + ' files | Lines of the survivors and the raiders, written for this game' + kokoro + ', voices mixed, pitch moved, filtered, compressed |'); rows.push('| copper_*, cape_*, mars_*, count, ' + spoken(/^(copper_|cape_|mars_|count)/) + ' files | Voices on the radio, written for this game' + kokoro + ', voices mixed, made to sound like a radio |');
  fs.writeFileSync(path.join(ROOT, 'CREDITS.md'), '# Sound and music credits\n\nThe sounds are real recordings, the music is played by real people. What is listed under Made for this game is made by the computer, some of it out of the recordings.\n\n## These have to be named in the game\n\n' + [...people.values()].join('\n') + '\n\n## Given to everybody (CC0), with thanks\n\n' + free.join('; ') + '.\n\n## Every file\n\n| File | Title | Author | Licence | Page | What was changed |\n|---|---|---|---|---|---|\n' + rows.join('\n') + '\n');
}
console.log(jobs.length + ' files known, wrote ' + (bytes / 1048576).toFixed(2) + ' MB, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
