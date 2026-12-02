/**
 * "Why is it not ready?": the reasons a pod, or a workload's pods, are not ready, from their
 * status and their recent warning events.
 */

export type FindingLevel = 'error' | 'warning';

export interface Finding {
  level: FindingLevel;
  title: string;
  detail?: string;
}

interface Condition {
  type?: string;
  status?: string;
  reason?: string;
  message?: string;
}

interface ContainerStatus {
  name?: string;
  ready?: boolean;
  restartCount?: number;
  state?: {
    waiting?: { reason?: string; message?: string };
    running?: { startedAt?: string };
    terminated?: { reason?: string; exitCode?: number; message?: string };
  };
  lastState?: { terminated?: { reason?: string; exitCode?: number } };
}

export interface ReadinessPod {
  metadata?: {
    name?: string;
    namespace?: string;
    creationTimestamp?: string;
    labels?: Record<string, string>;
  };
  spec?: { containers?: Array<{ name?: string; resources?: { limits?: Record<string, string> } }> };
  status?: {
    phase?: string;
    reason?: string;
    message?: string;
    conditions?: Condition[];
    containerStatuses?: ContainerStatus[];
    initContainerStatuses?: ContainerStatus[];
  };
}

export interface EventJson {
  type?: string;
  reason?: string;
  message?: string;
  count?: number;
  lastTimestamp?: string;
  eventTime?: string;
  involvedObject?: { kind?: string; name?: string; namespace?: string };
}

/** A container still being created after this long is reported. */
export const CREATING_GRACE_MS = 2 * 60 * 1000;

const PULL_ERRORS = new Set(['ImagePullBackOff', 'ErrImagePull', 'InvalidImageName']);
const CONFIG_ERRORS = new Set([
  'CreateContainerConfigError',
  'CreateContainerError',
  'RunContainerError',
]);
const MOUNT_EVENTS = new Set(['FailedMount', 'FailedAttachVolume', 'FailedCreatePodSandBox']);

const eventTime = (e: EventJson) => Date.parse(e.lastTimestamp || e.eventTime || '') || 0;

/** Warning events about one object, newest first, one per reason. */
export function eventsOf(events: EventJson[], kind: string, name: string): EventJson[] {
  const latest = new Map<string, EventJson>();
  for (const e of events) {
    if (
      e.type !== 'Warning' ||
      e.involvedObject?.kind !== kind ||
      e.involvedObject?.name !== name
    ) {
      continue;
    }
    const prev = latest.get(e.reason ?? '');
    if (!prev || eventTime(e) > eventTime(prev)) latest.set(e.reason ?? '', e);
  }
  return [...latest.values()].sort((a, b) => eventTime(b) - eventTime(a));
}

function isReady(pod: ReadinessPod): boolean {
  return !!pod.status?.conditions?.some(c => c.type === 'Ready' && c.status === 'True');
}

/** Why a pod is not ready; empty when it is ready or has completed. */
export function podFindings(
  pod: ReadinessPod,
  events: EventJson[] = [],
  now: number = Date.now()
): Finding[] {
  const status = pod.status ?? {};
  if (status.phase === 'Succeeded') return [];
  const findings: Finding[] = [];
  const podEvents = eventsOf(events, 'Pod', pod.metadata?.name ?? '');
  const event = (reasons: (r: string) => boolean) => podEvents.find(e => reasons(e.reason ?? ''));

  if (status.phase === 'Failed') {
    findings.push({
      level: 'error',
      title:
        status.reason === 'Evicted'
          ? 'Evicted'
          : `Failed${status.reason ? ` (${status.reason})` : ''}`,
      detail: status.message,
    });
    return findings;
  }

  const scheduled = status.conditions?.find(c => c.type === 'PodScheduled');
  if (scheduled?.status === 'False') {
    findings.push({
      level: 'error',
      title: 'Not scheduled',
      detail: scheduled.message || event(r => r === 'FailedScheduling')?.message,
    });
  }

  for (const c of status.initContainerStatuses ?? []) {
    const waiting = c.state?.waiting;
    const term = c.state?.terminated;
    if (waiting && waiting.reason !== 'PodInitializing') {
      findings.push({
        level: 'error',
        title: `Init container ${c.name}: ${waiting.reason}`,
        detail: waiting.message,
      });
    } else if (term && term.exitCode !== 0) {
      findings.push({
        level: 'error',
        title: `Init container ${c.name} failed (${term.reason || 'Error'}, exit code ${
          term.exitCode
        })`,
        detail: term.message,
      });
    }
  }

  const created = Date.parse(pod.metadata?.creationTimestamp ?? '');
  for (const c of status.containerStatuses ?? []) {
    const waiting = c.state?.waiting;
    const last = c.lastState?.terminated;
    if (waiting?.reason && PULL_ERRORS.has(waiting.reason)) {
      findings.push({
        level: 'error',
        title: `Container ${c.name}: the image cannot be pulled (${waiting.reason})`,
        detail: waiting.message || event(r => r === 'Failed')?.message,
      });
    } else if (waiting?.reason && CONFIG_ERRORS.has(waiting.reason)) {
      findings.push({
        level: 'error',
        title: `Container ${c.name}: ${waiting.reason}`,
        detail: waiting.message,
      });
    } else if (waiting?.reason === 'CrashLoopBackOff') {
      findings.push({
        level: 'error',
        title: `Container ${c.name} keeps crashing (restarted ${c.restartCount ?? 0} times)`,
        detail: last
          ? `Last exit: ${last.reason || 'Error'}, exit code ${last.exitCode}.${
              last.reason === 'OOMKilled' ? ' It ran out of memory: raise its memory limit.' : ''
            } Its previous logs show why.`
          : waiting.message,
      });
    } else if (waiting?.reason === 'ContainerCreating') {
      if (!Number.isNaN(created) && now - created > CREATING_GRACE_MS) {
        const mount = event(r => MOUNT_EVENTS.has(r));
        findings.push({
          level: 'warning',
          title: `Container ${c.name} is still being created`,
          detail: mount ? `${mount.reason}: ${mount.message}` : undefined,
        });
      }
    } else if (c.state?.running && !c.ready) {
      const probe = podEvents.find(
        e => e.reason === 'Unhealthy' && /readiness|startup/i.test(e.message ?? '')
      );
      findings.push({
        level: 'warning',
        title: `Container ${c.name} is running but not ready`,
        detail: probe?.message || 'Its readiness (or startup) probe does not pass yet.',
      });
    }
    if (!waiting && last?.reason === 'OOMKilled') {
      const limit = pod.spec?.containers?.find(x => x.name === c.name)?.resources?.limits?.memory;
      findings.push({
        level: 'warning',
        title: `Container ${c.name} was restarted after running out of memory`,
        detail: limit
          ? `Its memory limit is ${limit}.`
          : 'It has no memory limit; the node ran out.',
      });
    }
  }

  if (findings.length === 0 && !isReady(pod) && status.phase !== 'Succeeded') {
    const ready = status.conditions?.find(c => c.type === 'Ready');
    findings.push({
      level: 'warning',
      title: `Not ready${status.phase ? ` (${status.phase})` : ''}`,
      detail: ready?.message || podEvents[0]?.message,
    });
  }
  return findings;
}

