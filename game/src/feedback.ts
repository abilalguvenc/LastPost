// What players tell the maker of the game: a form with a picture of the moment, their words and a few facts. It goes to EasyQA (easyqa.io) when they press Send, and not before.
// F8 keeps a picture for it, wherever one is. The last twelve stay in this browser, and only the ones that somebody picks in the form go along.
// Without a key there is no form: no entry in the menus, no Shift+8, no F8, no request, and the build leaves the library out. See tools/feedback-key.mjs.
import { EasyQA } from '../vendor/easyqa/core.mjs';
import type { Capture, EasyQA as Line, SendResult, SignIn } from '../vendor/easyqa/core.mjs';
import type { Feedback, Settings } from './types.ts';
import { tapState } from './taps.ts';
import { uiBtn, uiCl, uiEl, uiFrame, uiIcon, uiLook, uiSh, uiTogWait, uiTx } from './ui.ts';

// The two things to fill in. The key comes from the project on EasyQA (eqa_ik_...). It can only send, never read, so it may stand here for everybody to see
const FEEDBACK_KEY = 'eqa_ik_T64pwKIVFxCFC9Vu39YgS5pGr8iua10n6Ra6';
const FEEDBACK_ADDRESS = 'https://ingest.easyqa.io';

type FbFacts = Record<string, string | number | boolean>;
// What games.bilalguvenc.com gives to the account that made this game, and to nobody else. A website from before has none of it. numbers = how the project on EasyQA stands, allow = says yes to a sign-in, so that nobody has to type the code
export interface FbOwner { numbers(): Promise<any>; allow(code: string): Promise<any> }
export interface FbGame {
  stop(): boolean;                             // the form opens: the game stands still as for the menu. false = not at this moment
  go(stay: boolean): void;                     // and it goes on, if the form was what stopped it. stay = the player went on to something else in the pause menu
  who(): { id: string; name: string; owner: boolean } | null;   // the account on games.bilalguvenc.com. null = a guest, who stays without a name. owner = the website says that this account made the game. It only decides what is shown: anybody can change it in their own browser. Who somebody is, EasyQA finds out for itself
  easyqa(): FbOwner | null;
  facts(): FbFacts;                            // where the player is right now. Goes with every message
  sound(name: 'click' | 'paper' | 'stamp' | 'deny'): void;
  say(text: string, kind: 'info' | 'good' | 'bad'): void;
  placed(): void; readonly busy: boolean;      // placed = the form came or went. busy = the key belongs to somebody else
}
export interface FbForm extends Feedback {
  attach(frame: HTMLElement, game: FbGame): void;
  account(): void;                             // the website is there, or another account is signed in on it
  broke(e: unknown): void;                     // the game threw an error: offer the form with it
  chip(): void; again(): void;                 // the graphics chip was taken away, and it is back: start the page again, but not while somebody writes
  fallback(root: HTMLElement, note: HTMLElement, e: unknown): void;   // the game could not start at all. note = the line that says so
  allow(s: Settings): void;                    // the switches in the settings
  note(name: string, facts: FbFacts): void;    // for balancing. Goes nowhere unless the player said so
}

// what it is about, and how bad it is. id = the tag and the level on EasyQA
const FB_KINDS: { id: string; name: string; icon: string; hint: string; bad?: boolean }[] = [{ id: 'bug', name: 'Bug', icon: 'warn', hint: 'What happened, and what did you expect?', bad: true }, { id: 'idea', name: 'Request', icon: 'plus', hint: 'What is missing at the post?' }, { id: 'review', name: 'Review', icon: 'mood', hint: 'How do you like the game?' }, { id: 'other', name: 'Other', icon: 'talk', hint: 'Go ahead.' }];
const FB_LEVELS: { id: string; name: string }[] = [{ id: 'low', name: 'Small' }, { id: 'annoying', name: 'Annoying' }, { id: 'serious', name: 'Serious' }, { id: 'game_breaking', name: 'Cannot play' }];
const FB_HINT = 'What happened, or what do you wish for?', FB_LOST = '#chip', FB_WHO = 'lastpost.easyqa', FB_APP = 'https://app.easyqa.io/projects/', FB_KEEP = 12, FB_MOST = 3;   // the pictures of F8: how many stay, and how many go with one message
const FB_LENS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" d="M10 3.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13zM14.800 14.800L21 21"/></svg>';
const fbText = (e: unknown): string => e instanceof Error || (!!e && typeof e === 'object' && 'message' in e) ? ((e as Error).name || 'Error') + ': ' + (e as Error).message : String(e);
// where a picture was taken, in two words, and when
const fbWhere = (f: FbFacts): string => { const s = f.screen; return s === 'menu' ? 'Menu' : s === 'film' ? 'Film' : s === 'road' ? 'On the road' : s === 'over' ? 'The end' : s === 'wait' ? 'Waiting' : f.day === undefined ? 'Last Post' : f.trip ? 'Trip, day ' + f.day : s === 'report' ? 'Morning' : (s === 'night' || s === 'dusk' ? 'Night ' : 'Day ') + f.day; };
const fbWhen = (at: number, long = false): string => { const d = new Date(at), t = d.toTimeString().slice(0, 5); if (d.toDateString() === new Date().toDateString()) return t; const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); return long ? day + ', ' + t : day; };
// EasyQA shows one picture of a message, so several go out as one sheet: two below each other, three or four in a square, the oldest first, with time and place above each
const fbSheet = async (list: { blob: Blob; note: string }[]): Promise<Blob | null> => {
  const all = await Promise.all(list.map(p => createImageBitmap(p.blob))), w = Math.min(1920, Math.max(...all.map(m => m.width))), top = Math.max(26, Math.round(w / 38)), lean = all.map(m => m.height / m.width), most = Math.max(0.75, Math.min(...lean));   // every row is as high as its highest picture. One from a narrow window may not blow up the others
  const tall = (i: number, n = 1): number => Math.round(w * Math.min(most, Math.max(...lean.slice(i, i + n)))) + top, cols = list.length > 2 || tall(0) + tall(1) > 1.25 * w ? 2 : 1, ys = [0]; for (let i = 0; i < list.length; i += cols) ys.push(ys[ys.length - 1] + tall(i, cols));
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = w * cols; c.height = ys[ys.length - 1]; x.fillStyle = '#12161C'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.textBaseline = 'middle';
  all.forEach((m, i) => {
    const a = (i % cols) * w, r = Math.floor(i / cols), b = ys[r], k = Math.min(w / m.width, (ys[r + 1] - b - top) / m.height); x.drawImage(m, a + (w - m.width * k) / 2, b + top, m.width * k, m.height * k); m.close();
    x.fillStyle = '#F4A62A'; x.fillRect(a, b, top, top); x.fillStyle = '#12161C'; x.font = '700 ' + Math.round(top * 0.7) + 'px Bahnschrift,sans-serif'; x.textAlign = 'center'; x.fillText(String(i + 1), a + top / 2, b + top * 0.55); x.fillStyle = '#E8DCC0'; x.textAlign = 'left'; x.font = '600 ' + Math.round(top * 0.62) + 'px Bahnschrift,sans-serif'; x.fillText(list[i].note, a + top * 1.35, b + top * 0.55);
  });
  return new Promise(done => c.toBlob(done, 'image/jpeg', 0.85));
};

