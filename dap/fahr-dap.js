#!/usr/bin/env node
// fahr-dap: a debug adapter (DAP) for nanoFahr programs, over nanoFahr's debugger nfdbg. It has no dependencies but Node.
//
// It speaks DAP on stdin and stdout, and drives `nfdbg program.nfb [program.nfb.nfdbg]` through its wire protocol: a command per line in, a
// JSON object per line out (nanoFahr's debug/nfdbg-wire.md). nfdbg records every step, so going back is exact: stepBack is rstep (or rstepline),
// reverseContinue is rcontinue, and the debug console takes nfdbg's own commands, such as `seek 120`.
//
// What it can launch, as `program`:
//   .nfb     as it is, with program.nfb.nfdbg next to it if there is one
//   .nfahr   assembled first with `nfas -g`, so that breakpoints and steps follow its lines
//   .fahr    compiled to assembly with `frc asm`, then assembled with `nfas -g`: Fahr programs are debugged in the assembly frc makes of them
//
// Run, without the debugger: a launch with noDebug, or `fahr-dap --run FILE [ARGS...]` in a terminal. A .fahr is built with `frc build` and
// the native program run; a .nfahr is assembled with nfas and run with nanoFahr's nfrun, as a .nfb is. The output, then the exit value.
//
// Where the tools are: the launch configuration's nfdbg, nfas, nfrun and frc; else FAHR_NFDBG, FAHR_NFAS, FAHR_NFRUN and FAHR_FRC; else on
// PATH; else in the build/ folder of nanoFahr next to this repository, and frc/frc of Fahr.
'use strict';
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ---------- Finding the tools ----------

function expand(p) {
  return p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

function onPath(name) {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const p = path.join(dir, name);
    try { fs.accessSync(p, fs.constants.X_OK); return p; } catch { /* not here */ }
  }
  return null;
}

function tool(name, given) {
  if (given) return expand(given);
  const env = process.env['FAHR_' + name.toUpperCase()];
  if (env) return expand(env);
  const found = onPath(name);
  if (found) return found;
  const projects = path.resolve(__dirname, '..', '..');
  const near = name === 'frc' ? path.join(projects, 'Fahr', 'frc', 'frc') : path.join(projects, 'nanoFahr', 'build', name);
  return fs.existsSync(near) ? near : null;
}

function run(cmd, args, cwd, extraEnv) {
  return new Promise(resolve => {
    cp.execFile(cmd, args, { cwd, env: { ...process.env, FRC_LOG: 'no', ...extraEnv }, maxBuffer: 64 << 20 }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, stdout: String(stdout), stderr: String(stderr), error: err && typeof err.code !== 'number' ? err.message : null });
    });
  });
}

// ---------- Making the program ----------

