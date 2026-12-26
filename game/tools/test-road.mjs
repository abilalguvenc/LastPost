// The road of act 2 by its rules, without pictures: every way there is, many drives with finds, raiders and people who wave, and a save in the middle of each.
// node tools/test-road.mjs [games, default 60]
import assert from 'node:assert/strict'; import * as nodeModule from 'node:module'; import { readFileSync } from 'node:fs';
if (!process.features.typescript && nodeModule.registerHooks) nodeModule.registerHooks({ load(url, ctx, next) { if (!url.endsWith('.ts')) return next(url, ctx); return { format: 'module', shortCircuit: true, source: nodeModule.stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')) }; } });
const S = await import('../src/story.ts'), E = await import('../src/economy.ts'), N = await import('../src/roads.ts'), { makeRng } = await import('../src/math.ts'); const GAMES = Number(process.argv[2] ?? 60); let checks = 0;
const ok = (v, why) => { checks++; assert.ok(v, why); };
// no two roads cross, and every stop can be reached
{ const l = N.RM_LINES; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const ends = [l[i].a, l[i].b].filter(n => n === l[j].a || n === l[j].b).map(n => N.RM_AT[n]); for (const [x, z] of l[i].pts) for (const [X, Z] of l[j].pts) if (Math.hypot(X - x, Z - z) < 5) ok(ends.some(([p, q]) => Math.hypot(p - x, q - z) < 16), 'the roads ' + l[i].a + '-' + l[i].b + ' and ' + l[j].a + '-' + l[j].b + ' touch at ' + Math.round(x) + ',' + Math.round(z)); } }
const sum = { drives: 0, finds: 0, ambush: 0, stranger: 0, wood: 0, scrap: 0, food: 0, km: [], events: 0 };
for (let g = 0; g < GAMES; g++) {
  const r = makeRng(500 + g), s = S.newAct2(9000 + g * 37, ['easy', 'normal', 'hard'][g % 3]), st = s.story; st.next = null; st.mission = null; st.told.push('seen checkpoint');
  for (let leg = 0; leg < 3; leg++) {
    st.next = null; S.storyMorning(s); let q = s; ok(q.story.next === 'route' && q.story.routes.length >= 2, 'no roads at ' + q.story.map); for (const o of q.story.routes) ok(N.rmWay(q.story.map, o.to, o.over ?? null), 'no way from ' + q.story.map + ' to ' + o.to);
    const k = Math.floor(r() * q.story.routes.length), to = q.story.routes[k].to, before = { ...q.stock }; assert.equal(S.setOut(q, k), null); const d = q.story.drive; ok(d && q.story.next === 'drive' && q.hour === S.ROAD_OUT, 'not on the road'); sum.drives++; sum.km.push(d.km); sum.events += d.events.length; ok(d.events.every((e, i) => e.at > 0 && e.at < d.len && (!i || e.at >= d.events[i - 1].at)), 'events out of order');
    let hour = q.hour, n = 0; while (q.story.drive && n++ < 4000) {
      if (q.story.next === 'mission') { const m = q.story.mission; ok(m && m.kind === (q.story.drive.to === 'port' ? 'raid' : 'ambush') && m.raiders > 0, 'no raiders'); if (m.kind === 'raid') sum.camp = (sum.camp ?? 0) + 1; else sum.ambush++; const hp = {}; for (const id of m.team) hp[id] = 60; S.missionDone(q, r() < 0.8, hp, [], 0, m.raiders); assert.equal(q.story.next, 'drive', 'after the ambush the drive goes on'); continue; }
      for (const e of S.roadStep(q, 0.4)) { if (e.kind === 'find') { sum.finds++; for (const id of Object.keys(e.loot)) if (sum[id] !== undefined) sum[id] += e.loot[id]; } if (e.kind === 'stranger') { sum.stranger++; const l = q.people.length; S.roadTake(q); ok(q.people.length === l + 1, 'nobody came along'); } const t = E.save(q), b = E.load(t); ok(b, 'the save on the road is refused'); assert.equal(E.save(b), t); }
      ok(q.hour >= hour - 1e-9 && q.hour <= S.ROAD_IN + 1e-9, 'the clock runs wrong: ' + q.hour); hour = q.hour; if (q.story.next === 'drive' && q.story.drive.at >= q.story.drive.len) S.roadThere(q);
    }
    assert.equal(q.story.map, to); assert.equal(q.hour, d.end); ok(q.story.next === null && !q.story.drive, 'still on the road'); void before; for (const id of Object.keys(q.stock)) ok(q.stock[id] >= 0 && q.stock[id] <= 100, id + ' ' + q.stock[id]); ok(E.load(E.save(q)), 'the save at the camp is refused'); st.told.push('seen ' + to); if (to === 'port') break;
  }
}
const per = k => (sum[k] / sum.drives).toFixed(1); console.log(JSON.stringify({ drives: sum.drives, km: Math.min(...sum.km) + '..' + Math.max(...sum.km), eventsEach: per('events'), findsEach: per('finds'), wood: per('wood'), scrap: per('scrap'), food: per('food'), ambush: per('ambush'), stranger: per('stranger'), checks })); console.log('The road holds.');
