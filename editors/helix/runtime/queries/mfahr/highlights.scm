; Names, by where they stand
(function (identifier) @function)
(host (identifier) @function)
(call function: (identifier) @function.call)
(param (identifier) @variable.parameter)
(field (identifier) @property)
(field_identifier) @property
(type_identifier) @type
((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]*$"))

; Text
(comment) @comment
(label_definition) @constant.macro
(string) @string
(char) @character
(integer) @number
(float) @number.float
(primitive_type) @type.builtin

; Words
["if" "else"] @keyword.conditional
["while" "for" "break" "continue"] @keyword.repeat
"ret" @keyword.return
["skip"] @keyword.exception
["struct"] @keyword.type
["modulo"] @type.qualifier
["read" "edit" "global" "host"] @keyword.modifier
["and" "or" "not" "as" "is" "in" "adr" "ptr"] @keyword.operator
["invariant" "decreases"] @keyword.debug
["alloc"] @function.builtin
["true" "false"] @boolean
"Undefined" @constant.builtin

; Operators
["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" "."] @punctuation.delimiter
["=" "==" "!=" "<" "<=" ">" ">=" "+" "-" "*" "/" "%" "&" "|" "!" "++" "--" ".."] @operator
