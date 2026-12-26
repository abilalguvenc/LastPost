// Draws everything with WebGL2: shadows, crowds, town, weapon, particles, blood on the ground, ink lines and paper.
import { clamp, mInv, mLook, mMul, mOrtho, mPersp, vAdd, vCross, vMul, vNorm, vSub } from './math.ts';
import type { M4, V3 } from './math.ts';

export interface RawMesh { v: Uint8Array; i: Uint16Array | Uint32Array }   // 20 bytes per vertex: 3 floats, normal + shade, colour + glow (props) or material, bone, bone, weight (figures)
export interface ClipInfo { row: number; n: number; dur: number; loop: boolean }
export interface CharModel { pivotRow: number; height: number; bones: string[]; looks: [number, number]; clips: Record<string, ClipInfo>; lods: RawMesh[] }
export interface PropModel { size: V3; lods: RawMesh[]; meta: Record<string, any> }
export interface ModelPack { anim: { data: Float32Array; w: number; h: number }; pal: { data: Uint8Array; w: number; h: number }; chars: Record<string, CharModel>; props: Record<string, PropModel> }
export interface Cam { eye: V3; at: V3; fov: number; near: number; far: number }
export interface Env { sunDir: V3; sunCol: V3; ambHigh: V3; ambLow: V3; rim: V3; fog: V3; skyTop: V3; glow: V3; glowDir: V3; fogDensity: number; fogFall: number; bands: number; edge?: number; bold?: number; stars: number; discDir: V3; disc: number; discCol: V3; wet: number; exposure: number; ink: number; inkFar: number; bloom: number; lift: V3; vignette: number }
export interface Quality { scale: number; msaa: number; shadow: number; shadowRadius: number; torchShadow: boolean; lod: number; bloom: boolean; particles: number }
export const QUALITY: Record<'low' | 'medium' | 'high', Quality> = {
  low: { scale: 0.62, msaa: 0, shadow: 1024, shadowRadius: 34, torchShadow: false, lod: 0.55, bloom: true, particles: 0.5 },
  medium: { scale: 0.85, msaa: 2, shadow: 2048, shadowRadius: 44, torchShadow: true, lod: 0.8, bloom: true, particles: 0.8 },
  high: { scale: 1, msaa: 4, shadow: 3072, shadowRadius: 58, torchShadow: true, lod: 1.15, bloom: true, particles: 1 },
};
interface GMesh { vb: WebGLBuffer; ib: WebGLBuffer; n: number; type: number }
interface Bin { mesh: GMesh; vao: WebGLVertexArrayObject; buf: WebGLBuffer; data: Float32Array; count: number; cap: number; stride: number }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }
interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

// The programs of the graphics chip. The driver needs half a second for them and stops the page when somebody asks for one that is not finished. So all of them are started at once, the driver builds them side by side, and nobody asks before part() is 1
export interface ShaderJob { gl: WebGL2RenderingContext; part(): number; take(name: string): Prog }
export function startShaders(canvas: HTMLCanvasElement, glsl: string, preferFast = true): ShaderJob {
  const got = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: preferFast ? 'high-performance' : 'default', preserveDrawingBuffer: false });
  if (!got) throw new Error('This browser cannot draw 3D (WebGL 2 is missing).');
  const gl: WebGL2RenderingContext = got;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); const side = gl.getExtension('KHR_parallel_shader_compile');
  const part: Record<string, string> = {};
  for (const s of glsl.split('//@@ ').slice(1)) { const k = s.indexOf('\n'); part[s.slice(0, k).trim()] = s.slice(k + 1); }
  const H = part['head'], L = part['light'], one = '#define SINGLE\n';
  const all: Record<string, [string, string]> = {
    char: [H + part['char.vert'], H + L + part['char.frag']], charDepth: [H + part['char.vert'], H + part['depth.frag']],
    prop: [H + part['prop.vert'], H + L + part['prop.frag']], propDepth: [H + part['prop.vert'], H + part['depth.frag']],
    single: [H + one + part['prop.vert'], H + L + part['prop.frag']], singleDepth: [H + one + part['prop.vert'], H + part['depth.frag']],
    ground: [H + part['ground.vert'], H + L + part['ground.frag']], sky: [H + part['sky.vert'], H + L + part['sky.frag']],
    part: [H + part['part.vert'], H + L + part['part.frag']], beam: [H + part['beam.vert'], H + part['beam.frag']],
    blood: [H + part['blood.vert'], H + part['blood.frag']], down: [H + part['full.vert'], H + part['down.frag']], up: [H + part['full.vert'], H + part['up.frag']], post: [H + part['full.vert'], H + part['post.frag']],
  };
  const shaders = new Map<string, WebGLShader>(), shader = (type: number, src: string): WebGLShader => { let s = shaders.get(type + src); if (!s) { s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); shaders.set(type + src, s); } return s; };   // two programs may share one half
  const jobs = new Map(Object.entries(all).map(([name, [vs, fs]]) => { const p = gl.createProgram()!; gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return [name, { p, vs, fs, ready: false }] as [string, { p: WebGLProgram; vs: string; fs: string; ready: boolean }]; }));
  const why = (p: WebGLProgram, vs: string, fs: string): Error => { for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as [number, string][]) { const s = shader(type, src); if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) continue; const log = gl.getShaderInfoLog(s) || '', ln = Number((/ERROR: \d+:(\d+)/.exec(log) || [])[1] || 0); return new Error('shader: ' + log.slice(0, 600) + '\n' + src.split('\n').slice(Math.max(0, ln - 2), ln + 1).join('\n').slice(0, 900)); } return new Error('link: ' + gl.getProgramInfoLog(p)); };
  return {
    gl,
    // how many are ready, from 0 to 1. A browser that cannot tell finishes one more every time it is asked
    part() { let n = 0, asked = false; for (const j of jobs.values()) { if (!j.ready && side) j.ready = !!gl.getProgramParameter(j.p, side.COMPLETION_STATUS_KHR); else if (!j.ready && !asked) { asked = true; gl.getProgramParameter(j.p, gl.LINK_STATUS); j.ready = true; } if (j.ready) n++; } return n / jobs.size; },
    take(name) {
      const { p, vs, fs } = jobs.get(name)!; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw why(p, vs, fs);
      const u: Prog['u'] = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name)!; }
      return { p, u };
    },
  };
}

