// Data & Settings: where the JSON file lives, backups, export / import, theme, shortcuts.
import React, { useEffect, useState } from 'react';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Paper from '@mui/material/Paper';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import BackupIcon from '@mui/icons-material/Backup';
import RestoreIcon from '@mui/icons-material/Restore';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import { api } from '../api.js';
import { useApp, PageHeader, Act } from '../components/ui.jsx';

const SHORTCUTS = [
  ['Ctrl + / Ctrl − / Ctrl 0', 'zoom in / out / reset'],
  ['F5', 'reload the window'],
  ['Esc', 'close a dialog'],
  ['Ctrl + Enter', 'add a note to a fix'],
];

export default function Settings() {
  const { run, reload, toast, confirm, mode, setMode, db } = useApp();
  const [info, setInfo] = useState(null);

  const loadInfo = async () => {
    const i = await run(() => api.info());
    if (i) setInfo(i);
  };
  useEffect(() => { loadInfo(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const backup = async () => {
    if (await run(() => api.backup(), 'Backup created')) loadInfo();
  };

  const restore = async (name) => {
    if (!(await confirm(`Restore ${name}?\n\nYour current data is backed up first, then replaced.`, { title: 'Restore backup', confirmText: 'Restore' }))) return;
    if (await run(() => api.restore(name), 'Backup restored', { refresh: true })) loadInfo();
  };

  const exportData = async () => {
    const res = await run(() => api.exportData());
    if (res && res.path) toast('Exported to ' + res.path);
  };

  const importData = async () => {
    if (!(await confirm('Importing replaces ALL current data with the chosen file. A backup is made first. Continue?', { title: 'Import data', confirmText: 'Choose file', danger: true }))) return;
    const res = await run(() => api.importData());
    if (res && res.path) {
      await reload();
      loadInfo();
      toast('Imported ' + res.path);
    }
  };

  const titleProps = { title: { variant: 'body1' } };

  return (
    <>
      <PageHeader title="Data & Settings" subtitle="Everything is stored in one JSON file on this computer." />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Database file" slotProps={titleProps} />
            <CardContent sx={{ pt: 0 }}>
              {info && (
                <>
                  <Paper variant="outlined" sx={{ display: 'flex', alignItems: 'center', pl: 1.5 }}>
                    <Box sx={{ flex: 1, fontFamily: 'Consolas, monospace', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{info.dbFile}</Box>
                    <Act title="Open data folder" onClick={() => run(() => api.openDataFolder())}><FolderOpenIcon fontSize="small" /></Act>
                    <Act title="Copy path" onClick={() => run(() => api.copy(info.dbFile), 'Path copied')}><ContentCopyIcon fontSize="small" /></Act>
                  </Paper>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }}>
                    {db.projects.length} apps · {db.versions.length} versions · {db.scenarios.length} scenarios · {db.fixes.length} fixes
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
                    Tip: to keep the data somewhere else (e.g. a OneDrive folder) start the app with{' '}
                    <code>-Ddevtracker.data=&quot;D:\MyFolder&quot;</code>.
                  </Typography>
                </>
              )}
              <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                <Button variant="outlined" startIcon={<FileDownloadIcon />} onClick={exportData}>Export to file</Button>
                <Button variant="outlined" startIcon={<FileUploadIcon />} onClick={importData}>Import from file</Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Appearance" slotProps={titleProps} />
            <CardContent sx={{ pt: 0 }}>
              <ToggleButtonGroup exclusive size="small" value={mode} onChange={(e, v) => v && setMode(v)}>
                <ToggleButton value="light"><LightModeIcon fontSize="small" sx={{ mr: 1 }} />Light</ToggleButton>
                <ToggleButton value="dark"><DarkModeIcon fontSize="small" sx={{ mr: 1 }} />Dark</ToggleButton>
              </ToggleButtonGroup>
              <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>Keyboard</Typography>
              <Table size="small">
                <TableBody>
                  {SHORTCUTS.map(([k, d]) => (
                    <TableRow key={k}>
                      <TableCell sx={{ pl: 0, width: 190 }}><code>{k}</code></TableCell>
                      <TableCell>{d}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {info && (
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 2 }}>
                  DevTracker {info.appVersion} · Java {info.javaVersion} · {info.os}
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardHeader
          title="Backups"
          subheader="Made automatically when the app starts and every 10 minutes while you edit. The newest 40 are kept."
          slotProps={titleProps}
          action={<Button variant="contained" startIcon={<BackupIcon />} onClick={backup}>Back up now</Button>}
        />
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>File</TableCell><TableCell>Size</TableCell><TableCell align="right" /></TableRow>
          </TableHead>
          <TableBody>
            {info && info.backups.map((b) => (
              <TableRow key={b.name} hover>
                <TableCell><code>{b.name}</code></TableCell>
                <TableCell>{(b.size / 1024).toFixed(1)} KB</TableCell>
                <TableCell align="right"><Button size="small" startIcon={<RestoreIcon />} onClick={() => restore(b.name)}>Restore</Button></TableCell>
              </TableRow>
            ))}
            {info && !info.backups.length && <TableRow><TableCell colSpan={3}>No backups yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
