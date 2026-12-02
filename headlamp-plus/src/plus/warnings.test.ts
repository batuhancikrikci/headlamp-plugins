import { occurrences, recentWarnings } from './warnings';

const now = Date.parse('2026-12-02T12:00:00Z');
const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

describe('recentWarnings', () => {
  it('keeps the warnings of the last 15 minutes, newest first', () => {
    const events = [
      { type: 'Warning', reason: 'BackOff', lastTimestamp: at(10) },
      { type: 'Warning', reason: 'Old', lastTimestamp: at(30) },
      { type: 'Normal', reason: 'Pulled', lastTimestamp: at(1) },
      { type: 'Warning', reason: 'FailedMount', eventTime: at(2) },
      { type: 'Warning', reason: 'Series', series: { lastObservedTime: at(1), count: 7 } },
    ];
    expect(recentWarnings(events, now).map(e => e.reason)).toEqual([
      'Series',
      'FailedMount',
      'BackOff',
    ]);
    expect(occurrences(events[4])).toBe(7);
    expect(occurrences({ count: 3 })).toBe(3);
    expect(occurrences({})).toBe(1);
  });
});
