// Shared MUI building blocks: page header, status chips, path/link rows, form helpers.
import React, { createContext, useContext, useEffect, useState } from 'react';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Checkbox from '@mui/material/Checkbox';
import FormGroup from '@mui/material/FormGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import Pagination from '@mui/material/Pagination';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import CodeIcon from '@mui/icons-material/Code';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { api } from '../api.js';
import { isUrl, statusColor } from '../utils.js';

/** Everything (data + actions). Components using it redraw whenever data changes. */
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/** Only the actions (save, run, go…). This value never changes, so users of it are not redrawn by data changes. */
export const ActionsContext = createContext(null);
export const useActions = () => useContext(ActionsContext);

// ------------------------------------------------------------------ layout

export function PageHeader({ title, subtitle, children }) {
  return (
    <Stack direction="row" spacing={2} sx={{ mb: 3, justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', rowGap: 1.5 }}>
      <Box>
        <Typography variant="h5">{title}</Typography>
        {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{subtitle}</Typography>}
      </Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>{children}</Stack>
    </Stack>
  );
}

export function EmptyState({ title, text, action }) {
  return (
    <Card sx={{ p: 5, textAlign: 'center' }}>
      <Typography variant="h6">{title}</Typography>
      {text && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1, mb: 2 }}>{text}</Typography>}
      {action}
    </Card>
  );
}

export function SectionTitle({ children, sx }) {
  return (
    <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary', mt: 2, mb: 0.5, ...sx }}>
      {children}
    </Typography>
  );
}

/** A full-width dialog with title, close button, content and action buttons. */
export function FormDialog({ open = true, title, onClose, children, actions, maxWidth = 'md' }) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth} scroll="paper">
      <DialogTitle sx={{ pr: 6 }}>
        {title}
        <IconButton aria-label="Close" onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
      {actions && <DialogActions sx={{ px: 3, py: 1.5 }}>{actions}</DialogActions>}
    </Dialog>
  );
}

// ------------------------------------------------------------------ chips

export function StatusChip({ status, size = 'small', variant }) {
  if (!status) return null;
  return <Chip label={status} size={size} color={statusColor(status)} variant={variant || 'filled'} />;
}

export function PriorityChip({ priority }) {
  const color = { Low: 'default', Medium: 'info', High: 'warning', Critical: 'error' }[priority] || 'default';
  return <Chip label={priority} size="small" color={color} variant="outlined" />;
}

export function AppTag({ project, size = 'small' }) {
  if (!project) return <Typography variant="body2" component="span" sx={{ color: 'text.disabled' }}>—</Typography>;
  return (
    <Chip
      size={size}
      variant="outlined"
      label={project.name}
      icon={<Box component="span" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: project.color, ml: '8px !important' }} />}
    />
  );
}

// ------------------------------------------------------------------ inputs

export function SearchField({ value, onChange, placeholder = 'Search…' }) {
  return (
    <TextField
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      sx={{ width: 240 }}
      slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
    />
  );
}

