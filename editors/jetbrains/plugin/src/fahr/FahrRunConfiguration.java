package fahr;

import com.intellij.execution.ExecutionException;
import com.intellij.execution.Executor;
import com.intellij.execution.configurations.CommandLineState;
import com.intellij.execution.configurations.ConfigurationFactory;
import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.execution.configurations.LocatableConfigurationBase;
import com.intellij.execution.configurations.RunConfiguration;
import com.intellij.execution.configurations.RunProfileState;
import com.intellij.execution.configurations.RuntimeConfigurationError;
import com.intellij.execution.configurations.RuntimeConfigurationException;
import com.intellij.execution.process.KillableColoredProcessHandler;
import com.intellij.execution.process.ProcessHandler;
import com.intellij.execution.process.ProcessTerminatedListener;
import com.intellij.execution.runners.ExecutionEnvironment;
import com.intellij.openapi.options.SettingsEditor;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.util.JDOMExternalizerUtil;
import com.intellij.util.execution.ParametersListUtil;
import org.jdom.Element;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.File;
import java.nio.file.Path;

/** A program to run and its arguments. It runs as `node fahr-dap.js --run PROGRAM ARGS...`, which builds it first where it is a source. */
public final class FahrRunConfiguration extends LocatableConfigurationBase<Object> {
    String program = "";
    String arguments = "";

    FahrRunConfiguration(Project project, ConfigurationFactory factory, String name) {
        super(project, factory, name);
    }

    @Override
    public @NotNull SettingsEditor<? extends RunConfiguration> getConfigurationEditor() {
        return new FahrRunSettingsEditor();
    }

    @Override
    public void checkConfiguration() throws RuntimeConfigurationException {
        if (program.isBlank()) throw new RuntimeConfigurationError("Choose the program: a .fahr, .nfahr or .nfb file");
        if (!FahrDebugAdapterDescriptor.debuggable(program)) throw new RuntimeConfigurationError("Fahr runs .fahr, .nfahr and .nfb files");
        if (!new File(program).exists()) throw new RuntimeConfigurationError(program + " does not exist");
    }

    @Override
    public @Nullable String suggestedName() {
        return program.isBlank() ? null : new File(program).getName();
    }

    @Override
    public @Nullable RunProfileState getState(@NotNull Executor executor, @NotNull ExecutionEnvironment environment) {
        return new CommandLineState(environment) {
            @Override
            protected @NotNull ProcessHandler startProcess() throws ExecutionException {
                Path dap = FahrPlugin.home().resolve("server").resolve("fahr-dap.js");
                GeneralCommandLine line = new GeneralCommandLine(FahrLanguageServerFactory.node(), dap.toString(), "--run", program)
                        .withParameters(ParametersListUtil.parse(arguments))
                        .withParentEnvironmentType(GeneralCommandLine.ParentEnvironmentType.CONSOLE)
                        .withWorkDirectory(new File(program).getParent());
                FahrSettings.get().putEnvironment(line.getEnvironment());
                ProcessHandler handler = new KillableColoredProcessHandler(line);
                ProcessTerminatedListener.attach(handler);
                return handler;
            }
        };
    }

    @Override
    public void readExternal(@NotNull Element element) {
        super.readExternal(element);
        program = orEmpty(JDOMExternalizerUtil.readField(element, "program"));
        arguments = orEmpty(JDOMExternalizerUtil.readField(element, "arguments"));
    }

    @Override
    public void writeExternal(@NotNull Element element) {
        super.writeExternal(element);
        JDOMExternalizerUtil.writeField(element, "program", program);
        JDOMExternalizerUtil.writeField(element, "arguments", arguments);
    }

    private static String orEmpty(String s) {
        return s == null ? "" : s;
    }
}
