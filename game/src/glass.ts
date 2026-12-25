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
// #size at the end of the address shows what the browser says about the screen, for a phone nobody here has
if (location.hash === '#size') setInterval(() => {
  let e = document.getElementById('size'); if (!e) { e = document.createElement('pre'); e.id = 'size'; e.style.cssText = 'position:fixed;left:50%;top:0;z-index:99;margin:0;padding:4px 8px;background:#12161C;color:#E8DCC0;font:12px/1.3 monospace;pointer-events:none'; document.body.append(e); }
  const p = document.createElement('i'), px = (v: string): number => { p.style.cssText = 'position:fixed;visibility:hidden;width:0;height:' + v; return Math.round(p.getBoundingClientRect().height); }; document.body.append(p);
  const v = window.visualViewport, d = document.documentElement;
  e.textContent = ['game ' + [glass.x, glass.w, glass.h], 'inner ' + [innerWidth, innerHeight], 'outer ' + [outerWidth, outerHeight], 'visual ' + (v ? [Math.round(v.width), Math.round(v.height), Math.round(v.offsetTop)] : '-'), 'page ' + [d.clientWidth, d.clientHeight], 'dvh svh lvh ' + ['100dvh', '100svh', '100lvh'].map(px), 'notch t r b l ' + ['top', 'right', 'bottom', 'left'].map(s => px('env(safe-area-inset-' + s + ',0px)')), 'screen ' + [screen.width, screen.height]].join('\n'); p.remove();
}, 700);
