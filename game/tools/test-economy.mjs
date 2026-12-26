// Plays many whole games with simple players and checks the rules of the day.
// node tools/test-economy.mjs [games per player and difficulty, default 45] [seed, default 1] [--texts] [--only=scout]   (--only: just the parts with this word in their name)
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';

// Older Node 22 cannot read .ts files by itself: then strip the types on the way in.
if (!process.features.typescript && nodeModule.registerHooks) nodeModule.registerHooks({
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: nodeModule.stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')) };
  },
});
const E = await import('../src/economy.ts');
const { ARM_CRATE, BUILD_ORDER, HURT_LIMIT, LEVELS, NAMES, PLACES, PLACE_ORDER, RECIPES, RECIPE_ORDER, ROLES, START, STRUCTS, WEAPONS } = await import('../src/data.ts');
const { startingBase } = await import('../src/world.ts');
const { makeRng } = await import('../src/math.ts');

const ARGS = process.argv.slice(2).filter(a => !a.startsWith('--')), ONLY = process.argv.find(a => a.startsWith('--only='))?.slice(7) ?? '', GAMES = Number(ARGS[0] ?? 45), SEED = Number(ARGS[1] ?? 1);
const RES = ['wood', 'scrap', 'food', 'chem', 'parts'], DIFFS = ['easy', 'normal', 'hard'], WORK = ['repair', 'craft', 'farm'], TRADE = { repair: 'carpenter', craft: 'mechanic', farm: 'farmer' };
let reasons = new Set(), texts = new Set(), checks = 0, played = 0;
const pct = x => (100 * x).toFixed(1) + '%', avg = (l, f = x => x) => l.length ? l.reduce((n, x) => n + f(x), 0) / l.length : 0;

