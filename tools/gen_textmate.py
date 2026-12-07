#!/usr/bin/env python3
"""Writes the TextMate grammars in textmate/, for editors without tree-sitter: VS Code, JetBrains IDEs through their TextMate bundles, and
Sublime Text. Fahr's words come from spec/fahr-words.json and spec/fahr-captures.json, which gen_fahr.py writes from docs/grammar.md, so the
two kinds of grammar give each word the same colour.

usage: gen_textmate.py
"""
import json
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "textmate")

# A tree-sitter capture, as the TextMate scope that themes colour the same way.
SCOPE = {
    "keyword.conditional": "keyword.control.conditional",
    "keyword.repeat": "keyword.control.loop",
    "keyword.return": "keyword.control.return",
    "keyword.exception": "keyword.control.exception",
    "keyword.coroutine": "keyword.control.async",
    "keyword.import": "keyword.control.import",
    "keyword.type": "storage.type",
    "keyword.modifier": "storage.modifier",
    "keyword.operator": "keyword.operator.word",
    "keyword.function": "storage.type.function",
    "keyword.directive": "keyword.other.directive",
    "keyword.debug": "keyword.other.contract",
    "type.qualifier": "storage.modifier.overflow",
    "type.builtin": "support.type.builtin",
    "function.builtin": "support.function.builtin",
    "boolean": "constant.language.boolean",
    "constant.builtin": "constant.language.undefined",
    "variable.builtin": "variable.language.self",
    "keyword": "keyword.other",
}

NAME = r"[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z_][A-Za-z0-9_]*)*"
ESC = r"\\(?:[nt0\\'\"]|u\{[0-9a-fA-F]+\})"


def alt(words):
    return "|".join(sorted(words, key=lambda w: (-len(w), w)))


def word_rule(words, scope, lang, contextual=()):
    """A rule for some words. A word that has a meaning in only one place is left alone where it is clearly a name: after a dot, or before a (."""
    rules = []
    plain = [w for w in words if w not in contextual]
    ctx = [w for w in words if w in contextual]
    if plain:
        rules.append({"match": rf"(?<![\w.-])(?:{alt(plain)})(?![\w-])", "name": f"{scope}.{lang}"})
    if ctx:
        rules.append({"match": rf"(?<![\w.-])(?:{alt(ctx)})(?![\w-])(?!\s*\()", "name": f"{scope}.{lang}"})
    return rules


def comments(lang):
    return [
        {"begin": r"/\*", "end": r"\*/", "name": f"comment.block.{lang}"},
        {"match": r"//.*$", "name": f"comment.line.double-slash.{lang}"},
    ]


def numbers(lang):
    return [
        {"match": r"(?<![\w.])\d(?:_?\d)*\.\d(?:_?\d)*(?![\w])", "name": f"constant.numeric.float.{lang}"},
        {"match": r"(?<![\w.])(?:0x[0-9a-fA-F](?:_?[0-9a-fA-F])*|0b[01](?:_?[01])*|\d(?:_?\d)*)(?![\w])", "name": f"constant.numeric.integer.{lang}"},
    ]


def strings(lang, cstring=True):
    out = []
    if cstring:
        out.append({"begin": r'\bc"', "end": r'"|$', "name": f"string.quoted.double.c.{lang}",
                    "patterns": [{"match": ESC, "name": f"constant.character.escape.{lang}"}]})
    out.append({"begin": r'"', "end": r'"|$', "name": f"string.quoted.double.{lang}",
                "patterns": [{"match": ESC, "name": f"constant.character.escape.{lang}"}]})
    out.append({"match": rf"'(?:{ESC}|[^'\\])'", "name": f"constant.character.{lang}"})
    return out


def label_definition(lang):
    return {"match": rf"^\s*(@)({NAME})(?=\s*\()", "captures": {"1": {"name": f"punctuation.definition.label.{lang}"},
                                                                 "2": {"name": f"entity.name.label.{lang}"}}}


