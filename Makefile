# make           writes the grammars from Fahr's docs/grammar.md, generates the parsers, and lays out the editors' packages
# make check     parses Fahr's examples, checks the TextMate grammars with VS Code's engine, and runs the language server's test
# TREE_SITTER is the tree-sitter CLI (0.25), FAHR the Fahr repository; FAHR_FRC, FAHR_MFC and FAHR_NFAS the tools, for the server's test.
TREE_SITTER ?= tree-sitter
PYTHON ?= python3
export TREE_SITTER

all: grammars textmate editors

grammars:
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fahr
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fahr_config
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-mfahr
	$(PYTHON) tools/settle_conflicts.py tree-sitter/tree-sitter-fp
	cd tree-sitter/tree-sitter-nfahr && $(TREE_SITTER) generate --abi 14

textmate: grammars
	$(PYTHON) tools/gen_textmate.py

editors: textmate
	$(PYTHON) tools/sync_editors.py

check:
	$(PYTHON) tools/check_corpus.py
	cd tools/textmate-check && npm install --no-audit --no-fund --silent && node check.js
	cd lsp && node test.js

.PHONY: all grammars textmate editors check
