import { describe, expect, it } from 'vitest';
import { serverFromClusterInfo, tokenError } from './join';

describe('join helpers', () => {
  it('reads the API server from the cluster-info kubeconfig', () => {
    const kubeconfig = [
      'apiVersion: v1',
      'clusters:',
      '- cluster:',
      '    certificate-authority-data: AAAA',
      '    server: https://10.0.0.10:6443',
      '  name: ""',
    ].join('\n');
    expect(serverFromClusterInfo({ data: { kubeconfig } })).toBe('https://10.0.0.10:6443');
    expect(serverFromClusterInfo({ data: {} })).toBeUndefined();
    expect(serverFromClusterInfo(undefined)).toBeUndefined();
  });

  it('explains why a token could not be created', () => {
    expect(tokenError(404)).toMatch(/clusteradm init/);
    expect(tokenError(403)).toMatch(/serviceaccounts\/token/);
  });
});
