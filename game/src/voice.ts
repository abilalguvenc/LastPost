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
  master(v: number): void; readonly talking: number[]; readonly open: boolean; readonly level: number;   // open = the microphone is there. level = how loud the others are right now, for tests
  readonly asking: boolean;                          // the browser is showing its question about the microphone
  readonly own: number;                              // how loud the microphone is right now, -1 = off
  test(on: boolean): Promise<string | { id: string; name: string }[]>; change(): Promise<string | { id: string; name: string }[]>;   // the row in the settings: a text says what is wrong, else the microphones there are
  wake(): void;                                      // a browser lets nothing sound before the first click
}
export function createVoice(o: { me(): number; host(): boolean; tell(m: Record<string, unknown>): void; say(t: string, bad: boolean): void; changed(): void; mic(): string }): Voice {
  let ctx: AudioContext | null = null, top: GainNode, mic: GainNode, meter: AnalyserNode, vol = 0.9, stream: MediaStream | null = null, src: MediaStreamAudioSourceNode | null = null, ear: AnalyserNode, asking = false, held = false, testing = false, watch = 0, quietAt = -1e9; const lines = new Map<number, VoiceLine>(), talks = new Set<number>(), late = new Map<number, number>();
  const start = (): AudioContext => { if (!ctx) { const c = ctx = new AudioContext({ latencyHint: 'interactive' }); top = c.createGain(); top.gain.value = vol; const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; top.connect(lim); lim.connect(c.destination); mic = c.createGain(); mic.gain.value = 0; meter = c.createAnalyser(); top.connect(meter); ear = c.createAnalyser(); } if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); return ctx; };
  const into = (from: GainNode, no: number, l: VoiceLine): void => { const g = ctx!.createGain(); from.connect(g); g.connect(l.out); l.mix.set(no, g); };
  // a line without a word on it is switched off: no sound, no data. A little later than the last word
  const wires = (): void => { for (const l of lines.values()) { const need = [...talks].some(n => n !== l.no) && (o.host() || talks.has(o.me())); if (need) { clearTimeout(late.get(l.no)); late.delete(l.no); if (!l.on) { l.on = true; l.net.voice?.(l.out.stream.getAudioTracks()[0]); } } else if (l.on && !late.has(l.no)) late.set(l.no, setTimeout(() => { late.delete(l.no); l.on = false; l.net.voice?.(null); }, 500) as unknown as number); } };
  const say = (no: number, on: boolean): void => { if (talks.has(no) === on) return; if (on) talks.add(no); else talks.delete(no); wires(); if (o.host()) o.tell({ m: 'talking', list: [...talks] }); o.changed(); };
  const loudness = (a: AnalyserNode): number => { const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };
  const shut = (): void => { clearInterval(watch); src?.disconnect(); src = null; if (stream) for (const t of stream.getTracks()) { t.onended = null; t.stop(); } stream = null; };
  // somebody talks for a while and nothing at all comes in: the wrong microphone, or it is switched off
  const listen = (on: boolean): void => { clearInterval(watch); if (!on) return; let n = 0, most = 0; watch = setInterval(() => { most = Math.max(most, loudness(ear)); if (most > 0.0004) clearInterval(watch); else if (++n > 25) { clearInterval(watch); if (performance.now() - quietAt > 30000) { quietAt = performance.now(); o.say('Your microphone is silent. Choose another one under Settings, Microphone.', true); } } }, 100) as unknown as number; };
  const talk = (on: boolean): void => { if (!stream || !ctx) return; listen(on); for (const t of stream.getTracks()) if (on) t.enabled = true; const now = ctx.currentTime; mic.gain.cancelScheduledValues(now); mic.gain.setTargetAtTime(on ? 1 : 0, now + (on ? 0 : 0.12), 0.02); if (!on) setTimeout(() => { if (!held && !testing && stream) for (const t of stream.getTracks()) t.enabled = false; }, 350); if (talks.has(o.me()) !== on) { if (!o.host()) o.tell({ m: 'talk', on }); say(o.me(), on); } };
  // opens the microphone. '' = it is there, else what is wrong, in plain words
  const ask = async (): Promise<string> => {
    if (stream) return ''; if (asking) return 'The browser is still asking. Its question is at the top of the window, choose Allow.'; if (!navigator.mediaDevices?.getUserMedia) return 'This browser gives the game no microphone. Take Chrome or Edge.'; asking = true;
    try {
      const wish = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, id = o.mic(), get = (audio: MediaTrackConstraints): Promise<MediaStream> => navigator.mediaDevices.getUserMedia({ audio }); let s: MediaStream; try { s = await get(id ? { ...wish, deviceId: { exact: id } } : wish); } catch (e) { if (!id || (e instanceof Error && e.name === 'NotAllowedError')) throw e; s = await get(wish); }   // the chosen one is not plugged in: take any
      if (!lines.size && !testing) { for (const t of s.getTracks()) t.stop(); return 'Nobody is on the line any more.'; } const c = start(); stream = s; src = c.createMediaStreamSource(s); src.connect(mic); src.connect(ear); for (const t of s.getTracks()) { t.enabled = testing; t.onended = () => { if (stream !== s) return; if (held) talk(false); shut(); o.say('The microphone is gone. Plug it in and hold the key again.', true); }; } return '';
    } catch (e) {
      const n = e instanceof Error ? e.name : '', m = e instanceof Error ? e.message : ''; return n === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : n !== 'NotAllowedError' && n !== 'SecurityError' ? 'The microphone does not answer. Maybe another program uses it.' : /system/i.test(m) ? 'Windows does not let the browser use the microphone. Switch it on in Windows under Settings, Privacy, Microphone.' : /dismissed/i.test(m) ? 'The question of the browser was closed. Try again and choose Allow.' : 'The browser blocks the microphone for this game. Click the sign beside the address (in the game window: the three dots at the top), allow the microphone and try again.';
    } finally { asking = false; }
  };
  const devices = async (): Promise<{ id: string; name: string }[]> => { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').map((d, i) => ({ id: d.deviceId, name: d.label || 'Microphone ' + (i + 1) })); } catch { return []; } };
  // whoever has allowed it once does not wait for the microphone at the first word
  const early = async (): Promise<void> => { try { const p = await navigator.permissions.query({ name: 'microphone' as PermissionName }); if (p.state === 'granted' && lines.size) await ask(); } catch { /* then the key asks */ } };
  return {
    add(no, net) { if (typeof AudioContext === 'undefined') return;   /* then the game goes on without voices */ const c = start(), l: VoiceLine = { no, net, inn: c.createGain(), own: c.createGain(), out: c.createMediaStreamDestination(), mix: new Map(), src: null, el: null, on: false }; l.inn.connect(l.own); l.own.connect(top); into(mic, o.me(), l); if (o.host()) for (const q of lines.values()) { into(q.inn, q.no, l); into(l.inn, no, q); } lines.set(no, l); if (talks.size) wires(); void early(); },
    remove(no) { const l = lines.get(no); if (!l) return; lines.delete(no); clearTimeout(late.get(no)); late.delete(no); for (const q of lines.values()) { q.mix.get(no)?.disconnect(); q.mix.delete(no); } for (const g of l.mix.values()) g.disconnect(); mic.disconnect(); for (const q of lines.values()) { const g = q.mix.get(o.me()); if (g) mic.connect(g); } l.inn.disconnect(); l.own.disconnect(); l.src?.disconnect(); if (l.el) l.el.srcObject = null; if (!lines.size) { talks.clear(); held = false; if (!testing) shut(); o.changed(); } else say(no, false); },
    stream(no, s) { const l = lines.get(no); if (!l || !ctx) return; l.src?.disconnect(); l.el = new Audio(); l.el.muted = true; l.el.srcObject = s; void l.el.play().catch(() => {}); /* without a player of its own Chrome keeps a voice from outside silent */ l.src = ctx.createMediaStreamSource(s); l.src.connect(l.inn); },
    press(on) { if (on === held || (on && !lines.size)) return; held = on; if (on) { start(); if (!stream) { void ask().then(why => { if (why) o.say(why, true); else if (held) talk(true); else o.say('The microphone is ready. Hold the key to talk.', false); }); return; } } talk(on); },
    async test(on) { testing = on; if (!on) { if (stream) for (const t of stream.getTracks()) t.enabled = held; if (!lines.size) shut(); return []; } start(); const why = await ask(); if (why) { testing = false; return why; } if (!testing) { if (!lines.size) shut(); return []; } for (const t of stream!.getTracks()) t.enabled = true; return devices(); },
    async change() { shut(); const why = await ask(); return why || devices(); }, wake() { if (ctx && ctx.state === 'suspended') start(); },
    heard: say, list(l) { const me = talks.has(o.me()); talks.clear(); for (const n of l) if (n !== o.me()) talks.add(n); if (me) talks.add(o.me()); o.changed(); },
    loud(no, v) { const l = lines.get(no); if (l && ctx && o.host()) l.own.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }, mix(to, from, v) { const g = lines.get(to)?.mix.get(from); if (g && ctx && v >= 0 && v <= 2) g.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    master(v) { vol = v; if (ctx) top.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }, get talking() { return [...talks]; }, get open() { return !!stream; }, get asking() { return asking; }, get own() { return stream && ctx ? loudness(ear) : -1; },
    get level() { return ctx ? loudness(meter) : 0; },
  };
}
