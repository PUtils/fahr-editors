//! Starts fahr-lsp for Zed. It is looked for on PATH, or where `lsp.fahr-lsp.binary.path` in Zed's settings says, and gets
//! `lsp.fahr-lsp.initialization_options`: frc, mfc, nfas, holdir and the repositories, as fahr-lsp's README lists.
//!
//! And the debugger: fahr-dap, over nanoFahr's nfdbg, which goes back as well as forward. fahr-dap is looked for on PATH, or where the debug
//! scenario's adapter path says.
use zed_extension_api::{
    self as zed, serde_json, settings::LspSettings, DebugAdapterBinary, DebugConfig, DebugRequest, DebugScenario, DebugTaskDefinition,
    LanguageServerId, Result, StartDebuggingRequestArguments, StartDebuggingRequestArgumentsRequest,
};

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

    fn get_dap_binary(
        &mut self,
        _adapter: String,
        config: DebugTaskDefinition,
        user_path: Option<String>,
        worktree: &zed::Worktree,
    ) -> Result<DebugAdapterBinary, String> {
        let command = match user_path {
            Some(p) => p,
            None => worktree
                .which("fahr-dap")
                .ok_or_else(|| "fahr-dap is not on PATH: see the README of fahr-editors/dap".to_string())?,
        };
        Ok(DebugAdapterBinary {
            command: Some(command),
            arguments: vec![],
            envs: worktree.shell_env(),
            cwd: Some(worktree.root_path()),
            connection: None,
            request_args: StartDebuggingRequestArguments {
                configuration: config.config,
                request: StartDebuggingRequestArgumentsRequest::Launch,
            },
        })
    }

    fn dap_request_kind(&mut self, _adapter: String, _config: serde_json::Value) -> Result<StartDebuggingRequestArgumentsRequest, String> {
        Ok(StartDebuggingRequestArgumentsRequest::Launch)
    }

    fn dap_config_to_scenario(&mut self, config: DebugConfig) -> Result<DebugScenario, String> {
        let DebugRequest::Launch(launch) = config.request else {
            return Err("fahr-dap launches programs; it does not attach".to_string());
        };
        let json = serde_json::json!({
            "request": "launch",
            "program": launch.program,
            "stopOnEntry": config.stop_on_entry.unwrap_or(true),
        });
        Ok(DebugScenario {
            label: config.label,
            adapter: config.adapter,
            build: None,
            config: json.to_string(),
            tcp_connection: None,
        })
    }
}

zed::register_extension!(Fahr);
