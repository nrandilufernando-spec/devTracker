# DevTracker

A Windows desktop app that keeps track of a project made of several apps:

* **Apps & Repos**: local folder, GitHub URL, default branch, tech stack, plus any number of extra paths and links per app. Shows whether each path exists, opens it in Explorer or VS Code, and reads live Git status (branch, last commit, uncommitted files).
* **Versions**: simple version management per app (major.minor.patch with Patch/Minor/Major buttons), status (Planned → In Progress → Testing → Released), release date, Git tag/branch/commit, release notes, and linked fixes and tests.
* **Test Scenarios**: steps, preconditions, expected vs actual result, priority, the version tested, and one-click Pass/Fail/Blocked. A failed scenario can become a fix in one click.
* **Fixes & Changes**: description, status, an **Applied yes/no** switch with a timestamp, the **local files/folders changed**, **Git repo / branch / commit**, and **time-stamped notes**.
* UI built with **Material UI (MUI)**, the same components as the *Material UI for Figma* kit, and **MUI X DataGrid** tables (sort, filter, column chooser, CSV export).
* **Dashboard**, **activity history**, **search & filters**, **dark mode**, **automatic backups**, and **export/import**.

All data is stored in **one JSON file**: `%USERPROFILE%\DevTracker-data\db.json`.

---

## Performance design

