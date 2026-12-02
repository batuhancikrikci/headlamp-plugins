import { lineDiff, revisionsOf, withContext } from './revisions';

const rs = (name: string, revision: string, image: string, owner = 'dep-uid') => ({
  metadata: {
    name,
    annotations: { 'deployment.kubernetes.io/revision': revision },
    ownerReferences: [{ uid: owner }],
  },
  spec: {
    replicas: 1,
    template: {
      metadata: { labels: { app: 'web', 'pod-template-hash': name } },
      spec: { containers: [{ name: 'app', image }] },
    },
  },
});

describe('revisionsOf', () => {
  it('lists the ReplicaSets of the Deployment, newest first, without the template hash', () => {
    const revisions = revisionsOf('dep-uid', [
      rs('web-1', '1', 'web:1'),
      rs('web-2', '2', 'web:2'),
      rs('other', '5', 'x', 'someone-else'),
    ]);
    expect(revisions.map(r => r.revision)).toEqual([2, 1]);
    expect(revisions[0].images).toEqual(['web:2']);
    expect(revisions[0].template).not.toContain('pod-template-hash');
  });
});

describe('lineDiff', () => {
  it('marks removed and added lines and folds long unchanged runs', () => {
    const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'image: web:1', 'z'].join('\n');
    const after = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'image: web:2', 'z'].join('\n');
    const diff = lineDiff(before, after);
    expect(diff.filter(l => l.kind !== ' ')).toEqual([
      { kind: '-', text: 'image: web:1' },
      { kind: '+', text: 'image: web:2' },
    ]);
    const hunks = withContext(diff, 2);
    expect(hunks[0]).toEqual({ kind: 'gap', count: 6 });
    expect(hunks).toHaveLength(6);
  });
});
