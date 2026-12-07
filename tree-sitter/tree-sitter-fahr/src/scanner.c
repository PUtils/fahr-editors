// The three tokens of Fahr that depend on what follows them, as docs/grammar.md says:
//   TRY               a ? with ; ) , ] . or an operator that cannot start a value after it. Any other ? is that of ? :
//   RAW_TEXT          the text inside the braces after lang and parse, up to the brace that closes them
//   LABEL_DEFINITION  @NAME (value), up to the parenthesis that closes it; labels are replaced before the grammar applies
#include "tree_sitter/parser.h"
#include <stdbool.h>
#include <string.h>

enum { TRY, RAW_TEXT, LABEL_DEFINITION };

void *tree_sitter_fahr_external_scanner_create(void) { return NULL; }
void tree_sitter_fahr_external_scanner_destroy(void *p) { (void)p; }
unsigned tree_sitter_fahr_external_scanner_serialize(void *p, char *b) { (void)p; (void)b; return 0; }
void tree_sitter_fahr_external_scanner_deserialize(void *p, const char *b, unsigned n) { (void)p; (void)b; (void)n; }

static bool is_word(int32_t c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
}

static void skip_space(TSLexer *lx) {
    while (lx->lookahead == ' ' || lx->lookahead == '\t' || lx->lookahead == '\n' || lx->lookahead == '\r') lx->advance(lx, false);
}

// The words that can follow a TRY: or and as is in else skip with iff implies.
static bool after_try_word(TSLexer *lx) {
    static const char *const words[] = {"or", "and", "as", "is", "in", "else", "skip", "with", "iff", "implies"};
    char buf[9];
    int n = 0;
    while (is_word(lx->lookahead) && n < 8) {
        buf[n++] = (char)lx->lookahead;
        lx->advance(lx, false);
    }
    if (is_word(lx->lookahead)) return false;
    buf[n] = 0;
    for (unsigned i = 0; i < sizeof words / sizeof *words; i++)
        if (strcmp(buf, words[i]) == 0) return true;
    return false;
}

static bool scan_try(TSLexer *lx) {
    lx->advance(lx, false);
    lx->mark_end(lx);
    lx->result_symbol = TRY;
    skip_space(lx);
    int32_t c = lx->lookahead;
    switch (c) {
    case ';': case ')': case ',': case ']': case '.': case '+': case '/': case '%': case '^': case '>':
        return true;
    case '=': lx->advance(lx, false); return lx->lookahead == '=';                    // == ==>
    case '!': lx->advance(lx, false); return lx->lookahead == '=';                    // !=
    case '<': return true;                                                            // < <= << <<| <==>
    case '|': return true;                                                            // | || |>>
    default:
        if (c >= 'a' && c <= 'z') return after_try_word(lx);
        return false;
    }
}

// From after the opening brace to just before the one that closes it. Braces inside strings in the text count too, as frc counts them.
static bool scan_raw_text(TSLexer *lx) {
    int depth = 0;
    bool any = false;
    for (;;) {
        if (lx->eof(lx)) return false;
        if (lx->lookahead == '}' && depth == 0) break;
        if (lx->lookahead == '{') depth++;
        if (lx->lookahead == '}') depth--;
        lx->advance(lx, false);
        any = true;
    }
    lx->mark_end(lx);
    lx->result_symbol = RAW_TEXT;
    return any;
}

static bool scan_label(TSLexer *lx) {
    lx->advance(lx, false);
    if (!((lx->lookahead >= 'a' && lx->lookahead <= 'z') || (lx->lookahead >= 'A' && lx->lookahead <= 'Z') || lx->lookahead == '_')) return false;
    while (is_word(lx->lookahead)) lx->advance(lx, false);
    while (lx->lookahead == ' ' || lx->lookahead == '\t') lx->advance(lx, false);
    if (lx->lookahead != '(') return false;
    int depth = 0;
    do {
        if (lx->eof(lx)) return false;
        if (lx->lookahead == '(') depth++;
        if (lx->lookahead == ')') depth--;
        lx->advance(lx, false);
    } while (depth > 0);
    lx->mark_end(lx);
    lx->result_symbol = LABEL_DEFINITION;
    return true;
}

bool tree_sitter_fahr_external_scanner_scan(void *p, TSLexer *lx, const bool *valid) {
    (void)p;
    // Every token is valid while the parser recovers from an error; the scanner then stays out of the way.
    if (valid[TRY] && valid[RAW_TEXT] && valid[LABEL_DEFINITION]) return false;
    if (valid[RAW_TEXT] && !valid[TRY]) return scan_raw_text(lx);
    while (lx->lookahead == ' ' || lx->lookahead == '\t' || lx->lookahead == '\n' || lx->lookahead == '\r') lx->advance(lx, true);
    if (lx->lookahead == '?' && valid[TRY]) return scan_try(lx);
    if (lx->lookahead == '@' && valid[LABEL_DEFINITION]) return scan_label(lx);
    return false;
}
