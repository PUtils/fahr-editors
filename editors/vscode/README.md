# Fahr for VS Code

Highlighting for `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp`, with `lang nano` blocks as assembly and microFahr's proof items in
the prover's language; `fahr-lsp`'s diagnostics, quick fixes, hover and go to definition; and the commands **Fahr: frc build**, **frc check**,
**frc prove**, **frc hol**, **frc asm**, **frc fix** and **Check the build in HOL4**. Build and prove are also on the editor's run button. Their
problems go to the Problems pane; with no folder open, where VS Code runs no task, their output goes to the **Fahr** output channel.

**Running:** **Fahr: Run this program**, first on the editor's run button, or `Ctrl+F5`: a `.fahr` is built with `frc build` and run, a
`.nfahr` is assembled and run on nanoFahr's `nfrun`. Its output and exit value are in the Debug Console. `fahr.nfrun` says where `nfrun` is.

**Debugging:** `.fahr`, `.nfahr` and `.nfb` programs, in nanoFahr's `nfdbg` through [fahr-dap](../../dap/README.md): breakpoints, steps, and
**Step Back** and **Reverse Continue**, also from the end of the program. **Fahr: Debug this program** is on the run button, and `F5` with no
`launch.json` debugs the file open. The debug console takes `nfdbg`'s commands, as `seek 120`. `fahr.nfdbg` says where `nfdbg` is.

## Installing locally

```bash
python3 tools/sync_editors.py                         # from the repository's root: copies the grammars and the server in
cd editors/vscode && npm install
ln -s "$PWD" ~/.vscode/extensions/fahr.fahr-0.1.0     # then reload VS Code
```

Or as a package: `npx @vscode/vsce package --allow-missing-repository --skip-license --no-rewrite-relative-links`, then `code --install-extension fahr-0.1.0.vsix`.

**Checking it inside VS Code:** `make check-vscode` from the repository's root, or `test/run.sh` here, runs `test/suite.js` in VS Code itself:
diagnostics, quick fixes, hover, the commands, and the debugger if `FAHR_NFDBG` is set.

**Settings:** `fahr.frc`, `fahr.mfc` and `fahr.nfas` if the tools are not on PATH (for example `~/CLionProjects/Fahr/frc/frc`), `fahr.holdir` for
`frc prove` and the HOL4 check, and `fahr.fahrRepo`, `fahr.microFahrRepo` and `fahr.nanoFahrRepo` if hover cannot find the reference.
