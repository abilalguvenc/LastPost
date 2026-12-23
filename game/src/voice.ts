// Talking to each other. Every friend is connected to the host only, so the host's computer mixes: each friend gets everybody else, as loud as they want them. The microphone is open only while the key is held.
import type { Net } from './net.ts';
interface VoiceLine { no: number; net: Net; inn: GainNode; own: GainNode; out: MediaStreamAudioDestinationNode; mix: Map<number, GainNode>; src: MediaStreamAudioSourceNode | null; el: HTMLAudioElement | null; on: boolean }
export interface Voice {
  add(no: number, net: Net): void; remove(no: number): void; stream(no: number, s: MediaStream): void;
  press(on: boolean): void;                          // the key goes down and up
  heard(no: number, on: boolean): void;              // host: a friend begins or stops
  list(l: number[]): void;                           // friend: who talks, from the host
  loud(no: number, v: number): void;                 // how loud I hear this one, 0 to 2
  mix(to: number, from: number, v: number): void;    // host: a friend wants to hear another one like this
  master(v: number): void; readonly talking: number[]; readonly open: boolean; readonly level: number;   // open = the microphone is there. level = how loud it is right now, for tests
}
export function createVoice(o: { me(): number; host(): boolean; tell(m: Record<string, unknown>): void; say(t: string, bad: boolean): void; changed(): void }): Voice {
  let ctx: AudioContext | null = null, top: GainNode, mic: GainNode, meter: AnalyserNode, vol = 0.9, stream: MediaStream | null = null, asking = false, held = false; const lines = new Map<number, VoiceLine>(), talks = new Set<number>(), late = new Map<number, number>();
  const start = (): AudioContext => { if (!ctx) { const c = ctx = new AudioContext({ latencyHint: 'interactive' }); top = c.createGain(); top.gain.value = vol; const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; top.connect(lim); lim.connect(c.destination); mic = c.createGain(); mic.gain.value = 0; meter = c.createAnalyser(); top.connect(meter); } if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); return ctx; };
  const into = (from: GainNode, no: number, l: VoiceLine): void => { const g = ctx!.createGain(); from.connect(g); g.connect(l.out); l.mix.set(no, g); };
  // a line without a word on it is switched off: no sound, no data. A little later than the last word
  const wires = (): void => { for (const l of lines.values()) { const need = [...talks].some(n => n !== l.no) && (o.host() || talks.has(o.me())); if (need) { clearTimeout(late.get(l.no)); late.delete(l.no); if (!l.on) { l.on = true; l.net.voice?.(l.out.stream.getAudioTracks()[0]); } } else if (l.on && !late.has(l.no)) late.set(l.no, setTimeout(() => { late.delete(l.no); l.on = false; l.net.voice?.(null); }, 500) as unknown as number); } };
  const say = (no: number, on: boolean): void => { if (talks.has(no) === on) return; if (on) talks.add(no); else talks.delete(no); wires(); if (o.host()) o.tell({ m: 'talking', list: [...talks] }); o.changed(); };
  const talk = (on: boolean): void => { if (!stream || !ctx) return; for (const t of stream.getTracks()) if (on) t.enabled = true; const now = ctx.currentTime; mic.gain.cancelScheduledValues(now); mic.gain.setTargetAtTime(on ? 1 : 0, now + (on ? 0 : 0.12), 0.02); if (!on) setTimeout(() => { if (!held && stream) for (const t of stream.getTracks()) t.enabled = false; }, 350); if (talks.has(o.me()) !== on) { if (!o.host()) o.tell({ m: 'talk', on }); say(o.me(), on); } };
  const ask = async (): Promise<void> => {
    if (asking) return; asking = true;
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (!lines.size) { for (const t of s.getTracks()) t.stop(); return; } stream = s; start().createMediaStreamSource(s).connect(mic); for (const t of s.getTracks()) t.enabled = false; o.say('The microphone is ready. Hold the key to talk.', false); if (held) talk(true); }
    catch (e) { const n = e instanceof Error ? e.name : ''; o.say(n === 'NotFoundError' ? 'No microphone found.' : n === 'NotAllowedError' ? 'The browser does not let the game use the microphone. Allow it in the address bar.' : 'The microphone does not answer. Maybe another program uses it.', true); } finally { asking = false; }
  };
  return {
    add(no, net) { if (typeof AudioContext === 'undefined') return;   /* then the game goes on without voices */ const c = start(), l: VoiceLine = { no, net, inn: c.createGain(), own: c.createGain(), out: c.createMediaStreamDestination(), mix: new Map(), src: null, el: null, on: false }; l.inn.connect(l.own); l.own.connect(top); into(mic, o.me(), l); if (o.host()) for (const q of lines.values()) { into(q.inn, q.no, l); into(l.inn, no, q); } lines.set(no, l); if (talks.size) wires(); },
    remove(no) { const l = lines.get(no); if (!l) return; lines.delete(no); clearTimeout(late.get(no)); late.delete(no); for (const q of lines.values()) { q.mix.get(no)?.disconnect(); q.mix.delete(no); } for (const g of l.mix.values()) g.disconnect(); mic.disconnect(); for (const q of lines.values()) { const g = q.mix.get(o.me()); if (g) mic.connect(g); } l.inn.disconnect(); l.own.disconnect(); l.src?.disconnect(); if (l.el) l.el.srcObject = null; if (!lines.size) { talks.clear(); held = false; if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; o.changed(); } else say(no, false); },
    stream(no, s) { const l = lines.get(no); if (!l || !ctx) return; l.src?.disconnect(); l.el = new Audio(); l.el.muted = true; l.el.srcObject = s; void l.el.play().catch(() => {}); /* without a player of its own Chrome keeps a voice from outside silent */ l.src = ctx.createMediaStreamSource(s); l.src.connect(l.inn); },
    press(on) { if (on === held || (on && !lines.size)) return; held = on; if (on) { start(); if (!stream) { void ask(); return; } } talk(on); },
    heard: say, list(l) { const me = talks.has(o.me()); talks.clear(); for (const n of l) if (n !== o.me()) talks.add(n); if (me) talks.add(o.me()); o.changed(); },
    loud(no, v) { const l = lines.get(no); if (l && ctx && o.host()) l.own.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }, mix(to, from, v) { const g = lines.get(to)?.mix.get(from); if (g && ctx && v >= 0 && v <= 2) g.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    master(v) { vol = v; if (ctx) top.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }, get talking() { return [...talks]; }, get open() { return !!stream; },
    get level() { if (!ctx) return 0; const b = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); },
  };
}
