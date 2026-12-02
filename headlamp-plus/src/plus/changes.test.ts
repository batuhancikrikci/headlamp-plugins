import { isControllerManager, lastChange, managerCounts, recentChanges } from './changes';

const now = Date.parse('2026-12-02T12:00:00Z');
const t = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

const obj = (
  name: string,
  created: string,
  fields: Array<Record<string, string>>,
  namespace = 'shop'
) => ({
  kind: 'Deployment',
  metadata: { name, namespace, creationTimestamp: created, managedFields: fields },
});

describe('changes', () => {
  it('takes the latest change to anything but the status', () => {
    const change = lastChange(
      obj('web', t(600), [
        { manager: 'helm', operation: 'Update', time: t(600) },
        { manager: 'kubectl-edit', operation: 'Update', time: t(30) },
        {
          manager: 'kube-controller-manager',
          operation: 'Update',
          time: t(1),
          subresource: 'status',
        },
      ])
    );
    expect(change).toMatchObject({ manager: 'kubectl-edit', operation: 'Update', created: false });
    expect(change?.time).toBe(Date.parse(t(30)));
  });

  it('marks a creation and falls back to the creation time', () => {
    expect(
      lastChange(
        obj('new', t(5), [{ manager: 'argocd-controller', operation: 'Apply', time: t(5) }])
      )?.created
    ).toBe(true);
    expect(lastChange(obj('bare', t(7), []))).toMatchObject({ manager: 'unknown', created: true });
  });

  it('filters by range, namespace, manager and controllers', () => {
    const objects = [
      obj('a', t(600), [
        { manager: 'kubectl-client-side-apply', operation: 'Update', time: t(10) },
      ]),
      obj('b', t(600), [{ manager: 'kube-controller-manager', operation: 'Update', time: t(20) }]),
      obj('c', t(6000), [{ manager: 'helm', operation: 'Update', time: t(3000) }]),
      obj('d', t(600), [{ manager: 'helm', operation: 'Update', time: t(15) }], 'other'),
    ];
    const base = { sinceMs: 60 * 60_000, namespace: '', manager: '', hideControllers: false };
    expect(recentChanges(objects, base, now).map(c => c.name)).toEqual(['a', 'd', 'b']);
    expect(
      recentChanges(objects, { ...base, hideControllers: true }, now).map(c => c.name)
    ).toEqual(['a', 'd']);
    expect(recentChanges(objects, { ...base, namespace: 'other' }, now).map(c => c.name)).toEqual([
      'd',
    ]);
    expect(managerCounts(recentChanges(objects, base, now))[0].count).toBe(1);
    expect(isControllerManager('argocd-application-controller')).toBe(true);
    expect(isControllerManager('kubectl-edit')).toBe(false);
  });
});
