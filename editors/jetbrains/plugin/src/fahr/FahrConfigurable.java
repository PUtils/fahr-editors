package fahr;

import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory;
import com.intellij.openapi.options.Configurable;
import com.intellij.openapi.ui.TextFieldWithBrowseButton;
import com.intellij.util.ui.FormBuilder;

import javax.swing.JComponent;
import javax.swing.JPanel;

/** Settings → Languages & Frameworks → Fahr: the tools' paths. */
public final class FahrConfigurable implements Configurable {
    private TextFieldWithBrowseButton frc, mfc, nfas, nfdbg, nfrun;

    @Override
    public String getDisplayName() {
        return "Fahr";
    }

    private static TextFieldWithBrowseButton field() {
        TextFieldWithBrowseButton f = new TextFieldWithBrowseButton();
        f.addBrowseFolderListener(null, FileChooserDescriptorFactory.createSingleFileNoJarsDescriptor());
        return f;
    }

    @Override
    public JComponent createComponent() {
        frc = field();
        mfc = field();
        nfas = field();
        nfdbg = field();
        nfrun = field();
        JPanel panel = FormBuilder.createFormBuilder()
                .addLabeledComponent("frc (Fahr/frc/frc):", frc)
                .addLabeledComponent("mfc (microFahr/build/mfc):", mfc)
                .addLabeledComponent("nfas (nanoFahr/build/nfas):", nfas)
                .addLabeledComponent("nfdbg (nanoFahr/build/nfdbg), for debugging:", nfdbg)
                .addLabeledComponent("nfrun (nanoFahr/build/nfrun), for running .nfahr and .nfb:", nfrun)
                .addComponentToRightColumn(new javax.swing.JLabel("Empty: on PATH, or found from the file's folder. Changes apply when the language server restarts."))
                .addComponentFillVertically(new JPanel(), 0)
                .getPanel();
        reset();
        return panel;
    }

    @Override
    public boolean isModified() {
        FahrSettings.Paths p = FahrSettings.get().paths();
        return !frc.getText().equals(p.frc) || !mfc.getText().equals(p.mfc) || !nfas.getText().equals(p.nfas) || !nfdbg.getText().equals(p.nfdbg) || !nfrun.getText().equals(p.nfrun);
    }

    @Override
    public void apply() {
        FahrSettings.Paths p = FahrSettings.get().paths();
        p.frc = frc.getText();
        p.mfc = mfc.getText();
        p.nfas = nfas.getText();
        p.nfdbg = nfdbg.getText();
        p.nfrun = nfrun.getText();
    }

    @Override
    public void reset() {
        FahrSettings.Paths p = FahrSettings.get().paths();
        frc.setText(p.frc);
        mfc.setText(p.mfc);
        nfas.setText(p.nfas);
        nfdbg.setText(p.nfdbg);
        nfrun.setText(p.nfrun);
    }
}