// Gives { nfb, sidecar } for the program, building it first where it is a source file.
async function prepare(args, say) {
  const program = path.resolve(expand(args.program || ''));
  if (!fs.existsSync(program)) throw new Error(`${program} does not exist`);
  const ext = path.extname(program);
  if (ext === '.nfb') {
    const sidecar = args.sidecar ? path.resolve(expand(args.sidecar)) : program + '.nfdbg';
    return { nfb: program, sidecar: fs.existsSync(sidecar) ? sidecar : null };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-dap-'));
  let asm = program;
  if (ext === '.fahr' || ext === '.ifahr') {
    const frc = tool('frc', args.frc);
    if (!frc) throw new Error('frc was not found: set frc in the launch configuration, or FAHR_FRC');
    const r = await run(frc, ['asm', '--concise', path.basename(program)], path.dirname(program));
    if (r.code !== 0 || !r.stdout.trim()) throw new Error(`frc asm ${path.basename(program)}:\n${(r.stderr || r.stdout || r.error || '').trim()}`);
    asm = path.join(dir, path.basename(program, ext) + '.nfahr');
    fs.writeFileSync(asm, r.stdout);
    say(`frc asm ${path.basename(program)} → ${asm}\n`);
  } else if (ext !== '.nfahr') {
    throw new Error(`fahr-dap debugs .nfb, .nfahr and .fahr programs, not ${ext || 'this file'}`);
  }
  const nfas = tool('nfas', args.nfas);
  if (!nfas) throw new Error('nfas was not found: set nfas in the launch configuration, or FAHR_NFAS');
  const nfb = path.join(dir, path.basename(asm, '.nfahr') + '.nfb');
  const r = await run(nfas, [asm, '-o', nfb, '-g'], path.dirname(asm));
  if (r.code !== 0) throw new Error(`nfas ${path.basename(asm)}:\n${(r.stderr || r.stdout || r.error || '').trim()}`);
  return { nfb, sidecar: fs.existsSync(nfb + '.nfdbg') ? nfb + '.nfdbg' : null, dir, base: path.dirname(asm) };
}

// ---------- Running, without the debugger ----------

// The command that runs the program, building it first: a .fahr with `frc build`, to a native program; a .nfahr with nfas, then nfrun, as
// a .nfb is. nfrun is given the two capabilities it has, 1 (write to stdout) and 2 (read from stdin).
async function runPlan(args, say) {
  const program = path.resolve(expand(args.program || ''));
  if (!fs.existsSync(program)) throw new Error(`${program} does not exist`);
  const ext = path.extname(program);
  const extra = (args.args || []).map(String);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-run-'));
  if (ext === '.fahr' || ext === '.ifahr') {
    const frc = tool('frc', args.frc);
    if (!frc) throw new Error('frc was not found: set frc in the settings or the launch configuration, or FAHR_FRC');
    const exe = path.join(dir, path.basename(program, ext));
    say(`frc build ${path.basename(program)}\n`);
    // frc colours its report only on a terminal; editors' consoles show colour too, so it is asked for, unless NO_COLOR or FRC_COLOR says.
    const color = process.env.FRC_COLOR || (process.env.NO_COLOR ? 'never' : 'always');
    const r = await run(frc, ['build', path.basename(program), '-o', exe], path.dirname(program), { FRC_COLOR: color });
    const told = (r.stdout + r.stderr).trim();
    if (told) say(told + '\n');
    if (r.code !== 0 || !fs.existsSync(exe)) throw new Error(`frc build ${path.basename(program)} failed${r.error ? ': ' + r.error : ''}`);
    return { cmd: exe, args: extra, cwd: path.dirname(program), dir, native: true };
  }
  const nfrun = tool('nfrun', args.nfrun);
  if (!nfrun) throw new Error('nfrun was not found: set nfrun in the settings or the launch configuration, or FAHR_NFRUN (nanoFahr: make tools)');
  let nfb = program;
  if (ext === '.nfahr') {
    const nfas = tool('nfas', args.nfas);
    if (!nfas) throw new Error('nfas was not found: set nfas in the settings or the launch configuration, or FAHR_NFAS');
    nfb = path.join(dir, path.basename(program, ext) + '.nfb');
    const r = await run(nfas, [program, '-o', nfb], path.dirname(program));
    if (r.code !== 0) throw new Error(`nfas ${path.basename(program)}:\n${(r.stderr || r.stdout || r.error || '').trim()}`);
  } else if (ext !== '.nfb') {
    throw new Error(`fahr-dap runs .fahr, .nfahr and .nfb programs, not ${ext || 'this file'}`);
  }
  return { cmd: nfrun, args: ['--allow', '1', '--allow', '2', nfb, ...extra], cwd: path.dirname(program), dir, native: false };
}

// What the exit status says. nfrun's is the halt value modulo 256, or 125 (refused), 126 (stopped: a trap, or out of fuel), 2 or 3.
function ending(plan, code, signal) {
  if (signal) return `stopped by ${signal}`;
  if (plan.native) return `exited with ${code}`;
  if (code === 125) return 'was refused by nfrun (exit 125)';
  if (code === 126) return 'stopped without halting (exit 126)';
  return `halted with ${code}${code > 0 ? ' (the halt value modulo 256)' : ''}`;
}

// `fahr-dap --run FILE [ARGS...]`: builds and runs it here, with this terminal's stdin, stdout and stderr; exits with its status.
async function runHere(file, extra) {
  const say = text => process.stdout.write(text);
  let plan;
  try {
    plan = await runPlan({ program: file, args: extra }, say);
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exit(2);
  }
  const child = cp.spawn(plan.cmd, plan.args, { cwd: plan.cwd, stdio: 'inherit' });
  child.on('exit', (code, signal) => {
    fs.rmSync(plan.dir, { recursive: true, force: true });
    process.stderr.write(`\n${path.basename(file)} ${ending(plan, code, signal)}\n`);
    process.exit(code === null ? 1 : code);
  });
}

// ---------- The sidecar: the line table and the functions ----------

function readSidecar(file, base) {
  const info = { files: new Map(), lines: [], funs: [] };
  if (!file) return info;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const f = line.split(/\s+/);
    if (f[0] === 'file') info.files.set(+f[1], path.resolve(base || path.dirname(file), line.replace(/^file\s+\S+\s+/, '')));
    else if (f[0] === 'line') info.lines.push({ instr: +f[1], file: +f[2], line: +f[3], col: +f[4] });
    else if (f[0] === 'fun') info.funs.push({ entry: +f[1], lo: +f[2], hi: +f[3], name: line.split(/\s+/).slice(6).join(' ') });
  }
  return info;
}

