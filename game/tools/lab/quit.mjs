// Leave game keeps its name while the screen goes dark. Quit game: never on the web, always in a downloaded page and in the Windows app, and a host with friends is asked first.   node quit.mjs
import { open, hub as wires } from './page.mjs'; const dir = process.argv[2] || '../../src'; let bad = 0; const ok = (n, v, x = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n + ' ' + x); if (!v) bad++; };
process.on('unhandledRejection', e => { console.log('REJECTED', String(e && e.stack || e).slice(0, 900)); bad++; });
const named = { storage: { 'lastpost.settings': JSON.stringify({ name: 'Ada' }) } }, day = async P => { P.L().act.newGame('easy'); await P.until(() => P.mode() === 'day' && !P.L().busy, 9000); await P.run(300); };
const hubOf = (o = {}) => { const H = { online: true, player: { id: null, name: 'Guest', username: null, signedIn: false }, joinCode: null, on() {}, lobbies: async () => [], unlock: async () => true, ...o }; return H; };

console.log('--- a downloaded page'); {
  const P = await open(dir, named); await P.run(300); ok('the main menu has it', !!P.find('Quit game')); await day(P); await P.key('Escape'); await P.run(100); ok('the pause menu too', P.L().paused && !!P.find('Quit game')); await P.click('Quit game'); await P.run(400); ok('the window closes', P.log.closed === 1); ok('the game is saved', !!P.L().act.saveInfo()); await P.run(1200); ok('still open: it says so and the game is there', P.note.style.display === 'block' && !P.L().busy && P.mode() === 'day'); ok('no errors', !P.log.errors.length, P.log.errors[0] || ''); }

console.log('--- what was done by day is in the save'); {
  const P = await open(dir, named); await P.run(300); await day(P); const s = P.L().state; s.stock.wood = 77; s.hour = 13.25; await P.run(100); await P.key('Escape'); await P.run(100); await P.click('Quit game'); await P.run(400); ok('the window closes', P.log.closed === 1);
  const Q = await open(dir, { storage: { ...P.store } }); await Q.run(300); ok('the next start knows the game', !!Q.find('Continue')); Q.L().act.continueGame(); await Q.until(() => Q.mode() === 'day' && !Q.L().busy, 9000); const o = Q.L().state; ok('the last minute of the day is there', o.stock.wood === 77 && Math.abs(o.hour - 13.25) < 0.2, o.stock.wood + ' wood, ' + o.hour.toFixed(2)); ok('no errors', !P.log.errors.length && !Q.log.errors.length, P.log.errors[0] || Q.log.errors[0] || ''); }

console.log('--- quit in the middle of the night'); {
  const P = await open(dir, named); await P.run(300); await day(P); const no = P.L().state.day; P.L().act.startNight(); await P.until(() => P.mode() === 'night' && !P.L().busy, 30000); await P.run(3000); P.L().act.leave === undefined || await P.key('Escape'); await P.run(100); if (!P.L().paused) await P.key('Escape'); await P.run(100); ok('leaving says what it costs', /The night starts over/.test(P.visibleText())); await P.click('Quit game'); await P.run(400); ok('the window closes', P.log.closed === 1);
  const Q = await open(dir, { storage: { ...P.store } }); await Q.run(300); Q.L().act.continueGame(); await Q.until(() => (Q.mode() === 'day' || Q.mode() === 'night') && !Q.L().busy, 30000); ok('it goes on before the same night', Q.L().state.day === no && !Q.log.errors.length, Q.mode() + ' ' + Q.L().state.day); }

console.log('--- the web'); {
  const P = await open(dir, { ...named, sdk: { init: async () => hubOf() } }); await P.run(600); ok('no Quit in the menu', !!P.L().hub && !P.find('Quit game') && !!P.find('Credits')); await day(P); await P.key('Escape'); await P.run(100); ok('nor in the pause menu', P.L().paused && !P.find('Quit game') && !!P.find('Leave game')); }

console.log('--- the Windows app'); {
  let quits = 0; const P = await open(dir, { ...named, sdk: { init: async () => hubOf({ canQuit: true, quit: () => { quits++; } }) } }); await P.run(600); ok('Quit is in the menu', !!P.find('Quit game')); await P.click('Quit game'); await P.run(400); ok('it asks the app once, and does not close by itself', quits === 1 && !P.log.closed); }

