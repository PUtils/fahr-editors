// Tokenizes text with VS Code's TextMate engine and the grammars in textmate/, and checks that chosen words get the scopes they should.
//   node check.js                      runs the checks below, and tokenizes every file of the corpus, failing on a grammar error
//   node check.js FILE                 prints each token of FILE with its scopes
const fs = require('fs');
const path = require('path');
const tm = require('vscode-textmate');
const oniguruma = require('vscode-oniguruma');

const ROOT = path.join(__dirname, '..', '..');
const GRAMMARS = {
  'source.fahr': 'fahr', 'source.fahr-config': 'fahr-config', 'source.mfahr': 'mfahr', 'source.nfahr': 'nfahr', 'source.fp': 'fp',
};
const BY_EXT = { '.fahr': 'source.fahr', '.ifahr': 'source.fahr', '.mfahr': 'source.mfahr', '.nfahr': 'source.nfahr', '.fp': 'source.fp' };

async function registry() {
  const wasm = fs.readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')).buffer;
  await oniguruma.loadWASM(wasm);
  return new tm.Registry({
    onigLib: Promise.resolve({ createOnigScanner: p => new oniguruma.OnigScanner(p), createOnigString: s => new oniguruma.OnigString(s) }),
    loadGrammar: async scope => GRAMMARS[scope]
      ? tm.parseRawGrammar(fs.readFileSync(path.join(ROOT, 'textmate', GRAMMARS[scope] + '.tmLanguage.json'), 'utf8'), 'x.json')
      : null,
  });
}

function tokens(grammar, text) {
  let stack = tm.INITIAL;
  const out = [];
  text.split('\n').forEach((line, row) => {
    const r = grammar.tokenizeLine(line, stack);
    for (const t of r.tokens) out.push({ row, text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes });
    stack = r.ruleStack;
  });
  return out;
}

