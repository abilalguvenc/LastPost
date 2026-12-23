// Two computers, one game: a direct line between two browsers (WebRTC). There is no server of ours. The players send each other one short code each, in any chat.
export type NetState = 'off' | 'making' | 'waiting' | 'linking' | 'open' | 'lost' | 'failed';
export interface Net {
  host(): Promise<string>;                     // the invitation code
  accept(answer: string): Promise<void>;       // host: the code the friend sent back
  join(invitation: string): Promise<string>;   // friend: reads the invitation and gives the answer code
  close(): void;
  voice?(t: MediaStreamTrack | null): void;    // what the other one hears, null = nothing
  send(data: string | Uint8Array): void;       // arrives for sure and in order
  fast(data: Uint8Array): void;                // may get lost, never waits. The first byte has to be 10 or more
  readonly state: NetState; readonly role: 'host' | 'guest' | null; readonly ping: number; readonly waiting: number; readonly heap: number; readonly left: boolean; readonly inner: string;   // ping in ms there and back, waiting and heap = bytes that are not sent yet on the sure and on the quick line, left = the other one said goodbye, inner = what the browser says, for tests
}
export interface NetEvents { state(s: NetState): void; message(d: string | Uint8Array): void; fast(d: Uint8Array): void; stream?(s: MediaStream): void }   // stream = the voice of the other side

// These two only tell a browser its own address on the internet. Nothing of the game goes through them.
const NET_STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'], NET_MARK = 'LP1';
const netHash = (t: string): number => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0; return h; };
interface NetCand { type: 'host' | 'srflx'; ip: string; port: number }
interface NetCard { answer: boolean; passive: boolean; version: number; ufrag: string; pwd: string; print: number[]; cands: NetCand[]; game: string }   // version = the mark of the build, game = its number, like 0.2.0, empty if the other one is older than that

