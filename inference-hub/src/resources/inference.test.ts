import {
  buildChains,
  describeRewrite,
  gatewayHealth,
  HTTPRouteJson,
  normalizePool,
  parentsHealth,
  routePools,
  selectorMatches,
} from './inference';
import { objectivePoolTarget } from './templates';

const v1Pool = normalizePool({
  apiVersion: 'inference.networking.k8s.io/v1',
  kind: 'InferencePool',
  metadata: {
    name: 'qwen-inference-pool',
    namespace: 'ai',
    ownerReferences: [
      {
        apiVersion: 'serving.kserve.io/v1alpha2',
        kind: 'LLMInferenceService',
        name: 'qwen',
        uid: 'u',
        controller: true,
      },
    ],
  },
  spec: {
    selector: {
      matchLabels: { 'app.kubernetes.io/name': 'qwen', 'kserve.io/component': 'workload' },
    },
    targetPorts: [{ number: 8000 }],
    endpointPickerRef: { name: 'qwen-epp-service', port: { number: 9002 } },
  },
  status: {
    parents: [
      {
        parentRef: { kind: 'Gateway', name: 'inference-gw', namespace: 'gw' },
        conditions: [
          { type: 'Accepted', status: 'True' },
          { type: 'ResolvedRefs', status: 'True' },
        ],
      },
    ],
  },
});

describe('normalizePool', () => {
  it('reads the GA shape', () => {
    expect(v1Pool).toMatchObject({
      group: 'inference.networking.k8s.io',
      selector: { 'app.kubernetes.io/name': 'qwen', 'kserve.io/component': 'workload' },
      targetPorts: [8000],
      picker: { name: 'qwen-epp-service', kind: 'Service', port: 9002, failureMode: 'FailClose' },
      health: { health: 'ready' },
      owner: { kind: 'LLMInferenceService', name: 'qwen' },
    });
  });
});

describe('health', () => {
  it('reports rejected parents', () => {
    expect(
      parentsHealth(
        [
          {
            conditions: [
              { type: 'Accepted', status: 'True' },
              { type: 'ResolvedRefs', status: 'False', reason: 'InvalidExtensionRef' },
            ],
          },
        ],
        'pool'
      )
    ).toMatchObject({ health: 'failed', reason: 'InvalidExtensionRef' });
  });

  it('ignores parents the controller no longer maintains', () => {
    const old = {
      controllerName: 'eg',
      conditions: [
        { type: 'Accepted', status: 'False', reason: 'NoMatchingParent', observedGeneration: 1 },
      ],
    };
    const current = {
      controllerName: 'eg',
      conditions: [
        { type: 'Accepted', status: 'True', observedGeneration: 2 },
        { type: 'ResolvedRefs', status: 'True', observedGeneration: 2 },
      ],
    };
    expect(parentsHealth([old, current], 'pool').health).toBe('failed');
    expect(parentsHealth([old, current], 'pool', 2).health).toBe('ready');
    expect(parentsHealth([old], 'pool', 2).health).toBe('failed');
  });

  it('uses Programmed for gateways', () => {
    expect(
      gatewayHealth({
        metadata: { name: 'gw' },
        status: {
          conditions: [
            { type: 'Accepted', status: 'True' },
            { type: 'Programmed', status: 'True' },
          ],
        },
      }).health
    ).toBe('ready');
  });
});

