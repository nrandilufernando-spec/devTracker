package com.devtracker.server;

import com.devtracker.store.JsonStore;
import com.devtracker.system.DesktopBridge;
import com.devtracker.system.SystemService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Local REST API + static file server for the React UI, built on the HTTP
 * server that ships with Java (no extra library). It only listens on
 * 127.0.0.1, and every /api call must carry the secret token the window was
 * opened with.
 */
public class ApiServer {

    public static final String APP_VERSION = "1.0.0";

    private static final Map<String, String> MIME = Map.of(
            "html", "text/html; charset=utf-8",
            "js", "text/javascript; charset=utf-8",
            "css", "text/css; charset=utf-8",
            "json", "application/json",
            "svg", "image/svg+xml",
            "png", "image/png",
            "ico", "image/x-icon",
            "woff", "font/woff",
            "woff2", "font/woff2");

    private final JsonStore store;
    private final SystemService system;
    private final DesktopBridge desktop;
    private final String token;
    private final ObjectMapper mapper;
    private final Router router = new Router();
    /** UI files read from the jar once, then served from memory. */
    private final Map<String, byte[]> staticCache = new ConcurrentHashMap<>();
    private HttpServer server;
    private ExecutorService executor;
    /** Time of the last API call from the UI (the page also pings every 30 s while it is open). */
    private volatile long lastApiCall = System.currentTimeMillis();

    public ApiServer(JsonStore store, SystemService system, DesktopBridge desktop, String token) {
        this.store = store;
        this.system = system;
        this.desktop = desktop;
        this.token = token;
        this.mapper = store.mapper();
        // system routes first: "/api/backup" must not be taken by "/api/{collection}"
        registerSystemRoutes();
        registerDataRoutes();
    }

