// Drives fahr-lsp as an editor does, over stdio, on files in a temporary folder, and checks what it answers.
//   node test.js        FAHR_FRC, FAHR_MFC and FAHR_NFAS say where the tools are, if they are not on PATH
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-lsp-test-'));
const uri = f => 'file://' + path.join(fs.realpathSync(dir), f);
const write = (f, text) => fs.writeFileSync(path.join(dir, f), text);

const server = cp.spawn(process.execPath, [path.join(__dirname, 'fahr-lsp.js'), '--stdio'], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = Buffer.alloc(0);
let nextId = 1;
const waiting = new Map();
const notes = [];
const listeners = [];

server.stdout.on('data', chunk => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const end = buf.indexOf('\r\n\r\n');
    if (end < 0) return;
    const len = +/Content-Length: (\d+)/.exec(buf.slice(0, end).toString())[1];
    if (buf.length < end + 4 + len) return;
    const msg = JSON.parse(buf.slice(end + 4, end + 4 + len).toString());
    buf = buf.slice(end + 4 + len);
    if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    else { notes.push(msg); listeners.forEach(l => l(msg)); }
  }
});

function send(msg) {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...msg }));
  server.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  server.stdin.write(body);
}
const request = (method, params) => new Promise(resolve => { const id = nextId++; waiting.set(id, resolve); send({ id, method, params }); });
const notify = (method, params) => send({ method, params });

function diagnosticsFor(u, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`no diagnostics for ${u}`)), timeout);
    const l = msg => {
      if (msg.method === 'textDocument/publishDiagnostics' && msg.params.uri === u) {
        listeners.splice(listeners.indexOf(l), 1);
        clearTimeout(t);
        resolve(msg.params.diagnostics);
      }
    };
    listeners.push(l);
  });
}

async function open(f, text) {
  write(f, text);
  const d = diagnosticsFor(uri(f));
  notify('textDocument/didOpen', { textDocument: { uri: uri(f), languageId: 'fahr', version: 1, text } });
  return d;
}

async function save(f, text) {
  write(f, text);
  notify('textDocument/didChange', { textDocument: { uri: uri(f), version: 2 }, contentChanges: [{ text }] });
  const d = diagnosticsFor(uri(f));
  notify('textDocument/didSave', { textDocument: { uri: uri(f) } });
  return d;
}

