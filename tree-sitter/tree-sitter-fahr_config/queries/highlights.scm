;; Written by tools/gen_fahr.py from Fahr's docs/grammar.md. Do not edit.
(comment) @comment
(string) @string
(integer) @number
(identifier) @variable
["access" "cbit" "compatible" "default" "endian" "entry" "express" "fetch" "hot" "libs" "memory" "order" "pedantic" "proof" "recursion" "report" "seed" "underentry"] @keyword
["all" "array" "async" "auto" "big" "build" "cache" "channel" "delete" "disable" "each" "enable" "end" "error" "exclude" "file" "files" "first" "folder" "function" "gc" "git" "infi" "latest" "lazy" "lib" "listen" "little" "lock" "long" "machine" "manual" "net" "ngc" "nondet" "print" "random" "read" "recursive" "round" "short" "strict" "throws" "unbound" "vendor" "version" "write"] @constant.builtin
["(" ")" "{" "}" "[" "]"] @punctuation.bracket
[";" ","] @punctuation.delimiter
"-" @operator
