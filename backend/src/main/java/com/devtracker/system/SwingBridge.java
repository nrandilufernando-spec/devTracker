package com.devtracker.system;

import javax.swing.*;
import javax.swing.filechooser.FileNameExtensionFilter;
import java.awt.*;
import java.awt.datatransfer.StringSelection;
import java.io.File;
import java.lang.reflect.InvocationTargetException;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Desktop features for the app-window mode, using Java's built-in Swing toolkit:
 * file and folder pickers (in the Windows look), clipboard, and opening links
 * in your normal browser. Replaces the old JavaFX bridge.
 * <p>
 * Each picker is shown on top of all other windows, so it doesn't open hidden
 * behind the DevTracker window. One picker is shown at a time.
 */
public class SwingBridge implements DesktopBridge {

    private static volatile boolean lookAndFeelSet = false;

    @Override
    public String chooseFolder(String title, String startPath) {
        return pick(title, startPath, JFileChooser.DIRECTORIES_ONLY, false, null, false);
    }

    @Override
    public String chooseFile(String title, String startPath) {
        return pick(title, startPath, JFileChooser.FILES_ONLY, false, null, false);
    }

    @Override
    public String chooseSaveJson(String title, String suggestedName) {
        return pick(title, null, JFileChooser.FILES_ONLY, true, suggestedName, true);
    }

    @Override
    public String chooseOpenJson(String title) {
        return pick(title, null, JFileChooser.FILES_ONLY, false, null, true);
    }

    @Override
    public void copyToClipboard(String text) {
        Toolkit.getDefaultToolkit().getSystemClipboard().setContents(new StringSelection(text), null);
    }

    /** Links open in your normal browser, not inside the DevTracker window. */
    @Override
    public void openUrl(String url) {
        NoWindowBridge.openWithOs(url);
    }

    // ------------------------------------------------------------------ dialogs

    /** Shows a file/folder dialog on the Swing UI thread and waits for the answer. Returns null if cancelled. */
    private synchronized String pick(String title, String startPath, int mode, boolean save, String suggestedName, boolean jsonOnly) {
        AtomicReference<String> result = new AtomicReference<>();
        Runnable show = () -> {
            useSystemLookAndFeel();
            JFrame owner = topOwner(title);
            try {
                JFileChooser chooser = new JFileChooser();
                chooser.setDialogTitle(title);
                chooser.setFileSelectionMode(mode);
                chooser.setPreferredSize(new Dimension(780, 500)); // roomier than Java's default
                File start = startDir(startPath);
                if (start != null) chooser.setCurrentDirectory(start);
                if (jsonOnly) chooser.setFileFilter(new FileNameExtensionFilter("JSON files (*.json)", "json"));
                if (suggestedName != null) chooser.setSelectedFile(new File(chooser.getCurrentDirectory(), suggestedName));

                int answer = save ? chooser.showSaveDialog(owner) : chooser.showOpenDialog(owner);
                if (answer != JFileChooser.APPROVE_OPTION) return;

                File f = chooser.getSelectedFile();
                if (f == null && mode == JFileChooser.DIRECTORIES_ONLY) f = chooser.getCurrentDirectory();
                if (f == null) return;
                if (save && jsonOnly && !f.getName().toLowerCase(Locale.ROOT).endsWith(".json")) {
                    f = new File(f.getPath() + ".json");
                }
                if (save && f.exists()) {
                    int replace = JOptionPane.showConfirmDialog(owner,
                            f.getName() + " already exists.\nDo you want to replace it?",
                            "Confirm Save As", JOptionPane.YES_NO_OPTION, JOptionPane.WARNING_MESSAGE);
                    if (replace != JOptionPane.YES_OPTION) return;
                }
                result.set(f.getAbsolutePath());
            } finally {
                owner.dispose();
            }
        };
        try {
            SwingUtilities.invokeAndWait(show);
        } catch (InvocationTargetException e) {
            throw new RuntimeException(e.getCause());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
        return result.get();
    }

    /**
     * An invisible always-on-top window in the middle of the screen. Dialogs owned by it are
     * also always on top and appear centred, in front of the browser window.
     */
    private static JFrame topOwner(String title) {
        JFrame f = new JFrame(title);
        f.setUndecorated(true);
        f.setType(Window.Type.UTILITY); // no taskbar button
        f.setAlwaysOnTop(true);
        f.setSize(1, 1);
        f.setLocationRelativeTo(null);
        f.setVisible(true);
        f.toFront();
        return f;
    }

    private static void useSystemLookAndFeel() {
        if (lookAndFeelSet) return;
        lookAndFeelSet = true;
        try {
            UIManager.setLookAndFeel(UIManager.getSystemLookAndFeelClassName()); // Windows look on Windows
        } catch (Exception ignored) {
            // the default Java look is fine too
        }
    }

    /** Uses the given path (or its parent folder) as the dialog's start folder if it exists. */
    private static File startDir(String path) {
        if (path == null || path.isBlank()) return null;
        File f = new File(path.trim());
        if (f.isFile()) f = f.getParentFile();
        return f != null && f.isDirectory() ? f : null;
    }
}
