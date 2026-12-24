import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// The cluster behind Headlamp's API proxy is the external dependency: each list path answers
// from a fixture, any other path is empty.
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const fixtures = vi.hoisted(() => ({
  data: {} as Record<string, unknown[]>,
  allowed: [] as string[],
  forbidden: (() => false) as (path: string) => boolean,
}));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: async (path: string) => {
      if (fixtures.forbidden(path)) throw Object.assign(new Error('forbidden'), { status: 403 });
      const key = Object.keys(fixtures.data).find(p => path === p || path.startsWith(`${p}?`));
      return { items: key ? fixtures.data[key] : [] };
    },
  },
  K8s: { useCluster: () => 'test', cluster: { getAllowedNamespaces: () => fixtures.allowed } },
  Router: { createRouteURL: (name: string) => `/c/test/${name}` },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({ Link: () => null }));

import { ChangesPage } from './ChangesPage';
import { ImagesPage } from './ImagesPage';
import { QuotasPage } from './QuotasPage';

const inRouter = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);

beforeEach(() => {
  fixtures.allowed = [];
  fixtures.forbidden = () => false;
  fixtures.data = {
    '/api/v1/pods': [
      {
        metadata: { namespace: 'shop', name: 'web-1' },
        spec: { containers: [{ name: 'app', image: 'nginx' }] },
        status: { phase: 'Running' },
      },
    ],
    '/api/v1/resourcequotas': [
      {
        metadata: { namespace: 'team', name: 'compute' },
        status: { hard: { 'requests.cpu': '4' }, used: { 'requests.cpu': '3.8' } },
      },
    ],
    '/apis/apps/v1/deployments': [
      {
        metadata: {
          namespace: 'shop',
          name: 'web',
          creationTimestamp: ago(600),
          managedFields: [{ manager: 'kubectl-edit', operation: 'Update', time: ago(10) }],
        },
      },
    ],
  };
});

describe('Headlamp Plus pages', () => {
  it('Images flags an untagged image', async () => {
    inRouter(<ImagesPage />);
    expect(await screen.findByText('No tag (latest)')).toBeTruthy();
    expect(screen.getAllByText('docker.io').length).toBeGreaterThan(0);
  });

  it('Quotas shows a nearly full quota and a namespace without one', async () => {
    inRouter(<QuotasPage />);
    expect(await screen.findByText('95%')).toBeTruthy();
    expect(screen.getByText('Namespaces without quota')).toBeTruthy();
  });

  it('Recent changes names who changed what', async () => {
    inRouter(<ChangesPage />);
    expect(await screen.findAllByText('kubectl-edit')).toBeTruthy();
    expect(screen.getByText('web')).toBeTruthy();
  });

  it('read the allowed namespaces of a user who may not list the whole cluster', async () => {
    fixtures.allowed = ['shop'];
    fixtures.forbidden = path => !path.includes('/namespaces/');
    fixtures.data = {
      '/api/v1/namespaces/shop/pods': fixtures.data['/api/v1/pods'],
      '/apis/apps/v1/namespaces/shop/deployments': fixtures.data['/apis/apps/v1/deployments'],
    };
    const images = inRouter(<ImagesPage />);
    expect(await screen.findByText('No tag (latest)')).toBeTruthy();
    images.unmount();
    inRouter(<ChangesPage />);
    expect(await screen.findByText('web')).toBeTruthy();
    // Kinds without a namespace stay unreadable and are named.
    expect(
      screen.getByText(/not allowed to list some resources \(Namespace, ClusterRole/)
    ).toBeTruthy();
  });

  it('are not healthy when nothing could be read', async () => {
    fixtures.forbidden = () => true;
    inRouter(<ImagesPage />);
    expect(await screen.findByText('Unknown')).toBeTruthy();
    expect(screen.queryByText('Healthy')).toBeNull();
  });
});
