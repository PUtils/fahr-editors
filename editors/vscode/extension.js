// The Fahr extension: starts fahr-lsp for the five languages, and runs frc build, check, prove, hol and asm, and the HOL4 check, as tasks whose
// problems go to the Problems pane.
'use strict';
const vscode = require('vscode');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');

const LANGUAGES = ['fahr', 'fahr-config', 'mfahr', 'nfahr', 'fp'];
let client;

function config() {
  return vscode.workspace.getConfiguration('fahr');
}

function serverPath(context) {
  const set = config().get('server');
  if (set) return set;
  const inside = context.asAbsolutePath(path.join('server', 'fahr-lsp.js'));
  return fs.existsSync(inside) ? inside : context.asAbsolutePath(path.join('..', '..', 'lsp', 'fahr-lsp.js'));
}

function options() {
  const c = config();
  const out = {};
  for (const k of ['frc', 'mfc', 'nfas', 'holdir', 'fahrRepo', 'microFahrRepo', 'nanoFahrRepo']) if (c.get(k)) out[k] = c.get(k);
  return out;
}

// Where fahr-lsp finds the tools and repositories for a file, so that the commands use the same ones as the diagnostics.
function tools(context, file) {
  const env = { ...process.env };
  const o = options();
  for (const k of ['frc', 'mfc', 'nfas']) if (o[k]) env['FAHR_' + k.toUpperCase()] = o[k];
  const r = cp.spawnSync(process.execPath, [serverPath(context), 'tools', file], { env, encoding: 'utf8' });
  const found = {};
  for (const line of (r.stdout || '').split('\n')) {
    const m = /^(\w+): (.*)$/.exec(line);
    if (m && m[2] !== 'not found') found[m[1]] = m[2];
  }
  return found;
}

function activeFile(languages) {
  const e = vscode.window.activeTextEditor;
  if (!e || !languages.includes(e.document.languageId)) {
    vscode.window.showWarningMessage('Open a Fahr file first.');
    return null;
  }
  return e.document;
}

async function task(name, command, args, cwd, env) {
  const exec = new vscode.ShellExecution(command, args, { cwd, env });
  const t = new vscode.Task({ type: 'shell', fahr: name }, vscode.TaskScope.Workspace, name, 'fahr', exec, ['$frc']);
  t.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  return vscode.tasks.executeTask(t);
}

function holEnv() {
  const h = config().get('holdir');
  return h ? { HOLDIR: h } : undefined;
}

async function show(context, sub, language) {
  const doc = activeFile(['fahr']);
  if (!doc) return;
  await doc.save();
  const frc = tools(context, doc.fileName).frc;
  if (!frc) return vscode.window.showErrorMessage('frc was not found: set fahr.frc.');
  cp.execFile(frc, [sub, '--concise', path.basename(doc.fileName)], { cwd: path.dirname(doc.fileName), maxBuffer: 64 << 20 }, async (err, stdout, stderr) => {
    if (err && !stdout) return vscode.window.showErrorMessage(`frc ${sub}: ${(stderr || err.message).trim()}`);
    const out = await vscode.workspace.openTextDocument({ content: stdout, language });
    vscode.window.showTextDocument(out, { viewColumn: vscode.ViewColumn.Beside, preview: true });
  });
}

function activate(context) {
  const server = serverPath(context);
  client = new LanguageClient('fahr', 'Fahr',
    { run: { command: process.execPath, args: [server, '--stdio'], transport: TransportKind.stdio }, debug: { command: process.execPath, args: [server, '--stdio'] } },
    {
      documentSelector: LANGUAGES.map(language => ({ scheme: 'file', language })),
      initializationOptions: options(),
      synchronize: { configurationSection: 'fahr' },
    });
  client.start();
  context.subscriptions.push(client);

  const command = (name, fn) => context.subscriptions.push(vscode.commands.registerCommand(name, fn));
  const frcTask = (sub, extra) => async () => {
    const doc = activeFile(['fahr']);
    if (!doc) return;
    await doc.save();
    const frc = tools(context, doc.fileName).frc;
    if (!frc) return vscode.window.showErrorMessage('frc was not found: set fahr.frc.');
    return task(`frc ${sub}`, frc, [sub, '--concise', path.basename(doc.fileName), ...(extra || [])], path.dirname(doc.fileName), holEnv());
  };
  command('fahr.build', frcTask('build'));
  command('fahr.check', frcTask('check'));
  command('fahr.prove', async () => {
    const doc = activeFile(['fahr']);
    if (!doc) return;
    await doc.save();
    const env = { ...(holEnv() || {}) };
    const frc = tools(context, doc.fileName).frc;
    if (frc) env.FAHR_FRC = frc;
    return task('frc prove', process.execPath, [server, 'prove', path.basename(doc.fileName)], path.dirname(doc.fileName), env);
  });
  command('fahr.holCheck', async () => {
    const doc = activeFile(['fahr']);
    if (!doc) return;
    await doc.save();
    const fahr = tools(context, doc.fileName).Fahr;
    if (!fahr) return vscode.window.showErrorMessage('The Fahr repository was not found: set fahr.fahrRepo.');
    return task('HOL4 check', 'python3', [path.join(fahr, 'hol', 'check', 'check.py'), doc.fileName], path.dirname(doc.fileName), holEnv());
  });
  command('fahr.hol', () => show(context, 'hol', 'sml'));
  command('fahr.asm', () => show(context, 'asm', 'nfahr'));
  command('fahr.fix', async () => {
    const doc = activeFile(['fahr', 'fahr-config']);
    if (!doc) return;
    await doc.save();
    const first = vscode.languages.getDiagnostics(doc.uri).find(d => d.source === 'frc' && d.severity === vscode.DiagnosticSeverity.Error);
    if (!first) return vscode.window.showInformationMessage('frc has no error here.');
    const actions = await vscode.commands.executeCommand('vscode.executeCodeActionProvider', doc.uri, first.range, vscode.CodeActionKind.QuickFix.value);
    const fix = (actions || []).find(a => a.title.startsWith('frc fix'));
    if (!fix) return vscode.window.showInformationMessage('frc fix has no fix for this; the error says what you can do.');
    await vscode.workspace.applyEdit(fix.edit);
  });
}

function deactivate() {
  return client ? client.stop() : undefined;
}

module.exports = { activate, deactivate };
