(spec (identifier) @function)
(theorem (identifier) @function)
(function (identifier) @function)
(call function: (identifier) @function.call)
(reason (identifier) @function)
(param (identifier) @variable.parameter)
(field_identifier) @property
(type_identifier) @type
(type_variable) @type
(comment) @comment
(string) @string
(number) @number

["import"] @keyword.import
["spec" "theorem" "example" "fn"] @keyword.function
["struct"] @keyword.type
["if" "else" "match"] @keyword.conditional
["while" "for"] @keyword.repeat
"return" @keyword.return
["requires" "ensures" "decreases" "invariant" "assert" "have" "by" "contradiction" "with"] @keyword.debug
["let" "forall" "exists" "where" "in"] @keyword
["read" "write"] @keyword.modifier
["and" "or" "not" "implies" "subset"] @keyword.operator
["true" "false"] @boolean
"_" @variable.builtin

["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" "."] @punctuation.delimiter
["=" "==" "!=" "<" "<=" ">" ">=" "+" "-" "*" "/" "%" "+=" "-=" "++" "--" "=>" "->" "|"] @operator
