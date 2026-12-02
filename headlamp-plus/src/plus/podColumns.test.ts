import { formatCpu, formatMemory, lastRestart, podRequests, usageByPod } from './podColumns';

describe('pod columns', () => {
  it('sums the requests of the containers', () => {
    expect(
      podRequests({
        spec: {
          containers: [
            { resources: { requests: { cpu: '250m', memory: '256Mi' } } },
            { resources: { requests: { cpu: '1' } } },
          ],
        },
      })
    ).toEqual({ cpu: 1.25, memory: 256 * 2 ** 20 });
  });

  it('writes CPU and memory compactly', () => {
    expect(formatCpu(0.0123)).toBe('12m');
    expect(formatCpu(1.5)).toBe('1.5');
    expect(formatCpu(2)).toBe('2');
    expect(formatMemory(300 * 2 ** 20)).toBe('300Mi');
    expect(formatMemory(1.5 * 2 ** 30)).toBe('1.5Gi');
  });

  it('finds the most recent restart', () => {
    expect(
      lastRestart({
        status: {
          containerStatuses: [
            {
              name: 'app',
              restartCount: 3,
              lastState: {
                terminated: {
                  reason: 'OOMKilled',
                  exitCode: 137,
                  finishedAt: '2026-12-01T10:00:00Z',
                },
              },
            },
            {
              name: 'sidecar',
              restartCount: 1,
              lastState: {
                terminated: { reason: 'Error', exitCode: 1, finishedAt: '2026-12-01T09:00:00Z' },
              },
            },
            { name: 'fresh', restartCount: 0 },
          ],
        },
      })
    ).toEqual({
      container: 'app',
      reason: 'OOMKilled',
      exitCode: 137,
      finishedAt: '2026-12-01T10:00:00Z',
    });
    expect(lastRestart({ status: { containerStatuses: [{ restartCount: 0 }] } })).toBeUndefined();
  });

  it('keys the metrics by namespace and name', () => {
    const usage = usageByPod([
      {
        metadata: { namespace: 'shop', name: 'web' },
        containers: [{ usage: { cpu: '100m', memory: '64Mi' } }, { usage: { cpu: '50m' } }],
      },
    ]);
    expect(usage.get('shop/web')?.cpu).toBeCloseTo(0.15);
    expect(usage.get('shop/web')?.memory).toBe(64 * 2 ** 20);
  });
});
