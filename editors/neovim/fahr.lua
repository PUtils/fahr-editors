-- Fahr for Neovim, with nvim-treesitter and nvim-lspconfig. Set REPO to where fahr-editors is, put this file in your config,
-- and require it after both plugins load. :TSInstall fahr fahr_config mfahr nfahr fp then builds the grammars.
local REPO = vim.fn.expand("~/CLionProjects/fahr-editors")

vim.filetype.add({
  extension = { fahr = "fahr", ifahr = "fahr", mfahr = "mfahr", nfahr = "nfahr", fp = "fp" },
  filename = { ["fahr.config"] = "fahr_config" },
})

-- The highlight queries: nvim-treesitter looks for queries/<lang>/ on the runtime path.
vim.opt.runtimepath:append(REPO .. "/editors/neovim")

local parsers = require("nvim-treesitter.parsers").get_parser_configs()
for _, lang in ipairs({ "fahr", "fahr_config", "mfahr", "nfahr", "fp" }) do
  parsers[lang] = {
    install_info = { url = REPO .. "/tree-sitter/tree-sitter-" .. lang, files = vim.fn.filereadable(REPO .. "/tree-sitter/tree-sitter-" .. lang .. "/src/scanner.c") == 1 and { "src/parser.c", "src/scanner.c" } or { "src/parser.c" } },
    filetype = lang,
  }
end

local configs = require("lspconfig.configs")
if not configs.fahr_lsp then
  configs.fahr_lsp = {
    default_config = {
      cmd = { "fahr-lsp", "--stdio" },
      filetypes = { "fahr", "fahr_config", "mfahr", "nfahr", "fp" },
      root_dir = function(fname) return vim.fs.dirname(vim.fs.find({ "fahr.config", ".git" }, { path = fname, upward = true })[1]) or vim.fs.dirname(fname) end,
      init_options = {}, -- frc, mfc, nfas, holdir: see fahr-editors/lsp/README.md
    },
  }
end
require("lspconfig").fahr_lsp.setup({})
