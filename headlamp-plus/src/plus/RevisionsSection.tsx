/**
 * "Revisions" section of the Deployment page: the pod templates it rolled out (its ReplicaSets)
 * and the difference between two of them.
 */
import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, MenuItem, TextField, Typography } from '@mui/material';
import React from 'react';
import { age } from './format';
import { lineDiff, ReplicaSetJson, revisionsOf, withContext } from './revisions';
import { useApiList } from './useApi';

interface DeploymentJson {
  metadata?: { uid?: string; namespace?: string };
}

const LINE_COLOR = { '+': 'success', '-': 'error' } as const;

export function RevisionsSection({ json }: { json: DeploymentJson }) {
  const ns = encodeURIComponent(json.metadata?.namespace ?? '');
  const replicaSets = useApiList<ReplicaSetJson>(
    `/apis/apps/v1/namespaces/${ns}/replicasets`,
    30_000
  );
  const revisions = React.useMemo(
    () => revisionsOf(json.metadata?.uid ?? '', replicaSets.data ?? []),
    [json.metadata?.uid, replicaSets.data]
  );
  const [picked, setPicked] = React.useState<{ from?: number; to?: number }>({});
  const to = picked.to ?? revisions[0]?.revision;
  const from = picked.from ?? revisions[1]?.revision;
  const before = revisions.find(r => r.revision === from);
  const after = revisions.find(r => r.revision === to);
  const hunks =
    before && after && before !== after
      ? withContext(lineDiff(before.template, after.template))
      : [];

  const select = (label: string, value: number | undefined, key: 'from' | 'to') => (
    <TextField
      select
      size="small"
      label={label}
      value={value ?? ''}
      onChange={e => setPicked(p => ({ ...p, [key]: Number(e.target.value) }))}
      sx={{ minWidth: 260 }}
    >
      {revisions.map(r => (
        <MenuItem key={r.revision} value={r.revision}>
          #{r.revision} · {age(r.created)}
          {r.revision === revisions[0]?.revision ? ' · current' : ''}
        </MenuItem>
      ))}
    </TextField>
  );

  return (
    <SectionBox title="Revisions">
      <Box sx={{ px: 1, pb: 1, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {replicaSets.data === undefined ? (
          <Typography variant="body2" color="text.secondary">
            Loading the ReplicaSets…
          </Typography>
        ) : revisions.length < 2 ? (
          <Typography variant="body2" color="text.secondary">
            {revisions.length === 1
              ? 'Only one revision is kept, so there is nothing to compare.'
              : 'No ReplicaSet of this Deployment could be read.'}
          </Typography>
        ) : (
          <>
            {revisions.map(r => (
              <Typography key={r.revision} variant="body2">
                <strong>#{r.revision}</strong>{' '}
                <Box component="span" sx={{ color: 'text.secondary' }}>
                  {age(r.created)} · {r.ready}/{r.replicas} ready · {r.images.join(', ')}
                  {r.changeCause ? ` · ${r.changeCause}` : ''}
                </Box>
              </Typography>
            ))}
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
              {select('From revision', from, 'from')}
              {select('To revision', to, 'to')}
            </Box>
            {before && after && before === after ? (
              <Typography variant="body2" color="text.secondary">
                Pick two different revisions.
              </Typography>
            ) : hunks.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                The pod templates of the two revisions are the same.
              </Typography>
            ) : (
              <Box
                component="pre"
                aria-label="Pod template difference"
                sx={{
                  m: 0,
                  p: 1.5,
                  borderRadius: 1,
                  border: 1,
                  borderColor: 'divider',
                  bgcolor: 'action.hover',
                  fontSize: '0.8rem',
                  overflowX: 'auto',
                  maxHeight: 480,
                }}
              >
                {hunks.map((h, i) =>
                  h.kind === 'gap' ? (
                    <Box key={i} sx={{ color: 'text.disabled' }}>
                      {`  … ${h.count} unchanged line${h.count === 1 ? '' : 's'}`}
                    </Box>
                  ) : (
                    <Box
                      key={i}
                      sx={{
                        color: h.kind === ' ' ? 'text.secondary' : `${LINE_COLOR[h.kind]}.main`,
                        fontWeight: h.kind === ' ' ? 400 : 600,
                      }}
                    >
                      {`${h.kind} ${h.text}`}
                    </Box>
                  )
                )}
              </Box>
            )}
          </>
        )}
      </Box>
    </SectionBox>
  );
}
