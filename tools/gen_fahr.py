#!/usr/bin/env python3
"""Writes tree-sitter/fahr/grammar.js and tree-sitter/fahr_config/grammar.js from the ebnf blocks of Fahr's docs/grammar.md.

The rules are read by Fahr's own tests/check_grammar.py, so the grammar here is the one that page states. What tree-sitter needs beyond the
rules is in this file: how each token class is written, which rules are hidden, and the conflicts that tree-sitter's GLR parser settles.

usage: gen_fahr.py [--fahr PATH]     PATH is the Fahr repository, by default ../Fahr next to this one, or $FAHR
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def fahr_repo():
    args = sys.argv[1:]
    if args[:1] == ["--fahr"]:
        return args[1]
    return os.environ.get("FAHR", os.path.join(os.path.dirname(HERE), "Fahr"))


FAHR = fahr_repo()
sys.path.insert(0, os.path.join(FAHR, "tests"))
import check_grammar as g  # noqa: E402

PAGE = open(os.path.join(FAHR, "docs", "grammar.md")).read()
RULES = g.read_rules(PAGE)


def words(heading):
    m = re.search(r"\*\*" + heading + r"[^`]*`([^`]*)`", PAGE)
    return m.group(1).split()


KEYWORDS = words("Keywords:")
ONE_PLACE = words("Words in one place.")

# Rules that only set how tightly operators bind: hidden, so an expression is one node with its operands and operators in it.
HIDDEN = {"choice", "equivalence", "implication", "or", "and", "not", "comparison", "bit-or", "bit-xor", "bit-and", "shift", "sum",
          "product", "cast", "unary", "postfix", "item", "statement", "simple", "loop", "word", "compare", "mode", "return-word",
          "option", "scope", "otherwise"}

# How each token class of the page is written. TYPENAME is a NAME the compiler knows to be a type, which tree-sitter cannot know, so it is a NAME
# in another node, and the parser keeps both readings until one fails.
CLASSES = {
    "NAME": "$._name",
    "TYPENAME": "$._typename",
    "INTTYPE": "$.int_type",
    "FLOATTYPE": "$.float_type",
    "BIGTYPE": "$.big_type",
    "INT": "$.integer",
    "FLOAT": "$.float",
    "CHAR": "$.char",
    "STRING": "$.string",
    "CSTRING": "$.cstring",
    "TEMPLATE": "$.template",
    "TRY": "$.try_operator",
    "RAW": "$.raw",  # a rule below: its braces, and the text between them from the scanner
}


# Alternatives added to a rule. A label is replaced before the grammar applies, and tree-sitter sees the label's name: where its value can be
# a number in parentheses, so can its name.
EXTEND = {"bound": ["$.identifier"]}


def ident(name):
    return ("_" if name in HIDDEN else "") + name.replace("-", "_")


def js(e):
    op, arg = e
    if op == "lit":
        return json.dumps(arg)
    if op == "class":
        return CLASSES[arg]
    if op == "rule":
        return "$." + ident(arg)
    if op == "top":
        return f"choice({js(arg[0])}, {', '.join(arg[1])})" if arg[1] else js(arg[0])
    if op == "opt":
        return f"optional({js(arg)})"
    if op == "many":
        return f"repeat({js(arg)})"
    parts = [js(p) for p in arg]
    if len(parts) == 1:
        return parts[0]
    return ("seq(" if op == "seq" else "choice(") + ", ".join(parts) + ")"


def reachable(starts):
    seen, todo = set(), list(starts)
    while todo:
        r = todo.pop()
        if r in seen:
            continue
        seen.add(r)
        todo += [n for k, n in g.leaves(RULES[r]) if k == "rule"]
    return seen


def conflicts(path):
    try:
        return json.load(open(path))
    except FileNotFoundError:
        return []


COMMON_TOKENS = r"""
    identifier: $ => /[A-Za-z_][A-Za-z0-9_]*(-[A-Za-z_][A-Za-z0-9_]*)*/,
    integer: $ => token(choice(/0x[0-9a-fA-F](_?[0-9a-fA-F])*/, /0b[01](_?[01])*/, /[0-9](_?[0-9])*/)),
    string: $ => token(seq('"', repeat(choice(/[^"\\\n]/, ESCAPE)), '"')),
    comment: $ => token(choice(seq('//', /[^\n]*/), seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),
"""

FAHR_TOKENS = r"""
    _name: $ => choice($.identifier, alias(choice(...ONE_PLACE), $.identifier)),
    raw: $ => seq('{', optional($.raw_text), '}'),
    _typename: $ => alias(choice($.identifier, 'list', 'map', 'option', 'result', 'chan', 'thread', 'future'), $.type_identifier),
    int_type: $ => choice(INTTYPES),
    float_type: $ => choice(FLOATTYPES),
    big_type: $ => choice('infi', 'inff', token(prec(1, /inff[0-9]+/))),
    float: $ => /[0-9](_?[0-9])*\.[0-9](_?[0-9])*/,
    char: $ => token(seq("'", choice(/[^'\\\n]/, ESCAPE), "'")),
    cstring: $ => token(seq('c"', repeat(choice(/[^"\\\n]/, ESCAPE)), '"')),
    template: $ => seq('`', repeat(choice($.template_text, $.escape, $.interpolation)), '`'),
    template_text: $ => token.immediate(/([^`\\$]|\$[^{`\\])+|\$/),
    escape: $ => token.immediate(/\\./),
    interpolation: $ => seq(token.immediate('${'), $.expr, '}'),
"""


def write_grammar(name, start_rule, rules, extra_tokens, externals, extras, conflict_file, word_lists):
    lines = [
        "// Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit: change the page, or the generator, and run it again.",
        "",
        r"""const ESCAPE = /\\([nt0\\'"]|u\{[0-9a-fA-F]+\})/;""",
    ]
    for k, v in word_lists.items():
        lines.append(f"const {k} = {json.dumps(v)};")
    lines += [
        "",
        "module.exports = grammar({",
        f"  name: '{name}',",
        "  word: $ => $.identifier,",
        f"  externals: $ => [{', '.join(externals)}],",
        f"  extras: $ => [{', '.join(extras)}],",
        "  conflicts: $ => require('./conflicts.json').map(set => set.map(rule => $[rule])),",
        "  rules: {",
        f"    source_file: $ => {start_rule},",
    ]
    for r in sorted(rules, key=lambda r: list(RULES).index(r)):
        lines.append(f"    {ident(r)}: $ => {js(('top', (RULES[r], EXTEND.get(r, []))))},")
    lines.append(COMMON_TOKENS.rstrip())
    lines.append(extra_tokens.rstrip())
    lines += ["  },", "});", ""]
    return "\n".join(lines).replace("choice(INTTYPES)", "choice(...INTTYPES)").replace("choice(FLOATTYPES)", "choice(...FLOATTYPES)")


def conflict_list(path):
    sets = conflicts(path)
    return "[" + ", ".join("[" + ", ".join("$." + r for r in s) + "]" for s in sets) + "]"


# Which capture each word and operator of the page gets in queries/highlights.scm. A word of the page that is in none of these is @keyword.
CAPTURES = {
    "keyword.conditional": "if else match switch case default fallthrough",
    "keyword.repeat": "while for break continue over",
    "keyword.return": "ret return",
    "keyword.exception": "try catch throw throws skip",
    "keyword.coroutine": "async await spawn wait",
    "keyword.import": "import",
    "keyword.type": "struct enum trait impl protocol fn",
    "keyword.modifier": "gc ngc recursive unbound hot nondet lazy ordered strict read edit many global host slow",
    "keyword.operator": "and or not as is in with iff implies adr ptr bits",
    "keyword.function": "spec theorem example pattern",
    "keyword.directive": "lang parse nano fahrgpu json xml csv",
    "keyword.debug": "assert requires ensures decreases invariant forall exists have by",
    "type.qualifier": "modulo clamp panic assertive wassertive",
    "type.builtin": "bool void str any arena index",
    "function.builtin": "alloc free",
    "boolean": "true false",
    "constant.builtin": "Undefined",
    "variable.builtin": "self",
}
PUNCTUATION = {"punctuation.bracket": "( ) [ ] { }", "punctuation.delimiter": ", ; : . ..."}

STRUCTURE = """
; Names, by where they stand
(header (identifier) @function)
(function (identifier) @function)
(spec (identifier) @function)
(theorem (identifier) @function)
(host (identifier) @function)
(pattern (identifier) @function)
(primary (identifier) @function.call . (call_args))
(call (identifier) @function.call)
(spawn (identifier) @function.call)
(suffix "." (identifier) @function.method.call . (call_args))
(suffix "." (identifier) @property .)
(path (identifier) @function.call . (call_args))
(param (identifier) @variable.parameter)
(old_params (identifier) @variable.parameter)
(struct (identifier) @property)
(case . (identifier) @constant)
(primary (type_identifier) . "." . (identifier) @constant)
(module (identifier) @module)
(named_type (identifier) @module)
(imported (identifier) @variable)
(reason (identifier) @function)
(block (identifier) @label)
(arg (identifier) @variable.parameter . ":")
(type_identifier) @type
((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]*$"))

; Text
(comment) @comment
(label_definition) @constant.macro
(string) @string
(cstring) @string
(template "`" @string)
(template_text) @string
(escape) @string.escape
(interpolation "${" @punctuation.special "}" @punctuation.special)
(char) @character
(integer) @number
(float) @number.float
(int_type) @type.builtin
(float_type) @type.builtin
(big_type) @type.builtin
(raw_text) @string.special
(try_operator) @operator
"""


INJECTIONS = """;; Written by tools/gen_fahr.py. The text of lang nano is nanoFahr assembly.
((nano (raw (raw_text) @injection.content))
  (#set! injection.language "nfahr"))
"""


def highlights(literals):
    out = [";; Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit."]
    out.append(STRUCTURE.rstrip())
    out.append("\n; Words")
    placed = set()
    for cap, ws in CAPTURES.items():
        ws = [w for w in ws.split() if w in literals]
        placed |= set(ws)
        if ws:
            out.append("[" + " ".join(json.dumps(w) for w in ws) + f"] @{cap}")
    rest = sorted(w for w in literals if re.match(r"[A-Za-z]", w) and w not in placed)
    out.append("[" + " ".join(json.dumps(w) for w in rest) + "] @keyword")
    out.append("\n; Operators")
    for cap, ws in PUNCTUATION.items():
        ws = [w for w in ws.split() if w in literals]
        placed |= set(ws)
        out.append("[" + " ".join(json.dumps(w) for w in ws) + f"] @{cap}")
    ops = sorted(w for w in literals if not re.match(r"[A-Za-z]", w) and w not in placed and w != "@")
    out.append("[" + " ".join(json.dumps(w) for w in ops) + "] @operator")
    return "\n".join(out) + "\n"


def config_highlights(literals):
    words = sorted(w for w in literals if re.match(r"[A-Za-z]", w))
    # The first word of each option names it; the rest are its values.
    heads = sorted({e[1][0][1] for e in RULES["option"][1] for e in [e] if e[0] == "seq" and e[1][0][0] == "lit"}
                   | {"pedantic", "hot"})
    values = [w for w in words if w not in heads]
    return "\n".join([
        ";; Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit.",
        "(comment) @comment",
        "(string) @string",
        "(integer) @number",
        "(identifier) @variable",
        "[" + " ".join(json.dumps(w) for w in heads) + "] @keyword",
        "[" + " ".join(json.dumps(w) for w in values) + "] @constant.builtin",
        '["(" ")" "{" "}" "[" "]"] @punctuation.bracket',
        '[";" ","] @punctuation.delimiter',
        '"-" @operator',
    ]) + "\n"


def literals_of(rules):
    return {a for r in rules for k, a in g.leaves(RULES[r]) if k == "lit"}


def main():
    out = os.path.join(HERE, "tree-sitter")
    fahr_rules = reachable(["program", "interface"]) - {"program", "interface"}
    start = ("seq(repeat($.import), repeat(choice($._item, seq($.header, ';'), $.import)))")
    text = write_grammar(
        "fahr", start, fahr_rules, FAHR_TOKENS,
        externals=["$.try_operator", "$.raw_text", "$.label_definition"],
        extras=["/\\s/", "$.comment", "$.label_definition"],
        conflict_file=os.path.join(out, "tree-sitter-fahr", "conflicts.json"),
        word_lists={"ONE_PLACE": ONE_PLACE, "INTTYPES": sorted(g.INTTYPES, key=lambda s: (s[0], int(s[1:]))),
                    "FLOATTYPES": sorted(g.FLOATTYPES)})
    open(os.path.join(out, "tree-sitter-fahr", "grammar.js"), "w").write(text)
    lits = literals_of(fahr_rules | {"program", "interface"}) | {"list", "map", "option", "result", "chan", "thread", "future"} - {"list", "map", "option", "result", "chan", "thread", "future"}
    os.makedirs(os.path.join(out, "tree-sitter-fahr", "queries"), exist_ok=True)
    open(os.path.join(out, "tree-sitter-fahr", "queries", "highlights.scm"), "w").write(highlights(lits))
    open(os.path.join(out, "tree-sitter-fahr", "queries", "injections.scm"), "w").write(INJECTIONS)
    # The words by capture, for tools/gen_textmate.py, which has no tree-sitter
    by_capture = {cap: [w for w in ws.split() if w in lits] for cap, ws in CAPTURES.items()}
    by_capture["keyword"] = sorted(w for w in lits if re.match(r"[A-Za-z]", w) and not any(w in v for v in by_capture.values()))
    json.dump(by_capture, open(os.path.join(HERE, "spec", "fahr-captures.json"), "w"), indent=1)
    config_rules = reachable(["config"]) - {"config"}
    text = write_grammar(
        "fahr_config", "repeat($._option)", config_rules, "    _name: $ => $.identifier,",
        externals=[], extras=["/\\s/", "$.comment"],
        conflict_file=os.path.join(out, "tree-sitter-fahr_config", "conflicts.json"), word_lists={})
    open(os.path.join(out, "tree-sitter-fahr_config", "grammar.js"), "w").write(text)
    os.makedirs(os.path.join(out, "tree-sitter-fahr_config", "queries"), exist_ok=True)
    open(os.path.join(out, "tree-sitter-fahr_config", "queries", "highlights.scm"), "w").write(config_highlights(literals_of(config_rules | {"config"})))
    words = {"keywords": KEYWORDS, "one_place": ONE_PLACE,
             "inttypes": sorted(g.INTTYPES, key=lambda s: (s[0], int(s[1:]))), "floattypes": sorted(g.FLOATTYPES),
             "builtin_types": sorted(g.BUILT_IN | g.TYPES_IN_PLACE),
             "config_words": sorted({a for r in config_rules | {"config"} for k, a in g.leaves(RULES[r]) if k == "lit" and re.match(r"[a-z]", a)})}
    json.dump(words, open(os.path.join(HERE, "spec", "fahr-words.json"), "w"), indent=1)
    open(os.path.join(HERE, "spec", "fahr-words.json"), "a").write("\n")


if __name__ == "__main__":
    main()