export type Renderer = ReturnType<typeof createRenderer>;
export function createRenderer(canvas: HTMLCanvasElement, glsl: string, preferFast = true, job = startShaders(canvas, glsl, preferFast)) {
  const gl = job.gl, take = job.take, dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const P = { char: take('char'), charDepth: take('charDepth'), prop: take('prop'), propDepth: take('propDepth'), single: take('single'), singleDepth: take('singleDepth'), ground: take('ground'), sky: take('sky'), part: take('part'), beam: take('beam'), blood: take('blood'), down: take('down'), up: take('up'), post: take('post') };

  const buffer = (target: number, data: BufferSource | number, use: number): WebGLBuffer => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); gl.bufferData(target, data as BufferSource, use); return b; };
  const toMesh = (m: RawMesh): GMesh => { gl.bindVertexArray(null); return { vb: buffer(gl.ARRAY_BUFFER, m.v as BufferSource, gl.STATIC_DRAW), ib: buffer(gl.ELEMENT_ARRAY_BUFFER, m.i as BufferSource, gl.STATIC_DRAW), n: m.i.length, type: m.i instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT }; };
  const bin = (mesh: GMesh, figure: boolean): Bin => {
    const stride = figure ? 16 : 12, cap = 8, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2);
    if (figure) gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 20, 16); else gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    const buf = buffer(gl.ARRAY_BUFFER, cap * stride * 4, gl.STREAM_DRAW);
    for (let k = 0; k < stride / 4; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, stride * 4, k * 16); gl.vertexAttribDivisor(3 + k, 1); }
    gl.bindVertexArray(null); return { mesh, vao, buf, data: new Float32Array(cap * stride), count: 0, cap, stride };
  };
  const slot = (b: Bin): number => { if (b.count === b.cap) { b.cap *= 2; const d = new Float32Array(b.cap * b.stride); d.set(b.data); b.data = d; } return b.count++ * b.stride; };
  const send = (b: Bin): void => { if (!b.count) return; gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.count * b.stride), gl.STREAM_DRAW); };
  const drawBin = (b: Bin): void => { if (!b.count) return; gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.mesh.n, b.mesh.type, 0, b.count); stats.draws++; stats.tris += b.mesh.n / 3 * b.count; };

  const texture = (unit: number, w: number, h: number, inner: number, format: number, type: number, data: ArrayBufferView | null, filter: number): WebGLTexture => {
    const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const shadowTarget = (size: number, unit: number): Target => {
    const tex = texture(unit, size, size, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    return { fbo, tex, w: size, h: size };
  };
  const colourTarget = (w: number, h: number, inner: number, format: number, type: number): Target => {
    const tex = texture(9, w, h, inner, format, type, null, gl.LINEAR); const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { fbo, tex, w, h };
  };
  const drop = (t: Target | null): void => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } };

  let q: Quality = { ...QUALITY.medium }, W = 0, HH = 0, rw = 0, rh = 0;
  let sun = shadowTarget(q.shadow, 0), torch = shadowTarget(1024, 1), scene: Target | null = null, sceneDepth: WebGLTexture | null = null, ms: { fbo: WebGLFramebuffer; c: WebGLRenderbuffer; d: WebGLRenderbuffer } | null = null, bloom: Target[] = [];
  const HDR: [number, number, number] = [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT];
  const makeTargets = (): void => {
    drop(scene); if (sceneDepth) gl.deleteTexture(sceneDepth); if (ms) { gl.deleteFramebuffer(ms.fbo); gl.deleteRenderbuffer(ms.c); gl.deleteRenderbuffer(ms.d); ms = null; } bloom.forEach(drop); bloom = [];
    rw = Math.max(320, Math.round(W * q.scale)); rh = Math.max(180, Math.round(HH * q.scale));
    scene = colourTarget(rw, rh, ...HDR); sceneDepth = texture(9, rw, rh, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sceneDepth, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('picture buffer is not complete');
    if (q.msaa) {
      const n = Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES)); const c = gl.createRenderbuffer()!, d = gl.createRenderbuffer()!, fbo = gl.createFramebuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, HDR[0], rw, rh); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, rw, rh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) ms = { fbo, c, d }; else { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); }
    }
    for (let i = 0, w = rw >> 1, h = rh >> 1; i < 4; i++, w >>= 1, h >>= 1) bloom.push(colourTarget(Math.max(8, w), Math.max(8, h), ...HDR));
  };
  const quality = (next: Quality): void => { if (next.shadow !== q.shadow) { drop(sun); sun = shadowTarget(next.shadow, 0); } q = { ...next }; if (W) makeTargets(); };
  const resize = (w: number, h: number): void => { if (w === W && h === HH) return; W = canvas.width = w; HH = canvas.height = h; makeTargets(); };

  // simple shapes
  const quad = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  const flat = gl.createVertexArray()!; gl.bindVertexArray(flat); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  const none = gl.createVertexArray()!;
  const instVao = (stride: number): { vao: WebGLVertexArrayObject; buf: WebGLBuffer } => { const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); const buf = buffer(gl.ARRAY_BUFFER, 64, gl.STREAM_DRAW); for (let k = 0; k < stride / 4; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, stride * 4, k * 16); gl.vertexAttribDivisor(3 + k, 1); } return { vao, buf }; };
  const partG = instVao(12), bloodG = instVao(4); let partD = new Float32Array(12 * 6000), partN = 0; const bloodD = new Float32Array(4 * 512); let bloodN = 0;
  const cone: number[] = []; for (let k = 0; k < 28; k++) for (let s = 0; s < 5; s++) { const a = k / 28 * Math.PI * 2, b = (k + 1) / 28 * Math.PI * 2, z0 = s / 5, z1 = (s + 1) / 5; const A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; cone.push(...A, z0, ...B, z0, ...B, z1, ...A, z0, ...B, z1, ...A, z1); }
  const coneVao = gl.createVertexArray()!; gl.bindVertexArray(coneVao); buffer(gl.ARRAY_BUFFER, new Float32Array(cone), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);

  // maps: 256 x 256 metres
  const MAP = 256, BLOOD = 2048;
  let groundTex = texture(4, 4, 4, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(64), gl.LINEAR);
  const bloodT = colourTarget(BLOOD, BLOOD, gl.R8, gl.RED, gl.UNSIGNED_BYTE);
  const cleanBlood = (keep = 0): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, bloodT.fbo); gl.viewport(0, 0, BLOOD, BLOOD); if (keep <= 0) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } };
  cleanBlood();
  const ground = (data: Uint8Array): void => { gl.deleteTexture(groundTex); groundTex = texture(4, MAP, MAP, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data, gl.LINEAR); };

  // models
  const chars: { m: CharModel; lods: Bin[]; sunBin: Bin; torchBin: Bin; r: number }[] = [], props: { m: PropModel; lods: Bin[]; sunBin: Bin; torchBin: Bin; r: number; h: number }[] = [];
  const charId: Record<string, number> = {}, propId: Record<string, number> = {}; let animTex: WebGLTexture | null = null, palTex: WebGLTexture | null = null;
  const load = (pack: ModelPack): void => {
    animTex = texture(2, pack.anim.w, pack.anim.h, gl.RGBA32F, gl.RGBA, gl.FLOAT, pack.anim.data, gl.NEAREST); palTex = texture(3, pack.pal.w, pack.pal.h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pack.pal.data, gl.NEAREST);
    for (const [name, m] of Object.entries(pack.chars)) { const g = m.lods.map(toMesh); const far = g[Math.min(2, g.length - 1)], mid = g[Math.min(1, g.length - 1)]; charId[name] = chars.length; chars.push({ m, lods: g.map(x => bin(x, true)), sunBin: bin(far, true), torchBin: bin(mid, true), r: m.height * 0.75 }); }
    for (const [name, m] of Object.entries(pack.props)) addProp(name, m);
  };
  const addProp = (name: string, m: PropModel): void => { const g = m.lods.map(toMesh); propId[name] = props.length; props.push({ m, lods: g.map(x => bin(x, false)), sunBin: bin(g[g.length - 1], false), torchBin: bin(g[g.length - 1], false), r: Math.hypot(m.size[0], m.size[1], m.size[2]) * 0.55 + 0.2, h: m.size[1] }); };

  // one picture
  const stats = { draws: 0, tris: 0, figures: 0 };
  let cam: Cam = { eye: [0, 2, 0], at: [0, 2, 1], fov: 1, near: 0.1, far: 400 }, env!: Env, time = 0, fx = 0, fy = 0, fz = 0, rx = 0, rz = 0, ux = 0, uy = 0, uz = 0, tx = 1, ty = 1, kx = 1, ky = 1, vp: M4 = new Float32Array(16), view: M4 = new Float32Array(16), sunM: M4 = new Float32Array(16), torchM: M4 = new Float32Array(16), sunR = 40, sunC: V3 = [0, 0, 0], ry = 0;
  const T = { pos: [0, 0, 0] as V3, dir: [0, 0, 1] as V3, on: 0, col: [1, 1, 1] as V3 };
  const lights: number[][] = []; const guns: { id: number; m: M4; tint: [number, number, number, number] }[] = []; const beams: { p: V3; d: V3; len: number; half: number; c: V3 }[] = []; let gunFov = 0.9; const grid = [0, 0, 0, 0], area = [0, 0, 0, 0, 1], spots: number[][] = [], spotBuf = new Float32Array(24); const fxNow = { hurt: 0, grey: 0, black: 0 };
  // wide = how far from the focus things throw shadows, if that is more than the quality gives. Only the view over the whole town needs it
  const begin = (c: Cam, e: Env, t: number, focus: V3, wide = 0): void => {
    cam = c; env = e; time = t; for (const x of chars) { for (const b of x.lods) b.count = 0; x.sunBin.count = 0; x.torchBin.count = 0; } for (const x of props) { for (const b of x.lods) b.count = 0; x.sunBin.count = 0; x.torchBin.count = 0; }
    partN = 0; lights.length = 0; guns.length = 0; leaning.length = 0; beams.length = 0; grid[0] = 0; area[0] = area[2] = 0; area[4] = 1; T.on = 0; spots.length = 0; stats.draws = stats.tris = stats.figures = 0;
    const f = vNorm(vSub(c.at, c.eye)), r = vNorm(vCross(f, [0, 1, 0])), u = vCross(r, f); [fx, fy, fz] = f; [rx, ry, rz] = r; [ux, uy, uz] = u; ty = Math.tan(c.fov / 2); tx = ty * (rw || 16) / (rh || 9); kx = Math.hypot(1, tx); ky = Math.hypot(1, ty);
    view = mLook(c.eye, c.at); vp = mMul(mPersp(c.fov, (rw || 16) / (rh || 9), c.near, c.far), view);
    sunR = Math.max(q.shadowRadius, wide); const texel = sunR * 2 / q.shadow, back = Math.max(90, sunR * 1.5); const sd = e.sunDir, sv = mLook(vAdd(focus, vMul(sd, back)), focus);
    // keep the shadow map still on the ground while the camera moves
    const cx = Math.round((sv[0] * focus[0] + sv[4] * focus[1] + sv[8] * focus[2]) / texel) * texel, cy = Math.round((sv[1] * focus[0] + sv[5] * focus[1] + sv[9] * focus[2]) / texel) * texel;
    sv[12] = -cx; sv[13] = -cy; sv[14] = -(sv[2] * focus[0] + sv[6] * focus[1] + sv[10] * focus[2]) - back; sunM = mMul(mOrtho(sunR, 1, back * 2 + 10), sv); sunC = focus;
  };
  const setTorch = (pos: V3, dir: V3, on: number, col: V3): void => { T.pos = pos; T.dir = vNorm(dir); T.on = on; T.col = col; if (on > 0.01) torchM = mMul(mPersp(1.26, 1, 0.25, 60), mLook(pos, vAdd(pos, T.dir))); };
  const seen = (x: number, y: number, z: number, r: number): number => { const dx = x - cam.eye[0], dy = y - cam.eye[1], dz = z - cam.eye[2], d = dx * fx + dy * fy + dz * fz; if (d < -r || d > cam.far + r) return -1; if (Math.abs(dx * rx + dz * rz) > d * tx + r * kx || Math.abs(dx * ux + dy * uy + dz * uz) > d * ty + r * ky) return -1; return Math.max(d, 0.1); };
  const inSun = (x: number, z: number, r: number, h: number): boolean => { const dx = x - sunC[0], dz = z - sunC[2], k = sunR + r + h * 1.2; return dx * dx + dz * dz < k * k; };
  const inTorch = (x: number, z: number, r: number): boolean => { const dx = x - T.pos[0], dz = z - T.pos[2], d = dx * T.dir[0] + dz * T.dir[2]; return d > -r && d < 34 && Math.abs(dx * T.dir[2] - dz * T.dir[0]) < d * 0.72 + r; };
  const put16 = (b: Bin, a0: number, a1: number, a2: number, a3: number, b0: number, b1: number, b2: number, b3: number, c0: number, c1: number, c2: number, c3: number, d0: number, d1: number, d2: number, d3: number): void => { const k = slot(b), d = b.data; d[k] = a0; d[k + 1] = a1; d[k + 2] = a2; d[k + 3] = a3; d[k + 4] = b0; d[k + 5] = b1; d[k + 6] = b2; d[k + 7] = b3; d[k + 8] = c0; d[k + 9] = c1; d[k + 10] = c2; d[k + 11] = c3; d[k + 12] = d0; d[k + 13] = d1; d[k + 14] = d2; d[k + 15] = d3; };
  const put12 = (b: Bin, a0: number, a1: number, a2: number, a3: number, b0: number, b1: number, b2: number, b3: number, c0: number, c1: number, c2: number, c3: number): void => { const k = slot(b), d = b.data; d[k] = a0; d[k + 1] = a1; d[k + 2] = a2; d[k + 3] = a3; d[k + 4] = b0; d[k + 5] = b1; d[k + 6] = b2; d[k + 7] = b3; d[k + 8] = c0; d[k + 9] = c1; d[k + 10] = c2; d[k + 11] = c3; };
  // sin and cos of the heading: forward = (sin, cos). look = absolute palette row
  const char = (id: number, x: number, y: number, z: number, s: number, sin: number, cos: number, lx: number, lz: number, rowA: number, rowB: number, blend: number, look: number, hide: number, flash: number, burn: number, fade: number, shadow = true, ox = 0, oz = 0): void => {   // ox, oz = how far the body itself is from x, z. A fall can carry it four metres away
    const c = chars[id], r = c.r * s * 1.65, bx = x + ox, bz = z + oz, d = seen(bx, y + c.r * s * 0.7, bz, r);
    if (d >= 0) { const size = c.m.height * s / (d * ty) * q.lod, n = c.lods.length; const l = size > 0.26 ? 0 : size > 0.10 ? 1 : size > 0.040 ? 2 : 3; put16(c.lods[l < n ? l : n - 1], x, y, z, s, sin, cos, lx, lz, rowA, rowB, blend, look, hide, flash, burn, fade); stats.figures++; }
    if (shadow && inSun(bx, bz, r, c.m.height)) put16(c.sunBin, x, y, z, s, sin, cos, lx, lz, rowA, rowB, blend, look, hide, 0, 0, 1);
    if (T.on > 0.01 && q.torchShadow && inTorch(bx, bz, r)) put16(c.torchBin, x, y, z, s, sin, cos, lx, lz, rowA, rowB, blend, look, hide, 0, 0, 1);
  };
  const prop = (id: number, x: number, y: number, z: number, sin: number, cos: number, s = 1, fade = 1, ghost = 0, r0 = 1, g0 = 1, b0 = 1, glow = 1): void => {
    const c = props[id], r = c.r * s, d = seen(x, y + c.h * s * 0.5, z, r);
    if (d >= 0) { const size = r / (d * ty) * q.lod, n = c.lods.length; const l = size > 0.11 ? 0 : size > 0.035 ? 1 : 2; put12(c.lods[l < n ? l : n - 1], x, y, z, fade, sin, cos, s, ghost, r0, g0, b0, glow); }
    if (ghost > 0) return;
    if (inSun(x, z, r, c.h * s)) put12(c.sunBin, x, y, z, fade, sin, cos, s, 0, 1, 1, 1, 1);
    if (T.on > 0.01 && q.torchShadow && inTorch(x, z, r)) put12(c.torchBin, x, y, z, fade, sin, cos, s, 0, 1, 1, 1, 1);
  };
  const light = (x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, dx = 0, dy = 0, dz = 0, outer = -2, inner = -2): void => { const a = x - cam.eye[0], b = y - cam.eye[1], c = z - cam.eye[2], far = Math.sqrt(a * a + b * b + c * c), ahead = a * fx + b * fy + c * fz; if (ahead < -r) return; lights.push([(cr + cg + cb) * r * r / (1 + Math.max(0, far - r * 0.5)) / (1 + Math.max(0, far - r * 0.5)), x, y, z, r, cr, cg, cb, outer, dx, dy, dz, inner]); };
  const particle = (x: number, y: number, z: number, size: number, r: number, g: number, b: number, kind: number, rot: number, alpha: number, stretch: number, seed: number): void => { if (partN >= 6000) return; const dx = x - cam.eye[0], dy = y - cam.eye[1], dz = z - cam.eye[2]; if (dx * fx + dy * fy + dz * fz < 0.05) return; const k = partN++ * 12, d = partD; d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = size; d[k + 4] = r; d[k + 5] = g; d[k + 6] = b; d[k + 7] = kind; d[k + 8] = rot; d[k + 9] = alpha; d[k + 10] = stretch; d[k + 11] = seed; };
  const beam = (p: V3, d: V3, len: number, half: number, c: V3): void => { beams.push({ p, d: vNorm(d), len, half, c }); };
  const blood = (x: number, z: number, r: number, k: number): void => { if (bloodN >= 512) return; bloodD.set([x, z, r, k], bloodN++ * 4); };
  const gun = (name: string, m: M4, tint: [number, number, number, number] = [1, 1, 1, 1]): void => { const id = propId[name]; if (id !== undefined) guns.push({ id, m, tint }); };

  // a prop with any position: leaning, tumbling, turned upside down. For the few things that need it, one call each
  const leaning: { id: number; m: M4; tint: number[]; lod: number; shadow: boolean }[] = [];
  const posed = (name: string, m: M4, tint = [1, 1, 1, 1], shadow = true): void => { const id = propId[name]; if (id === undefined) return; const c = props[id], s = Math.hypot(m[0], m[1], m[2]), r = c.r * s, y = c.h * 0.5, d = seen(m[4] * y + m[12], m[5] * y + m[13], m[6] * y + m[14], r), size = r / (Math.max(d, 0.1) * ty) * q.lod, l = size > 0.11 ? 0 : size > 0.035 ? 1 : 2; leaning.push({ id, m, tint, lod: d < 0 ? -1 : Math.min(l, c.lods.length - 1), shadow }); };
  const drawLeaning = (u: Prog['u'], far: boolean): void => { for (const g of leaning) { if (far ? !g.shadow : g.lod < 0) continue; const x = props[g.id], b = x.lods[far ? x.lods.length - 1 : g.lod]; gl.uniformMatrix4fv(u.uModel, false, g.m); if (!far) gl.uniform4fv(u.uTint, g.tint); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.mesh.n, b.mesh.type, 0); stats.draws++; stats.tris += b.mesh.n / 3; } };
  const bind = (unit: number, tex: WebGLTexture | null): void => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  const lit = (g: Prog): void => {
    const u = g.u; gl.useProgram(g.p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uEye, cam.eye); gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uSunDir, env.sunDir); gl.uniform3fv(u.uSunCol, env.sunCol); gl.uniform3fv(u.uAmbHigh, env.ambHigh); gl.uniform3fv(u.uAmbLow, env.ambLow); gl.uniform3fv(u.uRim, env.rim);
    gl.uniform3fv(u.uFogCol, env.fog); gl.uniform3fv(u.uSkyTop, env.skyTop); gl.uniform3fv(u.uGlowCol, env.glow); gl.uniform3fv(u.uGlowDir, env.glowDir); gl.uniform4f(u.uFogP, env.fogDensity, env.fogFall, env.bands, env.edge || 0);
    gl.uniformMatrix4fv(u.uSunMat, false, sunM); gl.uniform1i(u.uSunMap, 0); gl.uniform1f(u.uSunTexel, 1 / q.shadow);
    gl.uniformMatrix4fv(u.uTorchMat, false, torchM); gl.uniform1i(u.uTorchMap, 1); gl.uniform4f(u.uTorchPos, T.pos[0], T.pos[1], T.pos[2], T.on); gl.uniform3fv(u.uTorchDir, T.dir); gl.uniform3fv(u.uTorchCol, T.col);
    gl.uniform1i(u.uLightN, lightN); gl.uniform4fv(u.uLPos, lp); gl.uniform4fv(u.uLCol, lc); gl.uniform4fv(u.uLDir, ld); gl.uniform1i(u.uAnim, 2); gl.uniform1i(u.uPal, 3);
  };
  const lp = new Float32Array(56), lc = new Float32Array(56), ld = new Float32Array(56); let lightN = 0;
  const depthPass = (t: Target, m: M4, which: 'sunBin' | 'torchBin'): void => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    gl.useProgram(P.propDepth.p); gl.uniformMatrix4fv(P.propDepth.u.uVP, false, m); for (const x of props) drawBin(x[which]); if (leaning.length && which === 'sunBin') { gl.useProgram(P.singleDepth.p); gl.uniformMatrix4fv(P.singleDepth.u.uVP, false, m); drawLeaning(P.singleDepth.u, true); }
    gl.useProgram(P.charDepth.p); gl.uniformMatrix4fv(P.charDepth.u.uVP, false, m); gl.uniform1i(P.charDepth.u.uAnim, 2); gl.uniform1i(P.charDepth.u.uPal, 3); gl.uniform1f(P.charDepth.u.uFar, 1);
    for (const x of chars) if (x[which].count) { gl.uniform1i(P.charDepth.u.uPivotRow, x.m.pivotRow); drawBin(x[which]); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  };
  const end = (): void => {
    if (!scene) return;
    lights.sort((a, b) => b[0] - a[0]); lightN = Math.min(14, lights.length);
    for (let i = 0; i < lightN; i++) { const l = lights[i], k = i * 4; lp.set([l[1], l[2], l[3], l[4]], k); lc.set([l[5], l[6], l[7], l[8]], k); ld.set([l[9], l[10], l[11], l[12]], k); }
    for (const x of chars) { x.lods.forEach(send); send(x.sunBin); send(x.torchBin); } for (const x of props) { x.lods.forEach(send); send(x.sunBin); send(x.torchBin); }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    bind(2, animTex); bind(3, palTex); bind(0, null); bind(1, null); bind(9, null);
    if (bloodN) { gl.bindBuffer(gl.ARRAY_BUFFER, bloodG.buf); gl.bufferData(gl.ARRAY_BUFFER, bloodD.subarray(0, bloodN * 4), gl.STREAM_DRAW); bind(5, null); gl.bindFramebuffer(gl.FRAMEBUFFER, bloodT.fbo); gl.viewport(0, 0, BLOOD, BLOOD); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.blood.p); gl.uniform4f(P.blood.u.uMapP, 0, 0, 1 / MAP, 1 / MAP); gl.bindVertexArray(bloodG.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, bloodN); bloodN = 0; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); }
    depthPass(sun, sunM, 'sunBin'); if (T.on > 0.01 && q.torchShadow) depthPass(torch, torchM, 'torchBin'); else { gl.bindFramebuffer(gl.FRAMEBUFFER, torch.fbo); gl.clear(gl.DEPTH_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms ? ms.fbo : scene.fbo); gl.viewport(0, 0, rw, rh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(0, sun.tex); bind(1, torch.tex); bind(4, groundTex); bind(5, bloodT.tex);
    if (guns.length) {   // the weapon first: it covers the most
      lit(P.single); const gp = mMul(mPersp(gunFov, rw / rh, 0.02, 40), view); gl.uniformMatrix4fv(P.single.u.uVP, false, gp); gl.depthRange(0, 0.05);
      for (const g of guns) { const m = props[g.id].lods[0]; gl.uniformMatrix4fv(P.single.u.uModel, false, g.m); gl.uniform4fv(P.single.u.uTint, g.tint); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.mesh.n, m.mesh.type, 0); stats.draws++; stats.tris += m.mesh.n / 3; } gl.depthRange(0, 1);
    }
    lit(P.prop); for (const x of props) for (const b of x.lods) drawBin(b);
    if (leaning.length) { lit(P.single); drawLeaning(P.single.u, false); }
    lit(P.char); for (const x of chars) { let used = false; for (const b of x.lods) if (b.count) used = true; if (!used) continue; gl.uniform1i(P.char.u.uPivotRow, x.m.pivotRow); x.lods.forEach((b, i) => { if (!b.count) return; gl.uniform1f(P.char.u.uFar, i > 1 ? 1 : 0); drawBin(b); }); }
    lit(P.ground); gl.uniform1i(P.ground.u.uGround, 4); gl.uniform1i(P.ground.u.uBlood, 5); gl.uniform4f(P.ground.u.uMapP, 0, 0, 1 / MAP, 1 / MAP); gl.uniform4fv(P.ground.u.uGrid, grid); gl.uniform4f(P.ground.u.uArea, area[0], area[1], area[2], area[3]); gl.uniform1f(P.ground.u.uArea2, area[4]); spotBuf.fill(0); spots.slice(0, 6).forEach((q, i) => spotBuf.set(q, i * 4)); gl.uniform4fv(P.ground.u.uSpot, spotBuf); gl.uniform1f(P.ground.u.uWet, env.wet); gl.uniform3f(P.ground.u.uCentre, cam.eye[0], Math.max(420, cam.far), cam.eye[2]); gl.disable(gl.CULL_FACE); gl.bindVertexArray(flat); gl.drawArrays(gl.TRIANGLES, 0, 6);
    lit(P.sky); gl.uniformMatrix4fv(P.sky.u.uInvVP, false, mInv(vp)); gl.uniform1f(P.sky.u.uStars, env.stars); gl.uniform4f(P.sky.u.uDisc, env.discDir[0], env.discDir[1], env.discDir[2], env.disc); gl.uniform3fv(P.sky.u.uDiscCol, env.discCol); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(false); gl.enable(gl.BLEND);
    if (beams.length) { gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.beam.p); gl.uniformMatrix4fv(P.beam.u.uVP, false, vp); gl.uniform3fv(P.beam.u.uEye, cam.eye); gl.uniform1f(P.beam.u.uTime, time); gl.bindVertexArray(coneVao); for (const b of beams) { const a: V3 = Math.abs(b.d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = vNorm(vCross(a, b.d)), y = vCross(b.d, x); gl.uniformMatrix4fv(P.beam.u.uModel, false, new Float32Array([x[0] * b.half, x[1] * b.half, x[2] * b.half, 0, y[0] * b.half, y[1] * b.half, y[2] * b.half, 0, b.d[0] * b.len, b.d[1] * b.len, b.d[2] * b.len, 0, b.p[0], b.p[1], b.p[2], 1])); gl.uniform3fv(P.beam.u.uBeamCol, b.c); gl.uniform3fv(P.beam.u.uAxis, b.d); gl.drawArrays(gl.TRIANGLES, 0, 28 * 5 * 6); } }
    if (partN) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); lit(P.part); gl.uniform3f(P.part.u.uRight, rx, ry, rz); gl.uniform3f(P.part.u.uUp, ux, uy, uz); gl.uniform3f(P.part.u.uPartLight, env.ambHigh[0] + env.sunCol[0] * 0.55, env.ambHigh[1] + env.sunCol[1] * 0.55, env.ambHigh[2] + env.sunCol[2] * 0.55); gl.bindBuffer(gl.ARRAY_BUFFER, partG.buf); gl.bufferData(gl.ARRAY_BUFFER, partD.subarray(0, partN * 12), gl.STREAM_DRAW); gl.bindVertexArray(partG.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, partN); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fbo); gl.blitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
    gl.bindVertexArray(none);
    if (q.bloom) {
      gl.useProgram(P.down.p); gl.uniform1i(P.down.u.uTex, 6); let src = scene;
      bloom.forEach((b, i) => { bind(6, src!.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo); gl.viewport(0, 0, b.w, b.h); gl.uniform2f(P.down.u.uPx, 0.5 / src!.w * 1.6, 0.5 / src!.h * 1.6); gl.uniform1f(P.down.u.uFirst, i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); src = b; });
      gl.useProgram(P.up.p); gl.uniform1i(P.up.u.uTex, 6); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = bloom.length - 1; i > 0; i--) { bind(6, bloom[i].tex); gl.bindFramebuffer(gl.FRAMEBUFFER, bloom[i - 1].fbo); gl.viewport(0, 0, bloom[i - 1].w, bloom[i - 1].h); gl.uniform2f(P.up.u.uPx, 1 / bloom[i].w, 1 / bloom[i].h); gl.uniform1f(P.up.u.uGain, 0.8); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HH); const u = P.post.u; gl.useProgram(P.post.p); bind(6, scene.tex); bind(7, sceneDepth); bind(8, bloom[0].tex);
    gl.uniform1i(u.uScene, 6); gl.uniform1i(u.uDepth, 7); gl.uniform1i(u.uBloom, 8); gl.uniform2f(u.uPx, 1 / rw, 1 / rh); gl.uniform4f(u.uZ, cam.near * cam.far, cam.far, cam.far - cam.near, env.bold || 0); gl.uniform4f(u.uFx, fxNow.hurt, fxNow.grey, fxNow.black, env.vignette); gl.uniform4f(u.uGrade, env.exposure, env.ink, env.inkFar, q.bloom ? env.bloom : 0); gl.uniform1f(u.uTime, time); gl.uniform3fv(u.uLift, env.lift);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  };
  const ray = (nx: number, ny: number): V3 => vNorm([fx + rx * nx * tx + ux * ny * ty, fy + ry * nx * tx + uy * ny * ty, fz + rz * nx * tx + uz * ny * ty]);   // nx, ny from -1 to 1
  const project = (p: V3): [number, number, number] => { const m = vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w]; };
  return { gl, gpu, stats, load, addProp, quality, resize, begin, end, char, prop, posed, light, particle, beam, blood, cleanBlood, gun, setTorch, ground, ray, project, charId, propId, chars, props, grid, area, spots, fx: fxNow, basis: () => ({ f: [fx, fy, fz] as V3, r: [rx, ry, rz] as V3, u: [ux, uy, uz] as V3 }), setGunFov: (f: number) => { gunFov = f; }, getQuality: () => q, size: () => [W, HH, rw, rh], clampScale: (s: number) => { const n = clamp(s, 0.45, 1); if (Math.abs(n - q.scale) > 0.04) { q.scale = n; makeTargets(); } } };
}
