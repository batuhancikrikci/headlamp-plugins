import { eventsOf, podFindings, workloadFindings } from './readiness';

const now = Date.parse('2026-12-02T12:00:00Z');
const old = '2026-12-02T10:00:00Z';
const notReady = [{ type: 'Ready', status: 'False' }];

describe('podFindings', () => {
  it('says nothing about a ready or completed pod', () => {
    expect(
      podFindings({ status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }] } })
    ).toEqual([]);
    expect(podFindings({ status: { phase: 'Succeeded' } })).toEqual([]);
  });

  it('explains a pod that cannot be scheduled', () => {
    const [f] = podFindings({
      status: {
        phase: 'Pending',
        conditions: [
          {
            type: 'PodScheduled',
            status: 'False',
            message: '0/3 nodes are available: insufficient nvidia.com/gpu.',
          },
        ],
      },
    });
    expect(f).toEqual({
      level: 'error',
      title: 'Not scheduled',
      detail: '0/3 nodes are available: insufficient nvidia.com/gpu.',
    });
  });

  it('explains crash loops with the last exit and image pull errors', () => {
    const findings = podFindings({
      status: {
        phase: 'Running',
        conditions: notReady,
        containerStatuses: [
          {
            name: 'app',
            restartCount: 5,
            state: { waiting: { reason: 'CrashLoopBackOff' } },
            lastState: { terminated: { reason: 'OOMKilled', exitCode: 137 } },
          },
          {
            name: 'side',
            state: { waiting: { reason: 'ImagePullBackOff', message: 'not found' } },
          },
        ],
      },
    });
    expect(findings.map(f => f.title)).toEqual([
      'Container app keeps crashing (restarted 5 times)',
      'Container side: the image cannot be pulled (ImagePullBackOff)',
    ]);
    expect(findings[0].detail).toMatch(/OOMKilled, exit code 137\. It ran out of memory/);
  });

  it('uses the warning events for probes and mounts', () => {
    const events = [
      {
        type: 'Warning',
        reason: 'Unhealthy',
        message: 'Readiness probe failed: HTTP probe failed with statuscode: 503',
        lastTimestamp: '2026-12-02T11:59:00Z',
        involvedObject: { kind: 'Pod', name: 'web' },
      },
      {
        type: 'Warning',
        reason: 'FailedMount',
        message: 'MountVolume.SetUp failed for volume "data"',
        lastTimestamp: '2026-12-02T11:58:00Z',
        involvedObject: { kind: 'Pod', name: 'db' },
      },
    ];
    expect(
      podFindings(
        {
          metadata: { name: 'web' },
          status: {
            phase: 'Running',
            conditions: notReady,
            containerStatuses: [{ name: 'app', ready: false, state: { running: {} } }],
          },
        },
        events,
        now
      )[0]
    ).toMatchObject({
      title: 'Container app is running but not ready',
      detail: expect.stringMatching(/503/),
    });
    expect(
      podFindings(
        {
          metadata: { name: 'db', creationTimestamp: old },
          status: {
            phase: 'Pending',
            containerStatuses: [
              { name: 'pg', state: { waiting: { reason: 'ContainerCreating' } } },
            ],
          },
        },
        events,
        now
      )[0]
    ).toMatchObject({
      title: 'Container pg is still being created',
      detail: expect.stringMatching(/^FailedMount/),
    });
  });

  it('reports an eviction', () => {
    expect(
      podFindings({ status: { phase: 'Failed', reason: 'Evicted', message: 'low on memory' } })
    ).toEqual([{ level: 'error', title: 'Evicted', detail: 'low on memory' }]);
  });
});

describe('workloadFindings', () => {
  const deployment = {
    kind: 'Deployment',
    metadata: { name: 'web', namespace: 'shop' },
    spec: { replicas: 3, selector: { matchLabels: { app: 'web' } } },
    status: {
      readyReplicas: 1,
      conditions: [
        {
          type: 'ReplicaFailure',
          status: 'True',
          reason: 'FailedCreate',
          message: 'exceeded quota',
        },
      ],
    },
  };
  const crashing = (name: string) => ({
    metadata: { name, labels: { app: 'web' } },
    status: {
      phase: 'Running',
      conditions: notReady,
      containerStatuses: [
        { name: 'app', restartCount: 2, state: { waiting: { reason: 'CrashLoopBackOff' } } },
      ],
    },
  });

  it('reports the workload condition and merges equal pod findings', () => {
    const findings = workloadFindings(
      deployment,
      [crashing('web-1'), crashing('web-2'), { metadata: { name: 'other', labels: { app: 'x' } } }],
      [],
      now
    );
    expect(findings[0]).toMatchObject({
      title: 'Pods cannot be created (FailedCreate)',
      detail: 'exceeded quota',
    });
    expect(findings[1].pods).toEqual(['web-1', 'web-2']);
  });
});

describe('eventsOf', () => {
  it('keeps the newest warning per reason of one object', () => {
    const e = (reason: string, at: string) => ({
      type: 'Warning',
      reason,
      lastTimestamp: at,
      involvedObject: { kind: 'Pod', name: 'a' },
    });
    expect(
      eventsOf(
        [
          e('BackOff', '2026-12-02T10:00:00Z'),
          e('BackOff', '2026-12-02T11:00:00Z'),
          e('Failed', '2026-12-02T09:00:00Z'),
        ],
        'Pod',
        'a'
      ).map(x => x.lastTimestamp)
    ).toEqual(['2026-12-02T11:00:00Z', '2026-12-02T09:00:00Z']);
  });
});
