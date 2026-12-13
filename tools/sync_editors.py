#!/usr/bin/env python3
"""Lays out each editor's package from the shared grammars, queries and language server:

  editors/vscode/syntaxes, server         the TextMate grammars, fahr-lsp.js and fahr-dap.js
  editors/zed/languages, extension.toml   the tree-sitter queries, each language's settings and tasks, and the grammars at this repository's HEAD
  editors/sublime/Fahr                    the TextMate grammars as .tmLanguage, and the comment settings
  editors/helix/runtime/queries           the tree-sitter queries, under Helix's names
  editors/neovim/queries                  the same, for nvim-treesitter

usage: sync_editors.py
"""
import json
import os
import plistlib
import shutil
import subprocess

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ED = os.path.join(HERE, "editors")

# Each language: its tree-sitter grammar, its TextMate grammar, its name in editors, and how its files are named.
LANGS = [
    {"id": "fahr", "grammar": "fahr", "tm": "fahr", "name": "Fahr", "suffixes": ["fahr", "ifahr"], "comment": "//"},
    {"id": "fahr-config", "grammar": "fahr_config", "tm": "fahr-config", "name": "fahr.config", "suffixes": ["fahr.config"], "comment": "//"},
    {"id": "mfahr", "grammar": "mfahr", "tm": "mfahr", "name": "microFahr", "suffixes": ["mfahr"], "comment": "//"},
    {"id": "nfahr", "grammar": "nfahr", "tm": "nfahr", "name": "nanoFahr assembly", "suffixes": ["nfahr"], "comment": ";"},
    {"id": "fp", "grammar": "fp", "tm": "fp", "name": "Fahr prover", "suffixes": ["fp"], "comment": "//"},
]

# Tasks for Zed: running the file open (fahr-dap --run: frc build and the program, or nfas and nfrun), and what frc does to it. Problems from them are in the terminal; the diagnostics in the editor come from fahr-lsp.
ZED_RUN = {"label": "run $ZED_FILENAME", "command": "fahr-dap", "args": ["--run", "$ZED_FILE"], "tags": ["fahr-run"]}
ZED_TASKS = [
    ZED_RUN,
    {"label": "frc check $ZED_FILENAME", "command": "frc", "args": ["check", "$ZED_FILENAME"]},
    {"label": "frc build $ZED_FILENAME", "command": "frc", "args": ["build", "$ZED_FILENAME"]},
    {"label": "frc prove $ZED_FILENAME", "command": "fahr-lsp", "args": ["prove", "$ZED_FILENAME"]},
    {"label": "frc hol $ZED_FILENAME", "command": "frc", "args": ["hol", "$ZED_FILENAME"]},
    {"label": "frc asm $ZED_FILENAME", "command": "frc", "args": ["asm", "$ZED_FILENAME"]},
    {"label": "frc fix $ZED_FILENAME --write", "command": "frc", "args": ["fix", "$ZED_FILENAME", "--write"]},
]


def queries(grammar):
    return os.path.join(HERE, "tree-sitter", f"tree-sitter-{grammar}", "queries")


def copy_queries(grammar, dest):
    os.makedirs(dest, exist_ok=True)
    for f in os.listdir(queries(grammar)):
        if f.endswith(".scm"):
            shutil.copyfile(os.path.join(queries(grammar), f), os.path.join(dest, f))


def vscode():
    d = os.path.join(ED, "vscode")
    os.makedirs(os.path.join(d, "syntaxes"), exist_ok=True)
    os.makedirs(os.path.join(d, "server"), exist_ok=True)
    for lang in LANGS:
        shutil.copyfile(os.path.join(HERE, "textmate", f"{lang['tm']}.tmLanguage.json"), os.path.join(d, "syntaxes", f"{lang['tm']}.tmLanguage.json"))
    shutil.copyfile(os.path.join(HERE, "lsp", "fahr-lsp.js"), os.path.join(d, "server", "fahr-lsp.js"))
    shutil.copyfile(os.path.join(HERE, "dap", "fahr-dap.js"), os.path.join(d, "server", "fahr-dap.js"))


