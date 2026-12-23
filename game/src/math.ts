// Small vector, matrix and number helpers.
export type V3 = [number, number, number];
export type M4 = Float32Array;
export const clamp = (x: number, a: number, b: number): number => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const toward = (x: number, goal: number, step: number): number => x < goal ? Math.min(goal, x + step) : Math.max(goal, x - step);
export const ease = (x: number, goal: number, rate: number, dt: number): number => goal + (x - goal) * Math.exp(-rate * dt);
export const angleDiff = (a: number, b: number): number => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vMul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const vDot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vCross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vLen = (a: V3): number => Math.sqrt(vDot(a, a));
export const vNorm = (a: V3): V3 => { const l = vLen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vLerp = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Matrices are column by column, as WebGL wants them.
export const mMul = (a: ArrayLike<number>, b: ArrayLike<number>): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export const mPersp = (fovY: number, aspect: number, near: number, far: number): M4 => { const t = 1 / Math.tan(fovY / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]); };
export const mOrtho = (half: number, near: number, far: number): M4 => new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
export const mLook = (eye: V3, at: V3, up: V3 = [0, 1, 0]): M4 => { const z = vNorm(vSub(eye, at)), x = vNorm(vCross(up, z)), y = vCross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -vDot(x, eye), -vDot(y, eye), -vDot(z, eye), 1]); };
export const mFrom = (x: V3, y: V3, z: V3, p: V3): M4 => new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]);
export const mTrs = (p: V3, r: V3, s = 1): M4 => {   // turns around y, then x, then z
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
  return new Float32Array([(cy * cz + sy * sx * sz) * s, cx * sz * s, (-sy * cz + cy * sx * sz) * s, 0, (-cy * sz + sy * sx * cz) * s, cx * cz * s, (sy * sz + cy * sx * cz) * s, 0, sy * cx * s, -sx * s, cy * cx * s, 0, p[0], p[1], p[2], 1]);
};
export const mPoint = (m: ArrayLike<number>, p: V3): V3 => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
export const mInv = (m: ArrayLike<number>): M4 => {
  const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, q, n, p, r] = Array.from(m);
  const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
  const S = i * n - j * q, T = i * p - k * q, U = i * r - l * q, V = j * p - k * n, W = j * r - l * n, X = k * r - l * p;
  const det = 1 / (A * X - B * W + C * V + D * U - E * T + F * S);
  o[0] = (f * X - g * W + h * V) * det; o[1] = (c * W - b * X - d * V) * det; o[2] = (n * F - p * E + r * D) * det; o[3] = (k * E - j * F - l * D) * det;
  o[4] = (g * U - e * X - h * T) * det; o[5] = (a * X - c * U + d * T) * det; o[6] = (p * C - q * F - r * B) * det; o[7] = (i * F - k * C + l * B) * det;
  o[8] = (e * W - f * U + h * S) * det; o[9] = (b * U - a * W - d * S) * det; o[10] = (q * E - n * C + r * A) * det; o[11] = (j * C - i * E - l * A) * det;
  o[12] = (f * T - e * V - g * S) * det; o[13] = (a * V - b * T + c * S) * det; o[14] = (n * B - q * D - p * A) * det; o[15] = (i * D - j * B + k * A) * det;
  return o;
};

export const makeRng = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const toLinear = (c: number): number => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
export const hexLin = (hex: string): V3 => { const n = parseInt(hex.replace('#', ''), 16); return [toLinear((n >> 16 & 255) / 255), toLinear((n >> 8 & 255) / 255), toLinear((n & 255) / 255)]; };
export const INK = '#12161C', NIGHT = '#1C313D', MIST = '#4F7C84', BONE = '#E8DCC0', SIGNAL = '#D63B26', LAMP = '#F4A62A', MOSS = '#6F7F4B', RUST = '#8C4A2F';
