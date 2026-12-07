// The prover's language, as nanoFahr's prover/grammar.md states it: .fp files, and the spec, theorem and example items of microFahr.

const PREC = { implies: 1, or: 2, and: 3, not: 4, compare: 5, sum: 6, product: 7, neg: 8, postfix: 9 };

module.exports = grammar({
  name: 'fp',
  word: $ => $.identifier,
  extras: $ => [/\s/, $.comment],
  conflicts: $ => require('./conflicts.json').map(set => set.map(rule => $[rule])),
  rules: {
    source_file: $ => repeat($._item),
    _item: $ => choice($.import, $.spec, $.theorem, $.example, $.struct, $.function),
    import: $ => seq('import', $.identifier, repeat(seq(',', $.identifier)), ';'),
    spec: $ => seq('spec', $.type, $.identifier, $.params, $.block),
    theorem: $ => seq('theorem', $.identifier, $.params, repeat($.clause), $.block),
    example: $ => seq('example', $.block),
    struct: $ => seq('struct', alias($.identifier, $.type_identifier), '{', repeat(seq($.type, $.identifier, ';')), '}'),
    function: $ => seq($.type, $.identifier, $.params, repeat($.clause), $.block),
    clause: $ => seq(choice('requires', 'decreases', 'ensures'), $._expr),
    params: $ => seq('(', optional(seq($.param, repeat(seq(',', $.param)))), ')'),
    param: $ => seq(repeat(choice('read', 'write')), $.type, $.identifier),

    type: $ => choice(
      $.type_variable,
      prec.right(seq(alias($.identifier, $.type_identifier), optional(seq('<', $.type, repeat(seq(',', $.type)), '>')), repeat(seq('[', $._expr, ']')))),
      prec.right(seq('fn', '(', optional(seq($.type, repeat(seq(',', $.type)))), ')', '->', $.type)),
      seq('(', $.type, ',', $.type, repeat(seq(',', $.type)), ')'),
      $.number),

    block: $ => seq('{', repeat($._statement), '}'),
    _statement: $ => choice(
      seq('have', $._expr, optional($.reasons), ';'),
      seq($.call, optional($.reasons), ';'),
      seq($.reasons, ';'),
      seq('contradiction', ';'),
      seq('let', $.identifier, '=', $._expr, ';'),
      $.if_statement,
      $.match_statement,
      seq('assert', $._expr, ';'),
      seq('return', $._expr, ';'),
      seq('while', '(', $._expr, ')', repeat($.loop_clause), $.block),
      seq('for', '(', $._simple, ';', $._expr, ';', $._simple, ')', repeat($.loop_clause), $.block),
      seq($._simple, ';')),
    if_statement: $ => seq('if', '(', $._expr, ')', $.block, optional(seq('else', choice($.block, $.if_statement)))),
    match_statement: $ => seq('match', '(', $._expr, ')', '{', repeat(seq($.arm, '=>', $.block)), '}'),
    arm: $ => seq($._pattern, repeat(seq('|', $._pattern))),
    loop_clause: $ => seq(choice('invariant', 'decreases'), $._expr),
    _simple: $ => choice(
      seq($.type, $.identifier, '=', $._expr),
      seq($._expr, choice('=', '+=', '-='), $._expr),
      seq($._expr, choice('++', '--'))),
    reasons: $ => seq('by', $.reason, repeat(seq(',', $.reason))),
    reason: $ => choice($.identifier, seq($.identifier, $.arguments), seq('with', $._expr)),

    _expr: $ => choice($.binary, $.unary, $.comparison, $._postfix, $.binder),
    binary: $ => choice(
      prec.right(PREC.implies, seq($._expr, 'implies', $._expr)),
      prec.right(PREC.or, seq($._expr, 'or', $._expr)),
      prec.right(PREC.and, seq($._expr, 'and', $._expr)),
      prec.left(PREC.sum, seq($._expr, choice('+', '-'), $._expr)),
      prec.left(PREC.product, seq($._expr, choice('*', '/', '%'), $._expr))),
    comparison: $ => prec(PREC.compare, seq($._expr, choice('==', '!=', '<', '<=', '>', '>=', 'in', 'subset'), $._expr)),
    unary: $ => choice(prec(PREC.not, seq('not', $._expr)), prec(PREC.neg, seq('-', $._expr))),
    // These reach as far right as they can.
    binder: $ => prec.right(choice(
      seq('if', '(', $._expr, ')', $._expr, 'else', $._expr),
      seq('let', $._pattern, '=', $._let_value, 'in', $._expr),
      seq(choice('forall', 'exists'), $.type, $.identifier, repeat(seq(',', $.type, $.identifier)), 'where', $._expr),
      seq('fn', '(', $.type, $.identifier, repeat(seq(',', $.type, $.identifier)), ')', '=>', $._expr))),
    // Inside the bound expression of a let, in ends it: a comparison there is written in parentheses.
    _let_value: $ => choice($._postfix, alias($.let_arithmetic, $.binary), prec(PREC.neg, seq('-', $._let_value))),
    let_arithmetic: $ => choice(
      prec.left(PREC.sum, seq($._let_value, choice('+', '-'), $._let_value)),
      prec.left(PREC.product, seq($._let_value, choice('*', '/', '%'), $._let_value))),
    _postfix: $ => choice($._atom, $.call, $.member, $.index, $.with),
    call: $ => prec(PREC.postfix, seq(field('function', $._postfix), $.arguments)),
    arguments: $ => seq('(', optional(seq($._expr, repeat(seq(',', $._expr)))), ')'),
    member: $ => prec(PREC.postfix, seq($._postfix, '.', alias($.identifier, $.field_identifier))),
    index: $ => prec(PREC.postfix, seq($._postfix, '[', $._expr, ']')),
    with: $ => prec(PREC.postfix, seq($._postfix, 'with', '{', $.identifier, '=', $._expr, repeat(seq(',', $.identifier, '=', $._expr)), '}')),
    _atom: $ => choice($.identifier, $.number, $.string, 'true', 'false',
      seq('(', $._expr, ')'),
      seq('(', $._expr, ',', $._expr, repeat(seq(',', $._expr)), ')'),
      seq('[', optional(seq($._expr, repeat(seq(',', $._expr)))), ']'),
      seq('{', $._expr, '|', $._expr, '}'),
      seq('match', '(', $._expr, ')', '{', optional(seq($._pattern, '=>', $._expr, repeat(seq(',', $._pattern, '=>', $._expr)))), '}')),
    _pattern: $ => choice('_', $.identifier, seq($.identifier, '(', optional(seq($._pattern, repeat(seq(',', $._pattern)))), ')'),
      seq('(', $._pattern, ',', $._pattern, repeat(seq(',', $._pattern)), ')'), $.number, seq($.identifier, '+', '1')),

    identifier: $ => /[A-Za-z_][A-Za-z0-9_]*'*/,
    type_variable: $ => /'[A-Za-z][A-Za-z0-9_]*/,
    number: $ => /[0-9]+/,
    string: $ => /"[^"\n]*"/,
    comment: $ => token(choice(seq('//', /[^\n]*/), seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),
  },
});
