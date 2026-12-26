// The first script of the page. Nearly everything is still on its way when it runs: it shows how much has arrived, unpacks the models in the meantime, and says so when something never comes.
// game/build.mjs puts this file into the page as it is. Behind it stand the game and more than a hundred small scripts with its data (tools/pieces.mjs), and each of them calls LOAD once. These three names are known in the whole page, so nothing else may stand out here.
const FILES = {}, SOUNDS = {}, LOAD = (() => {
  const box = document.getElementById('load'), note = document.getElementById('note'), all = +box.dataset.all, now = () => performance.now(), disk = location.protocol === 'file:';
  let here = 0, shown = 0, last = now(), pace = 200, came = false, ended = false, whole = false, gone = false, quiet = false, broken = null;   // came = the game itself is here. ended = the last piece the menu needs is here, whole = and all of them are unpacked
  const parts = [], work = []; let pre = '';   // pre = the beginning of a text that came in several pieces

  // ---------- what one sees ----------
  // The bar and the door of the logo move by CSS, so they go on while the page is busy. A step takes as long as the last piece was on its way: that makes one movement out of many
  const to = k => { if (k <= shown) return; shown = k; box.style.setProperty('--t', Math.round(pace) + 'ms'); box.style.setProperty('--k', k.toFixed(4)); box.setAttribute('aria-valuenow', Math.round(k * 100)); };
  const say = text => { note.textContent = text; note.style.display = text ? 'block' : 'none'; };
  // nine tenths of the way are what has to arrive, the rest is the graphics chip and the start of the game
  const arrived = n => { document.currentScript.remove(); if (ended) return; const t = now(); pace = Math.min(900, Math.max(90, t - last)); last = t; here += n; to(0.9 * here / all); };
  const fail = () => { if (gone) return; gone = true; clearInterval(watch); box.classList.add('out'); document.getElementById('ui').before(box); };   // the light goes out, and the logo stays behind the words that say why
  const stop = text => { if (came) broken = new Error(text); else { fail(); say(text); } };   // the game says it itself, when it is there
  const watch = setInterval(() => { if (ended || gone) { clearInterval(watch); if (quiet) say(''); return; } const q = now() - last > 12000; if (q !== quiet) { quiet = q; say(q ? 'Nothing arrives at the moment. Check your internet connection, then load the page again.' : ''); } }, 1000);
  document.addEventListener('DOMContentLoaded', () => { if (!ended && !gone) stop(disk ? 'This file is not complete. Please download the game again.' : 'A part of the game did not arrive. Please load the page again.'); });

  // ---------- unpacking ----------
  const BROKEN = disk ? 'This file is broken. Please download the game again.' : 'A part of the game arrived broken. Please load the page again.';
  const bytes = text => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text); const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  // browsers from before 2023 cannot unpack by themselves. This is the same by hand (RFC 1951)
  const inflate = (b, size) => {
    const out = new Uint8Array(size), far = [], long = [], order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]; let at = 2, o = 0, hold = 0, n = 0, end = 0;   // hold = the next n bits. The first two bytes only say how it was packed
    const more = () => { if (at > b.length + 8) throw new Error(BROKEN); hold |= b[at++] << n; n += 8; };   // behind the end only zeros would follow, for ever
    const bits = k => { while (n < k) more(); const v = hold & (1 << k) - 1; hold >>>= k; n -= k; return v; };
    const tree = l => { const count = new Uint16Array(17), first = new Uint16Array(17); let top = 1; for (const k of l) if (k) { count[k]++; if (k > top) top = k; } for (let k = 1; k < 16; k++) first[k + 1] = first[k] + count[k] << 1; const t = new Uint16Array(1 << top); l.forEach((k, s) => { if (!k) return; let c = first[k]++, r = 0; for (let i = 0; i < k; i++) { r = r << 1 | c & 1; c >>= 1; } for (; r < t.length; r += 1 << k) t[r] = s << 4 | k; }); return t; };
    const read = t => { while (n < 15) more(); const q = t[hold & t.length - 1]; if (!q) throw new Error(BROKEN); hold >>>= q & 15; n -= q & 15; return q >> 4; };
    for (let i = 0, v = 3; i < 28; i++) { const x = i < 8 ? 0 : (i >> 2) - 1; long.push([v, x]); v += 1 << x; } long.push([258, 0]); for (let i = 0, v = 1; i < 30; i++) { const x = i < 4 ? 0 : (i >> 1) - 1; far.push([v, x]); v += 1 << x; }
    while (!end) {
      end = bits(1); const type = bits(2); let codes, ways;
      if (type === 0) { at -= n >> 3; hold = n = 0; const k = b[at] | b[at + 1] << 8; at += 4; out.set(b.subarray(at, at + k), o); at += k; o += k; continue; }
      if (type === 1) { codes = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); ways = tree(Array(30).fill(5)); }
      else { const c = bits(5) + 257, w = bits(5) + 1, h = bits(4) + 4, l = Array(19).fill(0), a = []; for (let i = 0; i < h; i++) l[order[i]] = bits(3); const t = tree(l); while (a.length < c + w) { const s = read(t); if (s < 16) a.push(s); else { const x = s === 16 ? a[a.length - 1] : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k; k--) a.push(x); } } codes = tree(a.slice(0, c)); ways = tree(a.slice(c)); }
      for (;;) { const s = read(codes); if (s < 256) { out[o++] = s; continue; } if (s === 256) break; const l = long[s - 257], k = l[0] + bits(l[1]), f = far[read(ways)], d = f[0] + bits(f[1]); for (let i = 0; i < k; i++, o++) out[o] = out[o - d]; }
    }
    let x = 1, y = 0; for (let i = 0; i < size;) { for (const stop = Math.min(size, i + 3800); i < stop; i++) { x += out[i]; y += x; } x %= 65521; y %= 65521; }   // the last four bytes are a sum over everything
    const q = b.length - 4; if (o !== size || x !== (b[q + 2] << 8 | b[q + 3]) || y !== (b[q] << 8 | b[q + 1])) throw new Error(BROKEN); return out;
  };
  const open = async (text, size) => { const b = bytes(text); let r = b; try { r = typeof DecompressionStream === 'undefined' ? inflate(b, size) : new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch { /* not what was sent */ } if (r === b || r.length !== size) throw new Error(BROKEN); return r; };
  // tools/pieces.mjs has sorted every part so that things that are alike stand side by side. Here each gets its old order back
  const back = {
    bytes: b => b.slice(),
    points: (b, n) => {
      const m = (b.length - n * 11) / 12, r = new Uint8Array(n * 20); let at = m * 12, top = 0, k = 12;
      for (let i = 0, to = 0; i < n; i++, to += 8) { const p = top - (b[at + i] | b[at + n + i] << 8 | b[at + n * 2 + i] << 16); if (p === top) top++; for (let c = p * 4; c < m * 12; c += m * 4) { r[to++] = b[c]; r[to++] = b[c + 1]; r[to++] = b[c + 2]; r[to++] = b[c + 3]; } }
      at += n * 3; for (const w of [3, 1, 4]) { for (let i = 0; i < n; i++) for (let q = i * 20 + k, e = q + w; q < e; q++) r[q] = b[at++]; k += w; } return r;
    },
    corners: (b, w) => { const n = b.length / w, r = w === 4 ? new Uint32Array(n) : new Uint16Array(n); let top = 0; for (let i = 0; i < n; i++) { let v = b[i] | b[n + i] << 8; if (w === 4) v |= b[n * 2 + i] << 16 | b[n * 3 + i] << 24; r[i] = top - v; if (r[i] >= top) top = r[i] + 1; } return new Uint8Array(r.buffer); },
    rows: (b, w) => { const n = b.length / 4, h = n / w, r = new Uint32Array(n); let at = 0; for (let k = 0; k < 32; k += 8) for (let c = 0; c < w; c++) for (let y = 0; y < h; y++) r[y * w + c] |= b[at++] << k; for (let i = w; i < n; i++) r[i] += r[i - w]; return new Uint8Array(r.buffer); },
  };
  const lods = l => { for (const m of l) { m.v = parts[m.v]; m.i = parts[m.i]; } };
  const fill = files => { for (const f of Object.values(files)) { for (const r of Object.values(f.rigs)) r.rows = parts[r.rows]; for (const c of Object.values(f.chars)) { c.looks.data = parts[c.looks.data]; lods(c.lods); } for (const p of Object.values(f.props)) lods(p.lods); } Object.assign(FILES, files); parts.length = 0; };

  return {
    to, fail,
    // the game. It starts when the loading screen has been painted once, and then waits for its data in ready()
    go(n, game) { arrived(n); came = true; let run = () => { run = () => {}; game(); }; requestAnimationFrame(() => setTimeout(() => run())); setTimeout(() => run(), 400); },   // a page in the background is not painted
    more(n, text) { arrived(n); pre += text; },
    models(n, list, text) { arrived(n); const from = parts.length, size = list.reduce((s, p) => s + p[1], 0), whole = pre + text; pre = ''; parts.length += list.length; work.push(open(whole, size).then(b => { let at = 0; list.forEach(([kind, k, wide], i) => { parts[from + i] = back[kind](b.subarray(at, at += k), wide); }); }).catch(e => { broken = broken || e; })); },
    sounds(n, list) { arrived(n); for (const [name, text] of list) { SOUNDS[name] = pre + text; pre = ''; } },
    end(n, files) { arrived(n); ended = true; if (!came) { stop('This browser is too old for the game. Please try a new Chrome or Edge.'); return; } void Promise.all(work).then(() => { if (!broken) { fill(files); whole = true; } }); },
    // until everything is there and unpacked and the graphics chip is ready. part = how far that is, from 0 to 1
    ready: part => new Promise((ok, no) => { const look = () => { if (broken) { no(broken); return; } const p = part(); to(0.9 * here / all + 0.07 * p); if (whole && p >= 1) ok(); else setTimeout(look, 16); }; look(); }),
    // the menu is there. It draws its first pictures under the dark page, then the page around the logo opens and the logo goes to its place in the menu. Until it is there, the menu keeps its own logo back
    done() {
      pace = 120; to(1); const logo = box.querySelector('div'), own = document.querySelector('.ui-logop');
      const off = () => {
        if (gone) return; gone = true; const a = logo.getBoundingClientRect(), b = own ? own.getBoundingClientRect() : a, moves = own && b.width > 40 && b.left >= 0 && b.top >= 0 && b.bottom <= innerHeight && !matchMedia('(prefers-reduced-motion:reduce)').matches;
        if (moves) { own.style.opacity = '0'; logo.style.transform = 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px) scale(' + b.width / a.width + ')'; } box.classList.add('off');
        setTimeout(() => { if (moves) own.style.opacity = ''; box.classList.add('over'); setTimeout(() => box.remove(), 250); }, moves ? 420 : 100);
      };
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(off, 90))); setTimeout(off, 1500);
    },
  };
})();
