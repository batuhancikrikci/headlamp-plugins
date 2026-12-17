import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import { ObjectiveJson, objectiveTargetsPool } from '../../resources/inference';
import {
  ClientClasses,
  POOL_GROUP,
  PRIORITY_CLASSES,
  splitClients,
} from '../../resources/priorityClasses';

const PLACEHOLDERS: Record<string, string> = {
  critical: 'team-a-live',
  standard: 'team-b-tools',
  batch: 'team-a-nightly',
};

/**
 * Clients that cannot get an objective because one of that name exists in the namespace: for this
 * pool already, or for another one. Objectives are found by name, so a client has one per
 * namespace; before llm-d.ai/v1 it applies to a single pool.
 */
export function takenClients(
  clients: ClientClasses,
  objectives: ObjectiveJson[],
  pool: { name: string; namespace: string; labels?: Record<string, string> }
): { here: string[]; elsewhere: string[] } {
  const here: string[] = [];
  const elsewhere: string[] = [];
  for (const id of Object.values(clients).flat()) {
    const existing = objectives.find(
      o => o.metadata.name === id && o.metadata.namespace === pool.namespace
    );
    if (!existing) continue;
    (objectiveTargetsPool(existing, { ...pool, group: POOL_GROUP }) ? here : elsewhere).push(id);
  }
  return { here, elsewhere };
}

/** One field per priority class for the clients that get it; IDs can be typed or pasted. */
export function ClientFields({
  clients,
  onChange,
  error,
  taken,
}: {
  clients: ClientClasses;
  onChange: (clients: ClientClasses) => void;
  error?: string;
  taken?: { here: string[]; elsewhere: string[] };
}) {
  const set = (suffix: string, values: string[]) =>
    onChange({ ...clients, [suffix]: splitClients(values) });
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {PRIORITY_CLASSES.map(c => {
        const ids = clients[c.suffix] || [];
        return (
          <Autocomplete
            key={c.suffix}
            multiple
            freeSolo
            size="small"
            options={[] as string[]}
            value={ids}
            onChange={(_, values) => set(c.suffix, values as string[])}
            onBlur={e => {
              // Text that was typed but not confirmed with Enter counts too.
              const typed = (e.target as HTMLInputElement).value;
              if (typed?.trim()) set(c.suffix, [...ids, typed]);
            }}
            clearOnBlur
            renderInput={params => (
              <TextField
                {...params}
                label={t('{{title}} clients (priority {{p}})', {
                  title: t(c.title),
                  p: c.priority,
                })}
                placeholder={ids.length ? undefined : PLACEHOLDERS[c.suffix]}
              />
            )}
          />
        );
      })}
      {error && (
        <Typography variant="caption" color="error">
          {t(error)}
        </Typography>
      )}
      {!!taken?.here.length && (
        <Typography variant="caption" color="warning.main">
          {t('Already have an objective for this pool: {{names}}.', {
            names: taken.here.join(', '),
          })}
        </Typography>
      )}
      {!!taken?.elsewhere.length && (
        <Typography variant="caption" color="error">
          {t(
            'An InferenceObjective of this name already applies to another pool of the namespace: {{names}}. With llm-d.ai/v1, add this pool to its poolRefs on the Inference Gateway page; older versions allow one pool per objective, so serve the models from different namespaces.',
            { names: taken.elsewhere.join(', ') }
          )}
        </Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        {t(
          'A client is what the gateway identifies: one API key or token per team and job, so a team can have jobs in different classes. Each gets an InferenceObjective named after it. Press Enter after an ID, or paste a list. Clients without one run at priority 0.'
        )}
      </Typography>
    </Box>
  );
}
