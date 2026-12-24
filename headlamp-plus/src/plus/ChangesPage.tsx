/**
 * Recent changes: the objects changed in the last hour to week, newest first, with the field
 * manager that changed them (kubectl, Helm, Argo CD, a controller…) from metadata.managedFields.
 * Status updates do not count; Secrets are not read.
 */
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  Box,
  Chip,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import React from 'react';
import { Bar, cardGrid, Panel, RouteLink, Stat, StatCard, twoColumns } from '../overview/blocks';
import { Change, CHANGE_SOURCES, ChangeObject, managerCounts, recentChanges } from './changes';
import { routeOf } from './eventsExplorer';
import { age } from './format';
import { DashboardShell, DataTable } from './shell';
import { allowedNamespaces, ApiState, listPaths, listStatus, readList } from './useApi';

const RANGES = [
  { label: '1h', ms: 60 * 60_000 },
  { label: '24h', ms: 24 * 60 * 60_000 },
  { label: '7d', ms: 7 * 24 * 60 * 60_000 },
];

/** Every source list once a minute, undefined until the first read. */
function useSources(): ApiState<ChangeObject[]>[] | undefined {
  const cluster = K8s.useCluster() || '';
  const namespaces = allowedNamespaces(cluster).join('\n');
  const [state, setState] = React.useState<ApiState<ChangeObject[]>[]>();
  React.useEffect(() => {
    let cancelled = false;
    const allowed = namespaces ? namespaces.split('\n') : [];
    const load = async () => {
      const lists = await Promise.all(
        CHANGE_SOURCES.map(s => readList<ChangeObject>(listPaths(s.path, allowed), cluster))
      );
      if (!cancelled) setState(lists);
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [cluster, namespaces]);
  return state;
}

export function ChangesPage() {
  const sources = useSources();
  const objects = React.useMemo(
    () =>
      sources?.flatMap((s, i) => (s.data ?? []).map(o => ({ ...o, kind: CHANGE_SOURCES[i].kind }))),
    [sources]
  );
  const { forbidden, failed, coverage } = listStatus(
    (sources ?? []).map((s, i) => [CHANGE_SOURCES[i].kind, s])
  );
  const [sinceMs, setSinceMs] = React.useState(RANGES[1].ms);
  const [namespace, setNamespace] = React.useState('');
  const [manager, setManager] = React.useState('');
  const [hideControllers, setHideControllers] = React.useState(true);
  const now = Date.now();
  const inRange = recentChanges(
    objects ?? [],
    { sinceMs, namespace: '', manager: '', hideControllers },
    now
  );
  const changes = inRange.filter(
    c => (!namespace || c.namespace === namespace) && (!manager || c.manager === manager)
  );
  const managers = managerCounts(inRange);
  const namespaces = [...new Set(inRange.map(c => c.namespace).filter(Boolean))].sort() as string[];
  const created = changes.filter(c => c.created).length;

  const stats: Stat[] = [
    {
      id: 'changes',
      label: 'Changed objects',
      value: objects ? changes.length : '—',
      caption: `${created} created`,
      icon: 'mdi:history',
      tone: 'primary',
    },
    {
      id: 'managers',
      label: 'Changed by',
      value: objects ? new Set(changes.map(c => c.manager)).size : '—',
      caption: 'distinct field managers',
      icon: 'mdi:account-edit-outline',
      tone: 'info',
    },
    {
      id: 'namespaces',
      label: 'Namespaces',
      value: objects ? new Set(changes.map(c => c.namespace ?? '')).size : '—',
      caption: 'with changes',
      icon: 'mdi:folder-outline',
      tone: 'info',
    },
  ];

  return (
    <DashboardShell
      icon="mdi:history"
      title="Recent changes"
      subtitle="Objects changed recently, and by which tool (from metadata.managedFields)"
      issues={[]}
      pending={objects ? [] : ['the objects']}
      forbidden={forbidden}
      failed={failed}
      coverage={coverage}
    >
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={sinceMs}
          onChange={(_, v) => v && setSinceMs(v)}
          aria-label="Time range"
        >
          {RANGES.map(r => (
            <ToggleButton key={r.label} value={r.ms}>
              {r.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <TextField
          select
          size="small"
          label="Namespace"
          value={namespace}
          onChange={e => setNamespace(e.target.value)}
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="">All namespaces</MenuItem>
          {namespaces.map(ns => (
            <MenuItem key={ns} value={ns}>
              {ns}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Changed by"
          value={manager}
          onChange={e => setManager(e.target.value)}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="">Anyone</MenuItem>
          {managers.map(m => (
            <MenuItem key={m.key} value={m.key}>
              {m.key} ({m.count})
            </MenuItem>
          ))}
        </TextField>
        <FormControlLabel
          control={
            <Switch
              checked={hideControllers}
              onChange={e => setHideControllers(e.target.checked)}
            />
          }
          label="Hide controller changes"
        />
      </Box>
      <Box sx={cardGrid(200)}>
        {stats.map(stat => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </Box>
      <Box sx={twoColumns}>
        <Panel title="Changes" icon="mdi:history">
          <DataTable<Change>
            rows={changes.slice(0, 500)}
            rowKey={c => `${c.kind}/${c.namespace ?? ''}/${c.name}`}
            empty={objects ? 'Nothing changed in this range.' : 'Loading…'}
            maxHeight={620}
            columns={[
              {
                label: 'When',
                render: c => (
                  <span title={new Date(c.time).toLocaleString()}>
                    {age(new Date(c.time).toISOString(), now)}
                  </span>
                ),
              },
              { label: 'Kind', render: c => c.kind },
              {
                label: 'Name',
                render: c => {
                  const to = routeOf(c.kind, c.name, c.namespace);
                  return to ? <RouteLink to={to}>{c.name}</RouteLink> : c.name;
                },
              },
              { label: 'Namespace', render: c => c.namespace ?? '—' },
              {
                label: 'Changed by',
                render: c => (
                  <Box component="span" sx={{ fontFamily: 'monospace' }}>
                    {c.manager}
                  </Box>
                ),
              },
              {
                label: 'How',
                render: c =>
                  c.created ? (
                    <Chip size="small" color="primary" variant="outlined" label="Created" />
                  ) : (
                    c.operation
                  ),
              },
            ]}
          />
        </Panel>
        <Panel title="Changed by" icon="mdi:account-edit-outline">
          {managers.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {objects ? 'Nobody in this range.' : 'Loading…'}
            </Typography>
          ) : (
            managers.slice(0, 12).map(m => (
              <Box key={m.key} sx={{ py: 0.75 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', mb: 0.5 }}>
                  <Typography variant="body2" noWrap sx={{ flexGrow: 1, fontFamily: 'monospace' }}>
                    {m.key}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {m.count}
                  </Typography>
                </Box>
                <Bar value={m.count} total={inRange.length} tone="primary" />
              </Box>
            ))
          )}
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>
            Read from {CHANGE_SOURCES.length} kinds: workloads, services, configuration, storage
            claims, networking, autoscaling, RBAC and namespaces. Secrets are left out, because
            listing them returns their data. The last change of each object is shown.
          </Typography>
        </Panel>
      </Box>
    </DashboardShell>
  );
}
