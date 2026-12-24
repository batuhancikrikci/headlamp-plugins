import { clusterStatus, statusLabel } from './clusterStatus';

describe('clusterStatus', () => {
  it('counts the errors and warnings of the cluster overview', () => {
    const status = clusterStatus({
      nodes: [
        { metadata: { name: 'n1' }, status: { conditions: [{ type: 'Ready', status: 'False' }] } },
        { metadata: { name: 'n2' }, status: { conditions: [{ type: 'Ready', status: 'True' }] } },
      ],
      deployments: [
        { metadata: { name: 'web' }, spec: { replicas: 2 }, status: { readyReplicas: 1 } },
      ],
    });
    expect(status.errors).toBeGreaterThanOrEqual(1);
    expect(status.errors + status.warnings).toBeGreaterThanOrEqual(2);
  });

  it('words the status', () => {
    expect(statusLabel({ errors: 0, warnings: 0 })).toBe('Healthy');
    expect(statusLabel({ errors: 1, warnings: 2 })).toBe('1 error · 2 warnings');
    expect(statusLabel({ errors: 0, warnings: 1 })).toBe('1 warning');
  });

  it('is not healthy when lists could not be read', () => {
    expect(statusLabel({ errors: 0, warnings: 0 }, 'partial')).toBe('No issues found');
    expect(statusLabel({ errors: 0, warnings: 0 }, 'none')).toBe('Unknown');
    expect(statusLabel({ errors: 1, warnings: 0 }, 'partial')).toBe('1 error');
  });
});
