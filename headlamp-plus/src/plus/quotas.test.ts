import { clusterQuotaRows, formatQuotaValue, limitRows, namespacesWithoutQuota } from './quotas';

const quota = (namespace: string, hard: Record<string, string>, used: Record<string, string>) => ({
  metadata: { name: 'q', namespace },
  status: { hard, used },
});

describe('quotas page', () => {
  it('lists every quota resource of the cluster, fullest first', () => {
    const rows = clusterQuotaRows([
      quota('a', { 'requests.cpu': '4', pods: '10' }, { 'requests.cpu': '1', pods: '9' }),
      quota('b', { 'requests.memory': '8Gi' }, { 'requests.memory': '8Gi' }),
    ]);
    expect(rows.map(r => `${r.namespace}:${r.resource}`)).toEqual([
      'b:requests.memory',
      'a:pods',
      'a:requests.cpu',
    ]);
    expect(rows[0].ratio).toBe(1);
    expect(formatQuotaValue(rows[2], rows[2].hard)).toBe('4.0 cores');
    expect(formatQuotaValue(rows[1], rows[1].used)).toBe('9');
  });

  it('summarizes LimitRange defaults and finds namespaces without quota', () => {
    expect(
      limitRows([
        {
          metadata: { name: 'defaults', namespace: 'a' },
          spec: {
            limits: [
              {
                type: 'Container',
                default: { cpu: '500m' },
                defaultRequest: { cpu: '100m', memory: '128Mi' },
              },
            ],
          },
        },
      ])
    ).toEqual([
      {
        namespace: 'a',
        name: 'defaults',
        type: 'Container',
        defaultRequest: 'cpu 100m, memory 128Mi',
        defaultLimit: 'cpu 500m',
        min: '—',
        max: '—',
      },
    ]);
    expect(namespacesWithoutQuota(['a', 'b', 'b', 'kube-system'], [quota('a', {}, {})])).toEqual([
      'b',
    ]);
  });
});
