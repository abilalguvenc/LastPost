// What players tell the maker of the game: a form with a picture of the moment, their words and a few facts. It goes to EasyQA (easyqa.io) when they press Send, and not before.
// Without a key there is no form: no entry in the menus, no Shift+8, no request, and the build leaves the library out. See tools/feedback-key.mjs.
import { EasyQA } from '../vendor/easyqa/core.mjs';
import type { Capture, EasyQA as Line, SendResult } from '../vendor/easyqa/core.mjs';
import type { Feedback, Settings } from './types.ts';
import { uiBtn, uiCl, uiEl, uiFrame, uiIcon, uiLook, uiSh, uiTogWait, uiTx } from './ui.ts';

// The two things to fill in. The key comes from the project on EasyQA (eqa_ik_...). It can only send, never read, so it may stand here for everybody to see
const FEEDBACK_KEY = 'eqa_ik_T64pwKIVFxCFC9Vu39YgS5pGr8iua10n6Ra6';
const FEEDBACK_ADDRESS = 'https://ingest.easyqa.io';

type FbFacts = Record<string, string | number | boolean>;
export interface FbGame {
  stop(): boolean;                             // the form opens: the game stands still as for the menu. false = not at this moment
  go(stay: boolean): void;                     // and it goes on, if the form was what stopped it. stay = the player went on to something else in the pause menu
  who(): { id: string; name: string } | null;  // the account on games.bilalguvenc.com. null = a guest, who stays without a name
  facts(): FbFacts;                            // where the player is right now. Goes with every message
  sound(name: 'click' | 'paper' | 'stamp' | 'deny'): void;
  say(text: string, kind: 'info' | 'good' | 'bad'): void;
  placed(): void; readonly busy: boolean;      // placed = the form came or went. busy = the key belongs to somebody else
}
export interface FbForm extends Feedback {
  attach(frame: HTMLElement, game: FbGame): void;
  broke(e: unknown): void;                     // the game threw an error: offer the form with it
  chip(): void; again(): void;                 // the graphics chip was taken away, and it is back: start the page again, but not while somebody writes
  fallback(root: HTMLElement, note: HTMLElement, e: unknown): void;   // the game could not start at all. note = the line that says so
  allow(s: Settings): void;                    // the switches in the settings
  note(name: string, facts: FbFacts): void;    // for balancing. Goes nowhere unless the player said so
}

// what it is about, and how bad it is. id = the tag and the level on EasyQA
const FB_KINDS: { id: string; name: string; hint: string; bad?: boolean }[] = [{ id: 'bug', name: 'Bug', hint: 'What happened, and what did you expect?', bad: true }, { id: 'idea', name: 'Request', hint: 'What is missing at the post?' }, { id: 'review', name: 'Review', hint: 'How do you like the game?' }, { id: 'other', name: 'Other', hint: 'Go ahead.' }];
const FB_LEVELS: { id: string; name: string }[] = [{ id: 'low', name: 'Small' }, { id: 'annoying', name: 'Annoying' }, { id: 'serious', name: 'Serious' }, { id: 'game_breaking', name: 'I cannot go on' }];
const FB_HINT = 'What happened, or what do you wish for?', FB_LOST = '#chip';
const fbText = (e: unknown): string => e instanceof Error || (!!e && typeof e === 'object' && 'message' in e) ? ((e as Error).name || 'Error') + ': ' + (e as Error).message : String(e);

