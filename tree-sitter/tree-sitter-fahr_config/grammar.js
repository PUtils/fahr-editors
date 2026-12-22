// Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit: change the page, or the generator, and run it again.

const ESCAPE = /\\([nt0\\'"]|u\{[0-9a-fA-F]+\})/;

module.exports = grammar({
  name: 'fahr_config',
  word: $ => $.identifier,
  externals: $ => [],
  extras: $ => [/\s/, $.comment],
  conflicts: $ => require('./conflicts.json').map(set => set.map(rule => $[rule])),
  rules: {
    source_file: $ => repeat($._option),
    _option: $ => choice(seq("cbit", choice($._scope, seq("exclude", $.files))), seq("recursion", choice(seq("disable", ";"), seq("enable", choice(seq("all", choice("all", "function"), ";"), seq("file", choice("all", "function"), $.list))))), seq("order", $.word_order, repeat($.word_order), $._scope), seq("express", choice(seq("each", ";"), seq("end", $._scope))), seq("default", choice(seq("channel", "(", $.integer, ")"), seq("array", "[", optional("-"), $.integer, "]"), seq("infi", "(", $.integer, ")"), seq("round", "(", $._name, ")")), $._scope), seq("memory", choice("gc", "ngc"), choice("strict", "lazy"), $._scope), seq("endian", choice("machine", "little", "big"), $._scope), seq(choice("pedantic", "hot"), $._scope), seq("proof", choice("auto", "manual"), ";"), seq("fileerror", choice("obstruct", "reveal", "both"), ";"), seq("report", choice("long", "short"), optional(seq($.string, $.string)), ";"), seq("web", choice("worker", "jspi", "c"), ";"), seq("seed", choice("random", $.integer), "all", ";"), seq("entry", "(", $.string, ",", $._name, ")", ";"), seq("underentry", choice("error", seq("print", $.integer)), ";"), seq("fetch", choice("delete", "cache", seq("vendor", $.string)), ";"), seq("compatible", "lib", choice(seq("all", ";"), seq("{", repeat(seq($._name, ";")), "}"))), seq("libs", "{", repeat($.library), "}"), seq("access", "{", repeat($.access), "}")),
    word_order: $ => seq("(", $.ordered_word, repeat($.ordered_word), ")"),
    ordered_word: $ => choice("recursive", "unbound", "gc", "hot", "nondet", "async", "throws"),
    _scope: $ => choice(seq("all", ";"), $.files),
    files: $ => seq("file", $.list),
    list: $ => seq("{", repeat(seq($.string, ";")), "}"),
    library: $ => seq($._name, optional(choice(seq("version", $.string), seq(choice("latest", "first"), choice("lock", "build")))), optional(seq(choice("git", "folder"), $.string)), ";"),
    access: $ => seq(choice(seq("files", $.string, $.right, repeat($.right)), seq("net", choice($.string, seq("listen", $.integer))), seq("limit", choice("files", "net"), $.integer)), ";"),
    right: $ => choice("read", "write", "create", "remove"),

    identifier: $ => /[A-Za-z_][A-Za-z0-9_]*(-[A-Za-z_][A-Za-z0-9_]*)*/,
    integer: $ => token(choice(/0x[0-9a-fA-F](_?[0-9a-fA-F])*/, /0b[01](_?[01])*/, /[0-9](_?[0-9])*/)),
    string: $ => token(seq('"', repeat(choice(/[^"\\\n]/, ESCAPE)), '"')),
    comment: $ => token(choice(seq('//', /[^\n]*/), seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),
    _name: $ => $.identifier,
  },
});
