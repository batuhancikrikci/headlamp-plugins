import {
  childName,
  clientObjectives,
  clientsError,
  kservePoolName,
  md5Hex,
  objectiveHeader,
  priorityObjectives,
  splitClients,
  withOwnerUids,
} from './priorityClasses';

describe('md5Hex', () => {
  it('matches known digests', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('ğüş')).toBe('0c1b668140e249ae6bbf3cbe1cee3b09');
    expect(md5Hex('a'.repeat(100))).toBe('36a92cc94a9e0fa21f625f8bfb007adf');
  });
});

describe('childName', () => {
  it('appends the suffix to short names', () => {
    expect(kservePoolName('qwen')).toBe('qwen-inference-pool');
  });

  it('hashes long names like knative kmeta.ChildName', () => {
    const name = 'qwen3-coder-480b-a35b-instruct-fp8-long-name-for-testing';
    expect(kservePoolName(name)).toBe(
      'qwen3-coder-480b8ed59af9eeea4960db917c8ee632963b-inference-pool'
    );
    expect(kservePoolName(name)).toHaveLength(63);
  });

  it('hashes parent and suffix when the suffix is too long', () => {
    expect(childName('a'.repeat(40), '-' + 'b'.repeat(40))).toBe(
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa96475b7fadc8061c8e88a97b14c2074e'
    );
  });
});

describe('objectiveHeader', () => {
  it('follows the llm-d router rename in 0.9', () => {
    expect(objectiveHeader('0.8.0')).toBe('x-gateway-inference-objective');
    expect(objectiveHeader('0.9.0')).toBe('x-llm-d-inference-objective');
    expect(objectiveHeader('1.1.0')).toBe('x-llm-d-inference-objective');
    expect(objectiveHeader(undefined)).toBe('x-llm-d-inference-objective');
  });
});

describe('priorityObjectives', () => {
  const owner = {
    apiVersion: 'serving.kserve.io/v1alpha2',
    kind: 'LLMInferenceService',
    name: 'q',
  };

  it('writes poolRefs for llm-d.ai/v1 and poolRef for v1alpha2', () => {
    const v1 = priorityObjectives({
      name: 'q',
      namespace: 'ai',
      objectiveApiVersion: 'llm-d.ai/v1',
      poolName: 'q-inference-pool',
      owner,
    });
    expect(v1.map(o => [o.metadata.name, (o.spec as any).priority])).toEqual([
      ['q-critical', 100],
      ['q-standard', 0],
      ['q-batch', -10],
    ]);
    expect((v1[0].spec as any).poolRefs).toEqual([
      { group: 'inference.networking.k8s.io', kind: 'InferencePool', name: 'q-inference-pool' },
    ]);
    expect(v1[0].metadata.ownerReferences).toEqual([owner]);

    const old = priorityObjectives({
      name: 'q',
      namespace: 'ai',
      objectiveApiVersion: 'llm-d.ai/v1alpha2',
      poolName: 'q-inference-pool',
      owner: { ...owner, uid: 'u1' },
      only: ['batch'],
    });
    expect(old).toHaveLength(1);
    expect((old[0].spec as any).poolRef.name).toBe('q-inference-pool');
    expect(old[0].metadata.ownerReferences?.[0].uid).toBe('u1');
  });

  it('fills in owner uids from objects created before', () => {
    const [objective] = priorityObjectives({
      name: 'q',
      namespace: 'ai',
      objectiveApiVersion: 'llm-d.ai/v1',
      poolName: 'q-inference-pool',
      owner,
      only: ['critical'],
    });
    const created = [
      { kind: 'LLMInferenceService', metadata: { name: 'q', namespace: 'ai', uid: 'abc' } },
    ];
    expect(withOwnerUids(objective, created).metadata.ownerReferences?.[0].uid).toBe('abc');
    expect(withOwnerUids(objective, []).metadata.ownerReferences?.[0].uid).toBeUndefined();
  });
});

describe('client classes', () => {
  const target = {
    name: 'q',
    namespace: 'ai',
    objectiveApiVersion: 'llm-d.ai/v1alpha2',
    poolName: 'q-inference-pool',
    owner: { apiVersion: 'serving.kserve.io/v1alpha2', kind: 'LLMInferenceService', name: 'q' },
  };

  it('names an objective after every client', () => {
    const objects = clientObjectives(target, {
      critical: ['team-a-live'],
      standard: [],
      batch: ['team-a-nightly', 'team-b-nightly'],
    });
    expect(objects.map(o => [o.metadata.name, (o.spec as any).priority])).toEqual([
      ['team-a-live', 100],
      ['team-a-nightly', -10],
      ['team-b-nightly', -10],
    ]);
    expect((objects[0].spec as any).poolRef.name).toBe('q-inference-pool');
    expect(objects[0].metadata.ownerReferences?.[0].name).toBe('q');
  });

  it('splits pasted lists and checks the names', () => {
    expect(splitClients(['a, b', 'c\nb;d'])).toEqual(['a', 'b', 'c', 'd']);
    expect(clientsError({ critical: ['team-a.live'], batch: ['b1'] }, 'q')).toBeUndefined();
    expect(clientsError({ critical: ['Team_A'] }, 'q')).toMatch(/lowercase/);
    expect(clientsError({ critical: ['a'], batch: ['a'] }, 'q')).toMatch(/more than once/);
    // The names of the shared classes are taken.
    expect(clientsError({ critical: ['q-batch'] }, 'q')).toMatch(/more than once/);
  });
});
