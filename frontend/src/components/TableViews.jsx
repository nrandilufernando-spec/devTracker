// Table views (MUI X DataGrid). This file is loaded only when you click the table-view button,
// because the DataGrid library is large.
//
// Performance rules:
//  * column settings are built once (useMemo) and reused, instead of on every redraw;
//  * lookups (app names, version labels, fix counts) come from prepared maps, not searches per row;
//  * the grid has a fixed height, so it draws only the rows that are visible (row virtualisation).
import React, { useMemo } from 'react';
import { DataGrid, GridActionsCellItem } from '@mui/x-data-grid';
import Card from '@mui/material/Card';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import BuildIcon from '@mui/icons-material/Build';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import BlockIcon from '@mui/icons-material/Block';
import { StatusChip, PriorityChip, AppTag } from './ui.jsx';
import { timeAgo, formatDateTime } from '../utils.js';

const PRIORITY_ORDER = { Low: 0, Medium: 1, High: 2, Critical: 3 };
const GRID_HEIGHT = 620;

function Grid({ rows, columns, onOpen }) {
  return (
    <Card>
      <Box sx={{ height: GRID_HEIGHT }}>
        <DataGrid
          rows={rows}
          columns={columns}
          showToolbar
          disableRowSelectionOnClick
          onRowClick={(params) => onOpen(params.id)}
          pageSizeOptions={[25, 50, 100]}
          initialState={{ pagination: { paginationModel: { pageSize: 50 } } }}
          sx={{ border: 0 }}
        />
      </Box>
    </Card>
  );
}

const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

// ---------------------------------------------------------------- scenarios

export function ScenarioTable({ rows, projectById, versionLabel, fixCount, onOpen, onResult, onCreateFix, onEdit, onDelete }) {
  const columns = useMemo(() => [
    {
      field: 'title', headerName: 'Scenario', flex: 1, minWidth: 200,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%', minWidth: 0 }}>
          <Typography variant="body2" noWrap>{row.title}</Typography>
          {fixCount[row.id] > 0 && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{fixCount[row.id]} fix</Typography>}
        </Stack>
      ),
    },
    {
      field: 'projectId', headerName: 'App', width: 150,
      valueGetter: (value) => (projectById[value] ? projectById[value].name : ''),
      renderCell: ({ row }) => <AppTag project={projectById[row.projectId]} />,
    },
    { field: 'area', headerName: 'Area', width: 100 },
    {
      field: 'priority', headerName: 'Priority', width: 95,
      sortComparator: (a, b) => (PRIORITY_ORDER[a] || 0) - (PRIORITY_ORDER[b] || 0),
      renderCell: ({ value }) => <PriorityChip priority={value} />,
    },
    { field: 'versionId', headerName: 'Version', width: 80, valueGetter: (value) => versionLabel[value] || '' },
    { field: 'status', headerName: 'Status', width: 100, renderCell: ({ value }) => <StatusChip status={value} /> },
    {
      field: 'quick', headerName: 'Result', width: 115, sortable: false, filterable: false, disableColumnMenu: true,
      renderCell: ({ row }) => (
        <Stack direction="row" sx={{ alignItems: 'center', height: '100%' }}>
          <IconButton size="small" color="success" title="Passed" onClick={stop(() => onResult(row, 'Passed'))}><CheckIcon fontSize="small" /></IconButton>
          <IconButton size="small" color="error" title="Failed" onClick={stop(() => onResult(row, 'Failed'))}><CloseIcon fontSize="small" /></IconButton>
          <IconButton size="small" color="warning" title="Blocked" onClick={stop(() => onResult(row, 'Blocked'))}><BlockIcon fontSize="small" /></IconButton>
        </Stack>
      ),
    },
    {
      field: 'lastRunAt', headerName: 'Last run', width: 95,
      renderCell: ({ value }) => <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 'inherit' }}>{value ? timeAgo(value) : 'never'}</Typography>,
    },
    {
      field: 'actions', type: 'actions', headerName: '', width: 105,
      getActions: ({ row }) => {
        const items = [
          <GridActionsCellItem key="e" icon={<EditIcon />} label="Edit" onClick={stop(() => onEdit(row))} />,
          <GridActionsCellItem key="d" icon={<DeleteIcon />} label="Delete" onClick={stop(() => onDelete(row))} />,
        ];
        if (row.status === 'Failed' || row.status === 'Blocked') {
          items.unshift(<GridActionsCellItem key="f" icon={<BuildIcon />} label="Create fix" onClick={stop(() => onCreateFix(row))} />);
        }
        return items;
      },
    },
  ], [projectById, versionLabel, fixCount, onResult, onCreateFix, onEdit, onDelete]);

  return <Grid rows={rows} columns={columns} onOpen={onOpen} />;
}

// ---------------------------------------------------------------- fixes

export function FixTable({ rows, projectById, scenarioTitle, onOpen, onToggle, onEdit, onDelete }) {
  const columns = useMemo(() => [
    {
      field: 'applied', headerName: 'Applied', width: 80, type: 'boolean',
      renderCell: ({ row }) => (
        <Tooltip title={row.applied ? `Applied ${formatDateTime(row.appliedAt)}` : 'Not applied yet'}>
          <Switch size="small" checked={row.applied} onClick={(e) => e.stopPropagation()} onChange={() => onToggle(row)} />
        </Tooltip>
      ),
    },
    {
      field: 'title', headerName: 'Fix / change', flex: 1, minWidth: 220,
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%', minWidth: 0 }}>
          <Typography variant="body2" noWrap>{row.title}</Typography>
          {scenarioTitle[row.scenarioId] && <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>Scenario: {scenarioTitle[row.scenarioId]}</Typography>}
        </Box>
      ),
    },
    {
      field: 'projectId', headerName: 'App', width: 150,
      valueGetter: (value) => (projectById[value] ? projectById[value].name : ''),
      renderCell: ({ row }) => <AppTag project={projectById[row.projectId]} />,
    },
    { field: 'status', headerName: 'Status', width: 105, renderCell: ({ value }) => <StatusChip status={value} /> },
    {
      field: 'priority', headerName: 'Priority', width: 95,
      sortComparator: (a, b) => (PRIORITY_ORDER[a] || 0) - (PRIORITY_ORDER[b] || 0),
      renderCell: ({ value }) => <PriorityChip priority={value} />,
    },
    { field: 'files', headerName: 'Files', width: 65, valueGetter: (value, row) => row.filePaths.length },
    { field: 'commitHash', headerName: 'Commit', width: 85, renderCell: ({ value }) => (value ? <code>{value.slice(0, 7)}</code> : '—') },
    { field: 'noteCount', headerName: 'Notes', width: 65, valueGetter: (value, row) => row.notes.length },
    {
      field: 'updatedAt', headerName: 'Updated', width: 95,
      renderCell: ({ value }) => <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 'inherit' }}>{timeAgo(value)}</Typography>,
    },
    {
      field: 'actions', type: 'actions', headerName: '', width: 80,
      getActions: ({ row }) => [
        <GridActionsCellItem key="e" icon={<EditIcon />} label="Edit" onClick={stop(() => onEdit(row))} />,
        <GridActionsCellItem key="d" icon={<DeleteIcon />} label="Delete" onClick={stop(() => onDelete(row))} />,
      ],
    },
  ], [projectById, scenarioTitle, onToggle, onEdit, onDelete]);

  return <Grid rows={rows} columns={columns} onOpen={onOpen} />;
}
