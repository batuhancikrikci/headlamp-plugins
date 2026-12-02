/** Pure helpers of the extra column of Headlamp's Pods table: why a container restarted last. */

export interface PodSpecLike {
  metadata?: { name?: string; namespace?: string };
  status?: {
    containerStatuses?: Array<{
      name?: string;
      restartCount?: number;
      lastState?: { terminated?: { reason?: string; exitCode?: number; finishedAt?: string } };
    }>;
  };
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
