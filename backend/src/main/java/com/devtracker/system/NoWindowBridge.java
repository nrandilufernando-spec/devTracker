package com.devtracker.system;

import java.io.IOException;
import java.util.Locale;

/** Used in browser mode: no native dialogs, links open through the OS. */
public class NoWindowBridge implements DesktopBridge {

    private static final String OS = System.getProperty("os.name").toLowerCase(Locale.ROOT);

    private static UnsupportedOperationException noWindow() {
        return new UnsupportedOperationException("Not available in browser mode. Type or paste the path instead.");
    }

    @Override public String chooseFolder(String title, String startPath) { throw noWindow(); }
    @Override public String chooseFile(String title, String startPath) { throw noWindow(); }
    @Override public String chooseSaveJson(String title, String suggestedName) { throw noWindow(); }
    @Override public String chooseOpenJson(String title) { throw noWindow(); }
    @Override public void copyToClipboard(String text) { throw noWindow(); }

    @Override
    public void openUrl(String url) {
        openWithOs(url);
    }

    /** Opens a URL with the operating system's default handler. */
    public static void openWithOs(String url) {
        try {
            if (OS.contains("win")) new ProcessBuilder("rundll32", "url.dll,FileProtocolHandler", url).start();
            else if (OS.contains("mac")) new ProcessBuilder("open", url).start();
            else new ProcessBuilder("xdg-open", url).start();
        } catch (IOException e) {
            throw new RuntimeException("Could not open " + url + ": " + e.getMessage(), e);
        }
    }
}
