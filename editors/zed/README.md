# Fahr for Zed

Tree-sitter highlighting for `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp`, `fahr-lsp`, and tasks for `frc check`, `build`,
`prove`, `hol`, `asm` and `fix` on the file open.

## Installing locally

1. Put `fahr-lsp` on PATH: see [lsp](../../lsp/README.md).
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
