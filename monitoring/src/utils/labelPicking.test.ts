import { pickSelector, volatileSelectorKeys } from './labelPicking';

const obj = (name: string, labels: Record<string, string>, namespace = 'llm') => ({
  metadata: { name, namespace, labels },
});

// The Services KServe creates for an LLMInferenceService named "qwen".
const workload = obj('qwen-kserve-workload-svc', {
  'app.kubernetes.io/name': 'qwen',
  'app.kubernetes.io/part-of': 'llminferenceservice',
  'app.kubernetes.io/component': 'llminferenceservice-workload',
});
const epp = obj('qwen-epp-service', {
  'app.kubernetes.io/name': 'qwen',
  'app.kubernetes.io/part-of': 'llminferenceservice',
  'app.kubernetes.io/component': 'llminferenceservice-router-scheduler',
});

describe('pickSelector', () => {
  it('adds the label that tells the chosen Service from its neighbours', () => {
    expect(pickSelector(workload, [workload, epp])).toEqual({
      matchLabels: {
        'app.kubernetes.io/name': 'qwen',
        'app.kubernetes.io/component': 'llminferenceservice-workload',
      },
      alsoMatched: [],
    });
  });

  it('keeps to the identity labels when nothing else matches them', () => {
    expect(pickSelector(workload, [workload]).matchLabels).toEqual({
      'app.kubernetes.io/name': 'qwen',
    });
  });

  it('never picks labels that change on upgrades', () => {
    const a = obj('a', { app: 'web', 'helm.sh/chart': 'web-1.2.3', tier: 'api' });
    const b = obj('b', { app: 'web', 'helm.sh/chart': 'web-1.2.4', tier: 'worker' });
    expect(pickSelector(a, [a, b]).matchLabels).toEqual({ app: 'web', tier: 'api' });
  });

  it('takes the stable labels of an object without identity labels', () => {
    const a = obj('a', { team: 'x', 'pod-template-hash': '5d8f9' });
    expect(pickSelector(a, [a]).matchLabels).toEqual({ team: 'x' });
  });

  it('reports neighbours that carry the same labels', () => {
    const main = obj('foo', { app: 'foo' });
    const headless = obj('foo-headless', { app: 'foo' });
    const result = pickSelector(main, [main, headless]);
    expect(result.matchLabels).toEqual({ app: 'foo' });
    expect(result.alsoMatched.map(o => o.metadata.name)).toEqual(['foo-headless']);
  });

  it('does not count the same name in another namespace as the target', () => {
    const other = obj('qwen-kserve-workload-svc', { ...workload.metadata.labels }, 'other');
    expect(pickSelector(workload, [workload, other]).alsoMatched).toHaveLength(1);
  });
});

describe('volatileSelectorKeys', () => {
  it('lists the version and hash labels of a selector', () => {
    expect(
      volatileSelectorKeys({ app: 'x', 'helm.sh/chart': 'x-1', 'app.kubernetes.io/version': '2' })
    ).toEqual(['helm.sh/chart', 'app.kubernetes.io/version']);
    expect(volatileSelectorKeys(undefined)).toEqual([]);
  });
});
