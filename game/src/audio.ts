// All sound. Real recordings, and some that the computer made (see audio/CREDITS.md). Gives the game an Audio2, made from the finished files in audio/out.
import type { Audio2, Loop, SaidSfx, Sfx, Track } from './types.ts';

interface AudVoice { src: AudioBufferSourceNode; out: GainNode; name: Sfx; until: number; weight: number; at: { x: number; y: number; z: number } | null; asked: number; i: number }
interface AudLoop { src: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; level: number; stopAt: number; side: number; dull: number }
interface AudSong { track: Track; a: HTMLAudioElement; gain: GainNode; node: MediaElementAudioSourceNode; dead: boolean }
interface AudLine { who: number; src: AudioBufferSourceNode[]; out: GainNode; till: number; dead: boolean }
interface AudRule { gain: number; near: number; far: number; max: number; gap: number; vary: number; prio: number; duck?: number }

// near = full loudness up to here (m), far = silent from here on (m), max = how many at once, gap = shortest time between two (s), vary = pitch
const audRule = (gain: number, near: number, far: number, max: number, gap: number, vary: number, prio: number, duck?: number): AudRule => ({ gain, near, far, max, gap, vary, prio, duck });
const AUD_RULES: Record<Exclude<Sfx, SaidSfx>, AudRule> = {
  pistol: audRule(0.9, 5, 160, 5, 0.03, 0.03, 9, 0.35), shotgun: audRule(1, 6, 200, 4, 0.03, 0.03, 9, 0.6), smg: audRule(0.8, 5, 160, 7, 0.02, 0.03, 9, 0.35), rifle: audRule(0.92, 6, 220, 7, 0.02, 0.03, 9, 0.45),
  guardShot: audRule(0.6, 5, 140, 6, 0.03, 0.06, 5), turret: audRule(0.6, 5, 140, 6, 0.03, 0.04, 5),
  dry: audRule(1, 3, 20, 1, 0.08, 0.03, 8), magOut: audRule(1, 3, 20, 2, 0.05, 0.03, 8), magIn: audRule(1, 3, 20, 2, 0.05, 0.03, 8), pump: audRule(1, 3, 25, 2, 0.05, 0.03, 8), shove: audRule(0.9, 3, 30, 2, 0.05, 0.06, 7),
  hitFlesh: audRule(0.7, 4, 60, 5, 0.025, 0.1, 5), headshot: audRule(0.9, 6, 80, 4, 0.03, 0.06, 7), hitWood: audRule(0.6, 4, 50, 4, 0.03, 0.1, 3), hitMetal: audRule(0.6, 4, 60, 4, 0.03, 0.08, 3), hitGround: audRule(0.5, 4, 40, 3, 0.04, 0.12, 2),
  growl: audRule(0.8, 3, 45, 5, 0.12, 0.12, 2), attack: audRule(0.9, 3, 55, 6, 0.06, 0.1, 5), die: audRule(0.8, 3, 60, 5, 0.05, 0.1, 4),
  crierScream: audRule(1, 12, 260, 2, 0.5, 0.04, 9, 0.35), vaulterScreech: audRule(1, 8, 130, 2, 0.2, 0.06, 8), vaulterLand: audRule(1, 5, 60, 2, 0.1, 0.06, 7), gasserGurgle: audRule(0.9, 4, 55, 2, 0.3, 0.08, 6), gasserBurst: audRule(1, 7, 120, 2, 0.1, 0.05, 8, 0.25),
  rammerBellow: audRule(1, 12, 200, 2, 0.4, 0.05, 9, 0.3), rammerCharge: audRule(0.9, 8, 120, 2, 0.2, 0.05, 8), rammerHit: audRule(1, 10, 180, 2, 0.1, 0.05, 9, 0.4), spitterCough: audRule(0.9, 7, 110, 2, 0.3, 0.08, 8), spitLand: audRule(0.7, 5, 70, 3, 0.05, 0.1, 6), tarRattle: audRule(0.9, 7, 110, 2, 0.3, 0.06, 8), tarLand: audRule(0.8, 6, 90, 2, 0.05, 0.08, 7), gunClean: audRule(0.8, 5, 50, 1, 0.2, 0.05, 7),
  wreckerRoar: audRule(1, 12, 260, 2, 0.5, 0.04, 9, 0.4), wreckerStep: audRule(1, 7, 90, 3, 0.1, 0.05, 7), wreckerSmash: audRule(1, 9, 160, 2, 0.1, 0.04, 9, 0.4),
  wallHit: audRule(0.8, 5, 90, 6, 0.05, 0.1, 4), steelHit: audRule(0.8, 5, 100, 5, 0.05, 0.08, 4), wallBreak: audRule(1, 22, 400, 3, 0.08, 0.05, 10, 0.4), explosion: audRule(1, 14, 420, 4, 0.05, 0.06, 10, 0.75),
  glass: audRule(0.9, 5, 70, 3, 0.05, 0.08, 5), fireStart: audRule(0.9, 5, 70, 3, 0.1, 0.06, 6), clockRing: audRule(0.9, 6, 110, 2, 0.3, 0.02, 8),
  hurt: audRule(0.9, 3, 40, 1, 0.25, 0.05, 9), down: audRule(1, 4, 50, 2, 0.3, 0.03, 9), heal: audRule(1, 3, 25, 1, 0.3, 0.04, 8), step: audRule(0.8, 2, 22, 4, 0.09, 0.08, 2), stepMud: audRule(0.8, 2, 22, 4, 0.09, 0.08, 2), jump: audRule(0.9, 2, 20, 1, 0.1, 0.05, 3), land: audRule(0.9, 3, 25, 2, 0.1, 0.06, 3),
  // the gate shuts and opens, the radio of the post is switched on: in your head. hordeCry stands 60 m out where they come from, railAlarm at the post
  nightfall: audRule(1, 5, 60, 1, 1, 0, 10), sunrise: audRule(1, 5, 60, 1, 1, 0, 10), radioOn: audRule(1, 5, 30, 1, 1, 0, 9), hordeCry: audRule(1, 45, 600, 2, 0.5, 0.04, 9, 0.2), railAlarm: audRule(0.9, 14, 260, 1, 1, 0.02, 10, 0.3),
  generatorStop: audRule(1, 6, 130, 1, 0.5, 0.02, 9), dog: audRule(0.8, 30, 600, 1, 4, 0.05, 1),
  click: audRule(0.9, 5, 30, 2, 0.03, 0.05, 9), paper: audRule(1, 5, 30, 2, 0.05, 0.06, 9), stamp: audRule(1, 5, 30, 2, 0.05, 0.03, 10), deny: audRule(1, 5, 30, 1, 0.08, 0.02, 9), hammer: audRule(0.8, 5, 60, 3, 0.06, 0.08, 5), place: audRule(1, 5, 60, 3, 0.05, 0.06, 7), coins: audRule(1, 5, 30, 2, 0.08, 0.06, 8), radio: audRule(1, 5, 30, 1, 0.2, 0.02, 9),
  heli_hit: audRule(1, 16, 320, 2, 0.3, 0.04, 9, 0.3), heli_crash: audRule(1, 25, 600, 2, 0.5, 0.03, 10, 0.7), truck_start: audRule(0.9, 7, 120, 2, 0.5, 0.03, 8), ship_horn: audRule(1, 40, 900, 1, 1, 0, 10, 0.4), ship_start: audRule(1, 12, 200, 1, 1, 0, 9),
  raider_shout: audRule(0.9, 6, 110, 3, 0.35, 0.07, 6), raider_hurt: audRule(0.85, 4, 70, 3, 0.1, 0.08, 5), raider_flee: audRule(0.9, 6, 100, 2, 0.4, 0.06, 6), bullet_crack: audRule(0.8, 4, 40, 4, 0.04, 0.08, 7), ricochet: audRule(0.7, 5, 70, 3, 0.08, 0.12, 4),
  part_up: audRule(1, 4, 40, 1, 0.2, 0.03, 8), radio_call: audRule(1, 5, 30, 1, 0.5, 0.03, 9), chapter: audRule(1, 5, 60, 1, 1, 0, 10),
  mortar: audRule(1, 16, 320, 2, 0.2, 0.05, 9, 0.2), shell: audRule(1, 14, 170, 3, 0.1, 0.04, 9), rocket_start: audRule(1, 60, 2500, 1, 1, 0, 10, 0.5), lift_door: audRule(1, 6, 90, 2, 0.3, 0.03, 8), find: audRule(1, 5, 30, 1, 0.1, 0.02, 8), ping: audRule(1, 5, 30, 2, 0.05, 0, 9), ping_foe: audRule(1, 5, 30, 2, 0.05, 0, 9),
};
// voices on the radio, spoken for the films. They go the way of the spoken lines: the slider for voices counts for them, the music steps back, and they are unpacked when they are needed
const AUD_SAID = /^(copper_|cape_radio$|mars_voice$|count$)/;
// how loud a loop is at level 1, how fast it follows (s), distances as above
const AUD_LOOPS: Record<Loop, { gain: number; ease: number; near: number; far: number }> = {
  crowdFar: { gain: 1.3, ease: 0.7, near: 30, far: 500 }, crowdNear: { gain: 0.95, ease: 0.4, near: 8, far: 120 }, fire: { gain: 0.9, ease: 0.3, near: 4, far: 50 }, wind: { gain: 1.8, ease: 1, near: 10, far: 500 },
  heartbeat: { gain: 1.1, ease: 0.25, near: 5, far: 50 }, generator: { gain: 0.7, ease: 0.3, near: 4, far: 60 }, birds: { gain: 1.4, ease: 1, near: 10, far: 500 }, gas: { gain: 0.8, ease: 0.3, near: 4, far: 45 },
  heli_loop: { gain: 1, ease: 0.3, near: 16, far: 350 }, heli_far: { gain: 1.2, ease: 0.8, near: 80, far: 1200 }, truck_loop: { gain: 0.8, ease: 0.3, near: 7, far: 130 }, ship_loop: { gain: 0.8, ease: 0.6, near: 10, far: 180 },
  pump_loop: { gain: 0.8, ease: 0.3, near: 6, far: 110 }, weld_loop: { gain: 1, ease: 0.4, near: 6, far: 70 }, sea_loop: { gain: 1.4, ease: 1, near: 15, far: 300 }, rocket_burn: { gain: 1, ease: 0.8, near: 60, far: 2500 },
};
// at night a louder track comes at once, a calmer one only after it was asked for this long (s). A piece that comes back soon goes on where it stopped
const AUD_NIGHT: Partial<Record<Track, number>> = { quiet: 0, tension: 1, horde: 2, wrecker: 3 }, AUD_CALM = 5, AUD_RESUME = 120;
const AUD_VOICES = 40, AUD_FADE = 2, AUD_SEAM = 2.5, AUD_PAD = 0.1;
// spoken lines: from this distance on (m) they come over the radio instead of through the air, so many stay unpacked, the pause between two files (s)
const AUD_BY_RADIO = 14, AUD_KEEP = 40, AUD_BREATH = 0.06;
// words have to be understood while the guns go off: so much louder than their files. The small radios make everything louder by themselves, and from a place it spreads over both ears and loses some. Measured with tools/loud.mjs
const AUD_SAY = 1.5, AUD_SAY_RADIO = 0.34, AUD_SAY_NEAR = 1.25;