const fbCss = `
.ui-fb{z-index:45}.ui-fb.ui-dim{background:rgba(18,22,28,.66)}
.ui-fbs{width:800h;overflow-y:auto;font-size:19h;line-height:1.3;max-height:calc(100% - 60h);bottom:30h;padding-bottom:0}.ui-fb.ui-mid .ui-fbs{left:50%;top:50%;bottom:auto;translate:-50% -50%}
.ui-fbx .ui-over1{padding-left:0!important;margin:0 0 4h!important}.ui-fbx .ui-over1:before{margin-left:0}.ui-fbx h4{font-size:21h;border:0;margin:0;padding:0}
.ui-fbf{display:flex;flex-direction:column;gap:14h}.ui-fbr{display:grid;grid-template-columns:auto 1fr;gap:18h;align-items:center}.ui-fbx .ui-seg{grid-column:auto}.ui-root .ui-fbx .ui-seg button{display:flex;align-items:center;justify-content:center;gap:8h;min-width:0;padding:9h 4h 8h!important;font-size:20h;line-height:1.1;font-weight:600}.ui-fbx .ui-seg .ui-ic{width:20h;height:20h}
.ui-fbx textarea,.ui-fbx input{display:block;width:100%;font:400 20h/1.35 Bahnschrift,"DIN Condensed","Arial Narrow",sans-serif;color:var(--ink);background:#F7F0DE;border:2h solid var(--ink);border-radius:0;outline:0;padding:9h 12h;resize:none;user-select:text;-webkit-user-select:text}.ui-fbx textarea{height:128h}.ui-fbx :is(textarea,input):focus{box-shadow:0 0 0 4h var(--amber)}.ui-fbx :is(textarea,input)::placeholder{color:#6b6248;opacity:1}.ui-fbx :is(textarea,input)::selection{background:var(--amber);color:var(--ink)}
.ui-fbk{display:flex;gap:12h;overflow-x:auto;overflow-y:hidden;margin:0 -4h;padding:4h 4h 6h}.ui-fbc{position:relative;flex:none;width:max(172h,108px)}.ui-root .ui-fbcb{display:grid;grid-template-columns:auto 1fr;gap:6h 7h;align-items:baseline;width:100%;font-size:18h;line-height:1.1;white-space:nowrap}.ui-fbcb b{overflow:hidden;text-overflow:ellipsis;font-stretch:80%}.ui-root .ui-fbcb small{font-size:16h;font-stretch:87%;text-align:left}.ui-root .ui-fbk::-webkit-scrollbar{height:9h}
.ui-fbp{position:relative;grid-column:1/3;display:block;aspect-ratio:var(--fb-shape,1.78);background:var(--ink);color:var(--bone);box-shadow:0 0 0 2h var(--ink)}.ui-fbp img{display:block;width:100%;height:100%;object-fit:contain}.ui-fbp i{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font-style:normal;font-size:16h;white-space:normal;padding:0 8h}.ui-fbp .ui-tbox{position:absolute;right:0;top:0;width:max(28h,18px);height:max(28h,18px);background:var(--bone);color:var(--ink)}.ui-fbp .ui-tbox .ui-ic{width:62%;height:62%}.ui-fbc.ui-sel .ui-fbp{box-shadow:0 0 0 4h var(--amber)}.ui-fbc.ui-sel .ui-tbox{background:var(--amber)}.ui-fbc.ui-sel .ui-tbox .ui-ic{visibility:visible}.ui-root .ui-fbcb:hover:not(:disabled) .ui-fbp{box-shadow:0 0 0 4h var(--ink)}.ui-root .ui-fbc.ui-sel .ui-fbcb:hover:not(:disabled) .ui-fbp{box-shadow:0 0 0 4h var(--amber),0 0 0 6h var(--ink)}
.ui-root .ui-fbz{position:absolute;left:0;top:0;width:max(28h,28px);height:max(28h,28px);display:grid;place-items:center;background:rgba(18,22,28,.72);color:var(--bone)}.ui-fbz svg{width:62%;height:62%}.ui-root .ui-fbz:hover{background:var(--amber);color:var(--ink)}
.ui-fbh{align-self:center;padding:0 10h 26h 16h!important;font-size:19h}.ui-fbh kbd{font-size:17h;margin-right:4h}
.ui-fbn{display:flex;align-items:center;gap:26h}.ui-root .ui-fbx .ui-tick,.ui-root .ui-fbv .ui-tick{font-size:19h;gap:9h}.ui-fbn .ui-tbox,.ui-fbv .ui-tbox{width:22h;height:22h}.ui-fbn .ui-tbox .ui-ic,.ui-fbv .ui-tbox .ui-ic{width:14h;height:14h}
.ui-root .ui-fbl{font-weight:700;font-stretch:80%;border-bottom:2h solid currentColor;white-space:nowrap}.ui-root .ui-fbl:hover{background:var(--ink);color:var(--bone)}
.ui-fbas{display:flex;align-items:center;flex-wrap:wrap;gap:4h 12h;font-size:20h}.ui-fbas b{font-size:22h}.ui-fbas em{background:var(--ink);color:var(--bone);font-weight:700;font-stretch:80%;font-size:16h;padding:2h 8h 1h}
.ui-fbown{display:flex;align-items:center;flex-wrap:wrap;gap:4h 18h;background:var(--ink);color:var(--bone);padding:8h 14h;font-size:18h}.ui-fbown>span{margin-right:auto;opacity:.8}.ui-root .ui-fbg{display:flex;align-items:center;gap:7h}.ui-fbg .ui-ic{width:20h;height:20h;color:var(--amber)}.ui-fbg b{font-size:22h}.ui-root .ui-fbg:hover{color:var(--amber)}.ui-root .ui-fbown .ui-fbl:hover{background:var(--amber);color:var(--ink)}
.ui-fbx footer{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:20h;margin:0 -32h;padding:12h 32h 26h;background:var(--bone) var(--grain);z-index:1}.ui-root .ui-fbx .ui-slab{font-size:26h!important;padding:11h 28h;flex:none}.ui-fbx footer .ui-err{font-size:20h}.ui-fbq{display:flex;align-items:center;gap:14h}
.ui-fbd{display:grid;grid-template-columns:1fr auto;gap:20h 30h;align-items:start;padding:6h 0 14h}.ui-fbd h3{font-size:36h;line-height:1.1;margin-bottom:8h}.ui-fbd p{font-size:21h;text-wrap:pretty}.ui-fbd .ui-fbl{margin-top:14h;font-size:21h}.ui-fbd .ui-stamp{margin:4h 10h 0 0!important}
.ui-fbcode{width:max-content;font-size:62h;line-height:1;letter-spacing:.05em;white-space:nowrap;margin-top:18h;padding:18h 26h 14h;background:#F7F0DE;border:3h dashed var(--ink);user-select:text;-webkit-user-select:text}
.ui-fbv{z-index:46;background:rgba(18,22,28,.93);color:var(--bone);display:flex;flex-direction:column;padding:26h 30h 20h;gap:16h}.ui-fbvp{flex:1;min-height:0;cursor:zoom-out}.ui-fbvp img{display:block;width:100%;height:100%;object-fit:contain}.ui-fbvb{display:flex;align-items:center;justify-content:center;gap:34h;font-size:20h;min-height:max(40h,34px)}.ui-fbvb b{font-size:24h}.ui-fbvb .ui-tbox{box-shadow:inset 0 0 0 2h var(--bone)}.ui-root .ui-fbvb .ui-sel .ui-tbox{color:var(--ink);box-shadow:none}.ui-root .ui-fbvb .ui-fbl:hover,.ui-root .ui-fbvb .ui-x:hover{background:var(--bone)!important;color:var(--ink)!important}.ui-fbvb .ui-x .ui-ic{width:26h;height:26h}
.ui-fbo{position:absolute;left:50%;bottom:170u;transform:translateX(-50%);display:flex;align-items:center;gap:20u;max-width:min(880u,94%);padding:13u 16u 23u 20u;background:var(--ink);color:var(--bone);font-size:18u;line-height:1.25;z-index:44}.ui-fbo:after{content:"";position:absolute;left:0;right:0;bottom:0;height:9u;background:repeating-linear-gradient(115deg,var(--amber) 0 11u,var(--ink) 11u 22u)}.ui-fbo p{text-wrap:pretty;overflow-wrap:anywhere}.ui-fbo b{display:block;font-size:22u}.ui-root .ui-fbo .ui-slab{background:var(--bone)!important;color:var(--ink)!important;flex:none}.ui-root .ui-fbo .ui-slab:hover{background:var(--amber)!important}.ui-fbo .ui-x{flex:none}.ui-fbo .ui-x:hover{background:var(--bone)!important;color:var(--ink)!important}
.ui-fbflash{position:absolute;inset:0;background:#fff;z-index:47}
.ui-root .ui-fbt{position:absolute;left:50%;top:70u;translate:-50% 0;z-index:48;display:flex;align-items:center;gap:13u;max-width:94%;padding:9u 18u 9u 9u;background:var(--bone) var(--grain);color:var(--ink);font-size:17u;line-height:1.25;white-space:nowrap;box-shadow:0 0 0 3u var(--ink)}.ui-fbt img{display:block;width:132u;aspect-ratio:16/9;object-fit:cover;background:var(--ink)}.ui-fbt b{display:block;font-size:22u;line-height:1.1}.ui-fbt kbd{font-size:14u;margin-left:5u}.ui-root .ui-fbt:hover{background-color:#dccfae}
.ui-touch .ui-fbx .ui-fbf .ui-seg button{padding:14h 4h!important}.ui-touch .ui-fbx :is(textarea,input){font-size:16px}.ui-touch .ui-fbl{position:relative}.ui-touch .ui-fbl:after{content:"";position:absolute;inset:-10px -7px}
.ui-pbox:has(.ui-fbx){margin-right:-4h;padding-right:4h}.ui-pbox .ui-fbx{min-height:100%;display:flex;flex-direction:column}.ui-pbox .ui-fbf{flex:1}.ui-pbox .ui-fbf textarea{flex:1 0 128h;max-height:250h}.ui-pbox .ui-fbx footer{margin:auto 0 0;padding:12h 0 2h}`;

