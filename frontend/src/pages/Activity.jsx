// Activity: history of everything that was created, changed or deleted. Layout = kit's "Job directory" screen.
import React, { useEffect, useMemo, useState } from 'react';
import Card from '@mui/material/Card';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemText from '@mui/material/ListItemText';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import ScienceIcon from '@mui/icons-material/Science';
import BuildIcon from '@mui/icons-material/Build';
import SettingsIcon from '@mui/icons-material/Settings';
import { api } from '../api.js';
import { useApp, useActions, EmptyState, DirectoryPage, FilterSearch, RadioFilter, usePaged } from '../components/ui.jsx';
import { formatDateTime, timeAgo } from '../utils.js';
import { singular } from './Dashboard.jsx';

const TYPE_ICON = { projects: FolderOpenIcon, versions: LocalOfferIcon, scenarios: ScienceIcon, fixes: BuildIcon, system: SettingsIcon };

export default function Activity() {
  const { db } = useApp();
  const { run, confirm, clearActivityLocal } = useActions();
  // The start-up data only has the latest entries; the full history (up to 500) is loaded here.
  const [all, setAll] = useState(null);
  const latestAt = db.activity.length ? db.activity[0].at : '';
  useEffect(() => {
    let alive = true;
    run(() => api.activity()).then((list) => { if (alive && list) setAll(list); });
    return () => { alive = false; };
  }, [run, latestAt]);
  const source = all || db.activity;
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('newest');

  const list = useMemo(() => {
    const l = source
      .filter((a) => type === 'all' || a.collection === type)
      .filter((a) => !query || `${a.action} ${a.title}`.toLowerCase().includes(query.toLowerCase()));
    return sort === 'oldest' ? l.slice().reverse() : l;
  }, [source, type, query, sort]);
  const { items, pagination } = usePaged(list, 20);

  const clearHistory = async () => {
    if (await confirm('Clear the whole activity history? Your data is not affected.', { title: 'Clear history', confirmText: 'Clear', danger: true })) {
      if (await run(() => api.clearActivity(), 'History cleared')) { clearActivityLocal(); setAll([]); }
    }
  };

  return (
    <DirectoryPage
      title="Activity"
      subtitle="The last 500 changes."
      sort={sort} onSortChange={setSort}
      sortOptions={[{ value: 'newest', label: 'Latest' }, { value: 'oldest', label: 'Oldest' }]}
      filters={<>
        <FilterSearch value={query} onChange={setQuery} label="Search activity" />
        <Button variant="contained" fullWidth onClick={clearHistory} disabled={!source.length}>Clear history</Button>
        <RadioFilter label="Type" value={type} onChange={setType}
          options={[
            { value: 'all', label: 'Everything' }, { value: 'projects', label: 'Apps' }, { value: 'versions', label: 'Versions' },
            { value: 'scenarios', label: 'Scenarios' }, { value: 'fixes', label: 'Fixes' }, { value: 'system', label: 'System' },
          ]} />
        <Link component="button" type="button" onClick={() => { setQuery(''); setType('all'); }} sx={{ alignSelf: 'flex-start' }}>Clear filters</Link>
      </>}
    >
      {!list.length && <EmptyState title="No activity" />}
      {!!list.length && (
        <Card>
          <List disablePadding>
            {items.map((a, i) => {
              const Icon = TYPE_ICON[a.collection] || SettingsIcon;
              return (
                <React.Fragment key={a.at + i}>
                  {i > 0 && <Divider component="li" />}
                  <ListItem>
                    <ListItemAvatar><Avatar><Icon fontSize="small" /></Avatar></ListItemAvatar>
                    <ListItemText
                      primary={<><b>{a.action}</b> {singular(a.collection)} “{a.title}”</>}
                      secondary={`${formatDateTime(a.at)} · ${timeAgo(a.at)}`}
                    />
                  </ListItem>
                </React.Fragment>
              );
            })}
          </List>
        </Card>
      )}
      {pagination}
    </DirectoryPage>
  );
}