// ---- Rules that must hold at every moment ----
const sentence = t => typeof t === 'string' && /^[A-Z0-9].*\.$/.test(t) && !/undefined|NaN|null|\[object|  |!|[^ -~]/.test(t) && t.length < 200;   // plain letters only
const why = r => { if (r !== null && typeof r === 'string') { assert(sentence(r), 'not a sentence: ' + r); reasons.add(r); } return r; };
const size = q => { const d = STRUCTS[q.kind]; return q.rot & 1 ? [d.d, d.w] : [d.w, d.d]; };
const clash = (a, b) => { const [aw, ad] = size(a), [bw, bd] = size(b); return a.x < b.x + bw && b.x < a.x + aw && a.y < b.y + bd && b.y < a.y + ad; };
function check(s) {
  checks++;
  for (const r of RES) assert(Number.isInteger(s.stock[r]) && s.stock[r] >= 0, r + ' is ' + s.stock[r]);
  for (const a in s.ammo) assert(Number.isInteger(s.ammo[a]) && s.ammo[a] >= 0);
  const ids = [...s.people, ...s.visitors].map(p => p.id), names = [...s.people, ...s.visitors].map(p => p.name);
  assert.equal(new Set(ids).size, ids.length, 'the same person twice');
  assert.equal(new Set(names).size, names.length, 'the same name twice');
  const out = s.trips.flatMap(t => t.people);
  assert.equal(new Set(out).size, out.length, 'one person on two trips');
  for (const p of s.people) {
    assert.equal(p.job === 'trip', out.includes(p.id), p.name + ' trip and job disagree');
    assert(p.hp >= 1 && p.hp <= p.maxHp && Number.isInteger(p.hp) && p.mood >= 0 && p.mood <= 100, 'hp ' + p.hp + ' mood ' + p.mood);
  }
  for (const id of out) assert(s.people.some(p => p.id === id), 'somebody on a trip is in no list');
  if (s.people.length) assert(s.people.some(p => p.id === s.you), 'you are nobody');
  for (const b of s.structs) assert(b.hp <= STRUCTS[b.kind].hp, b.kind + ' is healthier than new');
  const all = [...s.structs, ...(s.lost ?? [])].map(b => b.id); assert.equal(new Set(all).size, all.length, 'the same piece twice');
  for (const l of s.log.slice(-12)) texts.add(l.text);
}
const events = ev => { for (const e of ev) assert(sentence(e.text), 'not a sentence: ' + e.text); return ev; };
const night = (s, o = {}) => ({ night: s.day, kills: 0, yourKills: 0, headshots: 0, shots: 0, hits: 0, guardKills: 0, peak: 0, wallsLost: 0, dead: [], hp: {}, strangers: [], curve: [], ...o });

// ---- Building, as the world would do it. New pieces stand beside the post, every one on its own ground ----
function build(s, kind, spot = null) {
  if (!E.canPay(s, STRUCTS[kind].cost)) return null;
  const q = { id: s.nextId, kind, x: 0, y: 0, rot: 0, hp: STRUCTS[kind].hp };
  if (spot) [q.x, q.y] = spot; else for (let i = 0; ; i++) { q.x = 40 + (i % 20) * 8; q.y = 170 + Math.floor(i / 20) * 8; if (![...s.structs, ...(s.lost ?? [])].some(b => clash(b, q))) break; }
  E.pay(s, STRUCTS[kind].cost); s.nextId++; s.structs.push(q); s.total.built++;
  return q;
}
const takeDown = (s, q) => { E.giveBack(s, E.refund(q), 1); s.structs = s.structs.filter(b => b !== q); };
const fall = (s, q) => { s.structs = s.structs.filter(b => b !== q); s.lost = [{ ...q, hp: 0 }, ...(s.lost ?? [])]; };   // as the night does it: the newest first
const withBase = (seed, diff = 'normal') => { const s = E.newGame(seed, diff); s.structs = startingBase(() => s.nextId++); return s; };
const quiet = s => { E.setScouts(s, { auto: false, limit: 2, want: 'need' }); s.queue = []; return s; };   // nobody goes out, nothing is refilled

// ---- Promise 1: who does what ----
// Whoever has the trade comes first, others only help when no one with the trade is free, and without work everybody rests.
function whoDoesWhat() {
  let helped = 0, alone = 0;
  for (let i = 0; i < 3000; i++) {
    const r = makeRng(SEED * 13 + i), any = l => l[Math.floor(r() * l.length)], s = quiet(withBase(i, DIFFS[i % 3]));
    while (s.people.length < 2 + r() * 10) s.people.push({ ...E.ecoPerson(s), task: 'auto' });
    for (const p of s.people) { p.role = any(Object.keys(ROLES)); p.task = any(['auto', 'auto', 'auto', 'scout', 'rest', 'farm', 'craft', 'repair']); if (r() < 0.2) p.hp = 5 + Math.floor(r() * 60); if (r() < 0.15) p.mood = Math.floor(r() * 50); }
    s.stock = { wood: 200, scrap: 200, food: any([0, 5, 30, 200]), chem: 60, parts: 60 };
    if (r() < 0.3) s.structs = s.structs.filter(b => b.kind !== 'farm'); if (r() < 0.6) build(s, 'shop'); if (r() < 0.3) build(s, 'farm');
    const harm = r() < 0.6; for (const b of s.structs) b.hp = harm && r() < 0.3 ? b.hp * r() : STRUCTS[b.kind].hp;
    if (r() < 0.6) for (const k of RECIPE_ORDER) if (r() < 0.4) E.craft(s, k);
    s.hour = 7 + Math.floor(r() * 11); E.planWork(s);
    const left = E.workLeft(s), tired = p => p.hp < p.maxHp * 0.5 || p.mood < 25, own = p => (p.task === 'auto' || p.task === 'scout') && !tired(p), gardens = E.built(s, 'farm') * 2, full = s.stock.food >= 5 * E.eatPerDay(s);   // with food for five days the gardens wait
    for (const p of s.people) {
      if (p.job !== 'rest') assert(left[p.job] > 0, 'work without a need: ' + p.job);
      if (p.hp < HURT_LIMIT || (p.task === 'auto' || p.task === 'scout') && tired(p) || p.task === 'rest') assert.equal(p.job, 'rest', 'should be resting');
      if (WORK.includes(p.task) && p.hp >= HURT_LIMIT) assert(p.job === (left[p.task] > 0 ? p.task : 'rest') || p.task === 'farm' && s.people.filter(q => q.job === 'farm').length >= gardens, 'an order was not obeyed: ' + p.task + ' does ' + p.job);
    }
    for (const j of WORK) {
      const at = s.people.filter(p => own(p) && p.job === j);
      if (at.some(p => p.role !== TRADE[j])) { helped++; assert(s.people.every(p => !(own(p) && p.role === TRADE[j]) || p.job === j), 'somebody else does the work of the ' + TRADE[j]); } else if (at.length) alone++;
      if (j === 'farm' && full) { assert(!at.length, 'a garden is looked after although the larder is full'); continue; }
      if (left[j] > 0 && s.people.some(p => own(p) && p.role === TRADE[j])) assert(s.people.some(p => p.job === j), 'nobody does what the ' + TRADE[j] + ' could do');
      if (left[j] > 0 && j !== 'farm' && s.people.some(p => own(p) && p.job === 'rest')) assert(s.people.some(p => p.job === j), j + ' is left lying while people rest');
    }
    assert(s.people.filter(p => p.job === 'farm').length <= gardens, 'too many people in the gardens');
  }
  assert(helped > 300 && alone > 300);
  // Alone with every work to do, the carpenter, the mechanic and the farmer each take their own
  { const s = quiet(withBase(3)); s.people.length = 3; s.stock.food = 9; ['farmer', 'mechanic', 'carpenter'].forEach((k, i) => { Object.assign(s.people[i], { role: k, task: 'auto' }); }); s.structs.find(b => b.kind === 'gate').hp = 100; s.queue.push({ recipe: 'molotov', work: 1 }); E.planWork(s); assert.deepEqual(s.people.map(p => p.job), ['farm', 'craft', 'repair']); }
  // A day in the life: they work, they finish, they rest. Nobody is stuck in a job
  for (let i = 0; i < 60; i++) {
    const s = quiet(withBase(i)); for (const b of s.structs.filter(q => q.kind === 'wall').slice(0, 12)) b.hp = 180; const seen = new Set(); let done = false;
    while (s.hour < 19) { E.tickDay(s, 0.25); for (const p of s.people) seen.add(p.job); const l = E.workLeft(s); if (!(l.repair + l.craft + (s.stock.food < 5 * E.eatPerDay(s) ? l.farm : 0))) { done = true; assert(s.people.every(p => p.job === 'rest'), 'still at work with nothing left'); } }
    assert(done && seen.has('repair') && seen.has('farm'), 'the day was not finished');
  }
  // Badly hurt and very low people lie down by themselves and come back when they feel better
  for (const [hp, mood] of [[20, 70], [45, 70], [100, 15]]) {
    const s = quiet(withBase(8)), p = s.people[1]; p.task = 'auto'; p.trait = 'plain'; p.maxHp = 100; p.hp = hp; p.mood = mood; let back = 0;
    for (let d = 0; d < 6 && !back; d++) { for (const b of s.structs) b.hp = Math.min(b.hp, STRUCTS[b.kind].hp * 0.3); s.stock.food = 50; E.tickDay(s, 0.25); if (!d) assert.equal(p.job, 'rest', 'should lie down'); while (s.hour < 19) { E.tickDay(s, 0.25); if (p.job !== 'rest') { back = s.day; assert(p.hp >= 70 && p.mood >= 40, 'got up too early'); break; } } if (!back) { E.endDay(s); E.startDay(s, night(s)); } }
    assert(back, 'never came back to work');
  }
}

// ---- Promise 2: the scout team ----
function scouts() {
  for (let i = 0; i < 900; i++) { const g = E.newGame(SEED * 41 + i, DIFFS[i % 3]), team = g.people.filter(p => p.task === 'scout'); assert.equal(team.length, 2); assert(team.every(p => p.id !== g.you), 'you are sent out'); assert(g.people.every(p => p.role !== 'scout' || p.task === 'scout'), 'the scout by trade is not in the team'); }
  let went = 0, further = 0, silent = 0;
  for (let i = 0; i < 500; i++) {
    const r = makeRng(SEED * 17 + i), any = l => l[Math.floor(r() * l.length)], s = withBase(i, DIFFS[i % 3]);
    while (s.people.length < 2 + r() * 8) s.people.push({ ...E.ecoPerson(s), task: 'auto' });
    let n = 1 + Math.floor(r() * 4); for (const p of s.people) p.task = n-- > 0 ? 'scout' : 'auto';
    const auto = r() < 0.85; E.setScouts(s, { auto, limit: 1 + Math.floor(r() * 5), want: any(['need', 'need', ...RES]) }); s.gate = r() < 0.5;
    for (const k of PLACE_ORDER) if (r() < 0.3) s.places[k] = r() < 0.5 ? 0 : r();
    for (let d = 0; d < 5 && s.people.length > 1; d++) {
      if (r() < 0.3) E.setScouts(s, { ...s.scouts, limit: 1 + Math.floor(r() * 5) });
      const known = new Set();
      while (s.hour < 19) {
        const team = s.people.filter(p => p.task === 'scout').map(p => p.id); E.tickDay(s, any([0.05, 0.25, 0.4]));
        for (const t of s.trips.filter(q => !known.has(q.id))) {
          known.add(t.id); went++; const def = PLACES[t.place]; if (def.danger > 2) further++;
          assert(auto, 'went although they should not go by themselves'); assert(t.people.every(id => team.includes(id) || s.people.some(p => p.id === id && p.task === 'scout')), 'somebody went who is no scout');   // a scout who has just come in may go along at once
          assert(def.danger <= s.scouts.limit, 'went above the danger limit'); assert(t.left >= 8 && t.back <= 19, 'out in the dark, ' + t.left + ' to ' + t.back);
          assert.equal(s.trips.length, 1, 'a second team'); assert(s.people.some(p => p.job !== 'trip'), 'nobody stayed at the post');
          const stayed = s.people.filter(p => team.includes(p.id) && !t.people.includes(p.id) && p.hp >= p.maxHp * 0.73 && p.mood >= 42); assert(stayed.length <= (t.people.length + stayed.length >= s.people.length ? 1 : 0), 'they did not go together');
        }
        check(s);
      }
      if (!known.size && auto) { const team = s.people.filter(p => p.task === 'scout'), said = s.log.some(l => l.day === s.day && /scout/i.test(l.text)); if (team.length && !said && team.some(p => p.hp >= p.maxHp * 0.7 && p.mood >= 40)) silent++; }
      E.endDay(s); check(s); E.startDay(s, night(s, { wallsLost: 1 })); s.stock.food += 10;
    }
  }
  assert(went > 1000 && further > 200, went + ' trips, ' + further + ' far ones'); assert.equal(silent, 0, 'the scouts stayed at home and nobody said why');
  // What is short decides: without wood they go where wood is, with an order they go for that
  for (const [short, places] of [['wood', ['timber', 'hillfarm']], ['scrap', ['garage']], ['chem', ['chemist']], ['food', ['store', 'hillfarm']]]) {
    const s = withBase(5); for (const r of RES) s.stock[r] = 60; s.stock[short] = 0; assert(places.includes(E.scoutsNext(s)), 'short of ' + short + ' and they go to ' + E.scoutsNext(s));
    for (const r of RES) s.stock[r] = 60; E.setScouts(s, { auto: true, limit: 2, want: short }); assert(places.includes(E.scoutsNext(s)), 'told to bring ' + short + ' and they go to ' + E.scoutsNext(s));
  }
  // Nothing near any more: they say so once a day, and what helps really helps
  { const s = withBase(6); for (const k of PLACE_ORDER) if (PLACES[k].danger < 3) s.places[k] = 0; for (let d = 0; d < 3; d++) { E.tickDay(s, 12); assert.equal(s.log.filter(l => l.day === s.day && /further out/.test(l.text)).length, 1); E.endDay(s); E.startDay(s, night(s)); } assert.equal(E.scoutsNext(s), null); assert(/further out/.test(why(E.scoutsWhy(s)))); E.setScouts(s, { auto: true, limit: 3, want: 'need' }); assert(E.scoutsNext(s)); assert.equal(E.scoutsWhy(s), null); for (const k of PLACE_ORDER) s.places[k] = 0; assert(/whole town/.test(why(E.scoutsWhy(s)))); }
  { const s = withBase(6); s.places.timber = s.places.hillfarm = 0; s.stock.wood = 0; E.tickDay(s, 12); assert(s.log.some(l => l.text === 'Hardly any wood left within reach. Let the scouts go further out.')); }
  // The team is full with four, and a fifth is told so
  { const s = withBase(1, 'easy'); for (const p of s.people) p.task = 'auto'; for (const p of s.people.slice(0, 4)) assert.equal(E.setTask(s, p.id, 'scout'), null); const t = E.setTask(s, s.people[4].id, 'scout'); assert(typeof t === 'string'); why(t); }
}

// ---- Promise 3: nothing comes out of nothing ----
// Everything there is: what lies in store, what stands, what is paid on the bench, and the levels a fallen piece keeps.
const holding = s => { const sum = { ...s.stock }, add = (c, k = 1) => { for (const r of RES) sum[r] += (c[r] ?? 0) * k; }; for (const b of s.structs) add(E.refund(b)); for (const b of s.lost ?? []) { add(E.refund(b)); add(E.raiseCost(b.kind), -1); } for (const q of s.queue) add(RECIPES[q.recipe].cost); return sum; };
function nothingFromNothing() {
  let up = 0, better = 0;
  for (let i = 0; i < 400; i++) {
    const r = makeRng(SEED * 19 + i), any = l => l[Math.floor(r() * l.length)], s = withBase(i); quiet(s); s.stock = { wood: 90, scrap: 90, food: 0, chem: 50, parts: 40 };
    for (const p of s.people) { p.task = 'repair'; p.role = 'none'; }
    let was = holding(s);
    for (let j = 0; j < 120 && s.people.length; j++) {
      const stands = s.structs.filter(b => b.kind !== 'hq' && b.hp > 0), b = any(stands), what = Math.floor(r() * 8); let same = what !== 5;
      if (what === 0) build(s, any(BUILD_ORDER));
      else if (what === 1) { const q = any(stands.filter(x => LEVELS[x.kind])), cost = q && E.improveCost(q), before = { ...s.stock }; if (q && E.improve(s, q.id) === null) { better++; for (const k of RES) assert.equal(before[k] - s.stock[k], cost[k] ?? 0); } }
      else if (what === 2 && b) { const back = E.refund(b), before = { ...s.stock }; takeDown(s, b); for (const k of RES) assert.equal(s.stock[k] - before[k], back[k] ?? 0); }
      else if (what === 3 && b) { b.x += 300 + j; b.y += i; }   // moved
      else if (what === 4 && b) { fall(s, b); same = false; }
      else if (what === 5) { const n = s.structs.length; E.tickDay(s, any([0.1, 0.6, 2])); up += s.structs.length - n; if (s.hour >= 19) { E.endDay(s); E.startDay(s, night(s)); for (const p of s.people) { p.hp = p.maxHp; p.mood = 70; } } }
      else if (what === 6) { if (r() < 0.5) E.craft(s, any(RECIPE_ORDER)); else E.cancelCraft(s, 0); }
      else if (what === 7 && b) b.hp = Math.max(1, b.hp * r());
      const now = holding(s); for (const k of RES) if (k !== 'food') { assert(now[k] <= was[k], k + ' out of nothing: ' + was[k] + ' became ' + now[k] + ' after step ' + what); if (same) assert.equal(now[k], was[k], k + ' got lost in step ' + what); } was = now; check(s);
    }
  }
  assert(up > 500 && better > 200, up + ' rebuilt, ' + better + ' improved');
  // Up two levels and down again: every plank comes back
  for (const kind of BUILD_ORDER) { const s = quiet(withBase(2)); s.stock = { wood: 200, scrap: 200, food: 0, chem: 200, parts: 200 }; const before = { ...s.stock }, q = build(s, kind); while (E.improveCost(q)) assert.equal(E.improve(s, q.id), null); assert.equal(q.lvl ?? 1, LEVELS[kind] ? 3 : 1); assert(typeof why(E.improve(s, q.id)) === 'string'); takeDown(s, q); assert.deepEqual(s.stock, before); }
}

// ---- Promise 4: what fell comes back ----
function fallenPieces() {
  for (let i = 0; i < 300; i++) {
    const r = makeRng(SEED * 23 + i), s = quiet(withBase(i)); for (const p of s.people) { p.task = 'repair'; p.role = i % 2 ? 'none' : 'carpenter'; }
    s.stock = { wood: 100, scrap: 100, food: 40, chem: 30, parts: 30 }; const extra = ['shop', 'gen', 'turret', 'lamp', 'bunk'].map(k => build(s, k)); for (const b of extra) if (LEVELS[b.kind] && r() < 0.5) b.lvl = 2;
    const gone = s.structs.filter(b => b.kind !== 'hq' && r() < 0.25), poor = r() < 0.4; for (const b of gone) fall(s, b);
    s.stock = poor ? { wood: 7, scrap: 9, food: 40, chem: 0, parts: 0 } : { wood: 300, scrap: 300, food: 40, chem: 300, parts: 300 }; s.phase = 'night'; E.startDay(s, night(s, { wallsLost: gone.length }));
    const start = { ...s.stock }, n = E.lostNow(s).length, order = [], known = new Set(s.structs.map(b => b.id));
    while (s.hour < 19) { E.tickDay(s, 0.05); for (const b of s.structs) if (!known.has(b.id)) { known.add(b.id); order.push(b); } check(s); }
    const paid = {}; for (const b of order) for (const [k, v] of Object.entries(E.raiseCost(b.kind))) paid[k] = (paid[k] ?? 0) + v;
    for (const k of RES) if (k !== 'food') assert.equal(start[k] - s.stock[k], paid[k] ?? 0, 'not the price for putting it up again');
    for (const b of order) { const old = gone.find(q => q.id === b.id); assert(old && old.kind === b.kind && old.x === b.x && old.y === b.y && old.rot === b.rot && old.lvl === b.lvl, 'something else came back'); }
    assert.equal(order.length + s.lost.length, gone.length, 'a piece got lost or came twice'); const wall = order.map(b => b.kind === 'wall' || b.kind === 'steel'); if (wall.includes(true) && wall.includes(false)) assert(wall.lastIndexOf(true) < wall.indexOf(false), 'walls do not come first');
    if (!poor) assert.equal(order.length, gone.length, 'not everything came back'); else assert(order.length >= Math.min(n, 1) && E.lostNow(s).length === 0, 'something could still be put up');
    if (poor && s.lost.length) assert.equal(s.log.filter(l => l.day === s.day && l.text.includes('Not enough')).length, 1, 'what is missing has to be told once');
  }
  // Something else stands there now: the old piece is forgotten. The newer of two on the same ground wins, and what the player struck off stays away
  for (let i = 0; i < 100; i++) {
    const s = quiet(withBase(i)); s.stock = { wood: 200, scrap: 200, food: 40, chem: 100, parts: 100 }; for (const p of s.people) p.task = 'repair';
    const w = s.structs.filter(b => b.kind === 'wall'), [a, b, c, d] = [w[i % 20], w[25 + i % 20], w[50 + i % 9], w[60 + i % 9]]; for (const q of [a, b, c, d]) fall(s, q);
    const over = build(s, 'steel', [a.x, a.y]); s.lost = [{ id: 5000, kind: 'steel', x: b.x, y: b.y, rot: 0, hp: 0 }, ...s.lost]; E.forget(s, c.id); s.phase = 'night'; E.startDay(s, night(s)); E.tickDay(s, 12);
    const at = q => s.structs.filter(o => o.x === q.x && o.y === q.y).map(o => o.id); assert.deepEqual([at(a), at(b), at(c), at(d)], [[over.id], [5000], [], [d.id]]); assert.equal(s.lost.length, 0);
  }
}

// ---- Promise 5: the armoury ----
function armoury() {
  for (let i = 0; i < 1500; i++) {
    const r = makeRng(SEED * 29 + i), n = k => Math.floor(r() * k), s = quiet(withBase(i)); s.structs = s.structs.filter(b => b.kind !== 'armoury'); s.stock = { wood: 200, scrap: 200, food: 40, chem: 100, parts: 100 };
    const many = n(4), wanted = { shell: n(6), light: n(6), heavy: n(6) }, auto = r() < 0.5; for (let k = 0; k < many; k++) build(s, 'armoury').lvl = [1, 2, 3][n(3)];
    if (r() < 0.5) s.weapons.push('smg'); if (r() < 0.5) s.weapons.push('rifle'); s.ammo = { shell: n(200), light: n(600), heavy: n(300) }; E.setArm(s, { auto, want: wanted }); E.tickDay(s, 11.9);
    const v = E.armView(s), before = { ...s.ammo }, ev = events(E.endDay(s)), guns = s.weapons.map(w => WEAPONS[w].ammo); assert.equal(v.crates, s.structs.filter(b => b.kind === 'armoury').reduce((m, b) => m + LEVELS.armoury.n[(b.lvl ?? 1) - 1], 0));
    for (const a of ['shell', 'light', 'heavy']) { assert.equal(s.ammo[a] - before[a], v.rounds[a], 'not what was promised'); assert.equal(v.rounds[a], v.split[a] * ARM_CRATE[a]); if (auto && !guns.includes(a)) assert.equal(v.split[a], 0, 'ammunition for a gun nobody has'); if (!auto && wanted.shell + wanted.light + wanted.heavy <= v.crates) assert(v.split[a] >= wanted[a], 'less than was asked for'); }
    const used = v.split.shell + v.split.light + v.split.heavy; assert.equal(used, v.crates, 'crates stay empty'); if (!many) assert(used === 0 && ev.some(e => /No armoury/.test(e.text)));
  }
}

// ---- Promise 6: big steps and small ones give the same day, and a loaded game goes on exactly as it would have ----
// A day with everything in it: an open gate, fallen pieces, wounded people, a bench full of work, scouts on their way
function busyDay(i) {
  const r = makeRng(SEED * 31 + i), s = withBase(i, DIFFS[i % 3]); s.day = 1 + i % 4; s.gate = i % 2 === 0; s.stock.wood += Math.floor(r() * 70); s.stock.scrap += 40; s.stock.parts += 10; s.stock.food += Math.floor(r() * 30);
  build(s, 'shop'); if (r() < 0.4) build(s, 'clinic'); if (r() < 0.4) build(s, 'bunk'); for (const k of ['smg', 'mags', 'arms1']) if (r() < 0.6) E.craft(s, k); if (r() < 0.3) E.setScouts(s, { auto: true, limit: 5, want: 'need' });
  for (const b of s.structs.filter(q => q.kind !== 'hq' && r() < 0.15)) fall(s, b);
  for (const b of s.structs) if (r() < (b.kind === 'hq' ? 0.3 : 0.4)) b.hp *= 0.2 + 0.8 * r();
  for (const p of s.people) { if (r() < 0.3) p.hp = 15 + Math.floor(r() * 45); if (r() < 0.2) p.mood = 10 + Math.floor(r() * 30); if (r() < 0.2) E.setTask(s, p.id, ['farm', 'craft', 'repair', 'rest'][Math.floor(r() * 4)]); }
  return s;
}
const flat = g => { const o = JSON.parse(E.save(g)); delete o.eco; for (const q of o.queue) q.work = Math.round(q.work * 1e6); for (const b of o.structs) b.hp = Math.round(b.hp * 1e4); return o; };   // the crumbs of adding up small steps do not count
function anyStep() {
  for (let i = 0; i < 60; i++) {
    const run = dt => { const g = busyDay(i); let n = 0; while (g.hour < 19 && n++ < 1e5) E.tickDay(g, dt); check(g); return flat(g); }, whole = run(12);
    for (const dt of [1, 0.3, 0.1, 0.01, 1 / 60, ...(i % 10 ? [] : [1 / 14 / 60])]) assert.deepEqual(run(dt), whole, 'steps of ' + dt + ' give another day');
  }
  for (let i = 0; i < 300; i++) {
    const r = makeRng(SEED * 37 + i), a = busyDay(i); E.tickDay(a, r() * 12); if (a.hour >= 19) E.endDay(a);
    const text = E.save(a), b = E.load(text), c = E.load(text); assert(b && c, 'own save refused'); assert.equal(E.save(b), text, 'loading changes the game');
    for (let d = 0; d < 2; d++) { if (a.phase === 'day') { while (a.hour < 19) { const dt = r(); E.tickDay(a, dt); E.tickDay(b, dt); } E.tickDay(c, 12); for (const g of [a, b, c]) E.endDay(g); } for (const g of [a, b, c]) E.startDay(g, night(g, { kills: 90, guardKills: 90, wallsLost: 2 })); }
    assert.equal(E.save(a), E.save(b), 'a loaded game goes another way'); assert.deepEqual(flat(a), flat(c));
  }
}

// ---- Promise 7: games saved by older versions ----
function oldSaves() {
  const live = (text, what) => { const s = E.load(text); assert(s, what + ' does not load'); check(s); assert(s.scouts && s.gate === false, what + ' has no plans'); const team = s.people.filter(p => p.task === 'scout').length; assert(s.people.length < 2 || team >= 1 && team <= 4, what + ' has no scout team'); assert.equal(E.save(E.load(E.save(s))), E.save(s)); if (!s.structs.length) s.structs = startingBase(() => s.nextId++); for (let d = 0; d < 3; d++) { if (s.phase === 'day') { events(E.tickDay(s, 12)); events(E.endDay(s)); } E.startDay(s, night(s, { kills: 50, guardKills: 50 })); check(s); s.stock.food += 10; } return s; };
  const real = JSON.parse(readFileSync(new URL('./lab/oldsave.json', import.meta.url), 'utf8')); assert(real.length >= 2);
  real.forEach((o, i) => { assert(!o.arm && !o.scouts && !o.lost, 'this is not an old save'); live(JSON.stringify(o), 'real old save ' + i); });
  const s = busyDay(4); s.gate = false; E.tickDay(s, 3.3); const text = E.save(s);
  const cuts = { arm: o => delete o.arm, keep: o => { o.keep = { molotov: 2, clock: 1, medkit: 1 }; }, scouts: o => { delete o.scouts; for (const p of o.people) delete p.task; }, lost: o => delete o.lost, gate: o => delete o.gate, task: o => { for (const p of [...o.people, ...o.visitors]) if (p.task !== 'scout') delete p.task; }, eco: o => delete o.eco, 'eco.care': o => delete o.eco.care, 'eco.told': o => delete o.eco.told, 'eco.open': o => { o.eco.open = true; }, lvl: o => { for (const b of [...o.structs, ...(o.lost ?? [])]) b.lvl = 9; } };
  for (const [k, f] of Object.entries(cuts)) { const o = JSON.parse(text); f(o); live(JSON.stringify(o), 'a save without ' + k); }
  { const o = JSON.parse(text); for (const f of Object.values(cuts)) if (o.eco || !/eco/.test(String(f))) f(o); live(JSON.stringify(o), 'a save without anything new'); }
  { const o = JSON.parse(text); while (o.people.length < 7) o.people.push({ ...o.people[0], id: 900 + o.people.length, name: 'Test ' + o.people.length, job: 'rest' }); for (const p of o.people) p.task = 'scout'; const g = E.load(JSON.stringify(o)); assert.equal(g.people.filter(p => p.task === 'scout').length, 4); }
}

// ---- What the radio says ----
function radio() {
  // The gate is open: somebody comes and is one of us, in one line. Nobody is let in and then said to have left
  let came = 0, full = 0;
  for (let i = 0; i < 400; i++) {
    const s = quiet(withBase(i, 'normal')); s.gate = true; s.day = 2; build(s, 'mast'); if (i % 4 === 0) s.people.push(E.ecoPerson(s)); s.hour = 7 + i % 9; s.visitors.push(E.ecoPerson(s)); const first = s.visitors[0].name, room = s.people.length < E.beds(s), ev = events(i % 2 ? [...E.tickDay(s, 12), ...E.endDay(s)] : E.endDay(s)), log = s.log.map(l => l.text);
    assert.deepEqual(ev.map(e => e.text), log.slice(-ev.length), 'the log tells another story'); assert.equal(s.people.some(p => p.name === first), room); assert.equal(log.some(t => t.includes(first) && t.includes('did not wait')), !room);
    for (const p of s.people.slice(4)) { const at = log.findIndex(t => t.includes(p.name) && t.includes('one of us now')); if (at < 0) continue; came++; assert(!log.slice(at + 1).some(t => t.includes(p.name) && /gate|did not wait/.test(t)), 'first one of us, then at the gate'); assert.equal(log.filter(t => t.includes(p.name)).length, 1); }
    if (log.some(t => /no free bed|no bed is free/.test(t))) { full++; assert.equal(log.filter(t => /Build a bunkhouse/.test(t)).length, 1, 'what helps is told once a day'); }
  }
  assert(came > 200 && full > 30, came + ' came in, ' + full + ' found no bed');
  // Nothing is told twice a day, and small things from the bench come in one line
  for (let i = 0; i < 200; i++) { const s = busyDay(i); s.log = []; E.tickDay(s, 12); E.endDay(s); const l = s.log.map(q => q.text).filter(t => !/^The scouts are| hurt\.$| can work again\.$/.test(t)); assert.equal(new Set(l).size, l.length, 'told twice: ' + l.find((t, k) => l.indexOf(t) !== k)); }
}

// ---- Odd calls ----
function oddCalls() {
  const no = r => { assert(typeof r === 'string', 'should have been refused'); why(r); };
  let s = E.newGame(5, 'normal');
  assert.equal(new Set(s.people.map(p => p.role)).size, 4);
  assert.equal(s.you, s.people[0].id); assert.equal(s.nextId, 1000); assert.equal(s.structs.length, 0);
  assert.deepEqual([s.ammo.shell, s.ammo.light, s.ammo.heavy, s.molotov, s.clock, s.medkit], [40, 0, 0, 2, 1, 1]);
  for (let i = 0; i < 60; i++) { const g = E.newGame(i, DIFFS[i % 3]), t = g.people.filter(p => p.task === 'scout'); assert(t.length === 2 && !t.some(p => p.id === g.you), 'two scouts, and never the person you play'); if (g.people.slice(1).some(p => p.role === 'scout')) assert(t.some(p => p.role === 'scout')); }
  quiet(s); const [a, b, c, d] = s.people.map(p => p.id);
  no(E.sendTrip(s, 'store', [])); no(E.sendTrip(s, 'store', [a, a])); no(E.sendTrip(s, 'store', [a, b, c, d])); no(E.sendTrip(s, 'store', [99])); no(E.sendTrip(s, 'store', [a, b, c, d, 5]));
  no(E.forecast(s, 'nowhere', [a])); no(E.setTask(s, a, 'trip')); no(E.setTask(s, 99, 'rest')); no(E.setTask(s, a, 'dance'));
  assert.equal(E.sendTrip(s, 'store', [a, b]), null);
  no(E.sendTrip(s, 'timber', [a])); no(E.sendTrip(s, 'store', [c])); no(E.sendTrip(s, 'timber', [c, d]));
  assert.equal(E.setTask(s, a, 'craft'), null); assert.equal(s.people[0].job, 'trip', 'an order brings nobody home');
  no(E.craft(s, 'rifle')); no(E.craft(s, 'arms2')); no(E.craft(s, 'bread')); no(E.craft(s, 'shell')); no(E.improve(s, 99999));
  s.stock = { wood: 0, scrap: 0, food: 0, chem: 0, parts: 0 };
  for (const r of RECIPE_ORDER) no(E.craft(s, r));
  assert.equal(s.queue.length, 0); check(s);
  E.cancelCraft(s, 0); E.cancelCraft(s, -1); E.cancelCraft(s, 1.5);
  // Paid at once, everything back, once only once
  E.giveBack(s, { wood: 100, scrap: 200, chem: 100, parts: 100 }, 1);
  build(s, 'shop');
  const before = { ...s.stock };
  assert.equal(E.craft(s, 'smg'), null); no(E.craft(s, 'smg')); assert.equal(s.stock.scrap, before.scrap - 12);
  E.cancelCraft(s, 0); assert.deepEqual(s.stock, before);
  for (const r of RECIPE_ORDER) if (!RECIPES[r].needs) assert.equal(E.craft(s, r), null);
  no(E.craft(s, 'arms2')); assert(s.people.some(p => p.job === 'craft'), 'work on the bench and nobody goes there');
  for (const x of [0, -1, NaN, undefined]) assert.deepEqual(E.tickDay(s, x), []);
  E.tickDay(s, 1e-12); E.tickDay(s, 1e9); assert.equal(s.hour, 19); check(s);
  assert(s.weapons.includes('smg'));
  no(E.sendTrip(s, 'store', [a]));
  E.endDay(s); assert.deepEqual(E.endDay(s), []); assert.deepEqual(E.tickDay(s, 1), []);
  no(E.sendTrip(s, 'timber', [a])); no(E.setTask(s, a, 'rest')); no(E.improve(s, s.structs[0].id));
  // You die in the night, wild numbers from the night
  E.startDay(s, night(s, { dead: [{ id: s.you, how: 'killed at the gate' }, { id: 12345, how: '' }], hp: { [b]: NaN, [c]: -50, [d]: 9999 }, kills: 200, yourKills: 100, guardKills: 101 }));
  check(s); assert(s.you !== a && s.fallen.some(f => f.how === 'killed at the gate'));
  assert.equal(s.people.reduce((n, p) => n + p.kills, 0), 101);
  // Everybody wounded: they can only rest, whatever the order, and they do get up again
  for (const p of s.people) p.hp = 10;
  for (const p of s.people) { assert.equal(E.setTask(s, p.id, 'craft'), null); assert.equal(p.job, 'rest'); no(E.sendTrip(s, 'timber', [p.id])); }
  for (let i = 0; i < 3; i++) { E.tickDay(s, 12); E.endDay(s); E.startDay(s, night(s)); }
  assert(s.people.every(p => p.hp >= HURT_LIMIT), 'the wounded never recover');
  // Alone: may travel, always comes home, the gate stays shut meanwhile
  s = quiet(E.newGame(9, 'hard')); s.people = [s.people[0]];
  for (let i = 0; i < 300; i++) {
    const g = E.load(E.save(s)); g.seed = i * 977;
    const f = E.forecast(g, 'army', [1]); assert.equal(f.lost, 0);
    assert.equal(E.sendTrip(g, 'army', [1]), null);
    g.visitors.push(E.ecoPerson(g)); no(E.answerVisitor(g, g.visitors[0].id, true));
    E.tickDay(g, 12); assert.equal(g.people.length, 1); check(g);
  }
  // Everybody dead: nothing breaks
  E.endDay(s); const r = E.startDay(s, night(s, { dead: [{ id: 1, how: 'x' }] })); assert.equal(r.ate, 0); assert.equal(s.people.length, 0); E.tickDay(s, 12); E.endDay(s); assert(E.load(E.save(s)));
  // Strangers and beds
  s = quiet(E.newGame(3, 'easy'));
  const v = E.ecoPerson(s); s.visitors.push(v);
  no(E.answerVisitor(s, v.id, true)); no(E.answerVisitor(s, 777, true)); assert.equal(E.answerVisitor(s, v.id, false), null); no(E.answerVisitor(s, v.id, false));
  build(s, 'bunk'); const w = E.ecoPerson(s); s.visitors.push(w); assert.equal(E.answerVisitor(s, w.id, true), null); assert.equal(s.people.length, 6); assert.equal(E.beds(s), 9);
  s.visitors.push(E.ecoPerson(s)); E.endDay(s); assert.equal(s.visitors.length, 0);
  // The night hands over the same stranger twice, and one with a taken id
  const q = E.ecoPerson(s), t = { ...E.ecoPerson(s), id: 1 };
  E.startDay(s, night(s, { strangers: [q, q, t] })); assert.equal(s.visitors.length, 2); check(s);
  // Late in the day, and too late
  s = quiet(E.newGame(4, 'normal')); s.hour = 18; assert.equal(typeof E.forecast(s, 'store', [1]), 'object');
  const lateHurt = E.forecast(s, 'store', [1]).hurt; s.hour = 8; assert(lateHurt > E.forecast(s, 'store', [1]).hurt);
  s.hour = 18; E.sendTrip(s, 'store', [1]); E.tickDay(s, 12); assert.equal(s.trips.length, 1); assert(E.endDay(s).some(e => e.kind === 'back')); check(s);
  s = quiet(E.newGame(4, 'normal')); s.hour = 18.98; no(E.sendTrip(s, 'store', [1]));
  // A new night starts in the morning: teams that left still use the afternoon
  s = quiet(E.newGame(4, 'normal')); E.sendTrip(s, 'garage', [1, 2]); assert(E.endDay(s).some(e => e.kind === 'back')); assert.equal(s.hour, 19);
  // Bad saves
  const good = E.save(s), may = ['town', 'eco', 'arm', 'scouts', 'lost', 'gate'];   // these can be put right
  for (const text of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"version":1}', good.slice(0, -5), good.replace('"version":1', '"version":2')]) assert.equal(E.load(text), null);
  for (const key of Object.keys(JSON.parse(good))) for (const bad of [undefined, null, -1, 'x', [null], { a: 1 }]) {
    const o = JSON.parse(good); o[key] = bad; const l = E.load(JSON.stringify(o));
    const mended = may.includes(key) ? l && (key !== 'town' || l.town === l.seed) : ['molotov', 'clock', 'medkit'].includes(key) && bad === -1 && l && l[key] === 0;
    assert(mended || l === null, key + ' = ' + JSON.stringify(bad) + ' was accepted'); if (l) { E.startDay(l, night(l)); E.tickDay(l, 12); check(l); }
  }
  for (const f of [o => o.people[1].id = o.people[0].id, o => o.people[0].hp = 1e9, o => o.people[0].job = 'trip', o => o.you = 555, o => o.stock.food = -1, o => o.places.army = 2, o => o.people[0].role = 'toString', o => o.people[0].task = 'dance', o => o.weapons = [], o => { o.people[0].job = 'trip'; o.trips = [{ id: 5, place: 'store', people: [o.people[0].id], left: 7, back: 10 }]; }])
    { const o = JSON.parse(good); f(o); assert.equal(E.load(JSON.stringify(o)), null); }
  // Saves that can be repaired: an id counter that is too low, somebody with no health left
  { const o = JSON.parse(good); o.nextId = 2; o.people[0].hp = 0; const l = E.load(JSON.stringify(o)); assert(l && l.people.every(p => p.id < l.nextId && p.hp >= 1)); }
  for (const x of [undefined, null, 5, {}, '['.repeat(1e5), '{"__proto__":1}']) assert.equal(E.load(x), null);
  // Plans full of nonsense are straightened out, not believed
  { const g = E.newGame(3, 'normal'); E.setScouts(g, { auto: 1, limit: 77, want: 'gold' }); assert.deepEqual(g.scouts, { auto: true, limit: 5, want: 'need' }); E.setScouts(g, {}); assert.deepEqual(g.scouts, { auto: false, limit: 1, want: 'need' }); E.setArm(g, { auto: 0, want: { shell: -3, light: 2.7, heavy: 'x' } }); assert.deepEqual(g.arm, { auto: false, want: { shell: 0, light: 2, heavy: 0 } }); E.setArm(g, {}); }
  // Taken off the bench on purpose: it does not come back by itself, and cancelling never raises a wish
  // bombs and bandages come for nothing, more with better buildings and more players, and only until the shelf is full
  { const g = E.newGame(3, 'normal'); assert.deepEqual(E.gifts(g), { molotov: 0, clock: 0, medkit: 1 }); assert(E.canCraft(g, 'molotov') && E.canCraft(g, 'clock') && E.canCraft(g, 'medkit')); const put = (kind, lvl) => g.structs.push({ id: g.nextId++, kind, x: 100, y: 100, rot: 0, hp: 100, lvl }); put('armoury', 1); put('clinic', 2); assert.deepEqual(E.gifts(g), { molotov: 2, clock: 1, medkit: 3 }); g.mates = [{ no: 1, id: 2, name: '' }, { no: 2, id: 3, name: '' }]; assert.deepEqual(E.gifts(g), { molotov: 4, clock: 3, medkit: 5 }); g.mates = []; g.molotov = 7; g.clock = 20; const stock = { ...g.stock }, kits = g.medkit; assert.deepEqual(E.gifts(g), { molotov: 1, clock: 0, medkit: 3 }); E.endDay(g); assert.deepEqual([g.molotov, g.clock, g.medkit], [8, 20, kits + 3]); assert(g.stock.chem >= stock.chem); }
  // The town keeps its number while the dice roll on, also in games from before it had one
  { const a = E.newGame(77, 'normal'), n = a.town; for (let i = 0; i < 30; i++) E.tickDay(a, 0.5); assert.equal(a.town, n); assert.notEqual(a.seed, n); const b = E.load(E.save(a)); assert.equal(b.town, n); const c = JSON.parse(E.save(a)); delete c.town; assert.equal(E.load(JSON.stringify(c)).town, a.seed); }
  // Two players: each one counts their own, and whoever dies gets somebody else than the other
  for (let i = 0; i < 60; i++) {
    const a = quiet(E.newGame(500 + i, 'normal')); a.you = 1; a.mates = [{ no: 1, id: 2, name: '' }]; const who = i % 3 === 0 ? [1] : i % 3 === 1 ? [2] : a.people.slice(0, -1).map(p => p.id), hp = {}; E.endDay(a); for (const p of a.people) hp[p.id] = who.includes(p.id) ? 0 : 80;
    E.startDay(a, night(a, { kills: 100, yourKills: 30, mates: [{ no: 1, name: '', kills: 25 }], guardKills: 40, hp, dead: who.map(id => ({ id, how: 'fell' })) }));
    assert.notEqual(a.you, a.mates[0].id); for (const [k, id] of [['you', a.you], ['the friend', a.mates[0].id]]) assert(a.people.some(p => p.id === id), 'nobody left for ' + k);
    if (i % 3 === 0) assert.equal(a.people.find(p => p.id === 2).kills, 25); if (i % 3 === 1) assert.equal(a.people.find(p => p.id === 1).kills, 30);
  }
  // Names that every object has are no places, recipes or jobs
  s = E.newGame(4, 'normal');
  for (const x of ['toString', 'constructor', '__proto__', '', undefined]) { no(E.canCraft(s, x)); no(E.craft(s, x)); no(E.forecast(s, x, [1])); no(E.sendTrip(s, x, [1])); no(E.setTask(s, 1, x)); }
  assert.equal(E.save(s), E.save(E.newGame(4, 'normal')), 'a refused call changed the game');
  // The last possible minute, with the crumbs that adding up small steps leaves behind
  for (const [place, d] of Object.entries(PLACES)) for (const e of [-1e-12, 0, 1e-12, 9e-10]) { const g = E.newGame(1, 'normal'); g.hour = 21 - d.hours + e; assert.equal(E.sendTrip(g, place, [1]), null); assert(g.trips[0].back <= 21 && E.load(E.save(g)), 'a late trip breaks the save'); }
  // Starting the night early: whoever came in the skipped hours is still there in the morning, whoever waited before is not
  { let came = 0; for (let i = 0; i < 100; i++) { const g = quiet(E.newGame(i, 'normal')); g.visitors.push(E.ecoPerson(g)); const old = g.visitors[0].id; E.sendTrip(g, 'school', [1, 2]); const n = E.endDay(g).filter(e => e.kind === 'visitor').length; came += n; assert.equal(g.visitors.length, n); assert(!g.visitors.some(p => p.id === old)); } assert(came > 40); }
  // Sending somebody away costs mood only if there was a bed
  for (const [free, cost] of [[true, 2], [false, 0]]) for (const wait of [false, true]) {
    const g = quiet(E.newGame(3, free ? 'normal' : 'easy')); g.hour = 18.9; const p = E.ecoPerson(g); g.visitors.push(p); g.people.forEach(q => q.trait = 'plain');
    if (wait) E.endDay(g); else assert.equal(E.answerVisitor(g, p.id, false), null);
    assert(g.people.every(q => q.mood === 65 - cost), 'mood after sending somebody away');
  }
  // Nobody leaves without having been low the day before, and you are told who you are now
  for (let i = 0; i < 100; i++) {
    const g = quiet(E.newGame(i, 'normal')); g.stock.food = 0; for (const p of g.people) p.mood = 35; E.endDay(g);
    const r1 = E.startDay(g, night(g, { dead: [{ id: 1, how: 'killed at the gate' }, { id: 2, how: 'killed at the gate' }], wallsLost: 3 }));
    assert.equal(r1.left.length, 0); assert(r1.lines.some(l => l === 'You carry on as ' + g.people.find(p => p.id === g.you).name + '.')); assert(r1.lines.some(l => /thinking about leaving/.test(l)));
  }
  // Same for somebody who dies on a trip while you are them
  { let died = 0; for (let i = 0; i < 200; i++) { const g = quiet(E.newGame(i, 'normal')); g.people[0].hp = 40; g.people[1].hp = 40; E.sendTrip(g, 'army', [1, 2]); const ev = events(E.tickDay(g, 12)); check(g); if (g.fallen.some(f => f.name === ev.find(e => e.kind === 'lost')?.text.split(' ')[0]) && g.you !== 1) { died++; assert(ev.some(e => e.text.startsWith('You carry on as '))); } } assert(died > 20); }
  // Same seed, same game
  assert.equal(E.save(E.newGame(77, 'hard')), E.save(E.newGame(77, 'hard')));
  // people are called what the list says, and a save in which somebody still has the name of the player is put right
  assert(NAMES.length >= 100 && new Set(NAMES).size === NAMES.length && NAMES.every(n => /^[A-Z][a-z]{1,6}$/.test(n)), 'the list of names');
  for (let i = 0; i < 60; i++) { const g = E.newGame(i, DIFFS[i % 3]); assert(g.people.every(p => NAMES.includes(p.name))); const own = g.people.map(p => p.name); g.people[0].name = 'player_one 7'; const text = E.save(g), l = E.load(text); check(l); assert(NAMES.includes(l.people[0].name) && !own.slice(1).includes(l.people[0].name)); assert.deepEqual(l.people.slice(1).map(p => p.name), own.slice(1)); assert.equal(E.save(l), E.save(E.load(text))); assert.equal(E.save(E.load(E.save(l))), E.save(l)); }
}

// ---- Thousands of senseless calls in a senseless order ----
function fuzz(games) {
  for (let i = 0; i < games; i++) {
    let s = i % 2 ? E.newGame(SEED * 31 + i, DIFFS[i % 3]) : withBase(SEED * 31 + i, DIFFS[i % 3]); const r = makeRng(SEED * 97 + i), any = l => l[Math.floor(r() * l.length)], n = k => Math.floor(r() * k); s.gate = r() < 0.5; played++;
    const person = () => r() < 0.9 && s.people.length ? any(s.people).id : n(1100);
    for (let j = 0; j < 250; j++) {
      const before = E.save(s), refused = x => { if (typeof x === 'string') { why(x); assert.equal(E.save(s), before, 'refused, but something changed: ' + x); } };
      switch (n(14)) {
        case 0: refused(E.setTask(s, person(), any(['auto', 'auto', 'rest', 'farm', 'craft', 'repair', 'scout', 'trip', 'x']))); break;
        case 1: { const ids = Array.from({ length: n(6) }, person), place = any(PLACE_ORDER), f = E.forecast(s, place, ids), t = E.sendTrip(s, place, ids); assert.equal(typeof f === 'string' ? f : null, t); refused(t); break; }
        case 2: refused(E.improve(s, s.structs.length ? any(s.structs).id : 5)); break;
        case 3: refused(E.craft(s, any(RECIPE_ORDER))); break;
        case 4: E.cancelCraft(s, n(5) - 1); break;
        case 5: if (s.visitors.length) refused(E.answerVisitor(s, any(s.visitors).id, r() < 0.7)); break;
        case 6: build(s, any(BUILD_ORDER)); break;
        case 7: if (s.structs.length) { const b = any(s.structs); if (b.kind === 'hq' || r() < 0.4) b.hp = Math.max(1, b.hp * r()); else if (r() < 0.5) fall(s, b); else takeDown(s, b); } break;
        case 8: case 9: events(E.tickDay(s, any([0.001, 0.1, 0.7, 3, 40]))); break;
        case 10: { const l = E.load(before); assert(l, 'own save refused'); assert.equal(E.save(l), before); s = l; break; }
        case 11: if (r() < 0.25) { if (s.phase === 'day') events(E.endDay(s)); if (r() < 0.7) { const rep = E.startDay(s, roughNight(s, r, 1)); for (const l of rep.lines) assert(sentence(l), l); } } else for (const p of s.people) if (r() < 0.1) p.hp = 1 + n(p.maxHp); break;
        case 12: E.setScouts(s, { auto: r() < 0.8, limit: 1 + n(5), want: any(['need', ...RES]) }); E.setArm(s, { auto: r() < 0.5, want: { shell: n(9), light: n(9), heavy: n(9) } }); s.gate = r() < 0.5; break;
        case 13: if (s.lost?.length && r() < 0.2) E.forget(s, any(s.lost).id); break;
      }
      check(s); why(E.scoutsWhy(s));
      if (s.phase === 'day' && s.people.length > 1) for (const place of PLACE_ORDER) { const f = E.forecast(s, place, [s.people[0].id]); if (typeof f !== 'string') assert(f.lost >= 0 && f.lost <= f.hurt && f.hurt < 1 && f.back > s.hour && f.back <= 21); }
    }
  }
}

// ---- Nobody farms, nobody travels: when does it hurt? ----
function idle() {
  const rows = [];
  for (const diff of DIFFS) {
    const hungry = [], gone = [];
    for (let i = 0; i < 100; i++) {
      const s = quiet(E.newGame(i + 1, diff)); let h = 0, g = 0;
      for (let d = 1; d <= 15; d++) {
        E.tickDay(s, 12); E.endDay(s);
        const r = E.startDay(s, night(s, { wallsLost: 1 })); check(s);
        if (r.hungry && !h) h = s.day; if (r.left.length && !g) g = s.day;
      }
      hungry.push(h); gone.push(g || 16);
    }
    assert(hungry.every(h => h >= 4 && h <= 6), diff + ' hungry on day ' + hungry);
    rows.push({ game: diff, 'first hungry morning, day': avg(hungry).toFixed(1), 'first person leaves, day': avg(gone).toFixed(1) });
  }
  console.log('\nNobody farms or travels'); console.table(rows);
}

// ---- What the forecast promises is what happens ----
function forecastIsTrue() {
  const rows = [];
  for (const [place, hour, hp, n] of [['store', 8, 100, 2], ['garage', 8, 100, 2], ['police', 8, 100, 2], ['hospital', 8, 100, 3], ['army', 8, 100, 2], ['army', 8, 45, 2], ['army', 14, 45, 1], ['hillfarm', 14, 100, 1]]) {
    const N = 6000; let hurt = 0, lost = 0, stranger = 0, loot = 0, f = null;
    const base = quiet(E.newGame(21, 'normal'));
    base.people.forEach((p, i) => { p.role = 'none'; p.trait = 'plain'; p.maxHp = 100; p.hp = i < n ? hp : 100; });
    base.hour = hour; const text = E.save(base), ids = base.people.slice(0, n).map(p => p.id);
    for (let i = 0; i < N; i++) {
      const s = E.load(text); s.seed = (i * 2654435761) >>> 0;
      f = E.forecast(s, place, ids); const stock = { ...s.stock };
      assert.equal(E.sendTrip(s, place, ids), null);
      // Only this trip: jump to its end, so no other strangers come by
      s.hour = Math.min(s.trips[0].back, 19) - 1e-6; s.phase = 'day';
      const ev = f.back > 19 ? E.endDay(s) : E.tickDay(s, 2e-6);
      if (ev.some(e => e.kind === 'lost' || e.kind === 'bad' && / hurt\.$/.test(e.text))) hurt++;
      if (ev.some(e => e.kind === 'lost')) lost++;
      if (s.visitors.some(v => ev.some(e => e.kind === 'visitor' && e.people[0] === v.id && e.text.includes('team')))) stranger++;
      for (const r of RES) loot += s.stock[r] - stock[r];
    }
    const want = Object.values(f.loot).reduce((x, y) => x + y, 0);
    for (const [k, got, exp] of [['hurt', hurt / N, f.hurt], ['lost', lost / N, f.lost], ['stranger', stranger / N, f.stranger]]) assert(Math.abs(got - exp) < 0.025, place + ' ' + k + ' ' + got + ' but forecast ' + exp);
    assert(Math.abs(loot / N - want) < 1.2, place + ' loot ' + loot / N + ' but forecast ' + want);
    rows.push({ trip: place + ' ' + n + 'p, health ' + hp + ', ' + hour + ':00', back: f.back, hurt: pct(f.hurt), 'really hurt': pct(hurt / N), lost: pct(f.lost), 'really lost': pct(lost / N), stranger: pct(f.stranger), 'really came': pct(stranger / N), loot: want, 'really brought': (loot / N).toFixed(1) });
  }
  console.log('\nForecast against 6000 real trips each'); console.table(rows);
}

// ---- Simple players ----
// Everybody works by themselves, the scouts go by themselves. A player only builds, improves, crafts, opens the gate and says how far the scouts may go.
const PLAYERS = {
  'hands off': { hands: 0, limit: 2, wish: ['ring'] },   // closes the wall on the first day and never touches anything again
  ordinary: { hands: 1, limit: 2, more: 4, wish: ['ring', 'shop', 'bunk', 'turret', 'up armoury', 'farm', 'gen', 'turret', 'up bunk', 'clinic', 'turret', 'up armoury', 'tower', 'bunk', 'turret', 'mast', 'gen', 'lamp', 'turret', 'up turret', 'up farm'] },
  greedy: { hands: 1, limit: 5, more: 5, team: 4, wish: ['ring', 'shop', 'turret', 'gen', 'turret', 'bunk', 'turret', 'up armoury', 'up turret', 'bunk', 'turret', 'gen', 'turret', 'up turret'] },
};
const SHOPPING = ['smg', 'arms1', 'vest', 'mags', 'barrel', 'arms2', 'rifle', 'arms3', 'stock'];
function plan(s, bot, mem) {
  s.gate = !!bot.hands && !bot.shut;
  if (E.setScouts && mem.limit === undefined) mem.limit = bot.limit;
  if (mem.limit < (bot.more ?? 0) && s.log.some(l => l.day === s.day && l.text.endsWith('Let the scouts go further out.')) && mem.told !== s.day) { mem.told = s.day; mem.limit++; }
  E.setScouts(s, { auto: !bot.home, limit: mem.limit, want: 'need' });
  if (bot.team) for (const p of s.people) if (p.task !== 'scout' && p.id !== s.you && s.people.filter(q => q.task === 'scout').length < Math.min(bot.team, s.people.length - 2)) E.setTask(s, p.id, 'scout');
  while (mem.wish.length) {
    const w = mem.wish[0], keep = 2 * (s.lost ?? []).length;
    if (w === 'ring') { for (let i = 0; i < 13; i++) build(s, 'wall'); }
    else if (w.startsWith('up ')) { const q = s.structs.filter(b => b.kind === w.slice(3)).sort((a, b) => (a.lvl ?? 1) - (b.lvl ?? 1))[0]; if (q && E.improveCost(q) && why(E.improve(s, q.id)) !== null) break; }
    else if (s.stock.wood < (STRUCTS[w].cost.wood ?? 0) + keep || !build(s, w)) break;
    mem.wish.shift();
  }
  if (bot.hands && E.built(s, 'shop')) for (const k of SHOPPING) if (s.queue.length < 3 && !s.queue.some(q => q.recipe === k) && why(E.canCraft(s, k)) === null) assert.equal(E.craft(s, k), null);
}
// What nights do to a post, by and large as the robot player lives through them
function roughNight(s, rnd, crowd) {
  const hp = Object.fromEntries(s.people.map(p => [p.id, p.hp])), dead = [], kills = Math.round((160 + 52 * (s.day - 1) + 7.5 * (s.day - 1) ** 2) * crowd * (0.85 + 0.3 * rnd())), hurt = Math.floor(rnd() * 3);
  for (let i = 0; i < hurt && s.people.length; i++) {
    const p = s.people[Math.floor(rnd() * s.people.length)];
    hp[p.id] -= Math.round((15 + 35 * rnd()) * Math.sqrt(crowd));
    if (hp[p.id] <= 0 && !dead.some(d => d.id === p.id)) dead.push({ id: p.id, how: 'killed at the wall' });
  }
  const gone = s.structs.filter(b => b.kind !== 'hq' && rnd() < 0.009 * s.day * crowd * (['wall', 'steel', 'gate'].includes(b.kind) ? 1 : 0.4)); for (const b of gone) fall(s, b);
  for (const b of s.structs) if (rnd() < 0.15) b.hp = Math.max(1, b.hp * (0.4 + 0.6 * rnd()));
  const yourKills = Math.round(kills * 0.4), strangers = rnd() < 0.4 ? [E.ecoPerson(s)] : [];
  return night(s, { kills, yourKills, guardKills: kills - yourKills, peak: 60, wallsLost: gone.length, dead, hp, strangers });
}
const price = c => Object.entries(c).reduce((n, [r, x]) => n + { wood: 1, scrap: 1.4, food: 1.6, chem: 2, parts: 4 }[r] * x, 0);
const worth = s => Math.round(s.structs.reduce((n, b) => n + price(E.refund(b)), 0) + [...s.weapons.slice(2), ...s.upgrades, ...['arms1', 'arms2', 'arms3'].slice(0, s.arms)].reduce((n, r) => n + price(RECIPES[r].cost), 0));   // what the post has become, counted in what it cost
function playGame(bot, diff, seed) {
  const s = withBase(seed, diff), rnd = makeRng(seed * 7 + 3), crowd = START[diff].crowd, m = { wish: [...bot.wish], days: [], hungry: 0, tripDead: 0, nightDead: 0, left: 0, trips: 0, end: 0 }; played++;
  for (let day = 1; day <= 10; day++) {
    const step = [0.25, 0.5, 1][seed % 3], seen = new Set();
    while (s.hour < 19) {
      plan(s, bot, m); check(s);
      const before = s.people.length + s.visitors.length, fell = s.fallen.length, ev = events(E.tickDay(s, step)), came = ev.filter(e => /came to the gate|at the gate|came back with the team/.test(e.text)).length;
      assert.equal(s.people.length + s.visitors.length, before + came - (s.fallen.length - fell), 'somebody vanished');
      for (const t of s.trips) if (!seen.has(t.id)) { seen.add(t.id); m.trips++; }
      check(s);
    }
    const fell = s.fallen.length, had = s.people.length; events(E.endDay(s));
    assert(s.people.length === had - (s.fallen.length - fell) && s.trips.length === 0 && s.people.every(p => p.job === 'rest') && s.phase === 'night'); check(s);
    m.tripDead = s.fallen.length - m.nightDead;
    m.days.push({ ...s.stock, people: s.people.length, mood: avg(s.people, p => p.mood), worth: worth(s), lying: s.lost?.length ?? 0, shell: s.ammo.shell, light: s.ammo.light, heavy: s.ammo.heavy, lines: s.log.filter(l => l.day === day && l.hour > 7 && l.hour < 19).length, fit: s.people.filter(p => p.hp >= HURT_LIMIT).length, limit: s.scouts.limit });
    const n = roughNight(s, rnd, crowd), were = s.people.length, r = E.startDay(s, n);
    for (const l of r.lines) { assert(sentence(l), l); texts.add(l); }
    m.nightDead += n.dead.length; m.left += r.left.length; if (r.hungry) m.hungry++;
    assert.equal(s.people.length, were - n.dead.length - r.left.length, 'somebody vanished in the night'); assert.equal(s.day, day + 1); assert.equal(s.hour, 7); check(s);
    for (const a in s.ammo) s.ammo[a] = Math.floor(s.ammo[a] * (0.1 + 0.4 * rnd()));   // most of it is fired
    if (s.people.length < 2) { m.end = day; break; }
  }
  return m;
}

// ---- Does a choice change anything? The ordinary player with one habit changed ----
function habits() {
  const base = PLAYERS.ordinary, without = (...k) => base.wish.filter(w => !k.some(q => w === q || w === 'up ' + q));
  const HABITS = { 'as it is': {}, 'the gate stays shut': { shut: true }, 'no bunkhouse': { wish: without('bunk') }, 'never further out': { more: 0 }, 'scouts stay at home': { home: true }, 'four scouts': { team: 4 }, 'improves nothing': { wish: base.wish.filter(w => !w.startsWith('up ')) }, 'one garden only': { wish: without('farm') }, 'mast first': { wish: ['ring', 'mast', ...without('ring', 'mast')] }, 'hands off': PLAYERS['hands off'] };
  const rows = [], N = Math.max(30, Math.round(GAMES / 2)), is = {};
  for (const [habit, change] of Object.entries(HABITS)) {
    const games = []; for (let i = 0; i < N; i++) games.push(playGame({ ...base, ...change }, 'normal', SEED * 5000 + i));
    const at = (d, f) => avg(games.filter(g => g.days[d - 1]), g => f(g.days[d - 1]));
    is[habit] = { worth: at(10, x => x.worth), fit: at(10, x => x.fit), hungry: avg(games, g => g.hungry), light: at(10, x => x.light) };
    rows.push({ habit, 'worth d3': Math.round(at(3, x => x.worth)), 'worth d5': Math.round(at(5, x => x.worth)), 'worth d10': Math.round(at(10, x => x.worth)), 'fit d3': at(3, x => x.fit).toFixed(1), 'fit d10': at(10, x => x.fit).toFixed(1), 'mood d5': Math.round(at(5, x => x.mood)), 'mood d10': Math.round(at(10, x => x.mood)), 'wood d5': Math.round(at(5, x => x.wood)), 'wood d10': Math.round(at(10, x => x.wood)), 'food d10': Math.round(at(10, x => x.food)), 'lying d10': at(10, x => x.lying).toFixed(1), 'light d10': Math.round(at(10, x => x.light)), 'hungry days': avg(games, g => g.hungry).toFixed(2), left: avg(games, g => g.left).toFixed(2), trips: avg(games, g => g.trips).toFixed(1), 'trip deaths': avg(games, g => g.tripDead).toFixed(2) });
  }
  console.log('\nThe ordinary player on normal with one habit changed, ' + N + ' games per row (worth = what buildings, guns and upgrades cost)'); console.table(rows);
  const b = is['as it is'];   // these have to stay real choices
  assert(is['the gate stays shut'].fit < b.fit * 0.8 && is['no bunkhouse'].fit < b.fit * 0.8, 'people do not matter');
  assert(is['never further out'].worth < b.worth * 0.95, 'how far the scouts go does not matter'); assert(is['scouts stay at home'].worth < b.worth * 0.75, 'the scouts do not matter');
  assert(is['four scouts'].worth > b.worth, 'the size of the team does not matter'); assert(is['improves nothing'].light < b.light * 0.8, 'the armoury does not matter'); assert(is['hands off'].worth < b.worth * 0.6, 'playing does not matter');
}
// An ordinary day holds the mood, work until dark costs a little
function moods() {
  const run = (busy, diff) => { const out = []; for (let i = 0; i < 40; i++) { const s = withBase(i, diff); for (const p of s.people) p.trait = 'plain'; const m0 = avg(s.people, p => p.mood); for (let d = 0; d < 8; d++) { if (busy) { E.setScouts(s, { auto: false, limit: 1, want: 'need' }); for (const p of s.people) p.task = 'repair'; for (const b of s.structs) b.hp = 9; } else for (const b of s.structs.filter(q => q.kind === 'wall').slice(0, 2)) fall(s, b); E.endDay(s); s.stock.food = 3 * E.eatPerDay(s); s.stock.wood += 4; E.startDay(s, night(s, { wallsLost: 2 })); } out.push(avg(s.people, p => p.mood) - m0); } return avg(out); };
  const row = DIFFS.map(d => ({ game: d, 'mood after 8 ordinary days': run(false, d).toFixed(1), 'after 8 days of work until dark': run(true, d).toFixed(1) })); console.log('\nHow the mood changes when nobody dies'); console.table(row);
  for (const r of row) { assert(Math.abs(r['mood after 8 ordinary days']) <= 16, 'an ordinary day does not hold the mood'); assert(r['after 8 days of work until dark'] < -8 && r['after 8 days of work until dark'] > -25, 'work until dark costs too much or nothing'); }
}

const T0 = Date.now(), step = (name, f, ...a) => { if (!name.includes(ONLY)) return; const t = Date.now(); f(...a); console.log('ok  ' + name + '  (' + ((Date.now() - t) / 1000).toFixed(1) + ' s)'); };
step('odd calls, bad saves, small promises', oddCalls);
step('who does what: the trade first, then others, then rest', whoDoesWhat);
step('the scout team goes by itself, together, by day, within the limit', scouts);
step('nothing comes out of nothing, taking down gives back what was paid', nothingFromNothing);
step('what fell comes back once, walls for half, walls first, on free ground', fallenPieces);
step('the armoury makes what it promised', armoury);
step('any size of step and any moment of saving give the same future', anyStep);
step('old saves', oldSaves);
step('the radio', radio);
step('300 senseless games of 250 calls', fuzz, 300);
step('an ordinary day holds the mood', moods); step('without farms and trips hunger comes on day 4 to 6', idle); step('the forecast is true', forecastIsTrue); step('habits make a difference', habits);
const summary = [], stock = [];
if (!ONLY) for (const diff of DIFFS) for (const bot of Object.keys(PLAYERS)) {
  const games = []; for (let i = 0; i < GAMES; i++) games.push(playGame(PLAYERS[bot], diff, SEED * 1000 + i));
  const at = d => games.filter(g => g.days[d - 1]).map(g => g.days[d - 1]), all = games.flatMap(g => g.days);
  summary.push({ game: diff + ' ' + bot, 'people d1/3/5/10': [1, 3, 5, 10].map(d => at(d).length ? avg(at(d), x => x.people).toFixed(1) : '-').join(' '), 'mood d1/5/10': [1, 5, 10].map(d => at(d).length ? Math.round(avg(at(d), x => x.mood)) : '-').join(' '), 'hungry days': avg(games, g => g.hungry).toFixed(2), left: avg(games, g => g.left).toFixed(2), 'trip deaths': avg(games, g => g.tripDead).toFixed(2), 'night deaths': avg(games, g => g.nightDead).toFixed(2), trips: avg(games, g => g.trips).toFixed(1), 'ended early': pct(games.filter(g => g.end).length / games.length), 'radio lines a day': avg(all, x => x.lines).toFixed(1), 'at most': Math.max(...all.map(x => x.lines)) });
  for (const d of [1, 3, 5, 8, 10]) { const l = at(d); if (l.length) stock.push({ game: diff + ' ' + bot + ', day ' + d, ...Object.fromEntries([...RES, 'worth', 'lying', 'shell', 'light', 'heavy', 'limit', 'lines'].map(k => [k, Number(avg(l, x => x[k]).toFixed(1))])) }); }
}
if (!ONLY) { console.log('\nWhole games of 10 days, ' + GAMES + ' per row'); console.table(summary); console.log('\nAt dusk: stock, what the post is worth, fallen pieces still lying, ammunition'); console.table(stock); }
if (!ONLY) console.log('\nReasons players can see:'); if (!ONLY) for (const r of [...new Set([...reasons].map(r => r.replace(/\d+/g, 'N').replace(/^(?!Nobody|Nothing|There|Work)[A-Z][a-z]+( N)? is /, 'NAME is ')))].sort()) console.log('  ' + r);
if (process.argv.includes('--texts')) { console.log('\nMessages:'); const any = new RegExp('(' + NAMES.join('|') + ')( [0-9]+)?(?![a-z])', 'g'); for (const t of [...new Set([...texts].map(t => t.replace(any, 'NAME').replace(/NAME(, NAME)* and NAME/, 'NAMES').replace(/[0-9]+/g, 'N')))].sort()) console.log('  ' + t); }
// old things that only stand around the post: each of them once, by day, a little wood or scrap. They stay gone in the saved game, and nobody who builds the world forgets them
if (!ONLY || ONLY === 'deco') {
  const { DECO } = await import('../src/data.ts'), s = withBase(SEED * 7), was = { ...s.stock }, all = { wood: 0, scrap: 0 }; assert.equal(new Set(DECO.map(d => d.key)).size, DECO.length, 'one key for two things'); assert.equal(typeof why(E.clearDeco(s, 'moon')), 'string');
  for (const d of DECO) {
    const n = Object.values(d.gives).reduce((a, b) => a + b, 0), list = s.cleared, r = E.clearDeco(s, d.key); assert(d.on ? !n : n >= 1 && n <= 2, d.key + ' gives ' + n); if (d.on) { assert.equal(typeof why(r), 'string'); continue; }
    assert.equal(r, null, d.key); assert.notEqual(s.cleared, list, 'the list has to be a new one, or friends never hear of it'); assert.equal(typeof why(E.clearDeco(s, d.key)), 'string', d.key + ' can be taken down twice'); for (const k in d.gives) all[k] += d.gives[k];
  }
  assert.deepEqual(s.stock, { ...was, wood: was.wood + all.wood, scrap: was.scrap + all.scrap }); assert(all.wood + all.scrap < 20, 'more than a first day of scouting'); assert.deepEqual(E.load(E.save(s)).cleared, s.cleared);
  const o = JSON.parse(E.save(s)); o.cleared = ['crates', 'gold', 7, null]; assert.deepEqual(E.load(JSON.stringify(o)).cleared, ['crates']); o.cleared = 'crates'; assert(E.load(JSON.stringify(o))); delete o.cleared; assert(E.load(JSON.stringify(o)), 'a game from before does not load');
  const n = withBase(3); n.phase = 'night'; assert.equal(typeof why(E.clearDeco(n, 'crates')), 'string', 'by night too');
  const src = new URL('../src/', import.meta.url); for (const f of readdirSync(src)) if (f.endsWith('.ts')) assert(!/\.sync\((\w+\.)?\w+\.structs\)/.test(readFileSync(new URL(f, src), 'utf8')), f + ' tells the world what stands, but not what was taken down: sync(s.structs, s.cleared)');
  // what a card says about a trip and a place is what comes back, more or less
  const g = withBase(11); for (const k of PLACE_ORDER) { const b = E.placeBrings(g, k, 2); assert(Object.values(b.loot).concat(Object.values(b.ammo)).every(x => Number.isInteger(x) && x >= 0), 'odd numbers for ' + k); assert(Object.values(b.loot).some(x => x > 0), 'nothing at ' + k); } assert(E.gardenFood(g) > 0);
}
// what a person holds: never more than one thing, and nothing at all with empty hands, also right after the start
{ const { makePuppet, hold } = await import('../src/puppet.ts'), props = ['gun', 'hammer', 'spade', 'sack', 'shotgun', 'smg', 'pistol', 'molotov', 'clock', 'medkit'], bones = ['hips', ...props], clip = { row: 0, n: 2, dur: 1, loop: true }, p = makePuppet({ chars: { person_a: { looks: [0, 1], clips: { idle: clip }, bones } } }, { charId: { person_a: 0 } }, 0), seen = () => bones.filter((b, i) => i && !(p.hide >> i & 1)).join();
  assert.equal(seen(), '', 'a new person holds nothing'); hold(p, null); assert.equal(seen(), '', 'empty hands stay empty'); for (const h of [...props.slice(1), 'rifle', null, 'sack', null]) { hold(p, h); assert.equal(seen(), h === 'rifle' ? 'gun' : h ?? '', 'only one thing in the hands'); } }
console.log('\nAll rules held in ' + played + ' games, ' + checks + ' checks, ' + Math.round((Date.now() - T0) / 1000) + ' s.');
