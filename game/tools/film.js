// A camera for the README pictures: the game stands still and every picture is made by hand. Loaded into the page by pictures.mjs.
window.K = { l: (a, b, k) => a + (b - a) * k, v: (a, b, k) => a.map((q, i) => q + (b[i] - q) * k), io: k => k < 0 ? 0 : k > 1 ? 1 : k * k * k * (k * (6 * k - 15) + 10) };
window.FILM = {
  t: 0, n: 0, fps: 60, clock: 2e6, cam: null, view: null, play: null, drops: null, each: null,
  install() {
    const L = LASTPOST, F = this; if (F.done) return 1; F.done = true; L.quiet(true);
    const R = L.R, begin = R.begin.bind(R); R.begin = (c, env, time, mid) => { const k = F.cam; if (!k) return begin(c, env, time, mid); return begin({ ...c, eye: k.eye, at: k.at, fov: k.fov || c.fov, near: k.near || 0.1 }, env, time, [k.eye[0], 0, k.eye[2]]); };
    const gun = R.gun; R.gun = (...a) => F.cam ? undefined : gun(...a);
    const prop = R.prop; R.prop = (id, x, y, z, ...r) => { if (F.drops) { const t0 = F.drops.get(Math.floor(x) + ',' + Math.floor(z)); if (t0 !== undefined) { const a = F.t - t0; if (a < 0.16) { const k = Math.max(0, a / 0.16); y += 2.4 * (1 - k * k); } else if (a < 0.30) { const k = (a - 0.16) / 0.14; y += 0.64 * k * (1 - k); } } } return prop(id, x, y, z, ...r); };
    return 1;
  },
  hookDay() { const d = LASTPOST.day; if (!d.__draw) { d.__draw = d.draw; d.draw = (dt, time, view) => d.__draw(dt, time, FILM.view || view); } return 1; },
  next(count = 1) { const L = LASTPOST, dt = 1 / this.fps; for (let i = 0; i < count; i++) { if (this.each) this.each(this.t); this.clock += dt * 1000; L.quiet(false); try { L.step(dt, this.clock); } finally { L.quiet(true); } this.t += dt; this.n++; } return this.n; },
  ui(on) { document.getElementById('ui').style.opacity = on ? 1 : 0; return 1; },
  structs(list) { LASTPOST.state.structs = list; LASTPOST.world.sync(list); },
  // ---- night
  night() { LASTPOST.night.dir.step = () => []; LASTPOST.hooks.play = (n, inp, dt) => { inp.mx = inp.my = 0; inp.fire = inp.fireNow = inp.aim = false; inp.wheel = 0; for (const f of n.team) { if (f.hp < f.max * 0.7) f.hp = f.max; if (FILM.quietGuards && f !== n.you) f.shotT = 1; } if (FILM.play) FILM.play(n, inp, dt); }; return 1; },
  reset() { const L = LASTPOST, n = L.night, s = n.swarm; s.clearAll(true); L.fx.clear(); L.R.cleanBlood(); s.fires.length = 0; s.gases.length = 0; for (const q of L.state.structs) q.hp = L.data.STRUCTS[q.kind].hp; L.world.sync(L.state.structs); this.cam = null; this.play = null; this.each = null; this.quietGuards = false; this.t = 0; for (const f of n.team) { f.hp = f.max; f.life = 'ok'; f.prey.down = false; f.prey.pinnedBy = 0; } return 1; },
  sim(sec) { const n = LASTPOST.night, inp = { mx: 0, my: 0, keys: new Set(), pressed: new Set(), fire: false, fireNow: false, aim: false, wheel: 0 }; for (let k = 0; k < sec * 30; k++) { LASTPOST.hooks.play(n, inp, 1 / 30); n.update(1 / 30, inp); } return n.swarm.n; },
  wave(num, x0, x1, z0, z1) { const s = LASTPOST.night.swarm; let k = 0; for (let i = 0; i < num * 3 && k < num; i++) { const x = K.l(x0, x1, Math.random()), z = K.l(z0, z1, Math.random()); if (LASTPOST.world.blocked(LASTPOST.world.at(x, z))) continue; s.spawn(0, x, z, false); k++; } return s.n; },
  breach(x0, x1) { for (const q of LASTPOST.state.structs) if ((q.kind === 'steel' || q.kind === 'wall') && q.y === 138 && q.x >= x0 && q.x <= x1) q.hp = 0; LASTPOST.world.sync(LASTPOST.state.structs); return 1; },
  stand(x, z, y = 0) { const n = LASTPOST.night, u = n.you; u.x = u.px = x; u.z = u.pz = z; u.y = u.py = y; u.vx = u.vz = u.vy = 0; n.me.ground = true; },
  look(tx, ty, tz) { const n = LASTPOST.night, u = n.you; n.me.yaw = Math.atan2(tx - u.x, tz - u.z); n.me.pitch = Math.atan2(ty - (u.y + 1.62), Math.hypot(tx - u.x, tz - u.z)); },
  gun(w) { const m = LASTPOST.night.me; m.weapon = w; m.holding = 'gun'; m.up = 1; m.reload = 0; m.mags[w] = Math.max(22, m.mags[w] || 0); },
  // turns to the nearest infected in front, like a hand on the mouse
  aim(n, dt, far = 14, cone = 0.6) { const s = n.swarm, u = n.you; let best = -1, bd = 1e9; for (let i = 0; i < s.n; i++) { if (s.hp[i] <= 0) continue; const dx = s.x[i] - u.x, dz = s.z[i] - u.z, d = Math.hypot(dx, dz); if (d > far || d < 0.8) continue; let a = Math.atan2(dx, dz) - n.me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > cone) continue; const c = d + Math.abs(a) * 7; if (c < bd) { bd = c; best = i; } } if (best < 0) return false; const h = s.headOf(best), dx = h[0] - u.x, dy = h[1] - 0.12 - u.y - 1.62, dz = h[2] - u.z; let a = Math.atan2(dx, dz) - n.me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const k = 1 - Math.exp(-9 * dt); n.me.yaw += a * k; n.me.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - n.me.pitch) * k; return Math.abs(a) < 0.12; },
};
