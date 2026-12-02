/**
 * Extra columns of Headlamp's Pods table: CPU and memory used against the request (metrics API),
 * and the reason of the last container restart.
 */
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';
import { Box, Tooltip, Typography } from '@mui/material';
import React from 'react';
import { usageTone } from '../overview/clusterHealth';
import {
  formatCpu,
  formatMemory,
  lastRestart,
  podKey,
  podRequests,
  PodSpecLike,
  Usage,
} from './podColumns';
import { currentUsage, usePodUsage } from './podMetricsStore';

interface Row {
  jsonData: PodSpecLike;
}

const keyOf = (pod: Row) => podKey(pod.jsonData.metadata?.namespace, pod.jsonData.metadata?.name);

function UsageCell({ pod, resource }: { pod: Row; resource: keyof Usage }) {
  const cluster = K8s.useCluster() || '';
  const { data, failed } = usePodUsage(cluster);
  const used = data?.get(keyOf(pod))?.[resource];
  const requested = podRequests(pod.jsonData)[resource];
  const format = resource === 'cpu' ? formatCpu : formatMemory;
  if (used === undefined) {
    return (
      <Typography variant="body2" color="text.secondary">
        {failed ? '—' : data ? '-' : '…'}
      </Typography>
    );
  }
  const tone = requested > 0 ? usageTone(used, requested) : undefined;
  return (
    <Tooltip
      title={
        requested > 0
          ? `${format(used)} used of ${format(requested)} requested (${Math.round(
              (used / requested) * 100
            )}%)`
          : `${format(used)} used; no request`
      }
    >
      <Box sx={{ minWidth: 72 }}>
        <Typography variant="body2" component="div" sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {format(used)}
          {requested > 0 && (
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {' '}
              / {format(requested)}
            </Box>
          )}
        </Typography>
        {requested > 0 && (
          <Box sx={{ height: 3, borderRadius: 2, bgcolor: 'action.hover', mt: 0.25 }}>
            <Box
              sx={{
                height: '100%',
                borderRadius: 2,
                width: `${Math.min(100, (used / requested) * 100)}%`,
                bgcolor: `${tone}.main`,
              }}
            />
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

function RestartCell({ pod }: { pod: Row }) {
  const last = lastRestart(pod.jsonData);
  if (!last) return <>-</>;
  const bad = last.reason === 'OOMKilled' || (last.exitCode ?? 0) !== 0;
  return (
    <Tooltip
      title={`Container ${last.container}${
        last.finishedAt ? `, ${new Date(last.finishedAt).toLocaleString()}` : ''
      }`}
    >
      <Typography variant="body2" color={bad ? 'error.main' : 'text.primary'} noWrap>
        {last.reason}
        {last.exitCode !== undefined ? ` (${last.exitCode})` : ''}
      </Typography>
    </Tooltip>
  );
}

const usage = (pod: Row, resource: keyof Usage) =>
  currentUsage(getCluster() || '', keyOf(pod))?.[resource] ?? -1;

/** Columns added to the table with the id "headlamp-pods". */
export function podTableColumns() {
  return [
    {
      id: 'headlamp-plus-cpu',
      label: 'CPU',
      gridTemplate: 'min-content',
      getValue: (pod: Row) => usage(pod, 'cpu'),
      render: (pod: Row) => <UsageCell pod={pod} resource="cpu" />,
    },
    {
      id: 'headlamp-plus-memory',
      label: 'Memory',
      gridTemplate: 'min-content',
      getValue: (pod: Row) => usage(pod, 'memory'),
      render: (pod: Row) => <UsageCell pod={pod} resource="memory" />,
    },
    {
      id: 'headlamp-plus-last-restart',
      label: 'Last restart',
      gridTemplate: 'min-content',
      getValue: (pod: Row) => lastRestart(pod.jsonData)?.reason ?? '',
      render: (pod: Row) => <RestartCell pod={pod} />,
    },
  ];
}
