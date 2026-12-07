package com.devtracker.system;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Talks to the operating system: opens folders/files, VS Code and reads
 * Git information from a local repository folder.
 * <p>
 * Slow work (starting git processes, checking paths that may be on a network drive)
 * runs in parallel on virtual threads, so one slow item doesn't hold up the others.
 */
public class SystemService {

    private static final String OS = System.getProperty("os.name").toLowerCase(Locale.ROOT);
    private static final boolean WINDOWS = OS.contains("win");
    private static final boolean MAC = OS.contains("mac");

    /** Characters refused in paths passed to a shell (Windows `code` is a .cmd script). */
    private static final String UNSAFE_CHARS = "&|<>^\"%`$;\n\r";

    /** Runs git commands and path checks side by side (one cheap virtual thread per task). */
    private static final ExecutorService IO = Executors.newVirtualThreadPerTaskExecutor();

    /** Returns which of the given paths exist and whether they are folders. All paths are checked at the same time. */
    public Map<String, Object> checkPaths(List<String> paths) {
        Map<String, CompletableFuture<Map<String, Object>>> pending = new LinkedHashMap<>();
        for (String p : paths) {
            pending.putIfAbsent(p, CompletableFuture.supplyAsync(() -> pathInfo(p), IO));
        }
        Map<String, Object> out = new LinkedHashMap<>(); // same order as the request
        pending.forEach((p, f) -> out.put(p, f.join()));
        return out;
    }

    private static Map<String, Object> pathInfo(String p) {
        Map<String, Object> info = new LinkedHashMap<>();
        try {
            Path path = Path.of(p.trim());
            info.put("exists", Files.exists(path));
            info.put("directory", Files.isDirectory(path));
        } catch (Exception e) {
            info.put("exists", false);
            info.put("directory", false);
        }
        return info;
    }

    /** Opens a folder in Explorer/Finder. For a file, opens the folder that contains it and selects it (Windows). */
    public void openInExplorer(String rawPath) throws IOException {
        Path path = existing(rawPath);
        if (WINDOWS) {
            if (Files.isDirectory(path)) new ProcessBuilder("explorer.exe", path.toString()).start();
            else new ProcessBuilder("explorer.exe", "/select,", path.toString()).start();
        } else if (MAC) {
            if (Files.isDirectory(path)) new ProcessBuilder("open", path.toString()).start();
            else new ProcessBuilder("open", "-R", path.toString()).start();
        } else {
            Path target = Files.isDirectory(path) ? path : path.getParent();
            new ProcessBuilder("xdg-open", target.toString()).start();
        }
    }

    /** Opens a file with its default program (or a folder in the file manager). */
    public void openFile(String rawPath) throws IOException {
        Path path = existing(rawPath);
        if (WINDOWS) new ProcessBuilder("explorer.exe", path.toString()).start();
        else if (MAC) new ProcessBuilder("open", path.toString()).start();
        else new ProcessBuilder("xdg-open", path.toString()).start();
    }

    /** Opens a folder or file in Visual Studio Code (needs the `code` command on PATH). */
    public void openInVsCode(String rawPath) throws IOException {
        Path path = existing(rawPath);
        String p = path.toString();
        for (char c : UNSAFE_CHARS.toCharArray()) {
            if (p.indexOf(c) >= 0) throw new IllegalArgumentException("Path contains a character that cannot be passed to VS Code: " + c);
        }
        ProcessBuilder pb = WINDOWS
                ? new ProcessBuilder("cmd.exe", "/c", "code", "\"" + p + "\"")
                : new ProcessBuilder("code", p);
        pb.redirectErrorStream(true);
        Process proc = pb.start();
        try {
            if (proc.waitFor(8, TimeUnit.SECONDS) && proc.exitValue() != 0) {
                throw new IOException("VS Code could not be started. Is the 'code' command installed on PATH?");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Reads branch, remote URL, last commit and number of changed files from a Git folder. */
    public Map<String, Object> gitInfo(String rawPath) {
        Map<String, Object> out = new LinkedHashMap<>();
        Path path;
        try {
            path = existing(rawPath);
        } catch (Exception e) {
            out.put("isRepo", false);
            out.put("error", e.getMessage());
            return out;
        }
        File dir = Files.isDirectory(path) ? path.toFile() : path.getParent().toFile();

        // One process answers both "is git installed?" and "is this a repo?" (it used to take three).
        String root = git(dir, "rev-parse", "--show-toplevel");
        if (root == null) {
            out.put("isRepo", false);
            // only on failure: find out which of the two it was, for a clear message
            out.put("error", git(dir, "--version") == null ? "Git is not installed or not on PATH" : "Not a Git repository");
            return out;
        }

        // The other five commands don't depend on each other, so they run at the same time.
        CompletableFuture<String> branchF = gitAsync(dir, "rev-parse", "--abbrev-ref", "HEAD");
        CompletableFuture<String> remoteF = gitAsync(dir, "remote", "get-url", "origin");
        CompletableFuture<String> lastF = gitAsync(dir, "log", "-1", "--pretty=format:%h|%H|%an|%ci|%s");
        CompletableFuture<String> statusF = gitAsync(dir, "status", "--porcelain");
        CompletableFuture<String> tagF = gitAsync(dir, "describe", "--tags", "--abbrev=0");

        out.put("isRepo", true);
        out.put("root", root);
        out.put("branch", branchF.join());
        out.put("remoteUrl", Optional.ofNullable(remoteF.join()).orElse(""));

        String last = lastF.join();
        if (last != null && !last.isBlank()) {
            String[] parts = last.split("\\|", 5);
            out.put("shortHash", parts[0]);
            out.put("commitHash", parts.length > 1 ? parts[1] : "");
            out.put("author", parts.length > 2 ? parts[2] : "");
            out.put("date", parts.length > 3 ? parts[3] : "");
            out.put("message", parts.length > 4 ? parts[4] : "");
        }
        String status = statusF.join();
        out.put("changedFiles", status == null || status.isBlank() ? 0 : status.split("\\R").length);
        String tag = tagF.join();
        out.put("latestTag", tag == null ? "" : tag);
        return out;
    }

    /** Starts a git command in the background. */
    private CompletableFuture<String> gitAsync(File dir, String... args) {
        return CompletableFuture.supplyAsync(() -> git(dir, args), IO);
    }

    /** Runs a git command and returns trimmed stdout, or null if git is missing or the command failed. */
    private String git(File dir, String... args) {
        List<String> cmd = new ArrayList<>();
        cmd.add("git");
        cmd.addAll(Arrays.asList(args));
        try {
            Process p = new ProcessBuilder(cmd).directory(dir).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            String text;
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                text = String.join("\n", r.lines().toList()).trim();
            }
            if (!p.waitFor(10, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                return null;
            }
            return p.exitValue() == 0 ? text : null;
        } catch (IOException e) {
            return null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    private static Path existing(String rawPath) {
        if (rawPath == null || rawPath.isBlank()) throw new IllegalArgumentException("No path given");
        Path path = Path.of(rawPath.trim()).toAbsolutePath().normalize();
        if (!Files.exists(path)) throw new IllegalArgumentException("Path does not exist: " + path);
        return path;
    }
}
