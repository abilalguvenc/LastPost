// Plays many whole games with simple bots and checks the rules of the day.
// node tools/test-economy.mjs [games per bot and difficulty, default 120] [seed, default 1]
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { readFileSync } from 'node:fs';

// Older Node 22 cannot read .ts files by itself: then strip the types on the way in.
if (!process.features.typescript && nodeModule.registerHooks) nodeModule.registerHooks({
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: nodeModule.stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')) };
  },
});
const E = await import('../src/economy.ts');
const { BUILD_ORDER, HURT_LIMIT, PLACES, PLACE_ORDER, RECIPES, RECIPE_ORDER, START, STRUCTS } = await import('../src/data.ts');
const { makeRng } = await import('../src/math.ts');

const GAMES = Number(process.argv[2] ?? 120), SEED = Number(process.argv[3] ?? 1);
const RES = ['wood', 'scrap', 'food', 'chem', 'parts'], DIFFS = ['easy', 'normal', 'hard'];
let reasons = new Set(), texts = new Set(), checks = 0;

// ---- Rules that must hold at every moment ----
const sentence = t => typeof t === 'string' && /^[A-Z0-9].*\.$/.test(t) && !/undefined|NaN|null|\[object|  /.test(t) && t.length < 200;
const why = r => { if (r !== null && typeof r === 'string') { assert(sentence(r), 'not a sentence: ' + r); reasons.add(r); } return r; };
function check(s, torn = false) {   // torn = a garden may just have been torn down, its people stop at the next step of the clock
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
  if (!torn) assert(s.people.filter(p => p.job === 'farm').length <= E.built(s, 'farm') * 2);
  for (const l of s.log) texts.add(l.text);
}
// Nobody may vanish: people after = people before + let in - dead - left
const events = ev => { for (const e of ev) assert(sentence(e.text), 'not a sentence: ' + e.text); return ev; };

// ---- Building, as the world would do it ----
function build(s, kind) {
  if (!E.canPay(s, STRUCTS[kind].cost)) return false;
  E.pay(s, STRUCTS[kind].cost);
  s.structs.push({ id: s.nextId++, kind, x: 0, y: 0, rot: 0, hp: STRUCTS[kind].hp });
  s.total.built++;
  return true;
}

// ---- Bots ----
// risk = the largest chance of a death they accept, hurt = same for wounds, rest and mood = below this somebody gets a day off
const BOTS = {
  careful: { careful: true, risk: 0, hurt: 0.14, rest: 75, mood: 45, foodDays: 3, gardens: 2, team: 2, repair: 1, wish: ['farm', 'wall6', 'shop', 'bunk', 'clinic', 'farm', 'gen', 'lamp', 'wall6', 'lamp', 'mast', 'tower', 'turret', 'wall6', 'bunk', 'turret'] },
  balanced: { risk: 0.07, hurt: 0.5, rest: 55, mood: 32, foodDays: 2, gardens: 1, team: 2, repair: 1, wish: ['farm', 'shop', 'wall6', 'gen', 'lamp', 'turret', 'bunk', 'lamp', 'wall6', 'clinic', 'mast', 'tower', 'turret', 'wall6', 'gen', 'turret'] },
  reckless: { reckless: true, risk: 1, hurt: 1, rest: 36, mood: 0, foodDays: 1, gardens: 0, team: 2, repair: 0, wish: ['shop', 'gen', 'turret', 'turret', 'wall6', 'lamp', 'tower', 'turret', 'bunk', 'mast', 'wall6', 'gen', 'turret'] },
};
const SHOPPING = ['smg', 'arms1', 'mags', 'barrel', 'arms2', 'rifle', 'vest', 'arms3', 'stock'];

function plan(s, bot, mem, rnd) {
  // Strangers
  if (!bot.closed) for (const v of [...s.visitors]) if (s.people.length < E.beds(s) && (s.stock.food >= E.eatPerDay(s) || bot.reckless)) why(E.answerVisitor(s, v.id, true));
  // Build down the wish list, but keep a few things for ammunition
  while (mem.wish.length) {
    const w = mem.wish[0];
    if (w === 'wall6') { if (s.stock.wood < 12) break; for (let i = 0; i < 6; i++) build(s, 'wall'); }
    else if (!build(s, w)) break;
    mem.wish.shift();
  }
  // Craft
  const want = [];
  const low = s.ammo.shell < 40 ? 'shell' : s.weapons.includes('smg') && s.ammo.light < 150 ? 'light' : s.weapons.includes('rifle') && s.ammo.heavy < 90 ? 'heavy' : null;
  if (low) want.push(low);
  if (s.medkit < 1) want.push('medkit');
  if (s.molotov < 2) want.push('molotov');
  if (E.built(s, 'shop')) want.push(...SHOPPING);
  if (s.queue.length < 2) for (const r of want) if (s.queue.length < 2 && !s.queue.some(q => q.recipe === r) && why(E.canCraft(s, r)) === null) assert.equal(E.craft(s, r), null);
  // Food first, then trips, then the rest
  const home = () => s.people.filter(p => p.job !== 'trip');
  for (const p of home()) if (p.hp < bot.rest || p.mood < bot.mood) why(E.setJob(s, p.id, 'rest'));
  const fit = () => home().filter(p => p.hp >= bot.rest && p.mood >= bot.mood);
  const farmers = E.built(s, 'farm') ? Math.min(bot.gardens * 2, E.built(s, 'farm') * 2, s.stock.food < E.eatPerDay(s) * bot.foodDays ? 2 * bot.gardens : bot.gardens) : 0;
  const order = fit().sort((a, b) => (b.role === 'farmer') - (a.role === 'farmer'));
  order.forEach((p, i) => { if (i < farmers) why(E.setJob(s, p.id, 'farm')); else if (p.job === 'farm') why(E.setJob(s, p.id, 'rest')); });
  // One trip at a time per three people at home
  const free = fit().filter(p => p.job !== 'farm').sort((a, b) => (b.role === 'scout') - (a.role === 'scout') || b.hp - a.hp);
  const team = free.slice(0, Math.min(bot.team, home().length - 1)).map(p => p.id);
  if (team.length && s.hour <= 16) {
    const need = { food: Math.max(0, E.eatPerDay(s) * (bot.foodDays + 1) - s.stock.food) * 1.5, wood: 40 - s.stock.wood, scrap: 45 - s.stock.scrap, chem: 14 - s.stock.chem, parts: 16 - s.stock.parts };
    let best = null, top = 0.6;
    for (const place of PLACE_ORDER) {
      const f = E.forecast(s, place, team);
      if (typeof f === 'string') { why(f); continue; }
      assert(f.back <= 21 && f.hurt >= f.lost && f.hurt <= 1 && f.lost >= 0);
      if (PLACES[place].danger === 1) assert.equal(f.lost, 0);
      if (f.lost > bot.risk || f.hurt > bot.hurt || (f.back > 19 && bot.careful)) continue;
      let v = 0;
      for (const r of RES) v += Math.min(f.loot[r] ?? 0, Math.max(0, need[r])) * { wood: 1, scrap: 1.4, food: 1.6, chem: 2, parts: 4 }[r];
      v += (f.ammo.light ?? 0) * 0.04 + (f.ammo.heavy ?? 0) * 0.05 + f.stranger * (s.people.length < E.beds(s) ? 8 : 0);
      v = v / PLACES[place].hours - (bot.reckless ? 0 : f.hurt * 2 + f.lost * 30);
      if (v > top) { top = v; best = place; }
    }
    if (best) { assert.equal(E.sendTrip(s, best, team), null); mem.trips++; }
  }
  for (const p of fit()) if (p.job !== 'farm') why(E.setJob(s, p.id, mem.damage > 0 && bot.repair && !(s.queue.length && s.people.some(q => q.job === 'craft')) ? 'repair' : s.queue.length ? 'craft' : mem.damage > 0 ? 'repair' : 'rest'));
}

function roughNight(s, rnd, crowd) {
  const hp = Object.fromEntries(s.people.map(p => [p.id, p.hp])), dead = [];
  const kills = Math.round((40 + 32 * s.day) * crowd * (0.85 + 0.3 * rnd()));
  const hurt = Math.floor(rnd() * 3);
  for (let i = 0; i < hurt && s.people.length; i++) {
    const p = s.people[Math.floor(rnd() * s.people.length)];
    hp[p.id] -= Math.round((15 + 35 * rnd()) * Math.sqrt(crowd));
    if (hp[p.id] <= 0 && !dead.some(d => d.id === p.id)) dead.push({ id: p.id, how: 'killed at the wall' });
  }
  const yourKills = Math.round(kills * 0.55), strangers = rnd() < 0.12 ? [E.ecoPerson(s)] : [];
  return { night: s.day, kills, yourKills, headshots: 0, shots: 0, hits: 0, guardKills: kills - yourKills, peak: 60, wallsLost: Math.floor(rnd() * 4), dead, hp, strangers, curve: [] };
}

// What the post has become, counted in what it cost: buildings, guns, upgrades. Not the stock.
const VALUE = { wood: 1, scrap: 1.4, food: 1.6, chem: 2, parts: 4 };
const price = c => Object.entries(c).reduce((n, [r, x]) => n + VALUE[r] * x, 0);
const worth = s => Math.round(s.structs.reduce((n, b) => n + price(STRUCTS[b.kind].cost), 0) + [...s.weapons.slice(2), ...s.upgrades, ...['arms1', 'arms2', 'arms3'].slice(0, s.arms)].reduce((n, r) => n + price(RECIPES[r].cost), 0));
function playGame(bot, diff, seed) {
  const s = E.newGame(seed, diff), rnd = makeRng(seed * 7 + 3), crowd = START[diff].crowd;
  const m = { wish: [...bot.wish], trips: 0, damage: 0, damageLeft: 0, hungry: 0, tripDead: 0, nightDead: 0, left: 0, days: [], end: 0, joined: 0 };
  build(s, 'wall'); s.structs.push({ id: s.nextId++, kind: 'hq', x: 0, y: 0, rot: 0, hp: 2600 });
  for (let day = 1; day <= 10; day++) {
    const step = [0.25, 0.5, 1][seed % 3];
    while (s.hour < 19) {
      plan(s, bot, m, rnd);
      check(s);
      if (seed % 40 === 0 && s.hour < 8) sameAfterLoad(s, rnd);
      m.damage = Math.max(0, m.damage - E.repairPerHour(s) * step);
      const before = s.people.length, fell = s.fallen.length;
      events(E.tickDay(s, step));
      assert.equal(s.people.length, before - (s.fallen.length - fell), 'somebody vanished');
      check(s);
    }
    const before = s.people.length, fell = s.fallen.length;
    events(E.endDay(s));
    assert.equal(s.people.length, before - (s.fallen.length - fell), 'somebody vanished at dusk');
    assert(s.trips.length === 0 && s.people.every(p => p.job === 'rest') && s.phase === 'night');
    m.tripDead = s.fallen.length - m.nightDead;
    check(s);
    m.damageLeft += m.damage;
    m.days.push({ ...s.stock, people: s.people.length, beds: E.beds(s), built: BUILD_ORDER.reduce((n, k) => n + E.built(s, k), 0), farm: E.built(s, 'farm'), shop: E.built(s, 'shop'), turret: E.built(s, 'turret'), bunk: E.built(s, 'bunk'), clinic: E.built(s, 'clinic'), guns: s.weapons.length - 2, up: s.upgrades.length, arms: s.arms, rifle: Number(s.weapons.includes('rifle')), shell: s.ammo.shell, fit: s.people.filter(p => p.hp >= HURT_LIMIT).length, mood: avg(s.people, p => p.mood), worth: worth(s) });
    const n = roughNight(s, rnd, crowd), had = s.people.length;
    m.damage = (300 + 150 * day) * crowd * (0.5 + rnd());
    const r = E.startDay(s, n);
    for (const l of r.lines) { assert(sentence(l), l); texts.add(l); }
    m.nightDead += n.dead.length; m.left += r.left.length; if (r.hungry) m.hungry++;
    assert.equal(s.people.length, had - n.dead.length - r.left.length, 'somebody vanished in the night');
    assert.equal(s.day, day + 1); assert.equal(s.hour, 7);
    check(s);
    if (s.people.length < 2) { m.end = day; break; }
  }
  m.people = s.people.length; m.trait = s;
  return m;
}
function sameAfterLoad(s, rnd) {
  const text = E.save(s), a = E.load(text), b = E.load(text);
  assert(a && b); assert.equal(E.save(a), text);
  const n = { night: s.day, kills: 90, yourKills: 40, headshots: 0, shots: 0, hits: 0, guardKills: 50, peak: 1, wallsLost: 0, dead: [], hp: {}, strangers: [], curve: [] };
  E.tickDay(a, 12); E.tickDay(b, 5);
  const c = E.load(E.save(b)); E.tickDay(c, 7);   // saved again in the middle, one big step against two
  const flat = g => { const o = JSON.parse(E.save(g)); delete o.eco; for (const q of o.queue) q.work = Math.round(q.work * 1e6); o.log = o.log.map(l => l.day + l.kind + l.text).sort(); return o; };
  assert.deepEqual(flat(a), flat(c));
  E.startDay(a, n); E.startDay(c, n);
  assert.deepEqual(flat(a), flat(c));
}

// ---- Odd calls ----
function oddCalls() {
  const night = (s, o = {}) => ({ night: s.day, kills: 0, yourKills: 0, headshots: 0, shots: 0, hits: 0, guardKills: 0, peak: 0, wallsLost: 0, dead: [], hp: {}, strangers: [], curve: [], ...o });
  const no = r => { assert(typeof r === 'string', 'should have been refused'); why(r); };
  let s = E.newGame(5, 'normal');
  assert.equal(new Set(s.people.map(p => p.role)).size, 4);
  assert.equal(s.you, s.people[0].id); assert.equal(s.nextId, 1000); assert.equal(s.structs.length, 0);
  assert.deepEqual([s.ammo.shell, s.ammo.light, s.ammo.heavy, s.molotov, s.clock, s.medkit], [40, 0, 0, 2, 1, 1]);
  const [a, b, c, d] = s.people.map(p => p.id);
  no(E.sendTrip(s, 'store', [])); no(E.sendTrip(s, 'store', [a, a])); no(E.sendTrip(s, 'store', [a, b, c, d])); no(E.sendTrip(s, 'store', [99])); no(E.sendTrip(s, 'store', [a, b, c, d, 5]));
  no(E.forecast(s, 'nowhere', [a])); no(E.setJob(s, a, 'farm')); no(E.setJob(s, a, 'trip')); no(E.setJob(s, 99, 'rest')); no(E.setJob(s, a, 'dance'));
  assert.equal(E.sendTrip(s, 'store', [a, b]), null);
  no(E.sendTrip(s, 'timber', [a])); no(E.sendTrip(s, 'store', [c])); no(E.sendTrip(s, 'timber', [c, d])); no(E.setJob(s, a, 'craft'));
  no(E.craft(s, 'rifle')); no(E.craft(s, 'arms2')); no(E.craft(s, 'bread'));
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
  no(E.craft(s, 'arms2'));
  E.setJob(s, c, 'craft'); E.setJob(s, d, 'craft');
  for (const x of [0, -1, NaN, undefined]) assert.deepEqual(E.tickDay(s, x), []);
  E.tickDay(s, 1e-12); E.tickDay(s, 1e9); assert.equal(s.hour, 19); check(s);
  assert(s.ammo.shell > 40);
  no(E.sendTrip(s, 'store', [a]));
  E.endDay(s); assert.deepEqual(E.endDay(s), []); assert.deepEqual(E.tickDay(s, 1), []);
  no(E.sendTrip(s, 'timber', [a])); no(E.setJob(s, a, 'rest'));
  // You die in the night, wild numbers from the night
  E.startDay(s, night(s, { dead: [{ id: s.you, how: 'killed at the gate' }, { id: 12345, how: '' }], hp: { [b]: NaN, [c]: -50, [d]: 9999 }, kills: 200, yourKills: 100, guardKills: 101 }));
  check(s); assert(s.you !== a && s.fallen.some(f => f.how === 'killed at the gate'));
  assert.equal(s.people.reduce((n, p) => n + p.kills, 0), 101);
  // Everybody wounded: they can only rest, and they do get up again
  for (const p of s.people) p.hp = 10;
  for (const p of s.people) { no(E.setJob(s, p.id, 'craft')); no(E.sendTrip(s, 'timber', [p.id])); }
  for (let i = 0; i < 3; i++) { E.tickDay(s, 12); E.endDay(s); E.startDay(s, night(s)); }
  assert(s.people.every(p => p.hp >= HURT_LIMIT), 'the wounded never recover');
  // Alone: may travel, always comes home, the gate stays shut meanwhile
  s = E.newGame(9, 'hard'); s.people = [s.people[0]];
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
  s = E.newGame(3, 'easy');
  const v = E.ecoPerson(s); s.visitors.push(v);
  no(E.answerVisitor(s, v.id, true)); no(E.answerVisitor(s, 777, true)); assert.equal(E.answerVisitor(s, v.id, false), null); no(E.answerVisitor(s, v.id, false));
  build(s, 'bunk'); const w = E.ecoPerson(s); s.visitors.push(w); assert.equal(E.answerVisitor(s, w.id, true), null); assert.equal(s.people.length, 6); assert.equal(E.beds(s), 9);
  s.visitors.push(E.ecoPerson(s)); E.endDay(s); assert.equal(s.visitors.length, 0);
  // The night hands over the same stranger twice, and one with a taken id
  const q = E.ecoPerson(s), t = { ...E.ecoPerson(s), id: 1 };
  E.startDay(s, night(s, { strangers: [q, q, t] })); assert.equal(s.visitors.length, 2); check(s);
  // Late in the day, and too late
  s = E.newGame(4, 'normal'); s.hour = 18; assert.equal(typeof E.forecast(s, 'store', [1]), 'object');
  const lateHurt = E.forecast(s, 'store', [1]).hurt; s.hour = 8; assert(lateHurt > E.forecast(s, 'store', [1]).hurt);
  s.hour = 18; E.sendTrip(s, 'store', [1]); E.tickDay(s, 12); assert.equal(s.trips.length, 1); assert(E.endDay(s).some(e => e.kind === 'back')); check(s);
  s = E.newGame(4, 'normal'); s.hour = 18.98; no(E.sendTrip(s, 'store', [1]));
  // A new night starts in the morning: teams that left still use the afternoon
  s = E.newGame(4, 'normal'); E.sendTrip(s, 'garage', [1, 2]); assert(E.endDay(s).some(e => e.kind === 'back')); assert.equal(s.hour, 19);
  // Bad saves
  const good = E.save(s);
  for (const text of ['', '{', 'null', '[]', '5', '"x"', '{}', '{"version":1}', good.slice(0, -5), good.replace('"version":1', '"version":2')]) assert.equal(E.load(text), null);
  for (const key of Object.keys(JSON.parse(good))) for (const bad of [undefined, null, -1, 'x', [null], { a: 1 }]) {
    const o = JSON.parse(good); o[key] = bad; const l = E.load(JSON.stringify(o));
    const mended = key === 'town' ? l && l.town === l.seed : ['molotov', 'clock', 'medkit'].includes(key) && bad === -1 && l && l[key] === 0;   // these two can be put right
    assert(l === null || key === 'eco' || mended, key + ' = ' + JSON.stringify(bad) + ' was accepted');
  }
  for (const f of [o => o.people[1].id = o.people[0].id, o => o.people[0].hp = 1e9, o => o.people[0].job = 'trip', o => o.you = 555, o => o.stock.food = -1, o => o.places.army = 2, o => o.people[0].role = 'toString'])
    { const o = JSON.parse(good); f(o); assert.equal(E.load(JSON.stringify(o)), null); }
  // Saves that can be repaired: an id counter that is too low, somebody with no health left
  { const o = JSON.parse(good); o.nextId = 2; o.people[0].hp = 0; const l = E.load(JSON.stringify(o)); assert(l && l.people.every(p => p.id < l.nextId && p.hp >= 1)); }
  for (const f of [o => o.weapons = [], o => { o.people[0].job = 'trip'; o.trips = [{ id: 5, place: 'store', people: [o.people[0].id], left: 7, back: 10 }]; }]) { const o = JSON.parse(good); f(o); assert.equal(E.load(JSON.stringify(o)), null); }
  for (const x of [undefined, null, 5, {}, '['.repeat(1e5), '{"__proto__":1}']) assert.equal(E.load(x), null);
  // The town keeps its number while the dice roll on, also in games from before it had one
  { const a = E.newGame(77, 'normal'), n = a.town; for (let i = 0; i < 30; i++) E.tickDay(a, 0.5); assert.equal(a.town, n); assert.notEqual(a.seed, n); const b = E.load(E.save(a)); assert.equal(b.town, n); const c = JSON.parse(E.save(a)); delete c.town; assert.equal(E.load(JSON.stringify(c)).town, a.seed); }
  // Two players: each one counts their own, and whoever dies gets somebody else than the other
  for (let i = 0; i < 60; i++) {
    const a = E.newGame(500 + i, 'normal'); a.you = 1; a.mate = 2; const who = i % 3 === 0 ? [1] : i % 3 === 1 ? [2] : a.people.slice(0, -1).map(p => p.id), hp = {}; E.endDay(a); for (const p of a.people) hp[p.id] = who.includes(p.id) ? 0 : 80;
    E.startDay(a, night(a, { kills: 100, yourKills: 30, mateKills: 25, guardKills: 40, hp, dead: who.map(id => ({ id, how: 'fell' })) }));
    assert.notEqual(a.you, a.mate); for (const k of ['you', 'mate']) assert(a.people.some(p => p.id === a[k]), 'nobody left for ' + k);
    if (i % 3 === 0) assert.equal(a.people.find(p => p.id === 2).kills, 25); if (i % 3 === 1) assert.equal(a.people.find(p => p.id === 1).kills, 30);
  }
  // Names that every object has are no places, recipes or jobs
  s = E.newGame(4, 'normal');
  for (const x of ['toString', 'constructor', '__proto__', '', undefined]) { no(E.canCraft(s, x)); no(E.craft(s, x)); no(E.forecast(s, x, [1])); no(E.sendTrip(s, x, [1])); no(E.setJob(s, 1, x)); }
  assert.equal(E.save(s), E.save(E.newGame(4, 'normal')), 'a refused call changed the game');
  // The last possible minute, with the crumbs that adding up small steps leaves behind
  for (const [place, d] of Object.entries(PLACES)) for (const e of [-1e-12, 0, 1e-12, 9e-10]) { const g = E.newGame(1, 'normal'); g.hour = 21 - d.hours + e; assert.equal(E.sendTrip(g, place, [1]), null); assert(g.trips[0].back <= 21 && E.load(E.save(g)), 'a late trip breaks the save'); }
  // The size of a time step changes nothing
  for (let i = 0; i < 30; i++) {
    const run = dt => { const g = E.newGame(i, 'normal'); g.day = 2; build(g, 'farm'); build(g, 'shop'); E.sendTrip(g, 'garage', [1, 2]); E.setJob(g, 3, 'farm'); E.setJob(g, 4, 'craft'); E.craft(g, 'shell'); let n = 0; while (g.hour < 19 && n++ < 1e5) E.tickDay(g, dt); check(g); return [g.seed, g.stock, g.ammo, g.visitors, g.people, g.log.map(l => l.text)]; };
    const whole = run(12); for (const dt of [1, 0.3, 0.1, 0.01, 1 / 60, 1 / 14 / 60]) assert.deepEqual(run(dt), whole, 'steps of ' + dt + ' give another day');
  }
  // Starting the night early: whoever came in the skipped hours is still there in the morning, whoever waited before is not
  { let came = 0; for (let i = 0; i < 100; i++) { const g = E.newGame(i, 'normal'); g.visitors.push(E.ecoPerson(g)); const old = g.visitors[0].id; E.sendTrip(g, 'school', [1, 2]); const n = E.endDay(g).filter(e => e.kind === 'visitor').length; came += n; assert.equal(g.visitors.length, n); assert(!g.visitors.some(p => p.id === old)); } assert(came > 40); }
  // Sending somebody away costs mood only if there was a bed
  for (const [free, cost] of [[true, 2], [false, 0]]) for (const wait of [false, true]) {
    const g = E.newGame(3, free ? 'normal' : 'easy'); g.hour = 18.9; const p = E.ecoPerson(g); g.visitors.push(p); g.people.forEach(q => q.trait = 'plain');
    if (wait) E.endDay(g); else assert.equal(E.answerVisitor(g, p.id, false), null);
    assert(g.people.every(q => q.mood === 65 - cost), 'mood after sending somebody away');
  }
  // Nobody leaves without having been low the day before, and you are told who you are now
  for (let i = 0; i < 100; i++) {
    const g = E.newGame(i, 'normal'); g.stock.food = 0; for (const p of g.people) p.mood = 40; E.endDay(g);
    const r1 = E.startDay(g, night(g, { dead: [{ id: 1, how: 'killed at the gate' }, { id: 2, how: 'killed at the gate' }], wallsLost: 3 }));
    assert.equal(r1.left.length, 0); assert(r1.lines.some(l => l === 'You carry on as ' + g.people.find(p => p.id === g.you).name + '.')); assert(r1.lines.some(l => /thinking about leaving/.test(l)));
  }
  // Same for somebody who dies on a trip while you are them
  { let died = 0; for (let i = 0; i < 200; i++) { const g = E.newGame(i, 'normal'); g.people[0].hp = 40; g.people[1].hp = 40; E.sendTrip(g, 'army', [1, 2]); const ev = events(E.tickDay(g, 12)); check(g); if (g.fallen.some(f => f.name === ev.find(e => e.kind === 'lost')?.text.split(' ')[0]) && g.you !== 1) { died++; assert(ev.some(e => e.text.startsWith('You carry on as '))); } } assert(died > 20); }
  // Same seed, same game
  assert.equal(E.save(E.newGame(77, 'hard')), E.save(E.newGame(77, 'hard')));
}

// ---- Thousands of senseless calls in a senseless order ----
function fuzz(games) {
  for (let i = 0; i < games; i++) {
    let s = E.newGame(SEED * 31 + i, DIFFS[i % 3]); const r = makeRng(SEED * 97 + i), any = l => l[Math.floor(r() * l.length)], n = k => Math.floor(r() * k);
    const person = () => r() < 0.9 && s.people.length ? any(s.people).id : n(1100);
    for (let j = 0; j < 400; j++) {
      const before = E.save(s), refused = x => { if (typeof x === 'string') { why(x); assert.equal(E.save(s), before, 'refused, but something changed: ' + x); } };
      switch (n(12)) {
        case 0: refused(E.setJob(s, person(), any(['rest', 'farm', 'craft', 'repair', 'trip', 'x']))); break;
        case 1: case 2: { const ids = Array.from({ length: n(6) }, person), place = any(PLACE_ORDER), f = E.forecast(s, place, ids), t = E.sendTrip(s, place, ids); assert.equal(typeof f === 'string' ? f : null, t); refused(t); break; }
        case 3: refused(E.craft(s, any(RECIPE_ORDER))); break;
        case 4: E.cancelCraft(s, n(5) - 1); break;
        case 5: if (s.visitors.length) refused(E.answerVisitor(s, any(s.visitors).id, r() < 0.7)); break;
        case 6: build(s, any(BUILD_ORDER)); break;
        case 7: if (s.structs.length) { const b = any(s.structs); if (r() < 0.5) b.hp = 0; else { s.structs = s.structs.filter(x => x !== b); E.giveBack(s, STRUCTS[b.kind].cost, 0.5); } } break;
        case 8: case 9: events(E.tickDay(s, any([0.001, 0.1, 0.7, 3, 40]))); break;
        case 10: { const l = E.load(before); assert(l, 'own save refused'); assert.equal(E.save(l), before); s = l; break; }
        case 11: if (r() < 0.25) { if (s.phase === 'day') events(E.endDay(s)); if (r() < 0.7) { const rep = E.startDay(s, roughNight(s, r, 1)); for (const l of rep.lines) assert(sentence(l), l); } } else for (const p of s.people) if (r() < 0.1) p.hp = 1 + n(p.maxHp); break;
      }
      check(s, true);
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
      const s = E.newGame(i + 1, diff); let h = 0, g = 0;
      for (let d = 1; d <= 15; d++) {
        E.tickDay(s, 12); E.endDay(s);
        const r = E.startDay(s, { night: d, kills: 0, yourKills: 0, headshots: 0, shots: 0, hits: 0, guardKills: 0, peak: 0, wallsLost: 1, dead: [], hp: {}, strangers: [], curve: [] });
        check(s);
        if (r.hungry && !h) h = s.day; if (r.left.length && !g) g = s.day;
      }
      hungry.push(h); gone.push(g || 16);
    }
    assert(hungry.every(h => h >= 4 && h <= 6), diff + ' hungry on day ' + hungry);
    rows.push({ game: diff, 'first hungry morning, day': avg(hungry, x => x).toFixed(1), 'first person leaves, day': avg(gone, x => x).toFixed(1) });
  }
  console.log('\nNobody farms or travels'); console.table(rows);
}

// ---- What the forecast promises is what happens ----
function forecastIsTrue() {
  const rows = [];
  for (const [place, hour, hp, n] of [['store', 8, 100, 2], ['garage', 8, 100, 2], ['police', 8, 100, 2], ['hospital', 8, 100, 3], ['army', 8, 100, 2], ['army', 8, 45, 2], ['army', 14, 45, 1], ['hillfarm', 14, 100, 1]]) {
    const N = 6000; let hurt = 0, lost = 0, stranger = 0, loot = 0, f = null;
    const base = E.newGame(21, 'normal');
    base.people.forEach((p, i) => { p.role = 'none'; p.trait = 'plain'; p.maxHp = 100; p.hp = i < n ? hp : 100; });
    base.hour = hour; const text = E.save(base), ids = base.people.slice(0, n).map(p => p.id);
    for (let i = 0; i < N; i++) {
      const s = E.load(text); s.seed = (i * 2654435761) >>> 0;
      f = E.forecast(s, place, ids); const stock = { ...s.stock };
      assert.equal(E.sendTrip(s, place, ids), null);
      // Only this trip: jump to its end, so no other strangers come by
      s.hour = Math.min(s.trips[0].back, 19) - 1e-6; s.phase = 'day';
      const ev = f.back > 19 ? E.endDay(s) : E.tickDay(s, 2e-6);
      if (ev.some(e => e.kind === 'bad' || e.kind === 'lost')) hurt++;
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

// ---- Does a choice change anything? The balanced bot with one habit changed ----
function habits() {
  const base = BOTS.balanced, without = (...k) => base.wish.filter(w => !k.includes(w));
  const HABITS = {
    'as it is': {}, 'no garden': { gardens: 0, wish: without('farm') }, 'two gardens': { gardens: 2, wish: ['farm', ...base.wish] },
    'goes alone': { team: 1 }, 'goes in threes': { team: 3 }, 'goes in fours': { team: 4 },
    'never rests': { rest: HURT_LIMIT, mood: 0 }, 'rests a lot': { rest: 80, mood: 50 },
    'no clinic': { wish: without('clinic') }, 'no bunkhouse': { wish: without('bunk') }, 'lets nobody in': { closed: true }, 'mast first': { wish: ['mast', ...without('mast')] }, 'no mast': { wish: without('mast') },
    'three bunkhouses': { wish: ['farm', 'bunk', ...without('mast', 'bunk'), 'bunk', 'bunk'] }, 'three and a mast': { wish: ['farm', 'bunk', 'mast', ...without('mast', 'bunk'), 'bunk', 'bunk'] },
  };
  const rows = [], N = Math.max(20, Math.round(GAMES / 2)), is = {};
  for (const [habit, change] of Object.entries(HABITS)) {
    const games = []; for (let i = 0; i < N; i++) games.push(playGame({ ...base, ...change }, 'normal', SEED * 5000 + i));
    const at = (d, f) => { const l = games.filter(g => g.days[d - 1]).map(g => f(g.days[d - 1])); return l.length ? avg(l, x => x) : 0; };
    is[habit] = { worth: at(10, x => x.worth), fit: at(10, x => x.fit), hungry: avg(games, g => g.hungry), left: avg(games, g => g.left), dead: avg(games, g => g.tripDead) };
    rows.push({ habit, 'worth d3': Math.round(at(3, x => x.worth)), 'worth d5': Math.round(at(5, x => x.worth)), 'worth d10': Math.round(at(10, x => x.worth)), 'fit d3': at(3, x => x.fit).toFixed(1), 'fit d10': at(10, x => x.fit).toFixed(1), 'mood d5': Math.round(at(5, x => x.mood)), 'mood d10': Math.round(at(10, x => x.mood)), 'food d10': Math.round(at(10, x => x.food)), 'hungry days': avg(games, g => g.hungry).toFixed(2), 'trip deaths': avg(games, g => g.tripDead).toFixed(2), left: avg(games, g => g.left).toFixed(2), trips: avg(games, g => g.trips).toFixed(1) });
  }
  console.log('\nBalanced bot on normal with one habit changed, ' + N + ' games per row (worth = what buildings, guns and upgrades cost)'); console.table(rows);
  // These have to stay real choices
  const b = is['as it is'];
  assert(is['no garden'].hungry > b.hungry + 0.3, 'gardens do not matter');
  assert(is['never rests'].left > b.left + 0.15, 'rest does not matter');
  assert(is['goes alone'].worth < b.worth * 0.93 && is['goes in threes'].worth > b.worth, 'the size of a team does not matter');
  assert(is['no bunkhouse'].worth < b.worth * 0.95 && is['lets nobody in'].worth < b.worth * 0.9, 'people do not matter');
}

const pct = x => (100 * x).toFixed(1) + '%', avg = (l, f) => l.reduce((n, x) => n + f(x), 0) / l.length;
oddCalls();
fuzz(300);
idle();
forecastIsTrue();
habits();
const summary = [], stock = [];
for (const diff of DIFFS) for (const bot of Object.keys(BOTS)) {
  const games = []; for (let i = 0; i < GAMES; i++) games.push(playGame(BOTS[bot], diff, SEED * 1000 + i));
  const at = d => games.filter(g => g.days[d - 1]).map(g => g.days[d - 1]);
  summary.push({ game: diff + ' ' + bot, 'people d1/3/5/10': [1, 3, 5, 10].map(d => at(d).length ? avg(at(d), x => x.people).toFixed(1) : '-').join(' '), 'hungry days': avg(games, g => g.hungry).toFixed(2), left: avg(games, g => g.left).toFixed(2), 'trip deaths': avg(games, g => g.tripDead).toFixed(2), 'night deaths': avg(games, g => g.nightDead).toFixed(2), trips: avg(games, g => g.trips).toFixed(1), 'games ended early': pct(games.filter(g => g.end).length / games.length), 'damage unrepaired/day': Math.round(avg(games, g => g.damageLeft / g.days.length)) });
  for (const d of [1, 3, 5, 10]) { const l = at(d); if (l.length) stock.push({ game: diff + ' ' + bot + ', day ' + d, ...Object.fromEntries([...RES, 'shell', 'built', 'farm', 'shop', 'turret', 'bunk', 'clinic', 'guns', 'rifle', 'up', 'arms'].map(k => [k, Number(avg(l, x => x[k]).toFixed(1))])) }); }
}
console.log('\nWhole games of 10 days, ' + GAMES + ' per row'); console.table(summary);
console.log('\nAt dusk: stock and what stands'); console.table(stock);
console.log('\nReasons players can see:'); for (const r of [...new Set([...reasons].map(r => r.replace(/\d+/g, 'N').replace(/^(?!Nobody|Nothing|There)[A-Z][a-z]+( N)? is /, 'NAME is ')))].sort()) console.log('  ' + r);
if (process.argv.includes('--texts')) { console.log('\nSome messages:'); for (const t of [...texts].filter((_, i) => i % 97 === 0).slice(0, 60)) console.log('  ' + t); }
console.log('\nAll rules held in ' + DIFFS.length * 3 * GAMES + ' games, ' + checks + ' checks.');
