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

/**
 * An address managed clusters can reach the hub at: "https://<DNS name>:<port>", such as
 * https://api.hub.example.com:6443. IP addresses (the in-cluster service IP), single-label names
 * and in-cluster names (kubernetes.default, *.svc, *.cluster.local) are not, and neither are
 * addresses without a port or with a path.
 */
export function isExternalServer(server?: string): boolean {
  const match = /^https:\/\/([A-Za-z0-9.-]+):(\d{1,5})\/?$/.exec(server?.trim() || '');
  if (!match) return false;
  const host = match[1].toLowerCase().replace(/\.$/, '');
  const labels = host.split('.');
  const port = Number(match[2]);
  return (
    port > 0 &&
    port < 65536 &&
    labels.length >= 2 &&
    labels.every(label => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(label)) &&
    // The last label of a DNS name is not all digits; that is an IPv4 address.
    !/^\d+$/.test(labels[labels.length - 1]) &&
    !host.startsWith('kubernetes.default') &&
    !host.endsWith('.svc') &&
    !host.endsWith('.cluster.local')
  );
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
