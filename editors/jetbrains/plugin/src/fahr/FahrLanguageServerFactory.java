package fahr;

import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.openapi.project.Project;
import com.intellij.util.EnvironmentUtil;
import com.redhat.devtools.lsp4ij.LanguageServerFactory;
import com.redhat.devtools.lsp4ij.server.OSProcessStreamConnectionProvider;
import com.redhat.devtools.lsp4ij.server.StreamConnectionProvider;
import org.jetbrains.annotations.NotNull;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Starts the fahr-lsp.js that comes with the plugin, with node. The environment is the login shell's, so that fahr-lsp finds frc, mfc and nfas
 * on PATH, or where FAHR_FRC, FAHR_MFC and FAHR_NFAS say; without them, it looks for frc/frc in a folder above the file.
 */
public final class FahrLanguageServerFactory implements LanguageServerFactory {
    @Override
    public @NotNull StreamConnectionProvider createConnectionProvider(@NotNull Project project) {
        Path server = FahrPlugin.home().resolve("server").resolve("fahr-lsp.js");
        GeneralCommandLine line = new GeneralCommandLine(node(), server.toString(), "--stdio")
                .withParentEnvironmentType(GeneralCommandLine.ParentEnvironmentType.CONSOLE);
        FahrSettings.get().putEnvironment(line.getEnvironment());
        if (project.getBasePath() != null) line.withWorkDirectory(project.getBasePath());
        return new OSProcessStreamConnectionProvider(line);
    }

    /** node on PATH, else where Homebrew and the installer put it. FAHR_NODE says which, if none of these. */
    static String node() {
        String set = System.getenv("FAHR_NODE");
        if (set != null && !set.isEmpty()) return set;
        // The login shell's PATH: an IDE started from the Dock has a short one of its own.
        String path = EnvironmentUtil.getValue("PATH");
        if (path != null) {
            for (String dir : path.split(File.pathSeparator)) {
                Path p = Path.of(dir, "node");
                if (Files.isExecutable(p)) return p.toString();
            }
        }
        for (String p : new String[] {"/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"}) {
            if (Files.isExecutable(Path.of(p))) return p;
        }
        return "node";
    }
}
