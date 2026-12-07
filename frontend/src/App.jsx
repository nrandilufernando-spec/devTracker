// Main window: MUI theme (light/dark, animations off), app bar + menu, data loading and local updates.
//
// Performance rules used here:
//  * After a save/delete only the changed record is replaced in memory (no full reload of the database).
//  * Messages and confirm dialogs live in <FeedbackHost/>, so they don't redraw the whole app.
//  * The context value is memoised, and pages are memoised, so opening the menu doesn't redraw the page.
//  * Pages other than the Dashboard are loaded only when first opened (smaller start-up code).
import React, { Suspense, forwardRef, lazy, memo, startTransition, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import LinearProgress from '@mui/material/LinearProgress';
import DashboardIcon from '@mui/icons-material/Dashboard';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import ScienceIcon from '@mui/icons-material/Science';
import BuildIcon from '@mui/icons-material/Build';
import HistoryIcon from '@mui/icons-material/History';
import SettingsIcon from '@mui/icons-material/Settings';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import RefreshIcon from '@mui/icons-material/Refresh';
import MenuIcon from '@mui/icons-material/Menu';
import { api } from './api.js';
import { AppContext, ActionsContext } from './components/ui.jsx';
import { FeedbackHost, toast, confirm } from './components/feedback.jsx';
import Dashboard from './pages/Dashboard.jsx';

// loaded on first use (and fetched in the background once the menu has opened, see NavDrawer)
const LOADERS = {
  projects: () => import('./pages/Projects.jsx'),
  versions: () => import('./pages/Versions.jsx'),
  scenarios: () => import('./pages/Scenarios.jsx'),
  fixes: () => import('./pages/Fixes.jsx'),
  activity: () => import('./pages/Activity.jsx'),
  settings: () => import('./pages/Settings.jsx'),
};
const Projects = lazy(LOADERS.projects);
const Versions = lazy(LOADERS.versions);
const Scenarios = lazy(LOADERS.scenarios);
const Fixes = lazy(LOADERS.fixes);
const Activity = lazy(LOADERS.activity);
const Settings = lazy(LOADERS.settings);
let pagesPrefetched = false;
/** Loads every page's code in the background, after the menu has finished opening (so it never slows the animation). */
function prefetchPages() {
  if (pagesPrefetched) return;
  pagesPrefetched = true;
  Object.values(LOADERS).forEach((load) => load().catch(() => { pagesPrefetched = false; }));
}

const DRAWER_WIDTH = 260;
const ACTIVITY_KEEP = 50; // the dashboard only needs the latest few; the Activity page loads the full list itself

const PAGES = [
  { id: 'dashboard', label: 'Dashboard', Icon: DashboardIcon, Component: Dashboard },
  { id: 'projects', label: 'Apps & Repos', Icon: FolderOpenIcon, Component: Projects },
  { id: 'versions', label: 'Versions', Icon: LocalOfferIcon, Component: Versions },
  { id: 'scenarios', label: 'Test Scenarios', Icon: ScienceIcon, Component: Scenarios },
  { id: 'fixes', label: 'Fixes & Changes', Icon: BuildIcon, Component: Fixes },
  { id: 'activity', label: 'Activity', Icon: HistoryIcon, Component: Activity },
  { id: 'settings', label: 'Data & Settings', Icon: SettingsIcon, Component: Settings },
];
const PAGE_BY_ID = Object.fromEntries(PAGES.map((p) => [p.id, p]));

const EMPTY_DB = { projects: [], versions: [], scenarios: [], fixes: [], activity: [] };

// ---------------------------------------------------------------- local data updates (mirror the Java side)

function recordLabel(collection, r) {
  if (collection === 'projects') return r.name;
  if (collection === 'versions') return `v${r.version}${r.title ? ' – ' + r.title : ''}`;
  return r.title;
}

function withActivity(d, action, collection, title) {
  const entry = { at: new Date().toISOString(), action, collection, title };
  return { ...d, activity: [entry, ...d.activity].slice(0, ACTIVITY_KEEP) };
}

/** Replaces (or adds) one record; every other record keeps its identity, so its card is not redrawn. */
function upsertIn(d, collection, record) {
  const list = d[collection];
  const i = list.findIndex((x) => x.id === record.id);
  const next = i >= 0 ? list.map((x, j) => (j === i ? record : x)) : [...list, record];
  return { ...d, [collection]: next };
}

/** Removes a record and fixes links to it, the same way the Java JsonStore does. */
function removeIn(d, collection, id) {
  const out = { ...d, [collection]: d[collection].filter((x) => x.id !== id) };
  if (collection === 'projects') {
    out.versions = d.versions.filter((v) => v.projectId !== id);
    out.scenarios = d.scenarios.filter((s) => s.projectId !== id);
    out.fixes = d.fixes.filter((f) => f.projectId !== id);
  } else if (collection === 'versions') {
    out.scenarios = d.scenarios.map((s) => (s.versionId === id ? { ...s, versionId: null } : s));
    out.fixes = d.fixes.map((f) => (f.versionId === id ? { ...f, versionId: null } : f));
  } else if (collection === 'scenarios') {
    out.fixes = d.fixes.map((f) => (f.scenarioId === id ? { ...f, scenarioId: null } : f));
  }
  return out;
}

// ---------------------------------------------------------------- theme

/**
 * Stock MUI theme (same as the Material UI for Figma kit) with MUI's own animations switched off:
 * no ripples, no fades/slides/grows. Simple CSS hover / press effects are in styles.css.
 */
function makeTheme(mode) {
  return createTheme({
    palette: { mode },
    transitions: {
      create: () => 'none',
      duration: { shortest: 0, shorter: 0, short: 0, standard: 0, complex: 0, enteringScreen: 0, leavingScreen: 0 },
    },
    components: {
      MuiButtonBase: { defaultProps: { disableRipple: true, disableTouchRipple: true } },
      MuiTooltip: { defaultProps: { enterDelay: 400, disableInteractive: true } },
    },
  });
}

/**
 * Theme used only inside the menu drawer: same stock look, but WITH MUI's normal slide/fade timing,
 * so the drawer glides in/out and the dark overlay fades instead of snapping (and lingering).
 * Only transform/opacity are animated, which are cheap to draw.
 */
function makeDrawerTheme(mode) {
  return createTheme({
    palette: { mode },
    components: { MuiButtonBase: { defaultProps: { disableRipple: true, disableTouchRipple: true } } },
  });
}

const DRAWER_TIMING = { enter: 220, exit: 180 };

function loadMode() {
  try { return localStorage.getItem('devtracker-theme') || 'light'; } catch (e) { return 'light'; }
}

// ---------------------------------------------------------------- page host

/** Memoised: re-renders only when the page or its options change (not when the menu opens). */
const PageView = memo(function PageView({ id, opts }) {
  const Component = PAGE_BY_ID[id].Component;
  return (
    <Suspense fallback={<LinearProgress sx={{ mt: 2 }} />}>
      <Component opts={opts} />
    </Suspense>
  );
});

/**
 * The menu drawer. It owns its open/closed state, so opening or closing it redraws only the drawer,
 * not the rest of the window. Clicking a page closes the drawer first; the page switch happens after
 * the drawer has slid away (onExited), as a low-priority update.
 */
const NavDrawer = memo(forwardRef(function NavDrawer({ mode, currentId, counts, onNavigate }, ref) {
  const [open, setOpen] = useState(false);
  const pending = useRef(null);
  const theme = useMemo(() => makeDrawerTheme(mode), [mode]);
  useImperativeHandle(ref, () => ({ open: () => setOpen(true) }), []);

  const pick = (id) => {
    pending.current = id;
    setOpen(false);
  };
  const onExited = () => {
    const id = pending.current;
    pending.current = null;
    if (id) onNavigate(id);
  };

  return (
    <ThemeProvider theme={theme}>
      <Drawer
        anchor="left"
        open={open}
        onClose={() => setOpen(false)}
        transitionDuration={DRAWER_TIMING}
        ModalProps={{ keepMounted: true }}
        slotProps={{
          transition: { onExited, onEntered: prefetchPages },
          paper: { sx: { willChange: 'transform' } },
          backdrop: { sx: { willChange: 'opacity' } },
        }}
      >
        <Box sx={{ width: DRAWER_WIDTH }}>
          <Toolbar variant="dense">
            <Typography variant="h6" sx={{ fontSize: 16 }}>DevTracker</Typography>
          </Toolbar>
          <Divider />
          <List>
            {PAGES.map(({ id, label, Icon }) => (
              <ListItemButton key={id} selected={id === currentId} onClick={() => pick(id)}>
                <ListItemIcon><Icon /></ListItemIcon>
                <ListItemText primary={label} />
                {counts[id] && counts[id].n > 0 && <Chip size="small" color={counts[id].color} label={counts[id].n} title={counts[id].title} />}
              </ListItemButton>
            ))}
          </List>
        </Box>
      </Drawer>
    </ThemeProvider>
  );
}));

export default function App() {
  const [db, setDb] = useState(EMPTY_DB);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [nav, setNav] = useState({ page: 'dashboard', opts: null });
  const [projectFilter, setProjectFilter] = useState('');
  const [mode, setMode] = useState(loadMode);
  const drawerRef = useRef(null);
  const dbRef = useRef(db);
  dbRef.current = db;

  const theme = useMemo(() => makeTheme(mode), [mode]);


  useEffect(() => {
    try { localStorage.setItem('devtracker-theme', mode); } catch (e) { /* ignore */ }
  }, [mode]);

  /** Full reload from the Java side (start-up, "Reload data", restore, import). */
  const reload = useCallback(async () => {
    try {
      const data = await api.db(ACTIVITY_KEEP);
      setDb({ ...EMPTY_DB, ...data });
      setLoadError(null);
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  /** Runs an API call and shows a message. Returns the result (undefined on error). */
  const run = useCallback(async (fn, successMessage, { refresh = false } = {}) => {
    try {
      const result = await fn();
      if (successMessage) toast(successMessage);
      if (refresh) await reload();
      return result;
    } catch (e) {
      toast(e.message || String(e), 'error');
      return undefined;
    }
  }, [reload]);

  /** Puts a record returned by the server into memory, optionally logging an activity line. */
  const applyRecord = useCallback((collection, record, action) => {
    setDb((d) => {
      const next = upsertIn(d, collection, record);
      return action ? withActivity(next, action, collection, recordLabel(collection, record)) : next;
    });
  }, []);

  /** Create or update one record, then update only that record in memory. */
  const save = useCallback(async (collection, record, message = 'Saved') => {
    try {
      const before = record.id ? dbRef.current[collection].find((x) => x.id === record.id) : null;
      const saved = record.id ? await api.update(collection, record.id, record) : await api.create(collection, record);
      let action = record.id ? 'updated' : 'created';
      if (collection === 'fixes' && before && before.applied !== saved.applied) action = saved.applied ? 'marked applied' : 'marked not applied';
      applyRecord(collection, saved, action);
      if (message) toast(message);
      return saved;
    } catch (e) {
      toast(e.message || String(e), 'error');
      return undefined;
    }
  }, [applyRecord]);

  const remove = useCallback(async (collection, record, label) => {
    const name = label || recordLabel(collection, record);
    const ok = await confirm(`Delete "${name}"? This cannot be undone (but backups are kept).`, { title: 'Delete', confirmText: 'Delete', danger: true });
    if (!ok) return undefined;
    try {
      await api.remove(collection, record.id);
      setDb((d) => withActivity(removeIn(d, collection, record.id), 'deleted', collection, recordLabel(collection, record)));
      toast('Deleted');
      return true;
    } catch (e) {
      toast(e.message || String(e), 'error');
      return undefined;
    }
  }, []);

  const clearActivityLocal = useCallback(() => setDb((d) => ({ ...d, activity: [] })), []);

  /** Go to another page (low-priority update, so it never blocks typing or animations). */
  const go = useCallback((page, opts = null) => {
    startTransition(() => setNav({ page, opts }));
  }, []);

  const onMenuNavigate = useCallback((id) => go(id), [go]);

  const projectById = useMemo(() => {
    const m = {};
    db.projects.forEach((p) => { m[p.id] = p; });
    return m;
  }, [db.projects]);

  // never changes: every function in here is stable
  const actions = useMemo(() => ({
    reload, run, save, remove, applyRecord, clearActivityLocal, toast, confirm, go, setProjectFilter, setMode,
  }), [reload, run, save, remove, applyRecord, clearActivityLocal, go]);

  const ctx = useMemo(() => ({
    db, reload, run, save, remove, applyRecord, clearActivityLocal, toast, confirm, go,
    projectById, projectFilter, setProjectFilter, mode, setMode,
  }), [db, reload, run, save, remove, applyRecord, clearActivityLocal, go, projectById, projectFilter, mode]);

  const counts = useMemo(() => {
    const inFilter = (x) => !projectFilter || x.projectId === projectFilter;
    return {
      scenarios: { n: db.scenarios.filter((s) => s.status === 'Failed' && inFilter(s)).length, color: 'error', title: 'Failed tests' },
      fixes: { n: db.fixes.filter((f) => !f.applied && f.status !== "Won't Fix" && inFilter(f)).length, color: 'warning', title: 'Fixes not applied' },
    };
  }, [db.scenarios, db.fixes, projectFilter]);

  const current = PAGE_BY_ID[nav.page] || PAGES[0];

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ActionsContext.Provider value={actions}>
      <AppContext.Provider value={ctx}>
        {/* Layout from the kit's "Job directory" screen: blue app bar with a menu button, content centred below */}
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
          <AppBar position="static" elevation={0}>
            <Toolbar variant="dense">
              <IconButton edge="start" color="inherit" aria-label="Open menu" onClick={() => drawerRef.current && drawerRef.current.open()} sx={{ mr: 1.5 }}>
                <MenuIcon />
              </IconButton>
              <Typography variant="h6" component="div" sx={{ fontSize: 16 }}>DevTracker</Typography>
              <Typography variant="body2" component="div" sx={{ ml: 1.5, opacity: 0.8 }}>/ {current.label}</Typography>
              <Box sx={{ flex: 1 }} />
              <Tooltip title={mode === 'dark' ? 'Light mode' : 'Dark mode'}>
                <IconButton color="inherit" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>
                  {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
                </IconButton>
              </Tooltip>
              <Tooltip title="Reload data">
                <IconButton edge="end" color="inherit" onClick={() => run(reload, 'Reloaded')}><RefreshIcon /></IconButton>
              </Tooltip>
            </Toolbar>
          </AppBar>

          <NavDrawer ref={drawerRef} mode={mode} currentId={current.id} counts={counts} onNavigate={onMenuNavigate} />

          <Box component="main" sx={{ flex: 1, overflowY: 'auto' }}>
            <Container maxWidth="lg" sx={{ py: 4 }}>
              {loadError && <Alert severity="error" sx={{ mb: 2 }}>Could not reach the DevTracker backend: {loadError}</Alert>}
              {loaded && <PageView key={current.id + JSON.stringify(nav.opts || {})} id={current.id} opts={nav.opts} />}
            </Container>
          </Box>
        </Box>
        <FeedbackHost />
      </AppContext.Provider>
      </ActionsContext.Provider>
    </ThemeProvider>
  );
}
