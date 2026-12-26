#!/usr/bin/env node
// fahr-lsp: a language server for Fahr, microFahr, nanoFahr assembly and the prover's language. It has no dependencies but Node.
//
// Its diagnostics are the compilers' own: frc check for .fahr, .ifahr and fahr.config, mfc --check for .mfahr, nfas for .nfahr. They are run on
// the file as saved, when it is opened and each time it is saved. A quick fix is frc fix's change, made with frc's own fix tables. Hover shows a
// program's own symbol (a function, type, label or global) with its signature, or else a word's entry in the reference. Go to definition and the
// outline come from the declarations in the open files and their folders; completion offers those symbols and the reference's words.
//
//   fahr-lsp [--stdio]            runs the server on stdin and stdout
//   fahr-lsp prove FILE           runs frc prove FILE, and prints each function left open as FILE:LINE:COL: warning: ..., for an editor's problems
//   fahr-lsp tools [FILE]         prints the tools and documentation it found, for FILE's folder
//
// Where the tools are: initializationOptions or the settings fahr.frc, fahr.mfc and fahr.nfas; else FAHR_FRC, FAHR_MFC and FAHR_NFAS; else frc, mfc
// and nfas on PATH; else frc/frc in a folder above the file, and the build/ folders of microFahr and nanoFahr next to the Fahr repository.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

// ---------- Where the tools are ----------

let settings = {};

function executable(p) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function onPath(name) {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (dir && executable(path.join(dir, name))) return path.join(dir, name);
  }
  return null;
}

function expand(p) {
  return p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

function above(start, test) {
  let dir = start;
  for (;;) {
    const found = test(dir);
    if (found) return found;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

// The Fahr repository: one whose frc/frc and docs/grammar.md are there.
function fahrRepoAbove(dir) {
  return above(dir, d => (executable(path.join(d, 'frc', 'frc')) && fs.existsSync(path.join(d, 'docs', 'grammar.md')) ? d : null));
}

function tool(name, fileDir) {
  const set = expand(settings[name]);
  if (set) return set;
  const env = process.env['FAHR_' + name.toUpperCase()];
  if (env) return env;
  const found = onPath(name);
  if (found) return found;
  const fahr = fahrRepoAbove(fileDir || process.cwd()) || repoFromSettings('Fahr');
  if (name === 'frc' && fahr) return path.join(fahr, 'frc', 'frc');
  const roots = [];
  for (const r of ['microFahr', 'nanoFahr']) {
    const repo = repoFromSettings(r) || (fahr && path.join(path.dirname(fahr), r));
    if (repo) roots.push(path.join(repo, 'build', name));
  }
  if (fileDir) above(fileDir, d => { roots.push(path.join(d, 'build', name)); return null; });
  return roots.find(executable) || null;
}

function repoFromSettings(name) {
  const key = { Fahr: 'fahrRepo', microFahr: 'microFahrRepo', nanoFahr: 'nanoFahrRepo' }[name];
  return settings[key] ? expand(settings[key]) : null;
}

// The repositories, for their documentation: from the settings, or from where the tools are.
function repo(name, fileDir) {
  const set = repoFromSettings(name);
  if (set) return set;
  const real = p => { try { return fs.realpathSync(p); } catch { return null; } };
  let fahr = fahrRepoAbove(fileDir || process.cwd());
  const frc = tool('frc', fileDir);
  if (!fahr && frc) {
    const r = real(frc);
    if (r && path.basename(path.dirname(r)) === 'frc') fahr = path.dirname(path.dirname(r));
  }
  if (name === 'Fahr') return fahr;
  const fromTool = (t) => {
    const p = tool(t, fileDir);
    const r = p && real(p);
    return r && path.basename(path.dirname(r)) === 'build' ? path.dirname(path.dirname(r)) : null;
  };
  const candidates = [];
  if (name === 'microFahr') candidates.push(fromTool('mfc'));
  if (name === 'nanoFahr') candidates.push(fromTool('nfas'));
  if (fahr) candidates.push(path.join(path.dirname(fahr), name));
  const page = { microFahr: path.join('docs', 'reference', 'README.md'), nanoFahr: path.join('docs', 'assembly.md') }[name];
  return candidates.find(c => c && fs.existsSync(path.join(c, page))) || null;
}

// ---------- Running a tool ----------

function run(cmd, args, cwd, timeoutMs, extraEnv) {
  return new Promise(resolve => {
    // A fahr.config can ask frc to write a log of what it says; FRC_LOG=no keeps the editor's runs out of it, as frc fix does.
    const env = { ...process.env, FRC_LOG: 'no', ...(extraEnv || {}) };
    if (settings.holdir) env.HOLDIR = expand(settings.holdir);
    cp.execFile(cmd, args, { cwd, env, timeout: timeoutMs || 60000, maxBuffer: 16 << 20 }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, stdout: String(stdout), stderr: String(stderr), error: err && typeof err.code !== 'number' ? err.message : null });
    });
  });
}

// ---------- The kinds of file ----------

function kind(file) {
  const base = path.basename(file);
  if (base === 'fahr.config') return 'config';
  const ext = path.extname(file);
  return { '.fahr': 'fahr', '.ifahr': 'fahr', '.mfahr': 'mfahr', '.nfahr': 'nfahr', '.fp': 'fp' }[ext] || null;
}

// ---------- What the compilers say ----------

const SHORT = /^(.+?):(\d+):(\d+): (error|warning): (.*)$/;

