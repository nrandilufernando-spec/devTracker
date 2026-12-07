package com.devtracker.store;

import com.devtracker.model.Models.*;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectWriter;
import com.fasterxml.jackson.databind.SerializationFeature;

import java.io.IOException;
import java.nio.file.*;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Function;
import java.util.stream.Stream;

/**
 * The "database": one JSON file on disk (db.json) kept in memory.
 * <p>
 * Changes are made in memory straight away and the API answers at once. Writing
 * the file happens on one background "saver" thread, a moment later, and several
 * quick changes are written together in one go. Every disk job (saves and backups)
 * runs on that one thread, so they never get in each other's way. Writes are still
 * atomic (temp file + rename) and the previous file is copied to a backups folder
 * from time to time. {@link #close()} writes any pending change before the app exits.
 */
public class JsonStore implements AutoCloseable {

    private static final int MAX_BACKUPS = 40;
    private static final long AUTO_BACKUP_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
    private static final long SAVE_DELAY_MS = 300; // changes within this time are written together
    private static final int MAX_ACTIVITY = 500;
    private static final DateTimeFormatter BACKUP_NAME = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

    /** Describes one collection of records inside the database. */
    private record Collection<T extends Entity>(Class<T> type, Function<Database, List<T>> list) {}

    private final Map<String, Collection<? extends Entity>> collections = new LinkedHashMap<>();
    private final ObjectMapper mapper;
    /** For db.json on disk: indented, so the file stays easy to read. */
    private final ObjectWriter fileWriter;
    /** For the UI: no indentation (smaller and faster). Made once, reused for every request. */
    private final ObjectWriter compactWriter;
    private final Path dataDir;
    private final Path dbFile;
    private final Path backupDir;
    private Database db;
    private volatile long lastBackupMs = 0;

