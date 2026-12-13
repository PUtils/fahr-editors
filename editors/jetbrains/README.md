# Fahr for CLion and other JetBrains IDEs

A plugin: highlighting for `.fahr`, `.ifahr`, `fahr.config`, `.mfahr`, `.nfahr` and `.fp` from the TextMate grammars; `fahr-lsp`'s diagnostics,
quick fixes, hover and go to definition; and the debugger `fahr-dap`, over nanoFahr's `nfdbg`, which steps back as well as forward. The language
server and the debugger run through the [LSP4IJ](https://plugins.jetbrains.com/plugin/23257-lsp4ij) plugin.

## Installing locally

1. Install LSP4IJ: **Settings → Plugins → Marketplace**, or `clion installPlugins com.redhat.devtools.lsp4ij` with the IDE closed.
2. Build the plugin: `make jetbrains` from the repository's root, or `plugin/build.sh` (it compiles against `/Applications/CLion.app`; `IDE`
   says which IDE). It writes `plugin/build/Fahr.zip`.
3. **Settings → Plugins → ⚙ → Install Plugin from Disk**, and choose `Fahr.zip`; or unzip it into the IDE's `plugins` folder. Restart the IDE.

The plugin carries `fahr-lsp.js` and `fahr-dap.js`, and runs them with `node` from the login shell's PATH (`FAHR_NODE` says which).

**Settings → Languages & Frameworks → Fahr** says where frc, mfc, nfas and nfdbg are. Empty, they are looked for as fahr-lsp's
[README](../../lsp/README.md) says: on PATH, or above the file. A change applies when the language server restarts (**Language Servers**
tool window, or reopening the project).

## Running

**Run 'file'** on a `.fahr`, `.nfahr` or `.nfb`, from the editor's or the project tree's context menu, or a **Fahr** run configuration
(**Run → Edit Configurations → + → Fahr**: the program and its arguments). A `.fahr` is built with `frc build` and run, a `.nfahr` is
assembled and run on nanoFahr's `nfrun`; the output and the exit code are in the Run tool window. The **Debug Adapter Protocol**
configuration's Run button runs it the same way, without the debugger.

## Debugging

**Run → Edit Configurations → + → Debug Adapter Protocol**, server **Fahr (fahr-dap, over nfdbg)**, and the program as the file: a `.fahr`,
`.nfahr` or `.nfb`. With no file, the one open in the editor. Line breakpoints in those files, Step Over and Into, Step Back, the registers
and the machine's state; the launch JSON can set `"stopOnEntry": true`. The same configuration as a file, in `.idea/runConfigurations/`:

```xml
<component name="ProjectRunConfigurationManager">
  <configuration name="Debug count.nfahr" type="DAPConfiguration" factoryName="DAPConfiguration">
    <option name="file" value="$PROJECT_DIR$/count.nfahr" />
    <option name="debugMode" value="LAUNCH" />
    <option name="launchConfiguration" value="{&quot;request&quot;: &quot;launch&quot;, &quot;program&quot;: &quot;${file}&quot;}" />
    <option name="serverId" value="fahr-dap" />
    <option name="serverName" value="Fahr (fahr-dap, over nfdbg)" />
    <method v="2" />
  </configuration>
</component>
```

## Commands

`tools/Fahr.xml` adds **Tools → External Tools → Fahr**: frc check, build, prove, fix and hol, and the HOL4 check, on the file open. A message's
`file:line:col` is a link. Copy it to the IDE's `tools` folder, as `~/Library/Application Support/JetBrains/CLion2025.2/tools/` on macOS, and restart.
The HOL4 check needs the path variable `FAHR_REPO`: **Settings → Appearance & Behavior → Path Variables**.

## Without the plugin

The TextMate bundle alone is the VS Code folder: **Settings → Editor → TextMate Bundles → +**, and choose `editors/vscode`. The language server
alone: LSP4IJ's **Settings → Languages & Frameworks → Language Servers → + → Template → Import from custom template**, and choose
`lsp4ij-template`.
