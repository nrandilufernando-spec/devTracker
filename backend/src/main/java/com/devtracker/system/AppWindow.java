package com.devtracker.system;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Shows the UI in a Chrome (or Edge) "app" window: a normal desktop window without tabs or an
 * address bar. Chrome draws the page with the graphics card, so scrolling and animations are smooth.
 * <p>
 * The window uses its own browser profile folder, so it is separate from your normal browser:
 * DevTracker's window is the only window of that browser process, and when you close it the
 * process ends, which tells DevTracker to shut down.
 */
public final class AppWindow {

    private static final String OS = System.getProperty("os.name").toLowerCase(Locale.ROOT);

    private AppWindow() {}

    /**
     * Finds Chrome, then Edge (Edge is part of Windows 10/11), or Chrome/Chromium on Mac/Linux.
     * {@code -Ddevtracker.browser="C:\path\to\browser.exe"} picks a specific one.
     * Returns null if none is found.
     */
    public static Path findBrowser() {
        String override = System.getProperty("devtracker.browser");
        if (override != null && !override.isBlank()) {
            Path p = Path.of(override.trim());
            return Files.isRegularFile(p) ? p : null;
        }
        List<Path> candidates = new ArrayList<>();
        if (OS.contains("win")) {
            for (String env : List.of("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")) {
                String base = System.getenv(env);
                if (base != null) candidates.add(Path.of(base, "Google", "Chrome", "Application", "chrome.exe"));
            }
            for (String env : List.of("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")) {
                String base = System.getenv(env);
                if (base != null) candidates.add(Path.of(base, "Microsoft", "Edge", "Application", "msedge.exe"));
            }
        } else if (OS.contains("mac")) {
            candidates.add(Path.of("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"));
            candidates.add(Path.of("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"));
            candidates.add(Path.of("/Applications/Chromium.app/Contents/MacOS/Chromium"));
        } else {
            String path = System.getenv("PATH");
            if (path != null) {
                for (String name : List.of("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge")) {
                    for (String dir : path.split(File.pathSeparator)) {
                        if (!dir.isBlank()) candidates.add(Path.of(dir, name));
                    }
                }
            }
        }
        for (Path p : candidates) {
            if (Files.isRegularFile(p)) return p;
        }
        return null;
    }

    /**
     * Starts the browser showing {@code url} as an app window and returns its process.
     * The window size is only set the first time; after that the browser reopens it at the
     * size and place you left it.
     */
    public static Process open(Path browser, String url, Path profileDir) throws IOException {
        boolean firstRun = !Files.isDirectory(profileDir);
        Files.createDirectories(profileDir);
        List<String> cmd = new ArrayList<>(List.of(
                browser.toString(),
                "--app=" + url,
                "--user-data-dir=" + profileDir,
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-background-mode")); // don't keep running in the background after the window closes
        if (firstRun) cmd.add("--window-size=1280,800");
        return new ProcessBuilder(cmd)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .start();
    }
}
