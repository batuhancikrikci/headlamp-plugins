/** Errors and warnings of a cluster, counted with the rules of the cluster overview. */
import {
  CLEAR_STATUS,
  Coverage,
  Issue,
  nodeIssues,
  NodeJson,
  podIssues,
  PodJson,
  workloadIssues,
  WorkloadJson,
} from '../overview/clusterHealth';

export interface ClusterStatus {
  errors: number;
  warnings: number;
}

export function clusterStatus(
  lists: {
    nodes?: NodeJson[];
    pods?: PodJson[];
    deployments?: WorkloadJson[];
    statefulSets?: WorkloadJson[];
    daemonSets?: WorkloadJson[];
  },
  now: number = Date.now()
): ClusterStatus {
  const issues: Issue[] = [
    ...(lists.nodes ?? []).flatMap(n => nodeIssues(n)),
    ...(lists.pods ?? []).flatMap(p => podIssues(p, now)),
    ...(lists.deployments ?? []).flatMap(w => workloadIssues('Deployment', w)),
    ...(lists.statefulSets ?? []).flatMap(w => workloadIssues('StatefulSet', w)),
    ...(lists.daemonSets ?? []).flatMap(w => workloadIssues('DaemonSet', w)),
  ];
  const errors = issues.filter(i => i.level === 'error').length;
  return { errors, warnings: issues.length - errors };
}

export function statusLabel(status: ClusterStatus, coverage: Coverage = 'full'): string {
  if (status.errors + status.warnings === 0) return CLEAR_STATUS[coverage];
  const part = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
  return [part(status.errors, 'error'), part(status.warnings, 'warning')]
    .filter(Boolean)
    .join(' · ');
}
