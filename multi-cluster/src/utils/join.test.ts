import { describe, expect, it } from 'vitest';
import { isExternalServer, serverFromClusterInfo, tokenError } from './join';

describe('join helpers', () => {
  it('accepts only https://<DNS name>:<port> addresses for the join command', () => {
    for (const ok of [
      'https://api.hub.example.local:6443',
      'https://hub.example.com:443',
      'https://api.hub-1.example.com:6443/',
    ]) {
      expect([ok, isExternalServer(ok)]).toEqual([ok, true]);
    }
    for (const bad of [
      undefined,
      '',
      'https://10.96.0.1:443',
      'https://192.168.1.10:6443',
      'https://[fd00::1]:6443',
      'https://kubernetes:443',
      'https://kubernetes.default.svc',
      'https://kubernetes.default.svc:443',
      'https://kubernetes.default.svc.cluster.local:443',
      'https://api.hub.svc:6443',
      'https://hub.example.com',
      'http://hub.example.com:6443',
      'https://hub.example.com:6443/path',
      'https://hub.example.com:99999',
      'https://localhost:6443',
      'hub.example.com:6443',
    ]) {
      expect([bad, isExternalServer(bad)]).toEqual([bad, false]);
    }
  });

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
