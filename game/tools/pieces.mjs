// Cuts the data of the game into many small scripts, so that the bar of the loading screen can show how much has arrived, and packs the models without losing a bit. src/start.js puts everything together again in the browser.
// Models as text are 1.4 times as long as they have to be, and what is alike in them never stands side by side, so a web server cannot pack them well. Here every part is sorted, packed and written once, however often it is used. Nothing is rounded: test-pieces.mjs compares every byte.
import { deflateSync, gzipSync } from 'node:zlib';
const STEP = 200000, GROUP = 600000;   // so many letters at most in one piece, which are 150 KB on the line. So many bytes are packed together
// how the parts are sorted. start.js knows the same names and turns each of them back
const SORT = {
  bytes: b => b,
  // points of a model, 20 bytes each. Many lie in the same place, so every place stands there once, first all x, then all y, all z. Then which place each point has, counted back from the newest one. Then all directions, all shades, all colours
  points: (b, n) => {
    const known = new Map(), places = [], which = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) { const here = b.toString('latin1', i * 20, i * 20 + 12); let p = known.get(here); const back = p === undefined ? 0 : known.size - p; if (p === undefined) { known.set(here, known.size); places.push(b.subarray(i * 20, i * 20 + 12)); } for (let q = 0; q < 3; q++) which[n * q + i] = back >>> q * 8; }
    const m = places.length, r = Buffer.alloc(m * 12 + n * 11); let at = 0, k = 12; for (let c = 0; c < 12; c += 4) for (const p of places) { p.copy(r, at, c, c + 4); at += 4; } which.copy(r, at); at += n * 3; for (const w of [3, 1, 4]) { for (let i = 0; i < n; i++) for (let q = 0; q < w; q++) r[at++] = b[i * 20 + k + q]; k += w; } return r;
  },
  // corners of its triangles: how far each lies below the highest one before it, first all low bytes, then the higher ones
  corners: (b, w) => { const n = b.length / w, r = Buffer.alloc(b.length); let top = 0; for (let i = 0; i < n; i++) { const v = w === 4 ? b.readUInt32LE(i * 4) : b.readUInt16LE(i * 2), d = top - v >>> 0; for (let q = 0; q < w; q++) r[n * q + i] = d >>> q * 8 & 255; if (v >= top) top = v + 1; } return r; },
  // rows of a clip: how much every number has changed since the row before, number by number through the whole time
  rows: (b, w) => { const n = b.length / 4, h = n / w, r = Buffer.alloc(b.length), d = i => i < w ? b.readUInt32LE(i * 4) : b.readUInt32LE(i * 4) - b.readUInt32LE((i - w) * 4) >>> 0; let at = 0; for (let k = 0; k < 32; k += 8) for (let c = 0; c < w; c++) for (let y = 0; y < h; y++) r[at++] = d(y * w + c) >>> k & 255; return r; },
};
const each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
// files: the models. sounds: name -> base64. first: names the game needs at once. code: the game. safe: makes a text harmless inside a script. late: 0 = the menu waits for this sound, 1 = it may come when the menu is there, 2 = and after all others
export function pieces({ files, sounds, first, code, safe = t => t, late = () => 0 }) {
  const out = [], parts = [], known = new Map(); let all = 0;
  // n = what it costs on the line. A web server packs the letters of packed data back into nearly the bytes they stand for
  const put = (call, n, args) => { out.push('<script>LOAD.' + call + '(' + Math.round(n) + ',' + args + ')</script>'); all += Math.round(n); }, letters = n => n * 0.755;
  // a long text comes in several pieces, the last one says what it is
  const cut = text => { const n = Math.ceil(text.length / STEP), s = Math.ceil(text.length / n); for (let i = 1; i < n; i++) { put('more', letters(s), '"' + text.slice(0, s) + '"'); text = text.slice(s); } return text; };
  const part = (kind, text, wide) => { const key = kind + (wide || '') + text; let k = known.get(key); if (k === undefined) { known.set(key, k = parts.length); const b = SORT[kind](Buffer.from(text, 'base64'), wide); parts.push({ b, is: wide ? [kind, b.length, wide] : [kind, b.length] }); } return k; };
  const lods = l => l.map(m => ({ ...m, v: part('points', m.v, Buffer.byteLength(m.v, 'base64') / 20), i: part('corners', m.i, m.big ? 4 : 2) }));
  const bones = safe(JSON.stringify(each(files, f => ({ ...f, rigs: each(f.rigs, r => ({ ...r, rows: part('rows', r.rows, r.bones.length * 12) })), chars: each(f.chars, c => ({ ...c, looks: { ...c.looks, data: part('bytes', c.looks.data) }, lods: lods(c.lods) })), props: each(f.props, p => ({ ...p, lods: lods(p.lods) })) }))));   // the same files with numbers where the parts were
  const hear = names => { let list = [], n = 0; const flush = () => { if (n) put('sounds', letters(n), JSON.stringify(list)); list = []; n = 0; }; for (const name of names) { if (sounds[name].length > STEP) flush(); const text = cut(sounds[name]); list.push([name, text]); n += text.length; if (n > STEP / 2) flush(); } flush(); };
  // some small sounds go ahead of the game, which is the largest piece of all: so the bar moves from the first moment
  const names = Object.keys(sounds), soon = names.filter(n => !late(n)); let ahead = 0; for (let n = 0; ahead < soon.length && n < STEP * 2; ahead++) n += sounds[soon[ahead]].length; hear(soon.slice(0, ahead));
  const js = '() => {\n' + safe(code) + '\n}'; out.push('<script>' + first + '</script>'); put('go', gzipSync(js).length, js);
  for (let i = 0, k = 0, n = 0; i < parts.length; i = k, n = 0) { while (k < parts.length && n < GROUP) n += parts[k++].b.length; const text = cut(deflateSync(Buffer.concat(parts.slice(i, k).map(p => p.b)), { level: 9 }).toString('base64')); put('models', letters(text.length), JSON.stringify(parts.slice(i, k).map(p => p.is)) + ',"' + text + '"'); }
  hear(soon.slice(ahead)); put('end', gzipSync(bones).length, bones); const must = all; hear(names.filter(late).sort((a, b) => late(a) - late(b)));
  return { html: out.join('\n'), must, line: all, count: out.length };   // must = what has to arrive before the menu, line = everything
}
