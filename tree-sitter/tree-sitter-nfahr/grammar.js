// nanoFahr assembly, .nfahr, as docs/assembly.md describes it and tools/nfas.c reads it: one statement per line, a name: in front of any
// line, ; and # start a comment. The last line needs no line end, so the same grammar reads the text of Fahr's lang nano.

module.exports = grammar({
  name: 'nfahr',
  extras: $ => [/[ \t\r]/, $.comment],
  rules: {
    source_file: $ => seq(repeat(seq(optional($._line), '\n')), optional($._line)),
    _line: $ => choice(seq($.label, optional($._statement)), $._statement),
    _statement: $ => choice($.directive, $.instruction),
    label: $ => seq(field('name', $.identifier), ':'),
    directive: $ => seq(field('name', $.directive_name), optional(seq($._operand, repeat(seq(',', $._operand))))),
    instruction: $ => seq(field('mnemonic', alias($.identifier, $.mnemonic)), $._operand, repeat(seq(',', $._operand))),
    _operand: $ => choice($.register, $.number, $.string, $.identifier),
    register: $ => token(prec(1, /r([0-9]|1[0-5])/)),
    directive_name: $ => /\.[a-z]+/,
    identifier: $ => /[A-Za-z_][A-Za-z0-9_.]*/,
    number: $ => /-?(0x[0-9a-fA-F]+|[0-9]+)/,
    string: $ => /"([^"\\\n]|\\.)*"/,
    comment: $ => token(seq(choice(';', '#'), /[^\n]*/)),
  },
});
