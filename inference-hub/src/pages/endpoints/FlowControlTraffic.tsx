import { Icon } from '@iconify/react';
import { SimpleTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Alert, Box, Typography } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import { UsageBar } from '../../components/common/UsageBar';
import { usePromInstant } from '../../hooks/usePromQuery';
import {
  classesUnused,
  ClassTraffic,
  classTraffic,
  flowQueries,
  LONGEST_WAIT_BUCKET,
} from '../../resources/flowMetrics';
import { formatSeconds } from '../../utils/vllmMetrics';

const wait = (s?: number) =>
  s === undefined
    ? '—'
    : s >= LONGEST_WAIT_BUCKET
    ? t('{{n}} s or more', { n: LONGEST_WAIT_BUCKET })
    : formatSeconds(s);

/** Share of the requests of the last hour that ran at a priority. */
function share(row: ClassTraffic, rows: ClassTraffic[]): string {
  const total = rows.reduce((sum, r) => sum + r.requests, 0);
  return total ? `${row.requests} (${Math.round((row.requests / total) * 100)}%)` : '0';
}

/**
 * What flow control does with the requests of every priority: waiting, served and refused, and
 * how full the servers are, from the metrics of the scheduler in Prometheus.
 */
export function FlowControlTraffic({
  namespace,
  pool,
  priorities,
  onlyWithData,
}: {
  namespace: string;
  pool: string;
  /** Priorities of the InferenceObjectives of the pool. */
  priorities: number[];
  /** Show nothing without metrics: it is not known whether flow control is on. */
  onlyWithData?: boolean;
}) {
  const queries = React.useMemo(() => flowQueries(namespace, pool), [namespace, pool]);
  const { prometheus, data, loading } = usePromInstant(queries);
  const empty = !data || (!data.saturation.length && !data.waiting.length && !data.outcomes.length);
  if (empty && onlyWithData) return null;

  let body: React.ReactNode;
  if (prometheus.status === 'off' || prometheus.status === 'unavailable') {
    body = (
      <Typography variant="body2" color="text.secondary">
        {t(
          'The queue and the refused requests of every class are shown here when Prometheus is configured in the settings of Inference Hub.'
        )}
      </Typography>
    );
  } else if (loading || prometheus.status === 'loading' || !data) {
    body = (
      <Typography variant="body2" color="text.secondary">
        {t('Reading the metrics of the scheduler…')}
      </Typography>
    );
  } else if (empty) {
    body = (
      <Alert severity="info" icon={<Icon icon="mdi:chart-line" />}>
        {t(
          'Prometheus has no flow control metrics of this scheduler. KServe does not create a ServiceMonitor for it, and the scheduler answers only clients that may read /metrics. The README of the plugin has an example.'
        )}
      </Alert>
    );
  } else {
    const rows = classTraffic(data, priorities);
    const saturation = Number(data.saturation[0]?.value[1]);
    body = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {isFinite(saturation) && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography variant="body2">{t('Saturation of the servers')}</Typography>
              <UsageBar used={saturation} total={1} label={`${Math.round(saturation * 100)}%`} />
            </Box>
            <Typography variant="caption" color="text.secondary">
              {t(
                'From 100% on, requests wait in the scheduler and higher priorities go first. A pool without ready servers counts as full.'
              )}
            </Typography>
          </Box>
        )}
        {classesUnused(rows, priorities) && (
          <Alert severity="warning">
            {t(
              'Every request of the last hour ran at priority 0, although the pool has other classes. Check that the gateway sends the header and that its value is the name of an InferenceObjective of this pool.'
            )}
          </Alert>
        )}
        <SimpleTable
          data={rows}
          columns={[
            {
              label: t('Class'),
              getter: (r: ClassTraffic) =>
                r.title ? `${t(r.title)} (${r.priority})` : t('Priority {{p}}', { p: r.priority }),
            },
            { label: t('Waiting now'), getter: (r: ClassTraffic) => r.waiting },
            { label: t('Requests, last hour'), getter: (r: ClassTraffic) => share(r, rows) },
            { label: t('Wait p95'), getter: (r: ClassTraffic) => wait(r.waitP95) },
            { label: t('Queue full'), getter: (r: ClassTraffic) => r.queueFull },
            { label: t('Waited too long'), getter: (r: ClassTraffic) => r.timedOut },
            { label: t('Client gave up'), getter: (r: ClassTraffic) => r.cancelled },
            { label: t('Other failures'), getter: (r: ClassTraffic) => r.failed },
          ]}
        />
        <Typography variant="caption" color="text.secondary">
          {t(
            'Priority 0 also counts requests without a class and requests whose class name matches no InferenceObjective of the pool: the scheduler serves them instead of refusing them, and its metrics do not name them. With the scheduler argument --v=3 its log does ("No associated InferenceObjective found").'
          )}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {t('Flow control by class')}
      </Typography>
      {body}
    </Box>
  );
}
