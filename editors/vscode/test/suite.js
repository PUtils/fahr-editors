// Runs inside VS Code, with this folder as the extension under development (see run.sh): opens Fahr, microFahr and assembly files, and checks
// what the extension and fahr-lsp give in the editor itself.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vscode = require('vscode');

const dir = fs.realpathSync(process.env.FAHR_TEST_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-vscode-test-')));
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; console.log('  ok: ' + what.split(':')[0]); };

function waitFor(what, fn, ms = 30000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = async () => {
      let v;
      try { v = await fn(); } catch { v = undefined; }
      if (v) return resolve(v);
      if (Date.now() - start > ms) return reject(new Error('timed out waiting for ' + what));
      setTimeout(tick, 200);
    };
    tick();
  });
}

async function open(name, text) {
  const file = path.join(dir, name);
  if (text !== undefined) fs.writeFileSync(file, text);
  const doc = await vscode.workspace.openTextDocument(file);
  await vscode.window.showTextDocument(doc);
  return doc;
}

// VS Code adds actions of its own (Fix, Explain); only fahr-lsp's are counted.
const quickFixes = async (doc, range) => (await vscode.commands.executeCommand('vscode.executeCodeActionProvider', doc.uri, range,
  vscode.CodeActionKind.QuickFix.value)).filter(a => a.title.startsWith('frc fix'));
const diagnostics = doc => vscode.languages.getDiagnostics(doc.uri).filter(d => d.source !== undefined);