    /** The single thread that does all disk writing. */
    private volatile Thread saverThread;
    private final ScheduledExecutorService saver = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "devtracker-save");
        t.setDaemon(true); // close() writes pending changes before exit
        saverThread = t;
        return t;
    });
    private ScheduledFuture<?> pendingSave; // guarded by "this"
    private boolean dirty;                  // guarded by "this": memory has changes not yet on disk

    public JsonStore(Path dataDir) throws IOException {
        this.dataDir = dataDir;
        this.dbFile = dataDir.resolve("db.json");
        this.backupDir = dataDir.resolve("backups");
        this.mapper = new ObjectMapper()
                .enable(SerializationFeature.INDENT_OUTPUT)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        this.fileWriter = mapper.writer();
        this.compactWriter = mapper.writer().without(SerializationFeature.INDENT_OUTPUT);

        collections.put("projects", new Collection<>(Project.class, d -> d.projects));
        collections.put("versions", new Collection<>(Version.class, d -> d.versions));
        collections.put("scenarios", new Collection<>(TestScenario.class, d -> d.scenarios));
        collections.put("fixes", new Collection<>(Fix.class, d -> d.fixes));

        Files.createDirectories(backupDir);
        load();
    }

    public ObjectMapper mapper() { return mapper; }
    public Path dataDir() { return dataDir; }
    public Path dbFile() { return dbFile; }

    // ------------------------------------------------------------------ load / save

    private void load() throws IOException {
        if (Files.exists(dbFile)) {
            db = mapper.readValue(dbFile.toFile(), Database.class);
            // a copy every time the app starts, made in the background so start-up doesn't wait for it
            saver.execute(() -> {
                try { doBackup("startup"); } catch (IOException e) { e.printStackTrace(); }
            });
        } else {
            db = new Database();
            dirty = true;
            writeToDisk(); // create the file right away
        }
    }

    /**
     * Marks the data as changed and schedules a write. Returns at once; the file is
     * written {@value #SAVE_DELAY_MS} ms later on the saver thread. Further changes
     * in that time push the write back, so a burst of edits is written only once.
     */
    private synchronized void save() {
        dirty = true;
        if (pendingSave != null) pendingSave.cancel(false);
        if (!saver.isShutdown()) pendingSave = saver.schedule(this::writeQuietly, SAVE_DELAY_MS, TimeUnit.MILLISECONDS);
    }

    private void writeQuietly() {
        try {
            writeToDisk();
        } catch (Exception e) {
            // the change is still in memory and the next save tries again
            System.err.println("DevTracker: could not save database: " + e.getMessage());
            e.printStackTrace();
        }
    }

    /**
     * Writes the database to db.json if it has unsaved changes. Runs on the saver thread
     * (or in the constructor). Only turning the data into bytes holds the lock, which is
     * quick; the slow disk work happens without it, so API calls never wait for the disk.
     */
    private void writeToDisk() throws IOException {
        byte[] bytes;
        synchronized (this) {
            if (!dirty) return;
            bytes = fileWriter.writeValueAsBytes(db);
            dirty = false;
        }
        try {
            if (Files.exists(dbFile) && System.currentTimeMillis() - lastBackupMs > AUTO_BACKUP_INTERVAL_MS) {
                copyToBackups("auto");
            }
            Path tmp = dataDir.resolve("db.json.tmp");
            Files.write(tmp, bytes);
            try {
                Files.move(tmp, dbFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, dbFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException | RuntimeException e) {
            synchronized (this) { dirty = true; } // not written: try again next time
            throw e;
        }
    }

    /** Writes any pending change now and stops the saver thread. Call once when the app closes. */
    @Override
    public void close() {
        synchronized (this) {
            if (saver.isShutdown()) return;
            if (pendingSave != null) pendingSave.cancel(false);
        }
        try {
            onSaver(() -> { writeToDisk(); return null; });
        } catch (IOException e) {
            System.err.println("DevTracker: could not save database on exit: " + e.getMessage());
        } finally {
            saver.shutdown();
            try { saver.awaitTermination(5, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        }
    }

    /** Runs a disk job on the saver thread and waits for it (so disk jobs never overlap). */
    private <T> T onSaver(Callable<T> job) throws IOException {
        if (Thread.currentThread() == saverThread) {
            try { return job.call(); } catch (IOException | RuntimeException e) { throw e; } catch (Exception e) { throw new IOException(e); }
        }
        try {
            return saver.submit(job).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted", e);
        } catch (ExecutionException e) {
            Throwable c = e.getCause();
            if (c instanceof IOException io) throw io;
            if (c instanceof RuntimeException re) throw re;
            throw new IOException(c);
        }
    }

    // ------------------------------------------------------------------ reading

    /** A deep copy of the whole database, safe to hand to the UI. */
    public synchronized Database snapshot() {
        return mapper.convertValue(db, Database.class);
    }

    /**
     * The database as JSON text, written straight from memory (no deep copy first).
     * activityLimit &gt;= 0 sends only the newest N activity entries (the UI loads the rest on the Activity page).
     */
    public synchronized String toJson(int activityLimit) throws IOException {
        Database view = new Database();
        view.schemaVersion = db.schemaVersion;
        view.projects = db.projects;
        view.versions = db.versions;
        view.scenarios = db.scenarios;
        view.fixes = db.fixes;
        view.activity = activityLimit < 0 ? db.activity : db.activity.subList(0, Math.min(activityLimit, db.activity.size()));
        return compactWriter.writeValueAsString(view);
    }

    /** The full activity history as JSON text. */
    public synchronized String activityJson() throws IOException {
        return compactWriter.writeValueAsString(db.activity);
    }

    public boolean hasCollection(String name) { return collections.containsKey(name); }

    // ------------------------------------------------------------------ CRUD

    @SuppressWarnings("unchecked")
    public synchronized Entity create(String collection, JsonNode body) throws IOException {
        Collection<Entity> c = (Collection<Entity>) collections.get(collection);
        Entity e = mapper.treeToValue(body, c.type());
        String now = now();
        e.id = UUID.randomUUID().toString();
        e.createdAt = now;
        e.updatedAt = now;
        normalize(e);
        c.list().apply(db).add(e);
        log("created", collection, e.label());
        save();
        return e;
    }

    @SuppressWarnings("unchecked")
    public synchronized Entity update(String collection, String id, JsonNode body) throws IOException {
        Collection<Entity> c = (Collection<Entity>) collections.get(collection);
        Entity existing = find(c.list().apply(db), id);
        String createdAt = existing.createdAt;
        boolean wasApplied = existing instanceof Fix f && f.applied;

        mapper.readerForUpdating(existing).readValue(body); // merge only the sent fields
        existing.id = id;
        existing.createdAt = createdAt;
        existing.updatedAt = now();
        normalize(existing);

        String action = "updated";
        if (existing instanceof Fix f && f.applied != wasApplied) {
            action = f.applied ? "marked applied" : "marked not applied";
        }
        log(action, collection, existing.label());
        save();
        return existing;
    }

    @SuppressWarnings("unchecked")
    public synchronized void delete(String collection, String id) {
        Collection<Entity> c = (Collection<Entity>) collections.get(collection);
        Entity existing = find(c.list().apply(db), id);
        c.list().apply(db).remove(existing);

        // keep references consistent
        switch (collection) {
            case "projects" -> {
                db.versions.removeIf(v -> id.equals(v.projectId));
                db.scenarios.removeIf(s -> id.equals(s.projectId));
                db.fixes.removeIf(f -> id.equals(f.projectId));
            }
            case "versions" -> {
                db.scenarios.stream().filter(s -> id.equals(s.versionId)).forEach(s -> s.versionId = null);
                db.fixes.stream().filter(f -> id.equals(f.versionId)).forEach(f -> f.versionId = null);
            }
            case "scenarios" -> db.fixes.stream().filter(f -> id.equals(f.scenarioId)).forEach(f -> f.scenarioId = null);
            default -> { }
        }
        log("deleted", collection, existing.label());
        save();
    }

    /** Adds a time-stamped note to a fix. */
    public synchronized Fix addNote(String fixId, String text) {
        Fix f = find(db.fixes, fixId);
        Note n = new Note();
        n.id = UUID.randomUUID().toString();
        n.at = now();
        n.text = text;
        f.notes.add(n);
        f.updatedAt = n.at;
        log("added note to", "fixes", f.title);
        save();
        return f;
    }

    public synchronized Fix deleteNote(String fixId, String noteId) {
        Fix f = find(db.fixes, fixId);
        f.notes.removeIf(n -> noteId.equals(n.id));
        f.updatedAt = now();
        save();
        return f;
    }

    public synchronized void clearActivity() {
        db.activity.clear();
        save();
    }

    private void normalize(Entity e) {
        if (e instanceof Fix f) {
            if (f.filePaths == null) f.filePaths = new ArrayList<>();
            f.filePaths.removeIf(p -> p == null || p.isBlank());
            if (f.notes == null) f.notes = new ArrayList<>();
            if (f.applied && (f.appliedAt == null || f.appliedAt.isBlank())) f.appliedAt = now();
            if (!f.applied) f.appliedAt = "";
        }
        if (e instanceof Project p && p.links == null) p.links = new ArrayList<>();
    }

    private static <T extends Entity> T find(List<T> list, String id) {
        return list.stream().filter(x -> x.id.equals(id)).findFirst()
                .orElseThrow(() -> new NoSuchElementException("Record not found: " + id));
    }

    private void log(String action, String collection, String title) {
        Activity a = new Activity();
        a.at = now();
        a.action = action;
        a.collection = collection;
        a.title = title;
        db.activity.add(0, a);
        if (db.activity.size() > MAX_ACTIVITY) db.activity.subList(MAX_ACTIVITY, db.activity.size()).clear();
    }

    private static String now() { return Instant.now().toString(); }

    // ------------------------------------------------------------------ backups / import / export

    /**
     * Makes a backup of the current data and returns its file name. Runs on the saver thread
     * (pending changes are written first, so the backup includes them) and waits for it.
     * Not synchronized: holding the lock while waiting for the saver thread could deadlock.
     */
    public String backup(String reason) throws IOException {
        return onSaver(() -> doBackup(reason));
    }

    /** Saver thread only: write pending changes, then copy db.json into backups. */
    private String doBackup(String reason) throws IOException {
        writeToDisk();
        return copyToBackups(reason);
    }

    /** Saver thread only: copies db.json as it is on disk into the backups folder. */
    private String copyToBackups(String reason) throws IOException {
        if (!Files.exists(dbFile)) return null;
        String name = "db-" + LocalDateTime.now().format(BACKUP_NAME) + "-" + reason + ".json";
        Files.copy(dbFile, backupDir.resolve(name), StandardCopyOption.REPLACE_EXISTING);
        lastBackupMs = System.currentTimeMillis();
        pruneBackups();
        return name;
    }

    /** Lists backup files. Only reads the folder, so it doesn't need the data lock. */
    public List<Map<String, Object>> listBackups() throws IOException {
        List<Map<String, Object>> out = new ArrayList<>();
        try (Stream<Path> files = Files.list(backupDir)) {
            files.filter(p -> p.getFileName().toString().endsWith(".json"))
                 .sorted(Comparator.comparing((Path p) -> p.getFileName().toString()).reversed())
                 .forEach(p -> {
                     try {
                         out.add(Map.of("name", p.getFileName().toString(), "size", Files.size(p)));
                     } catch (IOException ignored) { }
                 });
        }
        return out;
    }

    public void restoreBackup(String name) throws IOException {
        if (name.contains("/") || name.contains("\\") || name.contains("..")) {
            throw new IllegalArgumentException("Invalid backup name");
        }
        importFrom(backupDir.resolve(name));
    }

    /**
     * Replace the current data with another JSON file (a backup of the current data is kept first).
     * The file is read and the backup made without holding the lock; only the swap itself is locked.
     */
    public void importFrom(Path file) throws IOException {
        Database incoming = mapper.readValue(file.toFile(), Database.class); // validates the file
        backup("before-import");
        synchronized (this) {
            db = incoming;
            log("imported data from", "system", file.getFileName().toString());
            save();
        }
    }

    /** Copies the data in memory (quick, locked), then writes the export file without the lock. */
    public void exportTo(Path file) throws IOException {
        byte[] bytes;
        synchronized (this) { bytes = fileWriter.writeValueAsBytes(db); }
        Files.write(file, bytes);
    }

    private void pruneBackups() throws IOException {
        try (Stream<Path> files = Files.list(backupDir)) {
            List<Path> sorted = files.filter(p -> p.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing((Path p) -> p.getFileName().toString()).reversed())
                    .toList();
            for (int i = MAX_BACKUPS; i < sorted.size(); i++) Files.deleteIfExists(sorted.get(i));
        }
    }
}
