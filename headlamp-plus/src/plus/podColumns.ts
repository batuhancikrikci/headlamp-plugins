/**
 * Pure helpers of the extra columns of Headlamp's Pods table: what a pod requests, how its use is
 * written, and why its containers restarted last.
 */
import { parseCpu, parseMemory } from '../overview/clusterHealth';

export interface Usage {
  cpu: number;
  memory: number;
}

export interface PodSpecLike {
  metadata?: { name?: string; namespace?: string };
  spec?: {
    containers?: Array<{ resources?: { requests?: Record<string, string> } }>;
  };
  status?: {
    containerStatuses?: Array<{
      name?: string;
      restartCount?: number;
      lastState?: { terminated?: { reason?: string; exitCode?: number; finishedAt?: string } };
    }>;
  };
}

export const podKey = (namespace?: string, name?: string) => `${namespace ?? ''}/${name ?? ''}`;

/** Requests of the pod's containers (init containers do not hold resources once done). */
export function podRequests(pod: PodSpecLike): Usage {
  return (pod.spec?.containers ?? []).reduce(
    (sum, c) => ({
      cpu: sum.cpu + parseCpu(c.resources?.requests?.cpu),
      memory: sum.memory + parseMemory(c.resources?.requests?.memory),
    }),
    { cpu: 0, memory: 0 }
  );
}

/** "250m" below one core, "1.25" above. */
export function formatCpu(cores: number): string {
  if (cores < 1) return `${Math.round(cores * 1000)}m`;
  return cores.toFixed(2).replace(/\.?0+$/, '');
}

/** "512Mi", "1.5Gi". */
export function formatMemory(bytes: number): string {
  const mi = bytes / 2 ** 20;
  if (mi < 1024) return `${Math.round(mi)}Mi`;
  return `${(mi / 1024).toFixed(1).replace(/\.0$/, '')}Gi`;
}

export interface LastRestart {
  container: string;
  reason: string;
  exitCode?: number;
  finishedAt?: string;
}

/** The most recent termination of a container that was restarted. */
export function lastRestart(pod: PodSpecLike): LastRestart | undefined {
  let latest: LastRestart | undefined;
  for (const status of pod.status?.containerStatuses ?? []) {
    const term = status.lastState?.terminated;
    if (!term || !(status.restartCount ?? 0)) continue;
    const candidate = {
      container: status.name ?? '',
      reason: term.reason || 'Terminated',
      exitCode: term.exitCode,
      finishedAt: term.finishedAt,
    };
    if (!latest || Date.parse(candidate.finishedAt ?? '') > Date.parse(latest.finishedAt ?? '')) {
      latest = candidate;
    }
  }
  return latest;
}

/** Pod usage keyed "namespace/name", from the metrics API's pod list. */
export function usageByPod(
  items: Array<{
    metadata?: { name?: string; namespace?: string };
    containers?: Array<{ usage?: { cpu?: string; memory?: string } }>;
  }>
): Map<string, Usage> {
  return new Map(
    items.map(m => [
      podKey(m.metadata?.namespace, m.metadata?.name),
      {
        cpu: (m.containers ?? []).reduce((s, c) => s + parseCpu(c.usage?.cpu), 0),
        memory: (m.containers ?? []).reduce((s, c) => s + parseMemory(c.usage?.memory), 0),
      },
    ])
  );
}
