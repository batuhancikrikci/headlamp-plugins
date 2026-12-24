import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// The cluster's event list behind Headlamp's API proxy is the external dependency.
const now = Date.now();
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: async () => ({
      items: [
        {
          type: 'Warning',
          reason: 'BackOff',
          message: 'Back-off restarting failed container',
          count: 3,
          lastTimestamp: new Date(now - 60_000).toISOString(),
          involvedObject: { kind: 'Pod', name: 'web-1', namespace: 'shop' },
        },
      ],
    }),
  },
  K8s: { useCluster: () => 'test', cluster: { getAllowedNamespaces: () => [] } },
  Router: { createRouteURL: (name: string) => `/c/test/${name}` },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({ Link: () => null }));
vi.mock('recharts', async importOriginal => {
  const actual = await importOriginal<typeof import('recharts')>();
  const Passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ...actual,
    ResponsiveContainer: Passthrough,
    BarChart: Passthrough,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
  };
});

import { EventsPage } from './EventsPage';

describe('EventsPage', () => {
  it('lists the events with the noisiest objects', async () => {
    render(
      <MemoryRouter>
        <EventsPage />
      </MemoryRouter>
    );
    expect(await screen.findByText('Back-off restarting failed container')).toBeTruthy();
    expect(screen.getAllByText('web-1').length).toBeGreaterThan(1);
    expect(screen.getAllByText('BackOff').length).toBeGreaterThan(1);
  });
});
