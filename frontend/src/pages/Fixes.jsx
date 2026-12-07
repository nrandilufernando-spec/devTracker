// Fixes & Changes: what changed, whether it is applied, which local files, which repo/commit, and notes.
// Layout = kit's "Job directory" screen. Cards are memoised: a change redraws only the card it belongs to.
import React, { Suspense, lazy, memo, useCallback, useMemo, useState } from 'react';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Link from '@mui/material/Link';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import CardActionArea from '@mui/material/CardActionArea';
import Avatar from '@mui/material/Avatar';
import LinearProgress from '@mui/material/LinearProgress';
import BuildIcon from '@mui/icons-material/Build';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import GitHubIcon from '@mui/icons-material/GitHub';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { api } from '../api.js';
import {
  useApp, useActions, PageHeader, FormDialog, StatusChip, PriorityChip, AppTag, EmptyState, Act, SelectField, SectionTitle, TextBlock,
  PathInput, PathLine, UrlLine, ExistsIcon, usePathStatus,
  DirectoryPage, FilterSearch, FilterApp, RadioFilter, CheckFilter, usePaged, TextAreaField,
} from '../components/ui.jsx';
import { FIX_STATUSES, PRIORITIES, formatDateTime, timeAgo, commitUrl, branchUrl, latestVersion, matches } from '../utils.js';

const FixTable = lazy(() => import('../components/TableViews.jsx').then((m) => ({ default: m.FixTable })));

const blank = (projectId) => ({
  projectId: projectId || '', scenarioId: null, versionId: null, title: '', description: '', priority: 'Medium',
  status: 'Open', applied: false, appliedAt: '', filePaths: [], repoUrl: '', branch: '', commitHash: '', notes: [],
});

const PRIORITY_ORDER = { Low: 0, Medium: 1, High: 2, Critical: 3 };

