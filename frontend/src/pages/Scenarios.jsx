// Test scenarios: steps, expected/actual result, quick pass/fail, link to versions and fixes.
// Layout = kit's "Job directory" screen. Cards are memoised: a change redraws only the card it belongs to.
import React, { Suspense, lazy, memo, useCallback, useMemo, useState } from 'react';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import CardActionArea from '@mui/material/CardActionArea';
import Avatar from '@mui/material/Avatar';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import LinearProgress from '@mui/material/LinearProgress';
import ScienceIcon from '@mui/icons-material/Science';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import BuildIcon from '@mui/icons-material/Build';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import {
  useApp, useActions, PageHeader, FormDialog, StatusChip, PriorityChip, AppTag, EmptyState, SelectField, SectionTitle, TextBlock, Act,
  DirectoryPage, FilterSearch, FilterApp, RadioFilter, CheckFilter, usePaged, TextAreaField,
} from '../components/ui.jsx';
import { SCENARIO_STATUSES, PRIORITIES, formatDateTime, timeAgo, latestVersion, matches } from '../utils.js';

const ScenarioTable = lazy(() => import('../components/TableViews.jsx').then((m) => ({ default: m.ScenarioTable })));

const blank = (projectId, versionId) => ({
  projectId: projectId || '', versionId: versionId || null, title: '', area: '', priority: 'Medium', preconditions: '',
  steps: '', expectedResult: '', actualResult: '', status: 'Not Run', lastRunAt: '',
});

const PRIORITY_ORDER = { Low: 0, Medium: 1, High: 2, Critical: 3 };

export default function Scenarios({ opts }) {
  const { db, projectFilter, projectById } = useApp();
  const { save, remove, go } = useActions();
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(opts && opts.openId ? opts.openId : null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState((opts && opts.status) || 'all');
  const [priorities, setPriorities] = useState([]);
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState('cards');

  // lookup maps, rebuilt only when the underlying list changes
  const versionLabel = useMemo(() => Object.fromEntries(db.versions.map((v) => [v.id, 'v' + v.version])), [db.versions]);
  const fixCount = useMemo(() => {
    const m = {};
    db.fixes.forEach((f) => { if (f.scenarioId) m[f.scenarioId] = (m[f.scenarioId] || 0) + 1; });
    return m;
  }, [db.fixes]);

  const inApp = useMemo(() => db.scenarios.filter((s) => !projectFilter || s.projectId === projectFilter), [db.scenarios, projectFilter]);
  const rows = useMemo(() => inApp
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => !priorities.length || priorities.includes(s.priority))
    .filter((s) => matches(s, query, ['title', 'area', 'steps', 'expectedResult', 'actualResult']))
    .sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'priority') return (PRIORITY_ORDER[b.priority] || 0) - (PRIORITY_ORDER[a.priority] || 0);
      if (sort === 'run') return (b.lastRunAt || '').localeCompare(a.lastRunAt || '');
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    }), [inApp, status, priorities, query, sort]);
  const { items, pagination } = usePaged(rows);

  // stable handlers, so memoised cards are not redrawn because of new functions
  const onResult = useCallback((s, newStatus) => save('scenarios', { ...s, status: newStatus, lastRunAt: new Date().toISOString() }, `Marked ${newStatus}`), [save]);
  const onCreateFix = useCallback((s) => go('fixes', {
    newFix: {
      projectId: s.projectId, scenarioId: s.id, versionId: s.versionId, title: 'Fix: ' + s.title,
      description: s.actualResult ? `Actual result: ${s.actualResult}\nExpected: ${s.expectedResult}` : '',
      priority: s.priority,
    },
  }), [go]);
  const onOpen = useCallback((id) => setViewing(id), []);
  const onEdit = useCallback((s) => setEditing({ ...s }), []);
  const onDelete = useCallback((s) => remove('scenarios', s), [remove]);

  const startNew = () => {
    const pid = projectFilter || (db.projects[0] && db.projects[0].id);
    const v = pid ? latestVersion(db.versions, pid) : null;
    setEditing(blank(pid, v ? v.id : null));
  };
  const clear = () => { setQuery(''); setStatus('all'); setPriorities([]); };

  const statusOptions = useMemo(() => [
    { value: 'all', label: `All (${inApp.length})` },
    ...SCENARIO_STATUSES.map((s) => ({ value: s, label: `${s} (${inApp.filter((x) => x.status === s).length})` })),
  ], [inApp]);

  const viewed = viewing ? db.scenarios.find((s) => s.id === viewing) : null;

  if (!db.projects.length) {
    return <><PageHeader title="Test Scenarios" /><EmptyState title="Add an app first" text="Scenarios belong to an app." /></>;
  }

  return (
    <DirectoryPage
      title="Test Scenarios"
      subtitle="Write what to test, run it, record the result. Failed tests become fixes in one click."
      view={view} onViewChange={setView}
      sort={sort} onSortChange={setSort}
      sortOptions={[{ value: 'updated', label: 'Latest' }, { value: 'run', label: 'Last run' }, { value: 'priority', label: 'Priority' }, { value: 'title', label: 'Title' }]}
      filters={<>
        <FilterSearch value={query} onChange={setQuery} />
        <FilterApp />
        <Button variant="contained" fullWidth onClick={startNew}>New scenario</Button>
        <RadioFilter label="Status" value={status} onChange={setStatus} options={statusOptions} />
        <CheckFilter label="Priority" values={priorities} onChange={setPriorities} options={PRIORITIES.map((p) => ({ value: p, label: p }))} />
        <Link component="button" type="button" onClick={clear} sx={{ alignSelf: 'flex-start' }}>Clear filters</Link>
      </>}
    >
      {!rows.length && <EmptyState title={inApp.length ? 'No scenarios match the filters' : 'No scenarios yet'} text={inApp.length ? undefined : 'Click "New scenario" to add one.'} />}

      {!!rows.length && view === 'cards' && (
        <>
          <Stack spacing={2}>
            {items.map((s) => (
              <ScenarioCard key={s.id} s={s} project={projectById[s.projectId]} versionLabel={versionLabel[s.versionId]}
                fixCount={fixCount[s.id] || 0} onOpen={onOpen} onResult={onResult} onCreateFix={onCreateFix} onEdit={onEdit} onDelete={onDelete} />
            ))}
          </Stack>
          {pagination}
        </>
      )}

      {!!rows.length && view === 'table' && (
        <Suspense fallback={<LinearProgress />}>
          <ScenarioTable rows={rows} projectById={projectById} versionLabel={versionLabel} fixCount={fixCount}
            onOpen={onOpen} onResult={onResult} onCreateFix={onCreateFix} onEdit={onEdit} onDelete={onDelete} />
        </Suspense>
      )}

      {viewed && !editing && (
        <ScenarioView s={viewed} onClose={() => setViewing(null)} onEdit={() => onEdit(viewed)}
          onFix={() => onCreateFix(viewed)} onResult={(st) => onResult(viewed, st)} />
      )}
      {editing && <ScenarioForm initial={editing} onClose={() => setEditing(null)} />}
    </DirectoryPage>
  );
}

