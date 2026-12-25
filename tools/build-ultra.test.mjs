// ultra.js is one script: a SyntaxError on an old engine (webOS/Tizen ≤ 6, WebView < 80) would stop every plugin in it.
// So everything outside the guarded string-eval of the ES2015+ plugins must be ES5. There is no ES5 parser in the repo
// (no dependencies), so this is a scanner: it skips comments, strings and regex literals and flags post-ES5 tokens.
// Not a parser: it cannot see destructuring, shorthand properties or trailing commas; review those by hand
// (acorn.parse(src, { ecmaVersion: 5 }) finds them).
import assert from 'node:assert';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
execFileSync(process.execPath, [fileURLToPath(new URL('tools/build-ultra.mjs', root))], { stdio: 'ignore' });
const src = fs.readFileSync(new URL('ultra.js', root), 'utf8');

const KEYWORDS_BEFORE_REGEX = /^(return|typeof|case|in|of|delete|void|throw|new|else|do|instanceof)$/;
const BAD_WORDS = /^(const|let|class|async|await|yield)$/;

function findModern(code) {
  const found = [];
  const line = (i) => code.slice(0, i).split('\n').length;
  const flag = (what, i) => found.push(what + ' at line ' + line(i));
  let prev = ''; // last significant code char
  let prevWord = ''; // last identifier, while prev is its end
  let i = 0;
  while (i < code.length) {
    const c = code[i], d = code[i + 1];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && d === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i = code.indexOf('*/', i + 2) + 2; continue; }
    if (c === '"' || c === "'") {
      for (i++; code[i] !== c; i++) { if (code[i] === '\\') i++; if (code[i] === '\n') throw new Error('unterminated string at line ' + line(i)); }
      i++; prev = '"'; prevWord = ''; continue;
    }
    if (c === '`') { flag('template literal', i); break; }
    if (c === '/' && (!prev || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || KEYWORDS_BEFORE_REGEX.test(prevWord))) {
      for (i++; code[i] !== '/'; i++) {
        if (code[i] === '\\') i++;
        else if (code[i] === '[') for (i++; code[i] !== ']'; i++) { if (code[i] === '\\') i++; }
        if (code[i] === '\n') throw new Error('unterminated regex at line ' + line(i));
      }
      i++; while (/[a-z]/i.test(code[i])) i++;
      prev = '/'; prevWord = ''; continue;
    }
    if (/[\w$]/.test(c)) {
      let j = i; while (j < code.length && /[\w$]/.test(code[j])) j++;
      const w = code.slice(i, j);
      const isProp = prev === '.' || /^\s*:/.test(code.slice(j, j + 8)) && /[{,]/.test(prev);
      if (BAD_WORDS.test(w) && !isProp) flag(w, i);
      prev = w[w.length - 1]; prevWord = w; i = j; continue;
    }
    const three = code.slice(i, i + 3);
    if (three === '...') flag('spread/rest', i);
    else if (c === '=' && d === '>') flag('arrow function', i);
    else if (c === '?' && d === '.' && !/\d/.test(code[i + 2])) flag('optional chaining', i);
    else if (c === '?' && d === '?') flag('nullish coalescing', i);
    else if (c === '*' && d === '*') flag('exponent operator', i);
    prev = c; prevWord = ''; i++;
  }
  return found;
}

// the scanner itself: it must catch each construct, and leave strings, comments, regexes, property names alone
for (const bad of ['a?.b', 'a ?? b', 'x => 1', 'var s = `t`;', 'const a = 1;', 'let a;', 'class A {}', 'f(...a)', '2 ** 3', 'async function f() {}', 'await x']) {
  assert.strictEqual(findModern(bad).length, 1, 'misses: ' + bad);
}
for (const ok of ['"a?.b `x` =>"', "'const'", '// let a => 1\nvar a;', '/* ` */ var b;', 'var r = /[`/]=>/g;', 'o.class = 1; o.let(); var p = { const: 1 };', 'a ? .5 : 1', 'x = a / b / c;']) {
  assert.deepStrictEqual(findModern(ok), [], 'false alarm: ' + ok);
}

const found = findModern(src);
assert.deepStrictEqual(found, [], 'post-ES5 syntax outside the guarded plugins in ultra.js (rewrite it in ES5, or add the plugin to `modern` in tools/build-ultra.mjs):\n' + found.slice(0, 10).join('\n'));

// the guarded plugins are strings in try/catch, and the string itself is a valid ES5 literal (no raw U+2028/9)
const guarded = src.split('\n').filter((l) => l.startsWith('try { (0, eval)("'));
assert(guarded.length > 0, 'no guarded plugin in the bundle');
for (const l of guarded) assert(![0x2028, 0x2029].some((c) => l.includes(String.fromCharCode(c))), 'raw U+2028/9 in a guarded string');
console.log('build-ultra: ok');