export default function Fixes({ opts }) {
  const { db, projectFilter, projectById } = useApp();
  const { save, remove } = useActions();
  const [editing, setEditing] = useState(() => {
    if (!opts || !opts.newFix) return null;
    const p = projectById[opts.newFix.projectId];
    return { ...blank(), repoUrl: p ? p.repoUrl : '', branch: p ? p.defaultBranch : '', ...opts.newFix };
  });
  const [viewing, setViewing] = useState(opts && opts.openId ? opts.openId : null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState((opts && opts.status) || 'all');
  const [applied, setApplied] = useState((opts && opts.applied) || 'all');
  const [priorities, setPriorities] = useState([]);
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState('cards');

  const scenarioTitle = useMemo(() => Object.fromEntries(db.scenarios.map((s) => [s.id, s.title])), [db.scenarios]);

  const inApp = useMemo(() => db.fixes.filter((f) => !projectFilter || f.projectId === projectFilter), [db.fixes, projectFilter]);
  const rows = useMemo(() => {
    const q = query.toLowerCase();
    return inApp
      .filter((f) => status === 'all' || (status === 'open' ? (f.status === 'Open' || f.status === 'In Progress') : f.status === status))
      .filter((f) => applied === 'all' || (applied === 'yes' ? f.applied : !f.applied))
      .filter((f) => !priorities.length || priorities.includes(f.priority))
      .filter((f) => !q || matches(f, query, ['title', 'description', 'commitHash', 'branch'])
        || f.filePaths.some((p) => p.toLowerCase().includes(q))
        || f.notes.some((n) => n.text.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (sort === 'title') return a.title.localeCompare(b.title);
        if (sort === 'priority') return (PRIORITY_ORDER[b.priority] || 0) - (PRIORITY_ORDER[a.priority] || 0);
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }, [inApp, status, applied, priorities, query, sort]);
  const { items, pagination } = usePaged(rows);

  const startNew = () => {
    const pid = projectFilter || (db.projects[0] && db.projects[0].id);
    const p = projectById[pid];
    const v = pid ? latestVersion(db.versions, pid) : null;
    setEditing({ ...blank(pid), repoUrl: p ? p.repoUrl : '', branch: p ? p.defaultBranch : '', versionId: v ? v.id : null });
  };
  const clear = () => { setQuery(''); setStatus('all'); setApplied('all'); setPriorities([]); };

  // stable handlers, so memoised cards are not redrawn because of new functions
  const onToggle = useCallback((f) => save('fixes', {
    ...f, applied: !f.applied, appliedAt: '', status: !f.applied && f.status === 'Open' ? 'Done' : f.status,
  }, f.applied ? 'Marked as not applied' : 'Marked as applied'), [save]);
  const onOpen = useCallback((id) => setViewing(id), []);
  const onEdit = useCallback((f) => setEditing(JSON.parse(JSON.stringify(f))), []);
  const onDelete = useCallback((f) => remove('fixes', f), [remove]);

  const appliedCount = useMemo(() => inApp.filter((f) => f.applied).length, [inApp]);
  const viewed = viewing ? db.fixes.find((f) => f.id === viewing) : null;

  if (!db.projects.length) {
    return <><PageHeader title="Fixes & Changes" /><EmptyState title="Add an app first" text="Fixes belong to an app." /></>;
  }

  return (
    <DirectoryPage
      title="Fixes & Changes"
      subtitle="Each change: where it was applied (local files, repo, commit) and notes about it."
      view={view} onViewChange={setView}
      sort={sort} onSortChange={setSort}
      sortOptions={[{ value: 'updated', label: 'Latest' }, { value: 'priority', label: 'Priority' }, { value: 'title', label: 'Title' }]}
      filters={<>
        <FilterSearch value={query} onChange={setQuery} label="Search title, file, note" />
        <FilterApp />
        <Button variant="contained" fullWidth onClick={startNew}>New fix</Button>
        <RadioFilter label="Applied" value={applied} onChange={setApplied}
          options={[{ value: 'all', label: 'All' }, { value: 'yes', label: `Applied (${appliedCount})` }, { value: 'no', label: `Not applied (${inApp.length - appliedCount})` }]} />
        <RadioFilter label="Status" value={status} onChange={setStatus}
          options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Open + In progress' }, ...FIX_STATUSES.map((s) => ({ value: s, label: s }))]} />
        <CheckFilter label="Priority" values={priorities} onChange={setPriorities} options={PRIORITIES.map((p) => ({ value: p, label: p }))} />
        <Link component="button" type="button" onClick={clear} sx={{ alignSelf: 'flex-start' }}>Clear filters</Link>
      </>}
    >
      {!rows.length && <EmptyState title={inApp.length ? 'No fixes match the filters' : 'No fixes yet'} text={inApp.length ? undefined : 'Click "New fix" to record a change.'} />}

      {!!rows.length && view === 'cards' && (
        <>
          <Stack spacing={2}>
            {items.map((f) => (
              <FixCard key={f.id} f={f} project={projectById[f.projectId]} scenarioTitle={scenarioTitle[f.scenarioId]}
                onOpen={onOpen} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
            ))}
          </Stack>
          {pagination}
        </>
      )}

      {!!rows.length && view === 'table' && (
        <Suspense fallback={<LinearProgress />}>
          <FixTable rows={rows} projectById={projectById} scenarioTitle={scenarioTitle}
            onOpen={onOpen} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
        </Suspense>
      )}

      {viewed && !editing && (
        <FixView f={viewed} onClose={() => setViewing(null)} onEdit={() => onEdit(viewed)} onToggle={() => onToggle(viewed)} />
      )}
      {editing && <FixForm initial={editing} onClose={() => setEditing(null)} />}
    </DirectoryPage>
  );
}

function Fact({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>{label}</Typography>
      <Typography variant="body2" component="div">{children}</Typography>
    </Box>
  );
}

const lineClamp2 = { color: 'text.secondary', mt: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' };

/** One fix card. Memoised: redrawn only when this fix (or its app / scenario title) changes. */
const FixCard = memo(function FixCard({ f, project, scenarioTitle, onOpen, onToggle, onEdit, onDelete }) {
  const lastNote = f.notes.length ? f.notes[f.notes.length - 1] : null;
  const sub = [project && project.name, scenarioTitle && 'Scenario: ' + scenarioTitle, 'updated ' + timeAgo(f.updatedAt)].filter(Boolean).join(' · ');
  return (
    <Card>
      <CardActionArea onClick={() => onOpen(f.id)}>
        <CardHeader
          avatar={<Avatar><BuildIcon fontSize="small" /></Avatar>}
          title={f.title}
          subheader={sub}
          action={<Stack direction="row" spacing={1} sx={{ pt: 1, pr: 1 }}><PriorityChip priority={f.priority} /><StatusChip status={f.status} /></Stack>}
        />
        <CardContent sx={{ pt: 0 }}>
          <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Fact label="Files">{f.filePaths.length ? `${f.filePaths.length} path${f.filePaths.length > 1 ? 's' : ''}` : '—'}</Fact>
            <Fact label="Branch">{f.branch || '—'}</Fact>
            <Fact label="Commit">{f.commitHash ? <code>{f.commitHash.slice(0, 7)}</code> : '—'}</Fact>
            <Fact label="Notes">{f.notes.length || '—'}</Fact>
          </Stack>
          {lastNote && <Typography variant="body2" sx={lineClamp2}>Last note: {lastNote.text}</Typography>}
        </CardContent>
      </CardActionArea>
      <CardActions>
        <FormControlLabel
          sx={{ ml: 0.5 }}
          control={<Switch size="small" checked={f.applied} onChange={() => onToggle(f)} />}
          label={<Typography variant="body2">{f.applied ? `Applied ${formatDateTime(f.appliedAt)}` : 'Not applied'}</Typography>}
        />
        <Box sx={{ flex: 1 }} />
        <Act title="Edit" onClick={() => onEdit(f)}><EditIcon fontSize="small" /></Act>
        <Act title="Delete" onClick={() => onDelete(f)}><DeleteIcon fontSize="small" /></Act>
      </CardActions>
    </Card>
  );
});

/** The "add a note" box. It keeps its own text, so typing redraws only this box, not the whole window. */
function NoteComposer({ fixId }) {
  const { run, applyRecord } = useActions();
  const [note, setNote] = useState('');
  const add = async () => {
    if (!note.trim()) return;
    const res = await run(() => api.addNote(fixId, note.trim()), 'Note added');
    if (res) { applyRecord('fixes', res, 'added note to'); setNote(''); }
  };
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
      <TextAreaField rows={2} label="Add a note about this change" value={note} onChange={(e) => setNote(e.target.value)}
        helperText="Ctrl+Enter to add" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) add(); }} />
      <Button variant="contained" onClick={add} disabled={!note.trim()} sx={{ mb: 3 }}>Add</Button>
    </Stack>
  );
}

