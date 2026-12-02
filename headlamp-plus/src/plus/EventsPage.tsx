/**
 * Events explorer: the events of the whole cluster with filters, the most frequent reasons, the
 * objects with the most warnings and a timeline. Kubernetes keeps events for about an hour by
 * default, so longer ranges show what the API server still has.
 */
import {
  Box,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cardGrid, Panel, RouteLink, Stat, StatCard, twoColumns } from '../overview/blocks';
import {
  buckets,
  EventFilter,
  EventJson,
  filterEvents,
  routeOf,
  topObjects,
  topReasons,
} from './eventsExplorer';
import { age } from './format';
import { DashboardShell, DataTable } from './shell';
import { listStatus, useApiList } from './useApi';
import { eventTimeOf, occurrences } from './warnings';

const RANGES: Array<{ label: string; ms: number }> = [
  { label: '15m', ms: 15 * 60_000 },
  { label: '1h', ms: 60 * 60_000 },
  { label: '6h', ms: 6 * 60 * 60_000 },
  { label: '24h', ms: 24 * 60 * 60_000 },
];

function ObjectName({
  kind,
  name,
  namespace,
}: {
  kind?: string;
  name?: string;
  namespace?: string;
}) {
  const to = routeOf(kind, name, namespace);
  return to ? <RouteLink to={to}>{name}</RouteLink> : <>{name}</>;
}

