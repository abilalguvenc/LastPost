// Runs inside "npm version minor" (something new) and "npm version patch" (repairs). "check" looks whether the changes are written down, "stamp" gives them their number and the date.
import { readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..', '..'), file = path.join(root, 'CHANGELOG.md'), text = readFileSync(file, 'utf8'), next = text.split(/^(?=## )/m).find(p => /^## Next\s*$/m.test(p.split('\n')[0]));
if (!next || !/^- \S/m.test(next)) { console.error('Nothing is written down yet. Put what changed into CHANGELOG.md, as a list under "## Next".'); process.exit(1); }
if (process.argv[2] === 'stamp') {
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')), day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  writeFileSync(file, text.replace(/^## Next[ \t]*$/m, () => '## ' + version + ', ' + day)); console.log('CHANGELOG.md: ' + version + ', ' + day);
}
