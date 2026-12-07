// Overview: numbers, health of each app, things that need attention, recent activity.
import React from 'react';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActionArea from '@mui/material/CardActionArea';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import CodeIcon from '@mui/icons-material/Code';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { api } from '../api.js';
import { useApp, PageHeader, StatusChip, AppTag, EmptyState, Act } from '../components/ui.jsx';
import { latestVersion, timeAgo } from '../utils.js';

export function singular(collection) {
  return { projects: 'app', versions: 'version', scenarios: 'scenario', fixes: 'fix' }[collection] || '';
}

function Stat({ label, value, sub, color, onClick }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardActionArea onClick={onClick} sx={{ height: '100%', p: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
        <Typography variant="h4" sx={{ color: color ? `${color}.main` : 'text.primary', my: 0.5 }}>{value}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{sub || ' '}</Typography>
      </CardActionArea>
    </Card>
  );
}

export default function Dashboard() {
  const { db, projectFilter, projectById, go, run } = useApp();
  const inScope = (x) => !projectFilter || x.projectId === projectFilter;

  const projects = db.projects.filter((p) => !projectFilter || p.id === projectFilter);
  const scenarios = db.scenarios.filter(inScope);
  const fixes = db.fixes.filter(inScope);
  const passed = scenarios.filter((s) => s.status === 'Passed').length;
  const failed = scenarios.filter((s) => s.status === 'Failed');
  const blocked = scenarios.filter((s) => s.status === 'Blocked').length;
  const openFixes = fixes.filter((f) => f.status === 'Open' || f.status === 'In Progress').length;
  const notApplied = fixes.filter((f) => !f.applied && f.status !== "Won't Fix");

  if (!db.projects.length) {
    return (
      <>
        <PageHeader title="Welcome to DevTracker" subtitle="Keep your apps, repos, versions, test scenarios and fixes in one place." />
        <EmptyState
          title="Start by adding your apps"
          text="Add each of your applications with its local folder and GitHub repository. Then add versions, test scenarios and fixes."
          action={<Button variant="contained" onClick={() => go('projects', { create: true })}>Add first app</Button>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" subtitle={projectFilter ? 'Filtered to one app' : `${db.projects.length} apps tracked`} />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, md: 4, lg: 2.4 }}><Stat label="Apps" value={projects.length} onClick={() => go('projects')} /></Grid>
        <Grid size={{ xs: 6, md: 4, lg: 2.4 }}><Stat label="Test scenarios" value={scenarios.length} sub={`${passed} passed · ${blocked} blocked`} onClick={() => go('scenarios')} /></Grid>
        <Grid size={{ xs: 6, md: 4, lg: 2.4 }}><Stat label="Failing tests" value={failed.length} color={failed.length ? 'error' : 'success'} onClick={() => go('scenarios', { status: 'Failed' })} /></Grid>
        <Grid size={{ xs: 6, md: 6, lg: 2.4 }}><Stat label="Open fixes" value={openFixes} color={openFixes ? 'info' : undefined} onClick={() => go('fixes', { status: 'open' })} /></Grid>
        <Grid size={{ xs: 12, md: 6, lg: 2.4 }}><Stat label="Not applied yet" value={notApplied.length} color={notApplied.length ? 'warning' : 'success'} onClick={() => go('fixes', { applied: 'no' })} /></Grid>
      </Grid>

      <Typography variant="h6" sx={{ mb: 2 }}>Apps</Typography>
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {projects.map((p) => {
          const v = latestVersion(db.versions, p.id);
          const sc = db.scenarios.filter((s) => s.projectId === p.id);
          const ok = sc.filter((s) => s.status === 'Passed').length;
          const pct = sc.length ? Math.round((ok / sc.length) * 100) : 0;
          const pending = db.fixes.filter((f) => f.projectId === p.id && !f.applied && f.status !== "Won't Fix").length;
          return (
            <Grid key={p.id} size={{ xs: 12, md: 6, lg: 4 }}>
              <Card sx={{ height: '100%' }}>
                <CardHeader
                  avatar={<Avatar sx={{ bgcolor: p.color }}>{(p.name || '?').charAt(0).toUpperCase()}</Avatar>}
                  title={p.name}
                  subheader={p.techStack || p.description || 'No description'}
                  slotProps={{ title: { variant: 'body1' }, subheader: { variant: 'body2', noWrap: true } }}
                  sx={{ pb: 0, '& .MuiCardHeader-content': { minWidth: 0 } }}
                  action={(
                    <Stack direction="row">
                      {p.localPath && <Act title="Open folder" onClick={() => run(() => api.openFolder(p.localPath))}><FolderOpenIcon fontSize="small" /></Act>}
                      {p.localPath && <Act title="Open in VS Code" onClick={() => run(() => api.openVsCode(p.localPath))}><CodeIcon fontSize="small" /></Act>}
                      {p.repoUrl && <Act title="Open repository" onClick={() => run(() => api.openUrl(p.repoUrl))}><OpenInNewIcon fontSize="small" /></Act>}
                    </Stack>
                  )}
                />
                <CardContent>
                  <Row label="Latest version">{v ? <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><b>v{v.version}</b><StatusChip status={v.status} /></Stack> : '—'}</Row>
                  <Row label="Tests passing"><b>{sc.length ? `${ok}/${sc.length}` : 'none yet'}</b></Row>
                  <LinearProgress variant="determinate" value={pct} color="success" sx={{ height: 6, borderRadius: 3, my: 1 }} />
                  <Row label="Fixes waiting to apply"><Typography sx={{ color: pending ? 'warning.main' : 'text.primary' }}>{pending}</Typography></Row>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Needs attention" slotProps={{ title: { variant: 'body1' } }} />
            <Divider />
            {!failed.length && !notApplied.length && (
              <CardContent><Typography variant="body2" sx={{ color: 'text.secondary' }}>Nothing waiting. All tests pass and all fixes are applied.</Typography></CardContent>
            )}
            <List dense>
              {failed.slice(0, 8).map((s) => (
                <ListItemButton key={s.id} onClick={() => go('scenarios', { openId: s.id })}>
                  <StatusChip status="Failed" />
                  <ListItemText primary={s.title} sx={{ mx: 1.5 }} />
                  <AppTag project={projectById[s.projectId]} />
                </ListItemButton>
              ))}
              {notApplied.slice(0, 8).map((f) => (
                <ListItemButton key={f.id} onClick={() => go('fixes', { openId: f.id })}>
                  <StatusChip status="Not applied" />
                  <ListItemText primary={f.title} sx={{ mx: 1.5 }} />
                  <AppTag project={projectById[f.projectId]} />
                </ListItemButton>
              ))}
            </List>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader
              title="Recent activity"
              slotProps={{ title: { variant: 'body1' } }}
              action={<Button size="small" onClick={() => go('activity')}>See all</Button>}
            />
            <Divider />
            <List dense>
              {db.activity.slice(0, 10).map((a, i) => (
                <ListItem key={i} secondaryAction={<Typography variant="caption" sx={{ color: 'text.secondary' }}>{timeAgo(a.at)}</Typography>}>
                  <ListItemText primary={<><b>{a.action}</b> {singular(a.collection)} “{a.title}”</>} sx={{ pr: 8 }} />
                </ListItem>
              ))}
              {!db.activity.length && <ListItem><ListItemText secondary="No activity yet." /></ListItem>}
            </List>
          </Card>
        </Grid>
      </Grid>
    </>
  );
}

function Row({ label, children }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
      <Box sx={{ fontSize: 14 }}>{children}</Box>
    </Box>
  );
}
