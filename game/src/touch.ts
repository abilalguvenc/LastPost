// Playing with fingers. Everything here ends in the same keys and the same mouse the rest of the game listens to, only the stick and the two-finger grip are new.
import { clamp } from './math.ts';
import { tapState } from './taps.ts';
import { uiBtn, uiCl, uiEl, uiIcon, uiLook, uiSh, uiTx, uiUse } from './ui.ts';
import type { Hud } from './types.ts';

export interface TouchGame {
  canvas: HTMLElement; root: HTMLElement; frame: HTMLElement; keys: Set<string>; pressed: Set<string>;
  mouse: { x: number; y: number; dx: number; dy: number; l: boolean; r: boolean; lNow: boolean; lUp: boolean; wheel: number; over: boolean };
  readonly mode: string; readonly first: boolean; readonly still: boolean; readonly over: boolean; readonly online: boolean; readonly listed: boolean; readonly talk: string;   // still = a menu lies on top, over = the night is lost or won, listed = the list of players is open
  readonly tool: string | null; readonly line: boolean; readonly hand: number;   // by day: what is in the hand, and whether it is drawn as a row
  pause(): void; letGo(): void; wake(): void; skip(): void; drop(): void; turn(): void; changed(): void;
}
export interface Touch {
  readonly on: boolean; readonly stick: { x: number; z: number } | null; readonly at: { x: number; y: number } | null; readonly grab: boolean; readonly twist: number;
  step(dt: number): void; after(): void; hud(h: Hud): void; wide(): void; clear(): void;
}
// the button that does what stands in the prompt: its beginning, the word on the button, the icon
const TCH_DO: [string, string, string][] = [['Help', 'Help', 'medic'], ['Repair', 'Repair', 'repair'], ['Rebuild', 'Rebuild', 'repair'], ['Clean', 'Clean', 'repair'], ['Climb down', 'Down', 'arrow'], ['Climb', 'Climb', 'arrow'], ['Tap fast', 'Push', 'push']];
const TCH_R = 46, TCH_LOOK = 2.5, TCH_AGAIN = 0.2;   // the stick, how far the view turns for a finger, and how fast a held trigger pulls a pistol

