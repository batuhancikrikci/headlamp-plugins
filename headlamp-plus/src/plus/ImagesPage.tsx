/**
 * Image inventory: the container images of the running and pending pods, where they come from,
 * how they are pulled, and the ones to look at (latest, one tag running as several images).
 */
import {
  Box,
  Chip,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { Bar, cardGrid, Panel, Stat, StatCard, twoColumns } from '../overview/blocks';
import { imageFlags, ImageRow, inventory, InventoryPod, registryCounts } from './images';
import { DashboardShell, DataTable } from './shell';
import { listStatus, useApiList } from './useApi';

export function ImagesPage() {
  const pods = useApiList<InventoryPod>('/api/v1/pods', 60_000);
  const status = listStatus([['Pods', pods]]);
  const [search, setSearch] = React.useState('');
  const [namespace, setNamespace] = React.useState('');
  const [flaggedOnly, setFlaggedOnly] = React.useState(false);
  const all = React.useMemo(() => inventory(pods.data ?? []), [pods.data]);
  const namespaces = [...new Set(all.flatMap(r => r.namespaces))].sort();
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = all.filter(
    r =>
      (!namespace || r.namespaces.includes(namespace)) &&
      (!flaggedOnly || imageFlags(r).length > 0) &&
      words.every(w => r.image.toLowerCase().includes(w))
  );
  const registries = registryCounts(all);
  const latest = all.filter(r => r.latest).length;
  const drift = all.filter(r => r.digests.length > 1).length;

  const stats: Stat[] = [
    {
      id: 'images',
      label: 'Images',
      value: pods.data ? all.length : '—',
      caption: 'distinct references in use',
      icon: 'mdi:layers-outline',
      tone: 'primary',
    },
    {
      id: 'registries',
      label: 'Registries',
      value: pods.data ? registries.length : '—',
      caption: registries[0] ? `most from ${registries[0].key}` : 'none',
      icon: 'mdi:server-network',
      tone: 'info',
    },
    {
      id: 'latest',
      label: 'Latest or untagged',
      value: pods.data ? latest : '—',
      caption: 'pull whatever is newest',
      icon: 'mdi:tag-off-outline',
      tone: latest ? 'warning' : 'success',
    },
    {
      id: 'drift',
      label: 'Tag drift',
      value: pods.data ? drift : '—',
      caption: 'one tag running as several images',
      icon: 'mdi:source-branch',
      tone: drift ? 'warning' : 'success',
    },
  ];

  return (
    <DashboardShell
      icon="mdi:layers-outline"
      title="Images"
      subtitle="Container images of the running and pending pods"
      issues={[]}
      {...status}
    >
      <Box sx={cardGrid(200)}>
        {stats.map(stat => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </Box>
      <Box sx={twoColumns}>
        <Panel title="Images" icon="mdi:layers-outline">
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
            <TextField
              size="small"
              label="Search"
              placeholder="registry, repository, tag"
              value={search}
              onChange={e => setSearch(e.target.value)}
              sx={{ minWidth: 240 }}
            />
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
            <FormControlLabel
              control={
                <Switch checked={flaggedOnly} onChange={e => setFlaggedOnly(e.target.checked)} />
              }
              label="Only flagged"
            />
          </Box>
          <DataTable<ImageRow>
            rows={rows}
            rowKey={r => r.image}
            empty={pods.data ? 'No image matches.' : 'Loading…'}
            maxHeight={620}
            columns={[
              {
                label: 'Image',
                render: r => (
                  <Box>
                    <Typography
                      variant="body2"
                      sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}
                    >
                      {r.ref.repository}
                      <Box
                        component="span"
                        sx={{ color: r.latest ? 'warning.main' : 'text.secondary' }}
                      >
                        {r.ref.tag ? `:${r.ref.tag}` : r.ref.digest ? '' : ' (no tag)'}
                        {r.ref.digest ? `@${r.ref.digest.slice(0, 19)}…` : ''}
                      </Box>
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.ref.registry}
                      {r.init ? ' · init container' : ''}
                    </Typography>
                  </Box>
                ),
              },
              {
                label: 'Pods',
                align: 'right',
                render: r => <span title={r.pods.slice(0, 20).join('\n')}>{r.pods.length}</span>,
              },
              {
                label: 'Namespaces',
                render: r =>
                  r.namespaces.length > 3
                    ? `${r.namespaces.length} namespaces`
                    : r.namespaces.join(', '),
              },
              { label: 'Pull policy', render: r => r.pullPolicies.join(', ') },
              {
                label: 'Flags',
                render: r => (
                  <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                    {imageFlags(r).map(f => (
                      <Chip key={f} size="small" color="warning" variant="outlined" label={f} />
                    ))}
                  </Box>
                ),
              },
            ]}
          />
        </Panel>
        <Panel title="Registries" icon="mdi:server-network">
          {registries.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {pods.data ? 'No image.' : 'Loading…'}
            </Typography>
          ) : (
            registries.map(r => (
              <Box key={r.key} sx={{ py: 0.75 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', mb: 0.5 }}>
                  <Typography variant="body2" sx={{ flexGrow: 1, fontFamily: 'monospace' }} noWrap>
                    {r.key}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {r.count}
                  </Typography>
                </Box>
                <Bar value={r.count} total={all.length} tone="primary" />
              </Box>
            ))
          )}
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>
            Tag drift: the pods of one tag run different image digests, so the tag was moved between
            pulls. Pin a version tag or a digest to run the same image everywhere.
          </Typography>
        </Panel>
      </Box>
    </DashboardShell>
  );
}
