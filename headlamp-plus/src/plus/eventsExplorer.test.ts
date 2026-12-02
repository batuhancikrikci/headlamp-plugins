import { buckets, filterEvents, routeOf, topObjects, topReasons } from './eventsExplorer';

const now = Date.parse('2026-12-02T12:00:00Z');
const ev = (minutesAgo: number, type: string, reason: string, name: string, extra = {}) => ({
  type,
  reason,
  message: `${reason} of ${name}`,
  lastTimestamp: new Date(now - minutesAgo * 60_000).toISOString(),
  involvedObject: { kind: 'Pod', name, namespace: 'shop' },
  ...extra,
});

const events = [
  ev(5, 'Warning', 'BackOff', 'web-1', { count: 4 }),
  ev(10, 'Warning', 'BackOff', 'web-2'),
  ev(20, 'Normal', 'Pulled', 'web-1'),
  ev(90, 'Warning', 'FailedMount', 'db-0'),
  ev(3, 'Warning', 'Unhealthy', 'api', {
    involvedObject: { kind: 'Pod', name: 'api', namespace: 'other' },
  }),
];

describe('events explorer', () => {
  it('filters by range, type, namespace and words, newest first', () => {
    const base = { type: '' as const, namespace: '', search: '', sinceMs: 60 * 60_000 };
    expect(filterEvents(events, base, now).map(e => e.reason)).toEqual([
      'Unhealthy',
      'BackOff',
      'BackOff',
      'Pulled',
    ]);
    expect(filterEvents(events, { ...base, type: 'Normal' }, now)).toHaveLength(1);
    expect(filterEvents(events, { ...base, namespace: 'other' }, now)).toHaveLength(1);
    expect(filterEvents(events, { ...base, search: 'backoff web-2' }, now)).toHaveLength(1);
  });

  it('counts reasons and noisy objects by occurrences', () => {
    expect(topReasons(events)[0]).toEqual({ key: 'BackOff', count: 5, warning: true });
    expect(topObjects(events)[0]).toMatchObject({ name: 'web-1', count: 4 });
  });

  it('spreads the events over time buckets', () => {
    const b = buckets(events, 60 * 60_000, 6, now);
    expect(b).toHaveLength(6);
    expect(b.reduce((s, x) => s + x.warning, 0)).toBe(3);
    expect(b.reduce((s, x) => s + x.normal, 0)).toBe(1);
  });

  it('links the kinds Headlamp has pages for', () => {
    expect(routeOf('Pod', 'a', 'shop')).toEqual({
      route: 'Pod',
      params: { namespace: 'shop', name: 'a' },
    });
    expect(routeOf('Node', 'n1')).toEqual({ route: 'node', params: { name: 'n1' } });
    expect(routeOf('Widget', 'x')).toBeUndefined();
  });
});