const lineClamp2 = { color: 'text.secondary', whiteSpace: 'pre-line', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' };

/** One scenario card. Memoised: redrawn only when this scenario (or its app/version/fix count) changes. */
const ScenarioCard = memo(function ScenarioCard({ s, project, versionLabel, fixCount, onOpen, onResult, onCreateFix, onEdit, onDelete }) {
  const sub = [project && project.name, s.area, versionLabel, s.lastRunAt ? 'run ' + timeAgo(s.lastRunAt) : 'never run'].filter(Boolean).join(' · ');
  return (
    <Card>
      <CardActionArea onClick={() => onOpen(s.id)}>
        <CardHeader
          avatar={<Avatar><ScienceIcon fontSize="small" /></Avatar>}
          title={s.title}
          subheader={sub}
          action={<Stack direction="row" spacing={1} sx={{ pt: 1, pr: 1 }}><PriorityChip priority={s.priority} /><StatusChip status={s.status} /></Stack>}
        />
        {(s.steps || s.expectedResult) && (
          <CardContent sx={{ pt: 0 }}>
            <Typography variant="body2" sx={lineClamp2}>{s.steps || s.expectedResult}</Typography>
          </CardContent>
        )}
      </CardActionArea>
      <CardActions>
        <Button size="small" color="success" onClick={() => onResult(s, 'Passed')}>Passed</Button>
        <Button size="small" color="error" onClick={() => onResult(s, 'Failed')}>Failed</Button>
        <Button size="small" color="warning" onClick={() => onResult(s, 'Blocked')}>Blocked</Button>
        {(s.status === 'Failed' || s.status === 'Blocked') && <Button size="small" onClick={() => onCreateFix(s)}>Create fix</Button>}
        <Box sx={{ flex: 1 }} />
        {fixCount > 0 && <Typography variant="caption" sx={{ color: 'text.secondary', mr: 1 }}>{fixCount} fix{fixCount > 1 ? 'es' : ''}</Typography>}
        <Act title="Edit" onClick={() => onEdit(s)}><EditIcon fontSize="small" /></Act>
        <Act title="Delete" onClick={() => onDelete(s)}><DeleteIcon fontSize="small" /></Act>
      </CardActions>
    </Card>
  );
});

function ScenarioView({ s, onClose, onEdit, onFix, onResult }) {
  const { db, projectById } = useApp();
  const { go } = useActions();
  const v = db.versions.find((x) => x.id === s.versionId);
  const fixes = db.fixes.filter((f) => f.scenarioId === s.id);
  return (
    <FormDialog title={s.title} onClose={onClose}
      actions={<>
        <Button startIcon={<BuildIcon />} onClick={onFix}>Create fix</Button>
        <Button startIcon={<EditIcon />} onClick={onEdit}>Edit</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" color="success" startIcon={<CheckIcon />} onClick={() => onResult('Passed')}>Passed</Button>
        <Button variant="contained" color="error" startIcon={<CloseIcon />} onClick={() => onResult('Failed')}>Failed</Button>
      </>}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, mb: 1 }}>
        <AppTag project={projectById[s.projectId]} />
        <StatusChip status={s.status} />
        <PriorityChip priority={s.priority} />
        {s.area && <Chip size="small" label={s.area} />}
        {v && <Chip size="small" color="primary" variant="outlined" label={'v' + v.version} />}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Last run: {s.lastRunAt ? formatDateTime(s.lastRunAt) : 'never'}</Typography>
      </Stack>
      <SectionTitle>Preconditions</SectionTitle>
      <TextBlock text={s.preconditions} />
      <SectionTitle>Steps</SectionTitle>
      <TextBlock text={s.steps} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}><SectionTitle>Expected result</SectionTitle><TextBlock text={s.expectedResult} /></Grid>
        <Grid size={{ xs: 12, md: 6 }}><SectionTitle>Actual result</SectionTitle><TextBlock text={s.actualResult} /></Grid>
      </Grid>
      <SectionTitle>Fixes for this scenario</SectionTitle>
      {!fixes.length && <Typography variant="body2" sx={{ color: 'text.secondary' }}>None yet.</Typography>}
      <List dense disablePadding>
        {fixes.map((f) => (
          <ListItemButton key={f.id} onClick={() => go('fixes', { openId: f.id })} sx={{ borderRadius: 1 }}>
            <StatusChip status={f.status} />
            <ListItemText primary={f.title} sx={{ mx: 1.5 }} />
            <StatusChip status={f.applied ? 'Applied' : 'Not applied'} variant="outlined" />
          </ListItemButton>
        ))}
      </List>
    </FormDialog>
  );
}