// The instructions where a source line's code starts: the first instruction of each run of the line table on that line. Where the line has no
// code, the next line that has.
function instructionsFor(info, file, wanted) {
  const ids = [...info.files].filter(([, p]) => samePath(p, file)).map(([id]) => id);
  const runs = info.lines.filter(l => ids.includes(l.file));
  let best = null;
  for (const r of runs) if (r.line >= wanted && (best === null || r.line < best)) best = r.line;
  if (best === null) return { line: wanted, instrs: [] };
  return { line: best, instrs: runs.filter(r => r.line === best).map(r => r.instr) };
}

function samePath(a, b) {
  const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  return real(a) === real(b);
}

// ---------- nfdbg ----------

class Engine {
  constructor(nfdbg, nfb, sidecar) {
    this.proc = cp.spawn(nfdbg, sidecar ? [nfb, sidecar] : [nfb], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.waiting = [];
    this.buf = '';
    this.stderr = '';
    this.proc.stdout.on('data', d => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        const w = this.waiting.shift();
        let v;
        try { v = JSON.parse(line); } catch { v = { error: 'not JSON', line }; }
        if (w) w(v);
      }
    });
    this.proc.stderr.on('data', d => { this.stderr += d; });
    this.exited = new Promise(resolve => this.proc.on('exit', code => {
      for (const w of this.waiting.splice(0)) w({ error: `nfdbg stopped (${code})${this.stderr ? ': ' + this.stderr.trim() : ''}` });
      resolve(code);
    }));
    this.proc.on('error', e => { for (const w of this.waiting.splice(0)) w({ error: e.message }); });
    this.banner = new Promise(resolve => this.waiting.push(resolve));
  }

  send(command) {
    return new Promise(resolve => {
      this.waiting.push(resolve);
      this.proc.stdin.write(command + '\n');
    });
  }

  quit() {
    try { this.proc.stdin.write('quit\n'); this.proc.stdin.end(); } catch { /* gone */ }
    setTimeout(() => { try { this.proc.kill(); } catch { /* gone */ } }, 500);
  }
}

// ---------- DAP ----------

let seq = 1;
function write(msg) {
  const body = Buffer.from(JSON.stringify({ seq: seq++, ...msg }), 'utf8');
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
}
const event = (name, body) => write({ type: 'event', event: name, body });
const say = (text, category = 'console') => event('output', { category, output: text });

const THREAD = 1;
const REF = { locals: 1, registers: 2, machine: 3 };

