// Apps & Repos: each application with its local folder, GitHub link and extra paths/links.
import React, { memo, useCallback, useMemo, useState } from 'react';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Avatar from '@mui/material/Avatar';
import Link from '@mui/material/Link';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import GitHubIcon from '@mui/icons-material/GitHub';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckIcon from '@mui/icons-material/Check';
import { api } from '../api.js';
import {
  useApp, useActions, FormDialog, PathInput, PathLine, UrlLine, EmptyState, Act, usePathStatus, SelectField, SectionTitle,
  DirectoryPage, FilterSearch, RadioFilter, CheckFilter, usePaged,
} from '../components/ui.jsx';
import { APP_COLORS, latestVersion, normalizeRepoUrl, matches, timeAgo, branchUrl } from '../utils.js';

const blankProject = (color = APP_COLORS[0]) => ({
  name: '', description: '', localPath: '', repoUrl: '', defaultBranch: 'main', techStack: '', color, links: [],
});

export default function Projects({ opts }) {
  const { db, projectFilter } = useApp();
  const { remove } = useActions();
  const [editing, setEditing] = useState(opts && opts.create ? blankProject() : null);
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [stacks, setStacks] = useState([]);
  const [sort, setSort] = useState('name');

  const allPaths = [];
  db.projects.forEach((p) => {
    if (p.localPath) allPaths.push(p.localPath);
    (p.links || []).forEach((l) => l.type === 'path' && l.value && allPaths.push(l.value));
  });
  const pathStatus = usePathStatus(allPaths);
  const latestByApp = useMemo(() => Object.fromEntries(db.projects.map((p) => [p.id, latestVersion(db.versions, p.id)])), [db.projects, db.versions]);
  const onEdit = useCallback((p) => setEditing(JSON.parse(JSON.stringify(p))), []);
  const onDelete = useCallback((p) => remove('projects', p, `${p.name}" and all of its versions, scenarios and fixes`), [remove]);
  const techs = Array.from(new Set(db.projects.flatMap((p) => (p.techStack || '').split(',').map((t) => t.trim()).filter(Boolean)))).sort();

  const list = db.projects
    .filter((p) => !projectFilter || p.id === projectFilter)
    .filter((p) => matches(p, query, ['name', 'description', 'localPath', 'repoUrl', 'techStack']))
    .filter((p) => {
      if (folder === 'all') return true;
      const info = pathStatus[p.localPath];
      const ok = !!(p.localPath && info && info.exists);
      return folder === 'found' ? ok : !ok;
    })
    .filter((p) => !stacks.length || stacks.some((t) => (p.techStack || '').toLowerCase().split(',').map((x) => x.trim()).includes(t.toLowerCase())))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : (b.updatedAt || '').localeCompare(a.updatedAt || '')));
  const { items, pagination } = usePaged(list);

  const newApp = () => setEditing(blankProject(APP_COLORS[db.projects.length % APP_COLORS.length]));
  const clear = () => { setQuery(''); setFolder('all'); setStacks([]); };

  return (
    <DirectoryPage
      title="Apps & Repos"
      subtitle="Local folders, GitHub repositories and other important paths for each application."
      sort={sort} onSortChange={setSort}
      sortOptions={[{ value: 'name', label: 'Name' }, { value: 'updated', label: 'Latest' }]}
      filters={<>
        <FilterSearch value={query} onChange={setQuery} label="Search apps" />
        <Button variant="contained" fullWidth onClick={newApp}>Add app</Button>
        <RadioFilter label="Local folder" value={folder} onChange={setFolder}
          options={[{ value: 'all', label: 'All' }, { value: 'found', label: 'Found on this PC' }, { value: 'missing', label: 'Missing' }]} />
        {techs.length > 0 && <CheckFilter label="Tech stack" values={stacks} onChange={setStacks} options={techs.map((t) => ({ value: t, label: t }))} />}
        <Link component="button" type="button" onClick={clear} sx={{ alignSelf: 'flex-start' }}>Clear filters</Link>
      </>}
    >
      {!db.projects.length && (
        <EmptyState title="No apps yet" text="Add the applications that make up your system."
          action={<Button variant="contained" onClick={newApp}>Add app</Button>} />
      )}
      {!!db.projects.length && !list.length && <EmptyState title="No apps match the filters" />}
      <Stack spacing={2}>
        {items.map((p) => (
          <ProjectCard key={p.id} p={p} latest={latestByApp[p.id]} pathStatus={pathStatus} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </Stack>
      {pagination}
      {editing && <ProjectForm initial={editing} onClose={() => setEditing(null)} />}
    </DirectoryPage>
  );
}

/** One app card. Memoised: redrawn only when this app, its latest version or the path check results change. */
const ProjectCard = memo(function ProjectCard({ p, latest, pathStatus, onEdit, onDelete }) {
  const { run, save } = useActions();
  const [git, setGit] = useState(null);
  const v = latest;

  const loadGit = async () => {
    const info = await run(() => api.gitInfo(p.localPath));
    if (info) setGit(info);
  };

  return (
    <Card>
      <CardHeader
        avatar={<Avatar sx={{ bgcolor: p.color }}>{(p.name || '?').charAt(0).toUpperCase()}</Avatar>}
        title={p.name}
        subheader={p.description}
        slotProps={{ title: { variant: 'body1' } }}
        action={(
          <Stack direction="row">
            <Act title="Edit" onClick={() => onEdit(p)}><EditIcon fontSize="small" /></Act>
            <Act title="Delete" onClick={() => onDelete(p)}><DeleteIcon fontSize="small" /></Act>
          </Stack>
        )}
        sx={{ pb: 1 }}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
          {p.techStack && p.techStack.split(',').map((t) => t.trim()).filter(Boolean).map((t) => <Chip key={t} label={t} size="small" />)}
          {v && <Chip label={`v${v.version} · ${v.status}`} size="small" color="primary" variant="outlined" />}
        </Stack>

        {p.localPath ? <PathLine label="Local" path={p.localPath} info={pathStatus[p.localPath]} />
          : <Typography variant="body2" sx={{ color: 'text.secondary' }}>No local folder set.</Typography>}
        {p.repoUrl && <UrlLine label="Repo" url={p.repoUrl} />}
        {p.repoUrl && p.defaultBranch && <UrlLine label="Branch" url={branchUrl(p.repoUrl, p.defaultBranch) || p.defaultBranch} />}
        {(p.links || []).map((l, i) => (l.type === 'path'
          ? <PathLine key={i} label={l.label || 'Path'} path={l.value} info={pathStatus[l.value]} root={p.localPath} />
          : <UrlLine key={i} label={l.label || 'Link'} url={l.value} />))}
      </CardContent>

      {p.localPath && (
        <>
          <Divider />
          <CardActions sx={{ px: 2, display: 'block' }}>
            {!git && <Button size="small" startIcon={<GitHubIcon />} onClick={loadGit}>Show Git status</Button>}
            {git && !git.isRepo && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Git: {git.error}</Typography>}
            {git && git.isRepo && (
              <Box sx={{ fontSize: 14, lineHeight: 1.8 }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <span><b>Branch:</b> {git.branch}{git.latestTag && <> · <b>Tag:</b> {git.latestTag}</>}</span>
                  <Act title="Refresh" onClick={loadGit}><RefreshIcon fontSize="small" /></Act>
                </Stack>
                {git.shortHash && (
                  <div><b>Last commit:</b> <code>{git.shortHash}</code> {git.message}{' '}
                    <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>({git.author}, {timeAgo(git.date)})</Typography>
                  </div>
                )}
                <div>
                  <b>Uncommitted changes:</b>{' '}
                  {git.changedFiles
                    ? <Chip size="small" color="warning" label={`${git.changedFiles} file${git.changedFiles > 1 ? 's' : ''}`} />
                    : 'none'}
                </div>
                {git.remoteUrl && normalizeRepoUrl(git.remoteUrl) !== normalizeRepoUrl(p.repoUrl) && (
                  <Alert severity="warning" sx={{ mt: 1 }}
                    action={(
                      <Button color="inherit" size="small" onClick={() => save('projects', { ...p, repoUrl: normalizeRepoUrl(git.remoteUrl) }, 'Repo link updated')}>
                        Use it
                      </Button>
                    )}>
                    Git remote is <code>{git.remoteUrl}</code>, which differs from the saved repo link.
                  </Alert>
                )}
              </Box>
            )}
          </CardActions>
        </>
      )}
    </Card>
  );
});

function ProjectForm({ initial, onClose }) {
  const { save, run } = useActions();
  const [p, setP] = useState(initial);
  const set = (field, value) => setP((x) => ({ ...x, [field]: value }));
  const setLink = (i, field, value) => setP((x) => ({ ...x, links: x.links.map((l, j) => (j === i ? { ...l, [field]: value } : l)) }));
  const addLink = (type) => setP((x) => ({ ...x, links: [...x.links, { label: '', value: '', type }] }));

  const detectGit = async () => {
    if (!p.localPath) return;
    const info = await run(() => api.gitInfo(p.localPath));
    if (!info) return;
    if (!info.isRepo) { run(() => Promise.reject(new Error(info.error))); return; }
    setP((x) => ({ ...x, repoUrl: info.remoteUrl ? normalizeRepoUrl(info.remoteUrl) : x.repoUrl, defaultBranch: info.branch || x.defaultBranch }));
  };

  const submit = async () => {
    if (!p.name.trim()) return;
    const res = await save('projects', { ...p, links: p.links.filter((l) => l.value.trim()) });
    if (res) onClose();
  };

  return (
    <FormDialog title={p.id ? `Edit ${initial.name}` : 'Add app'} onClose={onClose}
      actions={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!p.name.trim()}>Save</Button>
      </>}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={{ xs: 12, sm: 7 }}>
          <TextField label="App name" required fullWidth size="small" autoFocus value={p.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Customer Portal" />
        </Grid>
        <Grid size={{ xs: 12, sm: 5 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', height: '100%' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', mr: 1 }}>Colour</Typography>
            {APP_COLORS.map((c) => (
              <Tooltip key={c} title={c}>
                <IconButton size="small" onClick={() => set('color', c)} sx={{ bgcolor: c, width: 24, height: 24, color: '#fff', '&:hover': { bgcolor: c, opacity: 0.85 } }}>
                  {p.color === c ? <CheckIcon sx={{ fontSize: 16 }} /> : null}
                </IconButton>
              </Tooltip>
            ))}
          </Stack>
        </Grid>
        <Grid size={12}>
          <TextField label="Description" fullWidth size="small" value={p.description} onChange={(e) => set('description', e.target.value)} placeholder="What this app does in the overall system" />
        </Grid>
        <Grid size={12}>
          <TextField label="Tech stack" helperText="Comma separated, e.g. React, Spring Boot, MySQL" fullWidth size="small" value={p.techStack} onChange={(e) => set('techStack', e.target.value)} />
        </Grid>
        <Grid size={12}>
          <PathInput label="Local project folder" value={p.localPath} onChange={(v) => set('localPath', v)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField label="GitHub repository URL" fullWidth size="small" value={p.repoUrl} onChange={(e) => set('repoUrl', e.target.value)} placeholder="https://github.com/you/your-app" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField label="Default branch" fullWidth size="small" value={p.defaultBranch} onChange={(e) => set('defaultBranch', e.target.value)} />
        </Grid>
        <Grid size={12}>
          <Button size="small" variant="outlined" startIcon={<GitHubIcon />} onClick={detectGit} disabled={!p.localPath}>
            Detect repo URL &amp; branch from local Git folder
          </Button>
        </Grid>

        <Grid size={12}>
          <SectionTitle sx={{ mt: 1 }}>Other links &amp; paths</SectionTitle>
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1.5 }}>
            Config files, env folders, deployment URLs, API docs, Jira board…
          </Typography>
          <Stack spacing={1.5}>
            {p.links.map((l, i) => (
              <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <TextField size="small" label="Label" value={l.label} onChange={(e) => setLink(i, 'label', e.target.value)} sx={{ width: 170, flexShrink: 0 }} />
                <SelectField size="small" label="Type" fullWidth={false} value={l.type} onChange={(v) => setLink(i, 'type', v || 'url')}
                  options={[{ value: 'url', label: 'Link' }, { value: 'path', label: 'Path' }]} sx={{ width: 100, flexShrink: 0 }} />
                {l.type === 'path'
                  ? <PathInput label="Path" value={l.value} onChange={(v) => setLink(i, 'value', v)} start={p.localPath} />
                  : <TextField size="small" fullWidth label="URL" value={l.value} onChange={(e) => setLink(i, 'value', e.target.value)} placeholder="https://…" />}
                <Act title="Remove" color="error" onClick={() => setP((x) => ({ ...x, links: x.links.filter((_, j) => j !== i) }))}><DeleteIcon fontSize="small" /></Act>
              </Stack>
            ))}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <Button size="small" startIcon={<AddIcon />} onClick={() => addLink('path')}>Add path</Button>
            <Button size="small" startIcon={<AddIcon />} onClick={() => addLink('url')}>Add link</Button>
          </Stack>
        </Grid>
      </Grid>
    </FormDialog>
  );
}