async function main() {
  const init = await request('initialize', { processId: process.pid, rootUri: uri(''), capabilities: {}, initializationOptions: {} });
  assert.ok(init.result.capabilities.hoverProvider);
  notify('initialized', {});
  let passed = 0;
  const ok = (cond, what) => { assert.ok(cond, what); passed++; };

  // An error frc can fix: a missing ;, its carets, and the fix as an edit.
  let d = await open('a.fahr', 'ngc void f() {\n    panic i64 x = 1\n}\n');
  ok(d.length === 1 && d[0].severity === 1 && d[0].source === 'frc', 'one error from frc');
  ok(d[0].range.start.line === 2 && d[0].message.startsWith('expected ; here, not }'), `the error is where frc says: ${JSON.stringify(d[0])}`);
  ok(/The reason is/.test(d[0].message) && /frc explain F\d+/.test(d[0].message), `the reason and what to do are in the message: ${d[0].message}`);
  ok(/^F\d+$/.test(d[0].code) && /^file:.*docs\/grammar\.md#/.test(d[0].codeDescription.href), `the code links to the grammar: ${d[0].code} ${JSON.stringify(d[0].codeDescription)}`);
  const actions = (await request('textDocument/codeAction', { textDocument: { uri: uri('a.fahr') }, range: d[0].range, context: { diagnostics: d } })).result;
  ok(actions.length === 1 && actions[0].title.startsWith('frc fix') && actions[0].isPreferred, `frc fix is offered: ${JSON.stringify(actions)}`);
  const edit = actions[0].edit.changes[uri('a.fahr')][0];
  ok(edit.newText === '    panic i64 x = 1;\n' && edit.range.start.line === 1, `the fix adds the ; ${JSON.stringify(edit)}`);
  ok(fs.readFileSync(path.join(dir, 'a.fahr'), 'utf8') === 'ngc void f() {\n    panic i64 x = 1\n}\n', 'the file itself is not changed');

  // Saved right, the error goes. frc may still warn about the program: only errors are counted.
  d = await save('a.fahr', 'ngc void f() {\n    panic i64 x = 1;\n}\n');
  ok(!d.some(x => x.severity === 1), `no error once it is right: ${JSON.stringify(d)}`);

  // An error with choices, with carets three wide.
  d = await save('a.fahr', 'ngc void f() {\n    i64 x = 1;\n}\n');
  ok(d.length === 1 && d[0].range.start.character === 4 && d[0].range.end.character === 7, `i64 is underlined: ${JSON.stringify(d[0] && d[0].range)}`);
  const choices = (await request('textDocument/codeAction', { textDocument: { uri: uri('a.fahr') }, range: d[0].range, context: { diagnostics: d } })).result;
  ok(choices.length === 5 && choices.every(c => !c.isPreferred) && choices[0].title.includes('panic'), `frc fix's choices: ${JSON.stringify(choices.map(c => c.title))}`);
  const bare = d.map(x => ({ range: x.range, message: x.message, severity: x.severity, source: x.source }));
  const again = (await request('textDocument/codeAction', { textDocument: { uri: uri('a.fahr') }, range: d[0].range, context: { diagnostics: bare } })).result;
  ok(again.length === 5, `the choices without the diagnostic's data: ${again.length}`);
  ok(choices[0].edit.changes[uri('a.fahr')][0].newText === '    panic i64 x = 1;\n', `the first choice writes panic: ${JSON.stringify(choices[0].edit)}`);

  // An error with neither a fix nor choices.
  d = await save('a.fahr', 'ngc void f() {\n    ret 1 +;\n}\n');
  const none = (await request('textDocument/codeAction', { textDocument: { uri: uri('a.fahr') }, range: d[0].range, context: { diagnostics: d } })).result;
  ok(d.length >= 1 && none.length === 0, `no fix where frc fix has none: ${JSON.stringify(d.map(x => x.message.split('\n')[0]))} ${JSON.stringify(none.map(c => c.title))}`);

  // fahr.config is checked as itself.
  d = await open('fahr.config', 'memory ngc all;\n');
  ok(d.length === 1 && d[0].message.includes('expected an option of fahr.config'), `fahr.config's error: ${JSON.stringify(d)}`);
  fs.unlinkSync(path.join(dir, 'fahr.config'));

  // Hover, from the reference; go to definition and the outline.
  const text = 'ngc panic i64 twice(panic i64 n) {\n    ret n * 2;\n}\n\nngc panic i64 main() {\n    ret twice(3);\n}\n';
  d = await save('a.fahr', text);
  const h = (await request('textDocument/hover', { textDocument: { uri: uri('a.fahr') }, position: { line: 0, character: 5 } })).result;
  ok(h && /overflow mode|panic/i.test(h.contents.value), `hover on panic: ${JSON.stringify(h)}`);
  const def = (await request('textDocument/definition', { textDocument: { uri: uri('a.fahr') }, position: { line: 5, character: 9 } })).result;
  ok(def && def[0].range.start.line === 0 && def[0].range.start.character === 14, `twice is defined on line 1: ${JSON.stringify(def)}`);
  // Scoped: a use of a parameter resolves to the parameter in its own function's header, not the top level.
  const pdef = (await request('textDocument/definition', { textDocument: { uri: uri('a.fahr') }, position: { line: 1, character: 8 } })).result;
  ok(pdef && pdef[0].range.start.line === 0 && pdef[0].range.start.character === 30, `n resolves to the parameter: ${JSON.stringify(pdef)}`);
  const syms = (await request('textDocument/documentSymbol', { textDocument: { uri: uri('a.fahr') } })).result;
  ok(syms.map(s => s.name).join(' ') === 'twice main', `the outline: ${JSON.stringify(syms.map(s => s.name))}`);

  // Hover on the program's own function: its kind and one-line signature, not the reference.
  const hs = (await request('textDocument/hover', { textDocument: { uri: uri('a.fahr') }, position: { line: 5, character: 9 } })).result;
  ok(hs && /\*\*twice\*\* — function/.test(hs.contents.value) && hs.contents.value.includes('ngc panic i64 twice(panic i64 n)'),
    `hover on twice shows its signature: ${JSON.stringify(hs)}`);
  // Capability advertised.
  ok(init.result.capabilities.completionProvider, 'completion is advertised');
  // Completion offers the file's own symbols (as functions) and the reference's words.
  const comp = (await request('textDocument/completion', { textDocument: { uri: uri('a.fahr') }, position: { line: 5, character: 8 } })).result;
  const labels = comp.map(c => c.label);
  const twice = comp.find(c => c.label === 'twice');
  ok(twice && twice.kind === 3 && labels.includes('main'), `completion offers the file's functions: ${JSON.stringify(labels.slice(0, 10))}`);
  ok(labels.some(l => ['panic', 'while', 'ret'].includes(l)), `completion offers the reference's words: ${JSON.stringify(labels.slice(0, 20))}`);

  // microFahr through mfc, and nanoFahr assembly through nfas.
  d = await open('b.mfahr', 'i64 main() {\n    i64 x = 1\n    ret x;\n}\n');
  ok(d.length === 1 && d[0].source === 'mfc' && d[0].range.start.line === 2, `mfc's error: ${JSON.stringify(d)}`);
  d = await open('c.nfahr', '.code\n  li r1, 5\n  frob r1\n');
  ok(d.length === 1 && d[0].source === 'nfas' && d[0].range.start.line === 2, `nfas's error: ${JSON.stringify(d)}`);
  const hn = (await request('textDocument/hover', { textDocument: { uri: uri('c.nfahr') }, position: { line: 1, character: 3 } })).result;
  ok(hn && hn.contents.value.includes('imm'), `hover on li: ${JSON.stringify(hn)}`);

  await request('shutdown', null);
  notify('exit', null);
  console.log(`fahr-lsp: ${passed} checks passed`);
}

main().then(() => { fs.rmSync(dir, { recursive: true, force: true }); }, e => {
  console.error(e.message);
  console.error(notes.filter(n => n.method === 'window/logMessage' || n.method === 'window/showMessage').map(n => n.params.message).join('\n'));
  server.kill();
  process.exit(1);
});