async function run() {
  const ext = vscode.extensions.getExtension('fahr.fahr');
  ok(ext, 'the extension is installed');
  await ext.activate();

  // The languages, by file name.
  const langs = await vscode.languages.getLanguages();
  ok(['fahr', 'fahr-config', 'mfahr', 'nfahr', 'fp'].every(l => langs.includes(l)), `the five languages are known: ${langs.filter(l => /fahr|fp/.test(l))}`);
  const cmds = await vscode.commands.getCommands(true);
  ok(['fahr.build', 'fahr.check', 'fahr.prove', 'fahr.holCheck', 'fahr.hol', 'fahr.asm', 'fahr.fix'].every(c => cmds.includes(c)), 'the commands are there');

  // A right program: Fahr's own example, with no diagnostics once checked.
  const life = await vscode.workspace.openTextDocument(path.join(process.env.FAHR, 'examples', 'life.fahr'));
  await vscode.window.showTextDocument(life);
  ok(life.languageId === 'fahr', `life.fahr is Fahr: ${life.languageId}`);

  // An error frc can fix, as a preferred quick fix, applied as an edit.
  let doc = await open('a.fahr', 'ngc void f() {\n    panic i64 x = 1\n}\n');
  ok(doc.languageId === 'fahr', 'a.fahr is Fahr');
  let d = await waitFor('frc\'s diagnostics', () => { const x = diagnostics(doc); return x.length ? x : null; });
  ok(d.length === 1 && d[0].source === 'frc' && d[0].severity === vscode.DiagnosticSeverity.Error && d[0].range.start.line === 2,
    `frc's error is on line 3: ${JSON.stringify(d.map(x => [x.source, x.range.start.line, x.message.split('\n')[0]]))}`);
  const code = typeof d[0].code === 'object' ? d[0].code.value : d[0].code;
  ok(/^F\d+$/.test(String(code)) && typeof d[0].code === 'object' && /grammar\.md/.test(String(d[0].code.target)), `the code links to the reference: ${JSON.stringify(d[0].code)}`);
  let actions = await quickFixes(doc, d[0].range);
  ok(actions.length === 1 && actions[0].isPreferred && actions[0].title.startsWith('frc fix'), `frc fix is the quick fix: ${actions.map(a => a.title)}`);
  await vscode.workspace.applyEdit(actions[0].edit);
  ok(doc.getText() === 'ngc void f() {\n    panic i64 x = 1;\n}\n', `the fix adds the ;: ${JSON.stringify(doc.getText())}`);
  await doc.save();
  // frc may still warn about the program: only errors are counted.
  await waitFor('the error to go on save', () => !diagnostics(doc).some(x => x.severity === vscode.DiagnosticSeverity.Error));
  ok(true, 'saved, the error goes');

  // An error that needs a choice: one quick fix for each.
  doc = await open('b.fahr', 'ngc void f() {\n    i64 x = 1;\n}\n');
  d = await waitFor('frc\'s diagnostics', () => { const x = diagnostics(doc); return x.length ? x : null; });
  ok(d[0].range.start.character === 4 && d[0].range.end.character === 7, `i64 is underlined: ${JSON.stringify(d[0].range)}`);
  actions = await quickFixes(doc, d[0].range);
  ok(actions.length === 5 && !actions.some(a => a.isPreferred), `five choices: ${actions.map(a => a.title)}`);

  // Hover from the reference, go to definition, the outline.
  doc = await open('c.fahr', 'ngc panic i64 twice(panic i64 n) {\n    ret n * 2;\n}\n\nngc panic i64 main() {\n    ret twice(3);\n}\n');
  const hovers = await vscode.commands.executeCommand('vscode.executeHoverProvider', doc.uri, new vscode.Position(0, 5));
  const hoverText = hovers.flatMap(h => h.contents.map(c => c.value || c)).join('\n');
  ok(/panic|overflow/i.test(hoverText), `hover on panic: ${hoverText.slice(0, 80)}`);
  const defs = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', doc.uri, new vscode.Position(5, 9));
  ok(defs.length && (defs[0].range || defs[0].targetRange).start.line === 0, `twice is defined on line 1: ${JSON.stringify(defs)}`);
  const syms = await vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', doc.uri);
  ok(syms.map(s => s.name).join(' ') === 'twice main', `the outline: ${syms.map(s => s.name)}`);

  // fahr.config, microFahr and the assembly, each through its own tool.
  doc = await open('fahr.config', 'memory ngc all;\n');
  ok(doc.languageId === 'fahr-config', `fahr.config: ${doc.languageId}`);
  d = await waitFor('fahr.config\'s error', () => { const x = diagnostics(doc); return x.length ? x : null; });
  ok(d[0].message.includes('fahr.config'), `fahr.config's error: ${d[0].message.split('\n')[0]}`);
  await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
  fs.unlinkSync(path.join(dir, 'fahr.config'));
  doc = await open('d.mfahr', 'i64 main() {\n    i64 x = 1\n    ret x;\n}\n');
  ok(doc.languageId === 'mfahr', 'd.mfahr is microFahr');
  d = await waitFor('mfc\'s diagnostics', () => { const x = diagnostics(doc); return x.length ? x : null; });
  ok(d[0].source === 'mfc' && d[0].range.start.line === 2, `mfc's error: ${JSON.stringify(d.map(x => [x.source, x.range.start.line]))}`);
  doc = await open('e.nfahr', '.code\n  li r1, 5\n  frob r1\n');
  ok(doc.languageId === 'nfahr', 'e.nfahr is the assembly');
  d = await waitFor('nfas\'s diagnostics', () => { const x = diagnostics(doc); return x.length ? x : null; });
  ok(d[0].source === 'nfas' && d[0].range.start.line === 2, `nfas's error: ${JSON.stringify(d.map(x => [x.source, x.range.start.line]))}`);
  doc = await open('f.fp', 'theorem t: true;\n');
  ok(doc.languageId === 'fp', 'f.fp is the prover\'s language');

  // The frc check command: as a task with a folder open, and on its own with a file opened on its own. Its exit code.
  await open('a.fahr');
  const exit = await vscode.commands.executeCommand('fahr.check');
  ok(exit === 0, `frc check passes on the fixed file, ${vscode.workspace.workspaceFolders ? 'as a task' : 'with its output in the Fahr channel'}: exit ${exit}`);

  // The debugger: a breakpoint set in the editor, the end of the program, and a step back from it.
  if (process.env.FAHR_NFDBG) {
    const prog = path.join(dir, 'count.nfahr');
    fs.writeFileSync(prog, '.mem 16\n.code\n        li r1, 5\n        li r2, 0\n        li r3, 1\nloop:   add r2, r2, r3\n        sub r1, r1, r3\n        bnz r1, loop\n        halt r2\n');
    const seen = [];
    const tracker = vscode.debug.registerDebugAdapterTrackerFactory('fahr', { createDebugAdapterTracker: () => ({ onDidSendMessage: m => seen.push(m) }) });
    const stops = () => seen.filter(m => m.type === 'event' && m.event === 'stopped');
    const bp = new vscode.SourceBreakpoint(new vscode.Location(vscode.Uri.file(prog), new vscode.Position(5, 0)));
    vscode.debug.addBreakpoints([bp]);
    const started = await vscode.debug.startDebugging(vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0],
      { type: 'fahr', request: 'launch', name: 'count', program: prog, stopOnEntry: false });
    ok(started, 'the debugger starts');
    await waitFor('the breakpoint', () => stops().length >= 1);
    ok(stops()[0].body.reason === 'breakpoint', `it stops at the breakpoint: ${JSON.stringify(stops()[0].body)}`);
    const session = vscode.debug.activeDebugSession;
    let frame = (await session.customRequest('stackTrace', { threadId: 1 })).stackFrames[0];
    ok(frame.line === 6 && frame.source.path === prog, `on line 6: ${JSON.stringify(frame)}`);
    vscode.debug.removeBreakpoints([bp]);
    await waitFor('the breakpoint to go', async () => (await session.customRequest('setBreakpoints', { source: { path: prog }, breakpoints: [] })) && true);
    await session.customRequest('continue', { threadId: 1 });
    await waitFor('the end', () => stops().some(m => /halted with 5/.test(m.body.text || '')));
    ok(true, 'it runs to its end: halted with 5');
    const before = stops().length;
    await session.customRequest('stepBack', { threadId: 1 });
    await waitFor('the step back', () => stops().length > before);
    frame = (await session.customRequest('stackTrace', { threadId: 1 })).stackFrames[0];
    ok(frame.line === 8, `a step back from the end is on line 8: ${frame.line}`);
    await vscode.debug.stopDebugging(session);
    tracker.dispose();
  }

  // Run, without the debugger: Fahr: Run on a program that prints, its output and its exit value in the Debug Console.
  if (process.env.FAHR_NFRUN) {
    const prog = path.join(dir, 'hello.nfahr');
    fs.writeFileSync(prog, '.mem 64\n.io 64\n.data\nmsg:    .ascii "Hello from nanoFahr\\n"\nend:\n.code\n        li r1, msg\n        li r2, end\n        li r3, 0\n        li r4, 0\n        li r5, 0\n        hostio 1\n        li r0, 7\n        halt r0\n');
    const seen = [];
    const tracker = vscode.debug.registerDebugAdapterTrackerFactory('fahr', { createDebugAdapterTracker: () => ({ onDidSendMessage: m => seen.push(m) }) });
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(prog));
    await vscode.commands.executeCommand('fahr.run');
    await waitFor('the run to end', () => seen.some(m => m.type === 'event' && m.event === 'exited'));
    const out = seen.filter(m => m.type === 'event' && m.event === 'output').map(m => m.body.output).join('');
    ok(out.includes('Hello from nanoFahr'), `Fahr: Run shows the program's output: ${JSON.stringify(out)}`);
    ok(/hello\.nfahr halted with 7/.test(out), `and its exit value: ${JSON.stringify(out)}`);
    ok(!seen.some(m => m.type === 'event' && m.event === 'stopped'), 'it does not stop in the debugger');
    tracker.dispose();
  }

  console.log(`vscode: ${passed} checks passed`);
}

module.exports = { run };
