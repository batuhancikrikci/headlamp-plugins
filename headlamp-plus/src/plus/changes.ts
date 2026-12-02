/**
 * Pure helpers of the recent changes page: when an object last changed, who changed it (the field
 * manager: kubectl, Helm, Argo CD, a controller…) and how, from metadata.managedFields.
 */

export interface ManagedField {
  manager?: string;
  operation?: string;
  time?: string;
  subresource?: string;
}

export interface ChangeObject {
  kind?: string;
  metadata?: {
    name?: string;
    namespace?: string;
    creationTimestamp?: string;
    managedFields?: ManagedField[];
  };
}

export interface Change {
  kind: string;
  name: string;
  namespace?: string;
  time: number;
  manager: string;
  operation: string;
  /** The change is the creation of the object. */
  created: boolean;
}

/** Field managers of Kubernetes' own controllers, hidden on request. */
const CONTROLLERS =
  /^(kube-controller-manager|kube-scheduler|kubelet|kube-apiserver|.*-controller(-manager)?|.*-operator)$/;

export function isControllerManager(manager: string): boolean {
  return CONTROLLERS.test(manager);
}

/** The latest change of an object to anything but its status. */
export function lastChange(object: ChangeObject): Change | undefined {
  const meta = object.metadata ?? {};
  const created = Date.parse(meta.creationTimestamp ?? '');
  let latest: ManagedField | undefined;
  for (const f of meta.managedFields ?? []) {
    if (f.subresource === 'status' || !f.time) continue;
    if (!latest || Date.parse(f.time) > Date.parse(latest.time ?? '')) latest = f;
  }
  const time = latest ? Date.parse(latest.time ?? '') : created;
  if (Number.isNaN(time)) return undefined;
  return {
    kind: object.kind ?? '',
    name: meta.name ?? '',
    namespace: meta.namespace,
    time,
    manager: latest?.manager ?? 'unknown',
    operation: latest?.operation ?? 'Create',
    created: !Number.isNaN(created) && Math.abs(time - created) < 5000,
  };
}

export interface ChangeFilter {
  sinceMs: number;
  namespace: string;
  manager: string;
  hideControllers: boolean;
}

export function recentChanges(
  objects: ChangeObject[],
  filter: ChangeFilter,
  now = Date.now()
): Change[] {
  return objects
    .map(lastChange)
    .filter((c): c is Change => !!c)
    .filter(
      c =>
        now - c.time <= filter.sinceMs &&
        (!filter.namespace || c.namespace === filter.namespace) &&
        (!filter.manager || c.manager === filter.manager) &&
        (!filter.hideControllers || !isControllerManager(c.manager))
    )
    .sort((a, b) => b.time - a.time);
}

export function managerCounts(changes: Change[]): Array<{ key: string; count: number }> {
  const counts = new Map<string, number>();
  for (const c of changes) counts.set(c.manager, (counts.get(c.manager) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

/** The kinds the page reads (Secrets are left out: listing them returns their data). */
export const CHANGE_SOURCES: Array<{ kind: string; path: string }> = [
  { kind: 'Deployment', path: '/apis/apps/v1/deployments' },
  { kind: 'StatefulSet', path: '/apis/apps/v1/statefulsets' },
  { kind: 'DaemonSet', path: '/apis/apps/v1/daemonsets' },
  { kind: 'CronJob', path: '/apis/batch/v1/cronjobs' },
  { kind: 'Service', path: '/api/v1/services' },
  { kind: 'ConfigMap', path: '/api/v1/configmaps' },
  { kind: 'PersistentVolumeClaim', path: '/api/v1/persistentvolumeclaims' },
  { kind: 'ServiceAccount', path: '/api/v1/serviceaccounts' },
  { kind: 'Namespace', path: '/api/v1/namespaces' },
  { kind: 'Ingress', path: '/apis/networking.k8s.io/v1/ingresses' },
  { kind: 'NetworkPolicy', path: '/apis/networking.k8s.io/v1/networkpolicies' },
  { kind: 'HorizontalPodAutoscaler', path: '/apis/autoscaling/v2/horizontalpodautoscalers' },
  { kind: 'Role', path: '/apis/rbac.authorization.k8s.io/v1/roles' },
  { kind: 'RoleBinding', path: '/apis/rbac.authorization.k8s.io/v1/rolebindings' },
  { kind: 'ClusterRole', path: '/apis/rbac.authorization.k8s.io/v1/clusterroles' },
  { kind: 'ClusterRoleBinding', path: '/apis/rbac.authorization.k8s.io/v1/clusterrolebindings' },
];