const session = {
  engine: null, info: null, prepared: null, args: null, breaks: new Map(), // source path -> instruction indices
  state: null, configured: null, ready: null,
};

function hasDebug() { return session.info && session.info.lines.length > 0; }

// After nfdbg moves: why it stopped, said as DAP says it.
function stopped(state, why) {
  session.state = state;
  if (state.error) { say(`nfdbg: ${state.error}\n`, 'stderr'); return event('stopped', { reason: 'pause', threadId: THREAD, allThreadsStopped: true }); }
  let reason = why;
  let text;
  if (state.status !== 0) {
    reason = 'pause';
    text = state.status_name === 'halted' ? `halted with ${state.halt}` : state.status_name;
    say(`The program ${text}, after ${state.step} steps. Step back, or reverse continue, to go back through it.\n`);
  } else if (why === 'continue') {
    reason = [...session.breaks.values()].some(s => s.includes(state.pc)) ? 'breakpoint' : 'pause';
  }
  event('stopped', { reason, description: text, text, threadId: THREAD, allThreadsStopped: true });
}

async function moveBy(command, why) {
  stopped(await session.engine.send(command), why);
}

// stepOut: steps by line until the function changes, or the program stops.
async function stepOut() {
  const start = (await session.engine.send('func')).func;
  let s;
  for (let i = 0; i < 100000; i++) {
    s = await session.engine.send(hasDebug() ? 'stepline' : 'step');
    if (s.error || s.status !== 0) break;
    if ((await session.engine.send('func')).func !== start) break;
  }
  stopped(s, 'step');
}

async function setBreakpoints(args) {
  const file = args.source && args.source.path;
  const old = session.breaks.get(file) || [];
  for (const i of old) await session.engine.send(`unbreak ${i}`);
  const now = [];
  const result = [];
  for (const b of args.breakpoints || (args.lines || []).map(line => ({ line }))) {
    if (!hasDebug()) { result.push({ verified: false, line: b.line, message: 'there is no line table: the program was built without -g' }); continue; }
    const { line, instrs } = instructionsFor(session.info, file, b.line);
    if (!instrs.length) { result.push({ verified: false, line: b.line, message: 'there is no code on or after this line' }); continue; }
    for (const i of instrs) { await session.engine.send(`break ${i}`); now.push(i); }
    result.push({ verified: true, line, instructionReference: String(instrs[0]) });
  }
  session.breaks.set(file, now);
  return { breakpoints: result };
}

async function stackTrace() {
  const [src, func] = await Promise.all([session.engine.send('src'), session.engine.send('func')]);
  const s = session.state || (await session.engine.send('state'));
  const frame = { id: 1, name: func.func || `pc ${s.pc}`, line: 0, column: 0, instructionPointerReference: String(s.pc) };
  if (src.src) {
    frame.source = { name: path.basename(src.src.path), path: path.resolve(session.prepared.base || path.dirname(session.prepared.nfb), src.src.path) };
    frame.line = src.src.line;
    frame.column = src.src.col || 1;
    if (src.src.end_line) { frame.endLine = src.src.end_line; frame.endColumn = src.src.end_col || undefined; }
  }
  return { stackFrames: [frame], totalFrames: 1 };
}

async function variables(ref) {
  if (ref === REF.locals) {
    const l = await session.engine.send('locals');
    return (l.locals || []).map(v => ({ name: v.name, value: String(v.value), type: v.type, variablesReference: 0,
      presentationHint: { attributes: v.in_reg ? undefined : ['readOnly'] } }));
  }
  if (ref === REF.registers) {
    const r = await session.engine.send('regs');
    return (r.regs || []).map((v, i) => ({ name: `r${i}`, value: String(v), variablesReference: 0 }));
  }
  if (ref === REF.machine) {
    const s = await session.engine.send('state');
    return ['step', 'frontier', 'pc', 'fuel', 'status_name', 'halt'].map(k => ({ name: k === 'status_name' ? 'status' : k, value: String(s[k]), variablesReference: 0 }));
  }
  return [];
}