console.log('--- a host with a friend'); {
  const line = wires(), P = []; for (const side of ['A', 'B']) P.push(await open(dir, { line, side, storage: { 'lastpost.settings': JSON.stringify({ name: side === 'A' ? 'Ada' : 'Ben' }) } }));
  const [A, B] = P, all = async (ms, step = 20) => { for (let t = 0; t < ms; t += step) for (const p of P) await p.run(step, step); }, until = async (f, max = 20000) => { for (let t = 0; t < max; t += 20) { if (f()) return true; await all(20); } return f(); }; await all(100);
  const a = A.L().act, b = B.L().act; a.together(); a.invite(); await until(() => A.L().tog.step === 'invite', 2000); b.together(); b.join(); b.answer(A.L().tog.code); await until(() => B.L().tog.step === 'answer', 2000); a.connect(B.L().tog.code); await until(() => B.L().net?.state === 'open' && !A.L().dial, 3000); await a.newGame('easy'); await until(() => P.every(p => p.mode() === 'day' && !p.L().busy), 9000); await all(400); a.closeTogether(); b.closeTogether();
  await A.key('Escape'); await all(200); await A.click('Quit game'); await all(100); ok('he is asked who goes on', !A.log.closed && !!A.find('Close the game for everybody') && A.mode() === 'day'); await A.click('Stay'); await all(100); A.L().act.leave(); await all(100); await A.click('Close the game for everybody'); await all(2500); ok('Stay, then Leave: only the menu', A.mode() === 'menu' && !A.log.closed);
  ok('no errors', P.every(p => !p.log.errors.length), P.flatMap(p => p.log.errors)[0] || ''); }

console.log('--- a host with a friend quits'); {
  const line = wires(), P = []; for (const side of ['A', 'B']) P.push(await open(dir, { line, side, storage: { 'lastpost.settings': JSON.stringify({ name: side === 'A' ? 'Ada' : 'Ben' }) } }));
  const [A, B] = P, all = async (ms, step = 20) => { for (let t = 0; t < ms; t += step) for (const p of P) await p.run(step, step); }, until = async (f, max = 20000) => { for (let t = 0; t < max; t += 20) { if (f()) return true; await all(20); } return f(); }; await all(100);
  const a = A.L().act, b = B.L().act; a.together(); a.invite(); await until(() => A.L().tog.step === 'invite', 2000); b.together(); b.join(); b.answer(A.L().tog.code); await until(() => B.L().tog.step === 'answer', 2000); a.connect(B.L().tog.code); await until(() => B.L().net?.state === 'open' && !A.L().dial, 3000); await a.newGame('easy'); await until(() => P.every(p => p.mode() === 'day' && !p.L().busy), 9000); await all(400); a.closeTogether(); b.closeTogether();
  await A.key('Escape'); await all(200); await A.click('Quit game'); await all(100); await A.click('Hand over to Ben'); await all(100); if (B.find('Take over')) await B.click('Take over'); ok('Ben goes on', await until(() => B.mode() === 'day' && !B.L().borrowed, 12000)); ok('and the window of Ada closes', await until(() => A.log.closed === 1, 4000)); ok('no errors', P.every(p => !p.log.errors.length), P.flatMap(p => p.log.errors)[0] || ''); }

console.log('--- the name of the button, with an open lobby'); {
  const host = async o => ({ code: 'ABCD', link: 'https://games.test/join/?c=ABCD', lobby: { visibility: o.visibility }, on() {}, update: async () => ({}), close() {} });
  const P = await open(dir, { ...named, sdk: { init: async () => hubOf({ hasOverlay: true, overlay: () => true, host }) } }); await P.run(300); P.L().act.newGame('easy', 'public'); await P.until(() => P.mode() === 'day' && !P.L().busy, 9000); await P.run(400); if (!P.L().paused) await P.key('Escape'); await P.run(100); ok('the lobby is open', P.L().paused && !!P.L().room);
  const seen = new Set(), read = () => { const e = P.find('Leave'); if (e) seen.add(e.textContent.trim()); }; read(); P.L().act.leave(); for (let i = 0; i < 30; i++) { read(); await P.run(20, 20); } ok('it stays the same until the menu is there', seen.size === 1 && P.mode() === 'menu', [...seen].join(', ')); }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
