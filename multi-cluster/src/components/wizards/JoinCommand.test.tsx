import { render, screen } from '@testing-library/react';

// The hub behind Headlamp's API proxy is the external dependency: its TokenRequest answer, its
// cluster-info ConfigMap and the address Headlamp connects to.
const hub = vi.hoisted(() => ({
  server: 'https://hub.example:6443' as string | undefined,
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
      if (path.includes('cluster-info')) {
        return {
          data: { kubeconfig: 'clusters:\n- cluster:\n    server: https://10.0.0.10:6443\n' },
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
  hub.token = { status: 200, value: 'tok-123' };
  hub.requests = [];
});

describe('JoinCommand', () => {
  it('fills in a new token and the hub address Headlamp connects to', async () => {
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/valid until/);
    const text = container.textContent || '';
    expect(text).toContain('--hub-token tok-123');
    expect(text).toContain('--hub-apiserver https://hub.example:6443');
    expect(text).toContain('--cluster-name edge-1');
    expect(hub.requests).toContainEqual({
      path: '/api/v1/namespaces/open-cluster-management/serviceaccounts/agent-registration-bootstrap/token',
      method: 'POST',
    });
    expect(hub.requests.some(r => r.path.includes('/secrets'))).toBe(false);
  });

  it('takes the address from cluster-info when Headlamp runs inside the hub', async () => {
    hub.server = 'https://kubernetes.default.svc';
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/cluster-info ConfigMap/);
    expect(container.textContent).toContain('--hub-apiserver https://10.0.0.10:6443');
  });

  it('keeps the placeholder and explains when no token can be created', async () => {
    hub.token = { status: 403, value: '' };
    const { container } = render(<JoinCommand name="edge-1" />);
    await screen.findByText(/may not create tokens/);
    expect(container.textContent).toContain('<token from "clusteradm get token" on the hub>');
  });
});