const fbCss = `
.ui-fb{z-index:45}.ui-fb.ui-dim{background:rgba(18,22,28,.66)}
.ui-fbs{width:800h;overflow-y:auto;font-size:19h;line-height:1.3;max-height:calc(100% - 60h);bottom:30h;padding-bottom:0}.ui-fb.ui-mid .ui-fbs{left:50%;top:50%;bottom:auto;translate:-50% -50%}
.ui-fbx .ui-over1{padding-left:0!important;margin:0 0 4h!important}.ui-fbx .ui-over1:before{margin-left:0}.ui-fbx h4{font-size:21h;border:0;margin:0;padding:0}
.ui-fbf{display:flex;flex-direction:column;gap:14h}.ui-fbr{display:grid;grid-template-columns:166h 1fr;align-items:center}.ui-fbr .ui-seg{grid-column:2}.ui-fbx .ui-seg button{padding:8h 4h!important}
.ui-fbx textarea,.ui-fbx input{display:block;width:100%;font:400 20h/1.35 Bahnschrift,"DIN Condensed","Arial Narrow",sans-serif;color:var(--ink);background:#F7F0DE;border:2h solid var(--ink);border-radius:0;outline:0;padding:9h 12h;resize:none;user-select:text;-webkit-user-select:text}.ui-fbx textarea{height:128h}.ui-fbx :is(textarea,input):focus{box-shadow:0 0 0 4h var(--amber)}.ui-fbx :is(textarea,input)::placeholder{color:#6b6248;opacity:1}.ui-fbx :is(textarea,input)::selection{background:var(--amber);color:var(--ink)}
.ui-fbw{display:grid;grid-template-columns:300h 1fr;gap:18h;border-top:3h solid var(--ink);padding-top:12h}.ui-fbw.ui-fbbig{grid-template-columns:1fr}
.ui-root .ui-fbp{position:relative;display:block;width:100%;aspect-ratio:16/9;background:var(--ink);color:var(--bone);overflow:hidden;box-shadow:inset 0 0 0 2h var(--ink)}.ui-fbp img{display:block;width:100%;height:100%;object-fit:contain}.ui-fbp span{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:10h 20h;font-size:18h}.ui-fbp.ui-fbout img{opacity:.25}.ui-root .ui-fbp:hover:not(:disabled){box-shadow:0 0 0 3h var(--amber)}
.ui-fbn{display:flex;flex-direction:column;align-items:flex-start;gap:9h;min-width:0}.ui-root .ui-fbn .ui-tick{font-size:20h;gap:10h}.ui-fbn .ui-tbox{width:24h;height:24h}.ui-fbn .ui-tbox .ui-ic{width:15h;height:15h}.ui-fbn p{text-wrap:pretty}
.ui-fbq{display:flex;align-items:center;gap:20h}.ui-root .ui-fbl{font-weight:700;font-stretch:80%;border-bottom:2h solid var(--ink)}.ui-root .ui-fbl:hover{background:var(--ink);color:var(--bone)}
.ui-fbx footer{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:20h;margin:0 -32h;padding:12h 32h 26h;background:var(--bone) var(--grain)}.ui-root .ui-fbx .ui-slab{font-size:26h!important;padding:11h 28h;flex:none}.ui-fbx footer .ui-err{font-size:20h}
.ui-fbd{display:grid;grid-template-columns:1fr auto;gap:20h 30h;align-items:start;border-top:3h solid var(--ink);padding:20h 0 14h}.ui-fbd h3{font-size:34h;line-height:1.1;margin-bottom:8h}.ui-fbd p{font-size:21h;text-wrap:pretty}.ui-fbd .ui-stamp{margin:4h 10h 0 0!important}
.ui-fbo{position:absolute;left:50%;bottom:170u;transform:translateX(-50%);display:flex;align-items:center;gap:20u;max-width:min(880u,94%);padding:13u 16u 23u 20u;background:var(--ink);color:var(--bone);font-size:18u;line-height:1.25;z-index:44}.ui-fbo:after{content:"";position:absolute;left:0;right:0;bottom:0;height:9u;background:repeating-linear-gradient(115deg,var(--amber) 0 11u,var(--ink) 11u 22u)}.ui-fbo p{text-wrap:pretty;overflow-wrap:anywhere}.ui-fbo b{display:block;font-size:22u}.ui-root .ui-fbo .ui-slab{background:var(--bone)!important;color:var(--ink)!important;flex:none}.ui-root .ui-fbo .ui-slab:hover{background:var(--amber)!important}.ui-fbo .ui-x{flex:none}.ui-fbo .ui-x:hover{background:var(--bone)!important;color:var(--ink)!important}
.ui-pbox .ui-fbx{max-width:860h;min-height:100%;display:flex;flex-direction:column}.ui-pbox .ui-fbf{flex:1}.ui-pbox .ui-fbx footer{margin:auto 0 0;padding:12h 0 2h}.ui-pbox .ui-fbd{border-top:0;padding-top:6h}
`;

