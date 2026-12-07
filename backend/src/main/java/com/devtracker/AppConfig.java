package com.devtracker;

import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.HexFormat;

/**
 * Start-up settings. All can be changed with -D options, e.g.
 * <pre>java -Ddevtracker.data="D:\MyData" -jar devtracker.jar</pre>
 */
public final class AppConfig {

    private AppConfig() {}

    /** Folder holding db.json and backups. Default: %USERPROFILE%\DevTracker-data */
    public static Path dataDir() {
        String fromProp = System.getProperty("devtracker.data");
        String fromEnv = System.getenv("DEVTRACKER_DATA");
        String dir = fromProp != null ? fromProp : fromEnv != null ? fromEnv
                : Path.of(System.getProperty("user.home"), "DevTracker-data").toString();
        return Path.of(dir).toAbsolutePath();
    }

    /**
     * Separate Chrome/Edge profile for the DevTracker window, so it never mixes with your normal browser.
     * Default: %LOCALAPPDATA%\DevTracker\browser-profile (kept out of the data folder, which you may back up or sync).
     */
    public static Path browserProfileDir() {
        String local = System.getenv("LOCALAPPDATA");
        Path base = local != null && !local.isBlank() ? Path.of(local, "DevTracker") : dataDir();
        return base.resolve(isDev() ? "browser-profile-dev" : "browser-profile").toAbsolutePath();
    }

    /** API port. 0 means "any free port" (normal use); dev mode uses 7070 so Vite can proxy to it. */
    public static int port() {
        return Integer.parseInt(System.getProperty("devtracker.port", isDev() ? "7070" : "0"));
    }

    /** When set (e.g. http://localhost:5173) the window shows the Vite dev server instead of the built UI. */
    public static String devUrl() {
        return System.getProperty("devtracker.devUrl");
    }

    public static boolean isDev() {
        return devUrl() != null || Boolean.getBoolean("devtracker.dev");
    }

    /** Secret the UI must send with every API call, so other programs cannot use the local API. */
    public static String token() {
        if (isDev()) return "dev";
        byte[] bytes = new byte[24];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    /** Address the window (or browser) opens. */
    public static String uiUrl(int port, String token) {
        if (devUrl() != null) {
            String base = devUrl().endsWith("/") ? devUrl() : devUrl() + "/";
            return base + "?token=" + token;
        }
        return "http://127.0.0.1:" + port + "/index.html?token=" + token;
    }
}
