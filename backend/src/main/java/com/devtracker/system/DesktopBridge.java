package com.devtracker.system;

/**
 * Things only a desktop program can do (file/folder pickers, clipboard, opening links).
 * {@link SwingBridge} provides them in the normal app-window mode; {@link NoWindowBridge}
 * is used when the app runs without them (--browser mode / tests).
 */
public interface DesktopBridge {

    /** Shows a folder picker. Returns the chosen absolute path or null if cancelled. */
    String chooseFolder(String title, String startPath);

    /** Shows a file picker. Returns the chosen absolute path or null if cancelled. */
    String chooseFile(String title, String startPath);

    /** Shows a "Save as" dialog for a JSON file. Returns the path or null if cancelled. */
    String chooseSaveJson(String title, String suggestedName);

    /** Shows an "Open" dialog for a JSON file. Returns the path or null if cancelled. */
    String chooseOpenJson(String title);

    /** Copies text to the system clipboard. */
    void copyToClipboard(String text);

    /** Opens a web link in the default browser. */
    void openUrl(String url);
}