* After a save/delete only that record is updated in memory; the database is not downloaded again.
* Pop-up messages and confirm dialogs have their own small component, so they don't redraw the app.
* Cards are memoised: changing one record redraws only its card.
* Tables (MUI X DataGrid) reuse their column settings, have a fixed height and draw only the visible rows.
* MUI animations and ripples are off (theme in `App.jsx`); `styles.css` adds simple hover and press effects.
* Pages and the table library load on first use; start-up code is about half the size.
* Multi-line text boxes have a fixed height (MUI's auto-height box re-measured itself on every key press).
* **The UI runs in a Chrome (or Edge) app window**, not an embedded JavaFX WebView. Chrome draws the page
  with the graphics card, so scrolling and the menu animation are smooth (WebView redrew the whole window
  on every scroll step). The window has no tabs or address bar, uses its own browser profile
  (`%LOCALAPPDATA%\DevTracker\browser-profile`), and closing it closes DevTracker.
* The browser reopens the window at the size and place you left it.
* Saving is done in the background: a change is kept in memory, the API answers at once, and db.json is
  written about 0.3 s later on one "saver" thread (quick bursts of changes are written once). Pending
  changes are written when the app closes. Backups run on the same thread, so they never clash with a save.
* "Git info" runs its git commands at the same time instead of one after another; path checks run in parallel too.
* The local server uses virtual threads, and serves the UI files from memory after the first request.
* `run.bat` uses a class-data-sharing archive (`devtracker.jsa`) for faster start-up. Without JavaFX the jar
  is a few MB instead of ~48 MB.

## Requirements (all free)

| Tool | Version | Needed for |
|---|---|---|
| JDK (e.g. Eclipse Temurin) | 25 or newer | running and building |
| Google Chrome or Microsoft Edge | any recent | the app window (Edge is part of Windows 10/11) |
| Apache Maven | 3.8+ | optional: `build.bat` downloads a private copy into `tools\` if it isn't installed |
| Node.js | 18+ | optional: only to change the React UI (a built UI is already included) |
| Git | any | optional: "Detect from Git" / Git status |
| VS Code | any | optional: "Open in VS Code" buttons (`code` must be on PATH) |

## Build & run

If a build fails, the reason is in `build-log.txt`. If the window doesn't open, look in `app-log.txt`.

```bat
build.bat          :: checks Java, builds React UI + backend\target\devtracker.jar
run.bat            :: opens the app window (Chrome, or Edge if Chrome isn't installed)
create-shortcuts.bat :: once: adds a "DevTracker" shortcut with the app icon to the Desktop and Start menu
package-exe.bat    :: optional: dist\DevTracker\DevTracker.exe with its own Java runtime
```

Without the scripts:

```bat
cd frontend && npm install && npm run build
cd ..\backend && mvn package
java -jar target\devtracker.jar
```

`java -jar devtracker.jar --browser` runs it as a tab in your normal browser instead of the app window (file pickers are not available in that mode).

Only one DevTracker runs at a time per data folder: starting it again opens another window on the one that is running.
To use a specific browser: `-Ddevtracker.browser="C:\path\to\chrome.exe"`.

## Development

`run-dev.bat` starts the Vite dev server and the app window together. React changes appear instantly. Dev mode uses a separate data folder (`DevTracker-data-dev`).

## Settings (`-D` options)

| Option | Default | Meaning |
|---|---|---|
| `-Ddevtracker.data="D:\Data"` | `%USERPROFILE%\DevTracker-data` | where `db.json` and `backups\` live (env var `DEVTRACKER_DATA` also works) |
| `-Ddevtracker.port=7070` | random free port | API port |
| `-Ddevtracker.devUrl=http://localhost:5173` | – | show the Vite dev server in the window |

## Project structure

```
DevTracker/
├─ build.bat / run.bat / run-dev.bat / package-exe.bat
├─ backend/                         Java 25+, Maven
│  ├─ pom.xml                       dependencies: Jackson (JSON) only
│  └─ src/main/
│     ├─ java/com/devtracker/
│     │  ├─ Launcher.java           entry point: starts the server, opens the app window, stops when it closes
│     │  ├─ AppConfig.java          data folder, port, security token, URLs
│     │  ├─ model/Models.java       data classes: Project, Version, TestScenario, Fix, Note, Activity, Database
│     │  ├─ store/JsonStore.java    the "database": load/save db.json, CRUD, backups, import/export
│     │  ├─ server/ApiServer.java   local REST API + serves the UI (Java built-in HTTP server)
│     │  ├─ server/Router.java      tiny URL router (/api/{collection}/{id})
│     │  └─ system/
│     │     ├─ SystemService.java   open Explorer / VS Code, check paths, read Git info
│     │     ├─ DesktopBridge.java   interface for native features
│     │     ├─ AppWindow.java       finds Chrome/Edge and opens the UI as an app window
│     │     ├─ SwingBridge.java     file/folder pickers, clipboard, open links (Java Swing)
│     │     └─ NoWindowBridge.java  fallback for --browser mode
│     └─ resources/web/             built React UI (generated by `npm run build`)
└─ frontend/                        React 18 + Vite + MUI (Material UI v9) + MUI X DataGrid
   ├─ package.json, vite.config.js, index.html
   └─ src/
      ├─ main.jsx                   starts React
      ├─ App.jsx                    MUI theme (light/dark), drawer navigation, snackbar, confirm dialog, data loading
      ├─ api.js                     every call to the Java backend
      ├─ utils.js                   version bumping, dates, GitHub URL helpers
      ├─ styles.css                 a few global tweaks (styling comes from the MUI theme in App.jsx)
      ├─ components/ui.jsx          shared MUI parts: directory layout, filters, dialogs, fields, chips, path/link buttons
      ├─ components/feedback.jsx    pop-up messages and confirm dialogs (own state, no app redraw)
      ├─ components/TableViews.jsx  DataGrid table views, loaded only when table view is opened
      └─ pages/                     Dashboard, Projects, Versions, Scenarios, Fixes, Activity, Settings
```

## REST API (localhost only, header `X-Token` required)

| Method | Path | |
|---|---|---|
| GET | `/api/db` | whole database |
| POST / PUT / DELETE | `/api/{projects\|versions\|scenarios\|fixes}[/{id}]` | create / update / delete |
| POST / DELETE | `/api/fixes/{id}/notes[/{noteId}]` | add / delete note |
| POST | `/api/system/check-paths`, `open-folder`, `open-file`, `open-vscode`, `open-url`, `git-info`, `copy`, `choose-folder`, `choose-file` | desktop helpers |
| GET | `/api/system/info` | data file location, backups |
| POST | `/api/backup`, `/api/backup/restore`, `/api/export`, `/api/import` | backups & files |
