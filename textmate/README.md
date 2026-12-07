# TextMate grammars

`source.fahr`, `source.fahr-config`, `source.mfahr`, `source.nfahr` and `source.fp`, written by [`tools/gen_textmate.py`](../tools/gen_textmate.py).
Fahr's words come from `spec/fahr-words.json` and `spec/fahr-captures.json`, which `gen_fahr.py` writes from `docs/grammar.md`, so a word gets the
same colour here as in the tree-sitter grammar. A word that has a meaning in only one place, as `send` in a protocol, is not coloured after a `.` or
before a `(`, where it is a name.

VS Code uses them as they are, JetBrains IDEs through the VS Code folder (a TextMate bundle), and Sublime Text as `.tmLanguage` files.

```bash
cd tools/textmate-check && npm install && node check.js            # the checks
node tools/textmate-check/check.js FILE                           # each token of FILE with its scopes
```