// frc's long form: a report per message, in the order of the short form. Each has the line, carets under the token, the reason and what to do.
function longReports(text) {
  const out = [];
  let cur = null;
  for (const line of text.split('\n')) {
    const head = /^line (\d+) in (.+) has (an error!|a warning)$/.exec(line);
    if (head) {
      cur = { lines: [], width: 0 };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    if (/^\s*\^+\s*$/.test(line) && !cur.width) cur.width = line.trim().length;
    else cur.lines.push(line);
  }
  for (const r of out) {
    // What follows the second rule of dashes: the reason, and what can be done.
    const parts = r.lines.join('\n').split(/^-{5,}$/m);
    r.detail = parts.slice(2).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return out;
}

// frc check --json: each error and warning as a JSON object on a line, with where it starts and ends, its code, the reason, what to do, and
// frc fix's change or choices as edits. Where frc does not take --json, the short and long forms are read instead.
async function frcDiagnostics(file) {
  const frc = tool('frc', path.dirname(file));
  if (!frc) return { error: 'frc was not found: set fahr.frc, or put frc on PATH' };
  const dir = path.dirname(file);
  const name = path.basename(file);
  const json = await run(frc, ['check', '--json', name], dir);
  if (json.error) return { error: `frc: ${json.error}` };
  const objects = [];
  for (const line of (json.stdout + json.stderr).split('\n')) {
    try { const o = JSON.parse(line); if (o && typeof o.line === 'number') objects.push(o); } catch { /* not a report */ }
  }
  if (objects.length || json.code === 0) return { diags: objects.map(o => fromJson(o, dir, frc)) };
  const [short, long] = await Promise.all([run(frc, ['check', '--concise', name], dir), run(frc, ['check', name], dir)]);
  if (short.error) return { error: `frc: ${short.error}` };
  const reports = longReports(long.stdout + long.stderr);
  const diags = [];
  let i = 0;
  for (const line of (short.stdout + short.stderr).split('\n')) {
    const m = SHORT.exec(line);
    if (!m) {
      if (line.startsWith('frc: ')) return { error: line };
      continue;
    }
    const r = reports[i++] || { width: 0, detail: '' };
    diags.push({
      file: path.resolve(dir, m[1]), line: +m[2] - 1, col: +m[3] - 1, width: r.width,
      severity: m[4] === 'error' ? 1 : 2, message: m[5] + (r.detail ? '\n\n' + r.detail : ''), source: 'frc', short: m[5],
    });
  }
  return { diags };
}

function fromJson(o, dir, frc) {
  const lines = [o.message];
  const reason = [o.reason, o.because].filter(Boolean).join(' ');
  if (reason) lines.push('', 'The reason is, that ' + reason);
  const can = [];
  if (o.fix) can.push('frc fix changes it: the quick fix here');
  if (o.choices && o.choices.length) can.push(`frc fix has ${o.choices.length} choices for it: the quick fixes here`);
  for (const d of o.do || []) can.push(d);
  for (const n of o.notes || []) can.push(typeof n === 'string' ? n : JSON.stringify(n));
  if (o.code) can.push(`More about it: frc explain ${o.code}`);
  if (can.length) lines.push('', 'What you can do:', ...can.map(c => '* ' + c));
  let href;
  const see = (o.see || [])[0];
  if (see) {
    try { href = pathToUri(path.join(path.dirname(fs.realpathSync(frc)), '..', see.path.replace(/#.*/, ''))) + (see.path.includes('#') ? '#' + see.path.split('#')[1] : ''); } catch { /* no page */ }
  }
  const edits = [];
  if (o.fix) edits.push({ title: `frc fix: ${o.message}`, preferred: true, edits: o.fix.edits });
  for (const c of o.choices || []) edits.push({ title: `frc fix, ${c.label}`, preferred: false, edits: c.edits });
  return {
    file: path.resolve(dir, o.file), line: o.line - 1, col: o.column - 1, endLine: (o.end_line || o.line) - 1, endCol: o.end_column || o.column,
    severity: o.severity === 'error' ? 1 : 2, message: lines.join('\n'), source: 'frc', short: o.message, code: o.code, href, fixes: edits,
  };
}

async function mfcDiagnostics(file) {
  const mfc = tool('mfc', path.dirname(file));
  if (!mfc) return { error: 'mfc was not found: set fahr.mfc, or put mfc on PATH' };
  const dir = path.dirname(file);
  const r = await run(mfc, ['--check', path.basename(file)], dir);
  if (r.error) return { error: `mfc: ${r.error}` };
  const diags = [];
  let cur = null;
  for (const line of (r.stdout + r.stderr).split('\n')) {
    const m = SHORT.exec(line);
    if (m) {
      cur = { file: path.resolve(dir, m[1]), line: +m[2] - 1, col: +m[3] - 1, width: 0, severity: m[4] === 'error' ? 1 : 2, message: m[5], source: 'mfc' };
      diags.push(cur);
      continue;
    }
    const caret = /^\s*\|\s?(\s*)(\^+)/.exec(line);
    if (cur && caret) cur.width = caret[2].length;
    else if (cur && line.trim() && !/^\s*\d+ \|/.test(line)) cur.message += '\n' + line.trim();
  }
  return { diags };
}

async function nfasDiagnostics(file) {
  const nfas = tool('nfas', path.dirname(file));
  if (!nfas) return { error: 'nfas was not found: set fahr.nfas, or put nfas on PATH' };
  const out = path.join(os.tmpdir(), `fahr-lsp-${process.pid}.nfb`);
  const r = await run(nfas, [path.basename(file), '-o', out], path.dirname(file));
  try { fs.unlinkSync(out); } catch { /* nothing was written */ }
  if (r.error) return { error: `nfas: ${r.error}` };
  const diags = [];
  for (const line of (r.stdout + r.stderr).split('\n')) {
    const m = /^(.+?):(\d+): (.*)$/.exec(line);
    if (m) diags.push({ file: path.resolve(path.dirname(file), m[1]), line: +m[2] - 1, col: 0, width: -1, severity: 1, message: m[3], source: 'nfas' });
  }
  return { diags };
}

function diagnose(file) {
  switch (kind(file)) {
    case 'fahr': case 'config': return frcDiagnostics(file);
    case 'mfahr': return mfcDiagnostics(file);
    case 'nfahr': return nfasDiagnostics(file);
    default: return Promise.resolve({ diags: [] });
  }
}

// ---------- frc fix, without writing the file ----------
// frc fix takes the first error and asks reports.txt what can be done about it: a fix, which keeps what the program means, or choices, of which
// the programmer picks one. fix.awk makes each change. These are frc's own files; the change is read from fix.awk's output instead of being
// written into the file, so that the editor applies it as an edit the user can undo. frc fix itself also checks the changed file again, which
// means writing it; here the changes are offered unchecked, and the diagnostics on the next save say whether the error went.

const US = '\x1f';

async function frcFix(file) {
  const frc = tool('frc', path.dirname(file));
  if (!frc) return [];
  let dir;
  try { dir = path.dirname(fs.realpathSync(frc)); } catch { return []; }
  const [token, fixes, report, fixAwk, table] = ['token.awk', 'fixes.awk', 'report.awk', 'fix.awk', 'reports.txt'].map(f => path.join(dir, f));
  if (![token, fixes, report, fixAwk, table].every(f => fs.existsSync(f))) return [];
  const cwd = path.dirname(file);
  const check = await run(frc, ['check', '--concise', path.basename(file)], cwd, 0, { FRC_WIDE: '1' });
  const first = await pipe('awk', ['-f', token, '-f', fixes, '-f', report, '-v', 'form=fix', '-v', `table=${table}`,
    '-v', `grammar=${path.join(dir, '..', 'docs', 'grammar.md')}`], check.stdout + check.stderr, cwd);
  const lines = first.split('\n').filter(Boolean).map(l => l.split(US));
  if (!lines.length || lines[0].length < 6) return [];
  const [where, row, col, text, erow, ecol] = lines[0];
  const target = path.resolve(cwd, where);
  const out = [];
  for (const l of lines.slice(1)) {
    if (l[0] !== 'fix' && l[0] !== 'choose') continue;
    const [what, action, arg, label] = l;
    const fixed = await run('awk', ['-f', token, '-f', fixes, '-f', fixAwk, '-v', `action=${action}`, '-v', `arg=${arg || ''}`, '-v', `row=${row}`,
      '-v', `col=${col}`, '-v', `erow=${erow}`, '-v', `ecol=${ecol}`, '-v', `text=${text}`, target], cwd);
    if (fixed.code !== 0 || !fixed.stdout) continue;
    out.push({ file: target, text: fixed.stdout, preferred: what === 'fix', title: what === 'fix' ? `frc fix: ${text}` : `frc fix, ${label}` });
  }
  return out;
}

function pipe(cmd, args, input, cwd) {
  return new Promise(resolve => {
    const p = cp.spawn(cmd, args, { cwd, env: { ...process.env, LC_ALL: 'C' } });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.on('close', () => resolve(out));
    p.on('error', () => resolve(''));
    p.stdin.end(input);
  });
}

// The smallest run of whole lines that turns a into b, as one edit.
function lineEdit(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  let s = 0;
  while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let ex = x.length;
  let ey = y.length;
  while (ex > s && ey > s && x[ex - 1] === y[ey - 1]) { ex--; ey--; }
  if (s === x.length && s === y.length) return null;
  return { range: { start: { line: s, character: 0 }, end: { line: ex, character: 0 } }, newText: y.slice(s, ey).map(l => l + '\n').join('') };
}

// ---------- Declarations, for go to definition and the outline ----------

const NAME = '[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z_][A-Za-z0-9_]*)*';
const PATTERNS = {
  fahr: [
    [new RegExp(`^\\s*@(${NAME})\\s*\\(`), 14],
    [new RegExp(`^\\s*(?:lazy\\s+|ordered\\s+)?struct\\s+(${NAME})`), 23],
    [new RegExp(`^\\s*enum\\s+(${NAME})`), 10],
    [new RegExp(`^\\s*trait\\s+(${NAME})`), 11],
    [new RegExp(`^\\s*protocol\\s+(${NAME})`), 11],
    [new RegExp(`^\\s*(?:spec\\s+.*?|theorem\\s+|host\\s+.*?\\s)(${NAME})\\s*(?:<[^>]*>)?\\s*\\(`), 12],
    [new RegExp(`^\\s*pattern\\s+(${NAME})\\s*=`), 12],
    // A function: the words in front, its type, its name and its parameters.
    [new RegExp(`^\\s*(?:(?:recursive|unbound|gc|ngc|hot|nondet|wait|err|async|throws\\s*\\([^)]*\\))\\s+)+.*?\\b(${NAME})\\s*(?:<[^()]*>)?\\s*\\(`), 12],
  ],
  mfahr: [
    [new RegExp(`^\\s*@(${NAME})\\s*\\(`), 14],
    [new RegExp(`^struct\\s+(${NAME})`), 23],
    [new RegExp(`^host\\s+.*?\\b(${NAME})\\s*\\(`), 12],
    [new RegExp(`^(?:spec\\s+\\S+|theorem)\\s+(${NAME})\\s*\\(`), 12],
    [new RegExp(`^(?:modulo\\s+)?(?:[iu](?:8|16|32|64)|f64|bool|void|${NAME})(?:\\s+in\\s+\\S+)?(?:\\s*\\[[^\\]]*\\])*(?:\\s*\\*|\\s+ptr)*\\s+(${NAME})\\s*\\(`), 12],
  ],
  nfahr: [[/^\s*([A-Za-z_][\w.]*):/, 20]],
  fp: [
    [new RegExp(`^(?:spec\\s+.*?\\s|theorem\\s+)(${NAME}'*)\\s*\\(`), 12],
    [new RegExp(`^struct\\s+(${NAME})`), 23],
  ],
  config: [],
};

function declarations(text, k) {
  const pats = PATTERNS[k] || [];
  const out = [];
  const lines = text.split('\n');
  let depth = 0;
  lines.forEach((line, row) => {
    for (const [re, symbolKind] of pats) {
      const m = re.exec(line);
      if (m && (depth === 0 || symbolKind === 14 || k === 'nfahr')) {
        out.push({ name: m[1], kind: symbolKind, line: row, col: m.index + m[0].lastIndexOf(m[1]) });
        break;
      }
    }
    if (k === 'fahr' || k === 'mfahr' || k === 'fp') {
      const code = line.replace(/\/\/.*$/, '').replace(/"(?:\\.|[^"\\])*"/g, '""');
      for (const c of code) { if (c === '{') depth++; else if (c === '}') depth = Math.max(0, depth - 1); }
    }
  });
  // A global's names, in a global block.
  if (k === 'fahr' || k === 'mfahr') {
    const g = /global\s*\{([^}]*)\}/g;
    let m;
    while ((m = g.exec(text))) {
      const start = text.slice(0, m.index + 'global'.length).split('\n').length - 1;
      m[1].split('\n').forEach((l, i) => {
        const d = new RegExp(`(${NAME})\\s*(?:=[^;]*)?;`).exec(l);
        if (d) out.push({ name: d[1], kind: 13, line: start + i, col: l.indexOf(d[1]) });
      });
    }
  }
  return out;
}

// ---------- Hover, from the reference ----------

const docCache = new Map();

function readDoc(p) {
  if (!docCache.has(p)) {
    try { docCache.set(p, fs.readFileSync(p, 'utf8')); } catch { docCache.set(p, null); }
  }
  return docCache.get(p);
}

// A page of microFahr's reference: its synopsis and its description, without the example.
function microPage(file) {
  const text = readDoc(file);
  if (!text) return null;
  const body = text.replace(/^<h1>.*<\/h1>\s*/s, '');
  const cut = body.search(/^## (Example|Examples|Notes|See also)/m);
  return (cut >= 0 ? body.slice(0, cut) : body).trim();
}

// Fahr's reference is one map: a table row per entry, with the words in its first cell.
function fahrEntries(readme) {
  const text = readDoc(readme);
  if (!text) return new Map();
  if (fahrEntries.cache && fahrEntries.cache.text === text) return fahrEntries.cache.map;
  const map = new Map();
  let section = '';
  for (const line of text.split('\n')) {
    const h = /^## (.*)/.exec(line);
    if (h) section = h[1];
    const row = /^\| (.*?) \| (.*?) \| (.*?) \|$/.exec(line);
    if (!row || row[1] === 'Entry' || /^-+$/.test(row[1].replace(/[|\s-]/g, '-'))) continue;
    const words = [...row[1].matchAll(/`([^`]+)`/g)].map(m => m[1]);
    const link = /\]\((https:\/\/github\.com\/PUtils\/microFahr\/blob\/main\/docs\/reference\/([\w-]+\.md))\)/.exec(row[1]);
    for (const w of words) for (const part of w.split(/[,\s]+/)) if (part && !map.has(part)) map.set(part, { entry: row[1], status: row[2], text: row[3], section, micro: link && link[2] });
  }
  fahrEntries.cache = { text, map };
  return map;
}

function microEntries(readme) {
  const text = readDoc(readme);
  const map = new Map();
  if (!text) return map;
  for (const m of text.matchAll(/^- \[(.*?)\]\(([\w-]+\.md)\)/gm)) {
    for (const w of m[1].matchAll(/`([^`]+)`/g)) for (const part of w[1].split(/[,\s]+/)) if (part && !map.has(part)) map.set(part, m[2]);
  }
  return map;
}

function assemblyEntries(page) {
  const text = readDoc(page);
  const map = new Map();
  if (!text) return map;
  for (const line of text.split('\n')) {
    const row = /^\| `([^|]*)` \| (.*) \|$/.exec(line);
    if (!row) continue;
    const words = row[1].split(/\s+/).filter(w => /^\.?[a-z][a-z0-9]*$/.test(w));
    for (const w of words) if (!map.has(w)) map.set(w, `\`${row[1]}\`\n\n${row[2]}`);
  }
  return map;
}

// Relative links of a page, as links to the files.
function absolute(markdown, base) {
  return markdown.replace(/\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g, (_, p, anchor) => `](${pathToUri(path.resolve(base, p))}${anchor || ''})`);
}

function hover(file, word) {
  const dir = path.dirname(file);
  const k = kind(file);
  if (k === 'fahr' || k === 'config') {
    const fahr = repo('Fahr', dir);
    if (!fahr) return null;
    const refDir = path.join(fahr, 'docs', 'reference');
    const e = fahrEntries(path.join(refDir, 'README.md')).get(word);
    if (!e) return null;
    let md = `**${e.entry}** — ${e.status} *(${e.section})*\n\n${e.text}`;
    const micro = repo('microFahr', dir);
    if (e.micro && micro) {
      const page = microPage(path.join(micro, 'docs', 'reference', e.micro));
      if (page) md += `\n\n---\n*In microFahr:*\n\n${absolute(page, path.join(micro, 'docs', 'reference'))}`;
    }
    return absolute(md, refDir);
  }
  if (k === 'mfahr') {
    const micro = repo('microFahr', dir);
    if (!micro) return null;
    const refDir = path.join(micro, 'docs', 'reference');
    const page = microEntries(path.join(refDir, 'README.md')).get(word);
    const text = page && microPage(path.join(refDir, page));
    return text ? absolute(text, refDir) : null;
  }
  if (k === 'nfahr') {
    const nano = repo('nanoFahr', dir);
    if (!nano) return null;
    const md = assemblyEntries(path.join(nano, 'docs', 'assembly.md')).get(word);
    return md ? absolute(md, path.join(nano, 'docs')) : null;
  }
  return null;
}

// ---------- The program's own symbols, for hover and completion ----------
// declarations() reads the raw source, so it works whatever a file does with @ definitions; frc tree, by contrast, is the checked and
// macro-expanded program, with no places. So symbol hover and completion are built on declarations(), and are the same for every file.

// A declaration's kind as a word, and as an LSP CompletionItemKind.
const KIND_WORD = { 10: 'enum', 11: 'trait', 12: 'function', 13: 'global', 14: 'label', 20: 'label', 23: 'struct' };
const COMPLETION_KIND = { 10: 13, 11: 8, 12: 3, 13: 6, 14: 21, 20: 21, 23: 22 }; // Enum, Interface, Function, Variable, Constant, Constant, Struct

// The line a declaration is on, without its comment or its opening brace: a one-line signature.
function signatureLine(text, line) {
  return (text.split('\n')[line] || '').replace(/\/\/.*$/, '').replace(/\s*\{\s*$/, '').trimEnd().replace(/^\s+/, '');
}

// A hover for a symbol the program itself declares, searched for as go to definition searches: the open file first, then its folder.
function symbolHover(uri, word) {
  const k = kind(uriToPath(uri));
  for (const u of candidates(uri)) {
    const text = textOf(u);
    for (const d of declarations(text, k)) {
      if (d.name !== word) continue;
      const label = KIND_WORD[d.kind] || 'symbol';
      const where = u === uri ? `line ${d.line + 1}` : `${path.basename(uriToPath(u))}:${d.line + 1}`;
      return `**${word}** — ${label}\n\n\`\`\`fahr\n${signatureLine(text, d.line)}\n\`\`\`\n\n*defined at ${where}*`;
    }
  }
  return null;
}

// The reference's words for a kind of file, each with the short text shown for it, for completion.
function referenceWords(file, k) {
  const dir = path.dirname(file);
  const out = new Map();
  if (k === 'fahr' || k === 'config') {
    const fahr = repo('Fahr', dir);
    if (fahr) for (const [w, e] of fahrEntries(path.join(fahr, 'docs', 'reference', 'README.md'))) out.set(w, e.text || '');
  } else if (k === 'mfahr') {
    const micro = repo('microFahr', dir);
    if (micro) for (const w of microEntries(path.join(micro, 'docs', 'reference', 'README.md')).keys()) out.set(w, '');
  } else if (k === 'nfahr') {
    const nano = repo('nanoFahr', dir);
    if (nano) for (const [w, md] of assemblyEntries(path.join(nano, 'docs', 'assembly.md'))) out.set(w, md);
  }
  return out;
}

// Completion: the program's own symbols first, then the reference's words. The symbols win where a name is both.
function completions(uri) {
  const file = uriToPath(uri);
  const k = kind(file);
  const items = [];
  const seen = new Set();
  for (const u of candidates(uri)) {
    for (const d of declarations(textOf(u), k)) {
      if (seen.has(d.name)) continue;
      seen.add(d.name);
      items.push({ label: d.name, kind: COMPLETION_KIND[d.kind] || 6, detail: KIND_WORD[d.kind] || 'symbol' });
    }
  }
  for (const [w, doc] of referenceWords(file, k)) {
    if (!/^[A-Za-z_]/.test(w) || seen.has(w)) continue;
    seen.add(w);
    const item = { label: w, kind: 14, detail: 'Fahr' }; // Keyword
    if (doc) item.documentation = { kind: 'markdown', value: doc };
    items.push(item);
  }
  return items;
}

// ---------- Scope: a function's parameters, for go to definition ----------
// The symbol layer above and this one are the symbol-index API that the handlers use: declarations() for the file's own symbols, and the
// parameters of the function around the cursor. Both read the source, so they hold whatever a file does with @ definitions. A later change can
// back this with `frc symbols` (declarations and references with their places, resolved by frc itself) without the handlers changing: the names
// resolved here would come from frc, which also brings locals, call sites and renaming that the source alone cannot resolve as surely.

function offsetOf(text, line, col) {
  const lines = text.split('\n');
  let off = 0;
  for (let i = 0; i < line && i < lines.length; i++) off += lines[i].length + 1;
  return off + col;
}

function lineColOf(text, off) {
  const upto = text.slice(0, off);
  const nl = upto.lastIndexOf('\n');
  return { line: (upto.match(/\n/g) || []).length, col: off - (nl + 1) };
}

// The line range of every top-level { } block, by brace depth, with comments and texts left out so their braces do not count.
function topLevelBlocks(text) {
  const out = [];
  let depth = 0, open = null;
  text.split('\n').forEach((line, row) => {
    const code = line.replace(/\/\/.*$/, '').replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'(?:\\.|[^'\\])*'/g, "''");
    for (const c of code) {
      if (c === '{') { if (depth === 0) open = row; depth++; }
      else if (c === '}') { depth = Math.max(0, depth - 1); if (depth === 0 && open !== null) { out.push({ open, end: row }); open = null; } }
    }
  });
  return out;
}

// The parameters of the function whose name is at declaration d: the names in the parentheses after the name, with where each is.
function parametersOf(text, d) {
  const start = offsetOf(text, d.line, d.col + d.name.length);
  const open = text.indexOf('(', start);
  if (open < 0) return [];
  let depth = 0, close = -1;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')' && --depth === 0) { close = i; break; }
  }
  if (close < 0) return [];
  const inner = text.slice(open + 1, close);
  const params = [];
  let d2 = 0, from = 0;
  for (let i = 0; i <= inner.length; i++) {
    const c = inner[i];
    if (c === '(' || c === '[' || c === '<') d2++;
    else if (c === ')' || c === ']' || c === '>') d2--;
    else if (i === inner.length || (c === ',' && d2 === 0)) { params.push([from, inner.slice(from, i)]); from = i + 1; }
  }
  const out = [];
  for (const [off, part] of params) {
    // The name is the last identifier of the parameter (after its type and any range or modifiers).
    const names = [...part.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)];
    if (!names.length) continue;
    const last = names[names.length - 1];
    out.push({ name: last[0], ...lineColOf(text, open + 1 + off + last.index) });
  }
  return out;
}

// A parameter named `name` of the function the cursor is in, if any: go to definition tries this before the top-level declarations.
function enclosingParameter(text, k, pos, name) {
  if (k !== 'fahr' && k !== 'mfahr') return null;
  const funcs = declarations(text, k).filter(d => d.kind === 12).sort((a, b) => a.line - b.line);
  const block = topLevelBlocks(text).find(b => pos.line >= b.open && pos.line <= b.end);
  if (!block) return null;
  let decl = null;
  for (const d of funcs) if (d.line <= block.open) decl = d; else break;
  if (!decl || pos.line < decl.line) return null;
  return parametersOf(text, decl).find(p => p.name === name) || null;
}

// ---------- The protocol ----------

function pathToUri(p) {
  return 'file://' + p.split(path.sep).map(encodeURIComponent).join('/').replace(/^\/\//, '/');
}

function uriToPath(uri) {
  return decodeURIComponent(uri.replace(/^file:\/\//, ''));
}

const docs = new Map(); // uri -> text
const published = new Map(); // uri of the file checked -> uris given diagnostics
const lastDiags = new Map(); // uri -> diagnostics, for code actions
const running = new Map(); // file -> a promise, so that one file is checked once at a time
let workspaceRoots = [];

// FAHR_LSP_TRACE=FILE, or the setting trace, appends a line to FILE for each message: what the editor asked, and how many diagnostics went
// to which file.
let TRACE = process.env.FAHR_LSP_TRACE;
function trace(dir, msg) {
  if (!TRACE) return;
  let what = msg.method || `reply ${msg.id}`;
  if (msg.method === 'textDocument/publishDiagnostics') what += ` ${msg.params.uri} ${msg.params.diagnostics.length}`;
  else if (msg.params && msg.params.textDocument) what += ` ${msg.params.textDocument.uri}`;
  else if (Array.isArray(msg.result)) what += ` ${msg.result.length} items`;
  try { fs.appendFileSync(TRACE, `${new Date().toISOString()} ${dir} ${what}\n`); } catch { /* no trace */ }
}

function send(msg) {
  trace('<-', msg);
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...msg }), 'utf8');
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
}

function notify(method, params) { send({ method, params }); }

function log(message) { notify('window/logMessage', { type: 3, message }); }

function textOf(uri) {
  if (docs.has(uri)) return docs.get(uri);
  try { return fs.readFileSync(uriToPath(uri), 'utf8'); } catch { return ''; }
}

function toRange(d, text) {
  const lines = text.split('\n');
  const line = Math.min(d.line, Math.max(0, lines.length - 1));
  const len = (lines[line] || '').length;
  if (d.endLine !== undefined) {
    const endLine = Math.min(Math.max(d.endLine, line), Math.max(0, lines.length - 1));
    const start = Math.min(d.col, len);
    let end = Math.min(d.endCol, (lines[endLine] || '').length);
    if (endLine === line && end <= start) end = Math.min(start + 1, Math.max(len, start + 1));
    return { start: { line, character: start }, end: { line: endLine, character: end } };
  }
  if (d.width < 0) return { start: { line, character: 0 }, end: { line, character: len } };
  const start = Math.min(d.col, len);
  let end = d.width > 0 ? start + d.width : start;
  if (end === start) {
    // Without carets: the word at the column, or one character.
    const m = /^[A-Za-z0-9_]+/.exec((lines[line] || '').slice(start));
    end = start + (m ? m[0].length : 1);
  }
  return { start: { line, character: start }, end: { line, character: Math.min(end, Math.max(len, start + 1)) } };
}

async function check(uri) {
  const file = uriToPath(uri);
  if (!kind(file) || !fs.existsSync(file)) return;
  const prev = running.get(file) || Promise.resolve();
  const next = prev.then(async () => {
    const result = await diagnose(file);
    if (result.error) {
      log(result.error);
      notify('window/showMessage', { type: 2, message: `fahr-lsp: ${result.error}` });
      return;
    }
    const byUri = new Map([[uri, []]]);
    for (const d of result.diags) {
      const u = pathToUri(d.file);
      if (!byUri.has(u)) byUri.set(u, []);
      const diag = { range: toRange(d, textOf(u)), severity: d.severity, source: d.source, message: d.message };
      if (d.code) diag.code = d.code;
      if (d.href) diag.codeDescription = { href: d.href };
      if (d.short || d.fixes) diag.data = { short: d.short, fixes: d.fixes };
      byUri.get(u).push(diag);
    }
    for (const u of published.get(uri) || []) if (!byUri.has(u)) byUri.set(u, []);
    for (const [u, diagnostics] of byUri) {
      lastDiags.set(u, diagnostics);
      notify('textDocument/publishDiagnostics', { uri: u, diagnostics });
    }
    published.set(uri, [...byUri.keys()]);
  }).catch(e => log(`fahr-lsp: ${e.stack || e}`));
  running.set(file, next);
  return next;
}

function wordAt(text, pos) {
  const line = text.split('\n')[pos.line] || '';
  const re = /@?[A-Za-z_.][A-Za-z0-9_]*(?:-[A-Za-z_][A-Za-z0-9_]*)*'*/g;
  let m;
  while ((m = re.exec(line))) {
    if (m.index <= pos.character && pos.character <= m.index + m[0].length) return m[0].replace(/^@/, '');
  }
  return null;
}

// Every file of the same kind in the folder and the open ones: what go to definition searches.
function candidates(uri) {
  const file = uriToPath(uri);
  const k = kind(file);
  const seen = new Set([uri]);
  const out = [uri];
  for (const u of docs.keys()) if (!seen.has(u) && kind(uriToPath(u)) === k) { seen.add(u); out.push(u); }
  const dirs = new Set([path.dirname(file), ...workspaceRoots]);
  for (const d of dirs) {
    let names = [];
    try { names = fs.readdirSync(d); } catch { continue; }
    for (const n of names) {
      const u = pathToUri(path.join(d, n));
      if (!seen.has(u) && kind(n) === k) { seen.add(u); out.push(u); }
    }
  }
  return out;
}

async function handle(msg) {
  trace('->', msg);
  const { id, method, params } = msg;
  const reply = result => send({ id, result });
  switch (method) {
    case 'initialize':
      settings = { ...(params.initializationOptions || {}) };
      if (settings.trace) TRACE = expand(settings.trace);
      workspaceRoots = (params.workspaceFolders || []).map(f => uriToPath(f.uri)).concat(params.rootUri ? [uriToPath(params.rootUri)] : []);
      return reply({
        capabilities: {
          textDocumentSync: { openClose: true, change: 1, save: { includeText: false } },
          hoverProvider: true,
          definitionProvider: true,
          documentSymbolProvider: true,
          completionProvider: { triggerCharacters: ['.'] },
          codeActionProvider: { codeActionKinds: ['quickfix'] },
        },
        serverInfo: { name: 'fahr-lsp', version: '0.1.0' },
      });
    case 'initialized':
      return;
    case 'shutdown':
      return reply(null);
    case 'exit':
      process.exit(0);
      return;
    case 'workspace/didChangeConfiguration': {
      const s = params && params.settings;
      const fahr = s && (s.fahr || s['fahr-lsp'] || s);
      if (fahr && typeof fahr === 'object') settings = { ...settings, ...fahr };
      docCache.clear();
      return;
    }
    case 'textDocument/didOpen':
      docs.set(params.textDocument.uri, params.textDocument.text);
      return check(params.textDocument.uri);
    case 'textDocument/didChange':
      docs.set(params.textDocument.uri, params.contentChanges[params.contentChanges.length - 1].text);
      return;
    case 'textDocument/didSave':
      return check(params.textDocument.uri);
    case 'textDocument/didClose':
      docs.delete(params.textDocument.uri);
      return;
    case 'textDocument/hover': {
      const uri = params.textDocument.uri;
      const word = wordAt(textOf(uri), params.position);
      // The program's own symbol first, then the reference.
      const md = word && (symbolHover(uri, word)
        || hover(uriToPath(uri), word.replace(/^\./, word.startsWith('.') && kind(uriToPath(uri)) === 'nfahr' ? '.' : '')));
      return reply(md ? { contents: { kind: 'markdown', value: md } } : null);
    }
    case 'textDocument/completion':
      return reply(completions(params.textDocument.uri));
    case 'textDocument/definition': {
      const uri = params.textDocument.uri;
      const word = wordAt(textOf(uri), params.position);
      if (!word) return reply(null);
      const name = word.split('.').pop();
      const k = kind(uriToPath(uri));
      // A parameter of the function around the cursor comes before anything at the top level.
      const param = enclosingParameter(textOf(uri), k, params.position, name);
      if (param) return reply([{ uri, range: { start: { line: param.line, character: param.col }, end: { line: param.line, character: param.col + name.length } } }]);
      const found = [];
      for (const u of candidates(uri)) {
        for (const d of declarations(textOf(u), k)) {
          if (d.name === name) found.push({ uri: u, range: { start: { line: d.line, character: d.col }, end: { line: d.line, character: d.col + name.length } } });
        }
        if (found.length && u === uri) break;
      }
      return reply(found.length ? found : null);
    }
    case 'textDocument/documentSymbol': {
      const uri = params.textDocument.uri;
      const k = kind(uriToPath(uri));
      return reply(declarations(textOf(uri), k).map(d => {
        const range = { start: { line: d.line, character: d.col }, end: { line: d.line, character: d.col + d.name.length } };
        return { name: d.name, kind: d.kind, range, selectionRange: range };
      }));
    }
    case 'textDocument/codeAction': {
      const uri = params.textDocument.uri;
      const file = uriToPath(uri);
      const diags = (params.context.diagnostics || []).filter(d => d.source === 'frc' && d.severity === 1);
      if (!diags.length || !['fahr', 'config'].includes(kind(file))) return reply([]);
      const actions = [];
      // From frc check --json: each error carries its fix and choices as edits, by line. An editor that does not send a diagnostic's data
      // back has it found again among those last published.
      const own = lastDiags.get(uri) || [];
      const same = (a, b) => a.message === b.message && a.range.start.line === b.range.start.line && a.range.start.character === b.range.start.character;
      for (const sent of diags) {
        const d = sent.data ? sent : (own.find(o => same(o, sent)) || sent);
        for (const f of (d.data && d.data.fixes) || []) {
          const edits = f.edits.map(e => ({
            range: { start: { line: e.line - 1, character: 0 }, end: { line: e.line - 1 + e.remove, character: 0 } },
            newText: e.insert.map(l => l + '\n').join(''),
          }));
          actions.push({ title: f.title, kind: 'quickfix', isPreferred: f.preferred, diagnostics: [sent], edit: { changes: { [uri]: edits } } });
        }
      }
      // An frc without --json: frc fix's own files, for the first error.
      if (!actions.length && !own.some(d => d.data && d.data.fixes)) {
        for (const fix of await frcFix(file)) {
          const target = pathToUri(fix.file);
          const edit = lineEdit(textOf(target), fix.text);
          if (edit) actions.push({ title: fix.title, kind: 'quickfix', isPreferred: fix.preferred, diagnostics: diags, edit: { changes: { [target]: [edit] } } });
        }
      }
      return reply(actions);
    }
    default:
      if (id !== undefined) send({ id, error: { code: -32601, message: `fahr-lsp does not handle ${method}` } });
  }
}

function serve() {
  let buf = Buffer.alloc(0);
  process.stdin.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) return;
      const m = /Content-Length: (\d+)/i.exec(buf.slice(0, end).toString());
      if (!m) { buf = buf.slice(end + 4); continue; }
      const len = +m[1];
      if (buf.length < end + 4 + len) return;
      const body = buf.slice(end + 4, end + 4 + len).toString('utf8');
      buf = buf.slice(end + 4 + len);
      let msg;
      try { msg = JSON.parse(body); } catch { continue; }
      Promise.resolve(handle(msg)).catch(e => {
        log(`fahr-lsp: ${e.stack || e}`);
        if (msg.id !== undefined) send({ id: msg.id, error: { code: -32603, message: String(e) } });
      });
    }
  });
  process.stdin.on('end', () => process.exit(0));
}

