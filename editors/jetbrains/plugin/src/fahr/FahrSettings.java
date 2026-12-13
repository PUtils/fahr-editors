package fahr;

import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.components.PersistentStateComponent;
import com.intellij.openapi.components.State;
import com.intellij.openapi.components.Storage;
import org.jetbrains.annotations.NotNull;

import java.util.Map;

/** Where frc, mfc, nfas, nfdbg and nfrun are. Empty: fahr-lsp and fahr-dap look for them themselves (PATH, and the repositories). */
@State(name = "FahrSettings", storages = @Storage("fahr.xml"))
public final class FahrSettings implements PersistentStateComponent<FahrSettings.Paths> {
    public static final class Paths {
        public String frc = "";
        public String mfc = "";
        public String nfas = "";
        public String nfdbg = "";
        public String nfrun = "";
    }

    private Paths paths = new Paths();

    public static FahrSettings get() {
        return ApplicationManager.getApplication().getService(FahrSettings.class);
    }

    public Paths paths() {
        return paths;
    }

    @Override
    public @NotNull Paths getState() {
        return paths;
    }

    @Override
    public void loadState(@NotNull Paths state) {
        paths = state;
    }

    /** As FAHR_FRC, FAHR_MFC, FAHR_NFAS, FAHR_NFDBG and FAHR_NFRUN, for the servers' environment. */
    public void putEnvironment(Map<String, String> env) {
        put(env, "FAHR_FRC", paths.frc);
        put(env, "FAHR_MFC", paths.mfc);
        put(env, "FAHR_NFAS", paths.nfas);
        put(env, "FAHR_NFDBG", paths.nfdbg);
        put(env, "FAHR_NFRUN", paths.nfrun);
    }

    private static void put(Map<String, String> env, String key, String value) {
        if (value != null && !value.isBlank()) env.put(key, value.trim().replaceFirst("^~", System.getProperty("user.home")));
    }
}
