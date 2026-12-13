package fahr;

import org.jetbrains.plugins.textmate.api.TextMateBundleProvider;

import java.util.List;

/** The TextMate grammars of the five languages, laid out as the VS Code extension has them. */
public final class FahrBundleProvider implements TextMateBundleProvider {
    @Override
    public List<PluginBundle> getBundles() {
        return List.of(new PluginBundle("Fahr", FahrPlugin.home().resolve("bundle")));
    }
}
