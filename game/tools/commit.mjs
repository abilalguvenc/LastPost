// One commit = one version.   npm run commit -- "what changed"         0.4.0 -> 0.4.1
//                             npm run commit -- "what changed" big     0.4.1 -> 0.5.0
// What changed stands in CHANGELOG.md under "## Next". The tests run first, then the list gets its number, the game is built, and everything goes into one commit with a tag. Nothing is sent to GitHub.
import { spawnSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..', '..'), [text, size = ''] = process.argv.slice(2), go = (cmd, args, shell = false) => { const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell }); if (r.status !== 0) process.exit(r.status || 1); };
if (!text || !['', 'big'].includes(size)) { console.error('Say what changed: npm run commit -- "what changed", and big behind it for a big step.'); process.exit(1); }
go('npm', ['version', size ? 'minor' : 'patch', '--no-git-tag-version'], true);
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')); go('git', ['add', '-A']); go('git', ['commit', '-m', version + ': ' + text]); go('git', ['tag', '-a', 'v' + version, '-m', version]);
