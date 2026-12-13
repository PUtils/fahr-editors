package fahr;

import com.intellij.execution.configurations.RunConfigurationOptions;
import com.intellij.execution.runners.ExecutionEnvironment;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.vfs.VirtualFile;
import com.redhat.devtools.lsp4ij.dap.descriptors.DebugAdapterDescriptor;
import com.redhat.devtools.lsp4ij.dap.descriptors.DebugAdapterDescriptorFactory;
import org.jetbrains.annotations.NotNull;

/** fahr-dap, for .fahr, .nfahr and .nfb programs, in LSP4IJ's Debug Adapter Protocol run configurations. */
public final class FahrDebugAdapterFactory extends DebugAdapterDescriptorFactory {
    @Override
    public DebugAdapterDescriptor createDebugAdapterDescriptor(@NotNull RunConfigurationOptions options, @NotNull ExecutionEnvironment environment) {
        return new FahrDebugAdapterDescriptor(options, environment, getServerDefinition());
    }

    @Override
    public boolean isDebuggableFile(@NotNull VirtualFile file, @NotNull Project project) {
        return FahrDebugAdapterDescriptor.debuggable(file.getName());
    }
}
