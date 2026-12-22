# make           writes the grammars from Fahr's docs/grammar.md, generates the parsers, and lays out the editors' packages
# make check-vscode runs the VS Code extension inside VS Code
# make check     parses Fahr's examples, checks the TextMate grammars with VS Code's engine, runs the language server's and debugger's tests,
#                and checks the Linguist package
# FAHR_FRC defaults to the Fahr repository's frc, FAHR_NFAS, FAHR_NFDBG and FAHR_NFRUN to ../nanoFahr/build (nfdbg: make -C debug cli there), and mfc is looked for on PATH.
# TREE_SITTER is the tree-sitter CLI (0.25; by default the one tools/tree-sitter-cli installs), FAHR the Fahr repository; FAHR_FRC, FAHR_MFC and FAHR_NFAS the tools, for the server's test.
TREE_SITTER ?= $(CURDIR)/tools/tree-sitter-cli/node_modules/.bin/tree-sitter
PYTHON ?= python3
FAHR ?= $(abspath $(CURDIR)/../Fahr)
FAHR_FRC ?= $(FAHR)/frc/frc
FAHR_NFAS ?= $(wildcard $(abspath $(CURDIR)/../nanoFahr/build/nfas))
FAHR_NFDBG ?= $(wildcard $(abspath $(CURDIR)/../nanoFahr/build/nfdbg))
FAHR_NFRUN ?= $(wildcard $(abspath $(CURDIR)/../nanoFahr/build/nfrun))
export TREE_SITTER FAHR FAHR_FRC FAHR_NFAS FAHR_NFDBG FAHR_NFRUN

all: grammars textmate editors

$(CURDIR)/tools/tree-sitter-cli/node_modules/.bin/tree-sitter:
	cd tools/tree-sitter-cli && npm install --no-audit --no-fund --silent

grammars: $(TREE_SITTER)
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fahr
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fahr_config
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-mfahr
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fp
	cd tree-sitter/tree-sitter-nfahr && $(TREE_SITTER) generate --abi 14

textmate: grammars
	$(PYTHON) tools/gen_textmate.py

editors: textmate
	$(PYTHON) tools/sync_editors.py

check: $(TREE_SITTER)
	$(PYTHON) tools/check_corpus.py
	cd tools/textmate-check && npm install --no-audit --no-fund --silent && node check.js
	cd lsp && node test.js
	cd dap && node test.js && node test_fahr.js && node test_run.js
	@if command -v ruby >/dev/null; then $(MAKE) --no-print-directory check-linguist; else echo 'linguist: skipped, no ruby'; fi

# Checks linguist/, the package for GitHub Linguist, against the grammars and samples (Ruby, as Linguist is).
check-linguist: $(TREE_SITTER)
	ruby linguist/check.rb

# Runs the VS Code extension's test inside VS Code (VSCODE, by default the one in /Applications), with a folder open and with files on their own.
check-vscode:
	cd editors/vscode && ./test/run.sh
	cd editors/vscode && FAHR_TEST_NO_FOLDER=1 ./test/run.sh

.PHONY: all grammars textmate editors check check-vscode check-linguist jetbrains

# The plugin for CLion and the other JetBrains IDEs: editors/jetbrains/plugin/build/Fahr.zip
jetbrains: editors
	editors/jetbrains/plugin/build.sh
