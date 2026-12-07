#!/usr/bin/env python3
"""Runs tree-sitter generate on a grammar, made again by gen_fahr.py if it is one of its, and adds each conflict it reports to the grammar's conflicts.json, until it has none.

usage: settle_conflicts.py DIR      DIR is one of tree-sitter/tree-sitter-*, whose grammar.js reads conflicts.json; TREE_SITTER is the CLI, by default tree-sitter
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TS = os.environ.get("TREE_SITTER", "tree-sitter")


def main():
    d = sys.argv[1]
    path = os.path.join(d, "conflicts.json")
    sets = json.load(open(path)) if os.path.exists(path) else []
    json.dump(sets, open(path, "w"), indent=0)
    for _ in range(400):
        if os.path.basename(os.path.abspath(d)) in ("tree-sitter-fahr", "tree-sitter-fahr_config"):
            subprocess.run([sys.executable, os.path.join(HERE, "tools", "gen_fahr.py")], check=True)
        # ABI 14, which older editors still load as well as new ones.
        r = subprocess.run([TS, "generate", "--abi", "14"], cwd=d, capture_output=True, text=True)
        if r.returncode == 0:
            # tree-sitter names the conflicts that a later grammar no longer has; they go, and the grammar is made again.
            block = (r.stdout + r.stderr).split("unnecessary conflicts", 1)
            gone = [sorted(re.findall(r"`([^`]+)`", line)) for line in block[1].splitlines() if "`" in line] if len(block) > 1 else []
            if gone:
                sets = [s for s in sets if sorted(s) not in gone]
                json.dump(sets, open(path, "w"), indent=0)
                print(f"unnecessary: {len(gone)}", flush=True)
                continue
            print(f"{d}: {len(sets)} conflicts")
            return
        m = re.search(r"Add a conflict for these rules: (.*)", r.stderr)
        if not m:
            sys.exit(r.stderr)
        new = sorted(re.findall(r"`([^`]+)`", m.group(1)))
        if new in sets:
            sys.exit("the same conflict again:\n" + r.stderr)
        sets.append(new)
        print("conflict:", " ".join(new), flush=True)
        json.dump(sets, open(path, "w"), indent=0)
    sys.exit("too many conflicts")


if __name__ == "__main__":
    main()
