// The part of the screen the game may use. On a phone with a notch the page takes the whole glass, and #world and #ui keep clear of the notch (see build.mjs). In a frame the page around it does that.
// x = where it begins, w and h = its size. Whoever needs the size of the picture or the place of a finger asks here, not the window.
export const glass = { x: 0, w: 1920, h: 1080 };
const glsLook = (): boolean => {
  const tall = innerHeight + 'px', st = document.documentElement && document.documentElement.style; if (st && st.setProperty) st.setProperty('--tall', tall);
  const e = document.getElementById('ui'), r = e && e.getBoundingClientRect ? e.getBoundingClientRect() : null, ok = !!r && r.width > 0 && r.height > 0, x = ok ? r!.left : 0, w = ok ? r!.width : innerWidth || 1920, h = ok ? r!.height : innerHeight || 1080, other = x !== glass.x || w !== glass.w || h !== glass.h;
  glass.x = x; glass.w = w; glass.h = h; return other;
};
// this listener is the first one: all others already find the new size
glsLook(); addEventListener('resize', glsLook);
// Chrome on an iPhone is late with the new size after a turn, and does not always tell
const glsLate = (): void => { for (const ms of [150, 500, 1200]) setTimeout(() => { if (glsLook()) dispatchEvent(new Event('resize')); }, ms); };
addEventListener('orientationchange', glsLate); addEventListener('pageshow', glsLate);
// Chrome on an iPhone often keeps the height it had upright after a turn, and paints the rest grey. A new page does not help. Chrome works it out again when a finger scrolls the page: then it puts its bars away and gives us their room too.
// So the page becomes long, and a sheet asks for a swipe. It has to stay long: Chrome brings the bars back as soon as everything fits. All we show is pinned to the glass, so nothing moves. The same stands in play.js of games.bilalguvenc.com
const glsChrome = /iPhone.*CriOS/.test(navigator.userAgent || ''), glsShort = (): boolean => innerWidth > innerHeight && Math.min(screen.width, screen.height) - innerHeight > 90 && !/^(INPUT|TEXTAREA)$/.test(document.activeElement ? document.activeElement.tagName : '');
if (glsChrome) {
  // a finger on the game must not scroll that long page: it would bring the bars back
  document.addEventListener('touchmove', e => { let q = e.target as HTMLElement | null; if (!e.cancelable || !q || !q.closest || q.closest('#swipe,input,textarea,select')) return; for (; q && q !== document.body; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return; e.preventDefault(); }, { passive: false });
}
if (glsChrome && window.top === window) {
  let sheet: HTMLElement | null = null, t = 0; const away = (): void => { if (sheet) { sheet.remove(); sheet = null; } }, look = (): void => { if (glsLook()) dispatchEvent(new Event('resize')); if (!glsShort()) away(); };
  const ask = (): void => {
    look(); if (sheet || !glsShort()) return; document.documentElement.classList.add('long'); sheet = document.createElement('div'); sheet.id = 'swipe';
    sheet.innerHTML = '<svg viewBox="0 0 24 24" width="54" height="54" fill="#F4A62A"><path d="M12 2l8 9h-5v11H9V11H4z"/></svg><b>Swipe up</b><span>Chrome then gives the game the whole screen.</span><button type="button">Play without it</button>';
    sheet.querySelector('button')!.onclick = away; document.body.append(sheet);
  };
  const turned = (): void => { const my = ++t; for (const ms of [700, 1500]) setTimeout(() => { if (my === t) ask(); }, ms); };
  addEventListener('resize', () => { if (!glsShort()) away(); }); addEventListener('scroll', () => { for (const ms of [100, 400, 900]) setTimeout(look, ms); }, { passive: true });
  matchMedia('(orientation: landscape)').addEventListener('change', turned); turned();
}
// #size at the end of the address shows what the browser says about the screen, for a phone nobody here has
if (location.hash === '#size') setInterval(() => {
  let e = document.getElementById('size'); if (!e) { e = document.createElement('pre'); e.id = 'size'; e.style.cssText = 'position:fixed;left:50%;top:0;z-index:99;margin:0;padding:4px 8px;background:#12161C;color:#E8DCC0;font:12px/1.3 monospace;pointer-events:none'; document.body.append(e); }
  const p = document.createElement('i'), px = (v: string): number => { p.style.cssText = 'position:fixed;visibility:hidden;width:0;height:' + v; return Math.round(p.getBoundingClientRect().height); }; document.body.append(p);
  const v = window.visualViewport, d = document.documentElement;
  e.textContent = ['game ' + [glass.x, glass.w, glass.h], 'inner ' + [innerWidth, innerHeight], 'outer ' + [outerWidth, outerHeight], 'visual ' + (v ? [Math.round(v.width), Math.round(v.height), Math.round(v.offsetTop)] : '-'), 'page ' + [d.clientWidth, d.clientHeight], 'dvh svh lvh ' + ['100dvh', '100svh', '100lvh'].map(px), 'notch t r b l ' + ['top', 'right', 'bottom', 'left'].map(s => px('env(safe-area-inset-' + s + ',0px)')), 'screen ' + [screen.width, screen.height]].join('\n'); p.remove();
}, 700);