async function readMemory(args) {
  const start = parseInt(args.memoryReference, 10) + (args.offset || 0);
  const bytes = [];
  let at = start;
  let left = Math.min(args.count || 0, 1 << 20);
  while (left > 0) {
    const n = Math.min(left, 4096);
    const m = await session.engine.send(`mem ${at} ${n}`);
    if (m.error || !m.bytes) break;
    bytes.push(...m.bytes);
    at += n;
    left -= n;
  }
  return { address: String(start), data: Buffer.from(bytes).toString('base64'), unreadableBytes: (args.count || 0) - bytes.length };
}

// The debug console: nfdbg's own commands. A command that moves the machine is followed by a stop, so the editor shows where it is.
const MOVES = /^(step|continue|c|seek|rstep|rcontinue|stepline|rstepline)\b/;
async function evaluate(args) {
  const command = args.expression.trim();
  if (/^(quit|q)$/.test(command)) return { result: 'end the session to quit', variablesReference: 0 };
  const reply = await session.engine.send(command);
  if (MOVES.test(command) && reply.step !== undefined) setTimeout(() => stopped(reply, 'step'), 0);
  return { result: JSON.stringify(reply), variablesReference: 0 };
}

async function launch(args) {
  session.args = args;
  if (args.noDebug) {
    // Run, not debug: built and run straight through once configured, its output in the console.
    session.plan = await runPlan(args, say);
    return;
  }
  const nfdbg = tool('nfdbg', args.nfdbg);
  if (!nfdbg) throw new Error('nfdbg was not found: set nfdbg in the launch configuration, or FAHR_NFDBG (nanoFahr: make -C debug cli)');
  session.prepared = await prepare(args, say);
  session.info = readSidecar(session.prepared.sidecar, session.prepared.base);
  session.engine = new Engine(nfdbg, session.prepared.nfb, session.prepared.sidecar);
  const banner = await session.engine.banner;
  if (banner.error) throw new Error(banner.error);
  session.engine.exited.then(() => event('terminated', {}));
  say(`nfdbg: ${path.basename(session.prepared.nfb)}${banner.has_debug ? ', with its line table' : ', at the instruction level (no line table)'}\n`);
}

