const cluster = vi.hoisted(() => ({ responses: {} as Record<string, unknown> }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: {
    request: async (path: string) => {
      const response = cluster.responses[path];
      if (typeof response === 'number') {
        throw Object.assign(new Error('failed'), { status: response });
      }
      return { items: response ?? [] };
    },
  },
  K8s: {},
}));

import { ApiState, listPaths, listStatus, readList } from './useApi';

describe('listPaths', () => {
  it('lists the whole cluster without allowed namespaces', () => {
    expect(listPaths('/api/v1/pods', [])).toEqual(['/api/v1/pods']);
  });

  it('lists each allowed namespace and keeps the query', () => {
    expect(listPaths('/apis/apps/v1/deployments', ['shop', 'ml'])).toEqual([
      '/apis/apps/v1/namespaces/shop/deployments',
      '/apis/apps/v1/namespaces/ml/deployments',
    ]);
    expect(listPaths('/api/v1/events?fieldSelector=type%3DWarning', ['shop'])).toEqual([
      '/api/v1/namespaces/shop/events?fieldSelector=type%3DWarning',
    ]);
  });

  it('leaves kinds without a namespace and paths that already have one', () => {
    for (const path of [
      '/api/v1/nodes',
      '/api/v1/namespaces',
      '/apis/storage.k8s.io/v1/storageclasses',
      '/api/v1/namespaces/shop/pods?labelSelector=app',
    ]) {
      expect(listPaths(path, ['shop'])).toEqual([path]);
    }
  });
});

describe('readList', () => {
  const paths = ['/api/v1/namespaces/shop/pods', '/api/v1/namespaces/ml/pods'];

  it('merges the namespaces', async () => {
    cluster.responses = { [paths[0]]: ['a'], [paths[1]]: ['b'] };
    expect(await readList(paths, 'test')).toEqual({ data: ['a', 'b'] });
  });

  it('keeps what could be read and reports the rest', async () => {
    cluster.responses = { [paths[0]]: ['a'], [paths[1]]: 403 };
    const state = await readList(paths, 'test');
    expect(state.data).toEqual(['a']);
    expect(state.error).toMatchObject({ status: 403 });
  });

  it('has no data when every read failed, and names the error that is not a missing right', async () => {
    cluster.responses = { [paths[0]]: 403, [paths[1]]: 500 };
    expect(await readList(paths, 'test')).toMatchObject({ data: null, error: { status: 500 } });
  });
});

describe('listStatus', () => {
  const read: ApiState<unknown> = { data: [] };
  const forbidden: ApiState<unknown> = { data: null, error: { status: 403 } };

  it('tells complete, partial and missing reads apart', () => {
    expect(listStatus([['Pods', read]]).coverage).toBe('full');
    expect(
      listStatus([
        ['Pods', read],
        ['Nodes', forbidden],
      ])
    ).toMatchObject({ coverage: 'partial', forbidden: ['Nodes'], failed: [] });
    expect(listStatus([['Nodes', forbidden]]).coverage).toBe('none');
  });

  it('is partial when only some namespaces could be read', () => {
    expect(listStatus([['Pods', { data: [], error: { status: 403 } }]])).toMatchObject({
      coverage: 'partial',
      forbidden: ['Pods'],
    });
  });
});