const tchCss = `
.ui-touch{touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.ui-touch :is(.ui-key,.ui-rem kbd,.ui-whor kbd,.ui-wheel>p,.ui-plcur,.ui-slot small,.ui-thr small,.ui-duck){display:none!important}
.ui-touch .ui-x{padding:13px!important;margin:-6px}.ui-touch .ui-who input,.ui-touch .ui-chform input{font-size:16px}
.ui-tk{position:absolute;inset:0;pointer-events:none;color:var(--bone);font-weight:700;font-stretch:80%}
.ui-tk{--k:1;--o:polygon(29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%)}.ui-touch:not(.ui-small) .ui-tk{--k:1.25}
/* a button is a little bigger for the finger than for the eye: before = the plate, after = its line */
.ui-tkb{position:absolute;pointer-events:auto;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:52k;height:52k;font-size:12.5px;line-height:.9;z-index:0}.ui-tkb .ui-ic{width:22k;height:22k;opacity:.9}
.ui-tkb:before,.ui-tkb:after{content:"";position:absolute;inset:4k;z-index:-1;clip-path:var(--o);background:rgba(18,22,28,.42)}.ui-tkb:after{background:rgba(232,220,192,.6);clip-path:polygon(evenodd,29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%,29% 0,calc(29% + .6px) 1.5px,1.5px calc(29% + .6px),1.5px calc(71% - .6px),calc(29% + .6px) calc(100% - 1.5px),calc(71% - .6px) calc(100% - 1.5px),calc(100% - 1.5px) calc(71% - .6px),calc(100% - 1.5px) calc(29% + .6px),calc(71% - .6px) 1.5px,calc(29% + .6px) 1.5px)}
.ui-tkb.ui-hit:before{background:rgba(232,220,192,.45)}.ui-tkb.ui-sel{color:var(--ink)}.ui-tkb.ui-sel:before{background:var(--amber)}
.ui-tkb>span{display:none}.ui-tknew .ui-tkb>span{display:block}.ui-tknew .ui-tkb .ui-ic{width:17k;height:17k}
.ui-tkfire{right:64k;bottom:56k;width:80k;height:80k}.ui-tkfire .ui-ic,.ui-tknew .ui-tkfire .ui-ic{width:32k;height:32k}.ui-tkfire:before{background:rgba(18,22,28,.5)}
.ui-tkaim{right:12k;bottom:124k;width:56k;height:56k}.ui-tkjump{right:11k;bottom:35k}.ui-tkload{right:66k;bottom:3k;width:54k;height:54k}.ui-tkpush{right:146k;bottom:37k;width:50k;height:50k}.ui-tkfir2{left:14k;bottom:124k;width:56k;height:56k}.ui-tkfir2>span{display:none!important}.ui-tkping{right:74k;bottom:140k;width:54k;height:54k}.ui-tkcro{right:14k;bottom:183k}
.ui-tk .ui-tkuse{right:142k;bottom:104k;width:72k;height:44k;color:var(--ink);font-size:14px}.ui-tk .ui-tkuse>span{display:block}.ui-tk .ui-tkuse .ui-ic{width:18k;height:18k;opacity:1}.ui-tkuse.ui-tkdown .ui-ic{transform:rotate(180deg)}.ui-tkuse:before{background:var(--amber);clip-path:none}.ui-tkuse:after{display:none}
.ui-tkrow{position:absolute;left:50%;top:4px;transform:translateX(-50%);display:flex;gap:0}.ui-tkrow .ui-tkb{position:relative;width:42k;height:42k}.ui-tkrow .ui-tkb .ui-ic{width:16k!important;height:16k!important}.ui-tkrow .ui-tkb>span{display:none}
.ui-tkday .ui-tkrow{left:auto;right:calc(326u + 20px);top:calc(62u + 8px);transform:none;flex-direction:column}
.ui-tkst{position:absolute;left:0;top:0;width:92px;height:92px;margin:-46px;clip-path:var(--o);background:rgba(18,22,28,.32)}.ui-tkst i{position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px;clip-path:var(--o);background:rgba(232,220,192,.6)}.ui-tkst.ui-sel{background:rgba(244,166,42,.4)}
.ui-root .ui-tkmenu{position:absolute;right:0;top:0;width:50px;height:55u;display:flex;align-items:center;justify-content:center;pointer-events:auto;background:var(--ink);color:var(--bone)}.ui-tkmenu i{display:block;width:22px;height:14px;border:solid currentColor;border-width:3px 0;position:relative}.ui-tkmenu i:after{content:"";position:absolute;left:0;right:0;top:2.5px;height:3px;background:currentColor}
.ui-tkbar{position:absolute;left:50%;bottom:132u;transform:translateX(-50%);display:flex;gap:10px}.ui-root .ui-tkbar .ui-slab{pointer-events:auto;min-height:42px;min-width:88px;font-size:16px!important;box-shadow:inset 0 0 0 2px var(--bone)}
.ui-tkrot{display:none;position:absolute;inset:0;z-index:60;background:var(--ink);color:var(--bone);pointer-events:auto;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;font-size:17px}.ui-tkrot b{font-size:34px;line-height:1}.ui-tkrot .ui-ic{width:52px;height:52px;color:var(--amber)}
@media (orientation:portrait) and (max-width:700px){.ui-touch .ui-tkrot{display:flex}}
/* the marks of the night move to the top, the thumbs need the bottom */
.ui-touch .ui-nleft{left:14px;top:10px;bottom:auto;width:200u;flex-direction:column-reverse;justify-content:flex-end;gap:5u}.ui-touch .ui-nco,.ui-touch .ui-guards{margin:0}.ui-touch .ui-nleft .ui-big{font-size:28u;min-width:46u}.ui-touch .ui-nhp .ui-nbar{height:9u}.ui-touch .ui-nco .ui-nbar{height:5u}.ui-touch .ui-gd{font-size:15u;height:19u}.ui-touch .ui-gd.ui-low{height:24u;font-size:16u}.ui-touch .ui-nhp .ui-ic{width:18u;height:18u;margin:0 4u}
.ui-touch .ui-nright{inset:0;flex-direction:row;align-items:flex-end;justify-content:center;gap:6px;padding-bottom:7px}.ui-touch .ui-nright .ui-big{font-size:32u}.ui-touch .ui-nclk{position:absolute;right:14px;top:10px;gap:10u;font-size:16u}.ui-touch .ui-nclk .ui-sunl{width:76u}.ui-touch .ui-nkil{position:absolute;right:14px;top:30px;font-size:16u}.ui-touch .ui-nkil .ui-ic{width:18u;height:18u}
.ui-touch .ui-wpn{position:absolute;left:50%;bottom:43px;transform:translateX(-50%);align-items:baseline;gap:9u;font-size:16u}.ui-touch .ui-wpn .ui-gun{display:none}.ui-touch .ui-mags{min-width:0;gap:6u}.ui-touch .ui-resv{font-size:18u}.ui-touch .ui-rl2{position:absolute;left:50%;bottom:69px;margin-left:-65u;width:130u;height:5u!important}.ui-touch .ui-slots{order:1;gap:4px}.ui-touch .ui-thrs{order:2;gap:4px}
.ui-touch .ui-slot,.ui-touch .ui-thr{pointer-events:auto;touch-action:none;height:32px;min-width:44px;justify-content:center;padding:0 5px;background:rgba(18,22,28,.42);border-bottom-width:2px}.ui-touch .ui-thr{min-width:40px}.ui-touch .ui-slot .ui-ic{width:38u;height:15u}.ui-touch .ui-thr .ui-ic{width:18u;height:18u}.ui-touch .ui-thr b{font-size:16u}
.ui-touch .ui-nco>span:last-child{display:none}.ui-touch .ui-words{top:82px;bottom:auto;width:min(52%,440px);font-size:16u;line-height:1.15;gap:2px;text-align:center}.ui-touch .ui-word i{width:8u;height:14u;flex:none}
.ui-touch .ui-horde{top:48px;font-size:21u;padding:5px 0}.ui-touch .ui-horde span{padding:4px 18px}.ui-touch .ui-horde:before,.ui-touch .ui-horde:after{height:4px;background-size:auto}.ui-touch .ui-prom{top:58%;font-size:16u;pointer-events:none}.ui-touch .ui-prom kbd{font-size:16u;padding:3u 7u 2u}.ui-touch .ui-mk .ui-ic{width:24u;height:24u}.ui-touch .ui-mark:not(.ui-m-call) .ui-mk{font-size:15u}
@media (max-width:760px){.ui-touch .ui-words{left:57%;width:290px}}
/* a phone: everything small, one thing at a time */
.ui-small .ui-poster .ui-scene{display:none}.ui-small .ui-poster:not(.ui-end) .ui-ppad{padding-top:18h;overflow-y:auto}.ui-small .ui-logo{width:300h;margin:0 0 22h!important}.ui-small .ui-poster .ui-mi{padding:14h 8h!important}.ui-root.ui-small .ui-menu .ui-poster .ui-mbt{height:78h}.ui-root.ui-small .ui-menu .ui-poster .ui-mbt.ui-less{height:66h}
.ui-small .ui-sheet{left:616h;top:12px;bottom:auto;width:min(1060h,calc(100% - 640h));max-height:calc(100% - 24px);overflow-y:auto}.ui-small .ui-credits{max-height:none;overflow:visible}
.ui-small .ui-sheet.ui-psheet{left:50%;top:50%;width:min(1522h,calc(100% - 24px));height:calc(100% - 16px);overflow:hidden}.ui-small .ui-pcols{grid-template-columns:340h 1fr}.ui-small .ui-pside{padding:22h 30h 20h 34h}.ui-small .ui-setp,.ui-small .ui-crs{grid-template-columns:1fr}.ui-small .ui-setp>.ui-keys2{grid-column:1}.ui-small .ui-sheet .ui-setb{min-height:0}.ui-root.ui-small .ui-pcols nav .ui-mi{min-height:72h}.ui-root.ui-small .ui-fbx .ui-fbn .ui-tick{min-height:64h}
.ui-touch .ui-setr{min-height:68h}.ui-touch .ui-range{height:56h}.ui-touch .ui-range::-webkit-slider-thumb{width:30h;height:46h;margin-top:-19h}.ui-touch .ui-seg button{padding:14h 6h!important}
.ui-tkh{display:grid;grid-template-columns:170h 1fr;gap:4h 18h;padding:9h 0;border-bottom:1h solid var(--rule);font-size:20h;line-height:1.25}.ui-tkh b{font-size:24h}.ui-tkh .ui-ic{display:inline-block;width:16px;height:16px;margin-right:6px;vertical-align:-3px}
.ui-small .ui-form{width:min(1300h,calc(100% - 24px));margin-left:0;translate:-50% -50%}.ui-small .ui-togsh{max-height:calc(100% - 20px)}
.ui-small .ui-strip{padding-right:56px}.ui-small .ui-strip small{display:none}.ui-small .ui-strip .ui-fd small{display:block;font-size:15u}.ui-small .ui-fd em{display:none}.ui-small .ui-dayn{min-width:0;padding:0 11u;flex:none}.ui-small .ui-time{flex:none}.ui-small .ui-dayn b{font-size:24u}.ui-small .ui-time{padding:0 10u}.ui-small .ui-time .ui-sunl,.ui-small .ui-dusk{display:none}.ui-small .ui-clk{font-size:25u;min-width:0}.ui-small .ui-spd{min-width:44px;text-align:center!important}.ui-small .ui-spd .ui-ic{margin:auto}
.ui-small .ui-stock{flex:5 1 auto}.ui-small .ui-stock.ui-right{flex:2 1 auto}.ui-small .ui-stk{display:flex;align-items:center;justify-content:center;flex:1 1 auto;gap:4u;min-width:0;padding:0 4u}.ui-small .ui-stk .ui-ic{width:20u;height:20u}.ui-small .ui-stk b{font-size:20u}.ui-small .ui-delta{left:4u;bottom:0;font-size:14u}
@media (max-width:720px){.ui-small .ui-spd{min-width:37px}.ui-small .ui-stk{gap:3u;padding:0 3u}.ui-small .ui-stk b{font-size:18u}.ui-small .ui-stk .ui-ic{width:17u;height:17u}.ui-small .ui-dayn{padding:0 8u}.ui-small .ui-time{padding:0 7u}}
.ui-small .ui-people{left:8px;top:58px;width:50px;max-height:calc(100% - 66px)}.ui-small .ui-phd b{display:none}.ui-small .ui-phd{padding:2px 8px}.ui-small .ui-people .ui-card{width:46px;height:42px}.ui-small .ui-card .ui-cb,.ui-small .ui-people .ui-card>em{display:none}.ui-small .ui-card .ui-role{width:100%}.ui-small .ui-card.ui-hurt .ui-role{background:var(--red)}.ui-small .ui-card.ui-open{transform:none;box-shadow:0 0 0 3px var(--amber)}.ui-small .ui-toglk{display:none}
.ui-small .ui-full{left:64px;top:58px;max-height:calc(100% - 66px);overflow-y:auto;z-index:2}
.ui-small .ui-side{right:8px;top:58px;width:272px;max-height:calc(100% - 122px)!important}.ui-small .ui-tab{min-height:38px}.ui-small .ui-about{min-height:0;padding:5px 12u 6px!important}.ui-small .ui-about p:not(.ui-err){display:none}
.ui-small .ui-nbox{right:8px;bottom:8px;width:272px}.ui-small .ui-start{min-height:46px;font-size:19px!important;gap:2px 10px;padding:6px 8px;transform:none}.ui-small .ui-start .ui-ic{width:20px;height:20px}.ui-small .ui-nammo,.ui-small .ui-nleft2{display:none}
.ui-small .ui-radio{left:66px;right:290px;width:auto;transform:none;bottom:8px}.ui-small .ui-rbtn{min-height:28px;padding:2px 9px!important;font-size:12.5px;gap:9px}.ui-small .ui-rbtn>.ui-ic{width:20px;height:20px}.ui-small .ui-rls .ui-rl:nth-child(-n+2){display:none!important}.ui-small .ui-rall{max-height:46vh}.ui-small .ui-hint{white-space:normal;width:max-content;max-width:100%;font-size:12.5px;line-height:1.15;padding:5px 9px}
.ui-small .ui-visit{top:58px;left:calc((100% - 216px)/2);width:calc(100% - 360px)}.ui-small .ui-visit>.ui-role{width:40px}.ui-small .ui-vbt{width:112px}.ui-small .ui-evening{left:calc(50% - 111px)}.ui-small .ui-evening b{font-size:28u}.ui-small .ui-visit{font-size:12.5px}.ui-small .ui-tkbar{left:auto;right:10px;bottom:10px;transform:none}
.ui-small.ui-hold .ui-side,.ui-small.ui-hold .ui-nbox,.ui-small.ui-hold .ui-full{display:none!important}.ui-small.ui-hold .ui-radio{background:none}.ui-small.ui-hold .ui-rbtn{visibility:hidden}.ui-small .ui-prow,.ui-small .ui-plab small{display:none}.ui-small .ui-plab .ui-role{width:28px;font-size:15px}.ui-small .ui-ptx{padding:7px 7px 7px 6px}.ui-small .ui-ptx b{font-size:14px}
.ui-tkpick>*:not(.ui-tkping,.ui-tkst){display:none!important}
`;