export function createFeedback(version: string, build: string, canvas: HTMLCanvasElement): FbForm | null {
  if (!FEEDBACK_KEY) return null;
  let game: FbGame = { stop: () => true, go: () => {}, who: () => null, easyqa: () => null, facts: () => ({ screen: 'the game did not start' }), sound: () => {}, say: () => {}, placed: () => {}, busy: false };
  const qa: Line = EasyQA.init({ key: FEEDBACK_KEY, endpoint: FEEDBACK_ADDRESS, game: 'LastPost', build: { version, changelist: build, engine: 'Last Post' }, connect: 'send', consent: 'game', hotkey: null, errors: false, clip: false, canvas: () => canvas, locale: 'en', context: () => ({ ...game.facts() }) });

  // kind, bad, withPic, the picked pictures and the words stay until the message is out, also when the form is closed. They are only in the memory of this page
  let on = false, mid = false, frame: HTMLElement | null = null, form: ReturnType<typeof make> | null = null, kind = '', bad = '', withPic = true, withUi = true, trouble: unknown = null, plain: Blob | null = null, full: Blob | null = null, nowIs = '', home: HTMLElement | null = null;   // plain, full = the picture of this moment without and with the UI, nowIs = where that was. home = the pause menu, when the form lies in it
  let cap: Capture | null = null, taking = 0, turn = 0, blind = false, sending = false, sent = false, owed = false;   // cap = the picture and the facts. blind = there is nothing to take a picture of. owed = the page has to start again when the form is closed
  const draft = (): boolean => !!form && !!form.words.value.trim();

  // ---------- the pictures of F8 ----------
  // They lie in the browser of this computer, also when the game is closed. Where a browser keeps nothing they last as long as the page
  type FbPic = { at: number; blob: Blob; note: string }; let pics: FbPic[] = [], shooting = false; const picked = new Set<number>(), urls = new Map<Blob, string>();   // pics = the newest first
  const urlOf = (b: Blob): string => { let u = urls.get(b); if (!u) urls.set(b, u = URL.createObjectURL(b)); return u; };
  const stack = (): void => { pics.sort((a, b) => b.at - a.at); pics.splice(FB_KEEP); for (const at of picked) if (!pics.some(p => p.at === at)) picked.delete(at); for (const [b, u] of urls) if (b !== plain && b !== full && !pics.some(p => p.blob === b)) { URL.revokeObjectURL(u); urls.delete(b); } };
  const shelf = (f: (o: IDBObjectStore) => IDBRequest | void, write = false): Promise<any> => new Promise(done => {
    try {
      const q = indexedDB.open('lastpost-pictures', 1); q.onupgradeneeded = () => { q.result.createObjectStore('pictures', { keyPath: 'at' }); }; q.onerror = () => done(null);
      q.onsuccess = () => { const d = q.result, end = (v: unknown): void => { d.close(); done(v); }; try { const t = d.transaction('pictures', write ? 'readwrite' : 'readonly'), r = f(t.objectStore('pictures')); t.oncomplete = () => end(r ? r.result : null); t.onerror = t.onabort = () => end(null); } catch { end(null); } };
    } catch { done(null); }
  });
  const fetchPics = async (): Promise<void> => { const l = await shelf(o => o.getAll()); if (!Array.isArray(l)) return; for (const p of l as FbPic[]) if (p && p.at > 0 && p.blob instanceof Blob && !pics.some(q => q.at === p.at)) pics.push({ at: p.at, blob: p.blob, note: String(p.note || '') }); stack(); if (on) form?.show(); };
  const throwAway = (at: number): void => { pics = pics.filter(p => p.at !== at); stack(); void shelf(o => { o.delete(at); }, true); };
  const shoot = async (bare = false): Promise<void> => {   // bare = without the pause menu
    if (blind || !frame || shooting) return; shooting = true; const at = Date.now(), note = fbWhere(game.facts()), dim = faded(); let svg = ''; try { svg = page(bare || on); } catch { /* then without the UI */ }
    const flash = uiEl('div.fbflash'); frame.append(flash); flash.animate([{ opacity: 0.8 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }); setTimeout(() => flash.remove(), 190); game.sound('click');
    try {
      const c = await qa.capture(), raw = c.screenshot ? c.screenshot.blob : null; let b = raw; c.dispose(); if (svg) try { b = await paint(raw, svg, dim) || raw; } catch { /* then without the UI */ }
      if (!b) return; const p = { at, blob: b, note }; pics.push(p); if (on && picked.size < FB_MOST) picked.add(at); stack(); if (on) form?.show(); else proof(p);
      void shelf(o => { o.put(p); const k = o.getAllKeys(); k.onsuccess = () => { for (const old of (k.result as number[]).slice(0, -FB_KEEP)) o.delete(old); }; }, true);
    } finally { shooting = false; }
  };
  // a small card comes down from the top, shows what was taken and where to find it. A click on it opens the form with this picture
  let card: HTMLElement | null = null, cardT = 0; const noCard = (): void => { clearTimeout(cardT); card?.remove(); card = null; };
  const proof = (p: FbPic): void => {
    noCard(); if (!frame) return; const i = document.createElement('img'); i.src = urlOf(p.blob); i.alt = ''; const c = card = uiBtn('fbt.on', () => { if (game.busy) return; picked.add(p.at); if (picked.size > FB_MOST) picked.delete([...picked][0]); open(); }, i, uiEl('span', uiEl('b', 'Picture taken'), 'It waits under Feedback', tapState.on ? null : uiEl('kbd', 'Shift+8'))); frame.append(c);
    c.animate([{ transform: 'translateY(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' }); cardT = setTimeout(() => { c.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-60px)', opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' }); cardT = setTimeout(noCard, 150) as unknown as number; }, 3200) as unknown as number;
  };

  // ---------- who writes ----------
  // The website only claims who somebody is. The owner of the game can sign in with EasyQA, then their messages carry their own account there. Once is enough: the library keeps the sign-in of this browser alive
  let linking: Promise<boolean> | null = null, asking: SignIn | null = null, tried = false, stats: any = null, statsAt = 0;   // asking = a code is on the screen. tried = the website was asked to say yes, once is enough. stats = the numbers of EasyQA, {} = they are on their way
  const memo = (): { by?: string; no?: string } => { try { return JSON.parse(localStorage.getItem(FB_WHO) || '{}') || {}; } catch { return {}; } }, remember = (v: { by?: string; no?: string }): void => { try { localStorage.setItem(FB_WHO, JSON.stringify(v)); } catch { /* then it is asked again next time */ } };   // by = the account of the website that signed in with EasyQA, no = the one that pressed Not you
  const link = (quiet: boolean): Promise<boolean> => linking ??= (async () => {
    const me = game.who(), hub = game.easyqa();
    try {
      const s = await qa.signIn(); if (!s) return false; let yes = false;
      if (hub) try { const r = await Promise.race([hub.allow(s.userCode), new Promise(late => setTimeout(late, 12000))]) as any; yes = r === true || !!(r && r.ok); } catch { /* the website cannot do it, or not yet */ }
      if (!yes) { if (quiet) { s.cancel(); return false; } asking = s; form?.show(); }
      const t = await s.wait(); if (t && me) remember({ by: me.id }); return !!t;
    } catch { return false; } finally { linking = asking = null; form?.show(); }
  })();
  const unlink = (): void => { remember({ no: game.who()?.id }); void qa.signOut(); form?.show(); };
  // somebody else came to the website: the sign-in belonged to the account before. A guest changes nothing, but the form always says who a message comes from
  const account = (): void => { const me = game.who(), by = memo().by; if (me && by && by !== me.id && qa.tester) { remember({}); void qa.signOut(); } if (on) { greet(); form?.show(); } };
  // only for the owner: the numbers, and a try to sign in without a word
  const greet = (): void => {
    const me = game.who(), hub = me && me.owner ? game.easyqa() : null; if (!me || !hub) { stats = null; statsAt = 0; return; }
    if (Date.now() - statsAt > 300000) { statsAt = Date.now(); stats ||= {}; void (async () => { try { stats = await hub.numbers(); } catch { stats = null; } if (on) form?.show(); })(); }
    if (!qa.tester && !tried && memo().no !== me.id) { tried = true; void link(true); }
  };

  // ---------- the form ----------
  const make = () => {
    const words = document.createElement('textarea'), who = document.createElement('input'), err = uiEl('p.err'), brokeT = uiEl('p.over1'); let errT = 0, at: 'form' | 'link' | 'end' = 'form', eye = -1;   // eye = the picture that is open large: 0 = this moment, -1 = none
    words.spellcheck = false; words.maxLength = 1000; words.setAttribute('aria-label', 'Your message'); who.type = 'text'; who.maxLength = 64; who.autocomplete = 'off'; who.spellcheck = false; who.placeholder = 'Want an answer? A Discord name or an e-mail address'; who.setAttribute('aria-label', 'How the maker can answer you');
    const write = (): void => { if (!tapState.on) words.focus({ preventScroll: true }); };   // on a phone the keyboard would cover everything at once
    const complain = (t: string): void => { clearTimeout(errT); uiTx(err, t); show(); if (!t) return; game.sound('deny'); errT = setTimeout(() => { uiTx(err, ''); show(); }, 4000) as unknown as number; };
    const seg = (list: { id: string; name: string; icon?: string }[], pick: (id: string) => void): { e: HTMLElement; set(id: string): void } => { const all = list.map(k => ({ k, b: uiBtn('', () => { game.sound('click'); pick(k.id); }, k.icon ? uiIcon(k.icon) : null, uiEl('span', k.name)) })); return { e: uiEl('div.seg', ...all.map(x => x.b)), set: id => { for (const x of all) { uiCl(x.b, 'sel', x.k.id === id); x.b.setAttribute('aria-pressed', String(x.k.id === id)); } } }; };
    const kinds = seg(FB_KINDS, id => { kind = kind === id ? '' : id; show(); write(); }), levels = seg(FB_LEVELS, id => { bad = bad === id ? '' : id; show(); }), levelR = uiEl('div.fbr', uiEl('h4', 'How bad?'), levels.e);

    // ---- the pictures: this moment first, then the ones of F8. A press takes one along or leaves it here, the lens shows it large
    const cells = new Map<number, { e: HTMLElement; b: HTMLButtonElement; img: HTMLImageElement; no: HTMLElement; name: HTMLElement; when: HTMLElement; z: HTMLButtonElement }>(), row = uiEl('div.fbk'), tipK = uiEl('span', uiEl('kbd', 'F8'), ' keeps more pictures while you play.'), tipT = uiEl('span', 'You can take more in the pause menu.'), tip = uiEl('p.fbh', tipK, tipT);
    const blobOf = (id: number): Blob | null => id ? pics.find(p => p.at === id)?.blob || null : withUi && full ? full : plain || full, isIn = (id: number): boolean => id ? picked.has(id) : withPic;
    const pick = (id: number): void => { if (sending) return; if (!id) withPic = !withPic; else if (picked.has(id)) picked.delete(id); else if (picked.size < FB_MOST) picked.add(id); else { complain('Three of them at most.'); return; } game.sound('click'); show(); };
    const cellOf = (id: number) => { let q = cells.get(id); if (q) return q; const img = document.createElement('img'), no = uiEl('i'), name = uiEl('b'), when = uiEl('small'), b = uiBtn('fbcb', () => pick(id), uiEl('span.fbp', img, no, uiEl('span.tbox', uiIcon('check'))), name, when), z = uiBtn('fbz', () => { game.sound('paper'); eye = id; show(); }); img.alt = ''; img.decoding = 'async'; z.title = 'Look at it'; z.setAttribute('aria-label', 'Look at it'); z.insertAdjacentHTML('beforeend', FB_LENS); cells.set(id, q = { e: uiEl('div.fbc', b, z), b, img, no, name, when, z }); return q; };
    const ids = (): number[] => [...(blind && !plain && !full ? [] : [0]), ...pics.map(p => p.at)];
    const showPics = (): void => {
      row.style.setProperty('--fb-shape', Math.max(1.4, Math.min(2.2, innerWidth / innerHeight)).toFixed(2)); const l = ids(); for (const [id, q] of cells) if (!l.includes(id)) { q.e.remove(); cells.delete(id); }
      l.forEach((id, i) => {
        const p = pics.find(q => q.at === id), q = cellOf(id), b = blobOf(id), u = b ? urlOf(b) : ''; if (row.children[i] !== q.e) row.insertBefore(q.e, row.children[i] || null); if (u && q.img.getAttribute('src') !== u) q.img.setAttribute('src', u); uiSh(q.img, !!u && !(!id && taking)); uiTx(q.no, id || (u && !taking) ? '' : taking ? 'One moment' : 'No picture');
        const name = p ? p.note : 'Now', when = p ? fbWhen(p.at) : nowIs; uiTx(q.name, name); uiTx(q.when, when); q.b.title = p ? name + ', ' + fbWhen(p.at, true) : ''; uiCl(q.e, 'sel', isIn(id) && !!b); q.b.setAttribute('aria-pressed', String(isIn(id) && !!b)); q.b.setAttribute('aria-label', name + ', ' + when); q.b.disabled = sending || !b; uiSh(q.z, !!b);
      });
      uiSh(row, !!l.length); uiSh(tip, !pics.length && !blind); uiSh(tipK, !tapState.on); uiSh(tipT, tapState.on);
    };
    row.append(tip); row.addEventListener('wheel', e => { const to = row.scrollLeft + e.deltaY; if (e.deltaX || to < 0 || to > row.scrollWidth - row.clientWidth) return; e.preventDefault(); row.scrollLeft = to; }, { passive: false });
    const uiTick = (): HTMLButtonElement => uiBtn('tick', () => { game.sound('click'); withUi = !withUi; show(); }, uiEl('span.tbox', uiIcon('check')), uiEl('span', 'Show the UI')), tickUi = uiTick(), again = uiBtn('fbl', () => { game.sound('click'); take(); }, 'Take a new one'), under = uiEl('div.fbn', tickUi, again);
    // one of them large, over everything
    const vI = document.createElement('img'), vP = uiEl('div.fbvp', vI), vT = uiEl('b'), vPick = uiBtn('tick', () => pick(eye), uiEl('span.tbox', uiIcon('check')), uiEl('span', 'Send it')), vUi = uiTick(), vDel = uiBtn('fbl', () => { const l = ids(), i = l.indexOf(eye); game.sound('paper'); throwAway(eye); eye = l[i + 1] ?? (i > 1 ? l[i - 1] : -1); show(); }, 'Delete'), vX = uiBtn('x', () => shutEye(), uiIcon('remove')), view = uiEl('div.layer.fbv.on', vP, uiEl('div.fbvb', vT, vPick, vUi, vDel, vX)), shutEye = (): void => { game.sound('paper'); eye = -1; show(); };
    vI.alt = 'The picture, large'; vX.setAttribute('aria-label', 'Close'); vP.addEventListener('click', shutEye); view.addEventListener('wheel', e => e.stopPropagation(), { passive: true }); uiSh(view, false);
    const step = (d: number): void => { const l = ids(), to = l[l.indexOf(eye) + d]; if (to === undefined || !blobOf(to)) return; game.sound('paper'); eye = to; show(); };

    // ---- who it comes from, and what only the owner sees
    const asT = uiEl('b'), asE = uiEl('em', 'EasyQA'), asX = uiBtn('fbl', () => { game.sound('click'); unlink(); }, 'Not you?'), asW = uiTogWait('Signing you in to EasyQA'), wayT = uiEl('span'), wait = uiTogWait(wayT);
    const signB = uiBtn('fbl', () => { game.sound('click'); turnTo('link'); void link(false).then(ok => { if (at !== 'link') return; turnTo('form'); if (ok) game.sound('stamp'); else complain('EasyQA did not sign you in. Try it once more.'); }); }, 'Use your EasyQA account'), asP = uiEl('p.fbas', uiEl('span', 'From'), asT, asE, asX, signB);
    const go = (path: string): void => { game.sound('click'); window.open(FB_APP + encodeURIComponent(String(stats?.project || '')) + path, '_blank', 'noopener'); }, num = (icon: string, title: string, path: string): { b: HTMLButtonElement; n: HTMLElement; t: HTMLElement } => { const n = uiEl('b'), t = uiEl('span'), b = uiBtn('fbg', () => go(path), uiIcon(icon), n, t); b.title = title; return { b, n, t }; };
    const nNew = num('radio', 'Feedback that nobody has looked at yet', '/feedback'), nBad = num('gap', 'Crashes that are still open', '/crashes'), nPl = num('crowd', 'Players in the last seven days', '/analytics'), ownT = uiEl('span'), own = uiEl('div.fbown', ownT, nNew.b, nBad.b, nPl.b, uiBtn('fbl', () => go(''), 'EasyQA'));
    const showOwn = (): void => { const s = stats && stats.linked !== false ? stats.stats || {} : null; uiSh(own, !!s); if (!s) return; const at = stats.state && stats.state !== 'ok' ? Date.parse(stats.stats_at) : 0; uiTx(ownT, 'Only you see this' + (at ? ', from ' + fbWhen(at, true) : '')); for (const [q, v, one, many] of [[nNew, s.reports, 'new', 'new'], [nBad, s.crashes, 'crash', 'crashes'], [nPl, s.players, 'player', 'players']] as [typeof nNew, unknown, string, string][]) { uiSh(q.b, typeof v === 'number'); if (typeof v === 'number') { uiTx(q.n, v.toLocaleString('en')); uiTx(q.t, v === 1 ? one : many); } } };

    // ---- the three pages: write, sign in, and what became of it
    const send = uiBtn('slab', () => { void post(); }, uiIcon('radio'), uiEl('span', 'Send')), body = uiEl('div.fbf', own, brokeT, kinds.e, levelR, words, row, under, who, uiEl('footer', uiEl('div', asP, asW, err, wait), send));
    const code = uiEl('div.fbcode'), codeAt = uiEl('p'), codeW = uiTogWait('Waiting for you'), openB = uiBtn('slab', () => { game.sound('click'); if (asking) window.open(asking.verificationUriComplete, '_blank', 'noopener'); }, 'Open EasyQA'), linkE = uiEl('div', uiEl('div.fbd', uiEl('div', uiEl('h3', 'Press Approve on EasyQA'), codeAt, code)), uiEl('footer', uiEl('div', codeW), uiEl('div.fbq', uiBtn('slab.ghost', () => { game.sound('paper'); turnTo('form'); asking?.cancel(); }, 'Cancel'), openB)));
    const stampT = uiEl('b'), stampN = uiEl('span'), stamp = uiEl('div.stamp', stampT, stampN), endH = uiEl('h3'), endT = uiEl('p'), seeT = uiEl('span'), see = uiBtn('fbl', () => { game.sound('click'); if (seeAt) window.open(seeAt, '_blank', 'noopener'); }, seeT), backT = uiEl('span'); let seeAt = '';
    const more = uiBtn('slab.ghost', () => { game.sound('paper'); sent = false; turnTo('form'); take(); write(); }, 'Send another'), back = uiBtn('slab', () => { game.sound('click'); if (sent) close(); else { turnTo('form'); write(); } }, backT), end = uiEl('div', uiEl('div.fbd', uiEl('div', endH, endT, see), stamp), uiEl('footer', uiEl('span'), uiEl('div.fbq', more, back)));
    const inner = uiEl('div.fbx', body, linkE, end), sheet = uiEl('section.sheet.fbs.on', uiEl('header', uiEl('h2', 'Feedback'), uiBtn('x', () => { game.sound('paper'); close(); }, uiIcon('remove'))), inner), layer = uiEl('div.layer.fb', sheet);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (on && !home) game.placed(); }).observe(sheet);   // the sheet stands beside its row in the menu, so it has to move when it grows
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Feedback'); uiSh(layer, false); uiSh(linkE, false); uiSh(end, false); inner.addEventListener('paste', e => e.stopPropagation());
    const turnTo = (p: typeof at): void => { at = p; uiSh(body, p === 'form'); uiSh(linkE, p === 'link'); uiSh(end, p === 'end'); show(); };
    const show = (): void => {
      const k = FB_KINDS.find(q => q.id === kind), me = game.who(), t = qa.tester; kinds.set(kind); levels.set(bad); uiSh(levelR, !!k?.bad); words.placeholder = k ? k.hint : FB_HINT; words.readOnly = sending; uiSh(brokeT, !!trouble); uiTx(brokeT, trouble ? 'The game broke. ' + fbText(trouble).replace(/^Error: /, '').slice(0, 160) : ''); showPics(); showOwn();
      const both = !!plain && !!full; const may = withPic && !blind && (both || !!taking), fresh = !!cap && draft() && !blind; uiCl(tickUi, 'sel', withUi); uiSh(tickUi, may); uiSh(again, fresh); uiSh(under, may || fresh); tickUi.disabled = sending || !both; again.disabled = sending;
      const b = eye < 0 || !on ? null : blobOf(eye); if (!b) eye = -1; uiSh(view, !!b); if (b) { const p = pics.find(q => q.at === eye), u = urlOf(b); if (vI.getAttribute('src') !== u) vI.setAttribute('src', u); uiTx(vT, p ? p.note + ', ' + fbWhen(p.at, true) : 'Now' + (nowIs ? ', ' + nowIs : '')); uiCl(vPick, 'sel', isIn(eye)); uiCl(vUi, 'sel', withUi); uiSh(vUi, !eye && both); uiSh(vDel, !!eye); vPick.disabled = vUi.disabled = vDel.disabled = sending; }
      const line = !sending && !err.textContent, quiet = !!linking && !asking; uiTx(asT, t ? t.name : me ? me.name : ''); uiSh(asE, !!t); uiSh(asX, !!t); uiSh(signB, !t && !!me && me.owner); uiSh(asP, line && !quiet && !!(t || me)); uiSh(asW, line && quiet); uiSh(who, !t); uiSh(wait, sending); send.disabled = sending || !!taking;
      if (at === 'link') { uiTx(code, asking ? asking.userCode : 'One moment'); uiTx(codeAt, asking ? 'It shows the same code. If it does not open, go to ' + asking.verificationUri.replace(/^https?:\/\//, '') + '.' : ''); uiSh(codeW, !!asking); openB.disabled = !asking; }
    };
    const finish = (r: SendResult, ran: boolean): void => {   // ran = the sign-in with EasyQA had run out, so it went without it
      const ok = r.state === 'sent', wait2 = r.state === 'queued'; eye = -1; uiTx(stampT, ok ? 'Received' : wait2 ? 'Waiting' : 'Not sent'); uiCl(stamp, 'bad', !ok && !wait2); uiTx(stampN, ok ? r.displayId : wait2 ? 'No line' : ''); uiSh(stampN, !!stampN.textContent); uiTx(endH, ok ? 'Loud and clear.' : wait2 ? 'The line is dead.' : 'It did not go out.');
      uiTx(endT, ok ? ran ? 'Your sign-in with EasyQA has run out, so it came without your account.' : qa.tester ? '' : 'Thank you. The maker of the game reads every message.' : wait2 ? r.kept ? 'Your message waits on this computer and goes out by itself.' : 'Leave the game open. Your message goes out when the line is back.' : (/could not be sent/.test(r.message) ? '' : r.message + ' ') + 'Your words are still here.');
      seeAt = ok && qa.tester && r.url ? r.url : ''; uiTx(seeT, ok ? 'Open ' + (r.displayId || 'it') + ' on EasyQA' : ''); uiSh(see, !!seeAt); uiSh(more, sent); uiTx(backT, sent ? 'Close' : 'Back to the message'); turnTo('end'); back.focus({ preventScroll: true }); game.sound(sent ? 'stamp' : 'deny');
      stamp.animate([{ opacity: 0, transform: 'rotate(-5deg) scale(1.7)' }, { opacity: 1, transform: 'rotate(-5deg) scale(.95)', offset: 0.75 }, { opacity: 1, transform: 'rotate(-5deg) scale(1)' }], { duration: 170, easing: 'ease-in' });
    };
    send.title = 'Ctrl+Enter'; words.addEventListener('input', () => { if (cap && !blind) show(); });
    // what goes along, the oldest first and this moment last
    const chosen = (): { blob: Blob; note: string }[] => { const b = withPic ? blobOf(0) : null, l = pics.filter(p => picked.has(p.at)).reverse().map(p => ({ blob: p.blob, note: p.note + ', ' + fbWhen(p.at, true) })); return b ? [...l, { blob: b, note: 'Now' + (nowIs ? ', ' + nowIs : '') }] : l; };
    return { layer, view, sheet, inner, words, who, err, show, finish, complain, write, chosen, turnTo, step, shutEye, way: (k: number) => uiTx(wayT, 'On its way' + (k > 0 && k < 1 ? ', ' + Math.round(k * 100) + '%' : '')), get at() { return at; }, get eye() { return eye; } };
  };

  // ---------- the picture of this moment ----------
  const drop = (): void => { taking = 0; plain = full = null; stack(); cap?.dispose(); cap = null; };
  const faded = (): number => { const o = parseFloat(canvas.style.opacity); return o >= 0 && o < 1 ? 1 - o : 0; };   // a film fades by the canvas, and the library copies it as if it did not
  // the library takes a picture of the 3D world only. The UI lies over it as a page, so the browser draws that page once more into the picture. Where a browser refuses, there is no switch for it. bare = without the pause menu
  const page = (bare = true): string => {
    if (!frame || typeof XMLSerializer === 'undefined' || frame.parentElement?.style.opacity === '0') return ''; const copy = frame.cloneNode(true) as HTMLElement, look = document.createElement('style'), all = document.createElement('div'), twins = copy.querySelectorAll<HTMLElement>('*');
    // a copy forgets what was typed, where a slider stands, how far a list was scrolled and how far something had moved
    const twin = new Map<Element, HTMLElement>(); frame.querySelectorAll<HTMLElement>('*').forEach((e, i) => { const t = twins[i]; twin.set(e, t); if (e.tagName === 'INPUT') t.setAttribute('value', (e as HTMLInputElement).value); else if (e.tagName === 'TEXTAREA') t.textContent = (e as HTMLTextAreaElement).value; if (e.scrollTop || e.scrollLeft) for (const k of t.children) (k as HTMLElement).style.translate = -e.scrollLeft + 'px ' + -e.scrollTop + 'px'; });
    for (const a of frame.getAnimations({ subtree: true })) { const f = a.effect as KeyframeEffect | null, t = f && f.target && !f.pseudoElement ? twin.get(f.target) : null; if (t) { const now = getComputedStyle(f!.target!) as any; for (const k of f!.getKeyframes()) for (const p in k) if (p !== 'offset' && p in now) (t.style as any)[p] = now[p]; } }
    for (const e of copy.querySelectorAll((bare ? '.ui-pause,' : '') + '.ui-fb,.ui-fbo,.ui-fbv,.ui-fbt,.ui-fbflash,style')) e.remove();
    look.textContent = [...document.querySelectorAll('style')].map(e => e.textContent).join('\n') + '\n*,*:before,*:after{animation:none!important;transition:none!important}'; all.setAttribute('style', 'position:relative;overflow:hidden;width:' + innerWidth + 'px;height:' + innerHeight + 'px'); all.append(look, copy);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + innerWidth + '" height="' + innerHeight + '"><foreignObject width="100%" height="100%">' + new XMLSerializer().serializeToString(all) + '</foreignObject></svg>';
  };
  // at least as large as the window, so that small letters stay readable when the world is drawn with less
  const paint = async (shot: Blob | null, svg: string, dim = 0): Promise<Blob | null> => {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode(); const under = shot ? await createImageBitmap(shot) : null, c = document.createElement('canvas'); c.width = Math.round(Math.min(1920, Math.max(under ? under.width : 0, innerWidth * Math.min(2, devicePixelRatio || 1)))); c.height = Math.round(c.width * innerHeight / innerWidth);
    const x = c.getContext('2d')!; x.fillStyle = '#12161C'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; if (under) { x.globalAlpha = 1 - dim; x.drawImage(under, 0, 0, c.width, c.height); x.globalAlpha = 1; under.close(); } x.drawImage(img, 0, 0, c.width, c.height);
    return new Promise(done => c.toBlob(done, 'image/jpeg', 0.85));
  };
  const take = (): void => {
    drop(); const my = taking = ++turn, dim = faded(); let svg = ''; try { svg = blind ? '' : page(); } catch { /* then without the UI */ } nowIs = blind ? '' : fbWhere(game.facts()); form?.show();
    void qa.capture().then(async c => {
      if (my !== taking) { c.dispose(); return; } if (blind) c.removeScreenshot(); const shot = c.screenshot ? c.screenshot.blob : null; let both: Blob | null = null; if (svg) try { both = await paint(shot, svg, dim); } catch { /* then without the UI */ }
      if (my !== taking) { c.dispose(); return; } taking = 0; plain = shot; full = both; cap = c; form?.show();
    });
  };

  // ---------- sending ----------
  async function post(): Promise<void> {
    const f = form, c = cap; if (!f || !c || sending || taking) return; const text = f.words.value.trim(), e = trouble, k = FB_KINDS.find(q => q.id === kind);
    if (!text && !e) { f.complain('Write a few words first.'); f.words.focus({ preventScroll: true }); return; }
    sending = true; f.complain(''); f.way(0); game.sound('click'); if (linking && !asking) await Promise.race([linking, new Promise(late => setTimeout(late, 9000))]);   // the owner is being signed in right now
    const l = f.chosen(), last = l.length ? l[l.length - 1].blob : null, one = l.length > 1 ? await fbSheet(l).catch(() => null) || last : last, pic = !!one && (one === c.screenshot?.blob || !!await c.replaceScreenshot(one));
    // only while the message goes out: the play notes stay without a name
    const me = game.who(), t = qa.tester, how = t ? '' : f.who.value.trim(), both = me && how ? me.name + ', ' + how : how; qa.setPlayer(me ? { id: me.id, displayName: me.name } : null);
    const r = await qa.send(c, { description: text || 'The game broke. No words from the player.', tags: [kind || (e ? 'bug' : 'other')], severity: k?.bad ? bad || null : null, contact: both.length > 64 ? how : both, includeScreenshot: pic, onProgress: f.way, ...(e ? { title: fbText(e).slice(0, 200) } : {}), fields: { ...(k ? { about: k.name } : {}), ...(pic && picked.size ? { pictures: (one === last ? l.slice(-1) : l).map(p => p.note).join(' / ') } : {}), ...(e ? { error: fbText(e).slice(0, 1000), where: String((e as Error).stack || '').replace(/\bfile:\S*\//g, '').slice(0, 1000) } : {}) } });
    qa.setPlayer(null); sending = false; sent = r.state !== 'rejected'; const ran = !!t && !qa.tester; if (ran) tried = false; if (sent) { f.words.value = ''; kind = bad = ''; trouble = null; withPic = withUi = true; picked.clear(); drop(); } f.show(); if (on) { f.finish(r, ran); return; }
    game.say(r.state === 'sent' ? 'Your message has arrived. Thank you.' : r.state === 'queued' ? 'The line is dead. Your message goes out later.' : 'Your message did not go out. Shift+8 opens it again.', r.state === 'rejected' ? 'bad' : 'info'); sent = false;
  }
  let back2: HTMLButtonElement | null = null;   // who came with the keyboard goes on at the button that opened the form
  const open = (): void => {
    const from = document.activeElement; if (on || !frame || !game.stop()) return; on = true; back2 = from?.tagName === 'BUTTON' ? from as HTMLButtonElement : null; offer(null); noCard(); if (!form) { form = make(); const fade = frame.querySelector(':scope > .ui-fade'), over = fade && fade.parentNode === frame ? fade : null; frame.insertBefore(form.layer, over); frame.insertBefore(form.view, over); }
    const f = form; if (trouble && !kind) kind = 'bug'; uiSh(f.layer, true); if (!blind) void fetchPics(); account(); f.turnTo('form'); game.sound('paper'); if (!sending && (!cap || !draft())) take(); game.placed(); f.show(); f.sheet.scrollTop = 0; if (home) home.scrollTop = 0; f.write();
    if (!home) f.sheet.animate([{ transform: mid ? 'translateY(30px)' : 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
  };
  const close = (stay = false): void => { if (!on || !form) return; on = sent = false; asking?.cancel(); uiSh(form.layer, false); form.words.blur(); (document.activeElement as HTMLElement | null)?.blur?.(); if (back2?.offsetParent) back2.focus({ preventScroll: true }); back2 = null; if (!sending && !draft()) { picked.clear(); drop(); } form.show(); game.placed(); game.go(stay); if (owed) restart(); };
  // the mark behind the address may not become a step back in the history: then the button Quit game could not close the window any more
  const restart = (): void => { if (on || sending) { owed = true; return; } if (draft()) offer('The game has to start again.', 'Your message is not sent yet. Shift+8 opens it.', 'Start again', () => location.reload()); else { if (trouble) try { history.replaceState(null, '', FB_LOST); } catch { location.hash = FB_LOST; } location.reload(); } };

  // ---------- the strip that offers it when something went wrong ----------
  let strip: HTMLElement | null = null, stripT = 0;
  const offer = (big: string | null, text = '', label = 'Tell the maker', go: () => void = open, stay = false): void => { clearTimeout(stripT); strip?.remove(); strip = null; if (!big || !frame) return; strip = uiEl('div.fbo.on', uiEl('p', uiEl('b', big), text), uiBtn('slab', go, uiEl('span', label), go === open ? uiEl('kbd.key', 'Shift+8') : null), stay ? null : uiBtn('x', () => offer(null), uiIcon('remove'))); frame.append(strip); if (!stay && go === open) stripT = setTimeout(() => offer(null), 25000) as unknown as number; };
  const seen = new Set<string>(), broke = (e: unknown): void => { const t = fbText(e); if (seen.has(t) || seen.size > 4) return; seen.add(t); trouble = e; if (on) form?.show(); else offer('Something broke.', t.slice(0, 140).replace(/[.!?]?$/, '.') + ' The maker can only repair what they know about.'); };
  // not what an extension of the browser does wrong, and not what the browser refuses
  const ours = (e: unknown, from = ''): boolean => e instanceof Error && !(typeof DOMException !== 'undefined' && e instanceof DOMException) && !/-extension:/.test(from + (e.stack || ''));
  addEventListener('error', e => { if (ours(e.error, e.filename)) broke(e.error); }); addEventListener('unhandledrejection', e => { if (ours(e.reason)) broke(e.reason); });

  // F8 keeps a picture, whatever is on the screen. Shift+8, or the 8 of the number pad, opens and closes the form wherever one is, but not while somebody writes: there it is a letter. While it is open the game hears no key: they only work in the form
  const writes = (t: EventTarget | null): boolean => { const q = t as HTMLInputElement | null; return q?.tagName === 'TEXTAREA' || (q?.tagName === 'INPUT' && q.type !== 'range'); };
  addEventListener('keydown', e => {
    if (e.code === 'F8' && !e.ctrlKey && !e.altKey && !e.metaKey && frame && !blind) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) void shoot(); return; }
    if ((e.code === 'Numpad8' || (e.code === 'Digit8' && e.shiftKey)) && !writes(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) { if (game.busy && !on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (on) { game.sound('paper'); close(); } else open(); return; }
    if (!on || !form) return; e.stopImmediatePropagation(); if (e.isComposing) return;
    if (e.code === 'Escape') { e.preventDefault(); if (e.repeat) return; if (form.eye >= 0) form.shutEye(); else { game.sound('paper'); close(); } } else if (form.eye >= 0 && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); form.step(e.code === 'ArrowLeft' ? -1 : 1); } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.ctrlKey) { e.preventDefault(); if (form.at === 'form') void post(); }
    else if (e.code === 'Tab') { const all = [...(form.eye >= 0 ? form.view : home ? form.inner : form.sheet).querySelectorAll<HTMLElement>('button,textarea,input,[tabindex]')].filter(q => q.getClientRects().length && !(q as HTMLButtonElement).disabled), at = all.indexOf(document.activeElement as HTMLElement), to = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + all.length) % all.length; e.preventDefault(); all[to]?.focus(); }
  }, true);
  qa.on('sent', () => { if (!sending) game.say('Your message from before has arrived. Thank you.', 'good'); }); qa.on('tester', () => { if (on) form?.show(); });

  const dress = (f: HTMLElement): void => { frame = f; const css = document.createElement('style'); css.textContent = uiLook(fbCss); f.append(css); };
  let notes = false; return {
    open, close, shoot: () => { void shoot(true); }, account, get on() { return on; }, place(m, dim, into = null) { mid = m; home = on ? into : null; if (form) { const at = home || form.sheet; if (form.inner.parentNode !== at) { if (home) home.replaceChildren(form.inner); else form.sheet.append(form.inner); } uiSh(form.layer, on && !home); uiCl(form.layer, 'mid', m); uiCl(form.layer, 'on', m); uiCl(form.layer, 'dim', dim); } }, broke,
    attach(f, g) { dress(f); game = g; if (location.hash !== FB_LOST) return; try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; } const e = new Error('The graphics chip was taken away (WebGL context lost), the page started again.'); e.name = 'Graphics'; e.stack = ''; trouble = e; offer('The graphics chip gave up.', 'The game had to start again. The maker can only repair what they know about.'); },
    chip() { blind = true; const e = new Error('The graphics chip was taken away (WebGL context lost).'); e.name = 'Graphics'; e.stack = ''; trouble = e; if (on) form!.show(); }, again() { owed = true; restart(); },
    fallback(root, note, e) { blind = true; trouble = e; if (!frame) dress(uiFrame(root)); const ask = (): void => { uiSh(note, !trouble); if (trouble) offer('The game could not start.', fbText(e).replace(/^Error: /, ''), 'Tell the maker', open, true); }; game = { ...game, go: ask, placed: () => this.place(true, false) }; ask(); },
    allow(s) { notes = s.notes; if (qa.consent.telemetry !== notes) qa.setConsent({ crash: false, telemetry: notes, media: false, surveys: false }); },
    note(name, f) { if (notes) qa.track(name, f); },
  };
}
