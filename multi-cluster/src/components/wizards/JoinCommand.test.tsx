import { render, screen } from '@testing-library/react';

// The hub behind Headlamp's API proxy is the external dependency: its TokenRequest answer, its
// cluster-info ConfigMap and the address Headlamp connects to.
const hub = vi.hoisted(() => ({
  server: 'https://hub.example:6443' as string | undefined,
  clusterInfo: 'https://api.hub.example:6443' as string | undefined,
  token: { status: 200 as number, value: 'tok-123' },
  requests: [] as Array<{ path: string; method?: string }>,
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: async (path: string, opts: { method?: string } = {}) => {
      hub.requests.push({ path, method: opts.method });
      if (path.endsWith('/token')) {
        if (hub.token.status !== 200)
          throw Object.assign(new Error('x'), { status: hub.token.status });
        return { status: { token: hub.token.value, expirationTimestamp: '2099-01-01T00:00:00Z' } };
      }
      if (path.includes('cluster-info') && hub.clusterInfo) {
        return {
          data: { kubeconfig: `clusters:\n- cluster:\n    server: ${hub.clusterInfo}\n` },
        };
      }
      throw Object.assign(new Error('not found'), { status: 404 });
    },
  },
  K8s: { useClustersConf: () => ({ hub: { server: hub.server } }) },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({ getCluster: () => 'hub' }));

import { JoinCommand } from './JoinCommand';

beforeEach(() => {
  hub.server = 'https://hub.example:6443';
  hub.clusterInfo = 'https://api.hub.example:6443';
  hub.token = { status: 200, value: 'tok-123' };
  hub.requests = [];
});

describe('JoinCommand', () => {
  it('fills in a new token and the hub address from cluster-info', async () => {
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/valid until/);
    const text = container.textContent || '';
    expect(text).toContain('--hub-token tok-123');
    expect(text).toContain('--hub-apiserver https://api.hub.example:6443');
    expect(text).toContain('--cluster-name edge-1');
    expect(text).toContain('cluster-info ConfigMap');
    expect(hub.requests).toContainEqual({
      path: '/api/v1/namespaces/open-cluster-management/serviceaccounts/agent-registration-bootstrap/token',
      method: 'POST',
    });
    expect(hub.requests.some(r => r.path.includes('/secrets'))).toBe(false);
  });

  it('prefers cluster-info also when Headlamp connects through an in-cluster address', async () => {
    hub.server = 'https://10.96.0.1:443';
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/valid until/);
    expect(container.textContent).toContain('--hub-apiserver https://api.hub.example:6443');
  });

  it('falls back to the address Headlamp connects to without cluster-info', async () => {
    hub.clusterInfo = undefined;
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/the address Headlamp connects to/);
    expect(container.textContent).toContain('--hub-apiserver https://hub.example:6443');
  });

  it('keeps a placeholder without an https://<DNS name>:<port> address', async () => {
    for (const [clusterInfo, server] of [
      [undefined, 'https://kubernetes.default.svc'],
      ['https://10.0.0.10:6443', 'https://10.96.0.1:443'],
      ['https://kubernetes.default.svc:443', undefined],
    ]) {
      hub.clusterInfo = clusterInfo;
      hub.server = server;
      const { container, unmount } = render(<JoinCommand name="edge-1" />);
      await screen.findByText(/No hub API server address/);
      expect(container.textContent).toContain('--hub-apiserver <hub API server URL>');
      unmount();
    }
  });

  it('skips an IP address in cluster-info for the address Headlamp connects to', async () => {
    hub.clusterInfo = 'https://10.0.0.10:6443';
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/the address Headlamp connects to/);
    expect(container.textContent).toContain('--hub-apiserver https://hub.example:6443');
  });

  it('keeps the placeholder and explains when no token can be created', async () => {
    hub.token = { status: 403, value: '' };
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/may not create tokens/);
    expect(container.textContent).toContain('<token from "clusteradm get token" on the hub>');
  });
});
