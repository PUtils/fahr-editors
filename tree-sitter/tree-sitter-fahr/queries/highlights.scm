;; Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit.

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

; Words
["if" "else" "match" "switch" "case" "default" "fallthrough"] @keyword.conditional
["while" "for" "break" "continue" "over"] @keyword.repeat
["ret" "return"] @keyword.return
["try" "catch" "throw" "throws" "skip"] @keyword.exception
["async" "await" "spawn" "wait"] @keyword.coroutine
["import"] @keyword.import
["struct" "enum" "trait" "impl" "protocol" "fn"] @keyword.type
["gc" "ngc" "recursive" "unbound" "hot" "nondet" "lazy" "ordered" "strict" "read" "edit" "many" "global" "host" "slow"] @keyword.modifier
["and" "or" "not" "as" "is" "in" "with" "iff" "implies" "adr" "ptr" "bits"] @keyword.operator
["spec" "theorem" "example" "pattern"] @keyword.function
["lang" "parse" "nano" "fahrgpu" "json" "xml" "csv"] @keyword.directive
["assert" "requires" "ensures" "decreases" "invariant" "forall" "exists" "have" "by"] @keyword.debug
["modulo" "clamp" "panic" "assertive" "wassertive"] @type.qualifier
["bool" "void" "str" "any" "arena" "index"] @type.builtin
["alloc" "free"] @function.builtin
["true" "false"] @boolean
["Undefined"] @constant.builtin
["self"] @variable.builtin
["err" "goto" "recv" "repeat" "send" "write"] @keyword

; Operators
["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" ":" "." "..."] @punctuation.delimiter
["!" "!=" "#" "##" "%" "&" "&&" "*" "+" "++" "-" "--" ".." "/" "<" "<<" "<<|" "<=" "<==>" "=" "==" "==>" "=>" ">" ">=" ">>" "?" "^" "|" "|>>" "||" "~"] @operator
