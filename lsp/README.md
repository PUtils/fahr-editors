# fahr-lsp

A language server for Fahr, microFahr, nanoFahr assembly and the prover's language. One file, [`fahr-lsp.js`](fahr-lsp.js), and Node 18 or later.

| | |
|---|---|
| **Diagnostics** | The compilers' own, run on the file as saved, when it is opened and each time it is saved: `frc check` for `.fahr`, `.ifahr` and `fahr.config`, `mfc --check` for `.mfahr`, `nfas` for `.nfahr`. frc is asked for `--json`: each message has the reason and what you can do, is underlined from where it starts to where it ends, and its code links to the reference page about it. An frc without `--json` is read in its short and long forms |
| **Quick fix** | `frc fix`'s change for an error, or each of its choices where the error needs one, as an edit to undo like any other. They come from `frc check --json`, and the file is not written |
| **Hover** | The word's entry in Fahr's `docs/reference`, and microFahr's page for it; microFahr's reference for `.mfahr`; nanoFahr's `docs/assembly.md` for an instruction or directive |
| **Go to definition, outline** | Functions, structs, enums, traits, protocols, labels, globals, specs and theorems, in the file, the open files and their folder |

## Installing

```bash
cd lsp && npm link          # puts fahr-lsp on PATH; or: ln -s "$PWD/fahr-lsp.js" ~/.local/bin/fahr-lsp
fahr-lsp tools FILE         # the tools and documentation it finds for FILE
```

**Where the tools are.** The `initializationOptions` `frc`, `mfc` and `nfas` (an editor's settings pass them), else `FAHR_FRC`, `FAHR_MFC` and
`FAHR_NFAS`, else `frc`, `mfc` and `nfas` on PATH, else `frc/frc` in a folder above the file, and the `build/` folders of microFahr and nanoFahr next
to the Fahr repository. `frc` is the `frc/frc` script, which runs the compiler built at `build/frc` beside it. `holdir` sets `HOLDIR` for the commands
that need HOL4; `fahrRepo`, `microFahrRepo` and `nanoFahrRepo` say where the documentation is when it cannot be found from the tools.

**`fahr-lsp prove FILE`** runs `frc prove FILE`, and prints each function that is not proved, or left out, as `FILE:LINE:COL: warning: ...` at the
function, which editors' problem panes read. The rest of what `frc prove` says is printed as it is.

```bash
FAHR_FRC=../Fahr/frc/frc FAHR_MFC=../microFahr/build/mfc FAHR_NFAS=../microFahr/build/nfas node test.js
```

`FAHR_LSP_TRACE=FILE`, or the setting `trace`, makes the server append a line to FILE for each message: what the editor asked, and how many diagnostics it sent for which file.
