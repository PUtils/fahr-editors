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

// A task, in the workspace folder the file is in, so that its problems go to the Problems pane. VS Code runs no task, and starts no
// terminal, in a window with no folder open: a file opened on its own has the command run here, its output in the Fahr output channel and
// its problems in fahr-lsp's diagnostics. Either way the command gives the exit code once it is known.
let channel;
async function task(doc, name, command, args, cwd, env) {
  const folder = vscode.workspace.getWorkspaceFolder(doc.uri);
  if (!folder) {
    channel = channel || vscode.window.createOutputChannel('Fahr');
    channel.clear();
    channel.show(true);
    channel.appendLine(`> ${name}`);
    return new Promise(resolve => {
      const p = cp.spawn(command, args, { cwd, env: { ...process.env, ...(env || {}) } });
      p.stdout.on('data', d => channel.append(String(d)));
      p.stderr.on('data', d => channel.append(String(d)));
      p.on('error', e => { channel.appendLine(`${name}: ${e.message}`); resolve(-1); });
      p.on('close', code => { channel.appendLine(`${name}: exit ${code}`); resolve(code); });
    });
  }
  const exec = new vscode.ProcessExecution(command, args, { cwd, env: env ? { ...process.env, ...env } : undefined });
  const t = new vscode.Task({ type: 'fahr', task: name }, folder, name, 'fahr', exec, ['$frc']);
  t.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  const ended = new Promise(resolve => {
    const l = vscode.tasks.onDidEndTaskProcess(e => { if (e.execution.task === t || e.execution.task.name === name) { l.dispose(); resolve(e.exitCode); } });
  });
  await vscode.tasks.executeTask(t);
  return ended;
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
    return task(doc, `frc ${sub}`, frc, [sub, '--concise', path.basename(doc.fileName), ...(extra || [])], path.dirname(doc.fileName), holEnv());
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
    return task(doc, 'frc prove', process.execPath, [server, 'prove', path.basename(doc.fileName)], path.dirname(doc.fileName), env);
  });
  command('fahr.holCheck', async () => {
    const doc = activeFile(['fahr']);
    if (!doc) return;
    await doc.save();
    const fahr = tools(context, doc.fileName).Fahr;
    if (!fahr) return vscode.window.showErrorMessage('The Fahr repository was not found: set fahr.fahrRepo.');
    return task(doc, 'HOL4 check', 'python3', [path.join(fahr, 'hol', 'check', 'check.py'), doc.fileName], path.dirname(doc.fileName), holEnv());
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
    const fixes = (actions || []).filter(a => a.title.startsWith('frc fix') && a.edit);
    if (!fixes.length) return vscode.window.showInformationMessage('frc fix has no fix for this; the error says what you can do.');
    let fix = fixes.find(a => a.isPreferred);
    if (!fix) {
      const picked = await vscode.window.showQuickPick(fixes.map(a => ({ label: a.title.replace(/^frc fix, /, ''), action: a })),
        { placeHolder: 'frc fix: this needs a choice' });
      if (!picked) return;
      fix = picked.action;
    }
    await vscode.workspace.applyEdit(fix.edit);
  });

  // The debugger: fahr-dap over nanoFahr's nfdbg, which goes back as well as forward.
  context.subscriptions.push(vscode.debug.registerDebugConfigurationProvider('fahr', {
    resolveDebugConfiguration(folder, config) {
      if (!config.type && !config.request) {
        // F5 with no launch.json: the file open.
        const doc = activeFile(['fahr', 'nfahr']);
        if (!doc) return undefined;
        Object.assign(config, { type: 'fahr', request: 'launch', name: 'Debug the file open', program: doc.fileName, stopOnEntry: true });
      }
      if (!config.program) config.program = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.document.fileName : '';
      for (const k of ['nfdbg', 'nfrun', 'nfas', 'frc']) if (!config[k] && config_(k)) config[k] = config_(k);
      return config;
    },
  }));
  context.subscriptions.push(vscode.debug.registerDebugAdapterDescriptorFactory('fahr', {
    createDebugAdapterDescriptor() {
      // VS Code's own node: the extension host's executable, run as node.
      return new vscode.DebugAdapterExecutable(process.execPath, [dapPath(context)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    },
  }));
  // Run: the same adapter with noDebug, as Ctrl+F5 does: built, run straight through, its output and exit value in the Debug Console.
  command('fahr.run', async () => {
    const doc = activeFile(['fahr', 'nfahr']);
    if (!doc) return;
    await doc.save();
    return vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(doc.uri),
      { type: 'fahr', request: 'launch', name: `Run ${path.basename(doc.fileName)}`, program: doc.fileName }, { noDebug: true });
  });
  command('fahr.debug', async () => {
    const doc = activeFile(['fahr', 'nfahr']);
    if (!doc) return;
    await doc.save();
    return vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(doc.uri),
      { type: 'fahr', request: 'launch', name: `Debug ${path.basename(doc.fileName)}`, program: doc.fileName, stopOnEntry: true });
  });
}

function config_(key) {
  return config().get(key);
}

function dapPath(context) {
  const inside = context.asAbsolutePath(path.join('server', 'fahr-dap.js'));
  return fs.existsSync(inside) ? inside : context.asAbsolutePath(path.join('..', '..', 'dap', 'fahr-dap.js'));
}

function deactivate() {
  return client ? client.stop() : undefined;
}

module.exports = { activate, deactivate };
