package fahr;

import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory;
import com.intellij.openapi.options.SettingsEditor;
import com.intellij.openapi.ui.TextFieldWithBrowseButton;
import com.intellij.ui.components.JBTextField;
import com.intellij.util.ui.FormBuilder;
import org.jetbrains.annotations.NotNull;

import javax.swing.JComponent;

final class FahrRunSettingsEditor extends SettingsEditor<FahrRunConfiguration> {
    private final TextFieldWithBrowseButton program = new TextFieldWithBrowseButton();
    private final JBTextField arguments = new JBTextField();

    FahrRunSettingsEditor() {
        program.addBrowseFolderListener(null, FileChooserDescriptorFactory.createSingleFileNoJarsDescriptor());
    }

    @Override
    protected void resetEditorFrom(@NotNull FahrRunConfiguration c) {
        program.setText(c.program);
        arguments.setText(c.arguments);
    }

    @Override
    protected void applyEditorTo(@NotNull FahrRunConfiguration c) {
        c.program = program.getText().trim();
        c.arguments = arguments.getText();
    }

    @Override
    protected @NotNull JComponent createEditor() {
        return FormBuilder.createFormBuilder()
                .addLabeledComponent("Program (.fahr, .nfahr or .nfb):", program)
                .addLabeledComponent("Arguments:", arguments)
                .getPanel();
    }
}