// [scope of the file, text, a word in it, a part of the innermost scope it should have]
const CASES = [
  ['source.fahr', 'recursive ngc panic i64 fact(i64 in 0..21 n) decreases n {', 'recursive', 'storage.modifier'],
  ['source.fahr', 'recursive ngc panic i64 fact(i64 in 0..21 n) decreases n {', 'panic', 'storage.modifier.overflow'],
  ['source.fahr', 'recursive ngc panic i64 fact(i64 in 0..21 n) decreases n {', 'i64', 'support.type.builtin'],
  ['source.fahr', 'recursive ngc panic i64 fact(i64 in 0..21 n) decreases n {', 'fact', 'entity.name.function'],
  ['source.fahr', 'recursive ngc panic i64 fact(i64 in 0..21 n) decreases n {', 'decreases', 'keyword.other.contract'],
  ['source.fahr', 'ngc T max<T>(T a, T b) { ret if (a > b) a else b; }', 'max', 'entity.name.function'],
  ['source.fahr', 'ngc T max<T>(T a, T b) { ret if (a > b) a else b; }', 'ret', 'keyword.control.return'],
  ['source.fahr', '    c.send(42);', 'send', 'entity.name.function'],
  ['source.fahr', '    send panic i64;', 'send', 'keyword.other'],
  ['source.fahr', 'struct Point { panic i64 x; ptr<Point> next; }', 'Point', 'entity.name.type'],
  ['source.fahr', '@WIDTH (320)', 'WIDTH', 'entity.name.label'],
  ['source.fahr', '    x = WIDTH * 2;', 'WIDTH', 'constant.other.label'],
  ['source.fahr', '    str t = `${name} is ${age}`;', 'name', 'meta.embedded.interpolation'],
  ['source.fahr', '    str t = `${name} is ${age}`;', ' is ', 'string.template'],
  ['source.fahr', '    lang nano (read a) { add r1, r2, r3 }', 'add', 'keyword.other.instruction.nfahr'],
  ['source.fahr', '    lang nano (read a) { add r1, r2, r3 }', 'r2', 'variable.language.register.nfahr'],
  ['source.fahr', '    panic i64 n = toInt(text)?;', '?', 'keyword.operator.try'],
  ['source.fahr', '    modulo u8 r = x <<| 1 && 0b0000_1111;', '0b0000_1111', 'constant.numeric.integer'],
  ['source.fahr', '    // a comment with if in it', '// a comment with if in it', 'comment.line'],
  ['source.fahr-config', 'recursion enable all function;', 'recursion', 'keyword.other.option'],
  ['source.fahr-config', 'recursion enable all function;', 'function', 'constant.language'],
  ['source.fahr-config', 'report short "logs" "frc.log";', 'logs', 'string.quoted'],
  ['source.mfahr', 'i64 sum_to(i64 in 0..LIMIT n) {', 'sum_to', 'entity.name.function'],
  ['source.mfahr', 'i64 sum_to(i64 in 0..LIMIT n) {', 'LIMIT', 'constant.other.label'],
  ['source.mfahr', '        invariant 0 <= i and i <= n', 'invariant', 'keyword.other.contract'],
  ['source.mfahr', 'theorem t(int n)\n    requires 0 <= n\n{\n    have n == n by arith;\n}\ni64 main() { ret 0; }', 'have', 'keyword.other.contract.fp'],
  ['source.mfahr', 'theorem t(int n)\n    requires 0 <= n\n{\n    have n == n by arith;\n}\ni64 main() { ret 0; }', 'main', 'entity.name.function.mfahr'],
  ['source.nfahr', 'loop:   bnz r1, loop    ; again', 'loop', 'entity.name.label'],
  ['source.nfahr', 'loop:   bnz r1, loop    ; again', 'bnz', 'keyword.control'],
  ['source.nfahr', 'loop:   bnz r1, loop    ; again', '; again', 'comment.line'],
  ['source.nfahr', '.data', '.data', 'keyword.other.directive'],
  ['source.fp', "theorem t(fn(num) -> value env, 'a x)", "'a", 'entity.name.type.variable'],
  ['source.fp', '    ensures exists int t where t == 1', 'where', 'keyword.other'],
];

function corpus() {
  const dirs = ['Fahr/examples', 'Fahr/tests', 'Fahr/frc', 'microFahr/examples', 'nanoFahr/examples', 'nanoFahr/prover'].map(d => path.join(ROOT, '..', d));
  const files = [];
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) if (BY_EXT[path.extname(f)]) files.push(path.join(d, f));
  }
  return files;
}

async function main() {
  const reg = await registry();
  const g = {};
  for (const s of Object.keys(GRAMMARS)) g[s] = await reg.loadGrammar(s);
  if (process.argv[2]) {
    const file = process.argv[2];
    const scope = path.basename(file) === 'fahr.config' ? 'source.fahr-config' : BY_EXT[path.extname(file)];
    for (const t of tokens(g[scope], fs.readFileSync(file, 'utf8'))) if (t.text.trim()) console.log(`${t.row + 1}\t${JSON.stringify(t.text)}\t${t.scopes.slice(1).join(' ')}`);
    return;
  }
  let bad = 0;
  for (const [scope, text, word, want] of CASES) {
    const t = tokens(g[scope], text).find(t => t.text === word);
    const got = t ? t.scopes[t.scopes.length - 1] : '(no token)';
    if (!got.startsWith(want) && !(t && t.scopes.some(s => s.startsWith(want)))) {
      bad++;
      console.log(`${JSON.stringify(text)}: ${word} is ${got}, not ${want}`);
    }
  }
  const files = corpus();
  let count = 0;
  for (const f of files) {
    const scope = BY_EXT[path.extname(f)];
    count += tokens(g[scope], fs.readFileSync(f, 'utf8')).length;
  }
  console.log(`textmate: ${CASES.length - bad} of ${CASES.length} checks right; ${files.length} files tokenized, ${count} tokens`);
  process.exit(bad ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
