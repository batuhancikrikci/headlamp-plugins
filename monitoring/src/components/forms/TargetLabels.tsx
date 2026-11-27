import { Icon } from '@iconify/react';
import { Alert, Box, Button, Chip, Tooltip, Typography } from '@mui/material';
import React from 'react';
import { useText } from '../../common/i18n';
import { isVolatileLabel, Labelled, pickSelector } from '../../utils/labelPicking';
import type { Obj } from './ResourceEditorDialog';

const fullName = (o: Obj) => `${o.metadata.namespace}/${o.metadata.name}`;

/**
 * The labels of the Service or Pod the selector started from: those in the selector are marked
 * and each can be added or removed. Warns when the selector matches other objects too.
 */
export function TargetLabels({
  kind,
  target,
  selector,
  matched,
  candidates,
  onSelector,
}: {
  kind: 'ServiceMonitor' | 'PodMonitor';
  target: Obj;
  selector: Obj | undefined;
  matched: Obj[] | null;
  candidates: Obj[];
  onSelector: (selector: Obj) => void;
}) {
  const { t } = useText();
  const matchLabels: Record<string, string> = selector?.matchLabels || {};
  const labels: Record<string, string> = target.metadata.labels || {};
  const toggle = (key: string, value: string) => {
    const next = { ...matchLabels };
    if (next[key] === value) delete next[key];
    else next[key] = value;
    onSelector({ ...(selector || {}), matchLabels: next });
  };
  const others = (matched || []).filter(o => fullName(o) !== fullName(target));
  const narrowest = pickSelector(target as Labelled, candidates as Labelled[]);
  const what = kind === 'ServiceMonitor' ? t('Service') : t('Pod');

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="caption" color="text.secondary">
        {t('Labels of {{name}}: click one to add it to the selector or remove it.', {
          name: fullName(target),
        })}
      </Typography>
      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
        {Object.entries(labels).map(([k, v]) => {
          const on = matchLabels[k] === v;
          const volatile = isVolatileLabel(k);
          const chip = (
            <Chip
              key={k}
              size="small"
              label={`${k}=${v}`}
              color={on ? (volatile ? 'warning' : 'primary') : 'default'}
              variant={on ? 'filled' : 'outlined'}
              icon={
                <Icon icon={volatile ? 'mdi:alert' : on ? 'mdi:check' : 'mdi:plus'} width={16} />
              }
              onClick={() => toggle(k, v)}
              sx={{ fontFamily: 'monospace' }}
            />
          );
          return volatile ? (
            <Tooltip
              key={k}
              title={t('Changes on upgrades; a selector with it stops matching then.')}
            >
              {chip}
            </Tooltip>
          ) : (
            chip
          );
        })}
      </Box>
      {others.length > 0 && (
        <Alert
          severity="warning"
          action={
            narrowest.alsoMatched.length < others.length ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => onSelector({ matchLabels: narrowest.matchLabels })}
              >
                {t('Only this {{what}}', { what })}
              </Button>
            ) : undefined
          }
        >
          {t('The selector also matches {{list}}.', { list: others.map(fullName).join(', ') })}
          {narrowest.alsoMatched.length > 0 &&
            ` ${t(
              '{{list}} carry the same labels as {{name}}: no label selector tells them apart, so they are scraped together.',
              {
                list: narrowest.alsoMatched.map(o => fullName(o as Obj)).join(', '),
                name: fullName(target),
              }
            )}`}
        </Alert>
      )}
    </Box>
  );
}