describe('relations', () => {
  const route: HTTPRouteJson = {
    metadata: { name: 'qwen-kserve-route', namespace: 'ai' },
    spec: {
      parentRefs: [{ name: 'inference-gw', namespace: 'gw' }],
      rules: [
        {
          backendRefs: [
            {
              group: 'inference.networking.k8s.io',
              kind: 'InferencePool',
              name: 'qwen-inference-pool',
              port: 8000,
            },
            { name: 'plain-service', port: 80 },
          ],
        },
      ],
    },
  };

  it('ignores backends of the experimental pool group', () => {
    const legacy: HTTPRouteJson = {
      metadata: { name: 'old', namespace: 'ai' },
      spec: {
        rules: [
          {
            backendRefs: [
              {
                group: 'inference.networking.x-k8s.io',
                kind: 'InferencePool',
                name: 'qwen-inference-pool',
              },
            ],
          },
        ],
      },
    };
    expect(routePools(legacy)).toEqual([]);
  });

  it('finds pool backends of routes', () => {
    expect(routePools(route)).toEqual([
      {
        namespace: 'ai',
        name: 'qwen-inference-pool',
        group: 'inference.networking.k8s.io',
        weight: undefined,
      },
    ]);
  });

  it('chains gateways, routes, objectives and rewrites to pools', () => {
    const [chain] = buildChains(
      [v1Pool],
      [route],
      [{ metadata: { name: 'other', namespace: 'gw' } }],
      [
        {
          metadata: { name: 'critical', namespace: 'ai' },
          spec: { poolRef: { name: 'qwen-inference-pool' }, priority: 10 },
        },
      ],
      [
        {
          metadata: { name: 'rw', namespace: 'ai' },
          spec: {
            poolRef: { group: 'inference.networking.k8s.io', name: 'qwen-inference-pool' },
            rules: [
              {
                matches: [{ model: { value: 'chat' } }],
                targets: [
                  { modelRewrite: 'qwen-v2', weight: 90 },
                  { modelRewrite: 'qwen-v3', weight: 10 },
                ],
              },
            ],
          },
        },
      ]
    );
    expect(chain.routes.map(r => r.metadata.name)).toEqual(['qwen-kserve-route']);
    expect(chain.gateways).toEqual([]);
    expect(chain.missingGateways).toEqual(['gw/inference-gw']);
    expect(chain.objectives.map(o => o.metadata.name)).toEqual(['critical']);
    expect(describeRewrite(chain.rewrites[0])).toEqual(['chat → qwen-v2 (90%), qwen-v3 (10%)']);
  });

  it('chains llm-d.ai/v1 objectives by poolRefs and poolSelector', () => {
    const labelled = normalizePool({
      ...v1Pool.raw,
      metadata: { ...v1Pool.raw.metadata, labels: { tier: 'gold', team: 'ml' } },
    });
    const [chain] = buildChains(
      [labelled],
      [],
      [],
      [
        {
          metadata: { name: 'by-ref', namespace: 'ai' },
          spec: { poolRefs: [{ name: 'x' }, { name: 'qwen-inference-pool' }] },
        },
        {
          metadata: { name: 'by-label', namespace: 'ai' },
          spec: { poolSelector: { matchLabels: { tier: 'gold' } } },
        },
        {
          metadata: { name: 'other-ns', namespace: 'b' },
          spec: { poolSelector: { matchLabels: { tier: 'gold' } } },
        },
        {
          metadata: { name: 'no-match', namespace: 'ai' },
          spec: { poolRefs: [{ name: 'x' }], poolSelector: { matchLabels: { tier: 'silver' } } },
        },
        {
          metadata: { name: 'other-group', namespace: 'ai' },
          spec: {
            poolRefs: [{ group: 'inference.networking.x-k8s.io', name: 'qwen-inference-pool' }],
          },
        },
      ]
    );
    expect(chain.objectives.map(o => o.metadata.name)).toEqual(['by-ref', 'by-label']);
  });

  it('matches label selectors', () => {
    const labels = { tier: 'gold', team: 'ml' };
    expect(selectorMatches({ matchLabels: { tier: 'gold' } }, labels)).toBe(true);
    expect(
      selectorMatches(
        { matchExpressions: [{ key: 'tier', operator: 'In', values: ['gold', 'silver'] }] },
        labels
      )
    ).toBe(true);
    expect(
      selectorMatches(
        { matchExpressions: [{ key: 'tier', operator: 'NotIn', values: ['gold'] }] },
        labels
      )
    ).toBe(false);
    expect(
      selectorMatches({ matchExpressions: [{ key: 'zone', operator: 'DoesNotExist' }] }, labels)
    ).toBe(true);
    expect(
      selectorMatches({ matchExpressions: [{ key: 'zone', operator: 'Exists' }] }, labels)
    ).toBe(false);
    expect(selectorMatches({}, labels)).toBe(false);
    expect(selectorMatches(undefined, labels)).toBe(false);
  });

  it('targets pools the way each objective version expects', () => {
    const pool = { name: 'p', group: 'inference.networking.k8s.io' };
    const ref = { group: 'inference.networking.k8s.io', kind: 'InferencePool', name: 'p' };
    expect(objectivePoolTarget('llm-d.ai/v1', pool)).toEqual({ poolRefs: [ref] });
    expect(objectivePoolTarget('llm-d.ai/v1alpha2', pool)).toEqual({ poolRef: ref });
    expect(objectivePoolTarget('inference.networking.x-k8s.io/v1alpha2', pool)).toEqual({
      poolRef: ref,
    });
  });
});
