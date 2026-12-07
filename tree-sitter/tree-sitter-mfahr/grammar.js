// microFahr, as mfc's src/parse.c reads it, and docs/design.md and docs/reference describe it. Written by hand: microFahr has no grammar page.
// The spec, theorem and example items are in the prover's language, and are one token here, which editors highlight as fp.

const PREC = { or: 1, and: 2, not: 3, compare: 4, sum: 5, product: 6, cast: 7, unary: 8, postfix: 9 };
const ESCAPE = /\\([nt0\\'"]|u\{[0-9a-fA-F]+\})/;

module.exports = grammar({
  name: 'mfahr',
  word: $ => $.identifier,
  externals: $ => [$.label_definition, $.proof_item],
  extras: $ => [/\s/, $.comment, $.label_definition],
  conflicts: $ => require('./conflicts.json').map(set => set.map(rule => $[rule])),
  rules: {
    source_file: $ => repeat(choice($.host, $.struct, $.global, $.function, $.proof_item)),

    host: $ => seq('host', $.type, $.identifier, $.params, '=', $.integer, ';'),
    struct: $ => seq('struct', alias($.identifier, $.type_identifier), '{', repeat($.field), '}'),
    field: $ => seq($.type, $.identifier, ';'),
    global: $ => seq('global', '{', repeat($.declaration), '}'),
    function: $ => seq($.type, $.identifier, $.params, $.block),
    params: $ => seq('(', optional(seq($.param, repeat(seq(',', $.param)))), ')'),
    param: $ => seq(optional(choice('read', 'edit')), $.type, $.identifier),

    type: $ => prec.right(seq(
      choice(seq(optional('modulo'), $.primitive_type), $.named_type),
      optional(seq('in', $.bound, '..', $.bound)),
      repeat(seq('[', optional($._expr), ']')),
      repeat(choice('*', 'ptr')))),
    primitive_type: $ => choice('i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'f64', 'bool', 'void'),
    named_type: $ => alias($.identifier, $.type_identifier),
    bound: $ => choice(seq('-', $.bound), $.integer, $.char, seq('(', $._expr, ')'), $.identifier),

    block: $ => seq('{', repeat($._statement), '}'),
    _statement: $ => choice(
      $.block, $.if, $.for, $.while, $.return,
      seq(choice('break', 'continue'), ';'),
      seq($.declaration),
      seq($._simple, ';')),
    if: $ => seq('if', '(', $._expr, ')', $.block, optional(seq('else', choice($.if, $.block)))),
    while: $ => seq('while', '(', $._expr, ')', repeat($.clause), $.block),
    clause: $ => seq(choice('invariant', 'decreases'), $._expr),
    for: $ => seq('for', '(', optional(choice($._declaration_part, $._simple)), ';', optional($._expr), ';', optional($._simple), ')', repeat($.clause), $.block),
    return: $ => seq('ret', optional($._expr), ';'),
    declaration: $ => seq($._declaration_part, ';'),
    _declaration_part: $ => seq($.type, $.identifier, optional(seq('=', $._expr, optional($.handler)))),
    handler: $ => choice(seq('else', $.block), 'skip'),
    _simple: $ => choice(
      seq($.target, '=', $._expr, optional($.handler)),
      seq($.target, choice('++', '--')),
      seq(choice('++', '--'), $.target),
      $.call),
    target: $ => seq(repeat(choice('*', 'ptr')), choice($.identifier, seq('(', $._expr, ')')), repeat($._suffix)),

    _expr: $ => choice($.binary, $.unary, $.cast, $.comparison, $._postfix),
    binary: $ => choice(
      prec.left(PREC.or, seq($._expr, choice('or', '|'), $._expr)),
      prec.left(PREC.and, seq($._expr, choice('and', '&'), $._expr)),
      prec.left(PREC.sum, seq($._expr, choice('+', '-'), $._expr)),
      prec.left(PREC.product, seq($._expr, choice('*', '/', '%'), $._expr))),
    comparison: $ => prec(PREC.compare, choice(
      seq($._expr, choice('==', '!=', '<', '<=', '>', '>='), $._expr),
      seq($._expr, 'is', 'Undefined'),
      seq($._expr, 'in', $._expr, '..', $._expr))),
    unary: $ => choice(
      prec(PREC.not, seq(choice('not', '!'), $._expr)),
      prec(PREC.unary, seq(choice('-', '*', 'ptr', '&', 'adr'), $._expr)),
      prec(PREC.unary, seq('(', $.type, ')', $._expr))),
    cast: $ => prec.left(PREC.cast, seq($._expr, 'as', $.type)),
    _postfix: $ => choice($.primary, $.call, $.index, $.member),
    index: $ => prec(PREC.postfix, seq($._postfix, '[', $._expr, ']')),
    member: $ => prec(PREC.postfix, seq($._postfix, '.', alias($.identifier, $.field_identifier))),
    _suffix: $ => choice(seq('[', $._expr, ']'), seq('.', alias($.identifier, $.field_identifier))),
    call: $ => seq(field('function', $.identifier), $.arguments),
    arguments: $ => seq('(', optional(seq($._expr, repeat(seq(',', $._expr)))), ')'),
    primary: $ => choice($.integer, $.float, $.char, $.string, 'true', 'false', 'Undefined', $.identifier,
      seq('alloc', '<', $.type, '>', '(', $._expr, ')'), seq('(', $._expr, ')')),

    identifier: $ => /[A-Za-z_][A-Za-z0-9_]*(-[A-Za-z_][A-Za-z0-9_]*)*/,
    integer: $ => token(choice(/0x[0-9a-fA-F](_?[0-9a-fA-F])*/, /0b[01](_?[01])*/, /[0-9](_?[0-9])*/)),
    float: $ => /[0-9]+\.[0-9]+/,
    char: $ => token(seq("'", choice(/[^'\\\n]/, ESCAPE), "'")),
    string: $ => token(seq('"', repeat(choice(/[^"\\\n]/, ESCAPE)), '"')),
    comment: $ => token(choice(seq('//', /[^\n]*/), seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),
  },
});
