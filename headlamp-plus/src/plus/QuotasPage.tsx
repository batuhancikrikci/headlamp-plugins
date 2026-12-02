/**
 * Quotas and limits of the whole cluster: the use of every ResourceQuota, the defaults and bounds
 * of every LimitRange, and the namespaces that run pods without a quota.
 */
import { Box, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material';
import React from 'react';
import { Bar, cardGrid, Panel, RouteLink, Stat, StatCard } from '../overview/blocks';
import { usageTone } from '../overview/clusterHealth';
import { QuotaJson } from '../overview/namespaceHealth';
import {
  clusterQuotaRows,
  formatQuotaValue,
  LimitRangeJson,
  LimitRow,
  limitRows,
  NamespacedQuotaRow,
  namespacesWithoutQuota,
} from './quotas';
import { DashboardShell, DataTable } from './shell';
import { listStatus, useApiList } from './useApi';

const nsLink = (ns: string) => (
  <RouteLink to={{ route: 'namespace', params: { name: ns } }}>{ns}</RouteLink>
);

export function QuotasPage() {
  const quotas = useApiList<QuotaJson>('/api/v1/resourcequotas', 60_000);
  const ranges = useApiList<LimitRangeJson>('/api/v1/limitranges', 60_000);
  const pods = useApiList<{ metadata?: { namespace?: string } }>(
    `/api/v1/pods?fieldSelector=${encodeURIComponent('status.phase=Running')}`,
    60_000
  );
  const status = listStatus([
    ['Resource Quotas', quotas],
    ['Limit Ranges', ranges],
    ['Pods', pods],
  ]);
  const [namespace, setNamespace] = React.useState('');
  const [fullOnly, setFullOnly] = React.useState(false);
  const rows = clusterQuotaRows(quotas.data ?? []);
  const limits = limitRows(ranges.data ?? []);
  const uncovered = namespacesWithoutQuota(
    (pods.data ?? []).map(p => p.metadata?.namespace ?? ''),
    quotas.data ?? []
  );
  const namespaces = [
    ...new Set([...rows.map(r => r.namespace), ...limits.map(l => l.namespace)]),
  ].sort();
  const shownRows = rows.filter(
    r => (!namespace || r.namespace === namespace) && (!fullOnly || r.ratio >= 0.75)
  );
  const shownLimits = limits.filter(l => !namespace || l.namespace === namespace);
  const full = rows.filter(r => r.ratio >= 0.9).length;
  const near = rows.filter(r => r.ratio >= 0.75 && r.ratio < 0.9).length;

  const stats: Stat[] = [
    {
      id: 'quotas',
      label: 'Namespaces with quota',
      value: quotas.data ? new Set(rows.map(r => r.namespace)).size : '—',
      caption: `${quotas.data?.length ?? 0} ResourceQuotas`,
      icon: 'mdi:gauge',
      tone: 'primary',
    },
    {
      id: 'full',
      label: 'At 90 % or more',
      value: quotas.data ? full : '—',
      caption: 'new objects may be rejected',
      icon: 'mdi:gauge-full',
      tone: full ? 'error' : 'success',
    },
    {
      id: 'near',
      label: 'At 75–90 %',
      value: quotas.data ? near : '—',
      caption: 'filling up',
      icon: 'mdi:gauge-low',
      tone: near ? 'warning' : 'success',
    },
    {
      id: 'uncovered',
      label: 'Without quota',
      value: quotas.data && pods.data ? uncovered.length : '—',
      caption: 'namespaces running pods',
      icon: 'mdi:shield-off-outline',
      tone: uncovered.length ? 'info' : 'success',
    },
  ];

  return (
    <DashboardShell
      icon="mdi:gauge"
      title="Quotas and limits"
      subtitle="ResourceQuotas and LimitRanges of every namespace"
      issues={[]}
      {...status}
    >
      <Box sx={cardGrid(200)}>
        {stats.map(stat => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          select
          size="small"
          label="Namespace"
          value={namespace}
          onChange={e => setNamespace(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="">All namespaces</MenuItem>
          {namespaces.map(ns => (
            <MenuItem key={ns} value={ns}>
              {ns}
            </MenuItem>
          ))}
        </TextField>
        <FormControlLabel
          control={<Switch checked={fullOnly} onChange={e => setFullOnly(e.target.checked)} />}
          label="Only 75 % or more"
        />
      </Box>
      <Panel title="Quota use" icon="mdi:gauge">
        <DataTable<NamespacedQuotaRow>
          rows={shownRows}
          rowKey={r => `${r.namespace}/${r.quota}/${r.resource}`}
          empty={quotas.data ? 'No quota matches.' : 'Loading…'}
          maxHeight={520}
          columns={[
            { label: 'Namespace', render: r => nsLink(r.namespace) },
            {
              label: 'Quota',
              render: r => (
                <RouteLink
                  to={{ route: 'resourceQuota', params: { namespace: r.namespace, name: r.quota } }}
                >
                  {r.quota}
                </RouteLink>
              ),
            },
            {
              label: 'Resource',
              render: r => (
                <Box component="span" sx={{ fontFamily: 'monospace' }}>
                  {r.resource}
                </Box>
              ),
            },
            {
              label: 'Used / hard',
              align: 'right',
              render: r => `${formatQuotaValue(r, r.used)} / ${formatQuotaValue(r, r.hard)}`,
            },
            {
              label: 'Use',
              render: r => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 140 }}>
                  <Box sx={{ flexGrow: 1 }}>
                    <Bar value={r.used} total={r.hard} tone={usageTone(r.used, r.hard)} />
                  </Box>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 700, minWidth: 40, textAlign: 'right' }}
                  >
                    {Number.isFinite(r.ratio) ? `${Math.round(r.ratio * 100)}%` : '∞'}
                  </Typography>
                </Box>
              ),
            },
          ]}
        />
      </Panel>
      <Panel title="Limit ranges" icon="mdi:arrow-collapse-vertical">
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Defaults apply to containers that set no request or limit; min and max reject the ones
          outside them.
        </Typography>
        <DataTable<LimitRow>
          rows={shownLimits}
          rowKey={l => `${l.namespace}/${l.name}/${l.type}`}
          empty={ranges.data ? 'No LimitRange.' : 'Loading…'}
          maxHeight={400}
          columns={[
            { label: 'Namespace', render: l => nsLink(l.namespace) },
            {
              label: 'LimitRange',
              render: l => (
                <RouteLink
                  to={{ route: 'limitRange', params: { namespace: l.namespace, name: l.name } }}
                >
                  {l.name}
                </RouteLink>
              ),
            },
            { label: 'Type', render: l => l.type },
            { label: 'Default request', render: l => l.defaultRequest },
            { label: 'Default limit', render: l => l.defaultLimit },
            { label: 'Min', render: l => l.min },
            { label: 'Max', render: l => l.max },
          ]}
        />
      </Panel>
      {uncovered.length > 0 && (
        <Panel title="Namespaces without quota" icon="mdi:shield-off-outline">
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            These namespaces run pods but have no ResourceQuota (system namespaces left out), so
            nothing limits what they can request.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {uncovered.map(ns => (
              <Typography key={ns} variant="body2">
                {nsLink(ns)}
              </Typography>
            ))}
          </Box>
        </Panel>
      )}
    </DashboardShell>
  );
}
