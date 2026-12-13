# Fahr for Zed

Tree-sitter highlighting for `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp`, `fahr-lsp`, and tasks for `frc check`, `build`,
`prove`, `hol`, `asm` and `fix` on the file open; and the debugger `fahr`, over nanoFahr's `nfdbg`, which steps back as well as forward.

## Installing locally

1. Put `fahr-lsp` and `fahr-dap` on PATH: see [lsp](../../lsp/README.md) and [dap](../../dap/README.md).
2. Zed builds the extension's Rust part itself, and needs Rust from rustup for it.
3. Zed takes the grammars from a commit of this repository. After a commit, run `python3 tools/sync_editors.py`, which writes that commit into
   `extension.toml`.
4. In Zed: **zed: install dev extension**, and choose `editors/zed`.

Settings, in Zed's `settings.json`:

```json
{
  "lsp": {
    "fahr-lsp": {
      "initialization_options": { "frc": "~/CLionProjects/Fahr/frc/frc" },
      "binary": { "path": "/path/to/fahr-lsp", "arguments": ["--stdio"] }
    }
  }
}
```

`binary` is needed only if `fahr-lsp` is not on PATH.

## Running

The task **run** (`task: spawn`, or the ▶ at `main`) runs the file open with `fahr-dap --run`: a `.fahr` is built with `frc build` and run,
a `.nfahr` is assembled and run on nanoFahr's `nfrun`. The output and the exit value are in the terminal.

## Debugging

A scenario in `.zed/debug.json`, then **debugger: start**:

```json
[{ "label": "Debug count.nfahr", "adapter": "fahr", "request": "launch", "program": "$ZED_WORKTREE_ROOT/count.nfahr", "stopOnEntry": true }]
```

`program` is a `.fahr`, `.nfahr` or `.nfb`; `nfdbg`, `nfas` and `frc` say where the tools are, if not on PATH.
