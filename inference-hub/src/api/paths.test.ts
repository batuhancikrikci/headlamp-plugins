import { describe, expect, it } from 'vitest';
import { scopedLists } from './paths';

describe('scopedLists', () => {
  it('lists the whole cluster for users without allowed namespaces', () => {
    expect(scopedLists(true, { labelSelector: 'a=b' }, [])).toEqual([{ labelSelector: 'a=b' }]);
  });

  it('asks for every allowed namespace on its own', () => {
    expect(scopedLists(true, { labelSelector: 'a=b' }, ['team-a', 'team-b'])).toEqual([
      { labelSelector: 'a=b', namespace: 'team-a' },
      { labelSelector: 'a=b', namespace: 'team-b' },
    ]);
  });

  it('keeps cluster-scoped kinds, a given namespace and whole-cluster numbers', () => {
    expect(scopedLists(false, {}, ['team-a'])).toEqual([{}]);
    expect(scopedLists(true, { namespace: 'ml' }, ['team-a'])).toEqual([{ namespace: 'ml' }]);
    expect(scopedLists(true, { wholeCluster: true }, ['team-a'])).toEqual([{ wholeCluster: true }]);
  });
});