def fahr():
    words = json.load(open(os.path.join(HERE, "spec", "fahr-words.json")))
    caps = json.load(open(os.path.join(HERE, "spec", "fahr-captures.json")))
    one_place = set(words["one_place"])
    word_rules = []
    for cap, ws in caps.items():
        word_rules += word_rule(ws, SCOPE[cap], "fahr", one_place)
    raw_inner = {"begin": r"\{", "end": r"\}", "patterns": [{"include": "#raw_inner"}]}
    grammar = {
        "name": "Fahr",
        "scopeName": "source.fahr",
        "fileTypes": ["fahr", "ifahr"],
        "patterns": [{"include": "#code"}],
        "repository": {
            "code": {"patterns": [
                *comments("fahr"),
                label_definition("fahr"),
                {"match": rf"(@)({NAME})", "captures": {"1": {"name": "punctuation.definition.label.fahr"}, "2": {"name": "entity.name.label.fahr"}}},
                {"include": "#nano"},
                {"include": "#raw"},
                *strings("fahr"),
                {"include": "#template"},
                *numbers("fahr"),
                {"match": r"(?<![\w-])(?:[iu](?:4|8|16|32|64|128|256)|f8p|f8r|f16|f32|f64|f128|f256|infi|inff\d*)(?![\w-])", "name": "support.type.builtin.fahr"},
                {"match": r"(?<![\w-])(?:list|map|option|result|chan|thread|future)(?=\s*<)", "name": "support.type.builtin.fahr"},
                *word_rules,
                {"match": rf"(?<![\w-])([A-Z][A-Z0-9_]*)(?![\w-])", "name": "constant.other.label.fahr"},
                {"match": rf"(?<![\w-])([A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*)(?![\w-])", "name": "entity.name.type.fahr"},
                {"match": rf"(?<![\w-])({NAME})(?=\s*(?:<[^<>;=]*(?:<[^<>;=]*>[^<>;=]*)*>\s*)?\()", "name": "entity.name.function.fahr"},
                {"match": rf"(?<=[^.]\.)({NAME})", "name": "variable.other.property.fahr"},
                {"match": r"\?", "name": "keyword.operator.try.fahr"},
                {"match": r"<==>|==>|<<\||\|>>|\.\.\.|\.\.|\+\+|--|==|=>|!=|<=|>=|<<|>>|&&|\|\||##|[-+*/%^~!&|<>=#]", "name": "keyword.operator.fahr"},
                {"match": r"[;,:.]", "name": "punctuation.separator.fahr"},
            ]},
            "template": {"begin": "`", "end": "`", "name": "string.template.fahr", "patterns": [
                {"match": r"\\.", "name": "constant.character.escape.fahr"},
                {"begin": r"\$\{", "end": r"\}", "name": "meta.embedded.interpolation.fahr",
                 "beginCaptures": {"0": {"name": "punctuation.section.interpolation.begin.fahr"}},
                 "endCaptures": {"0": {"name": "punctuation.section.interpolation.end.fahr"}},
                 "patterns": [{"include": "#code"}]}]},
            # lang nano { ... } is nanoFahr assembly.
            "nano": {"begin": r"(?<![\w-])(lang)\s+(nano)\b([^{]*)(\{)", "end": r"\}",
                     "beginCaptures": {"1": {"name": "keyword.other.directive.fahr"}, "2": {"name": "keyword.other.directive.fahr"},
                                       "3": {"patterns": [{"include": "#code"}]}, "4": {"name": "punctuation.section.block.begin.fahr"}},
                     "endCaptures": {"0": {"name": "punctuation.section.block.end.fahr"}},
                     "contentName": "meta.embedded.block.nfahr", "patterns": [{"include": "source.nfahr"}]},
            # The text of lang fahrgpu and of parse is in a form of its own.
            "raw": {"begin": r"(?<![\w-])(lang\s+fahrgpu|(?:lazy|strict)\s+parse(?:\s+(?:json|xml|csv))?\s*\([^)]*\))\s*(\{)", "end": r"\}",
                    "beginCaptures": {"1": {"patterns": [{"include": "#code"}]}, "2": {"name": "punctuation.section.block.begin.fahr"}},
                    "endCaptures": {"0": {"name": "punctuation.section.block.end.fahr"}},
                    "contentName": "string.unquoted.raw.fahr", "patterns": [{"include": "#raw_inner"}]},
            "raw_inner": {"patterns": [raw_inner]},
        },
    }
    config_words = set(words["config_words"])
    heads = {"cbit", "recursion", "order", "express", "default", "memory", "endian", "pedantic", "hot", "proof", "report", "seed", "entry",
             "underentry", "fetch", "compatible", "libs", "access"}
    config = {
        "name": "fahr.config",
        "scopeName": "source.fahr-config",
        "fileTypes": ["fahr.config"],
        "patterns": [
            *comments("fahr-config"),
            {"begin": r'"', "end": r'"|$', "name": "string.quoted.double.fahr-config"},
            *numbers("fahr-config"),
            {"match": rf"(?<![\w-])(?:{alt(heads & config_words)})(?![\w-])", "name": "keyword.other.option.fahr-config"},
            {"match": rf"(?<![\w-])(?:{alt(config_words - heads)})(?![\w-])", "name": "constant.language.fahr-config"},
            {"match": r"[;,]", "name": "punctuation.separator.fahr-config"},
        ],
    }
    return grammar, config


