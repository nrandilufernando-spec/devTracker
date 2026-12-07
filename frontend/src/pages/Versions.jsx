// Versions: simple release management per app (semantic version numbers, status, git tag/commit, changelog).
import React, { memo, useCallback, useMemo, useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import CardHeader from '@mui/material/CardHeader';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import Collapse from '@mui/material/Collapse';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import InputAdornment from '@mui/material/InputAdornment';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import GitHubIcon from '@mui/icons-material/GitHub';
import AddIcon from '@mui/icons-material/Add';
import { api } from '../api.js';
import {
  useApp, useActions, TextAreaField, PageHeader, FormDialog, StatusChip, EmptyState, Act, SelectField, UrlActions, SectionTitle, TextBlock,
  DirectoryPage, FilterSearch, FilterApp, RadioFilter, usePaged,
} from '../components/ui.jsx';
import { VERSION_STATUSES, latestVersion, bumpVersion, compareVersions, formatDate, today, commitUrl, matches } from '../utils.js';

export default function Versions() {
  const { db, projectFilter, projectById } = useApp();
  const { save, remove } = useActions();
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('version');

  const inApp = useMemo(() => db.versions.filter((v) => !projectFilter || v.projectId === projectFilter), [db.versions, projectFilter]);
  const list = useMemo(() => inApp
    .filter((v) => status === 'all' || v.status === status)
    .filter((v) => matches(v, query, ['version', 'title', 'notes', 'gitTag', 'commitHash']))
    .sort((a, b) => {
      if (sort === 'date') return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      if (sort === 'updated') return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      const byApp = ((projectById[a.projectId] || {}).name || '').localeCompare((projectById[b.projectId] || {}).name || '');
      return byApp || compareVersions(b.version, a.version);
    }), [inApp, status, query, sort, projectById]);
  const { items, pagination } = usePaged(list);

  // "3/5 passed" and "2/4 applied" per version, worked out once per data change
  const stats = useMemo(() => {
    const m = {};
    db.scenarios.forEach((s) => {
      if (!s.versionId) return;
      const x = m[s.versionId] || (m[s.versionId] = { sc: 0, ok: 0, fx: 0, ap: 0 });
      x.sc += 1; if (s.status === 'Passed') x.ok += 1;
    });
    db.fixes.forEach((f) => {
      if (!f.versionId) return;
      const x = m[f.versionId] || (m[f.versionId] = { sc: 0, ok: 0, fx: 0, ap: 0 });
      x.fx += 1; if (f.applied) x.ap += 1;
    });
    return m;
  }, [db.scenarios, db.fixes]);

  const newVersion = (projectId, part = 'patch') => {
    const latest = latestVersion(db.versions, projectId);
    setEditing({
      projectId, version: latest ? bumpVersion(latest.version, part) : '0.1.0', title: '', status: 'Planned',
      releaseDate: '', gitTag: '', branch: (projectById[projectId] || {}).defaultBranch || '', commitHash: '', notes: '',
    });
  };
  const startNew = () => newVersion(projectFilter || (db.projects[0] && db.projects[0].id));
  const clear = () => { setQuery(''); setStatus('all'); };

  const onToggleOpen = useCallback((id) => setOpen((o) => (o === id ? null : id)), []);
  const onRelease = useCallback((v) => save('versions', { ...v, status: 'Released', releaseDate: v.releaseDate || today() }, `v${v.version} released`), [save]);
  const onEdit = useCallback((v) => setEditing({ ...v }), []);
  const onDelete = useCallback((v) => remove('versions', v, `v${v.version}`), [remove]);

  if (!db.projects.length) {
    return <><PageHeader title="Versions" /><EmptyState title="Add an app first" text="Versions belong to an app." /></>;
  }

  return (
    <DirectoryPage
      title="Versions"
      subtitle="Releases of each app. New versions get the next number automatically."
      sort={sort} onSortChange={setSort}
      sortOptions={[{ value: 'version', label: 'Version' }, { value: 'date', label: 'Release date' }, { value: 'updated', label: 'Latest' }]}
      filters={<>
        <FilterSearch value={query} onChange={setQuery} label="Search versions" />
        <FilterApp />
        <Button variant="contained" fullWidth onClick={startNew}>New version</Button>
        <RadioFilter label="Status" value={status} onChange={setStatus}
          options={[{ value: 'all', label: `All (${inApp.length})` }, ...VERSION_STATUSES.map((s) => ({ value: s, label: `${s} (${inApp.filter((v) => v.status === s).length})` }))]} />
        <Link component="button" type="button" onClick={clear} sx={{ alignSelf: 'flex-start' }}>Clear filters</Link>
      </>}
    >
      {!list.length && <EmptyState title={inApp.length ? 'No versions match the filters' : 'No versions yet'} text={inApp.length ? undefined : 'Click "New version" to add the first one.'} />}
      <Stack spacing={2}>
        {items.map((v) => (
          <VersionCard key={v.id} v={v} project={projectById[v.projectId]} stat={stats[v.id]} isOpen={open === v.id}
            onToggleOpen={onToggleOpen} onRelease={onRelease} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </Stack>
      {pagination}
      {editing && <VersionForm initial={editing} onClose={() => setEditing(null)} />}
    </DirectoryPage>
  );
}

/** One version card. Memoised: redrawn only when this version, its numbers or its open/closed state change. */
const VersionCard = memo(function VersionCard({ v, project, stat, isOpen, onToggleOpen, onRelease, onEdit, onDelete }) {
  return (
    <Card>
      <CardHeader
        avatar={<Avatar><LocalOfferIcon fontSize="small" /></Avatar>}
        title={`v${v.version}${v.title ? ' – ' + v.title : ''}`}
        subheader={`${project ? project.name : ''}${v.releaseDate ? ' · released ' + formatDate(v.releaseDate) : ''}`}
        action={<Box sx={{ pt: 1, pr: 1 }}><StatusChip status={v.status} /></Box>}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Fact label="Git">{v.gitTag || v.commitHash ? <>{v.gitTag}{v.gitTag && v.commitHash ? ' · ' : ''}{v.commitHash && <code>{v.commitHash.slice(0, 7)}</code>}</> : '—'}</Fact>
          <Fact label="Branch">{v.branch || '—'}</Fact>
          <Fact label="Tests">{stat && stat.sc ? `${stat.ok}/${stat.sc} passed` : '—'}</Fact>
          <Fact label="Fixes">{stat && stat.fx ? `${stat.ap}/${stat.fx} applied` : '—'}</Fact>
        </Stack>
      </CardContent>
      <CardActions>
        <Button size="small" onClick={() => onToggleOpen(v.id)} endIcon={isOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}>
          {isOpen ? 'Hide details' : 'Details'}
        </Button>
        {v.status !== 'Released' && <Button size="small" onClick={() => onRelease(v)}>Mark released</Button>}
        <Box sx={{ flex: 1 }} />
        <Act title="Edit" onClick={() => onEdit(v)}><EditIcon fontSize="small" /></Act>
        <Act title="Delete" onClick={() => onDelete(v)}><DeleteIcon fontSize="small" /></Act>
      </CardActions>
      {isOpen && (
        <>
          <Divider />
          <CardContent><VersionDetailLoader v={v} project={project} /></CardContent>
        </>
      )}
    </Card>
  );
});

/** Details are looked up only for the one open card. */
function VersionDetailLoader({ v, project }) {
  const { db } = useApp();
  const fixes = db.fixes.filter((f) => f.versionId === v.id);
  const scenarios = db.scenarios.filter((s) => s.versionId === v.id);
  return <VersionDetail v={v} project={project} fixes={fixes} scenarios={scenarios} />;
}

function Fact({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>{label}</Typography>
      <Typography variant="body2" component="div">{children}</Typography>
    </Box>
  );
}

function VersionDetail({ v, project, fixes, scenarios }) {
  const link = commitUrl(project && project.repoUrl, v.commitHash);
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }}>
        <SectionTitle sx={{ mt: 0 }}>Release notes</SectionTitle>
        <TextBlock text={v.notes} />
        {v.branch && <Typography variant="body2" sx={{ mt: 1 }}><b>Branch:</b> {v.branch}</Typography>}
        {link && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.5 }}>
            <Typography variant="body2"><b>Commit:</b> <code>{v.commitHash}</code></Typography>
            <UrlActions url={link} />
          </Stack>
        )}
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <SectionTitle sx={{ mt: 0 }}>Fixes in this version</SectionTitle>
        {!fixes.length && <Typography variant="body2" sx={{ color: 'text.secondary' }}>No fixes linked. Link fixes from the Fixes page.</Typography>}
        <List dense disablePadding>
          {fixes.map((f) => (
            <ListItem key={f.id} disableGutters>
              <StatusChip status={f.applied ? 'Applied' : 'Not applied'} />
              <ListItemText primary={f.title} sx={{ ml: 1.5 }} />
            </ListItem>
          ))}
        </List>
        <SectionTitle>Scenarios tested</SectionTitle>
        {!scenarios.length && <Typography variant="body2" sx={{ color: 'text.secondary' }}>No scenarios linked.</Typography>}
        <List dense disablePadding>
          {scenarios.map((s) => (
            <ListItem key={s.id} disableGutters>
              <StatusChip status={s.status} />
              <ListItemText primary={s.title} sx={{ ml: 1.5 }} />
            </ListItem>
          ))}
        </List>
      </Grid>
    </Grid>
  );
}

