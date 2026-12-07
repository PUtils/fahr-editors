// Two tokens of microFahr that a regular expression cannot find:
//   LABEL_DEFINITION  @NAME (value), up to the parenthesis that closes it
//   PROOF_ITEM        spec, theorem or example at the start of a line, up to the next line that starts with }, as mfc takes it out
#include "tree_sitter/parser.h"
#include <stdbool.h>
#include <string.h>

enum { LABEL_DEFINITION, PROOF_ITEM };

void *tree_sitter_mfahr_external_scanner_create(void) { return NULL; }
void tree_sitter_mfahr_external_scanner_destroy(void *p) { (void)p; }
unsigned tree_sitter_mfahr_external_scanner_serialize(void *p, char *b) { (void)p; (void)b; return 0; }
void tree_sitter_mfahr_external_scanner_deserialize(void *p, const char *b, unsigned n) { (void)p; (void)b; (void)n; }

static bool is_word(int32_t c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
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

static bool scan_item(TSLexer *lx) {
    char word[8];
    int n = 0;
    while (is_word(lx->lookahead) && n < 7) {
        word[n++] = (char)lx->lookahead;
        lx->advance(lx, false);
    }
    word[n] = 0;
    if (is_word(lx->lookahead)) return false;
    if (strcmp(word, "spec") && strcmp(word, "theorem") && strcmp(word, "example")) return false;
    bool line_start = false;
    for (;;) {
        if (lx->eof(lx)) {
            lx->mark_end(lx);
            break;
        }
        int32_t c = lx->lookahead;
        if (line_start && c == '}') {
            lx->advance(lx, false);
            lx->mark_end(lx);
            break;
        }
        line_start = c == '\n';
        lx->advance(lx, false);
    }
    lx->result_symbol = PROOF_ITEM;
    return true;
}

bool tree_sitter_mfahr_external_scanner_scan(void *p, TSLexer *lx, const bool *valid) {
    (void)p;
    while (lx->lookahead == ' ' || lx->lookahead == '\t' || lx->lookahead == '\n' || lx->lookahead == '\r') lx->advance(lx, true);
    if (lx->lookahead == '@' && valid[LABEL_DEFINITION]) return scan_label(lx);
    if (valid[PROOF_ITEM] && lx->get_column(lx) == 0 && (lx->lookahead == 's' || lx->lookahead == 't' || lx->lookahead == 'e'))
        return scan_item(lx);
    return false;
}
