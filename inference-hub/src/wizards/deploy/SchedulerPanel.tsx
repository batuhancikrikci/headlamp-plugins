import { Box, Typography } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import { StepProps } from './stepTypes';

/** The llm-d router release the settings below are checked against. */
function EppVersionLine({ scheduler }: Pick<StepProps, 'scheduler'>) {
  if (scheduler.loading) {
    return (
      <Typography variant="caption" color="text.secondary">
        {t('Reading the llm-d router version…')}
      </Typography>
    );
  }
  if (!scheduler.eppVersion) {
    return (
      <Typography variant="caption" color="text.secondary">
        {t(
          'The llm-d router version could not be read from the KServe scheduler preset (kserve-config-llm-scheduler); only settings that do not depend on it are offered.'
        )}
      </Typography>
    );
  }
  return (
    <Typography variant="caption" color="text.secondary">
      {scheduler.fromService
        ? t('llm-d router {{v}}, set on this service.', { v: scheduler.eppVersion })
        : t('llm-d router {{v}}, from the KServe scheduler preset {{ns}}/{{name}}.', {
            v: scheduler.eppVersion,
            ns: scheduler.source?.namespace,
            name: scheduler.source?.name,
          })}
    </Typography>
  );
}

/** Settings of the llm-d scheduler, shown when the routing uses it. */
export function SchedulerPanel(props: StepProps) {
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <Box>
        <Typography variant="subtitle2">{t('llm-d scheduler')}</Typography>
        <EppVersionLine scheduler={props.scheduler} />
      </Box>
    </Box>
  );
}
