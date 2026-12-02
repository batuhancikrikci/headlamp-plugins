import { cleanYaml, kubectlCommands, kubectlType } from './copy';

describe('copy', () => {
  it('names the kind as kubectl does', () => {
    expect(kubectlType({ apiVersion: 'v1', kind: 'Pod' })).toBe('pod');
    expect(kubectlType({ apiVersion: 'apps/v1', kind: 'Deployment' })).toBe('deployment.apps');
    expect(kubectlType({ apiVersion: 'cert-manager.io/v1', kind: 'Certificate' })).toBe(
      'certificate.cert-manager.io'
    );
  });

  it('builds the kubectl commands, with logs for pods', () => {
    expect(
      kubectlCommands({
        apiVersion: 'v1',
        kind: 'Pod',
        metadata: { name: 'web-1', namespace: 'shop' },
      }).map(c => c.text)
    ).toEqual([
      'kubectl get pod web-1 -n shop -o yaml',
      'kubectl describe pod web-1 -n shop',
      'kubectl logs web-1 -n shop --all-containers',
    ]);
    expect(
      kubectlCommands({ apiVersion: 'v1', kind: 'Node', metadata: { name: 'n1' } })
    ).toHaveLength(2);
  });

  it('drops the status and the server fields from the YAML', () => {
    const yaml = cleanYaml({
      apiVersion: 'v1',
      kind: 'ConfigMap',
      metadata: {
        name: 'c',
        namespace: 'shop',
        uid: 'u',
        resourceVersion: '1',
        managedFields: [{}],
        annotations: { 'kubectl.kubernetes.io/last-applied-configuration': '{}' },
      },
      data: { a: 'b' },
      status: { x: 1 },
    });
    expect(yaml).toContain('name: c');
    expect(yaml).toContain('a: b');
    for (const gone of [
      'uid',
      'resourceVersion',
      'managedFields',
      'last-applied',
      'status',
      'annotations',
    ]) {
      expect(yaml).not.toContain(gone);
    }
  });
});
