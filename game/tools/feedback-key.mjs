// The key decides whether the game has a feedback form. Without one the build leaves the form and the library behind it out, so the game carries nothing it does not use.
import { readFileSync } from 'node:fs'; import path from 'node:path';
const file = path.join(import.meta.dirname, '..', 'src', 'feedback.ts'), line = name => new RegExp("(const " + name + " = )'([^']*)'");
export const feedbackOn = () => !!line('FEEDBACK_KEY').exec(readFileSync(file, 'utf8'))[2];
// what bundle() needs as its second argument. own = { key, address }: for tests and for the test build, instead of what stands in the file. An empty key = without the form
export function feedbackParts(own = null) {
  let s = readFileSync(file, 'utf8'); for (const n of ['FEEDBACK_KEY', 'FEEDBACK_ADDRESS']) if (!line(n).test(s)) throw new Error('feedback.ts has no line for ' + n);
  if (own?.key === '') s = s.replace(line('FEEDBACK_KEY'), "$1''"); else if (own) for (const [name, v, what] of [['FEEDBACK_KEY', own.key, 'key'], ['FEEDBACK_ADDRESS', own.address, 'address']]) { if (!/^[\w:./-]+$/.test(v || '')) throw new Error('The ' + what + ' for the feedback form is missing or not right.'); s = s.replace(line(name), (_, a) => a + "'" + v + "'"); }
  return line('FEEDBACK_KEY').exec(s)[2] ? { 'feedback.ts': s } : { 'feedback.ts': 'export const createFeedback = () => null;\n' };
}