    /** Starts the server. Port 0 = pick any free port. Returns the real port. */
    public int start(int port) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        // One virtual thread per request: very cheap, and a request that waits
        // (file dialog, git, disk) doesn't hold up the others.
        executor = Executors.newVirtualThreadPerTaskExecutor();
        server.setExecutor(executor);
        server.createContext("/", this::handle);
        server.start();
        return server.getAddress().getPort();
    }

    /** Milliseconds since the UI last called the API. */
    public long millisSinceLastApiCall() {
        return System.currentTimeMillis() - lastApiCall;
    }

    /** Stops the server and writes any data change that is still waiting to be saved. */
    public void stop() {
        if (server != null) server.stop(0);
        if (executor != null) executor.shutdownNow();
        store.close();
    }

    // ------------------------------------------------------------------ routes: data

    private void registerDataRoutes() {
        // ?activity=50 sends only the newest 50 activity lines (smaller, faster start-up)
        router.get("/api/db", req -> {
            int limit = -1;
            String a = req.param("activity");
            if (a != null && a.matches("\\d{1,4}")) limit = Integer.parseInt(a);
            return new Router.RawJson(store.toJson(limit));
        });
        router.get("/api/activity", req -> new Router.RawJson(store.activityJson()));

        router.post("/api/fixes/{id}/notes", req -> {
            String text = text(req.body(), "text");
            if (text.isBlank()) throw new IllegalArgumentException("Note text is empty");
            return store.addNote(req.param("id"), text);
        });
        router.delete("/api/fixes/{id}/notes/{noteId}", req -> store.deleteNote(req.param("id"), req.param("noteId")));
        router.delete("/api/activity", req -> {
            store.clearActivity();
            return Map.of("ok", true);
        });

        router.post("/api/{collection}", req -> store.create(collection(req), req.body()));
        router.put("/api/{collection}/{id}", req -> store.update(collection(req), req.param("id"), req.body()));
        router.delete("/api/{collection}/{id}", req -> {
            store.delete(collection(req), req.param("id"));
            return Map.of("ok", true);
        });
    }

    // ------------------------------------------------------------------ routes: system / desktop

    private void registerSystemRoutes() {
        // "the window is still open" signal from the UI; any API call counts, this one does nothing else
        router.get("/api/system/ping", req -> Map.of("ok", true));
        router.get("/api/system/info", req -> {
            Map<String, Object> info = new LinkedHashMap<>();
            info.put("appVersion", APP_VERSION);
            info.put("dataDir", store.dataDir().toString());
            info.put("dbFile", store.dbFile().toString());
            info.put("javaVersion", System.getProperty("java.version"));
            info.put("os", System.getProperty("os.name"));
            info.put("backups", store.listBackups());
            return info;
        });
        router.post("/api/system/check-paths", req -> {
            List<String> paths = new ArrayList<>();
            req.body().path("paths").forEach(n -> paths.add(n.asText()));
            return system.checkPaths(paths);
        });
        router.post("/api/system/open-folder", req -> {
            system.openInExplorer(text(req.body(), "path"));
            return Map.of("ok", true);
        });
        router.post("/api/system/open-file", req -> {
            system.openFile(text(req.body(), "path"));
            return Map.of("ok", true);
        });
        router.post("/api/system/open-vscode", req -> {
            system.openInVsCode(text(req.body(), "path"));
            return Map.of("ok", true);
        });
        router.post("/api/system/open-url", req -> {
            String url = text(req.body(), "url").trim();
            if (!url.matches("(?i)^https?://\\S+$")) throw new IllegalArgumentException("Only http(s) links can be opened");
            desktop.openUrl(url);
            return Map.of("ok", true);
        });
        router.post("/api/system/git-info", req -> system.gitInfo(text(req.body(), "path")));
        router.post("/api/system/copy", req -> {
            desktop.copyToClipboard(text(req.body(), "text"));
            return Map.of("ok", true);
        });
        router.post("/api/system/choose-folder", req ->
                result(desktop.chooseFolder(text(req.body(), "title", "Choose folder"), text(req.body(), "start"))));
        router.post("/api/system/choose-file", req ->
                result(desktop.chooseFile(text(req.body(), "title", "Choose file"), text(req.body(), "start"))));
        router.post("/api/system/open-data-folder", req -> {
            system.openInExplorer(store.dataDir().toString());
            return Map.of("ok", true);
        });

        router.post("/api/backup", req -> Map.of("name", store.backup("manual")));
        router.post("/api/backup/restore", req -> {
            store.restoreBackup(text(req.body(), "name"));
            return Map.of("ok", true);
        });
        router.post("/api/export", req -> {
            String file = desktop.chooseSaveJson("Export DevTracker data", "devtracker-export-" + LocalDate.now() + ".json");
            if (file != null) store.exportTo(Path.of(file));
            return result(file);
        });
        router.post("/api/import", req -> {
            String file = desktop.chooseOpenJson("Import DevTracker data (replaces current data)");
            if (file != null) store.importFrom(Path.of(file));
            return result(file);
        });
    }

    // ------------------------------------------------------------------ request handling

    private void handle(HttpExchange ex) throws IOException {
        try {
            String path = URLDecoder.decode(ex.getRequestURI().getRawPath(), StandardCharsets.UTF_8);
            if (path.startsWith("/api/")) handleApi(ex, path);
            else serveStatic(ex, path);
        } catch (Exception e) {
            sendJson(ex, 500, Map.of("error", String.valueOf(e.getMessage())));
        } finally {
            ex.close();
        }
    }

    private void handleApi(HttpExchange ex, String path) throws IOException {
        if (!token.equals(ex.getRequestHeaders().getFirst("X-Token"))) {
            sendJson(ex, 401, Map.of("error", "Missing or wrong token"));
            return;
        }
        lastApiCall = System.currentTimeMillis();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);
        Router.Match match = router.match(method, path);
        if (match == null) {
            sendJson(ex, router.pathExists(path) ? 405 : 404, Map.of("error", "No API endpoint " + method + " " + path));
            return;
        }
        try {
            JsonNode body;
            try (InputStream in = ex.getRequestBody()) {
                byte[] raw = in.readAllBytes();
                body = raw.length == 0 ? mapper.createObjectNode() : mapper.readTree(raw);
            }
            Map<String, String> params = new HashMap<>(queryParams(ex.getRequestURI().getRawQuery()));
            params.putAll(match.params());
            Object result = match.handler().handle(new Router.Request(params, body));
            sendJson(ex, 200, result);
        } catch (NoSuchElementException e) {
            sendJson(ex, 404, Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException | UnsupportedOperationException e) {
            sendJson(ex, 400, Map.of("error", String.valueOf(e.getMessage())));
        } catch (Exception e) {
            e.printStackTrace();
            sendJson(ex, 500, Map.of("error", e.getMessage() == null ? e.toString() : e.getMessage()));
        }
    }

    /**
     * Serves the built React app from the jar (src/main/resources/web).
     * Each file is unzipped from the jar only the first time, then served from memory.
     * Files in /assets/ have a content hash in their name (a new build gives new names),
     * so the browser may keep them; index.html is always checked again.
     */
    private void serveStatic(HttpExchange ex, String path) throws IOException {
        if (path.equals("/") || path.isBlank()) path = "/index.html";
        if (path.contains("..")) {
            sendText(ex, 400, "Bad path", "text/plain");
            return;
        }
        byte[] bytes;
        try {
            bytes = staticCache.computeIfAbsent(path, ApiServer::readResource);
        } catch (UncheckedIOException e) {
            throw e.getCause();
        }
        if (bytes == null) { // not in the jar (not cached, so the map can't fill up with bad paths)
            if (path.equals("/index.html")) {
                sendText(ex, 200, "<h3>DevTracker API is running.</h3><p>The React UI has not been built yet. "
                        + "Run <code>npm run build</code> in the frontend folder.</p>", MIME.get("html"));
            } else {
                sendText(ex, 404, "Not found", "text/plain");
            }
            return;
        }
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        ex.getResponseHeaders().set("Content-Type", MIME.getOrDefault(ext, "application/octet-stream"));
        ex.getResponseHeaders().set("Cache-Control",
                path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
        ex.sendResponseHeaders(200, bytes.length);
        try (OutputStream out = ex.getResponseBody()) { out.write(bytes); }
    }

    private static byte[] readResource(String path) {
        try (InputStream in = ApiServer.class.getResourceAsStream("/web" + path)) {
            return in == null ? null : in.readAllBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void sendJson(HttpExchange ex, int status, Object value) throws IOException {
        String json = value instanceof Router.RawJson raw ? raw.json() : mapper.writeValueAsString(value);
        sendText(ex, status, json, "application/json; charset=utf-8");
    }

    private static Map<String, String> queryParams(String rawQuery) {
        Map<String, String> out = new HashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) return out;
        for (String pair : rawQuery.split("&")) {
            int i = pair.indexOf('=');
            String k = URLDecoder.decode(i < 0 ? pair : pair.substring(0, i), StandardCharsets.UTF_8);
            String v = i < 0 ? "" : URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8);
            out.put(k, v);
        }
        return out;
    }

    private static void sendText(HttpExchange ex, int status, String text, String contentType) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", contentType);
        ex.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            try (OutputStream out = ex.getResponseBody()) { out.write(bytes); }
        }
    }

    // ------------------------------------------------------------------ helpers

    private String collection(Router.Request req) {
        String c = req.param("collection");
        if (!store.hasCollection(c)) throw new NoSuchElementException("Unknown collection: " + c);
        return c;
    }

    private static String text(JsonNode node, String field) {
        return text(node, field, "");
    }

    private static String text(JsonNode node, String field, String fallback) {
        JsonNode v = node.get(field);
        return v == null || v.isNull() ? fallback : v.asText();
    }

    private static Map<String, Object> result(String path) {
        Map<String, Object> m = new HashMap<>();
        m.put("path", path); // null when the dialog was cancelled
        return m;
    }
}