export function createAudio(files: Record<string, string>): Audio2 {
  let ctx: AudioContext | null = null, starting: Promise<void> | null = null, ready = false;
  let master: GainNode, fxBus: GainNode, loopBus: GainNode, loopDuck: GainNode, musicBus: GainNode, musicDuck: GainNode, radioIn: GainNode, lineBus: GainNode, lineDuck: GainNode, lineRadio: GainNode;
  let volAll = 0.8, volMusic = 0.6, volLines = 0.9, want: Track = 'none', song: AudSong | null = null;
  const ear = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
  const bufs = new Map<string, AudioBuffer[]>(), loopBufs = new Map<Loop, AudioBuffer>(), urls = new Map<Track, string>();
  const last = new Map<Sfx, { i: number; t: number }>(), voices: AudVoice[] = [], loops = new Map<Loop, AudLoop>(), pending = new Map<Loop, number>();
  const left = new Map<Track, { pos: number; t: number }>(); let calmFrom = -1, calmTimer = 0, lateTimer = 0;
  const lines = new Map<number, AudLine>(), lineFiles = new Map<string, { sec: number; ready: Promise<AudioBuffer> }>();

  const ok = (n: number): boolean => Number.isFinite(n);
  const clamp = (n: number, a: number, b: number): number => (n < a ? a : n > b ? b : n);
  const loudness = (v: number): number => { const c = clamp(ok(v) ? v : 0, 0, 1); return c * c; };   // the ear hears a square curve as even steps

  function bytes(b64: string): Uint8Array<ArrayBuffer> {
    const pure = b64.startsWith('data:') ? b64.slice(b64.indexOf(',') + 1) : b64;
    const fast = (Uint8Array as unknown as { fromBase64?: (t: string) => Uint8Array<ArrayBuffer> }).fromBase64; if (fast) return fast.call(Uint8Array, pure);
    const s = atob(pure), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }

  // where a sound is, seen from the ear: loudness, left and right, and how dull it is
  function place(at: { x: number; y: number; z: number }, near: number, far: number): { gain: number; pan: number; tone: number } {
    const dx = at.x - ear.x, dy = at.y - ear.y, dz = at.z - ear.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!ok(d)) return { gain: 0, pan: 0, tone: 20000 };
    const edge = clamp((far - d) / (far * 0.35), 0, 1), gain = d <= near ? 1 : Math.pow(near / d, 0.9) * edge;
    const flat = Math.sqrt(dx * dx + dz * dz), side = flat < 0.01 ? 0 : (dx * -ear.fz + dz * ear.fx) / flat, front = flat < 0.01 ? 1 : (dx * ear.fx + dz * ear.fz) / flat;
    let tone = 20000 / (1 + Math.pow(Math.max(0, d - near * 0.5) / 26, 1.25));
    if (front < 0) tone *= 1 + front * 0.35;                              // behind you is a little duller
    return { gain, pan: side * 0.85 * clamp(flat / 2.5, 0, 1), tone: clamp(tone, 350, 20000) };
  }

  function duck(amount: number): void {   // close shots push the music and the crowd down for a moment
    if (!ctx) return; const t = ctx.currentTime;
    for (const [n, k] of [[musicDuck, 0.55], [loopDuck, 0.45]] as [GainNode, number][]) { const g = n.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amount * k, t, 0.012); g.setTargetAtTime(1, t + 0.12, 0.28); }
  }

  const gain0 = (c: AudioContext, v: number): GainNode => { const g = c.createGain(); g.gain.value = v; return g; };
  function build(c: AudioContext): void {
    const gain = (v: number, to: AudioNode): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -5; limit.knee.value = 4; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.12;
    // last stop: straight up to 0.85, then a soft bend that never passes 0.99. Without it many shots at once would crackle
    const half = gain0(c, 0.5), top = c.createWaveShaper(), bend = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); bend[i] = Math.sign(x) * (a <= 0.85 ? a : 0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14)); } top.curve = bend;
    limit.connect(half); half.connect(top); top.connect(c.destination);
    master = gain(loudness(volAll), limit); fxBus = gain(1, master); loopDuck = gain(1, master); loopBus = gain(1, loopDuck); musicDuck = gain(1, master); lineDuck = gain(1, musicDuck); musicBus = gain(loudness(volMusic), lineDuck); lineBus = gain(loudness(volLines) * AUD_SAY, master);
    // the old radio in the post, and the small ones our people carry: a narrow band, a nasal bump and a slightly overdriven small speaker
    const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    const speaker = (to: AudioNode): GainNode => {
      const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), mid = c.createBiquadFilter(), sh = c.createWaveShaper(), mono = c.createGain(), first = c.createGain();
      mono.channelCount = 1; mono.channelCountMode = 'explicit'; hp.type = 'highpass'; hp.frequency.value = 380; lp.type = 'lowpass'; lp.frequency.value = 3100; mid.type = 'peaking'; mid.frequency.value = 1300; mid.Q.value = 0.9; mid.gain.value = 5; sh.curve = curve;
      first.connect(mono); mono.connect(hp); hp.connect(sh); sh.connect(mid); mid.connect(lp); lp.connect(to); return first;
    };
    radioIn = speaker(gain(0.6, musicBus)); lineRadio = speaker(gain(AUD_SAY_RADIO, lineBus));
  }

  async function load(c: AudioContext): Promise<void> {
    const work: Promise<void>[] = [], found = new Map<string, { n: number; b: AudioBuffer }[]>();
    for (const [name, data] of Object.entries(files)) {
      if (typeof data !== 'string' || !data) continue;
      if (name.startsWith('music_') || name.startsWith('say_') || AUD_SAID.test(name)) continue;  // music and everything spoken is unpacked when it is first asked for
      work.push((async () => {
        try {
          const b = await c.decodeAudioData(bytes(data).buffer);
          if (name.startsWith('loop_')) { loopBufs.set(name.slice(5) as Loop, b); return; }
          const m = /^(.*?)(?:_(\d+))?$/.exec(name), key = m ? m[1] : name, list = found.get(key) ?? []; list.push({ n: m && m[2] ? +m[2] : 0, b }); found.set(key, list);
        } catch { /* a broken file stays silent */ }
      })());
    }
    await Promise.all(work);
    for (const [k, l] of found) bufs.set(k, l.sort((p, q) => p.n - q.n).map(x => x.b));
  }

  function endVoice(v: AudVoice, now: number): void {
    v.out.gain.cancelScheduledValues(now); v.out.gain.setTargetAtTime(0, now, 0.012);
    try { v.src.stop(now + 0.06); } catch { /* already over */ }
    const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1);
  }

  function play(name: Sfx, at?: { x: number; y: number; z: number } | null, gain = 1, rate = 1): void {
    if (AUD_SAID.test(name)) { if (!line(-2, [name], at, gain, rate) && name !== 'count') play('radio_call', at, gain); return; }   // voices switched off, or not here yet over a slow line: the noise of the radio still says that somebody calls
    if (!ctx || !ready || ctx.state !== 'running' || !ok(gain) || gain <= 0 || !ok(rate)) return;   // while the browser holds the sound back, nothing may pile up
    const list = bufs.get(name), rule = AUD_RULES[name as Exclude<Sfx, SaidSfx>]; if (!list || !list.length || !rule) return;
    const now = ctx.currentTime, before = last.get(name); if (before && now - before.t < rule.gap) return;
    const p = at ? place(at, rule.near, rule.far) : null, vol = rule.gain * clamp(gain, 0, 3) * (p ? p.gain : 1); if (vol < 0.004) return;
    let same0 = -1;
    if (name === 'explosion' && at) for (const v of [...voices]) if (v.name === 'clockRing' && v.at && Math.hypot(v.at.x - at.x, v.at.z - at.z) < 4) endVoice(v, now);   // the clock is gone
    if (name === 'clockRing' && at) for (const v of [...voices]) if (v.name === name && v.at && v.until > now + 0.25) {
      if (Math.hypot(v.at.x - at.x, v.at.z - at.z) < 1.5) return;                                     // this clock is ringing already
      if (v.asked < 0.7) { same0 = v.i; endVoice(v, now); }                                           // it was in the hand and has now landed: same clock, new place
    }
    // make room: first among sounds of the same name, then among all, always the least important one
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i].until <= now) voices.splice(i, 1);
    const weight = rule.prio + Math.min(1, vol), same = voices.filter(v => v.name === name);
    if (same.length >= rule.max) { const low = same.reduce((a, b) => (b.weight < a.weight ? b : a)); if (low.weight > weight + 0.25) return; endVoice(low, now); }
    if (voices.length >= AUD_VOICES) { const low = voices.reduce((a, b) => (b.weight < a.weight ? b : a)); if (low.weight > weight) return; endVoice(low, now); }
    let i = Math.floor(Math.random() * list.length); if (before && list.length > 1 && i === before.i) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    if (same0 >= 0 && same0 < list.length) i = same0;
    last.set(name, { i, t: now });
    const src = ctx.createBufferSource(), out = ctx.createGain(); src.buffer = list[i];
    const speed = clamp(rate, 0.25, 4) * (1 + (Math.random() * 2 - 1) * rule.vary); src.playbackRate.value = speed;
    out.gain.value = vol * (0.92 + Math.random() * 0.16);
    let end: AudioNode = src;
    if (p) {
      if (p.tone < 18000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.tone; f.Q.value = 0.3; end.connect(f); end = f; }
      const s = ctx.createStereoPanner(); s.pan.value = p.pan; end.connect(s); end = s;
    }
    end.connect(out); out.connect(fxBus);
    const v: AudVoice = { src, out, name, until: now + list[i].duration / speed, weight, at: at ? { x: at.x, y: at.y, z: at.z } : null, asked: gain, i }; voices.push(v);
    src.onended = () => { const k = voices.indexOf(v); if (k >= 0) voices.splice(k, 1); out.disconnect(); };
    src.start(now);
    if (rule.duck && vol > 0.3) duck(rule.duck * Math.min(1, vol));
  }

  // the length stands in the last page of an Ogg file (samples at 48 kHz), so it is known before the file is unpacked
  function oggSec(u: Uint8Array): number { for (let i = u.length - 27; i >= 0; i--) if (u[i] === 79 && u[i + 1] === 103 && u[i + 2] === 103 && u[i + 3] === 83) return Math.max(0, (u[i + 6] + u[i + 7] * 256 + u[i + 8] * 65536 + u[i + 9] * 16777216 - 312) / 48000); return 0; }
  function lineFile(c: AudioContext, name: string): { sec: number; ready: Promise<AudioBuffer> } | null {
    let q = lineFiles.get(name); if (q) { lineFiles.delete(name); lineFiles.set(name, q); return q; }   // used again: to the end of the row
    const data = files[name]; if (typeof data !== 'string' || !data) return null; const u = bytes(data), sec = oggSec(u); q = { sec, ready: c.decodeAudioData(u.buffer) }; q.ready.catch(() => { /* a broken file stays silent */ });
    lineFiles.set(name, q); if (lineFiles.size > AUD_KEEP) lineFiles.delete(lineFiles.keys().next().value as string); return q;
  }
  function hush(who?: number): void {
    if (!ctx) return; const now = ctx.currentTime; for (const [k, l] of [...lines]) { if (who !== undefined && k !== who) continue; lines.delete(k); l.dead = true; l.out.gain.cancelScheduledValues(now); l.out.gain.setTargetAtTime(0, now, 0.015); for (const s of l.src) try { s.stop(now + 0.08); } catch { /* over */ } }
  }
  // somebody says something: these files one after the other. Near you it comes through the air, further away over the radio, always as loud. air = raiders have no radio of ours, one hears them shout from far away
  function line(who: number, names: string[], at?: { x: number; y: number; z: number } | null, gain = 1, rate = 1, air = false): number {
    if (!ctx || !ready || ctx.state !== 'running' || !ok(gain) || gain <= 0 || !ok(rate) || volLines <= 0) return 0;
    const c = ctx, now = c.currentTime, list = names.map(n => lineFile(c, n)).filter(q => q !== null); if (!list.length) return 0; hush(who);
    const speed = clamp(rate, 0.8, 1.25), far = !!at && !air && Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) > AUD_BY_RADIO, p = at && !far ? place(at, air ? 14 : 8, air ? 130 : 60) : null, out = gain0(c, clamp(gain, 0, 2) * (p ? p.gain * AUD_SAY_NEAR : 1));
    if (far) out.connect(lineRadio); else if (p) { const f = c.createBiquadFilter(), s = c.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = p.tone; f.Q.value = 0.3; s.pan.value = p.pan; out.connect(f); f.connect(s); s.connect(lineBus); } else out.connect(lineBus);
    const sec = list.reduce((a, q) => a + q.sec / speed, AUD_BREATH * (list.length - 1)), l: AudLine = { who, src: [], out, till: now + sec, dead: false }; lines.set(who, l);
    void Promise.all(list.map(q => q.ready)).then(bufs => {
      if (l.dead || c.currentTime - now > 0.8) { out.disconnect(); return; } let t = c.currentTime + 0.005;   // too late is worse than nothing
      for (const b of bufs) { const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = speed; s.connect(out); s.start(t); t += b.duration / speed + AUD_BREATH; l.src.push(s); }
      l.src[l.src.length - 1].onended = () => { out.disconnect(); if (lines.get(who) === l) lines.delete(who); };
    }).catch(() => { if (lines.get(who) === l) lines.delete(who); });
    const g = lineDuck.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0.6, now, 0.06); let till = now; for (const q of lines.values()) till = Math.max(till, q.till); g.setTargetAtTime(1, till, 0.25); return sec;
  }

  function loop(name: Loop, level: number, at?: { x: number; y: number; z: number } | null): void {
    if (!ctx || !ready) { if (!at) pending.set(name, level); return; } const def = AUD_LOOPS[name], buf = loopBufs.get(name); if (!def || !buf) return;
    const now = ctx.currentTime, p = at ? place(at, def.near, def.far) : null, lv = clamp(ok(level) ? level : 0, 0, 1) * def.gain * (p ? p.gain : 1);
    let l = loops.get(name);
    if (!l) {
      if (lv < 0.003) return;
      const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), gain = ctx.createGain();
      // the files carry 0.1 s of the other side at both ends, so the jump lies inside clean sound
      const len = Math.max(0.5, Math.round(buf.duration - 2 * AUD_PAD)); src.buffer = buf; src.loop = true; src.loopStart = AUD_PAD / 2; src.loopEnd = Math.min(buf.duration, AUD_PAD / 2 + len);
      tone.type = 'lowpass'; tone.frequency.value = p ? p.tone : 20000; tone.Q.value = 0.3; pan.pan.value = p ? p.pan : 0; gain.gain.value = 0;
      src.connect(tone); tone.connect(pan); pan.connect(gain); gain.connect(loopBus); src.start(now, AUD_PAD / 2 + Math.random() * len);
      l = { src, gain, tone, pan, level: -1, stopAt: 0, side: p ? p.pan : 0, dull: p ? p.tone : 20000 }; loops.set(name, l);
    }
    if (Math.abs(lv - l.level) > 0.002 || (lv === 0 && l.level !== 0)) { l.gain.gain.setTargetAtTime(lv, now, def.ease / 2); l.level = lv; }
    if (p) { if (Math.abs(p.pan - l.side) > 0.01) { l.side = p.pan; l.pan.pan.setTargetAtTime(p.pan, now, 0.08); } if (Math.abs(p.tone - l.dull) > l.dull * 0.02) { l.dull = p.tone; l.tone.frequency.setTargetAtTime(p.tone, now, 0.1); } } else if (l.dull < 19000 || l.side !== 0) { l.dull = 20000; l.side = 0; l.pan.pan.setTargetAtTime(0, now, 0.1); l.tone.frequency.setTargetAtTime(20000, now, 0.1); }
    if (lv < 0.003) { if (!l.stopAt) l.stopAt = now + def.ease * 4; else if (now > l.stopAt) { try { l.src.stop(); } catch { /* over */ } l.gain.disconnect(); loops.delete(name); } } else l.stopAt = 0;
  }

  function endSong(s: AudSong, sec: number): void {
    if (!ctx || s.dead) return; s.dead = true; const t = ctx.currentTime, g = s.gain.gain; left.set(s.track, { pos: s.a.currentTime, t });
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec);
    setTimeout(() => { s.a.pause(); s.a.removeAttribute('src'); s.a.load(); s.node.disconnect(); s.gain.disconnect(); }, sec * 1000 + 120);
  }
  function startSong(track: Track, sec: number, from = 0): AudSong | null {
    if (!ctx || track === 'none') return null; let url = urls.get(track);
    if (!url) { const data = files['music_' + track]; if (typeof data !== 'string' || !data) { clearTimeout(lateTimer); lateTimer = setTimeout(() => { try { if (want === track && !song) music(track); } catch { /* no music then */ } }, 1000); return null; }   /* the music comes last over a slow line, it may still be on its way */ try { url = URL.createObjectURL(new Blob([bytes(data)], { type: 'audio/ogg' })); } catch { return null; } urls.set(track, url); }
    const a = new Audio(); a.preload = 'auto'; a.src = url; if (from > 0) a.currentTime = from;
    const node = ctx.createMediaElementSource(a), gain = ctx.createGain(), t = ctx.currentTime; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + sec);
    node.connect(gain); gain.connect(track === 'day' ? radioIn : musicBus);
    const s: AudSong = { track, a, gain, node, dead: false };
    // near the end the same piece begins again underneath, so the music never stops hard
    const again = (): void => { if (s.dead || song !== s) return; song = startSong(track, 0.4); s.dead = true; setTimeout(() => { a.pause(); a.removeAttribute('src'); a.load(); node.disconnect(); gain.disconnect(); }, AUD_SEAM * 1000 + 400); };
    a.addEventListener('timeupdate', () => { if (ok(a.duration) && a.duration > 10 && a.duration - a.currentTime < AUD_SEAM) again(); }); a.addEventListener('ended', again);
    a.play().catch(() => { /* the browser holds it back until the next click */ });
    return s;
  }
  function music(track: Track): void {
    want = track; if (!ctx || !ready) return; const t = ctx.currentTime;
    const is = song && !song.dead ? AUD_NIGHT[song.track] : undefined, to = AUD_NIGHT[track];
    if (is !== undefined && to !== undefined && to < is) {   // calmer: wait, the next group may be at the wall in a moment
      if (calmFrom < 0) calmFrom = t;
      if (t - calmFrom < AUD_CALM) { if (!calmTimer) calmTimer = setTimeout(() => { calmTimer = 0; try { music(want); } catch { /* no music then */ } }, (AUD_CALM - (t - calmFrom)) * 1000 + 50); return; }
    }
    calmFrom = -1;
    if (song && song.track === track && !song.dead) { if (song.a.paused && ctx.state === 'running') song.a.play().catch(() => {}); return; }
    if (song) endSong(song, AUD_FADE); const old = left.get(track), from = old && to !== undefined && t - old.t < AUD_RESUME && old.pos < 45 ? old.pos : 0; song = track === 'none' ? null : startSong(track, AUD_FADE, from);
  }

  return {
    start(): Promise<void> {
      if (starting) { if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {}); return starting; }
      starting = (async () => {
        try {
          const c = new AudioContext({ latencyHint: 'interactive' }); void c.resume().catch(() => {}); build(c); await load(c); ctx = c; ready = true; music(want); for (const [n, v] of pending) loop(n, v); pending.clear();
        } catch { /* no sound device: the game goes on in silence */ }
      })();
      return starting;
    },
    volume(all, mus, say) {
      if (ok(all)) volAll = all; if (ok(mus)) volMusic = mus; if (say !== undefined && ok(say)) volLines = say; if (!ctx) return; const t = ctx.currentTime;
      master.gain.setTargetAtTime(loudness(volAll), t, 0.04); musicBus.gain.setTargetAtTime(loudness(volMusic), t, 0.04); lineBus.gain.setTargetAtTime(loudness(volLines) * AUD_SAY, t, 0.04);
    },
    ear(x, y, z, fx, fz) { if (!ok(x + y + z + fx + fz)) return; const l = Math.hypot(fx, fz) || 1; ear.x = x; ear.y = y; ear.z = z; ear.fx = fx / l; ear.fz = fz / l; },
    play(name, at, gain, rate) { try { play(name, at, gain, rate); } catch { /* sound must never stop the game */ } },
    loop(name, level, at) { try { loop(name, level, at); } catch { /* same */ } },
    music(track) { try { music(track); } catch { /* same */ } },
    line(who, names, at, gain, rate, air) { try { return line(who, names, at, gain, rate, air); } catch { return 0; } },
    hush(who) { try { hush(who); } catch { /* same */ } },
  };
}
