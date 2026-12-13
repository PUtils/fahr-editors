package fahr;

import com.intellij.execution.configurations.ConfigurationFactory;
import com.intellij.execution.configurations.ConfigurationTypeBase;
import com.intellij.execution.configurations.ConfigurationTypeUtil;
import com.intellij.execution.configurations.RunConfiguration;
import com.intellij.icons.AllIcons;
import com.intellij.openapi.project.Project;
import org.jetbrains.annotations.NotNull;

/** Run → Fahr: builds a .fahr with frc build and runs it, or runs a .nfahr or .nfb on nanoFahr's nfrun; its output and exit code in Run. */
public final class FahrRunConfigurationType extends ConfigurationTypeBase {
    public static final String ID = "FahrRun";

    public FahrRunConfigurationType() {
        super(ID, "Fahr", "Build and run a Fahr program, or run a nanoFahr one", AllIcons.RunConfigurations.Application);
        addFactory(new ConfigurationFactory(this) {
            @Override
            public @NotNull String getId() {
                return ID;
            }

            @Override
            public @NotNull RunConfiguration createTemplateConfiguration(@NotNull Project project) {
                return new FahrRunConfiguration(project, this, "Fahr");
            }
        });
    }

    public static FahrRunConfigurationType get() {
        return ConfigurationTypeUtil.findConfigurationType(FahrRunConfigurationType.class);
    }
}