// ---------- fahr-lsp prove FILE ----------
// frc prove says, for each function, proved, open, or left out, with no place. This puts each one that is not proved at its function's line, in the
// form compilers use, so an editor's problem matcher can show it; the rest of what frc prove says is printed as it is.

async function prove(file) {
  const frc = tool('frc', path.dirname(path.resolve(file)));
  if (!frc) { console.error('fahr-lsp: frc was not found'); return 2; }
  const text = fs.readFileSync(file, 'utf8');
  const where = new Map(declarations(text, 'fahr').map(d => [d.name, d]));
  const p = cp.spawn(frc, ['prove', file], { stdio: ['ignore', 'pipe', 'inherit'] });
  let rest = '';
  let open = null;
  const emit = line => {
    const m = /^(open|left out) (\S+)\s*:?\s*(.*)$/.exec(line);
    if (m) {
      const d = where.get(m[2]);
      open = `${file}:${d ? d.line + 1 : 1}:${d ? d.col + 1 : 1}: warning: ${m[1] === 'open' ? 'not proved' : 'left out'}: ${m[2]}${m[3] ? ': ' + m[3] : ''}`;
      console.log(open);
    } else if (/^\s+left: /.test(line) && open) {
      console.log(`${open.replace(/: warning: .*/, '')}: warning: ${line.trim()}`);
    } else {
      console.log(line);
    }
  };
  p.stdout.on('data', d => {
    rest += d;
    const lines = rest.split('\n');
    rest = lines.pop();
    lines.forEach(emit);
  });
  return new Promise(resolve => p.on('close', code => { if (rest) emit(rest); resolve(code); }));
}

async function main() {
  const [command, file] = process.argv.slice(2);
  if (command === 'prove' && file) process.exit(await prove(file));
  if (command === 'tools') {
    const dir = file ? path.dirname(path.resolve(file)) : process.cwd();
    for (const t of ['frc', 'mfc', 'nfas']) console.log(`${t}: ${tool(t, dir) || 'not found'}`);
    for (const r of ['Fahr', 'microFahr', 'nanoFahr']) console.log(`${r}: ${repo(r, dir) || 'not found'}`);
    return;
  }
  if (command && command !== '--stdio') {
    console.error('usage: fahr-lsp [--stdio] | fahr-lsp prove FILE | fahr-lsp tools [FILE]');
    process.exit(2);
  }
  serve();
}

if (require.main === module) main();

module.exports = { longReports, declarations, lineEdit, hover, kind };
