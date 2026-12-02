/**
 * What the join command of a new managed cluster needs from the hub, found the way
 * `clusteradm get token` does it: a token of the bootstrap ServiceAccount from the TokenRequest
 * API (no Secret is read) and the API server address the hub is reached at.
 */
import * as yaml from 'js-yaml';

/** The ServiceAccount `clusteradm init` creates for joining clusters. */
export const BOOTSTRAP_SA = {
  namespace: 'open-cluster-management',
  name: 'agent-registration-bootstrap',
};

/** Lifetime of the token, as `clusteradm get token` asks for it. */
export const TOKEN_SECONDS = 3600;

export const TOKEN_REQUEST_PATH = `/api/v1/namespaces/${BOOTSTRAP_SA.namespace}/serviceaccounts/${BOOTSTRAP_SA.name}/token`;

export const CLUSTER_INFO_PATH = '/api/v1/namespaces/kube-public/configmaps/cluster-info';

export const TOKEN_REQUEST_BODY = {
  apiVersion: 'authentication.k8s.io/v1',
  kind: 'TokenRequest',
  spec: { expirationSeconds: TOKEN_SECONDS },
};

/** An address only reachable from inside the hub (Headlamp running in the cluster). */
export function isInClusterServer(server?: string): boolean {
  if (!server) return true;
  try {
    const host = new URL(server).hostname;
    return host === 'kubernetes' || host.startsWith('kubernetes.default');
  } catch {
    return true;
  }
}

/** The API server address in the kubeconfig of the kube-public/cluster-info ConfigMap. */
export function serverFromClusterInfo(configMap?: {
  data?: Record<string, string>;
}): string | undefined {
  const text = configMap?.data?.kubeconfig;
  if (!text) return undefined;
  try {
    const config = yaml.load(text) as { clusters?: Array<{ cluster?: { server?: string } }> };
    return config?.clusters?.[0]?.cluster?.server || undefined;
  } catch {
    return undefined;
  }
}

/** Why the token could not be created, in words. */
export function tokenError(status?: number): string {
  if (status === 404) {
    return `The ServiceAccount ${BOOTSTRAP_SA.namespace}/${BOOTSTRAP_SA.name} does not exist; "clusteradm init" creates it.`;
  }
  if (status === 403) {
    return `Your user may not create tokens for ${BOOTSTRAP_SA.namespace}/${BOOTSTRAP_SA.name} (create on serviceaccounts/token).`;
  }
  return 'The token could not be created.';
}