function ScenarioForm({ initial, onClose }) {
  const { db } = useApp();
  const { save } = useActions();
  const [s, setS] = useState(initial);
  const set = (field, value) => setS((x) => ({ ...x, [field]: value }));
  const versions = db.versions.filter((v) => v.projectId === s.projectId);

  const submit = async () => {
    if (!s.title.trim() || !s.projectId) return;
    const record = { ...s };
    if (record.status !== initial.status && record.status !== 'Not Run') record.lastRunAt = new Date().toISOString();
    const res = await save('scenarios', record);
    if (res) onClose();
  };

  return (
    <FormDialog title={s.id ? 'Edit scenario' : 'New test scenario'} onClose={onClose}
      actions={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!s.title.trim() || !s.projectId}>Save</Button>
      </>}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={12}>
          <TextField label="Title" required autoFocus fullWidth size="small" value={s.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. User can log in with valid credentials" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="App" required value={s.projectId} onChange={(v) => setS((x) => ({ ...x, projectId: v, versionId: null }))}
            options={db.projects.map((p) => ({ value: p.id, label: p.name }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="Version tested" value={s.versionId} onChange={(v) => set('versionId', v)} placeholder="— none —"
            options={versions.map((v) => ({ value: v.id, label: 'v' + v.version + (v.title ? ' – ' + v.title : '') }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Area / module" fullWidth size="small" value={s.area} onChange={(e) => set('area', e.target.value)} placeholder="Login, Checkout, API…" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <SelectField label="Priority" value={s.priority} onChange={(v) => set('priority', v)} options={PRIORITIES.map((p) => ({ value: p, label: p }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <SelectField label="Status" value={s.status} onChange={(v) => set('status', v)} options={SCENARIO_STATUSES.map((x) => ({ value: x, label: x }))} />
        </Grid>
        <Grid size={12}>
          <TextAreaField label="Preconditions" rows={2} value={s.preconditions} onChange={(e) => set('preconditions', e.target.value)} placeholder="Test user exists, backend running…" />
        </Grid>
        <Grid size={12}>
          <TextAreaField label="Steps" rows={4} value={s.steps} onChange={(e) => set('steps', e.target.value)} placeholder={'1. Open login page\n2. Enter email and password\n3. Click Login'} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextAreaField label="Expected result" rows={2} value={s.expectedResult} onChange={(e) => set('expectedResult', e.target.value)} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextAreaField label="Actual result" rows={2} value={s.actualResult} onChange={(e) => set('actualResult', e.target.value)} />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
