import { Box, Typography } from '@mui/material';
import React from 'react';
import { deleteObject } from '../../api/mutations';
import { t } from '../../common/i18n';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { useCurrentCluster } from '../../hooks/useCluster';
import { InferencePool, ObjectiveJson, objectiveTargetsPool } from '../../resources/inference';

/**
 * Asks before deleting an InferenceObjective. One objective can apply to several pools, so the
 * dialog names all of them, not only the one it was opened from.
 */
export function DeleteObjectiveDialog({
  objective,
  pools,
  onClose,
}: {
  /** The objective to delete; null keeps the dialog closed. */
  objective: ObjectiveJson | null;
  pools: InferencePool[];
  onClose: () => void;
}) {
  const cluster = useCurrentCluster();
  if (!objective) return null;
  const { name, namespace } = objective.metadata;
  const targets = pools.filter(pool =>
    objectiveTargetsPool(objective, { ...pool, labels: pool.raw.metadata.labels })
  );
  return (
    <ConfirmDialog
      open
      danger
      title={t('Delete {{name}}?', { name })}
      message={
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="body2">
            {t('InferenceObjective {{ns}}/{{name}}, priority {{p}}.', {
              ns: namespace,
              name,
              p: objective.spec?.priority ?? 0,
            })}
          </Typography>
          {targets.length > 1 && (
            <Typography variant="body2" color="warning.main">
              {t('It applies to {{n}} pools: {{pools}}.', {
                n: targets.length,
                pools: targets.map(p => p.name).join(', '),
              })}
            </Typography>
          )}
          <Typography variant="body2">
            {t(
              'Requests that still name it keep working; the llm-d scheduler gives them the default priority.'
            )}
          </Typography>
        </Box>
      }
      confirmLabel={t('Delete')}
      onConfirm={() => deleteObject(objective, { cluster })}
      onClose={onClose}
    />
  );
}
