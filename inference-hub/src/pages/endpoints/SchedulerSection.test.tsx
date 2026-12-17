import { render, screen } from '@testing-library/react';
import React from 'react';
import { DEFAULT_FLOW_CONTROL, strategyConfig } from '../../resources/eppConfig';
import { SchedulerSection } from './SchedulerSection';

const prom = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('../../hooks/usePromQuery', () => ({ usePromInstant: () => prom.result }));

vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  SimpleTable: ({
    data,
    columns,
  }: {
    data: unknown[];
    columns: Array<{ label: string; getter: (row: unknown) => React.ReactNode }>;
  }) => (
    <table>
      <tbody>
        {data.map((row, i) => (
          <tr key={i}>
            {columns.map(c => (
              <td key={c.label}>{c.getter(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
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

const flowing = {
  metadata: { name: 'q', namespace: 'ai' },
  spec: {
    router: {
      scheduler: { config: { inline: strategyConfig('load', '1.1.0', DEFAULT_FLOW_CONTROL) } },
    },
  } as any,
  status: { router: { scheduler: { inferencePool: { name: 'q-inference-pool' } } } },
};
const sample = (value: string, metric: Record<string, string> = {}) => ({
  metric,
  value: [0, value] as [number, string],
});

describe('SchedulerSection', () => {
  beforeEach(() => {
    prom.result = { prometheus: { status: 'off' }, loading: false };
  });

  it('shows the queue and the refused requests of every class', () => {
    prom.result = {
      prometheus: { status: 'ready' },
      loading: false,
      data: {
        saturation: [sample('1.2')],
        waiting: [sample('7', { priority: '-10' })],
        outcomes: [
          sample('30', { priority: '100', outcome: 'Dispatched' }),
          sample('6', { priority: '-10', outcome: 'Dispatched' }),
          sample('4', { priority: '-10', outcome: 'EvictedTTL' }),
        ],
        wait: [sample('0.25', { priority: '100' }), sample('60', { priority: '-10' })],
      },
    };
    render(<SchedulerSection llm={flowing} />);
    expect(screen.getByText('120%')).toBeTruthy();
    const rows = screen
      .getAllByRole('row')
      .map(r => Array.from(r.children).map(c => c.textContent));
    expect(rows).toEqual([
      ['Critical (100)', '0', '30 (75%)', '250 ms', '0', '0', '0', '0'],
      ['Standard (0)', '0', '0 (0%)', '—', '0', '0', '0', '0'],
      ['Batch (-10)', '7', '10 (25%)', '60 s or more', '0', '4', '0', '0'],
    ]);
    expect(screen.queryByText(/ran at priority 0, although/)).toBeNull();
  });

  it('says when the classes are not used, and when there are no metrics', () => {
    const data = {
      saturation: [sample('0.1')],
      waiting: [],
      outcomes: [sample('12', { priority: '0', outcome: 'Dispatched' })],
      wait: [],
    };
    prom.result = { prometheus: { status: 'ready' }, loading: false, data };
    const { unmount } = render(<SchedulerSection llm={flowing} />);
    expect(screen.getByText(/ran at priority 0, although/)).toBeTruthy();
    unmount();
    prom.result = { ...prom.result, data: { saturation: [], waiting: [], outcomes: [], wait: [] } };
    render(<SchedulerSection llm={flowing} />);
    expect(screen.getByText(/no flow control metrics of this scheduler/)).toBeTruthy();
  });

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
