package com.devtracker.server;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * A very small URL router for the built-in Java HTTP server.
 * Paths can contain parameters such as /api/{collection}/{id}.
 */
public class Router {

    /** Incoming request data given to a handler. */
    public record Request(Map<String, String> params, JsonNode body) {
        public String param(String name) { return params.get(name); }
    }

    /** A handler result that is already JSON text; sent as-is. */
    public record RawJson(String json) {}

    @FunctionalInterface
    public interface Handler {
        /** Returns the object to send back as JSON. */
        Object handle(Request req) throws Exception;
    }

    public record Match(Handler handler, Map<String, String> params) {}

    private record Route(String method, String[] parts, Handler handler) {}

    private final List<Route> routes = new ArrayList<>();

    public void get(String path, Handler h) { add("GET", path, h); }
    public void post(String path, Handler h) { add("POST", path, h); }
    public void put(String path, Handler h) { add("PUT", path, h); }
    public void delete(String path, Handler h) { add("DELETE", path, h); }

    private void add(String method, String path, Handler h) {
        routes.add(new Route(method, split(path), h));
    }

    /** Finds the first route that matches; routes are checked in the order they were added. */
    public Match match(String method, String path) {
        String[] parts = split(path);
        for (Route r : routes) {
            if (!r.method.equals(method) || r.parts.length != parts.length) continue;
            Map<String, String> params = new HashMap<>();
            boolean ok = true;
            for (int i = 0; i < parts.length && ok; i++) {
                String p = r.parts[i];
                if (p.startsWith("{") && p.endsWith("}")) params.put(p.substring(1, p.length() - 1), parts[i]);
                else ok = p.equals(parts[i]);
            }
            if (ok) return new Match(r.handler, params);
        }
        return null;
    }

    /** True if any route exists for this path with another method (to answer 405 instead of 404). */
    public boolean pathExists(String path) {
        for (String m : List.of("GET", "POST", "PUT", "DELETE")) if (match(m, path) != null) return true;
        return false;
    }

    /** "/api/fixes/12/" -> ["api", "fixes", "12"]. Plain character scan, no regular expressions per request. */
    private static String[] split(String path) {
        List<String> parts = new ArrayList<>(4);
        int start = -1;
        for (int i = 0; i <= path.length(); i++) {
            boolean slash = i == path.length() || path.charAt(i) == '/';
            if (slash) {
                if (start >= 0) parts.add(path.substring(start, i));
                start = -1;
            } else if (start < 0) {
                start = i;
            }
        }
        return parts.toArray(new String[0]);
    }
}
