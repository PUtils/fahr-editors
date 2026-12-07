# Tree-sitter grammars

| Grammar | Files | Written |
|---|---|---|
| `tree-sitter-fahr` | `.fahr`, `.ifahr` | By [`tools/gen_fahr.py`](../tools/gen_fahr.py), from the rules of Fahr's `docs/grammar.md` |
| `tree-sitter-fahr_config` | `fahr.config` | The same |
| `tree-sitter-mfahr` | `.mfahr` | By hand, from mfc's `src/parse.c` |
| `tree-sitter-nfahr` | `.nfahr` | By hand, from nanoFahr's `docs/assembly.md` |
| `tree-sitter-fp` | `.fp` | By hand, from nanoFahr's `prover/grammar.md` |

**Fahr's grammar is the page's.** `gen_fahr.py` reads the ebnf blocks with Fahr's own `tests/check_grammar.py`, and writes each rule as a
tree-sitter rule. What tree-sitter needs beyond them is in the generator: how each token class is written, which rules are hidden (the levels that
only set how tightly operators bind), and the words of the page by highlight capture. The three tokens that depend on what follows, `TRY`, `RAW` and
a label's definition, are in `src/scanner.c`. A `TYPENAME` is a `NAME` the compiler knows to be a type, which a parser cannot know, so both readings
are kept until one fails: the conflicts in `conflicts.json`, which [`tools/settle_conflicts.py`](../tools/settle_conflicts.py) collects from
`tree-sitter generate`.

**Injections.** The text of `lang nano { }` in Fahr is highlighted as nanoFahr assembly, and microFahr's proof items as the prover's language.

```bash
python3 tools/settle_conflicts.py tree-sitter/tree-sitter-fahr    # after docs/grammar.md changes
python3 tools/check_corpus.py --random 1000                       # Fahr's examples, and 1000 made-up programs
```
