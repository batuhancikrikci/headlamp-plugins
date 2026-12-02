import { lastRestart } from './podColumns';

describe('pod columns', () => {
  it('finds the most recent restart', () => {
    expect(
      lastRestart({
        status: {
          containerStatuses: [
            {
              name: 'app',
              restartCount: 3,
              lastState: {
                terminated: {
                  reason: 'OOMKilled',
                  exitCode: 137,
                  finishedAt: '2026-12-01T10:00:00Z',
                },
              },
            },
            {
              name: 'sidecar',
              restartCount: 1,
              lastState: {
                terminated: { reason: 'Error', exitCode: 1, finishedAt: '2026-12-01T09:00:00Z' },
              },
            },
            { name: 'fresh', restartCount: 0 },
          ],
        },
      })
    ).toEqual({
      container: 'app',
      reason: 'OOMKilled',
      exitCode: 137,
      finishedAt: '2026-12-01T10:00:00Z',
    });
    expect(lastRestart({ status: { containerStatuses: [{ restartCount: 0 }] } })).toBeUndefined();
  });
});
