import { inNamespace, namespacesOf } from './namespaceFilter';

const obj = (namespace?: string) => ({ metadata: { namespace } });

describe('namespace filter', () => {
  it('keeps every object without a namespace chosen, else the ones of that namespace', () => {
    const items = [obj('a'), obj('b'), obj()];
    expect(inNamespace(items, '')).toBe(items);
    expect(inNamespace(items, 'b')).toEqual([obj('b')]);
    expect(inNamespace(null, 'b')).toEqual([]);
  });

  it('lists the namespaces of several lists once, sorted', () => {
    expect(namespacesOf([obj('b'), obj('a')], null, [obj('b'), obj()])).toEqual(['a', 'b']);
  });
});