function VersionForm({ initial, onClose }) {
  const { db, projectById } = useApp();
  const { save, run, confirm } = useActions();
  const [v, setV] = useState(initial);
  const set = (field, value) => setV((x) => ({ ...x, [field]: value }));
  const project = projectById[v.projectId];
  const fixes = db.fixes.filter((f) => f.versionId && f.versionId === v.id);

  const fillFromGit = async () => {
    if (!project || !project.localPath) return;
    const info = await run(() => api.gitInfo(project.localPath));
    if (!info) return;
    if (!info.isRepo) { run(() => Promise.reject(new Error(info.error))); return; }
    setV((x) => ({ ...x, branch: info.branch || x.branch, commitHash: info.commitHash || x.commitHash, gitTag: x.gitTag || info.latestTag || '' }));
  };

  const generateNotes = () => {
    const lines = fixes.map((f) => `- ${f.title}${f.applied ? '' : ' (not applied yet)'}`).join('\n');
    set('notes', (v.notes ? v.notes.trim() + '\n\n' : '') + 'Fixes / changes:\n' + lines);
  };

  const setStatus = (s) => setV((x) => ({ ...x, status: s, releaseDate: s === 'Released' && !x.releaseDate ? today() : x.releaseDate }));

  const submit = async () => {
    if (!v.projectId || !v.version.trim()) return;
    const clean = v.version.trim().replace(/^v/i, '');
    const duplicate = db.versions.find((o) => o.projectId === v.projectId && o.version === clean && o.id !== v.id);
    if (duplicate && !(await confirm(`v${clean} already exists for this app. Save anyway?`))) return;
    const res = await save('versions', { ...v, version: clean });
    if (res) onClose();
  };

  return (
    <FormDialog title={v.id ? `Edit v${initial.version}` : 'New version'} onClose={onClose}
      actions={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!v.projectId || !v.version.trim()}>Save</Button>
      </>}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="App" required value={v.projectId} onChange={(x) => set('projectId', x)} options={db.projects.map((p) => ({ value: p.id, label: p.name }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Version number" required fullWidth size="small" value={v.version} onChange={(e) => set('version', e.target.value)}
            helperText="major.minor.patch"
            slotProps={{
              input: {
                startAdornment: <InputAdornment position="start">v</InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    <Button size="small" onClick={() => set('version', bumpVersion(v.version, 'patch'))}>+patch</Button>
                    <Button size="small" onClick={() => set('version', bumpVersion(v.version, 'minor'))}>+minor</Button>
                  </InputAdornment>
                ),
              },
            }} />
        </Grid>
        <Grid size={12}>
          <TextField label="Title" fullWidth size="small" value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Login improvements" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <SelectField label="Status" value={v.status} onChange={setStatus} options={VERSION_STATUSES.map((s) => ({ value: s, label: s }))} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Release date" fullWidth size="small" value={v.releaseDate} onChange={(e) => set('releaseDate', e.target.value)} placeholder={today()} helperText="YYYY-MM-DD" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Git tag" fullWidth size="small" value={v.gitTag} onChange={(e) => set('gitTag', e.target.value)} placeholder="v1.2.0" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Branch" fullWidth size="small" value={v.branch} onChange={(e) => set('branch', e.target.value)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Commit hash" fullWidth size="small" value={v.commitHash} onChange={(e) => set('commitHash', e.target.value)} />
        </Grid>
        <Grid size={12}>
          <Button size="small" variant="outlined" startIcon={<GitHubIcon />} onClick={fillFromGit} disabled={!project || !project.localPath}>
            Fill branch, commit &amp; tag from the app&apos;s Git folder
          </Button>
        </Grid>
        <Grid size={12}>
          <TextAreaField label="Release notes / changelog" rows={6} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
          {v.id && fixes.length > 0 && (
            <Box sx={{ mt: 1 }}><Button size="small" onClick={generateNotes}>Add list of {fixes.length} linked fixes</Button></Box>
          )}
        </Grid>
      </Grid>
    </FormDialog>
  );
}
