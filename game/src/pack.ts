// Turns the saved model files into what the renderer loads. In the page start.js has unpacked the parts already, the tools hand over the files as they are.
import type { CharModel, ModelPack, PropModel, RawMesh } from './render.ts';
const unb64 = (s: string | Uint8Array): Uint8Array => { if (typeof s !== 'string') return s; const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
export function unpack(files: Record<string, any>): ModelPack {
  let w = 0, h = 0, looks = 0; const list = Object.values(files), rowsAt = new Map<string | Uint8Array, number>();   // people and raiders have the same bones and clips: one copy is enough
  for (const f of list) { for (const r of Object.values<any>(f.rigs)) { w = Math.max(w, r.bones.length * 3); if (!rowsAt.has(r.rows)) { rowsAt.set(r.rows, -1); h += r.n; } } for (const c of Object.values<any>(f.chars)) looks += c.looks.n; }
  w = Math.max(w, 1); h = Math.max(h, 1); looks = Math.max(looks, 1);
  const anim = new Float32Array(w * h * 4), pal = new Uint8Array(16 * looks * 4), chars: Record<string, CharModel> = {}, props: Record<string, PropModel> = {}; let row = 0, lk = 0;
  const lods = (l: any[]): RawMesh[] => l.map(m => { const i = unb64(m.i); return { v: unb64(m.v), i: m.big ? new Uint32Array(i.buffer) : new Uint16Array(i.buffer) }; });
  const all: Record<string, [any, number]> = {}, own = new Map<any, Record<string, number>>();   // first the bones and clips of every file, a body may use those of another one (the suits do)
  for (const f of list) {
    const start: Record<string, number> = {}; own.set(f, start);
    for (const [k, r] of Object.entries<any>(f.rigs)) { const known = rowsAt.get(r.rows)!; if (known >= 0) { start[k] = known; continue; } rowsAt.set(r.rows, row); const d = new Float32Array(unb64(r.rows).buffer), n = r.bones.length * 12; for (let y = 0; y < r.n; y++) anim.set(d.subarray(y * n, y * n + n), (row + y) * w * 4); start[k] = row; row += r.n; }
    for (const [k, r] of Object.entries<any>(f.rigs)) all[k] ||= [r, start[k]];
  }
  for (const f of list) {
    for (const [k, c] of Object.entries<any>(f.chars)) { const [r, s] = f.rigs[c.rig] ? [f.rigs[c.rig], own.get(f)![c.rig]] : all[c.rig]; pal.set(unb64(c.looks.data), lk * 64); chars[k] = { pivotRow: s, height: c.height, bones: r.bones, looks: [lk, c.looks.n], clips: Object.fromEntries(Object.entries<any>(r.clips).map(([n, q]) => [n, { ...q, row: q.row + s }])), lods: lods(c.lods) }; lk += c.looks.n; }
    for (const [k, p] of Object.entries<any>(f.props)) props[k] = { size: p.size, meta: p.meta, lods: lods(p.lods) };
  }
  return { anim: { data: anim, w, h }, pal: { data: pal, w: 16, h: looks }, chars, props };
}
