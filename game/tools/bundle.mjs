// Joins TypeScript files into one plain script: follows the imports, removes the types, checks that no name is used twice.
import { readFileSync } from 'node:fs'; import path from 'node:path'; import { stripTypeScriptTypes } from 'node:module';
process.removeAllListeners('warning');
// every name at the outermost level, also the second and third in "const a = 1, b = 2"
function topNames(s) {
  const out = []; for (const m of s.matchAll(/^(const|let|var|function\*?|class|async function)\s+([A-Za-z_$][\w$]*)/gm)) {
    out.push(m[2]); if (!/^(const|let|var)$/.test(m[1])) continue; let i = m.index + m[0].length, d = 0; for (; i < s.length; i++) { const c = s[i]; if (c === '"' || c === "'" || c === String.fromCharCode(96)) { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++; continue; } if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; } if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i) + 1; continue; } if (c === '/' && /[=(,:;!&|?{}\[]\s*$/.test(s.slice(Math.max(0, i - 12), i))) { for (i++; i < s.length && s[i] !== '/'; i++) { if (s[i] === '\\') i++; else if (s[i] === '[') while (s[i] !== ']') { if (s[i] === '\\') i++; i++; } } continue; } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (d === 0 && c === ';') break; else if (d === 0 && c === ',') { const n = /^\s*([A-Za-z_$][\w$]*)\s*[=,;]/.exec(s.slice(i + 1, i + 80)); if (n) out.push(n[1]); } }
  } return out;
}
// a finished library (.mjs, one file, everything exported in one list at its end) keeps its names to itself. Only what the game asks for comes out
const library = (s, f, want) => {
  const e = /\bexport\s*\{([^}]*)\}\s*;?\s*$/.exec(s); if (!e) throw new Error(path.basename(f) + ' has no list of exports at its end'); const has = new Map(e[1].split(',').map(p => p.trim().split(/\s+as\s+/)).map(([own, name = own]) => [name, own]));
  for (const n of want) if (!has.has(n)) throw new Error(path.basename(f) + ' does not export ' + n); return 'const { ' + want.join(', ') + " } = (() => { 'use strict';\n" + s.slice(0, e.index) + '\nreturn { ' + want.map(n => n + ': ' + has.get(n)).join(', ') + ' };\n})();';
};
export function bundle(entry, virtual = {}) {   // virtual: file name -> text, for parts that do not exist yet
  const seen = new Set(), out = [], names = new Map();
  const visit = (f, want = []) => { f = path.resolve(f); if (seen.has(f)) return; seen.add(f); const given = virtual[path.basename(f)]; let s = given ?? readFileSync(f, 'utf8'); if (f.endsWith('.ts')) s = stripTypeScriptTypes(s, { mode: 'strip' });
    if (f.endsWith('.mjs') && given === undefined) { for (const n of want) { if (names.has(n)) throw new Error('the name ' + n + ' is used in ' + names.get(n) + ' and in ' + path.basename(f)); names.set(n, path.basename(f)); } out.push('// ---- ' + path.basename(f) + '\n' + library(s, f, want)); return; }
    for (const m of s.matchAll(/^import\b([^;]*?)from\s*['"](\.[^'"]+)['"]\s*;/gm)) visit(path.join(path.dirname(f), m[2]), m[1].replace(/[{}]/g, '').split(',').map(n => n.trim()).filter(n => n));
    s = s.replace(/^import\b[^;]*;/gm, '').replace(/^export\s+\{[^}]*\}\s*;?/gm, '').replace(/^export\s+(?=(?:const|let|var|function|class|async)\b)/gm, '');
    for (const m of topNames(s).map(n => [0, n])) { if (names.has(m[1])) throw new Error('the name ' + m[1] + ' is used in ' + names.get(m[1]) + ' and in ' + path.basename(f)); names.set(m[1], path.basename(f)); }
    out.push('// ---- ' + path.basename(f) + '\n' + s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n')); };
  visit(entry); return out.join('\n');
}
