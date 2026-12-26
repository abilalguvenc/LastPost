// Tar that a sentry gun is stuck in, and the lump that flies there.
// node models/tar.mjs [folder or -] [names ...]
import { thing, rng, blend, lighter, raw, lat, cyl, saveProps } from '../tools/pen.mjs';
const make = {}, PITCH = 'INK', SHINE = blend('INK', 'STEEL', 0.5), WET = blend('INK', 'STEEL', 0.16);
// a sagging blob: middle at x, z, lower end at y, r wide and h high
const blob = (f, lod, x, y, z, r, h, q) => { const n = [10, 7, 5][lod], k = () => 0.82 + q() * 0.36; lat(f, x, y, z, [[0.0, 0, PITCH], [r * 0.85 * k(), h * 0.05, PITCH], [r * 1.08 * k(), h * 0.3, PITCH], [r * 0.95 * k(), h * 0.62, WET], [r * 0.55 * k(), h * 0.9, SHINE], [0.0, h]], n, PITCH, 0.85 + q() * 0.3, 0.85 + q() * 0.3); };
// a drop that hangs down
const drip = (f, lod, x, y, z, l, r = 0.018) => { if (lod === 2) return; cyl(f, [x, y, z], [x, y - l, z], r, 5, PITCH, { r2: r * 0.45, ends: 2 }); };
make.tar_lump = () => { const t = thing(); raw(t, (f, lod) => { const q = rng(3); blob(f, lod, 0, 0, 0, 0.15, 0.24, q); if (!lod) { blob(f, 1, 0.1, 0.05, 0.03, 0.07, 0.1, q); blob(f, 1, -0.08, 0.1, -0.05, 0.06, 0.09, q); } }); return { t, meta: { solid: null }, opts: { ground: false } }; };
// drawn with the same place and turn as turret_head: over the barrel, the breech and the shield
make.turret_tar = () => { const t = thing(); raw(t, (f, lod) => { const q = rng(8);
  for (const [x, y, z, r, h] of [[0, 1.4, 0.32, 0.13, 0.2], [0.03, 1.42, 0.05, 0.19, 0.27], [-0.1, 1.36, 0.16, 0.12, 0.2], [0.02, 1.4, 0.58, 0.085, 0.13], [0.16, 1.46, -0.08, 0.12, 0.2], [-0.17, 1.7, -0.06, 0.09, 0.15]]) blob(f, lod, x, y, z, r, h, q);
  for (const [x, y, z, l] of [[0.02, 1.42, 0.34, 0.26], [-0.12, 1.4, 0.18, 0.34], [0.1, 1.45, 0.06, 0.3], [0.0, 1.42, 0.6, 0.16], [0.18, 1.48, -0.1, 0.24], [-0.05, 1.42, 0.02, 0.42]]) drip(f, lod, x, y, z, l);
}); return { t, meta: { solid: null }, opts: { ground: false } }; };

saveProps('tar', make);
