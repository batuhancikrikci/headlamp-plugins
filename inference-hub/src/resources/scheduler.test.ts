import { compareVersions, detectSchedulerEnv, eppVersionOf, versionAtLeast } from './scheduler';
import { KubeJson } from './types';

const preset = (namespace: string, name: string, scheduler: object): KubeJson => ({
  metadata: { name, namespace },
  spec: { router: { scheduler } },
});

describe('scheduler versions', () => {
  it('compares versions', () => {
    expect(compareVersions('0.10.0', '0.9.1')).toBeGreaterThan(0);
    expect(compareVersions('v1.1', '1.1.0')).toBe(0);
    expect(versionAtLeast('1.0.0-rc1', '1.0.0')).toBe(true);
    expect(versionAtLeast(undefined, '0.9.0')).toBe(false);
  });

  it('reads the version from the annotation, else the image tag', () => {
    expect(eppVersionOf({ annotations: { 'app.kubernetes.io/version': 'v0.9.0' } })).toBe('0.9.0');
    expect(
      eppVersionOf({
        template: {
          containers: [
            { name: 'main', image: 'ghcr.io/llm-d/llm-d-router-endpoint-picker:v1.1.0' },
          ],
        },
      })
    ).toBe('1.1.0');
    expect(
      eppVersionOf({ template: { containers: [{ name: 'main', image: 'epp@sha256:abc' }] } })
    ).toBeUndefined();
    expect(eppVersionOf(undefined)).toBeUndefined();
  });

  it('picks the scheduler preset KServe uses', () => {
    const configs = [
      preset('kserve', 'kserve-config-llm-scheduler', {
        annotations: { 'app.kubernetes.io/version': '0.9.0' },
      }),
      preset('kserve', 'v0-21-kserve-config-llm-scheduler', {
        annotations: { 'app.kubernetes.io/version': '0.10.0' },
      }),
      preset('kserve', 'kserve-config-llm-template', {}),
    ];
    // A new service: the newest preset.
    expect(detectSchedulerEnv(configs)).toEqual({
      eppVersion: '0.10.0',
      source: { namespace: 'kserve', name: 'v0-21-kserve-config-llm-scheduler' },
    });
    // An existing service: the preset KServe pinned for it.
    const service: KubeJson = {
      metadata: { name: 'm' },
      spec: { router: { scheduler: {} } },
      status: {
        annotations: { 'serving.kserve.io/config-llm-scheduler': 'kserve-config-llm-scheduler' },
      },
    } as KubeJson;
    expect(detectSchedulerEnv(configs, service).eppVersion).toBe('0.9.0');
    // A version on the service wins.
    const own: KubeJson = {
      metadata: { name: 'm' },
      spec: { router: { scheduler: { annotations: { 'app.kubernetes.io/version': '1.1.0' } } } },
    };
    expect(detectSchedulerEnv(configs, own)).toEqual({ eppVersion: '1.1.0', fromService: true });
    expect(detectSchedulerEnv([])).toEqual({});
  });
});
