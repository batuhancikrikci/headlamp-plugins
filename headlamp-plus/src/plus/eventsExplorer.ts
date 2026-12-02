/** Pure helpers of the events explorer: filtering, grouping and the timeline buckets. */
import { eventTimeOf, occurrences, WarningEvent } from './warnings';

export type EventJson = WarningEvent;

export interface EventFilter {
  type: '' | 'Warning' | 'Normal';
  namespace: string;
  search: string;
  /** Only events of the last `sinceMs`. */
  sinceMs: number;
}

export function filterEvents(
  events: EventJson[],
  filter: EventFilter,
  now = Date.now()
): EventJson[] {
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  return events
    .filter(e => {
      if (filter.type && e.type !== filter.type) return false;
      if (filter.namespace && e.involvedObject?.namespace !== filter.namespace) return false;
      if (now - eventTimeOf(e) > filter.sinceMs) return false;
      const text =
        `${e.reason} ${e.message} ${e.involvedObject?.kind} ${e.involvedObject?.name} ${e.involvedObject?.namespace}`.toLowerCase();
      return words.every(w => text.includes(w));
    })
    .sort((a, b) => eventTimeOf(b) - eventTimeOf(a));
}

export interface Count {
  key: string;
  count: number;
  warning: boolean;
}

/** The reasons with the most occurrences. */
export function topReasons(events: EventJson[], limit = 8): Count[] {
  const counts = new Map<string, Count>();
  for (const e of events) {
    const key = e.reason || '(no reason)';
    const c = counts.get(key) ?? { key, count: 0, warning: false };
    c.count += occurrences(e);
    c.warning = c.warning || e.type === 'Warning';
    counts.set(key, c);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export interface ObjectCount extends Count {
  kind: string;
  name: string;
  namespace?: string;
}

/** The objects with the most occurrences of warnings. */
export function topObjects(events: EventJson[], limit = 8): ObjectCount[] {
  const counts = new Map<string, ObjectCount>();
  for (const e of events.filter(x => x.type === 'Warning')) {
    const o = e.involvedObject ?? {};
    const key = `${o.kind}/${o.namespace ?? ''}/${o.name}`;
    const c = counts.get(key) ?? {
      key,
      kind: o.kind ?? '',
      name: o.name ?? '',
      namespace: o.namespace,
      count: 0,
      warning: true,
    };
    c.count += occurrences(e);
    counts.set(key, c);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export interface Bucket {
  start: number;
  warning: number;
  normal: number;
}

/** Events per time bucket over the last `rangeMs`, oldest first. */
export function buckets(
  events: EventJson[],
  rangeMs: number,
  count = 24,
  now = Date.now()
): Bucket[] {
  const size = rangeMs / count;
  const start = now - rangeMs;
  const out: Bucket[] = Array.from({ length: count }, (_, i) => ({
    start: start + i * size,
    warning: 0,
    normal: 0,
  }));
  for (const e of events) {
    const i = Math.floor((eventTimeOf(e) - start) / size);
    if (i < 0 || i >= count) continue;
    if (e.type === 'Warning') out[i].warning += 1;
    else out[i].normal += 1;
  }
  return out;
}

/** Headlamp route of an object's details page, for the kinds that have one. */
const ROUTES: Record<string, string> = {
  Pod: 'Pod',
  Deployment: 'Deployment',
  StatefulSet: 'StatefulSet',
  DaemonSet: 'DaemonSet',
  Job: 'Job',
  CronJob: 'CronJob',
  Node: 'node',
  Service: 'service',
  PersistentVolumeClaim: 'persistentVolumeClaim',
  PersistentVolume: 'persistentVolume',
  Ingress: 'ingress',
  Namespace: 'namespace',
  ReplicaSet: 'ReplicaSet',
  ConfigMap: 'configMap',
  HorizontalPodAutoscaler: 'horizontalPodAutoscaler',
  NetworkPolicy: 'networkPolicy',
  ServiceAccount: 'serviceAccount',
  Role: 'role',
  RoleBinding: 'roleBinding',
  ClusterRole: 'clusterrole',
  ClusterRoleBinding: 'clusterRoleBinding',
};

export function routeOf(
  kind?: string,
  name?: string,
  namespace?: string
): { route: string; params: Record<string, string> } | undefined {
  const route = kind ? ROUTES[kind] : undefined;
  if (!route || !name) return undefined;
  return { route, params: namespace ? { namespace, name } : { name } };
}