function CountList({
  rows,
}: {
  rows: Array<{ key: string; label: React.ReactNode; count: number }>;
}) {
  const max = Math.max(1, ...rows.map(r => r.count));
  if (rows.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Nothing in this range.
      </Typography>
    );
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {rows.map(r => (
        <Box key={r.key}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline' }}>
            <Typography variant="body2" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
              {r.label}
            </Typography>
            <Typography
              variant="body2"
              sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            >
              {r.count}
            </Typography>
          </Box>
          <Box sx={{ height: 4, borderRadius: 2, bgcolor: 'action.hover' }}>
            <Box
              sx={{
                height: '100%',
                borderRadius: 2,
                width: `${(r.count / max) * 100}%`,
                bgcolor: 'primary.main',
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function EventsPage() {
  const theme = useTheme();
  const events = useApiList<EventJson>('/api/v1/events', 30_000);
  const status = listStatus([['Events', events]]);
  const [rangeMs, setRangeMs] = React.useState(RANGES[1].ms);
  const [filter, setFilter] = React.useState<Omit<EventFilter, 'sinceMs'>>({
    type: '',
    namespace: '',
    search: '',
  });
  const now = Date.now();
  const all = events.data ?? [];
  const shown = filterEvents(all, { ...filter, sinceMs: rangeMs }, now);
  const namespaces = [
    ...new Set(all.map(e => e.involvedObject?.namespace).filter(Boolean)),
  ].sort() as string[];
  const warnings = shown.filter(e => e.type === 'Warning');
  const reasons = topReasons(shown);
  const objects = topObjects(shown);
  const timeline = buckets(shown, rangeMs, 24, now).map(b => ({
    ...b,
    label: new Date(b.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }));
  const repeating = shown.filter(e => occurrences(e) > 1).length;

  const stats: Stat[] = [
    {
      id: 'events',
      label: 'Events',
      value: events.data ? shown.length : '—',
      caption: 'in the range',
      icon: 'mdi:bell-outline',
      tone: 'primary',
    },
    {
      id: 'warnings',
      label: 'Warnings',
      value: events.data ? warnings.length : '—',
      caption: `${shown.length - warnings.length} normal`,
      icon: 'mdi:alert-outline',
      tone: warnings.length ? 'warning' : 'success',
    },
    {
      id: 'objects',
      label: 'Objects with warnings',
      value: events.data
        ? new Set(
            warnings.map(
              e =>
                `${e.involvedObject?.kind}/${e.involvedObject?.namespace}/${e.involvedObject?.name}`
            )
          ).size
        : '—',
      caption: 'distinct objects',
      icon: 'mdi:cube-outline',
      tone: 'info',
    },
    {
      id: 'repeating',
      label: 'Repeating',
      value: events.data ? repeating : '—',
      caption: 'events seen more than once',
      icon: 'mdi:repeat',
      tone: 'info',
    },
  ];

  return (
    <DashboardShell
      icon="mdi:bell-ring-outline"
      title="Events"
      subtitle="The events of the cluster; Kubernetes keeps them for about an hour by default"
      issues={[]}
      {...status}
    >
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={rangeMs}
          onChange={(_, v) => v && setRangeMs(v)}
          aria-label="Time range"
        >
          {RANGES.map(r => (
            <ToggleButton key={r.label} value={r.ms}>
              {r.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={filter.type}
          onChange={(_, v) => v !== null && setFilter(f => ({ ...f, type: v }))}
          aria-label="Type"
        >
          <ToggleButton value="">All</ToggleButton>
          <ToggleButton value="Warning">Warning</ToggleButton>
          <ToggleButton value="Normal">Normal</ToggleButton>
        </ToggleButtonGroup>
        <TextField
          select
          size="small"
          label="Namespace"
          value={filter.namespace}
          onChange={e => setFilter(f => ({ ...f, namespace: e.target.value }))}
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
          size="small"
          label="Search"
          placeholder="reason, message, object"
          value={filter.search}
          onChange={e => setFilter(f => ({ ...f, search: e.target.value }))}
          sx={{ minWidth: 260 }}
        />
      </Box>
      <Box sx={cardGrid(200)}>
        {stats.map(stat => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </Box>
      <Panel title="Timeline" icon="mdi:chart-bar">
        <Box sx={{ height: 160 }} role="img" aria-label="Events over time">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeline} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fill: theme.palette.text.secondary, fontSize: 11 }}
                stroke={theme.palette.divider}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: theme.palette.text.secondary, fontSize: 11 }}
                stroke={theme.palette.divider}
                width={32}
              />
              <Tooltip
                contentStyle={{
                  background: theme.palette.background.paper,
                  border: `1px solid ${theme.palette.divider}`,
                  fontSize: 12,
                }}
                cursor={{ fill: theme.palette.action.hover }}
              />
              <Bar
                dataKey="warning"
                name="Warning"
                stackId="t"
                fill={theme.palette.warning.main}
                isAnimationActive={false}
              />
              <Bar
                dataKey="normal"
                name="Normal"
                stackId="t"
                fill={theme.palette.text.disabled}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </Panel>
      <Box sx={twoColumns}>
        <Panel title="Most frequent reasons" icon="mdi:format-list-numbered">
          <CountList rows={reasons.map(r => ({ key: r.key, label: r.key, count: r.count }))} />
        </Panel>
        <Panel title="Objects with the most warnings" icon="mdi:alert-circle-outline">
          <CountList
            rows={objects.map(o => ({
              key: o.key,
              count: o.count,
              label: (
                <>
                  <Box component="span" sx={{ color: 'text.secondary' }}>
                    {o.kind}{' '}
                  </Box>
                  <ObjectName kind={o.kind} name={o.name} namespace={o.namespace} />
                  {o.namespace && (
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {' '}
                      {o.namespace}
                    </Box>
                  )}
                </>
              ),
            }))}
          />
        </Panel>
      </Box>
      <Panel title="Events" icon="mdi:format-list-bulleted">
        <DataTable<EventJson>
          rows={shown.slice(0, 500)}
          rowKey={e => e.metadata?.uid ?? `${eventTimeOf(e)}-${e.reason}-${e.involvedObject?.name}`}
          empty={events.data ? 'No event matches.' : 'Loading…'}
          maxHeight={560}
          columns={[
            { label: 'Last seen', render: e => age(new Date(eventTimeOf(e)).toISOString(), now) },
            {
              label: 'Type',
              render: e => (
                <Typography
                  variant="body2"
                  color={e.type === 'Warning' ? 'warning.main' : 'text.secondary'}
                  sx={{ fontWeight: 600 }}
                >
                  {e.type}
                </Typography>
              ),
            },
            { label: 'Reason', render: e => e.reason },
            {
              label: 'Object',
              render: e => (
                <>
                  <Box component="span" sx={{ color: 'text.secondary' }}>
                    {e.involvedObject?.kind}{' '}
                  </Box>
                  <ObjectName
                    kind={e.involvedObject?.kind}
                    name={e.involvedObject?.name}
                    namespace={e.involvedObject?.namespace}
                  />
                </>
              ),
            },
            { label: 'Namespace', render: e => e.involvedObject?.namespace ?? '—' },
            {
              label: 'Message',
              render: e => <Box sx={{ maxWidth: 520, wordBreak: 'break-word' }}>{e.message}</Box>,
            },
            { label: 'Count', align: 'right', render: e => occurrences(e) },
          ]}
        />
        {shown.length > 500 && (
          <Typography variant="caption" color="text.secondary">
            The newest 500 of {shown.length} are listed; narrow the filters to see the others.
          </Typography>
        )}
      </Panel>
    </DashboardShell>
  );
}
