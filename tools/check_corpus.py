#!/usr/bin/env python3
"""Parses Fahr's own examples with the tree-sitter grammars, and compares each with what Fahr's tests/check_grammar.py says of it.

The examples: every fahr, ifahr and fahr-config block in docs/grammar.md, the programs in examples/ and tests/, the snippets in tests/check_frc.py
and its case files, and programs made up from the rules as check_frc.py makes them. A program the page's grammar reads has to parse with no error
here. One it refuses may parse here, as a highlighter is more lenient than a compiler; how many do is printed.

usage: check_corpus.py [--random N] [--seed S] [-v]     FAHR is the Fahr repository; TREE_SITTER is the CLI
"""
import glob
import os
import random
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAHR = os.environ.get("FAHR", os.path.join(os.path.dirname(HERE), "Fahr"))
TS = os.environ.get("TREE_SITTER", "tree-sitter")
sys.path.insert(0, os.path.join(FAHR, "tests"))
sys.path.insert(0, os.path.join(FAHR, "frc"))
import check_grammar as g  # noqa: E402
import check_frc as f  # noqa: E402

LANG = {"fahr": "fahr", "ifahr": "fahr", "fahr-config": "fahr_config"}
START = {"fahr": "program", "ifahr": "interface", "fahr-config": "config"}
# Labels are replaced before the grammar applies, and tree-sitter sees the text as written: a label whose value is code, used as code, is
# outside what a highlighter can read.
LABEL_CODE = re.compile(r"@\w+ \((for|while|if|\{|\(\)|\w+ =)")


def cases(count, seed):
    page = open(os.path.join(FAHR, "docs", "grammar.md"), encoding="utf8").read()
    out = [(f"grammar.md {kind} example {n}", kind.removesuffix("-refused"), code)
           for n, (kind, code) in enumerate(re.findall(r"```((?:i?fahr|fahr-config)(?:-refused)?)\n(.*?)```", page, re.S), 1)]
    for path in sorted(glob.glob(os.path.join(FAHR, "examples", "*.fahr")) + glob.glob(os.path.join(FAHR, "tests", "*.fahr"))):
        out.append((os.path.relpath(path, FAHR), "fahr", open(path, encoding="utf8").read()))
    out += [(f"odd value {v!r}", "fahr", f"ngc void f() {{ x = {v}; }}\n") for v in f.ODD]
    out += [(f"program {c!r}", "fahr", c + "\n") for c in f.WHOLE if not LABEL_CODE.search(c)]
    snippets = [*f.WRONG, *f.PROOFS, *f.CONTRACTS, *f.TOLD, *(c for _, c, _ in f.CASES)]
    out += [(f"snippet {c!r}", "fahr", c.replace("$", "ngc void f() {") + "\n") for c in snippets if not LABEL_CODE.search(c)]
    out += [(f"fahr.config {c!r}", "fahr-config", c + "\n") for c, _, _ in f.OPTIONS]
    import tables
    rules, _ = tables.load()
    out += [(name + f", seed {seed}", kind.removesuffix("-refused"), code) for name, kind, code in f.made_up(rules, count, random.Random(seed))]
    return out


def main():
    sys.setrecursionlimit(100000)
    args = sys.argv[1:]
    count = int(args[args.index("--random") + 1]) if "--random" in args else 300
    seed = int(args[args.index("--seed") + 1]) if "--seed" in args else 1
    verbose = "-v" in args
    page = open(os.path.join(FAHR, "docs", "grammar.md"), encoding="utf8").read()
    rules = g.read_rules(page)
    keywords = set(re.search(r"\*\*Keywords:\*\* `(.*?)`", page, re.S)[1].split())
    all_cases = cases(count, seed)
    tmp = tempfile.mkdtemp()
    files = {"fahr": [], "fahr_config": []}
    truth = {}
    for i, (name, kind, code) in enumerate(all_cases):
        try:
            n, _ = g.readings(rules, keywords, code, START[kind])
        except (g.Bad, IndexError, KeyError):
            n = 0
        ext = ".fahr" if LANG[kind] == "fahr" else ".config"
        path = os.path.join(tmp, f"{i}{ext}")
        open(path, "w", encoding="utf8").write(code)
        files[LANG[kind]].append(path)
        truth[path] = (name, n > 0, code)
    errors = set()
    for lang, paths in files.items():
        if not paths:
            continue
        r = subprocess.run([TS, "parse", "--quiet", "--stat", *paths], cwd=os.path.join(HERE, "tree-sitter", "tree-sitter-" + lang), capture_output=True, text=True)
        for line in r.stdout.splitlines():
            m = re.match(r"(\S+)\s+Parse:.*\((ERROR|MISSING)", line)
            if m:
                errors.add(m.group(1))
    missed = [p for p, (_, ok, _) in truth.items() if ok and p in errors]
    lenient = [p for p, (_, ok, _) in truth.items() if not ok and p not in errors]
    good = sum(ok for _, ok, _ in truth.values())
    for p in missed:
        name, _, code = truth[p]
        print(f"not parsed: {name}" + (f"\n{code}" if verbose else ""))
    print(f"corpus: {len(truth)} examples; {good - len(missed)} of the {good} the grammar reads parse with no error; "
          f"{len(lenient)} of the {len(truth) - good} it refuses parse anyway")
    sys.exit(1 if missed else 0)


if __name__ == "__main__":
    main()