function FixView({ f, onClose, onEdit, onToggle }) {
  const { db, projectById } = useApp();
  const { run, go, confirm, applyRecord } = useActions();
  const project = projectById[f.projectId];
  const sc = db.scenarios.find((s) => s.id === f.scenarioId);
  const v = db.versions.find((x) => x.id === f.versionId);
  const pathStatus = usePathStatus(f.filePaths);
  const cUrl = commitUrl(f.repoUrl, f.commitHash);
  const bUrl = branchUrl(f.repoUrl, f.branch);

  const deleteNote = async (n) => {
    if (await confirm('Delete this note?', { title: 'Delete note', confirmText: 'Delete', danger: true })) {
      const res = await run(() => api.deleteNote(f.id, n.id), 'Note deleted');
      if (res) applyRecord('fixes', res);
    }
  };

  return (
    <FormDialog title={f.title} onClose={onClose}
      actions={<>
        <Button startIcon={<EditIcon />} onClick={onEdit}>Edit</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant={f.applied ? 'outlined' : 'contained'} color="success" startIcon={<CheckCircleIcon />} onClick={onToggle}>
          {f.applied ? 'Mark not applied' : 'Mark as applied'}
        </Button>
      </>}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <AppTag project={project} />
        <StatusChip status={f.status} />
        <StatusChip status={f.applied ? 'Applied' : 'Not applied'} variant="outlined" />
        <PriorityChip priority={f.priority} />
        {v && <Chip size="small" color="primary" variant="outlined" label={'v' + v.version} />}
        {f.applied && <Typography variant="caption" sx={{ color: 'text.secondary' }}>Applied {formatDateTime(f.appliedAt)}</Typography>}
      </Stack>
      {sc && (
        <Typography variant="body2" sx={{ mt: 1.5 }}>
          Scenario:{' '}
          <Link component="button" type="button" onClick={() => go('scenarios', { openId: sc.id })}>{sc.title}</Link>{' '}
          <StatusChip status={sc.status} />
        </Typography>
      )}
      {f.description && <><SectionTitle>Description</SectionTitle><TextBlock text={f.description} /></>}

      <SectionTitle>Changed files / folders</SectionTitle>
      {!f.filePaths.length && <Typography variant="body2" sx={{ color: 'text.secondary' }}>No paths recorded.</Typography>}
      {f.filePaths.map((p) => <PathLine key={p} path={p} info={pathStatus[p]} root={project && project.localPath} />)}

      <SectionTitle>Git</SectionTitle>
      {f.repoUrl ? <UrlLine label="Repo" url={f.repoUrl} /> : <Typography variant="body2" sx={{ color: 'text.secondary' }}>No repository set.</Typography>}
      {f.branch && <UrlLine label="Branch" url={bUrl || f.branch} />}
      {f.commitHash && <UrlLine label="Commit" url={cUrl || f.commitHash} />}

      <SectionTitle>Notes ({f.notes.length})</SectionTitle>
      <Stack spacing={1} sx={{ maxHeight: 280, overflowY: 'auto', mb: 1.5 }}>
        {!f.notes.length && <Typography variant="body2" sx={{ color: 'text.secondary' }}>No notes yet.</Typography>}
        {f.notes.slice().reverse().map((n) => (
          <Paper key={n.id} variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{formatDateTime(n.at)}</Typography>
              <Act title="Delete note" onClick={() => deleteNote(n)}><DeleteIcon fontSize="small" /></Act>
            </Stack>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{n.text}</Typography>
          </Paper>
        ))}
      </Stack>
      <NoteComposer fixId={f.id} />
    </FormDialog>
  );
}

