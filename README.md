# Fahr editors

> **Work in progress — not finished.** Fahr editor support is under active development and incomplete — language coverage and features are still changing, and it is not ready for production use. It is public so the work can be followed and built on as it develops.

Editor support for the Fahr family: Fahr (`.fahr`, `.ifahr`, `fahr.config`), microFahr (`.mfahr`), nanoFahr assembly (`.nfahr`) and the prover's
language (`.fp`, and the `spec`, `theorem` and `example` items of microFahr).

| Part | What it is | Where |
|---|---|---|
| Tree-sitter grammars | One per language. Fahr's and `fahr.config`'s are written from the rules of Fahr's `docs/grammar.md` | [tree-sitter](tree-sitter/README.md) |
| TextMate grammars | For editors without tree-sitter, from the same lists of words | [textmate](textmate/README.md) |
| `fahr-lsp` | A language server: frc's, mfc's and nfas's diagnostics on save, `frc fix` as a quick fix, hover from the reference, go to definition | [lsp](lsp/README.md) |
| `fahr-dap` | A debug adapter over nanoFahr's `nfdbg`: breakpoints and steps in `.fahr`, `.nfahr` and `.nfb` programs, forwards and back; and Run, without it | [dap](dap/README.md) |
| VS Code | TextMate highlighting, `fahr-lsp`, `fahr-dap`, and commands for `frc build`, `check`, `prove`, `hol`, `asm` and the HOL4 check | [editors/vscode](editors/vscode/README.md) |
| Zed | Tree-sitter highlighting, `fahr-lsp`, `fahr-dap`, and tasks | [editors/zed](editors/zed/README.md) |
| JetBrains (CLion, IntelliJ) | A plugin: the TextMate grammars, and `fahr-lsp` and `fahr-dap` through LSP4IJ; External Tools | [editors/jetbrains](editors/jetbrains/README.md) |
| Sublime Text, Helix, Neovim | Grammars and configuration | [sublime](editors/sublime/README.md), [helix](editors/helix/languages.toml), [neovim](editors/neovim/fahr.lua) |

## Building

```bash
make            # grammars from ../Fahr/docs/grammar.md, parsers, TextMate grammars, and each editor's package
make check      # the grammars against Fahr's examples, the TextMate grammars with VS Code's engine, and the server's test
```

`make` installs the tree-sitter CLI 0.25 into `tools/tree-sitter-cli` with npm (or uses `TREE_SITTER`), and needs the Fahr repository next to this one or as `FAHR`. The generated parsers and packages
are kept in the repository, so installing needs neither.

## What is checked

- **Fahr:** every example of `docs/grammar.md`, the programs in `examples/` and `tests/`, the snippets of `tests/check_frc.py` and its case files,
  and 300 programs made up from the rules as `check_frc.py` makes them. Each one the page's grammar reads parses here with no error.
- **microFahr:** frc's sources, microFahr's examples and the examples of its reference. **The prover:** nanoFahr's `prover/*.fp` and microFahr's
  proof items. **Assembly:** every `.nfahr` file in nanoFahr and microFahr.
- **TextMate:** chosen words in each language have the scope they should, as VS Code's own engine tokenizes them.
- **`fahr-lsp`:** an editor's session over stdio, with frc, mfc and nfas.

## Limits

- A label whose value is code, used as code, as `@FOUR_TIMES (for (...))` and then `FOUR_TIMES { }`, is not read: labels are replaced before the
  grammar applies, and a highlighter sees the text as written.
- Fahr's grammar is more lenient than the page: of the examples the page refuses, about one in ten parse. A highlighter has no need to refuse them;
  frc's diagnostics do.
