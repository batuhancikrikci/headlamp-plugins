import { render, screen } from '@testing-library/react';
import React from 'react';
import { DEFAULT_FLOW_CONTROL, strategyConfig } from '../../resources/eppConfig';
import { SchedulerSection } from './SchedulerSection';

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SectionBox: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
  NameValueTable: ({
    rows,
  }: {
    rows: Array<{ name: string; value: React.ReactNode; hide?: boolean }>;
  }) => (
    <dl>
      {rows
        .filter(r => !r.hide)
        .map(r => (
          <React.Fragment key={r.name}>
            <dt>{r.name}</dt>
            <dd>{r.value}</dd>
          </React.Fragment>
        ))}
    </dl>
  ),
}));
vi.mock('../../hooks/useCluster', () => ({ useCurrentCluster: () => 'c1' }));
vi.mock('../../hooks/useSchedulerEnv', () => ({
  useSchedulerEnv: () => ({
    eppVersion: '1.1.0',
    source: { namespace: 'kserve', name: 'kserve-config-llm-scheduler' },
    loading: false,
  }),
}));
vi.mock('../../hooks/useLive', () => ({
  useResourceList: () => ({
    items: [
      {
        metadata: { name: 'q-batch', namespace: 'ai' },
        spec: { priority: -10, poolRefs: [{ name: 'q-inference-pool' }] },
      },
      {
        metadata: { name: 'q-critical', namespace: 'ai' },
        spec: { priority: 100, poolRefs: [{ name: 'q-inference-pool' }] },
      },
      {
        metadata: { name: 'other', namespace: 'ai' },
        spec: { priority: 5, poolRefs: [{ name: 'other-pool' }] },
      },
    ],
    loading: false,
    notInstalled: false,
  }),
}));

describe('SchedulerSection', () => {
  it('shows the strategy, flow control and the priority classes of the pool', () => {
    render(
      <SchedulerSection
        llm={{
          metadata: { name: 'q', namespace: 'ai' },
          spec: {
            router: {
              scheduler: {
                config: { inline: strategyConfig('load', '1.1.0', DEFAULT_FLOW_CONTROL) },
                replicas: 2,
              },
            },
          } as any,
          status: {
            router: { scheduler: { inferencePool: { name: 'q-inference-pool' } } },
            workloads: { scheduler: { readyReplicas: 1 } },
          },
        }}
      />
    );
    expect(screen.getByText('Least busy server')).toBeTruthy();
    expect(screen.getByText('Enabled (from the spec)')).toBeTruthy();
    expect(screen.getByText(/1 ready of 2/)).toBeTruthy();
    expect(screen.getByText(/One scheduler is active; the others stand by/)).toBeTruthy();
    expect(screen.getByText('1.1.0, from kserve/kserve-config-llm-scheduler')).toBeTruthy();
    const classes = screen.getAllByText(/^q-/).map(e => e.textContent);
    expect(classes).toEqual(['q-critical', 'q-batch']);
    expect(screen.queryByText('other')).toBeNull();
    expect(screen.getByText(/x-llm-d-inference-objective/)).toBeTruthy();
  });

  it('renders nothing without the scheduler', () => {
    const { container } = render(
      <SchedulerSection llm={{ metadata: { name: 'q', namespace: 'ai' }, spec: {} }} />
    );
    expect(container.innerHTML).toBe('');
  });
});
