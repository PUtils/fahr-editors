//! Starts fahr-lsp for Zed. It is looked for on PATH, or where `lsp.fahr-lsp.binary.path` in Zed's settings says, and gets
//! `lsp.fahr-lsp.initialization_options`: frc, mfc, nfas, holdir and the repositories, as fahr-lsp's README lists.
use zed_extension_api::{self as zed, settings::LspSettings, LanguageServerId, Result};

struct Fahr;

impl zed::Extension for Fahr {
    fn new() -> Self {
        Fahr
    }

    fn language_server_command(&mut self, id: &LanguageServerId, worktree: &zed::Worktree) -> Result<zed::Command> {
        let env = worktree.shell_env();
        if let Some(binary) = LspSettings::for_worktree(id.as_ref(), worktree).ok().and_then(|s| s.binary) {
            if let Some(path) = binary.path {
                return Ok(zed::Command { command: path, args: binary.arguments.unwrap_or_else(|| vec!["--stdio".into()]), env });
            }
        }
        let path = worktree
            .which("fahr-lsp")
            .ok_or_else(|| "fahr-lsp is not on PATH: see the README of fahr-editors/lsp, or set lsp.fahr-lsp.binary.path".to_string())?;
        Ok(zed::Command { command: path, args: vec!["--stdio".into()], env })
    }

    fn language_server_initialization_options(
        &mut self,
        id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<Option<zed::serde_json::Value>> {
        Ok(LspSettings::for_worktree(id.as_ref(), worktree).ok().and_then(|s| s.initialization_options))
    }
}

zed::register_extension!(Fahr);
