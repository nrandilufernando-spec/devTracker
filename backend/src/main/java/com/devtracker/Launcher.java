package com.devtracker;

import com.devtracker.server.ApiServer;
import com.devtracker.store.JsonStore;
import com.devtracker.system.AppWindow;
import com.devtracker.system.DesktopBridge;
import com.devtracker.system.NoWindowBridge;
import com.devtracker.system.SwingBridge;
import com.devtracker.system.SystemService;

import java.awt.GraphicsEnvironment;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;

/**
 * Program entry point.
 * <ul>
 *   <li>{@code java -jar devtracker.jar} starts the local server and shows the UI in a Chrome (or Edge)
 *       app window. Closing that window closes DevTracker.</li>
 *   <li>{@code java -jar devtracker.jar --browser} only starts the server and opens the UI as a tab in
 *       your normal browser (stop it with Ctrl+C). File pickers are not available in this mode.</li>
 * </ul>
 * Only one DevTracker runs at a time per data folder; starting it again just opens another window
 * on the one that is already running.
 */
public final class Launcher {

    /** When DevTracker can't watch the browser window, it closes after the UI has been silent this long. */
    private static final long IDLE_LIMIT_MS = 10 * 60 * 1000;
    /** A browser process that ends this quickly handed the window to a copy of itself that was already running. */
    private static final long HANDOFF_MS = 5000;

    /** Kept for the whole run: while this is held, other copies of DevTracker know one is already running. */
    private static FileChannel lockChannel;
    private static FileLock lock;

    public static void main(String[] args) throws Exception {
        setupLogFile();
        boolean browserMode = false;
        for (String a : args) if ("--browser".equals(a)) browserMode = true;

        Path dataDir = AppConfig.dataDir();
        Files.createDirectories(dataDir);
        Path urlFile = dataDir.resolve("devtracker.url");

        // Two copies writing the same db.json would overwrite each other's changes.
        if (!acquireLock(dataDir)) {
            System.out.println("DevTracker is already running - opening another window on it.");
            openExisting(urlFile, browserMode);
            return;
        }

        JsonStore store = new JsonStore(dataDir);
        String token = AppConfig.token();
        DesktopBridge bridge = browserMode || GraphicsEnvironment.isHeadless() ? new NoWindowBridge() : new SwingBridge();
        ApiServer server = new ApiServer(store, new SystemService(), bridge, token);
        int port = server.start(AppConfig.port());
        String url = AppConfig.uiUrl(port, token);
        Files.writeString(urlFile, url, StandardCharsets.UTF_8); // lets a second start open a window on this one
        // runs on every exit: stops the server and writes any data change that is still waiting
        Runtime.getRuntime().addShutdownHook(new Thread(server::stop, "devtracker-shutdown"));

        System.out.println("DevTracker is running at " + url);
        System.out.println("Data file: " + store.dbFile());

        if (browserMode) {
            if (!Boolean.getBoolean("devtracker.noOpen")) NoWindowBridge.openWithOs(url);
            System.out.println("Press Ctrl+C to stop.");
            return; // the server's threads keep the program running
        }

        Path browser = AppWindow.findBrowser();
        if (browser == null) {
            System.out.println("Chrome or Edge was not found - opening your default browser instead.");
            NoWindowBridge.openWithOs(url);
            waitUntilIdle(server);
        } else {
            System.out.println("Window: " + browser);
            long started = System.currentTimeMillis();
            Process window;
            try {
                window = AppWindow.open(browser, url, AppConfig.browserProfileDir());
            } catch (IOException e) {
                System.out.println("Could not start " + browser + " (" + e.getMessage() + ") - opening your default browser instead.");
                NoWindowBridge.openWithOs(url);
                waitUntilIdle(server);
                System.exit(0);
                return;
            }
            window.waitFor(); // returns when the DevTracker window is closed
            if (System.currentTimeMillis() - started < HANDOFF_MS) {
                // The window was handed to a browser process that was already running with this profile,
                // so we can't see when it closes: rely on the page's regular "still open" ping instead.
                System.out.println("Browser handed the window over; closing when the window stops responding.");
                waitUntilIdle(server);
            }
        }
        System.out.println("Window closed - DevTracker stopped.");
        System.exit(0); // the shutdown hook saves pending changes
    }

    /** Waits until the UI has sent no request for {@link #IDLE_LIMIT_MS} (the page pings every 30 s while open). */
    private static void waitUntilIdle(ApiServer server) throws InterruptedException {
        while (server.millisSinceLastApiCall() < IDLE_LIMIT_MS) {
            Thread.sleep(15_000);
        }
    }

    /** Takes the "DevTracker is running" lock in the data folder. False if another copy holds it. */
    private static boolean acquireLock(Path dataDir) throws IOException {
        lockChannel = FileChannel.open(dataDir.resolve("devtracker.lock"), StandardOpenOption.CREATE, StandardOpenOption.WRITE);
        try {
            lock = lockChannel.tryLock();
        } catch (OverlappingFileLockException e) {
            lock = null;
        }
        if (lock == null) {
            lockChannel.close();
            return false;
        }
        return true;
    }

    /** Opens a window on the copy of DevTracker that is already running. */
    private static void openExisting(Path urlFile, boolean browserMode) throws IOException {
        if (!Files.exists(urlFile)) {
            System.out.println("Could not find the running DevTracker's address. Close it and start again.");
            return;
        }
        String url = Files.readString(urlFile, StandardCharsets.UTF_8).trim();
        Path browser = browserMode ? null : AppWindow.findBrowser();
        if (browser != null) AppWindow.open(browser, url, AppConfig.browserProfileDir());
        else NoWindowBridge.openWithOs(url);
    }

    /**
     * When started with -Ddevtracker.log=path (run.bat does this), everything the app prints,
     * including startup errors, goes to that file, because javaw has no console window.
     */
    private static void setupLogFile() {
        String path = System.getProperty("devtracker.log");
        if (path == null || path.isBlank()) return;
        try {
            PrintStream out = new PrintStream(new FileOutputStream(path, false), true, StandardCharsets.UTF_8);
            System.setOut(out);
            System.setErr(out);
            System.out.println("DevTracker started " + LocalDateTime.now()
                    + " | Java " + System.getProperty("java.version") + " | " + System.getProperty("os.name"));
            System.out.println("Data folder: " + AppConfig.dataDir());
        } catch (Exception e) {
            // logging is optional; keep going without it
        }
    }
}
