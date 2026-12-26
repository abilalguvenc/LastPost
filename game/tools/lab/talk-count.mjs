// How much was said between two moments, out of what the stand-in page wrote down: P.log.lines = [when, who, ...files] with sec = how long it takes. Raiders have numbers from -100 down, they are counted apart
export function talkCount(lines, from, to) {
  const in2 = lines.filter(l => l[0] >= from && l[0] <= to), ours = in2.filter(l => l[1] > -100), at = ours.map(l => l[0]), sec = (to - from) / 1000; let most = 0, over = 0, again = 0, gap = at.length ? at[0] - from : to - from;
  at.forEach((a, i) => { const before = ours.slice(0, i); most = Math.max(most, at.filter(q => q >= a && q < a + 20000).length); gap = Math.max(gap, (at[i + 1] ?? to) - a); if (before.some(q => q[1] !== ours[i][1] && q[0] + q.sec * 1000 > a + 80)) over++; if (before.some(q => q[2] === ours[i][2] && a - q[0] < 30000)) again++; });
  return { lines: ours.length, raiders: in2.length - ours.length, sec, aMinute: ours.length / sec * 60, most, over, again, gap: gap / 1000 };
}
export const talkText = c => Math.round(c.sec) + ' s: ' + c.lines + ' lines, ' + c.aMinute.toFixed(1) + ' a minute, at most ' + c.most + ' in 20 s, ' + c.over + ' into the words of another, ' + c.again + ' the same again within 30 s, longest silence ' + Math.round(c.gap) + ' s' + (c.raiders ? ', and ' + c.raiders + ' shouts of raiders' : '');
/** Nobody talks all the time, not all at once, and not the same again and again */
export const talkFine = c => c.aMinute < 14 && c.most <= 9 && c.over <= Math.max(2, c.lines * 0.15) && c.again <= Math.max(1, c.lines * 0.08);
