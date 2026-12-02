/**
 * "Readiness" section of the Pod, Deployment, StatefulSet and DaemonSet pages: ready, or why not,
 * from the status and the recent warning events (refreshed every 15 seconds).
 */
import { Icon } from '@iconify/react';
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Typography } from '@mui/material';
import React from 'react';
import {
  EventJson,
  Finding,
  podFindings,
  PodGroup,
  ReadinessPod,
  workloadFindings,
  WorkloadJson,
  workloadReady,
} from './readiness';
import { useApiList } from './useApi';

export const READINESS_KINDS = ['Pod', 'Deployment', 'StatefulSet', 'DaemonSet'];

const REFRESH_MS = 15_000;

function selectorQuery(workload: WorkloadJson): string | null {
  const labels = workload.spec?.selector?.matchLabels;
  if (!labels || Object.keys(labels).length === 0) return null;
  return encodeURIComponent(
    Object.entries(labels)
      .map(([k, v]) => `${k}=${v}`)
      .join(',')
  );
}

function FindingRow({ finding }: { finding: Finding & { pods?: string[] } }) {
  const error = finding.level === 'error';
  const pods = finding.pods ?? [];
  return (
    <Box sx={{ display: 'flex', gap: 1.5, py: 1, borderBottom: 1, borderColor: 'divider' }}>
      <Box sx={{ color: error ? 'error.main' : 'warning.main', display: 'flex', mt: '2px' }}>
        <Icon icon={error ? 'mdi:alert-circle' : 'mdi:alert'} width={20} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {finding.title}
        </Typography>
        {finding.detail && (
          <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
            {finding.detail}
          </Typography>
        )}
        {pods.length > 0 && (
          <Typography variant="caption" color="text.secondary" component="div">
            {pods.length === 1 ? 'Pod' : `${pods.length} pods`}: {pods.slice(0, 5).join(', ')}
            {pods.length > 5 ? ', …' : ''}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

function Ready({ text }: { text: string }) {
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', color: 'success.main' }}>
      <Icon icon="mdi:check-circle" width={20} />
      <Typography variant="body2" color="text.primary">
        {text}
      </Typography>
    </Box>
  );
}

export function ReadinessSection({ json }: { json: WorkloadJson & ReadinessPod }) {
  const ns = encodeURIComponent(json.metadata?.namespace ?? '');
  const isPod = json.kind === 'Pod';
  const selector = isPod ? null : selectorQuery(json);
  const events = useApiList<EventJson>(
    `/api/v1/namespaces/${ns}/events?fieldSelector=${encodeURIComponent('type=Warning')}`,
    REFRESH_MS
  );
  const pods = useApiList<ReadinessPod>(
    selector ? `/api/v1/namespaces/${ns}/pods?labelSelector=${selector}` : null,
    REFRESH_MS
  );

  let body: React.ReactNode;
  if (isPod) {
    const findings = podFindings(json, events.data ?? []);
    body =
      findings.length === 0 ? (
        <Ready text={json.status?.phase === 'Succeeded' ? 'Completed.' : 'Ready.'} />
      ) : (
        findings.map((f, i) => <FindingRow key={i} finding={f} />)
      );
  } else {
    const { ready, desired } = workloadReady(json);
    const findings: PodGroup[] = workloadFindings(json, pods.data ?? [], events.data ?? []);
    body =
      findings.length === 0 && ready >= desired ? (
        <Ready text={`Ready: ${ready}/${desired} pods.`} />
      ) : (
        <>
          <Typography variant="body2" sx={{ mb: 0.5 }}>
            {ready}/{desired} pods ready.
          </Typography>
          {findings.map((f, i) => (
            <FindingRow key={i} finding={f} />
          ))}
          {findings.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              {pods.data === undefined
                ? 'Looking at the pods…'
                : 'No pod reports a problem; new pods may still be starting.'}
            </Typography>
          )}
        </>
      );
  }

  return (
    <SectionBox title="Readiness">
      <Box sx={{ px: 1, pb: 1 }}>{body}</Box>
    </SectionBox>
  );
}
