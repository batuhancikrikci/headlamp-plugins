/**
 * App bar chip with the errors and warnings of the current cluster (same rules as the cluster
 * overview), read once a minute; a click opens the cluster overview.
 */
import { Icon } from '@iconify/react';
import { K8s, Router } from '@kinvolk/headlamp-plugin/lib';
import { Chip, Tooltip } from '@mui/material';
import React from 'react';
import { useHistory } from 'react-router-dom';
import { NodeJson, PodJson, WorkloadJson } from '../overview/clusterHealth';
import { clusterStatus, statusLabel } from './clusterStatus';
import { listStatus, useApiList } from './useApi';

const MINUTE = 60_000;

function ClusterHealthChip() {
  const history = useHistory();
  const nodes = useApiList<NodeJson>('/api/v1/nodes', MINUTE);
  const pods = useApiList<PodJson>('/api/v1/pods', MINUTE);
  const deployments = useApiList<WorkloadJson>('/apis/apps/v1/deployments', MINUTE);
  const statefulSets = useApiList<WorkloadJson>('/apis/apps/v1/statefulsets', MINUTE);
  const daemonSets = useApiList<WorkloadJson>('/apis/apps/v1/daemonsets', MINUTE);
  if (nodes.data === undefined || pods.data === undefined) return null;
  const { forbidden, failed, coverage } = listStatus([
    ['Nodes', nodes],
    ['Pods', pods],
    ['Deployments', deployments],
    ['Stateful Sets', statefulSets],
    ['Daemon Sets', daemonSets],
  ]);
  const status = clusterStatus({
    nodes: nodes.data ?? [],
    pods: pods.data ?? [],
    deployments: deployments.data ?? [],
    statefulSets: statefulSets.data ?? [],
    daemonSets: daemonSets.data ?? [],
  });
  const tone = status.errors
    ? 'error'
    : status.warnings
    ? 'warning'
    : coverage === 'full'
    ? 'success'
    : 'default';
  const unread = [...forbidden, ...failed];
  return (
    <Tooltip
      title={`Cluster health (checked every minute). ${
        unread.length > 0 ? `Could not read: ${unread.join(', ')}. ` : ''
      }Opens the cluster overview.`}
    >
      <Chip
        size="small"
        variant="outlined"
        color={tone}
        icon={
          <Icon
            icon={
              tone === 'success'
                ? 'mdi:check-circle'
                : tone === 'default'
                ? 'mdi:help-circle'
                : 'mdi:alert-circle'
            }
            width={16}
          />
        }
        label={statusLabel(status, coverage)}
        onClick={() => history.push(Router.createRouteURL('Cluster'))}
        sx={{ mx: 1, fontWeight: 600 }}
      />
    </Tooltip>
  );
}

/** Shown only while a cluster is open. */
export function HealthChip() {
  const cluster = K8s.useCluster();
  if (!cluster) return null;
  return <ClusterHealthChip key={cluster} />;
}
