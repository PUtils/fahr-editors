# Fahr for VS Code

Highlighting for `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp`, with `lang nano` blocks as assembly and microFahr's proof items in
the prover's language; `fahr-lsp`'s diagnostics, quick fixes, hover and go to definition; and the commands **Fahr: frc build**, **frc check**,
**frc prove**, **frc hol**, **frc asm**, **frc fix** and **Check the build in HOL4**. Build and prove are also on the editor's run button. Their
problems go to the Problems pane.

## Installing locally

```bash
python3 tools/sync_editors.py                         # from the repository's root: copies the grammars and the server in
cd editors/vscode && npm install
ln -s "$PWD" ~/.vscode/extensions/fahr.fahr-0.1.0     # then reload VS Code
```

Or as a package: `npx @vscode/vsce package`, then `code --install-extension fahr-0.1.0.vsix`.

**Settings:** `fahr.frc`, `fahr.mfc` and `fahr.nfas` if the tools are not on PATH (for example `~/CLionProjects/Fahr/frc/frc`), `fahr.holdir` for
`frc prove` and the HOL4 check, and `fahr.fahrRepo`, `fahr.microFahrRepo` and `fahr.nanoFahrRepo` if hover cannot find the reference.
