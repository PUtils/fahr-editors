# Fahr for CLion and other JetBrains IDEs

## Highlighting

The TextMate bundle is the VS Code folder. Run `python3 tools/sync_editors.py` once, then in the IDE: **Settings → Editor → TextMate Bundles → +**,
and choose `editors/vscode`. `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp` files open highlighted.

## The language server

With the [LSP4IJ](https://plugins.jetbrains.com/plugin/23257-lsp4ij) plugin: **Settings → Languages & Frameworks → Language Servers → +**, then
**Template → Import from custom template**, and choose `lsp4ij-template`. It runs `fahr-lsp --stdio`, so `fahr-lsp` has to be on PATH; the
template's `initializationOptions.json` says where frc, mfc, nfas and HOL4 are if they are not. Without the import, the same by hand: command
`fahr-lsp --stdio`, and the file name patterns of `template.json`, each with its language id. Diagnostics, quick fixes, hover and go to definition
then work as in VS Code.

## Commands

`tools/Fahr.xml` adds **Tools → External Tools → Fahr**: frc check, build, prove, fix and hol, and the HOL4 check, on the file open. A message's
`file:line:col` is a link. Copy it to the IDE's `tools` folder, as `~/Library/Application Support/JetBrains/CLion2025.2/tools/` on macOS, and restart.
The HOL4 check needs the path variable `FAHR_REPO`: **Settings → Appearance & Behavior → Path Variables**.