export function createTouch(G: TouchGame): Touch {
  type Role = 'stick' | 'look' | 'day' | 'grab' | 'none';
  interface Finger { role: Role; x0: number; y0: number; x: number; y: number; key: string; e: HTMLElement | null }
  const F = new Map<number, Finger>(), M = G.mouse, inWorld = (t: EventTarget | null): boolean => t === G.canvas || t === G.root || t === document.body || t === document.documentElement;
  const onSign = (t: HTMLElement | null): boolean => !!t && !!t.closest && !!t.closest('.st-rpin');   // the signs lie over a good part of the road map: a finger on one can move, turn and zoom it too, and a tap still chooses
  const o = { stick: null as { x: number; z: number } | null, at: null as { x: number; y: number } | null, grab: false, twist: 0 };
  let last: Hud | null = null, off = false, pinchD = 0, pinchA = 0, notch = 0, again = 0, wasNight = false, askWide = false, seen = '';
  // ---------- the buttons, made when the first finger comes
  let all: { night: HTMLElement; day: HTMLElement; st: HTMLElement; knob: HTMLElement; use: HTMLElement; aim: HTMLElement; load: HTMLElement; duck: HTMLElement; bar: HTMLElement; drop: HTMLElement; undo: HTMLElement; mates: HTMLElement[] } | null = null;
  const but = (key: string, cls: string, icon: string, text: string): HTMLElement => { const e = uiEl('div.tkb' + (cls ? '.' + cls : ''), icon ? uiIcon(icon) : null, text ? uiEl('span', text) : null); e.dataset.tk = key; return e; };
  const make = (): NonNullable<typeof all> => {
    if (all) return all; const css = document.createElement('style'); css.textContent = uiLook(tchCss).replace(/(?<![\w.])(\d+)k\b/g, 'calc(var(--k)*$1px)'); G.frame.append(css);
    const knob = uiEl('i'), st = uiEl('div.tkst', knob), use = but('KeyE', 'tkuse', 'repair', 'Repair'), aim = but('aim', 'tkaim', 'aim', 'Aim'), load = but('KeyR', 'tkload', 'reload', 'Reload'), duck = but('KeyC', 'tkcro', 'crouch', 'Crouch'), mates = (): HTMLElement[] => [but('talk', '', 'radio', 'Talk'), but('KeyT', '', 'talk', 'Write'), but('Tab', '', 'crowd', 'Players')], m1 = mates(), m2 = mates();
    const night = uiEl('div.tk', st, but('fire', 'tkfire', 'light', 'Fire'), but('fire', 'tkfir2', 'light', ''), aim, but('Space', 'tkjump', 'arrow', 'Jump'), load, but('KeyX', 'tkpush', 'push', 'Shove'), but('KeyG', 'tkping', 'pin', 'Ping'), duck, use, uiEl('div.tkrow', but('pause', '', 'pause', 'Menu'), but('KeyF', '', 'torch', 'Torch'), ...m1));
    const drop = uiBtn('slab', () => G.drop(), uiIcon('check'), uiEl('span', 'Done')), undo = uiBtn('slab', () => G.drop(), uiIcon('remove'), uiEl('span', 'Cancel')), bar = uiEl('div.tkbar', uiBtn('slab', () => G.turn(), uiIcon('turn'), uiEl('span', 'Turn')), drop, undo), menu = uiBtn('tkmenu', () => G.pause(), uiEl('i')); menu.setAttribute('aria-label', 'Menu');
    const day = uiEl('div.tk.tkday', uiEl('div.tkrow', ...m2), bar, menu); uiSh(st, false); uiSh(use, false); uiSh(night, false); uiSh(day, false);
    const over = G.frame.querySelector('.ui-pause'); G.frame.insertBefore(night, over); G.frame.insertBefore(day, over); G.frame.append(uiEl('div.tkrot', uiIcon('turn'), uiEl('b', 'Turn your phone'), uiEl('span', 'Last Post is played sideways.')));
    // the guns and the bombs in the corner are buttons too
    G.frame.querySelectorAll<HTMLElement>('.ui-slot').forEach((e, i) => { e.dataset.tk = 'Digit' + (i + 1); }); G.frame.querySelectorAll<HTMLElement>('.ui-thr').forEach((e, i) => { e.dataset.tk = 'Digit' + (i + 5); });
    return all = { night, day, st, knob, use, aim, load, duck, bar, drop, undo, mates: [...m1, ...m2] };
  };
  const fit = (): void => { uiCl(G.frame, 'touch', tapState.on); uiCl(G.frame, 'small', tapState.on && Math.min(innerWidth, innerHeight) < 560); };
  const use = (on: boolean): void => { tapState.on = on; if (on) make(); else { clear(); if (all) { uiSh(all.night, false); uiSh(all.day, false); } } fit(); dispatchEvent(new Event('resize')); G.changed(); };
  const tell = (type: 'keydown' | 'keyup', code: string): void => { dispatchEvent(new KeyboardEvent(type, { code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true })); };

  // ---------- fingers
  const place = (x: number, y: number): void => { M.x = x / innerWidth * 2 - 1; M.y = 1 - y / innerHeight * 2; };
  const count = (r: Role): Finger[] => [...F.values()].filter(f => f.role === r);
  const puts = (): boolean => G.hand > 0 || (!!G.tool && !G.line && G.tool !== 'move' && G.tool !== 'remove');   // these are put down where the finger lets go, the others work like a held button
  const push = (f: Finger): void => {
    const k = f.key; if (!k) return; uiCl(f.e!, 'hit', true);
    if (k === 'fire') { M.l = M.lNow = true; again = TCH_AGAIN; } else if (k === 'aim') M.r = !M.r; else if (k === 'pause') G.pause(); else if (k === 'talk') tell('keydown', G.talk); else if (k === 'Tab') tell(G.listed ? 'keyup' : 'keydown', 'Tab');
    else if (k !== 'KeyT') { if (k === 'KeyE' || k === 'Space' || k === 'KeyG') G.keys.add(k); G.pressed.add(k); }
  };
  const lift = (f: Finger, gone: boolean): void => {
    const k = f.key; if (!k) return; uiCl(f.e!, 'hit', false); if (k === 'fire') { if (![...F.values()].some(q => q.key === 'fire')) M.l = false; } else if (k === 'KeyE' || k === 'Space' || k === 'KeyG') { G.keys.delete(k); if (gone && k === 'KeyG') G.letGo(); } else if (k === 'talk') tell('keyup', G.talk); else if (k === 'KeyT' && !gone) tell('keydown', 'KeyT');   // the keyboard of a phone only opens at the end of a tap
  };
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') { if (tapState.on) use(false); return; } if (!tapState.on) use(true); G.wake();
    const t = e.target as HTMLElement, b = t && t.closest ? t.closest<HTMLElement>('[data-tk]') : null; const sign = !b && onSign(t); if (!b && !sign && !inWorld(t)) return; if (G.still || G.listed && !b) return; if (G.mode === 'dusk') { G.skip(); return; }
    const f: Finger = { role: 'none', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, key: b ? b.dataset.tk! : '', e: b }; F.set(e.pointerId, f);
    if (G.mode === 'night') { if (b) { f.role = /^(fire|aim|Space|KeyE|KeyR|KeyX)$/.test(f.key) ? 'look' : 'none'; push(f); } else f.role = f.x < innerWidth * 0.45 && !count('stick').length ? 'stick' : 'look'; }
    else if (G.mode === 'day') { if (b) { push(f); return; } const had = count('day'); if (had.length) { f.role = had[0].role = 'grab'; if (M.l) { M.l = M.lNow = false; M.lUp = true; M.over = false; off = true; } pinchD = 0; } else if (!count('grab').length) { f.role = 'day'; place(f.x, f.y); M.over = true; if (!puts()) { M.l = true; M.lNow = !sign; } } }
  }, true);
  addEventListener('pointermove', e => {
    const f = F.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (f.role === 'look') { M.dx += dx * TCH_LOOK; M.dy += dy * TCH_LOOK; } else if (f.key === 'KeyG') o.at = { x: (f.x - f.x0) * 1.1, y: (f.y - f.y0) * 1.1 }; else if (f.role === 'day') { place(f.x, f.y); M.over = true; }
  }, true);
  const end = (e: PointerEvent, gone: boolean): void => {
    const f = F.get(e.pointerId); if (!f) return; F.delete(e.pointerId); lift(f, gone);
    if (f.role === 'day') { if (puts()) { if (!gone) M.lNow = true; } else { M.l = false; M.lUp = true; if (gone) { M.over = false; off = true; } } }
    if (f.role === 'grab') for (const q of count('grab')) q.role = 'none';
  };
  addEventListener('pointerup', e => end(e, false), true); addEventListener('pointercancel', e => end(e, true), true);
  // the browser would send a pretended mouse after every tap, zoom on a double tap and mark text
  for (const n of ['touchstart', 'touchend', 'touchmove']) document.addEventListener(n, e => { const t = e.target as HTMLElement; if (e.cancelable && t && (inWorld(t) || (t.closest && t.closest('[data-tk]')))) e.preventDefault(); }, { passive: false });
  addEventListener('touchend', () => G.wake(), true); addEventListener('resize', fit);
  const clear = (): void => { for (const f of F.values()) { if (f.e) uiCl(f.e, 'hit', false); if (f.key === 'talk') tell('keyup', G.talk); } F.clear(); o.stick = o.at = null; o.grab = false; o.twist = 0; off = false; G.letGo(); };

  if (tapState.on) { make(); fit(); }
  return {
    get on() { return tapState.on; }, get stick() { return o.stick; }, get at() { return o.at; }, get grab() { return o.grab; }, get twist() { return o.twist; }, clear,
    step(dt) {
      if (!tapState.on) return; const a = make(), night = G.mode === 'night' && !G.still && !G.over, day = G.mode === 'day' && !G.still; uiSh(a.night, night); uiSh(a.day, day); uiCl(a.night, 'tknew', G.first);   /* the first night the buttons say what they are */
      for (const m of a.mates) uiSh(m, G.online);
      if (night !== wasNight) { wasNight = night; if (!night) last = null; } const now = G.mode + G.still; if (now !== seen) { seen = now; clear(); G.keys.clear(); M.l = M.r = false; }
      uiCl(G.frame, 'hold', day && (!!G.tool || G.hand > 0)); uiSh(a.bar, day && (!!G.tool || G.hand > 0)); uiSh(a.drop, !G.hand); uiSh(a.undo, G.hand > 0);
      if (night && innerHeight > innerWidth && innerWidth <= 700) { G.pause(); return; }
      const s = count('stick')[0]; if (night && s) {
        const x = s.x - s.x0, y = s.y - s.y0, l = Math.hypot(x, y), k = l < 7 ? 0 : Math.min(1, l / TCH_R) / l, run = l > TCH_R * 1.25 && -y > l * 0.7 && !M.r && !M.l; o.stick = { x: x * k, z: -y * k }; if (run) G.keys.add('ShiftLeft'); else G.keys.delete('ShiftLeft');
        uiSh(a.st, true); uiCl(a.st, 'sel', run); a.st.style.transform = 'translate(' + s.x0 + 'px,' + s.y0 + 'px)'; a.knob.style.transform = 'translate(' + x * k * TCH_R + 'px,' + y * k * TCH_R + 'px)';
      } else { if (o.stick) G.keys.delete('ShiftLeft'); o.stick = null; uiSh(a.st, false); }
      if (night && M.l && last && last.holding === 'gun' && !last.wheel && (again -= dt) <= 0) { again = TCH_AGAIN; M.lNow = true; }   // a held trigger also fires a gun that wants one pull for every shot
      uiCl(a.aim, 'sel', M.r); uiCl(a.duck, 'sel', !!last && !!last.low);
      const g = day && !off ? count('grab') : []; o.twist = 0; o.grab = g.length > 1; if (g.length > 1) {
        const [p, q] = g, d = Math.max(20, Math.hypot(q.x - p.x, q.y - p.y)), w = Math.atan2(q.y - p.y, q.x - p.x); place((p.x + q.x) / 2, (p.y + q.y) / 2); M.over = true;
        if (!pinchD) { pinchD = d; pinchA = w; notch = 0; } notch += Math.log(d / pinchD) / Math.log(1.12); let t = w - pinchA; if (t > Math.PI) t -= Math.PI * 2; if (t < -Math.PI) t += Math.PI * 2; o.twist = clamp(t, -0.3, 0.3); pinchD = d; pinchA = w;
        if (Math.abs(notch) >= 1) { M.wheel = -Math.sign(notch); notch -= Math.sign(notch); }
      }
    },
    after() { off = false; if (o.at && ![...F.values()].some(f => f.key === 'KeyG')) o.at = null; },
    hud(h) { last = h; if (!all) return; uiCl(all.night, 'tkpick', !!h.wheel);   /* the wheel needs the whole screen. The finger that opened it picks, from where it went down, and lifting it gives the order */ const held = [...F.values()].some(f => f.key === 'KeyE'); uiSh(all.use, held || (!!h.prompt && /^E {2}/.test(h.prompt))); uiCl(all.load, 'sel', h.holding === 'gun' && h.reload === null && h.mag <= h.magSize * 0.2 && h.reserve !== 0); if (h.prompt && /^E {2}/.test(h.prompt)) { h.prompt = h.prompt.slice(3); const d = TCH_DO.find(q => h.prompt!.startsWith(q[0])) || ['', 'Use', 'check']; uiTx(all.use.lastElementChild as HTMLElement, d[1]); uiUse(all.use.firstElementChild as SVGSVGElement, d[2]); uiCl(all.use, 'tkdown', d[1] === 'Down'); }   /* the button says the word, so the prompt needs no key */ },
    wide() {   // a phone has no room to give away. An iPhone does not allow it, then it stays as it is
      if (!tapState.on || document.fullscreenElement || askWide) return; askWide = true; const d = document.documentElement, turn = (): void => { const s = screen.orientation as unknown as { lock?: (w: string) => Promise<void> }; try { if (s && s.lock) s.lock('landscape').catch(() => {}); } catch { /* not here */ } };
      try { const p = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : null; if (p) p.then(turn, () => {}).finally(() => { askWide = false; }); else askWide = false; } catch { askWide = false; }
    },
  };
}
