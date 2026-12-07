package com.devtracker.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.ArrayList;
import java.util.List;

/**
 * All data classes that are stored in the JSON database.
 * Public fields keep the classes short; Jackson reads/writes them directly.
 */
public final class Models {

    private Models() {}

    /** Common fields for every stored record. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public abstract static class Entity {
        public String id;
        public String createdAt;
        public String updatedAt;

        /** Human readable name used in the activity log. */
        public abstract String label();
    }

    /** A labelled link or file path (e.g. "Backend repo", "Config folder"). */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class LinkItem {
        public String label = "";
        public String value = "";
        public String type = "url"; // "url" | "path"
    }

    /** A time-stamped note attached to a fix. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Note {
        public String id;
        public String at;
        public String text = "";
    }

    /** One of the applications that make up the overall system. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Project extends Entity {
        public String name = "";
        public String description = "";
        public String localPath = "";
        public String repoUrl = "";
        public String defaultBranch = "main";
        public String techStack = "";
        public String color = "#4f7cff";
        public List<LinkItem> links = new ArrayList<>();

        @Override public String label() { return name; }
    }

    /** A version / release of one application. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Version extends Entity {
        public String projectId;
        public String version = "0.1.0";
        public String title = "";
        public String status = "Planned"; // Planned | In Progress | Testing | Released
        public String releaseDate = "";
        public String gitTag = "";
        public String branch = "";
        public String commitHash = "";
        public String notes = "";

        @Override public String label() { return "v" + version + (title.isBlank() ? "" : " – " + title); }
    }

    /** A test scenario to run against an application. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class TestScenario extends Entity {
        public String projectId;
        public String versionId;
        public String title = "";
        public String area = "";
        public String priority = "Medium"; // Low | Medium | High | Critical
        public String preconditions = "";
        public String steps = "";
        public String expectedResult = "";
        public String actualResult = "";
        public String status = "Not Run"; // Not Run | Passed | Failed | Blocked
        public String lastRunAt = "";

        @Override public String label() { return title; }
    }

    /** A fix / change, where it was applied and notes about it. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Fix extends Entity {
        public String projectId;
        public String scenarioId;
        public String versionId;
        public String title = "";
        public String description = "";
        public String priority = "Medium";
        public String status = "Open"; // Open | In Progress | Done | Won't Fix
        public boolean applied = false;
        public String appliedAt = "";
        public List<String> filePaths = new ArrayList<>();
        public String repoUrl = "";
        public String branch = "";
        public String commitHash = "";
        public List<Note> notes = new ArrayList<>();

        @Override public String label() { return title; }
    }

    /** One line of the activity history. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Activity {
        public String at;
        public String action;     // created | updated | deleted | ...
        public String collection; // projects | versions | scenarios | fixes | system
        public String title;
    }

    /** The whole JSON file. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class Database {
        public int schemaVersion = 1;
        public List<Project> projects = new ArrayList<>();
        public List<Version> versions = new ArrayList<>();
        public List<TestScenario> scenarios = new ArrayList<>();
        public List<Fix> fixes = new ArrayList<>();
        public List<Activity> activity = new ArrayList<>();
    }
}
