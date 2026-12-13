package fahr;

import com.intellij.ide.plugins.IdeaPluginDescriptor;
import com.intellij.ide.plugins.PluginManagerCore;
import com.intellij.openapi.extensions.PluginId;

import java.nio.file.Path;

/** Where the plugin is installed: its bundle/ (the TextMate grammars) and server/ (fahr-lsp.js) are there. */
final class FahrPlugin {
    private FahrPlugin() {}

    static Path home() {
        IdeaPluginDescriptor plugin = PluginManagerCore.getPlugin(PluginId.getId("fahr"));
        if (plugin == null) throw new IllegalStateException("the Fahr plugin is not installed");
        return plugin.getPluginPath();
    }
}