function runInSession() {
  const plan = session.plan;
  const child = cp.spawn(plan.cmd, plan.args, { cwd: plan.cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  session.child = child;
  child.stdout.on('data', d => say(d.toString(), 'stdout'));
  child.stderr.on('data', d => say(d.toString(), 'stderr'));
  child.on('error', e => { say(`fahr-dap: ${e.message}\n`, 'stderr'); event('terminated', {}); });
  child.on('close', (code, signal) => {
    session.child = null;
    say(`\n${path.basename(session.args.program)} ${ending(plan, code, signal)}\n`, 'console');
    event('exited', { exitCode: code === null ? 1 : code });
    event('terminated', {});
  });
}

async function handle(msg) {
  const reply = (body, extra) => write({ type: 'response', request_seq: msg.seq, success: true, command: msg.command, body, ...extra });
  const fail = message => write({ type: 'response', request_seq: msg.seq, success: false, command: msg.command, message });
  const a = msg.arguments || {};
  try {
    switch (msg.command) {
      case 'initialize':
        reply({
          supportsConfigurationDoneRequest: true, supportsStepBack: true, supportsReadMemoryRequest: true, supportsTerminateRequest: true,
          supportsEvaluateForHovers: false, supportsInstructionBreakpoints: true,
        });
        break;
      case 'launch':
        await launch(a);
        reply();
        event('initialized', {});
        break;
      case 'setBreakpoints':
        if (session.plan) reply({ breakpoints: (a.breakpoints || []).map(() => ({ verified: false, message: 'running without debugging' })) });
        else reply(await setBreakpoints(a));
        break;
      case 'setInstructionBreakpoints': {
        if (session.plan) { reply({ breakpoints: [] }); break; }
        for (const i of session.breaks.get('<instructions>') || []) await session.engine.send(`unbreak ${i}`);
        const instrs = (a.breakpoints || []).map(b => parseInt(b.instructionReference, 10) + (b.offset || 0));
        for (const i of instrs) await session.engine.send(`break ${i}`);
        session.breaks.set('<instructions>', instrs);
        reply({ breakpoints: instrs.map(() => ({ verified: true })) });
        break;
      }
      case 'setExceptionBreakpoints':
        reply({ breakpoints: [] });
        break;
      case 'configurationDone':
        reply();
        if (session.plan) { runInSession(); break; }
        if (session.args.stopOnEntry === false) await moveBy('continue', 'continue');
        else stopped(await session.engine.send('state'), 'entry');
        break;
      case 'threads':
        reply({ threads: [{ id: THREAD, name: 'nanoFahr' }] });
        break;
      case 'stackTrace':
        reply(await stackTrace());
        break;
      case 'scopes':
        reply({ scopes: [
          ...(hasDebug() ? [{ name: 'Locals', variablesReference: REF.locals, expensive: false }] : []),
          { name: 'Registers', variablesReference: REF.registers, expensive: false },
          { name: 'Machine', variablesReference: REF.machine, expensive: false },
        ] });
        break;
      case 'variables':
        reply({ variables: await variables(a.variablesReference) });
        break;
      case 'continue':
        reply({ allThreadsContinued: true });
        await moveBy('continue', 'continue');
        break;
      case 'next':
      case 'stepIn':
        reply();
        await moveBy(hasDebug() && a.granularity !== 'instruction' ? 'stepline' : 'step', 'step');
        break;
      case 'stepOut':
        reply();
        await stepOut();
        break;
      case 'stepBack':
        reply();
        await moveBy(hasDebug() && a.granularity !== 'instruction' ? 'rstepline' : 'rstep', 'step');
        break;
      case 'reverseContinue':
        reply();
        await moveBy('rcontinue', 'continue');
        break;
      case 'pause':
        reply();
        stopped(await session.engine.send('state'), 'pause');
        break;
      case 'evaluate':
        reply(await evaluate(a));
        break;
      case 'readMemory':
        reply(await readMemory(a));
        break;
      case 'terminate':
      case 'disconnect':
        reply();
        if (session.engine) session.engine.quit();
        if (session.child) session.child.kill();
        if (session.plan) fs.rmSync(session.plan.dir, { recursive: true, force: true });
        if (session.prepared && session.prepared.dir) fs.rmSync(session.prepared.dir, { recursive: true, force: true });
        if (msg.command === 'disconnect') setTimeout(() => process.exit(0), 100);
        else event('terminated', {});
        break;
      default:
        fail(`fahr-dap does not handle ${msg.command}`);
    }
  } catch (e) {
    fail(e.message);
    if (msg.command === 'launch') say(`fahr-dap: ${e.message}\n`, 'stderr');
  }
}

function serve() {
  let buf = Buffer.alloc(0);
  let chain = Promise.resolve();
  process.stdin.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) return;
      const m = /Content-Length: (\d+)/i.exec(buf.slice(0, end).toString());
      if (!m) { buf = buf.slice(end + 4); continue; }
      const len = +m[1];
      if (buf.length < end + 4 + len) return;
      const msg = JSON.parse(buf.slice(end + 4, end + 4 + len).toString('utf8'));
      buf = buf.slice(end + 4 + len);
      // One request at a time, in order: nfdbg answers in order too.
      chain = chain.then(() => handle(msg)).catch(e => say(`fahr-dap: ${e.stack || e}\n`, 'stderr'));
    }
  });
  process.stdin.on('end', () => { if (session.engine) session.engine.quit(); process.exit(0); });
}

if (require.main === module) {
  const i = process.argv.indexOf('--run');
  if (i >= 0 && process.argv[i + 1]) runHere(process.argv[i + 1], process.argv.slice(i + 2));
  else serve();
}
module.exports = { readSidecar, instructionsFor, prepare, runPlan };
