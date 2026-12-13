package fahr;

import com.intellij.execution.ExecutionException;
import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.execution.configurations.RunConfigurationOptions;
import com.intellij.execution.process.ProcessHandler;
import com.intellij.execution.runners.ExecutionEnvironment;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.fileTypes.FileType;
import com.intellij.openapi.fileTypes.FileTypeManager;
import com.intellij.openapi.vfs.VirtualFile;
import com.redhat.devtools.lsp4ij.dap.client.LaunchUtils;
import com.redhat.devtools.lsp4ij.dap.configurations.DAPRunConfigurationOptions;
import com.redhat.devtools.lsp4ij.dap.definitions.DebugAdapterServerDefinition;
import com.redhat.devtools.lsp4ij.dap.descriptors.DebugAdapterDescriptor;
import org.jetbrains.annotations.NotNull;

import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

/**
 * Starts the fahr-dap.js that comes with the plugin, and launches the run configuration's file, or the file open in the editor. Parameters
 * written in the run configuration (nfdbg, nfas, frc, stopOnEntry) are added to those.
 */
final class FahrDebugAdapterDescriptor extends DebugAdapterDescriptor {
    FahrDebugAdapterDescriptor(RunConfigurationOptions options, ExecutionEnvironment environment, DebugAdapterServerDefinition definition) {
        super(options, environment, definition);
    }

    static boolean debuggable(String name) {
        return name.endsWith(".fahr") || name.endsWith(".ifahr") || name.endsWith(".nfahr") || name.endsWith(".nfb");
    }

    @Override
    public ProcessHandler startServer() throws ExecutionException {
        Path dap = FahrPlugin.home().resolve("server").resolve("fahr-dap.js");
        GeneralCommandLine line = new GeneralCommandLine(FahrLanguageServerFactory.node(), dap.toString())
                .withParentEnvironmentType(GeneralCommandLine.ParentEnvironmentType.CONSOLE);
        FahrSettings.get().putEnvironment(line.getEnvironment());
        return startServer(line);
    }

    @Override
    public @NotNull Map<String, Object> getDapParameters() {
        Map<String, Object> params = new HashMap<>();
        String program = null;
        if (options instanceof DAPRunConfigurationOptions o) {
            params.putAll(LaunchUtils.getDapParameters(o, environment.getProject()));
            program = o.getResolvedFile(environment.getProject());
        }
        if (program == null || program.isBlank()) {
            VirtualFile[] open = FileEditorManager.getInstance(environment.getProject()).getSelectedFiles();
            for (VirtualFile f : open) if (debuggable(f.getName())) { program = f.getPath(); break; }
        }
        params.put("request", "launch");
        if (program != null && !params.containsKey("program")) params.put("program", program);
        params.putIfAbsent("stopOnEntry", true);
        return params;
    }

    /** LSP4IJ sends a line breakpoint to the adapter only in a file this says yes to. */
    @Override
    public boolean isDebuggableFile(@NotNull VirtualFile file, @NotNull com.intellij.openapi.project.Project project) {
        return debuggable(file.getName());
    }

    @Override
    public @NotNull FileType getFileType() {
        return FileTypeManager.getInstance().getFileTypeByFileName("program.fahr");
    }
}