/** A dropdown. options = [{value, label}]. Empty value = "placeholder" item. */
export function SelectField({ label, value, onChange, options, placeholder, size = 'small', fullWidth = true, sx, required }) {
  return (
    <TextField
      select
      label={label}
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      size={size}
      fullWidth={fullWidth}
      required={required}
      sx={sx}
      slotProps={placeholder !== undefined ? { select: { displayEmpty: true }, inputLabel: { shrink: true } } : undefined}
    >
      {placeholder !== undefined && <MenuItem value="">{placeholder}</MenuItem>}
      {options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
    </TextField>
  );
}

/** Text field for a file/folder path with a native "Browse…" button. */
export function PathInput({ label, value, onChange, mode = 'folder', start, placeholder }) {
  const { run } = useActions();
  const browse = async () => {
    const res = await run(() => (mode === 'file'
      ? api.chooseFile('Choose file', value || start)
      : api.chooseFolder('Choose folder', value || start)));
    if (res && res.path) onChange(res.path);
  };
  return (
    <TextField
      label={label}
      size="small"
      fullWidth
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder || (mode === 'file' ? 'C:\\path\\to\\file.js' : 'C:\\path\\to\\folder')}
      slotProps={{
        input: {
          sx: { fontFamily: 'Consolas, monospace', fontSize: 13 },
          endAdornment: (
            <InputAdornment position="end">
              <Button size="small" onClick={browse} startIcon={mode === 'file' ? <InsertDriveFileIcon /> : <FolderOpenIcon />}>Browse</Button>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

// ------------------------------------------------------------------ paths & links

/** Checks which paths exist on disk. Returns { [path]: {exists, directory} }. */
export function usePathStatus(paths) {
  const [status, setStatus] = useState({});
  const key = paths.filter(Boolean).join('|');
  useEffect(() => {
    const list = paths.filter(Boolean);
    if (!list.length) { setStatus({}); return undefined; }
    let alive = true;
    api.checkPaths(list).then((s) => alive && setStatus(s)).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return status;
}

export function ExistsIcon({ info }) {
  if (!info) return <Box sx={{ width: 18 }} />;
  return info.exists
    ? <Tooltip title={info.directory ? 'Folder exists' : 'File exists'}><CheckCircleIcon color="success" sx={{ fontSize: 18 }} /></Tooltip>
    : <Tooltip title="Not found on this computer"><ErrorIcon color="error" sx={{ fontSize: 18 }} /></Tooltip>;
}

export function Act({ title, onClick, children, color }) {
  return (
    <Tooltip title={title}>
      <IconButton size="small" color={color} onClick={(e) => { e.stopPropagation(); onClick(e); }} aria-label={title}>
        {children}
      </IconButton>
    </Tooltip>
  );
}

export function PathActions({ path, isFile }) {
  const { run } = useActions();
  if (!path) return null;
  return (
    <Stack direction="row" sx={{ flexShrink: 0 }}>
      <Act title={isFile ? 'Show in Explorer' : 'Open folder'} onClick={() => run(() => api.openFolder(path))}><FolderOpenIcon fontSize="small" /></Act>
      {isFile && <Act title="Open file" onClick={() => run(() => api.openFile(path))}><InsertDriveFileIcon fontSize="small" /></Act>}
      <Act title="Open in VS Code" onClick={() => run(() => api.openVsCode(path))}><CodeIcon fontSize="small" /></Act>
      <Act title="Copy path" onClick={() => run(() => api.copy(path), 'Path copied')}><ContentCopyIcon fontSize="small" /></Act>
    </Stack>
  );
}

export function UrlActions({ url }) {
  const { run } = useActions();
  if (!url) return null;
  return (
    <Stack direction="row" sx={{ flexShrink: 0 }}>
      {isUrl(url) && <Act title="Open in browser" onClick={() => run(() => api.openUrl(url))}><OpenInNewIcon fontSize="small" /></Act>}
      <Act title="Copy" onClick={() => run(() => api.copy(url), 'Copied')}><ContentCopyIcon fontSize="small" /></Act>
    </Stack>
  );
}

const rowSx = { display: 'flex', alignItems: 'center', gap: 1, minHeight: 34 };
const labelSx = { minWidth: 58, fontSize: 12, color: 'text.secondary' };
const valueSx = { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'Consolas, monospace', fontSize: 13 };

/** One line: existence icon, label, path, and action buttons. */
export function PathLine({ path, info, root, label }) {
  const isFile = info ? info.exists && !info.directory : false;
  const shown = root && path.toLowerCase().startsWith(root.toLowerCase()) && path.length > root.length
    ? '…' + path.slice(root.replace(/[\\/]$/, '').length) : path;
  return (
    <Box sx={rowSx}>
      <ExistsIcon info={info} />
      {label && <Box sx={labelSx}>{label}</Box>}
      <Tooltip title={path}><Box sx={valueSx}>{shown}</Box></Tooltip>
      <PathActions path={path} isFile={isFile} />
    </Box>
  );
}

export function UrlLine({ url, label }) {
  const { run } = useActions();
  return (
    <Box sx={rowSx}>
      <Box sx={{ width: 18 }} />
      {label && <Box sx={labelSx}>{label}</Box>}
      <Box sx={{ ...valueSx, fontFamily: 'inherit', fontSize: 14 }}>
        {isUrl(url)
          ? <Link component="button" type="button" underline="hover" onClick={() => run(() => api.openUrl(url))} sx={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'middle' }}>{url}</Link>
          : url}
      </Box>
      <UrlActions url={url} />
    </Box>
  );
}

/** Multi-line read-only text block (notes, steps…). */
export function TextBlock({ text }) {
  if (!text) return <Typography variant="body2" sx={{ color: 'text.disabled' }}>—</Typography>;
  return (
    <Paper variant="outlined" sx={{ p: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14 }}>
      {text}
    </Paper>
  );
}

// ------------------------------------------------------------------ "Job directory" layout from the Figma kit

/**
 * Page layout copied from the kit's "Job Directory: large" screen:
 * title on the left, view toggle + Sort on the right, filter column, result cards, pagination.
 */
export function DirectoryPage({ title, subtitle, view, onViewChange, sort, onSortChange, sortOptions, filters, children }) {
  return (
    <>
      <Stack direction="row" spacing={2} sx={{ mb: 3, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', rowGap: 1.5 }}>
        <Box>
          <Typography variant="h5">{title}</Typography>
          {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{subtitle}</Typography>}
        </Box>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end' }}>
          {onViewChange && (
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(e, v) => v && onViewChange(v)}>
              <ToggleButton value="cards" aria-label="Card view"><Tooltip title="Card view"><GridViewIcon fontSize="small" /></Tooltip></ToggleButton>
              <ToggleButton value="table" aria-label="Table view"><Tooltip title="Table view"><ViewListIcon fontSize="small" /></Tooltip></ToggleButton>
            </ToggleButtonGroup>
          )}
          {sortOptions && (
            <TextField select variant="standard" size="small" label="Sort" value={sort} onChange={(e) => onSortChange(e.target.value)} sx={{ minWidth: 120 }}>
              {sortOptions.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
          )}
        </Stack>
      </Stack>
      <Grid container spacing={4}>
        <Grid size={{ xs: 12, md: 3 }}>
          <Stack spacing={2}>{filters}</Stack>
        </Grid>
        <Grid size={{ xs: 12, md: 9 }}>{children}</Grid>
      </Grid>
    </>
  );
}

/** "Search by title" field of the filter column. */
export function FilterSearch({ value, onChange, label = 'Search by title' }) {
  return (
    <TextField
      label={label}
      size="small"
      fullWidth
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
    />
  );
}

/** "App" dropdown of the filter column (takes the place of the kit's Location field). Uses the shared app filter. */
export function FilterApp() {
  const { db, projectFilter, setProjectFilter } = useApp();
  return (
    <SelectField label="App" value={projectFilter} onChange={(v) => setProjectFilter(v || '')} placeholder="All apps"
      options={db.projects.map((p) => ({ value: p.id, label: p.name }))} />
  );
}

/** A titled radio list (kit: "Status"). options = [{value, label}] */
export function RadioFilter({ label, value, onChange, options }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 0.5 }}>{label}</Typography>
      <RadioGroup value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <FormControlLabel key={o.value} value={o.value} control={<Radio size="small" />} label={o.label}
            slotProps={{ typography: { variant: 'body2' } }} sx={{ my: -0.25 }} />
        ))}
      </RadioGroup>
    </Box>
  );
}

/** A titled checkbox list (kit: "Contract type", "Level"). values = array of selected values. */
export function CheckFilter({ label, values, onChange, options }) {
  const toggle = (v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  return (
    <Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 0.5 }}>{label}</Typography>
      <FormGroup>
        {options.map((o) => (
          <FormControlLabel key={o.value} control={<Checkbox size="small" checked={values.includes(o.value)} onChange={() => toggle(o.value)} />}
            label={o.label} slotProps={{ typography: { variant: 'body2' } }} sx={{ my: -0.25 }} />
        ))}
      </FormGroup>
    </Box>
  );
}

/** Splits a list into pages of `perPage` and returns { items, pagination } (kit: Pagination with first/last buttons). */
export function usePaged(list, perPage = 10) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(page, pages);
  const items = list.slice((current - 1) * perPage, current * perPage);
  const pagination = pages > 1 ? (
    <Pagination count={pages} page={current} onChange={(e, p) => setPage(p)} showFirstButton showLastButton
      sx={{ mt: 3, display: 'flex', justifyContent: 'center' }} />
  ) : null;
  return { items, pagination };
}

/**
 * Multi-line text box with a fixed number of rows.
 * MUI's normal multiline field re-measures its height after every redraw, which made typing slow;
 * this one is a plain <textarea> (it can still be resized by dragging its corner).
 */
export function TextAreaField({ rows = 3, slotProps, ...props }) {
  return (
    <TextField
      multiline
      fullWidth
      {...props}
      slotProps={{
        ...slotProps,
        input: { inputComponent: 'textarea', ...(slotProps && slotProps.input) },
        htmlInput: { rows, style: { resize: 'vertical' }, ...(slotProps && slotProps.htmlInput) },
      }}
    />
  );
}
