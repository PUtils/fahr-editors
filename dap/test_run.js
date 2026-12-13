// Run without the debugger: `fahr-dap --run`, and a DAP launch with noDebug. Needs nanoFahr's nfrun (FAHR_NFRUN, PATH, or ../nanoFahr/build).
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dap = path.join(__dirname, 'fahr-dap.js');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fahr-run-test-')));
const count = path.join(dir, 'count.nfahr');
fs.writeFileSync(count, '.mem 16\n.code\n        li r1, 5\n        li r2, 0\n        li r3, 1\nloop:   add r2, r2, r3\n        sub r1, r1, r3\n        bnz r1, loop\n        halt r2\n');
const hello = path.join(dir, 'hello.nfahr');
fs.writeFileSync(hello, '.mem 64\n.io 64\n.data\nmsg:    .ascii "Hello from nanoFahr\\n"\nend:\n.code\n        li r1, msg\n        li r2, end\n        li r3, 0\n        li r4, 0\n        li r5, 0\n        hostio 1\n        li r0, 0\n        halt r0\n');
let passed = 0;
const ok = (c, m) => { assert.ok(c, m); passed++; };

let r = cp.spawnSync(process.execPath, [dap, '--run', count], { encoding: 'utf8' });
ok(r.status === 5, `count.nfahr exits with its halt value: ${r.status} ${r.stderr}`);
ok(/count\.nfahr halted with 5/.test(r.stderr), `and says so: ${r.stderr}`);
r = cp.spawnSync(process.execPath, [dap, '--run', hello], { encoding: 'utf8' });
ok(r.stdout === 'Hello from nanoFahr\n' && r.status === 0, `hello.nfahr prints through capability 1: ${JSON.stringify(r.stdout)}`);

// The same through DAP, as an editor's Run does it.
const a = cp.spawn(process.execPath, [dap], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = Buffer.alloc(0);
let seq = 1;
const events = [];
a.stdout.on('data', c => {
  buf = Buffer.concat([buf, c]);
  for (;;) {
    const e = buf.indexOf('\r\n\r\n');
    if (e < 0) return;
    const n = +/Content-Length: (\d+)/.exec(buf.slice(0, e))[1];
    if (buf.length < e + 4 + n) return;
    events.push(JSON.parse(buf.slice(e + 4, e + 4 + n)));
    buf = buf.slice(e + 4 + n);
  }
});
const send = (command, args) => {
  const b = Buffer.from(JSON.stringify({ seq: seq++, type: 'request', command, arguments: args }));
  a.stdin.write(`Content-Length: ${b.length}\r\n\r\n`);
  a.stdin.write(b);
};
send('initialize', { adapterID: 'fahr' });
send('launch', { program: hello, noDebug: true });
send('configurationDone', {});
const start = Date.now();
(function wait() {
  const exited = events.find(e => e.event === 'exited');
  if (!exited && Date.now() - start < 20000) return setTimeout(wait, 50);
  try {
    ok(exited && exited.body.exitCode === 0, `a noDebug launch runs to its end: ${JSON.stringify(exited)}`);
    const out = events.filter(e => e.event === 'output').map(e => e.body);
    ok(out.some(o => o.category === 'stdout' && o.output === 'Hello from nanoFahr\n'), `its output is the program's stdout: ${JSON.stringify(out)}`);
    ok(out.some(o => /hello\.nfahr halted with 0/.test(o.output)), 'and the exit value is said');
    ok(events.some(e => e.event === 'terminated'), 'then the session ends');
    console.log(`fahr-dap run: ${passed} checks passed`);
    fs.rmSync(dir, { recursive: true, force: true });
    a.kill();
    process.exit(0);
  } catch (e) {
    console.error(e.message);
    a.kill();
    process.exit(1);
  }
})();
