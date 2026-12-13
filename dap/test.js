// Drives fahr-dap as an editor does, over stdio, on a small assembly program, and checks what it answers: a breakpoint on a source line, steps,
// stepping back, reverse continue, the registers, the end of the program and going back from it, and nfdbg's commands in the debug console.
//   node test.js        FAHR_NFDBG and FAHR_NFAS say where nfdbg and nfas are, if they are not found otherwise
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-dap-test-')));
const program = path.join(dir, 'count.nfahr');
// Adds 1 to r2 five times, then halts with it. Line 6 is the loop's add.
fs.writeFileSync(program, [
  '.mem 16',                   // 1
  '.code',                     // 2
  '        li r1, 5',          // 3
  '        li r2, 0',          // 4
  '        li r3, 1',          // 5
  'loop:   add r2, r2, r3',    // 6
  '        sub r1, r1, r3',    // 7
  '        bnz r1, loop',      // 8
  '        halt r2',           // 9
  '',
].join('\n'));

const adapter = cp.spawn(process.execPath, [path.join(__dirname, 'fahr-dap.js')], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = Buffer.alloc(0);
let seq = 1;
const waiting = new Map();
const events = [];
let listeners = [];
adapter.stdout.on('data', chunk => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const end = buf.indexOf('\r\n\r\n');
    if (end < 0) return;
    const len = +/Content-Length: (\d+)/.exec(buf.slice(0, end).toString())[1];
    if (buf.length < end + 4 + len) return;
    const msg = JSON.parse(buf.slice(end + 4, end + 4 + len).toString());
    buf = buf.slice(end + 4 + len);
    if (msg.type === 'response') { waiting.get(msg.request_seq)(msg); waiting.delete(msg.request_seq); }
    else { events.push(msg); listeners.forEach(l => l(msg)); }
  }
});

function request(command, args) {
  return new Promise(resolve => {
    const s = seq++;
    waiting.set(s, resolve);
    const body = Buffer.from(JSON.stringify({ seq: s, type: 'request', command, arguments: args }));
    adapter.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
    adapter.stdin.write(body);
  });
}

function next(name, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`no ${name} event`)), timeout);
    const l = msg => {
      if (msg.event === name) { listeners = listeners.filter(x => x !== l); clearTimeout(t); resolve(msg.body); }
    };
    listeners.push(l);
  });
}

let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };

async function where() {
  const st = (await request('stackTrace', { threadId: 1 })).body.stackFrames[0];
  return st;
}
async function vars(name) {
  const scopes = (await request('scopes', { frameId: 1 })).body.scopes;
  const s = scopes.find(x => x.name === name);
  return (await request('variables', { variablesReference: s.variablesReference })).body.variables;
}
const reg = async n => +(await vars('Registers')).find(v => v.name === `r${n}`).value;
const machine = async k => (await vars('Machine')).find(v => v.name === k).value;

async function main() {
  const init = (await request('initialize', { adapterID: 'fahr', linesStartAt1: true, columnsStartAt1: true })).body;
  ok(init.supportsStepBack && init.supportsConfigurationDoneRequest, 'it can step back');

  const initialized = next('initialized');
  const launched = await request('launch', { program, stopOnEntry: true });
  ok(launched.success, `launch: ${launched.message || ''}`);
  await initialized;

  // A breakpoint on the loop's add; one on a line with no code moves to the first line with code.
  const bp = (await request('setBreakpoints', { source: { path: program }, breakpoints: [{ line: 6 }, { line: 1 }] })).body.breakpoints;
  ok(bp[0].verified && bp[0].line === 6, `line 6 has a breakpoint: ${JSON.stringify(bp[0])}`);
  ok(bp[1].verified && bp[1].line === 3, `line 1's moves to line 3: ${JSON.stringify(bp[1])}`);
  await request('setBreakpoints', { source: { path: program }, breakpoints: [{ line: 6 }] });

  let stop = next('stopped');
  await request('configurationDone', {});
  ok((await stop).reason === 'entry', 'it stops on entry');
  let f = await where();
  ok(f.line === 3 && f.source && f.source.path === program, `at line 3 of the program: ${JSON.stringify(f)}`);

  // To the breakpoint, three times round the loop.
  for (let round = 1; round <= 3; round++) {
    stop = next('stopped');
    await request('continue', { threadId: 1 });
    ok((await stop).reason === 'breakpoint', `round ${round}: stopped at the breakpoint`);
  }
  f = await where();
  ok(f.line === 6, `on line 6: ${f.line}`);
  ok(await reg(2) === 2, `r2 is 2 before the third add: ${await reg(2)}`);

  // A step: the add runs.
  stop = next('stopped');
  await request('next', { threadId: 1 });
  await stop;
  ok((await where()).line === 7 && await reg(2) === 3, 'next: line 7, r2 is 3');

  // Back again: exactly as it was.
  stop = next('stopped');
  await request('stepBack', { threadId: 1 });
  await stop;
  ok((await where()).line === 6 && await reg(2) === 2, 'stepBack: line 6, r2 is 2 again');

  // Reverse continue: to the breakpoint before, one round earlier.
  stop = next('stopped');
  await request('reverseContinue', { threadId: 1 });
  ok((await stop).reason === 'breakpoint' && await reg(2) === 1, `reverseContinue: the round before, r2 is ${await reg(2)}`);

  // To the end, and back from it.
  await request('setBreakpoints', { source: { path: program }, breakpoints: [] });
  stop = next('stopped');
  await request('continue', { threadId: 1 });
  const end = await stop;
  ok(/halted with 5/.test(end.text || ''), `it halts with 5: ${JSON.stringify(end)}`);
  ok(await machine('status') === 'halted', 'the machine says halted');
  stop = next('stopped');
  await request('stepBack', { threadId: 1 });
  await stop;
  ok(await machine('status') === 'running' && (await where()).line === 8, 'back from the end, on line 8');

  // The debug console: nfdbg's own commands. seek goes to any step, and the editor is told where it is.
  stop = next('stopped');
  const seek = (await request('evaluate', { expression: 'seek 3', context: 'repl' })).body;
  await stop;
  ok(/"step":3/.test(seek.result) && await reg(2) === 0 && (await where()).line === 6, `seek 3: ${seek.result}`);
  const r1 = (await request('evaluate', { expression: 'reg 1', context: 'repl' })).body;
  ok(/"value":5/.test(r1.result), `reg 1: ${r1.result}`);

  // Memory, through readMemory.
  const mem = (await request('readMemory', { memoryReference: '0', count: 8 })).body;
  ok(Buffer.from(mem.data, 'base64').length === 8, `readMemory: ${JSON.stringify(mem)}`);

  const gone = next('terminated').catch(() => null);
  await request('disconnect', {});
  await gone;
  console.log(`fahr-dap: ${passed} checks passed`);
}

main().then(() => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }, e => {
  console.error(e.message);
  console.error(events.filter(e => e.event === 'output').map(e => e.body.output).join(''));
  adapter.kill();
  process.exit(1);
});