def head():
    r = subprocess.run(["git", "rev-parse", "HEAD"], cwd=HERE, capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def repository():
    """The remote's https URL, which Zed can fetch from anywhere; else this folder, for a repository with no remote."""
    r = subprocess.run(["git", "remote", "get-url", "origin"], cwd=HERE, capture_output=True, text=True)
    url = r.stdout.strip() if r.returncode == 0 else ""
    if url.startswith("git@github.com:"):
        url = "https://github.com/" + url[len("git@github.com:"):]
    return url or "file://" + HERE


def toml_list(xs):
    return "[" + ", ".join(json.dumps(x) for x in xs) + "]"


def zed():
    d = os.path.join(ED, "zed")
    rev = head()
    repo = repository()
    lines = [
        "# Written by tools/sync_editors.py. The grammars are this repository's, at the commit it was run at, which has to be pushed.",
        'id = "fahr"',
        'name = "Fahr"',
        'version = "0.1.0"',
        "schema_version = 1",
        "authors = []",
        'description = "Fahr, microFahr, nanoFahr assembly and the Fahr prover: tree-sitter highlighting, and frc\'s diagnostics through fahr-lsp"',
        f'repository = "{repo}"',
        "",
    ]
    for lang in LANGS:
        lines += [f"[grammars.{lang['grammar']}]", f'repository = "{repo}"', f'rev = "{rev or "COMMIT-THIS-REPOSITORY-FIRST"}"',
                  f'path = "tree-sitter/tree-sitter-{lang["grammar"]}"', ""]
    lines += ["[language_servers.fahr-lsp]", 'name = "fahr-lsp"', "languages = " + toml_list([l["name"] for l in LANGS]), ""]
    lines += ["[debug_adapters.fahr]", 'schema_path = "debug_adapter_schemas/fahr.json"', ""]
    open(os.path.join(d, "extension.toml"), "w").write("\n".join(lines))
    for lang in LANGS:
        ld = os.path.join(d, "languages", lang["id"])
        copy_queries(lang["grammar"], ld)
        cfg = [
            f'name = "{lang["name"]}"',
            f'grammar = "{lang["grammar"]}"',
            "path_suffixes = " + toml_list(lang["suffixes"]),
            "line_comments = " + toml_list([lang["comment"] + " "]),
        ]
        if lang["comment"] == "//":
            cfg.append('block_comment = ["/* ", " */"]')
        cfg += [
            "tab_size = 4",
            "brackets = [",
            '    { start = "{", end = "}", close = true, newline = true },',
            '    { start = "[", end = "]", close = true, newline = true },',
            '    { start = "(", end = ")", close = true, newline = true },',
            '    { start = "\\"", end = "\\"", close = true, newline = false, not_in = ["string", "comment"] },',
            "]",
        ]
        open(os.path.join(ld, "config.toml"), "w").write("\n".join(cfg) + "\n")
        if lang["id"] == "fahr":
            # The run button in the gutter, at main: Zed offers the tasks tagged fahr-run there.
            open(os.path.join(ld, "runnables.scm"), "w").write(
                ';; Written by tools/sync_editors.py. A ▶ at main runs the program, with the task tagged fahr-run.\n'
                '(\n  (function (header (identifier) @run (#eq? @run "main")))\n  (#set! tag fahr-run)\n)\n')
            json.dump(ZED_TASKS, open(os.path.join(ld, "tasks.json"), "w"), indent=2)
        elif lang["id"] == "nfahr":
            json.dump([ZED_RUN], open(os.path.join(ld, "tasks.json"), "w"), indent=2)
    return rev


def sublime():
    d = os.path.join(ED, "sublime", "Fahr")
    os.makedirs(d, exist_ok=True)
    for lang in LANGS:
        g = json.load(open(os.path.join(HERE, "textmate", f"{lang['tm']}.tmLanguage.json")))
        g.pop("$comment", None)
        g["fileTypes"] = lang["suffixes"]
        with open(os.path.join(d, f"{lang['name'].replace(' ', '-').replace('.', '-')}.tmLanguage"), "wb") as f:
            plistlib.dump(g, f)
        prefs = {"name": f"Comments for {lang['name']}", "scope": g["scopeName"], "settings": {"shellVariables": [
            {"name": "TM_COMMENT_START", "value": lang["comment"] + " "}]}}
        if lang["comment"] == "//":
            prefs["settings"]["shellVariables"] += [{"name": "TM_COMMENT_START_2", "value": "/*"}, {"name": "TM_COMMENT_END_2", "value": "*/"}]
        with open(os.path.join(d, f"Comments-{lang['id']}.tmPreferences"), "wb") as f:
            plistlib.dump(prefs, f)


def helix_neovim():
    for lang in LANGS:
        copy_queries(lang["grammar"], os.path.join(ED, "helix", "runtime", "queries", lang["grammar"]))
        copy_queries(lang["grammar"], os.path.join(ED, "neovim", "queries", lang["grammar"]))


def main():
    vscode()
    rev = zed()
    sublime()
    helix_neovim()
    print("editors laid out" + ("" if rev else "; Zed's grammars need a commit of this repository: run this again after it"))


if __name__ == "__main__":
    main()
