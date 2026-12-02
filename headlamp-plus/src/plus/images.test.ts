import { imageFlags, inventory, parseImage, registryCounts, usesLatest } from './images';

describe('parseImage', () => {
  it('reads registry, repository, tag and digest', () => {
    expect(parseImage('nginx')).toEqual({
      registry: 'docker.io',
      repository: 'library/nginx',
      tag: undefined,
      digest: undefined,
    });
    expect(parseImage('bitnami/redis:7.2')).toMatchObject({
      registry: 'docker.io',
      repository: 'bitnami/redis',
      tag: '7.2',
    });
    expect(parseImage('quay.io/cilium/cilium:v1.20.4@sha256:abc')).toEqual({
      registry: 'quay.io',
      repository: 'cilium/cilium',
      tag: 'v1.20.4',
      digest: 'sha256:abc',
    });
    expect(parseImage('localhost:5000/app')).toMatchObject({
      registry: 'localhost:5000',
      repository: 'app',
      tag: undefined,
    });
  });

  it('knows when "latest" is pulled', () => {
    expect(usesLatest(parseImage('nginx'))).toBe(true);
    expect(usesLatest(parseImage('nginx:latest'))).toBe(true);
    expect(usesLatest(parseImage('nginx:1.27'))).toBe(false);
    expect(usesLatest(parseImage('nginx@sha256:abc'))).toBe(false);
  });
});

describe('inventory', () => {
  const pod = (ns: string, name: string, image: string, imageID?: string, phase = 'Running') => ({
    metadata: { namespace: ns, name },
    spec: { containers: [{ name: 'app', image }] },
    status: { phase, containerStatuses: [{ name: 'app', imageID }] },
  });

  it('groups pods by image and flags latest and tag drift', () => {
    const rows = inventory([
      pod('a', 'web-1', 'web:1.0', 'docker.io/web@sha256:111'),
      pod('b', 'web-2', 'web:1.0', 'docker.io/web@sha256:222'),
      pod('a', 'tool', 'busybox'),
      pod('a', 'done', 'old:1', undefined, 'Succeeded'),
    ]);
    expect(rows.map(r => r.image)).toEqual(['web:1.0', 'busybox']);
    expect(rows[0]).toMatchObject({
      pods: ['a/web-1', 'b/web-2'],
      namespaces: ['a', 'b'],
      pullPolicies: ['IfNotPresent'],
    });
    expect(imageFlags(rows[0])).toEqual(['2 different digests']);
    expect(imageFlags(rows[1])).toEqual(['No tag (latest)']);
    expect(rows[1].pullPolicies).toEqual(['Always']);
    expect(registryCounts(rows)).toEqual([{ key: 'docker.io', count: 2 }]);
  });
});
