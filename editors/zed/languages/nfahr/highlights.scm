(comment) @comment
(label name: (identifier) @label)
(directive_name) @keyword.directive
((mnemonic) @function.builtin
  (#match? @function.builtin "^(li|mov|sext8|sext16|sext32|zext32|add|sub|mul|and|or|xor|shl|shr|ltu|eq|divu|remu|slt|sra|divs|rems|mulhu|cadd|csub|cmul|fadd|fsub|fmul|fdiv|flt|fle|feq|fsqrt|itof|ftoi|ftos|stof|load8|load16|load32|load64|store8|store16|store32|store64|host|hostio)$"))
((mnemonic) @keyword.return
  (#match? @keyword.return "^(halt|jmp|bnz|jal|jr)$"))
(register) @variable.builtin
(number) @number
(string) @string
(instruction (identifier) @label)
"," @punctuation.delimiter
":" @punctuation.delimiter
