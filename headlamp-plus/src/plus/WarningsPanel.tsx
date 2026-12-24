/**
 * Bottom panel with the Warning events of the last 15 minutes in the current cluster, read every
 * 15 seconds. It stays a thin bar until opened; the choice is remembered in this browser.
 */
import { Icon } from '@iconify/react';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Box, ButtonBase, Chip, Typography } from '@mui/material';
import React from 'react';
import { age } from './format';
import { useApiList } from './useApi';
import { eventTimeOf, occurrences, recentWarnings, WarningEvent } from './warnings';

const STORAGE_KEY = 'headlamp-plus.warnings-panel-open';

function readOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function Panel() {
  const [open, setOpen] = React.useState(readOpen);
  const events = useApiList<WarningEvent>(
    `/api/v1/events?fieldSelector=${encodeURIComponent('type=Warning')}`,
    15_000
  );
  const recent = recentWarnings(events.data ?? []);
  const toggle = () => {
    setOpen(o => {
      try {
        localStorage.setItem(STORAGE_KEY, String(!o));
      } catch {
        // Not remembered without storage.
      }
      return !o;
    });
  };
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
      <ButtonBase
        onClick={toggle}
        aria-expanded={open}
        sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 2, py: 0.5 }}
      >
        <Box sx={{ color: recent.length ? 'warning.main' : 'text.secondary', display: 'flex' }}>
          <Icon icon="mdi:alert-outline" width={18} />
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Warnings
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {events.data === undefined
            ? 'loading…'
            : events.data === null
            ? 'events cannot be read'
            : `${recent.length} in the last 15 minutes${
                events.error ? ' (some namespaces cannot be read)' : ''
              }`}
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Icon icon={open ? 'mdi:chevron-down' : 'mdi:chevron-up'} width={18} />
      </ButtonBase>
      {open && (
        <Box sx={{ maxHeight: 240, overflowY: 'auto', px: 2, pb: 1 }}>
          {recent.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
              No warning in the last 15 minutes.
            </Typography>
          ) : (
            recent.map((e, i) => (
              <Box
                key={e.metadata?.uid ?? i}
                sx={{
                  display: 'flex',
                  gap: 1.5,
                  alignItems: 'baseline',
                  py: 0.5,
                  borderBottom: 1,
                  borderColor: 'divider',
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 64 }}>
                  {age(new Date(eventTimeOf(e)).toISOString())}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 120 }}>
                  {e.reason}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ minWidth: 200 }}>
                  {e.involvedObject?.kind}{' '}
                  {e.involvedObject?.namespace ? `${e.involvedObject.namespace}/` : ''}
                  {e.involvedObject?.name}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ flexGrow: 1, minWidth: 0 }}
                  noWrap
                  title={e.message}
                >
                  {e.message}
                </Typography>
                {occurrences(e) > 1 && <Chip size="small" label={`×${occurrences(e)}`} />}
              </Box>
            ))
          )}
        </Box>
      )}
    </Box>
  );
}

/** Shown only while a cluster is open. */
export function WarningsPanel(): React.ReactElement {
  const cluster = K8s.useCluster();
  return <>{cluster ? <Panel key={cluster} /> : null}</>;
}