function FixForm({ initial, onClose }) {
  const { db, projectById } = useApp();
  const { save, run, applyRecord } = useActions();
  const [f, setF] = useState(initial);
  const [firstNote, setFirstNote] = useState('');
  const set = (field, value) => setF((x) => ({ ...x, [field]: value }));
  const project = projectById[f.projectId];
  const scenarios = db.scenarios.filter((s) => s.projectId === f.projectId);
  const versions = db.versions.filter((v) => v.projectId === f.projectId);
  const pathStatus = usePathStatus(f.filePaths);

  const changeProject = (pid) => {
    const p = projectById[pid];
    const old = projectById[f.projectId];
    setF((x) => ({
      ...x, projectId: pid, scenarioId: null, versionId: null,
      repoUrl: !x.repoUrl || (old && x.repoUrl === old.repoUrl) ? (p ? p.repoUrl : '') : x.repoUrl,
    }));
  };

  const setPath = (i, value) => setF((x) => ({ ...x, filePaths: x.filePaths.map((p, j) => (j === i ? value : p)) }));

  const addPaths = async (mode) => {
    const res = await run(() => (mode === 'file'
      ? api.chooseFile('Choose changed file', project && project.localPath)
      : api.chooseFolder('Choose changed folder', project && project.localPath)));
    if (res && res.path) setF((x) => ({ ...x, filePaths: [...x.filePaths, res.path] }));
  };

  const fillFromGit = async () => {
    const path = (project && project.localPath) || f.filePaths[0];
    if (!path) return;
    const info = await run(() => api.gitInfo(path));
    if (!info) return;
    if (!info.isRepo) { run(() => Promise.reject(new Error(info.error))); return; }
    setF((x) => ({ ...x, branch: info.branch || x.branch, commitHash: info.commitHash || x.commitHash, repoUrl: x.repoUrl || info.remoteUrl || '' }));
  };

  const setApplied = (val) => setF((x) => ({
    ...x, applied: val, appliedAt: val ? (x.appliedAt || new Date().toISOString()) : '',
    status: val && x.status === 'Open' ? 'Done' : x.status,
  }));

  const submit = async () => {
    if (!f.title.trim() || !f.projectId) return;
    const saved = await save('fixes', { ...f, filePaths: f.filePaths.map((p) => p.trim()).filter(Boolean) });
    if (saved && firstNote.trim()) {
      const withNote = await run(() => api.addNote(saved.id, firstNote.trim()));
      if (withNote) applyRecord('fixes', withNote, 'added note to');
    }
    if (saved) onClose();
  };

  return (
    <FormDialog title={f.id ? 'Edit fix / change' : 'New fix / change'} onClose={onClose}
      actions={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!f.title.trim() || !f.projectId}>Save</Button>
      </>}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={12}>
          <TextField label="Title" required autoFocus fullWidth size="small" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Fix null pointer when cart is empty" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="App" required value={f.projectId} onChange={changeProject} options={db.projects.map((p) => ({ value: p.id, label: p.name }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="For test scenario" value={f.scenarioId} onChange={(v) => set('scenarioId', v)} placeholder="— none —"
            options={scenarios.map((s) => ({ value: s.id, label: `[${s.status}] ${s.title}` }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <SelectField label="Target version" value={f.versionId} onChange={(v) => set('versionId', v)} placeholder="— none —"
            options={versions.map((v) => ({ value: v.id, label: 'v' + v.version + (v.title ? ' – ' + v.title : '') }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <SelectField label="Priority" value={f.priority} onChange={(v) => set('priority', v)} options={PRIORITIES.map((p) => ({ value: p, label: p }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <SelectField label="Status" value={f.status} onChange={(v) => set('status', v)} options={FIX_STATUSES.map((s) => ({ value: s, label: s }))} />
        </Grid>
        <Grid size={12}>
          <TextAreaField label="Description" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="What was wrong and what was changed" />
        </Grid>
        <Grid size={12}>
          <Paper variant="outlined" sx={{ px: 2, py: 1 }}>
            <FormControlLabel
              control={<Switch checked={f.applied} onChange={(e) => setApplied(e.target.checked)} />}
              label={f.applied ? `Applied – ${formatDateTime(f.appliedAt) || 'now'}` : 'Not applied yet'}
            />
          </Paper>
        </Grid>

        <Grid size={12}>
          <SectionTitle sx={{ mt: 0 }}>Local files / folders changed</SectionTitle>
          <Stack spacing={1.5}>
            {f.filePaths.map((p, i) => (
              <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <ExistsIcon info={pathStatus[p]} />
                <PathInput value={p} onChange={(v) => setPath(i, v)} mode="file" start={project && project.localPath} />
                <Act title="Remove" onClick={() => setF((x) => ({ ...x, filePaths: x.filePaths.filter((_, j) => j !== i) }))}><DeleteIcon fontSize="small" /></Act>
              </Stack>
            ))}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <Button size="small" variant="outlined" startIcon={<InsertDriveFileIcon />} onClick={() => addPaths('file')}>Pick file</Button>
            <Button size="small" variant="outlined" startIcon={<FolderOpenIcon />} onClick={() => addPaths('folder')}>Pick folder</Button>
            <Button size="small" startIcon={<KeyboardIcon />} onClick={() => setF((x) => ({ ...x, filePaths: [...x.filePaths, ''] }))}>Type a path</Button>
          </Stack>
        </Grid>

        <Grid size={12}><SectionTitle sx={{ mt: 1, mb: 0 }}>Git</SectionTitle></Grid>
        <Grid size={12}>
          <TextField label="Git repository" fullWidth size="small" value={f.repoUrl} onChange={(e) => set('repoUrl', e.target.value)} placeholder="https://github.com/you/app"
            helperText={project && project.repoUrl && f.repoUrl !== project.repoUrl
              ? <Link component="button" type="button" onClick={() => set('repoUrl', project.repoUrl)}>Use the app&apos;s repo: {project.repoUrl}</Link>
              : ' '} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Branch" fullWidth size="small" value={f.branch} onChange={(e) => set('branch', e.target.value)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField label="Commit hash" fullWidth size="small" value={f.commitHash} onChange={(e) => set('commitHash', e.target.value)} />
        </Grid>
        <Grid size={12}>
          <Button size="small" variant="outlined" startIcon={<GitHubIcon />} onClick={fillFromGit} disabled={!project || !project.localPath}>
            Take branch &amp; latest commit from the app&apos;s Git folder
          </Button>
        </Grid>
        {!f.id && (
          <Grid size={12}>
            <TextAreaField label="First note (optional)" rows={2} value={firstNote} onChange={(e) => setFirstNote(e.target.value)}
              placeholder="Any note about this change. You can add more notes later." />
          </Grid>
        )}
      </Grid>
    </FormDialog>
  );
}
