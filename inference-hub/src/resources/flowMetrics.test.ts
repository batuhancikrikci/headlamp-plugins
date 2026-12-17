import { classesUnused, classTraffic, flowQueries } from './flowMetrics';

const sample = (value: string, metric: Record<string, string>) => ({
  metric,
  value: [0, value] as [number, string],
});

describe('flowQueries', () => {
  it('selects the pool and the saturation that holds requests back', () => {
    const q = flowQueries('ai', 'q-inference-pool');
    expect(q.saturation).toBe(
      'max(llm_d_epp_flow_control_pool_saturation{namespace="ai",inference_pool="q-inference-pool",stage=~"effective|"})'
    );
    expect(q.outcomes).toContain('_count{namespace="ai",inference_pool="q-inference-pool"}[1h]');
    expect(q.wait).toContain('outcome="Dispatched"');
  });
});

describe('classTraffic', () => {
  it('has a row for every class, priority 0 and other priorities with traffic', () => {
    const rows = classTraffic(
      {
        waiting: [sample('-1', { priority: '0' }), sample('3', { priority: '100' })],
        outcomes: [
          sample('9.6', { priority: '100', outcome: 'Dispatched' }),
          sample('2', { priority: '100', outcome: 'RejectedCapacity' }),
          sample('1', { priority: '7', outcome: 'RejectedNoEndpoints' }),
          sample('1', { priority: '7', outcome: 'EvictedContextCancelled' }),
        ],
        wait: [sample('NaN', { priority: '0' }), sample('1.5', { priority: '100' })],
      },
      [100, -10]
    );
    expect(rows.map(r => r.priority)).toEqual([100, 7, 0, -10]);
    expect(rows[0]).toMatchObject({
      title: 'Critical',
      waiting: 3,
      requests: 12,
      queueFull: 2,
      waitP95: 1.5,
    });
    expect(rows[1]).toMatchObject({ requests: 2, cancelled: 1, failed: 1 });
    expect(rows[2]).toMatchObject({ waiting: 0, requests: 0 });
    expect(rows[2].waitP95).toBeUndefined();
  });

  it('notices that no request uses a class', () => {
    const only = (priority: string) =>
      classTraffic({ outcomes: [sample('5', { priority, outcome: 'Dispatched' })] }, [100]);
    expect(classesUnused(only('0'), [100])).toBe(true);
    expect(classesUnused(only('0'), [0])).toBe(false);
    expect(classesUnused(only('100'), [100])).toBe(false);
    expect(classesUnused(classTraffic({}, [100]), [100])).toBe(false);
  });
});
