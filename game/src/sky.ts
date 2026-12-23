// Light, fog and sky for every hour. The clock runs from 7 (morning) over 19 (sunset) to 31 (7 the next morning).
import { hexLin, lerp, vLerp, vNorm } from './math.ts';
import type { V3 } from './math.ts';
import type { Env } from './render.ts';
type EnvKey = { t: number; sun: V3; hi: V3; lo: V3; rim: V3; fog: V3; top: V3; glow: V3; dens: number; bands: number; stars: number; wet: number; exp: number; ink: number; bloom: number; lift: V3; vig: number };
const k3 = (hex: string, k: number): V3 => { const c = hexLin(hex); return [c[0] * k, c[1] * k, c[2] * k]; };
const NIGHT_KEY = { sun: k3('#8FB4BA', 0.62), hi: k3('#4F7C84', 0.42), lo: k3('#1C313D', 0.75), rim: k3('#9CC4C6', 0.30), fog: k3('#3B626B', 0.72), top: k3('#16262F', 0.85), glow: k3('#A4583A', 0.55), dens: 0.0165, bands: 0.75, stars: 1, wet: 0.85, exp: 1.5, ink: 0.85, bloom: 0.55, lift: k3('#0E151C', 1), vig: 0.95 };
const DAY_KEY = { sun: k3('#FFE3B4', 1.12), hi: k3('#BFD0CC', 0.62), lo: k3('#A08E70', 0.42), rim: [0, 0, 0] as V3, fog: k3('#E8DCC0', 0.95), top: k3('#9DB9B6', 0.95), glow: [0, 0, 0] as V3, dens: 0.0052, bands: 0.5, stars: 0, wet: 0.12, exp: 1.22, ink: 0.75, bloom: 0.30, lift: k3('#1A2126', 0.75), vig: 0.35 };
const ENV_KEYS: EnvKey[] = [
  { t: 7, ...DAY_KEY, exp: 1.62, sun: k3('#FFD9A0', 1.25), fog: k3('#E6D3B2', 0.9), top: k3('#A9BDB4', 0.9), wet: 0.4 },
  { t: 9.5, ...DAY_KEY }, { t: 16, ...DAY_KEY },
  { t: 18.2, ...DAY_KEY, exp: 1.6, sun: k3('#FFC07C', 1.25), hi: k3('#A9AFA2', 0.52), fog: k3('#D9B68C', 0.82), top: k3('#7E9A9C', 0.8), glow: k3('#D98A58', 0.25) },
  { t: 19.4, ...NIGHT_KEY, sun: k3('#C98A62', 0.55), hi: k3('#6F8890', 0.42), fog: k3('#8A6E62', 0.6), top: k3('#33525E', 0.75), glow: k3('#D07A4C', 0.75), dens: 0.011, stars: 0, exp: 1.25 },
  { t: 20.6, ...NIGHT_KEY }, { t: 28.6, ...NIGHT_KEY },
  { t: 30.2, ...NIGHT_KEY, sun: k3('#B9A88E', 0.5), hi: k3('#7F979A', 0.5), fog: k3('#A29A86', 0.62), top: k3('#5B7A82', 0.75), glow: k3('#E8C79A', 0.45), dens: 0.012, stars: 0.1, exp: 1.2 },
  { t: 31, ...DAY_KEY, exp: 1.62, sun: k3('#FFD9A0', 1.25), fog: k3('#E6D3B2', 0.9), top: k3('#A9BDB4', 0.9), wet: 0.4 },
];
export function envAt(clock: number): Env {
  const c = Math.min(30.999, Math.max(7, clock)); let i = 1; while (ENV_KEYS[i].t < c) i++; const a = ENV_KEYS[i - 1], b = ENV_KEYS[i], t = (c - a.t) / (b.t - a.t), m = (p: V3, q: V3): V3 => vLerp(p, q, t), n = (p: number, q: number): number => lerp(p, q, t);
  // the sun goes from the east over the south to the west, the moon stands in the south-east
  const day = c < 19.4, az = (Math.min(c, 19) - 7) / 12 * Math.PI, el = 0.20 + 0.50 * Math.sin(az), sd: V3 = vNorm([Math.cos(az) * 0.95, el, 0.32 + 0.45 * Math.sin(az)]), moon: V3 = vNorm([0.48, 0.60, 0.52]), dawn = c > 29.4;
  const dir = day ? sd : dawn ? vNorm([0.9, 0.26, 0.3]) : moon;
  return { sunDir: dir, sunCol: m(a.sun, b.sun), ambHigh: m(a.hi, b.hi), ambLow: m(a.lo, b.lo), rim: m(a.rim, b.rim), fog: m(a.fog, b.fog), skyTop: m(a.top, b.top), glow: m(a.glow, b.glow), glowDir: day ? vNorm([-0.95, 0, 0.3]) : dawn ? vNorm([0.95, 0, 0.3]) : vNorm([-0.55, 0, -0.83]), fogDensity: n(a.dens, b.dens), fogFall: 0.028, bands: n(a.bands, b.bands), stars: n(a.stars, b.stars), discDir: dir, disc: day ? 0.9993 : 0.99955, discCol: day ? [2.4, 2.0, 1.4] : [0.80, 0.80, 0.68], wet: n(a.wet, b.wet), exposure: n(a.exp, b.exp), ink: n(a.ink, b.ink), inkFar: 30, bloom: n(a.bloom, b.bloom), lift: m(a.lift, b.lift), vignette: n(a.vig, b.vig) };
}
