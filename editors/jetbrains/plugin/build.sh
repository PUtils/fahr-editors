#!/bin/sh
# Builds the Fahr plugin for CLion and the other JetBrains IDEs into build/Fahr, and as build/Fahr.zip to install from disk.
#   build.sh        IDE is the IDE to compile against (by default /Applications/CLion.app), LSP4IJ the folder of the LSP4IJ plugin
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
IDE=${IDE:-/Applications/CLion.app/Contents}
LSP4IJ=${LSP4IJ:-$(ls -d "$HOME"/Library/Application\ Support/JetBrains/*/plugins/lsp4ij 2>/dev/null | tail -n 1)}
[ -d "$LSP4IJ" ] || { echo "build.sh: LSP4IJ was not found: install it in the IDE, or set LSP4IJ" >&2; exit 2; }
out=$here/build
rm -rf "$out" && mkdir -p "$out/classes" "$out/Fahr/lib" "$out/Fahr/server" "$out/Fahr/bundle"
cp="$IDE/lib/*:$IDE/plugins/textmate/lib/*:$LSP4IJ/lib/*"
javac --release 21 -nowarn -cp "$cp" -d "$out/classes" "$here"/src/fahr/*.java
cp -R "$here/resources/." "$out/classes/"
(cd "$out/classes" && jar cf "$out/Fahr/lib/fahr.jar" .)
# The servers, and the TextMate grammars laid out as the VS Code extension has them, which is what the TextMate plugin reads.
cp "$root/lsp/fahr-lsp.js" "$root/dap/fahr-dap.js" "$out/Fahr/server/"
vs=$root/editors/vscode
cp "$vs/package.json" "$vs/language-configuration.json" "$vs/language-configuration-asm.json" "$out/Fahr/bundle/"
cp -R "$vs/syntaxes" "$out/Fahr/bundle/"
(cd "$out" && rm -f Fahr.zip && zip -qr Fahr.zip Fahr)
echo "built $out/Fahr.zip"
