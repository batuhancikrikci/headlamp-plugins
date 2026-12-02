import { governingNamespace, isProtectedNamespace } from './protect';

describe('protected namespaces', () => {
  it('protects the system namespaces and labelled ones', () => {
    expect(isProtectedNamespace('kube-system')).toBe(true);
    expect(isProtectedNamespace('shop')).toBe(false);
    expect(isProtectedNamespace('shop', { 'headlamp-plus/protected': 'true' })).toBe(true);
    expect(isProtectedNamespace('shop', { 'headlamp-plus/protected': 'false' })).toBe(false);
  });

  it('decides by the namespace itself for a Namespace object', () => {
    expect(governingNamespace({ kind: 'Namespace', metadata: { name: 'kube-system' } })).toBe(
      'kube-system'
    );
    expect(governingNamespace({ kind: 'Pod', metadata: { name: 'p', namespace: 'shop' } })).toBe(
      'shop'
    );
    expect(governingNamespace({ kind: 'Node', metadata: { name: 'n' } })).toBeUndefined();
  });
});