def mfahr():
    lang = "mfahr"
    groups = {
        "keyword.control.conditional": ["if", "else"],
        "keyword.control.loop": ["while", "for", "break", "continue"],
        "keyword.control.return": ["ret"],
        "keyword.control.exception": ["skip"],
        "storage.type": ["struct"],
        "storage.modifier": ["read", "edit", "global", "host", "gc", "ngc", "const"],
        "storage.modifier.overflow": ["modulo"],
        "keyword.operator.word": ["and", "or", "not", "as", "is", "in", "adr", "ptr"],
        "keyword.other.contract": ["invariant", "decreases"],
        "support.type.builtin": ["i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "f64", "bool", "void"],
        "support.function.builtin": ["alloc", "free"],
        "constant.language.boolean": ["true", "false"],
        "constant.language.undefined": ["Undefined"],
    }
    rules = []
    for scope, ws in groups.items():
        rules += word_rule(ws, scope, lang)
    return {
        "name": "microFahr",
        "scopeName": "source.mfahr",
        "fileTypes": ["mfahr"],
        "patterns": [
            # spec, theorem and example at the start of a line, to the next line that starts with }, are in the prover's language.
            {"begin": r"^(?=(?:spec|theorem|example)\b)", "end": r"^(\})", "endCaptures": {"1": {"name": "punctuation.section.block.end.fp"}},
             "contentName": "meta.embedded.block.fp", "patterns": [{"include": "source.fp"}]},
            *comments(lang),
            label_definition(lang),
            *strings(lang, cstring=False),
            *numbers(lang),
            *rules,
            {"match": r"(?<![\w-])([A-Z][A-Z0-9_]*)(?![\w-])", "name": f"constant.other.label.{lang}"},
            {"match": rf"(?<![\w-])({NAME})(?=\s*\()", "name": f"entity.name.function.{lang}"},
            {"match": rf"(?<=[^.]\.)({NAME})", "name": f"variable.other.property.{lang}"},
            {"match": r"\+\+|--|==|!=|<=|>=|\.\.|[-+*/%&|!<>=]", "name": f"keyword.operator.{lang}"},
        ],
    }


def nfahr():
    lang = "nfahr"
    mnemonics = ("halt li mov sext8 sext16 sext32 zext32 add sub mul and or xor shl shr ltu eq divu remu slt sra divs rems mulhu cadd csub cmul "
                 "fadd fsub fmul fdiv flt fle feq fsqrt itof ftoi ftos stof load8 load16 load32 load64 store8 store16 store32 store64 "
                 "host hostio").split()
    jumps = "jmp bnz jal jr".split()
    return {
        "name": "nanoFahr assembly",
        "scopeName": "source.nfahr",
        "fileTypes": ["nfahr"],
        "patterns": [
            {"match": r"[;#].*$", "name": f"comment.line.{lang}"},
            {"begin": r'"', "end": r'"|$', "name": f"string.quoted.double.{lang}",
             "patterns": [{"match": r"\\.", "name": f"constant.character.escape.{lang}"}]},
            {"match": r"([A-Za-z_][\w.]*)(:)", "captures": {"1": {"name": f"entity.name.label.{lang}"}, "2": {"name": f"punctuation.separator.{lang}"}}},
            {"match": r"\.[a-z]+\b", "name": f"keyword.other.directive.{lang}"},
            {"match": rf"(?<![\w.])(?:{alt(jumps)})(?![\w.])", "name": f"keyword.control.{lang}"},
            {"match": rf"(?<![\w.])(?:{alt(mnemonics)})(?![\w.])", "name": f"keyword.other.instruction.{lang}"},
            {"match": r"(?<![\w.])r(?:1[0-5]|[0-9])(?![\w.])", "name": f"variable.language.register.{lang}"},
            {"match": r"(?<![\w.])-?(?:0x[0-9a-fA-F]+|\d+)(?![\w.])", "name": f"constant.numeric.{lang}"},
            {"match": r"[A-Za-z_][\w.]*", "name": f"entity.name.label.{lang}"},
            {"match": ",", "name": f"punctuation.separator.{lang}"},
        ],
    }


def fp():
    lang = "fp"
    groups = {
        "keyword.control.import": ["import"],
        "storage.type.function": ["spec", "theorem", "example", "fn"],
        "storage.type": ["struct"],
        "keyword.control.conditional": ["if", "else", "match"],
        "keyword.control.loop": ["while", "for"],
        "keyword.control.return": ["return"],
        "keyword.other.contract": ["requires", "ensures", "decreases", "invariant", "assert", "have", "by", "contradiction", "with"],
        "keyword.other": ["let", "forall", "exists", "where", "in"],
        "storage.modifier": ["read", "write"],
        "keyword.operator.word": ["and", "or", "not", "implies", "subset"],
        "constant.language.boolean": ["true", "false"],
    }
    rules = []
    for scope, ws in groups.items():
        rules += [{"match": rf"(?<![\w'])(?:{alt(ws)})(?![\w'])", "name": f"{scope}.{lang}"}]
    return {
        "name": "Fahr prover",
        "scopeName": "source.fp",
        "fileTypes": ["fp"],
        "patterns": [
            *comments(lang),
            {"match": r'"[^"\n]*"', "name": f"string.quoted.double.{lang}"},
            {"match": r"(?<![\w'])\d+(?![\w])", "name": f"constant.numeric.{lang}"},
            {"match": r"'[A-Za-z][\w]*", "name": f"entity.name.type.variable.{lang}"},
            *rules,
            {"match": r"(?<![\w'])([A-Za-z_][\w]*'*)(?=\s*\()", "name": f"entity.name.function.{lang}"},
            {"match": r"(?<=[^.]\.)([A-Za-z_][\w]*)", "name": f"variable.other.property.{lang}"},
            {"match": r"->|=>|\+\+|--|\+=|-=|==|!=|<=|>=|[-+*/%<>=|]", "name": f"keyword.operator.{lang}"},
        ],
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    f, c = fahr()
    for name, g in [("fahr", f), ("fahr-config", c), ("mfahr", mfahr()), ("nfahr", nfahr()), ("fp", fp())]:
        g = {"$comment": "Written by tools/gen_textmate.py. Do not edit.", **g}
        with open(os.path.join(OUT, f"{name}.tmLanguage.json"), "w") as out:
            json.dump(g, out, indent=1)
            out.write("\n")


if __name__ == "__main__":
    main()