export interface WorkloadJson {
  kind?: string;
  metadata?: { name?: string; namespace?: string };
  spec?: { replicas?: number; selector?: { matchLabels?: Record<string, string> } };
  status?: {
    replicas?: number;
    readyReplicas?: number;
    updatedReplicas?: number;
    numberReady?: number;
    desiredNumberScheduled?: number;
    conditions?: Condition[];
  };
}

export function selectsPod(workload: WorkloadJson, pod: ReadinessPod): boolean {
  const selector = workload.spec?.selector?.matchLabels;
  if (!selector || Object.keys(selector).length === 0) return false;
  return Object.entries(selector).every(([k, v]) => pod.metadata?.labels?.[k] === v);
}

export function workloadReady(workload: WorkloadJson): { ready: number; desired: number } {
  const s = workload.status ?? {};
  if (workload.kind === 'DaemonSet') {
    return { ready: s.numberReady ?? 0, desired: s.desiredNumberScheduled ?? 0 };
  }
  return { ready: s.readyReplicas ?? 0, desired: workload.spec?.replicas ?? 1 };
}

export interface PodGroup extends Finding {
  pods: string[];
}

/**
 * Why a workload is not ready: its own failing conditions and the findings of its pods, the same
 * finding across pods reported once with the pod names.
 */
export function workloadFindings(
  workload: WorkloadJson,
  pods: ReadinessPod[],
  events: EventJson[] = [],
  now: number = Date.now()
): PodGroup[] {
  const findings: PodGroup[] = [];
  for (const c of workload.status?.conditions ?? []) {
    if (c.type === 'ReplicaFailure' && c.status === 'True') {
      findings.push({
        level: 'error',
        title: `Pods cannot be created (${c.reason})`,
        detail: c.message,
        pods: [],
      });
    }
    if (c.type === 'Progressing' && c.status === 'False') {
      findings.push({
        level: 'error',
        title: `Rollout stalled (${c.reason})`,
        detail: c.message,
        pods: [],
      });
    }
  }
  const kind = workload.kind ?? '';
  for (const e of eventsOf(events, kind, workload.metadata?.name ?? '')) {
    if (e.reason === 'FailedCreate') {
      findings.push({
        level: 'error',
        title: 'Pods cannot be created',
        detail: e.message,
        pods: [],
      });
    }
  }
  const grouped = new Map<string, PodGroup>();
  for (const pod of pods.filter(p => selectsPod(workload, p))) {
    for (const f of podFindings(pod, events, now)) {
      // Group by title without the container-specific counts, so equal causes merge.
      const key = `${f.level}|${f.title.replace(/\(restarted \d+ times\)/, '')}`;
      const group = grouped.get(key) ?? { ...f, pods: [] };
      group.pods.push(pod.metadata?.name ?? '');
      grouped.set(key, group);
    }
  }
  findings.push(...grouped.values());
  return findings.sort((a, b) => Number(a.level !== 'error') - Number(b.level !== 'error'));
}
