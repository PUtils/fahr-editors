// Launches a Fahr program in fahr-dap: frc asm, nfas -g, then nfdbg. Fahr's sum_to example halts with the sum of 1 to 10.
//   node test_fahr.js   FAHR_FRC, FAHR_NFAS and FAHR_NFDBG say where the tools are, if they are not found otherwise
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const fahr = process.env.FAHR || path.resolve(__dirname, '..', '..', 'Fahr');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-dap-fahr-')));
const program = path.join(dir, 'sum_to.fahr');
fs.copyFileSync(path.join(fahr, 'examples', 'sum_to.fahr'), program);

const adapter = cp.spawn(process.execPath, [path.join(__dirname, 'fahr-dap.js')], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = Buffer.alloc(0);
let seq = 1;
const waiting = new Map();
const events = [];
adapter.stdout.on('data', chunk => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const end = buf.indexOf('\r\n\r\n');
    if (end < 0) return;
    const len = +/Content-Length: (\d+)/.exec(buf.slice(0, end).toString())[1];
    if (buf.length < end + 4 + len) return;
    const msg = JSON.parse(buf.slice(end + 4, end + 4 + len).toString());
    buf = buf.slice(end + 4 + len);
    if (msg.type === 'response') { waiting.get(msg.request_seq)(msg); waiting.delete(msg.request_seq); } else events.push(msg);
  }
});
const request = (command, args) => new Promise(resolve => {
  const s = seq++;
  waiting.set(s, resolve);
  const body = Buffer.from(JSON.stringify({ seq: s, type: 'request', command, arguments: args }));
  adapter.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
  adapter.stdin.write(body);
});
const until = (pred, ms = 30000) => new Promise((resolve, reject) => {
  const start = Date.now();
  const tick = () => {
    const e = events.find(pred);
    if (e) return resolve(e.body);
    if (Date.now() - start > ms) return reject(new Error('timed out'));
    setTimeout(tick, 50);
  };
  tick();
});

async function main() {
  await request('initialize', { adapterID: 'fahr' });
  const l = await request('launch', { program, stopOnEntry: false });
  assert.ok(l.success, `launch: ${l.message}`);
  await request('configurationDone', {});
  const stop = await until(e => e.event === 'stopped');
  assert.ok(/halted with 55/.test(stop.text || ''), `sum_to halts with 55: ${JSON.stringify(stop)}`);
  const f = (await request('stackTrace', { threadId: 1 })).body.stackFrames[0];
  assert.ok(f.source && f.source.path.endsWith('sum_to.nfahr') && f.line > 0, `it is shown in frc's assembly: ${JSON.stringify(f)}`);
  await request('disconnect', {});
  console.log('fahr-dap: a Fahr program runs to its end, 2 checks passed');
}

main().then(() => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }, e => {
  console.error(e.message);
  console.error(events.filter(e => e.event === 'output').map(e => e.body.output).join(''));
  adapter.kill();
  process.exit(1);
});
