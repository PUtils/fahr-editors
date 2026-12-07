# Fahr for Sublime Text

Copy or link `Fahr` into Sublime's packages:

```bash
ln -s "$PWD/editors/sublime/Fahr" ~/Library/Application\ Support/Sublime\ Text/Packages/Fahr
```

For the language server, the [LSP](https://packagecontrol.io/packages/LSP) package with a client whose command is `["fahr-lsp", "--stdio"]` and
whose selector is `source.fahr | source.fahr-config | source.mfahr | source.nfahr | source.fp`.
