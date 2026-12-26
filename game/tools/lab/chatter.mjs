// How much do our people talk? Plays whole nights with a robot that shoots, and counts the lines: how many a minute, which, and how long it is quiet. node chatter.mjs 2 6 9
import { open } from './page.mjs'; import { talkCount, talkText, talkFine } from './talk-count.mjs'; const nights = process.argv.slice(2).map(Number).filter(Boolean); if (!nights.length) nights.push(2, 6, 9); let bad = 0;
for (const day of nights) {
  const P = await open('../../src'); await P.run(100); await P.L().act.newGame('normal'); await P.until(() => P.mode() === 'day' && !P.L().busy, 9000); const S = P.L().state; S.day = day; S.cheats = { god: true }; S.weapons = ['pistol', 'smg', 'shotgun', 'rifle']; Object.assign(S.ammo, { shell: 200, light: 900, heavy: 400 });
  await P.click('Start the night'); await P.until(() => P.mode() === 'night' && !P.L().busy, 20000); const N = P.L().night, t0 = P.now; if (!P.doc.pointerLockElement) await P.press(P.canvas);
  while (!N.over && P.now - t0 < 270000) {   // the robot turns to the nearest one and holds the button
    let b = -1, bd = 1e9; const w = N.swarm; for (let i = 0; i < w.n; i++) { const d = Math.hypot(w.x[i] - N.you.x, w.z[i] - N.you.z); if (d < bd) { bd = d; b = i; } } if (w.n > 170) w.clearAll(true);
    if (b >= 0 && bd < 26) { N.me.yaw = Math.atan2(w.x[b] - N.you.x, w.z[b] - N.you.z); N.me.pitch = -0.02; if (N.me.weapon === 'pistol') await P.key('Digit3'); await P.press(P.canvas, { hold: 300 }); } else await P.run(300, 33);
  }
  const all = P.log.lines, by = {}, c = talkCount(all, t0, P.now); for (const l of all) { const id = l[2].split('_')[2]; by[id] = (by[id] || 0) + 1; } const own = all.filter(l => l[1] === S.you).length, ok = talkFine(c) && !P.log.errors.length; if (!ok) bad++;
  console.log((ok ? 'ok    ' : 'WRONG ') + 'night ' + day + ', ' + N.result.kills + ' killed, ' + talkText(c) + ', ' + own + ' lines are your own ' + JSON.stringify(by) + (P.log.errors[0] ? ' ' + P.log.errors[0] : '')); console.log('       ' + all.map(l => ((l[0] - t0) / 1000).toFixed(0) + ' ' + l[2].slice(4)).join(' | '));
}
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
