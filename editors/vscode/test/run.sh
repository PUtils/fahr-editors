#!/bin/sh
# Runs test/suite.js inside VS Code, in a fresh profile with no other extensions, with this folder as the extension under development.
#   test/run.sh        VSCODE is VS Code's executable; FAHR the Fahr repository; FAHR_FRC, FAHR_MFC, FAHR_NFAS and FAHR_NFDBG the tools (the debugger is tested if FAHR_NFDBG is set, Run if FAHR_NFRUN is)
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
VSCODE=${VSCODE:-"/Applications/Visual Studio Code.app/Contents/MacOS/Code"}
FAHR=${FAHR:-$(cd "$here/../../../Fahr" && pwd)}
export FAHR
profile=$(cd "$(mktemp -d)" && pwd -P)
# FAHR_TEST_NO_FOLDER=1 opens the files on their own, with no folder. FAHR_TEST_KEEP=1 keeps the profile, with VS Code's logs.
[ -n "$FAHR_TEST_KEEP" ] && echo "profile: $profile" || trap 'rm -rf "$profile"' EXIT
mkdir -p "$profile/User" "$profile/work"
# The files are made in a folder opened as the workspace, as a project is.
FAHR_TEST_DIR=$profile/work
export FAHR_TEST_DIR
# The tools, as settings, so that the settings' way to the server is what is tested.
node -e '
const s = { "fahr.frc": process.env.FAHR_FRC || process.env.FAHR + "/frc/frc" };
if (process.env.FAHR_MFC) s["fahr.mfc"] = process.env.FAHR_MFC;
if (process.env.FAHR_NFAS) s["fahr.nfas"] = process.env.FAHR_NFAS;
if (process.env.FAHR_NFDBG) s["fahr.nfdbg"] = process.env.FAHR_NFDBG;
if (process.env.FAHR_NFRUN) s["fahr.nfrun"] = process.env.FAHR_NFRUN;
s["security.workspace.trust.enabled"] = false;
s["extensions.autoCheckUpdates"] = false;
s["update.mode"] = "none";
require("fs").writeFileSync(process.argv[1], JSON.stringify(s, null, 2));' "$profile/User/settings.json"
folder=$FAHR_TEST_DIR
[ -n "$FAHR_TEST_NO_FOLDER" ] && folder=
"$VSCODE" --user-data-dir "$profile" --extensions-dir "$profile/extensions" --disable-extensions --disable-workspace-trust \
  --skip-welcome --skip-release-notes --new-window \
  --extensionDevelopmentPath="$here" --extensionTestsPath="$here/test/suite.js" ${folder:+"$folder"}
