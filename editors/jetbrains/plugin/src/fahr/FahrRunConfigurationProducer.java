package fahr;

import com.intellij.execution.actions.ConfigurationContext;
import com.intellij.execution.actions.LazyRunConfigurationProducer;
import com.intellij.execution.configurations.ConfigurationFactory;
import com.intellij.openapi.util.Ref;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.psi.PsiElement;
import com.intellij.psi.PsiFile;
import com.intellij.psi.PsiFileSystemItem;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

/** Run 'file' on a .fahr, .nfahr or .nfb, in the editor or the project tree. */
public final class FahrRunConfigurationProducer extends LazyRunConfigurationProducer<FahrRunConfiguration> {
    @Override
    public @NotNull ConfigurationFactory getConfigurationFactory() {
        return FahrRunConfigurationType.get().getConfigurationFactories()[0];
    }

    private static @Nullable VirtualFile file(ConfigurationContext context) {
        PsiElement e = context.getPsiLocation();
        if (e == null) return null;
        PsiFileSystemItem item = e instanceof PsiFileSystemItem f ? f : e.getContainingFile();
        if (item instanceof PsiFile f && f.getOriginalFile().getVirtualFile() != null) return f.getOriginalFile().getVirtualFile();
        return item == null ? null : item.getVirtualFile();
    }

    @Override
    protected boolean setupConfigurationFromContext(@NotNull FahrRunConfiguration c, @NotNull ConfigurationContext context, @NotNull Ref<PsiElement> source) {
        VirtualFile f = file(context);
        if (f == null || f.isDirectory() || !FahrDebugAdapterDescriptor.debuggable(f.getName())) return false;
        c.program = f.getPath();
        c.setName(f.getName());
        return true;
    }

    @Override
    public boolean isConfigurationFromContext(@NotNull FahrRunConfiguration c, @NotNull ConfigurationContext context) {
        VirtualFile f = file(context);
        return f != null && f.getPath().equals(c.program);
    }
}