export function createFeedback(version: string, build: string, canvas: HTMLCanvasElement): FbForm | null {
  if (!FEEDBACK_KEY) return null;
  let game: FbGame = { stop: () => true, go: () => {}, who: () => null, facts: () => ({ screen: 'the game did not start' }), sound: () => {}, say: () => {}, placed: () => {}, busy: false };
  const qa: Line = EasyQA.init({ key: FEEDBACK_KEY, endpoint: FEEDBACK_ADDRESS, game: 'LastPost', build: { version, changelist: build, engine: 'Last Post' }, connect: 'send', consent: 'game', hotkey: null, errors: false, clip: false, canvas: () => canvas, locale: 'en', context: () => ({ ...game.facts() }) });

  // kind, bad, withPic and the words stay until the message is out, also when the form is closed. They are only in the memory of this page
  let on = false, mid = false, frame: HTMLElement | null = null, form: ReturnType<typeof make> | null = null, kind = '', bad = '', withPic = true, withUi = true, trouble: unknown = null, plain: Blob | null = null, full: Blob | null = null, home: HTMLElement | null = null;   // plain, full = the picture without and with the UI. home = the pause menu, when the form lies in it
  let cap: Capture | null = null, taking = 0, turn = 0, blind = false, sending = false, sent = false, owed = false;   // cap = the picture and the facts. blind = there is nothing to take a picture of. owed = the page has to start again when the form is closed
  const draft = (): boolean => !!form && !!form.words.value.trim();

  // ---------- the form ----------
  const make = () => {
    const words = document.createElement('textarea'), who = document.createElement('input'), err = uiEl('p.err'), hint = uiEl('p', 'Nothing leaves this computer before you press Send.'), brokeT = uiEl('p.over1');
    words.spellcheck = false; words.maxLength = 1000; words.setAttribute('aria-label', 'Your message'); who.type = 'text'; who.maxLength = 64; who.autocomplete = 'off'; who.spellcheck = false; who.placeholder = 'Want an answer? A Discord name or an e-mail address'; who.setAttribute('aria-label', 'How the maker can answer you');
    const seg = (list: { id: string; name: string }[], pick: (id: string) => void): { e: HTMLElement; set(id: string): void } => { const all = list.map(k => ({ k, b: uiBtn('', () => { game.sound('click'); pick(k.id); }, k.name) })); return { e: uiEl('div.seg', ...all.map(x => x.b)), set: id => { for (const x of all) { uiCl(x.b, 'sel', x.k.id === id); x.b.setAttribute('aria-pressed', String(x.k.id === id)); } } }; };
    const kinds = seg(FB_KINDS, id => { kind = kind === id ? '' : id; show(); words.focus({ preventScroll: true }); }), levels = seg(FB_LEVELS, id => { bad = bad === id ? '' : id; show(); }), levelR = uiEl('div.fbr', uiEl('h4', 'How bad is it?'), levels.e);
    const img = document.createElement('img'), picT = uiEl('span'), pic = uiBtn('fbp', () => { game.sound('paper'); what.classList.toggle('ui-fbbig'); }, img, picT); img.alt = 'The picture that goes with your message'; pic.title = 'Larger or smaller';
    const tick = uiBtn('tick', () => { game.sound('click'); withPic = !withPic; show(); }, uiEl('span.tbox', uiIcon('check')), uiEl('span', 'Send the picture')), tickUi = uiBtn('tick', () => { game.sound('click'); withUi = !withUi; dress2(); }, uiEl('span.tbox', uiIcon('check')), uiEl('span', 'Show the UI in it')), again = uiBtn('fbl', () => { game.sound('click'); take(); }, 'Take a new one');
    const what = uiEl('div.fbw', pic, uiEl('div.fbn', tick, tickUi, again)), send = uiBtn('slab', () => { void post(); }, uiIcon('radio'), uiEl('span', 'Send')), wait = uiTogWait('On its way.');
    const body = uiEl('div.fbf', brokeT, uiEl('div.fbr', uiEl('h4', 'What is it about?'), kinds.e), levelR, words, what, who, uiEl('footer', uiEl('div', hint, err, wait), send));
    const num = uiEl('span'), stamp = uiEl('div.stamp', uiEl('b', 'Received'), num), endH = uiEl('h3'), endT = uiEl('p'), backT = uiEl('span'), back = uiBtn('slab', () => { game.sound('click'); if (sent) close(); else { blank(); words.focus({ preventScroll: true }); } }, backT), end = uiEl('div', uiEl('div.fbd', uiEl('div', endH, endT), stamp), uiEl('footer', uiEl('span'), back));
    const inner = uiEl('div.fbx', body, end), sheet = uiEl('section.sheet.fbs.on', uiEl('header', uiEl('h2', 'Feedback'), uiBtn('x', () => { game.sound('paper'); close(); }, uiIcon('remove'))), inner), layer = uiEl('div.layer.fb', sheet);
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Feedback'); uiSh(layer, false); uiSh(end, false); inner.addEventListener('paste', e => e.stopPropagation());
    // back to the page to write on
    const blank = (): void => { uiSh(end, false); uiSh(body, true); };
    const show = (): void => {
      const k = FB_KINDS.find(q => q.id === kind), shot = cap ? cap.screenshot : null; kinds.set(kind); levels.set(bad); uiSh(levelR, !!k?.bad); words.placeholder = k ? k.hint : FB_HINT; words.readOnly = sending; uiSh(brokeT, !!trouble); uiTx(brokeT, trouble ? 'The game broke. ' + fbText(trouble).slice(0, 160) : '');
      if (shot && img.getAttribute('src') !== shot.url) img.setAttribute('src', shot.url); uiSh(img, !!shot); uiTx(picT, taking ? 'One moment' : !shot ? 'There is no picture of this moment.' : withPic ? '' : 'Stays here'); uiCl(pic, 'fbout', !withPic); pic.disabled = !shot; uiCl(tick, 'sel', withPic); uiCl(tickUi, 'sel', withUi); uiSh(tick, !!shot || !!taking); uiSh(tickUi, !!shot && !!full && withPic); uiSh(again, !!shot && draft() && !blind); tick.disabled = tickUi.disabled = again.disabled = sending;
      const me = game.who(); uiTx(hint, 'Nothing leaves this computer before you press Send.' + (me ? ' Your username goes with it: ' + me.name + '.' : '')); uiSh(wait, sending); uiSh(hint, !sending && !err.textContent); send.disabled = sending || !!taking;
    };
    const finish = (r: SendResult): void => {
      const ok = r.state === 'sent'; uiSh(stamp, ok); uiTx(num, ok && r.displayId ? 'Number ' + r.displayId : ''); uiTx(endH, ok ? 'We read you, loud and clear.' : r.state === 'queued' ? 'The line is dead right now.' : 'It did not go out.');
      uiTx(endT, ok ? 'Thank you. The maker of the game reads every message. Back to your post.' : r.state === 'queued' ? r.kept ? 'Your message is safe on this computer. It goes out by itself as soon as there is a line, or the next time you play.' : 'This browser keeps nothing. Leave the game open, then your message goes out as soon as there is a line.' : r.message + ' Your words are still here.'); uiTx(backT, sent ? 'Good' : 'Back to the message'); uiSh(body, false); uiSh(end, true); back.focus({ preventScroll: true }); game.sound(sent ? 'stamp' : 'deny');
      if (ok) stamp.animate([{ opacity: 0, transform: 'rotate(-5deg) scale(1.7)' }, { opacity: 1, transform: 'rotate(-5deg) scale(.95)', offset: 0.75 }, { opacity: 1, transform: 'rotate(-5deg) scale(1)' }], { duration: 170, easing: 'ease-in' });
    };
    words.addEventListener('input', () => uiSh(again, !!cap?.screenshot && draft() && !blind));
    return { layer, sheet, inner, words, who, err, blank, show, finish };
  };

  const drop = (): void => { taking = 0; plain = full = null; cap?.dispose(); cap = null; };
  // the library takes a picture of the 3D world only. The UI lies over it as a page, so the browser draws that page once more into the picture. Where a browser refuses, there is no switch for it
  const page = (): string => {
    if (!frame || typeof XMLSerializer === 'undefined') return ''; const copy = frame.cloneNode(true) as HTMLElement, look = document.createElement('style'), all = document.createElement('div'); for (const e of copy.querySelectorAll('.ui-pause,.ui-fb,.ui-fbo,style')) e.remove();
    look.textContent = [...document.querySelectorAll('style')].map(e => e.textContent).join('\n') + '\n*{animation:none!important;transition:none!important}'; all.setAttribute('style', 'position:relative;overflow:hidden;width:' + innerWidth + 'px;height:' + innerHeight + 'px'); all.append(look, copy);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + innerWidth + '" height="' + innerHeight + '"><foreignObject width="100%" height="100%">' + new XMLSerializer().serializeToString(all) + '</foreignObject></svg>';
  };
  const paint = async (shot: Blob, svg: string): Promise<Blob | null> => {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode(); const under = await createImageBitmap(shot), c = document.createElement('canvas'); c.width = under.width; c.height = under.height; const x = c.getContext('2d')!; x.drawImage(under, 0, 0); x.drawImage(img, 0, 0, c.width, c.height); under.close();
    return new Promise(done => c.toBlob(done, 'image/jpeg', 0.85));
  };
  const dress2 = (): void => { const c = cap, b = withUi && full ? full : plain; if (!c || !b) { form?.show(); return; } void c.replaceScreenshot(b).then(() => { if (cap === c) form?.show(); }); };
  const take = (): void => {
    drop(); const my = taking = ++turn; let svg = ''; try { svg = blind ? '' : page(); } catch { /* then without the UI */ } form?.show();
    void qa.capture().then(async c => {
      if (my !== taking) { c.dispose(); return; } if (blind) c.removeScreenshot(); const shot = c.screenshot ? c.screenshot.blob : null; let both: Blob | null = null; if (shot && svg) try { both = await paint(shot, svg); } catch { /* then without the UI */ }
      if (my !== taking) { c.dispose(); return; } if (both && withUi) await c.replaceScreenshot(both); if (my !== taking) { c.dispose(); return; } taking = 0; plain = shot; full = both; cap = c; form?.show();
    });
  };
  async function post(): Promise<void> {
    const f = form, c = cap; if (!f || !c || sending || taking) return; const text = f.words.value.trim(), e = trouble, k = FB_KINDS.find(q => q.id === kind);
    if (!text && !e) { game.sound('deny'); uiTx(f.err, 'Write a few words first.'); f.show(); f.words.focus({ preventScroll: true }); setTimeout(() => { uiTx(f.err, ''); f.show(); }, 4000); return; }
    sending = true; uiTx(f.err, ''); game.sound('click'); f.show();
    // only while the message goes out: the play notes stay without a name
    const me = game.who(), how = f.who.value.trim(), both = me && how ? me.name + ', ' + how : how; qa.setPlayer(me ? { id: me.id, displayName: me.name } : null);
    const r = await qa.send(c, { description: text || 'The game broke. No words from the player.', tags: [kind || (e ? 'bug' : 'other')], severity: k?.bad ? bad || null : null, contact: both.length > 64 ? how : both, includeScreenshot: withPic, ...(e ? { title: fbText(e).slice(0, 200) } : {}), fields: { ...(k ? { about: k.name } : {}), ...(e ? { error: fbText(e).slice(0, 1000), where: String((e as Error).stack || '').replace(/\bfile:\S*\//g, '').slice(0, 1000) } : {}) } });
    qa.setPlayer(null); sending = false; sent = r.state !== 'rejected'; if (sent) { f.words.value = ''; kind = bad = ''; trouble = null; withPic = withUi = true; drop(); } f.show(); if (on) { f.finish(r); return; }
    game.say(r.state === 'sent' ? 'Your message has arrived. Thank you.' : r.state === 'queued' ? 'The line is dead. Your message goes out later.' : 'Your message did not go out. Shift+8 opens it again.', r.state === 'rejected' ? 'bad' : 'info'); sent = false;
  }
  const open = (): void => {
    if (on || !frame || !game.stop()) return; on = true; offer(null); if (!form) { form = make(); const fade = frame.querySelector(':scope > .ui-fade'); frame.insertBefore(form.layer, fade && fade.parentNode === frame ? fade : null); }
    const f = form; if (trouble && !kind) kind = 'bug'; uiSh(f.layer, true); f.blank(); game.sound('paper'); if (!sending && (!cap || !draft())) take(); game.placed(); f.show(); f.sheet.scrollTop = 0; if (home) home.scrollTop = 0; f.words.focus({ preventScroll: true });
    if (!home) f.sheet.animate([{ transform: mid ? 'translateY(30px)' : 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
  };
  const close = (stay = false): void => { if (!on || !form) return; on = sent = false; uiSh(form.layer, false); form.words.blur(); (document.activeElement as HTMLElement | null)?.blur?.(); if (!sending && !draft()) drop(); game.placed(); game.go(stay); if (owed) restart(); };
  const restart = (): void => { if (on || sending) { owed = true; return; } if (draft()) offer('The game has to start again.', 'Your message is not sent yet. Shift+8 opens it.', 'Start again', () => location.reload()); else { if (trouble) location.hash = FB_LOST; location.reload(); } };

  // ---------- the strip that offers it when something went wrong ----------
  let strip: HTMLElement | null = null, stripT = 0;
  const offer = (big: string | null, text = '', label = 'Tell the maker', go: () => void = open, stay = false): void => { clearTimeout(stripT); strip?.remove(); strip = null; if (!big || !frame) return; strip = uiEl('div.fbo.on', uiEl('p', uiEl('b', big), text), uiBtn('slab', go, uiEl('span', label), go === open ? uiEl('kbd.key', 'Shift+8') : null), stay ? null : uiBtn('x', () => offer(null), uiIcon('remove'))); frame.append(strip); if (!stay && go === open) stripT = setTimeout(() => offer(null), 25000) as unknown as number; };
  const seen = new Set<string>(), broke = (e: unknown): void => { const t = fbText(e); if (seen.has(t) || seen.size > 4) return; seen.add(t); trouble = e; if (on) form?.show(); else offer('Something broke.', t.slice(0, 140).replace(/[.!?]?$/, '.') + ' The maker can only repair what they know about.'); };
  // not what an extension of the browser does wrong, and not what the browser refuses
  const ours = (e: unknown, from = ''): boolean => e instanceof Error && !(typeof DOMException !== 'undefined' && e instanceof DOMException) && !/-extension:/.test(from + (e.stack || ''));
  addEventListener('error', e => { if (ours(e.error, e.filename)) broke(e.error); }); addEventListener('unhandledrejection', e => { if (ours(e.reason)) broke(e.reason); });

  // Shift+8, or the 8 of the number pad, opens and closes it wherever one is, but not while somebody writes: there it is a letter. While it is open the game hears no key: they only work in the form
  const writes = (t: EventTarget | null): boolean => { const q = t as HTMLInputElement | null; return q?.tagName === 'TEXTAREA' || (q?.tagName === 'INPUT' && q.type !== 'range'); };
  addEventListener('keydown', e => {
    if ((e.code === 'Numpad8' || (e.code === 'Digit8' && e.shiftKey)) && !writes(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) { if (game.busy && !on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (on) { game.sound('paper'); close(); } else open(); return; }
    if (!on || !form) return; e.stopImmediatePropagation(); if (e.isComposing) return;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) { game.sound('paper'); close(); } } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.ctrlKey) { e.preventDefault(); if (!sent) void post(); }
    else if (e.code === 'Tab') { const all = [...(home ? form.inner : form.sheet).querySelectorAll<HTMLElement>('button,textarea,input,[tabindex]')].filter(q => q.getClientRects().length && !(q as HTMLButtonElement).disabled), at = all.indexOf(document.activeElement as HTMLElement), to = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + all.length) % all.length; e.preventDefault(); all[to]?.focus(); }
  }, true);
  qa.on('sent', () => { if (!sending) game.say('Your message from before has arrived. Thank you.', 'good'); });

  const dress = (f: HTMLElement): void => { frame = f; const css = document.createElement('style'); css.textContent = uiLook(fbCss); f.append(css); };
  let notes = false; return {
    open, close, get on() { return on; }, place(m, dim, into = null) { mid = m; home = on ? into : null; if (form) { const at = home || form.sheet; if (form.inner.parentNode !== at) { if (home) home.replaceChildren(form.inner); else form.sheet.append(form.inner); } uiSh(form.layer, on && !home); uiCl(form.layer, 'mid', m); uiCl(form.layer, 'on', m); uiCl(form.layer, 'dim', dim); } }, broke,
    attach(f, g) { dress(f); game = g; if (location.hash !== FB_LOST) return; try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; } const e = new Error('The graphics chip was taken away (WebGL context lost), the page started again.'); e.name = 'Graphics'; e.stack = ''; trouble = e; offer('The graphics chip gave up.', 'The game had to start again. The maker can only repair what they know about.'); },
    chip() { blind = true; const e = new Error('The graphics chip was taken away (WebGL context lost).'); e.name = 'Graphics'; e.stack = ''; trouble = e; if (on) form!.show(); }, again() { owed = true; restart(); },
    fallback(root, note, e) { blind = true; trouble = e; if (!frame) dress(uiFrame(root)); const ask = (): void => { uiSh(note, !trouble); if (trouble) offer('The game could not start.', fbText(e).replace(/^Error: /, ''), 'Tell the maker', open, true); }; game = { ...game, go: ask, placed: () => this.place(true, false) }; ask(); },
    allow(s) { notes = s.notes; if (qa.consent.telemetry !== notes) qa.setConsent({ crash: false, telemetry: notes, media: false, surveys: false }); },
    note(name, f) { if (notes) qa.track(name, f); },
  };
}
