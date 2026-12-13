# fahr-dap

A debug adapter (DAP) for nanoFahr programs, over nanoFahr's debugger `nfdbg`. It has no dependencies but Node 18 or later. `nfdbg` records
every step, so the adapter goes back as exactly as it goes forward.

| What | How |
|---|---|
| **Programs** | A `.nfb`, with its `.nfb.nfdbg` line table if it has one; a `.nfahr`, assembled first with `nfas -g`; a `.fahr`, compiled with `frc asm` and then assembled with `nfas -g`, so a Fahr program is debugged in the assembly frc makes of it |
| **Breakpoints** | On source lines, through the line table; a line with no code moves to the next that has. Instruction breakpoints too |
| **Steps** | By source line with a line table (`stepline`), by instruction without one (`step`); step out goes until the function changes |
| **Going back** | Step back (`rstepline` or `rstep`) and reverse continue (`rcontinue`), also from the end of the program |
| **Looking** | Locals (with a line table), the sixteen registers, the machine's step, pc, fuel and status, and memory |
| **Running** | Without the debugger: a launch with `noDebug` (an editor's Run, VS Code's Ctrl+F5), or `fahr-dap --run FILE [ARGS...]` in a terminal. A `.fahr` is built with `frc build` and the native program run; a `.nfahr` is assembled with `nfas` and run with nanoFahr's `nfrun`, as a `.nfb` is, with capabilities 1 (stdout) and 2 (stdin). The output, then the exit value: a native program's exit status, or nfrun's halt value modulo 256 |
| **Debug console** | `nfdbg`'s own commands, as `seek 120` to go to any step, `reg 3` or `mem 0 16` |

## Installing locally

```bash
cd dap && npm link          # puts fahr-dap on PATH, for Zed
```

The VS Code extension and the JetBrains plugin carry their own copy. `nfdbg` is built in nanoFahr with `make -C debug cli`.

## Where the tools are

The launch configuration's `nfdbg`, `nfrun`, `nfas` and `frc`; else `FAHR_NFDBG`, `FAHR_NFRUN`, `FAHR_NFAS` and `FAHR_FRC`; else on PATH; else `build/` of nanoFahr next
to this repository, and `frc/frc` of Fahr.

## Launch configuration

```json
{ "type": "fahr", "request": "launch", "program": "${file}", "stopOnEntry": true, "nfdbg": "~/CLionProjects/nanoFahr/build/nfdbg" }
```

## Checking it

```bash
node test.js && node test_fahr.js && node test_run.js
```

`test.js` debugs a small assembly program: a breakpoint, steps, stepping back, reverse continue, the end and back from it, `seek`, and
memory. `test_fahr.js` runs Fahr's `sum_to` example to its end through `frc asm`. `test_run.js` runs programs without the debugger, from the
command line and as a `noDebug` launch.