// ---------- the code: only what the other browser really needs, about 200 letters ----------
const netIp6 = (t: string): number[] => { const [a, b] = t.split('::'), p = (q: string): number[] => (q ? q.split(':') : []).flatMap(h => { const n = parseInt(h, 16); return [n >> 8, n & 255]; }), x = p(a), y = b === undefined ? [] : p(b); return [...x, ...new Array(Math.max(0, 16 - x.length - y.length)).fill(0), ...y]; };
const netRead = (sdp: string, answer: boolean, version: string, game: string): NetCard => {
  const one = (k: string): string => { const m = sdp.match(new RegExp('^a=' + k + ':(.*)$', 'm')); return m ? m[1].trim() : ''; }, cands: NetCand[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim)) if (!cands.some(c => c.ip === m[1] && c.port === +m[2])) cands.push({ type: m[3] as 'host' | 'srflx', ip: m[1], port: +m[2] });
  return { answer, passive: one('setup') === 'passive', version: netHash(version), ufrag: one('ice-ufrag'), pwd: one('ice-pwd'), print: one('fingerprint').replace(/^sha-256 /i, '').split(':').map(h => parseInt(h, 16)), cands: cands.sort((p, q) => (p.type === 'srflx' ? 0 : 1) - (q.type === 'srflx' ? 0 : 1)).slice(0, 9), game };
};
const netPack = (c: NetCard): string => {
  const b: number[] = [(c.answer ? 1 : 0) | (c.passive ? 2 : 0), c.version >>> 24, c.version >>> 16 & 255, c.version >>> 8 & 255, c.version & 255]; for (const t of [c.ufrag, c.pwd]) { b.push(t.length); for (const q of t) b.push(q.charCodeAt(0)); } b.push(...c.print, c.cands.length);
  for (const q of c.cands) { const up = q.type === 'srflx' ? 8 : 0; if (/^[0-9a-f-]{36}\.local$/i.test(q.ip)) { b.push(up | 1); const h = q.ip.slice(0, 36).replace(/-/g, ''); for (let i = 0; i < 32; i += 2) b.push(parseInt(h.slice(i, i + 2), 16)); } else if (q.ip.includes(':')) b.push(up | 2, ...netIp6(q.ip)); else b.push(up | 0, ...q.ip.split('.').map(Number)); b.push(q.port >> 8, q.port & 255); }
  if (/^\d+\.\d+\.\d+$/.test(c.game)) b.push(...c.game.split('.').map(v => Number(v) & 255));
  let sum = 0; for (const v of b) sum = (sum * 31 + v) & 0xffff; b.push(sum >> 8, sum & 255); return NET_MARK + btoa(String.fromCharCode(...b)).replace(/=+$/, '').replace(/Z/g, 'Z0').replace(/\+/g, 'Z1').replace(/\//g, 'Z2');   // letters and digits only: chat programs turn signs like _ and - into something else
};
// a code with a wrong letter, half a code or something else entirely is refused in plain words
const netUnpack = (text: string, wantAnswer: boolean): NetCard => {
  // as it stands there first, then without the breaks a chat program may have put into it
  const tries = [text, text.replace(/\s+/g, '')].map(t => t.match(/LP1([A-Za-z0-9]{20,})/)).filter(m => m !== null); if (!tries.length) throw new Error('This is not a code from this game. It starts with ' + NET_MARK + '.'); let b: number[] = [], end = 0;
  for (const m of tries) { let s = ''; try { s = atob(m[1].replace(/Z([012])/g, (_, d: string) => d === '0' ? 'Z' : d === '1' ? '+' : '/')); } catch { continue; } const c = Array.from(s, q => q.charCodeAt(0)), e = c.length - 2; let sum = 0; for (let i = 0; i < e; i++) sum = (sum * 31 + c[i]) & 0xffff; if (e >= 60 && sum === (c[e] << 8 | c[e + 1])) { b = c; end = e; break; } }
  if (!end) throw new Error('A part of the code is missing. Copy it again.');
  let i = 0; const what = b[i++], answer = (what & 1) === 1, passive = (what & 2) === 2; if (answer !== wantAnswer) throw new Error(wantAnswer ? 'This is an invitation, not an answer. You need the code your friend sends back.' : 'This is an answer, not an invitation. Ask your friend for the first code.'); const version = (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0; i += 4;
  const str = (): string => { const n = b[i++], t = String.fromCharCode(...b.slice(i, i + n)); i += n; return t; }, ufrag = str(), pwd = str(), print = b.slice(i, i += 32), cands: NetCand[] = [], n = b[i++];
  for (let k = 0; k < n; k++) { const t = b[i++], kind = t & 7, len = kind === 0 ? 4 : 16, q = b.slice(i, i += len), hex = q.map(v => v.toString(16).padStart(2, '0')).join(''), ip = kind === 0 ? q.join('.') : kind === 1 ? hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20) + '.local' : hex.match(/.{4}/g)!.join(':'); cands.push({ type: t & 8 ? 'srflx' : 'host', ip, port: b[i] << 8 | b[i + 1] }); i += 2; }
  return { answer, passive, version, ufrag, pwd, print, cands, game: end - i === 3 ? b.slice(i, end).join('.') : '' };
};
const netLines = (c: NetCard): string[] => c.cands.map((q, k) => 'candidate:' + (k + 1) + ' 1 udp ' + (((q.type === 'host' ? 126 : 100) * 16777216) + (65535 - k) * 256 + 255) + ' ' + q.ip + ' ' + q.port + ' typ ' + q.type + (q.type === 'srflx' ? ' raddr 0.0.0.0 rport 0' : ''));
const netSdp = (c: NetCard, withCands: boolean): string => ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', 'a=ice-ufrag:' + c.ufrag, 'a=ice-pwd:' + c.pwd, 'a=fingerprint:sha-256 ' + c.print.map(v => v.toString(16).padStart(2, '0').toUpperCase()).join(':'), 'a=setup:' + (c.answer ? c.passive ? 'passive' : 'active' : 'actpass'), 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ...(withCands ? netLines(c).map(l => 'a=' + l) : []), ''].join('\r\n');

// Two different builds: who has the older one, and who sends the file to whom?
const netOther = (mine: string, theirs: string): string => {
  const [a, b] = [mine, theirs || '0.0.0'].map(t => t.split('.').map(Number)), d = a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; if (!d || !mine) return 'You two have different versions of the game. Send your friend the game file again.';
  return 'Your friend has ' + (theirs ? 'version ' + theirs : 'an older version') + ', you have ' + mine + '. ' + (d > 0 ? 'Send your friend your game file.' : 'Ask your friend for the new game file.');
};

export function createNet(version: string, ev: NetEvents, stun = true, game = ''): Net {
  let pc: RTCPeerConnection | null = null, safe: RTCDataChannel | null = null, quick: RTCDataChannel | null = null, state: NetState = 'off', role: 'host' | 'guest' | null = null, ping = 0, heard = 0, timer = 0, tries = 0, run = 0, left = false, sender: RTCRtpSender | null = null, mouth: MediaStreamTrack | null = null;
  const go = (s: NetState): void => { if (s === state) return; state = s; ev.state(s); };
  const drop = (): void => { run++; clearInterval(timer); timer = 0; const old = pc; pc = null; safe = quick = null; sender = null; ping = 0; if (old) { old.onconnectionstatechange = null; try { old.close(); } catch { /* it was closed already */ } } };
  const close = (): void => { if (safe && safe.readyState === 'open') try { safe.send('"bye"'); } catch { /* nobody listens any more */ } const old = pc, q = quick; if (old && state === 'open') { pc = null; run++; clearInterval(timer); safe = quick = null; const again = (): void => { try { if (q && q.readyState === 'open') q.send(new Uint8Array([3])); } catch { /* nobody listens any more */ } }; again(); for (const ms of [60, 200, 500]) setTimeout(again, ms); setTimeout(() => old.close(), 1500); } else drop(); role = null; go('off'); };
  const beat = (): void => { if (state !== 'open') return; const now = performance.now(); if (now - heard > 12000) { drop(); go('lost'); return; } if (quick && quick.readyState === 'open') { const b = new Uint8Array(9); b[0] = 1; new DataView(b.buffer).setFloat64(1, now); try { quick.send(b); } catch { /* the next one will do */ } } };
  const open = (): void => { if (safe && quick && safe.readyState === 'open' && quick.readyState === 'open' && state !== 'open') { heard = performance.now(); clearInterval(timer); timer = setInterval(beat, 700) as unknown as number; go('open'); beat(); if (role === 'host') void talk(null); } };
  // The voices come in once the line stands: then both can agree on it over the line itself, and the code to send around stays short. The host asks, the friend answers
  const talk = async (q: { type: 'offer' | 'answer'; sdp: string } | null): Promise<void> => {
    const p = pc, s = safe; if (!p || !s || !p.addTransceiver) return;
    try {
      if (q) { await p.setRemoteDescription(q); if (q.type === 'answer') return; const t = p.getTransceivers().find(o => o.receiver.track.kind === 'audio'); if (!t) return; t.direction = 'sendrecv'; sender = t.sender; } else sender = p.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      await sender.replaceTrack(mouth); await p.setLocalDescription(q ? await p.createAnswer() : await p.createOffer()); if (s.readyState === 'open') s.send('{"rtc":' + JSON.stringify({ type: p.localDescription!.type, sdp: p.localDescription!.sdp }) + '}');
    } catch (e) { console.warn('No voices on this line', e); }
  };
  const make = (): RTCPeerConnection => {
    const p = new RTCPeerConnection({ iceServers: stun ? [{ urls: NET_STUN }] : [] }), my = run; pc = p; safe = p.createDataChannel('safe', { negotiated: true, id: 1 }); quick = p.createDataChannel('quick', { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 }); safe.binaryType = quick.binaryType = 'arraybuffer';
    safe.onopen = quick.onopen = open; safe.onmessage = e => { if (my !== run) return; heard = performance.now(); if (e.data === '"bye"') { left = true; drop(); go('lost'); return; } if (typeof e.data === 'string' && e.data.startsWith('{"rtc":')) { void talk(JSON.parse(e.data).rtc); return; } ev.message(typeof e.data === 'string' ? e.data : new Uint8Array(e.data as ArrayBuffer)); }; safe.onclose = () => { if (my === run && state === 'open') { drop(); go('lost'); } };
    quick.onmessage = e => { if (my !== run) return; heard = performance.now(); const b = new Uint8Array(e.data as ArrayBuffer); if (b[0] === 1) { b[0] = 2; try { quick!.send(b); } catch { /* the next one will do */ } } else if (b[0] === 2) { const d = heard - new DataView(b.buffer).getFloat64(1); ping = ping ? ping + (d - ping) * 0.25 : d; } else if (b[0] === 3) { left = true; drop(); go('lost'); } else ev.fast(b); };
    p.ontrack = e => { if (my === run && ev.stream) ev.stream(new MediaStream([e.track])); }; p.onconnectionstatechange = () => { if (my !== run) return; if (p.connectionState === 'failed' && state === 'open') { drop(); go('lost'); } }; return p;
  };
  // all addresses, or as many as came within a few seconds
  const gather = (p: RTCPeerConnection): Promise<void> => new Promise(ok => { if (p.iceGatheringState === 'complete') { ok(); return; } const t = setTimeout(ok, 3500); p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
  // A browser knocks at an address for 15 seconds, then gives up for good, and naming the same address again does nothing. With a new generation number it starts afresh, from the same port, so our own router stays open for the friend
  let gen = 0; const knock = (p: RTCPeerConnection, c: NetCard): void => { const s = p.iceConnectionState; if (gen && s !== 'failed' && s !== 'disconnected') return; gen++; for (const l of netLines(c)) p.addIceCandidate({ candidate: l + ' generation ' + gen, sdpMid: '0', sdpMLineIndex: 0 }).catch(() => {}); };
  const same = (c: NetCard): void => { if (c.version !== netHash(version)) throw new Error(netOther(game, c.game)); };
  return {
    async host() { drop(); left = false; role = 'host'; go('making'); const p = make(), my = run; await p.setLocalDescription(await p.createOffer()); await gather(p); if (my !== run) return ''; const code = netPack(netRead(p.localDescription!.sdp, false, version, game)); go('waiting'); return code; },
    async accept(text) {
      const c = netUnpack(text, true); same(c); if (!pc || role !== 'host') throw new Error('Make a new invitation first.'); const p = pc, my = run; try { await p.setRemoteDescription({ type: 'answer', sdp: netSdp(c, true) }); } catch { throw new Error('This answer belongs to another invitation. Ask your friend to use the newest code.'); } go('linking'); tries = 0; gen = 1; clearInterval(timer);
      timer = setInterval(() => { if (my !== run || state !== 'linking') return; tries++; if (tries > 18) { drop(); go('failed'); return; } knock(p, c); }, 2000) as unknown as number;
    },
    async join(text) {
      const c = netUnpack(text, false); same(c); drop(); left = false; role = 'guest'; go('making'); const p = make(), my = run; await p.setRemoteDescription({ type: 'offer', sdp: netSdp(c, false) }); const a = await p.createAnswer();
      // the friend listens and the host begins the handshake. The other way round it would begin now, find nobody and give up for good after three and a half minutes
      try { await p.setLocalDescription({ type: 'answer', sdp: a.sdp!.replace('a=setup:active', 'a=setup:passive') }); } catch { await p.setLocalDescription(a); } await gather(p); if (my !== run) return ''; const code = netPack(netRead(p.localDescription!.sdp, true, version, game)); go('waiting');
      // The other one pastes the answer whenever they want, maybe minutes from now. Until then we knock
      gen = 0; knock(p, c); timer = setInterval(() => { if (my === run && state === 'waiting') knock(p, c); }, 1000) as unknown as number; return code;
    },
    voice(t) { mouth = t; if (sender) sender.replaceTrack(t).catch(() => {}); },
    close, send(d) { if (safe && safe.readyState === 'open') try { safe.send(d as any); } catch (e) { console.error(e); } }, fast(d) { if (quick && quick.readyState === 'open' && quick.bufferedAmount < 24000) try { quick.send(d as any); } catch { /* lost, like any other */ } },
    get state() { return state; }, get role() { return role; }, get ping() { return ping; }, get left() { return left; }, get inner() { return pc ? pc.iceConnectionState + ' ' + pc.connectionState : 'none'; }, get waiting() { return safe ? safe.bufferedAmount : 0; }, get heap() { return quick ? quick.bufferedAmount : 0; },
  };
}
