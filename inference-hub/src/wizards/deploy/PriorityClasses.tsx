import { Icon } from '@iconify/react';
import {
  Alert,
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Switch,
  Typography,
} from '@mui/material';
import React from 'react';
import { isServed, locationsOf } from '../../api/discovery';
import { t } from '../../common/i18n';
import { GuardedButton } from '../../components/common/GuardedButton';
import { MultiYamlEditor } from '../../components/common/MultiYamlEditor';
import { useResourceList } from '../../hooks/useLive';
import { configFlowControl, lintEppConfig } from '../../resources/eppConfig';
import { ObjectiveJson, objectiveTargetsPool } from '../../resources/inference';
import {
  kservePoolName,
  objectiveHeader,
  POOL_GROUP,
  PRIORITY_CLASSES,
  priorityObjectiveName,
  priorityObjectives,
} from '../../resources/priorityClasses';
import { KubeJson } from '../../resources/types';
import { DeployForm, usesFlowControl } from './deployModel';
import { StepProps } from './stepTypes';

/** Whether the scheduler config of the form turns flow control on, as far as it can be read. */
function flowControlState(form: DeployForm): 'on' | 'off' | 'unknown' {
  if (form.schedulerPool || form.schedulerStrategy === 'configMap') return 'unknown';
  if (form.schedulerStrategy === 'custom') {
    const value = lintEppConfig(form.schedulerConfigYaml, form.eppVersion).value;
    return value ? (configFlowControl(value) ? 'on' : 'off') : 'unknown';
  }
  return usesFlowControl(form) ? 'on' : 'off';
}

const CLASS_TEXT: Record<string, string> = {
  critical: 'Served first while the model servers are saturated.',
  standard: 'The priority of requests that name no class.',
  batch: 'Waits behind the others; held back first while the servers are saturated.',
};

function ClassRows({ rows }: { rows: Array<{ name: string; priority?: number; text?: string }> }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
      {rows.map(row => (
        <li key={row.name}>
          <Typography variant="body2">
            <Box component="code" sx={{ fontFamily: 'monospace', fontSize: 13 }}>
              {row.name}
            </Box>{' '}
            {t('priority {{p}}', { p: row.priority ?? 0 })}
            {row.text && (
              <Typography component="span" variant="body2" color="text.secondary">
                {' '}
                — {t(row.text)}
              </Typography>
            )}
          </Typography>
        </li>
      ))}
    </Box>
  );
}

/** Priority classes of an existing service: the objectives of its pool, and the missing ones. */
function ExistingClasses({
  form,
  live,
  objectiveApiVersion,
  objectiveGroup,
  poolName,
}: {
  form: DeployForm;
  live: KubeJson;
  objectiveApiVersion: string;
  objectiveGroup: string;
  poolName: string;
}) {
  const [creating, setCreating] = React.useState(false);
  const objectives = useResourceList<ObjectiveJson>(
    'inferenceobjectives',
    { namespace: form.namespace },
    60000
  );
  const pools = useResourceList<KubeJson>('inferencepools', { namespace: form.namespace }, 60000);
  const pool = pools.items.find(p => p.metadata.name === poolName);
  const ofPool = objectives.items.filter(o =>
    objectiveTargetsPool(o, {
      name: poolName,
      namespace: form.namespace,
      group: POOL_GROUP,
      labels: pool?.metadata.labels,
    })
  );
  const missing = PRIORITY_CLASSES.filter(
    c => !objectives.items.some(o => o.metadata.name === priorityObjectiveName(form.name, c.suffix))
  ).map(c => c.suffix);
  const toCreate = React.useMemo(
    () =>
      priorityObjectives({
        name: form.name,
        namespace: form.namespace,
        objectiveApiVersion,
        poolName,
        owner: {
          apiVersion: live.apiVersion || '',
          kind: live.kind || 'LLMInferenceService',
          name: live.metadata.name,
          uid: live.metadata.uid,
        },
        only: missing,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form.name, form.namespace, objectiveApiVersion, poolName, live, missing.join(',')]
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {objectives.loading && !objectives.items.length ? (
        <Typography variant="caption" color="text.secondary">
          {t('Reading the InferenceObjectives…')}
        </Typography>
      ) : ofPool.length ? (
        <ClassRows
          rows={ofPool.map(o => ({ name: o.metadata.name, priority: o.spec?.priority }))}
        />
      ) : (
        <Typography variant="body2" color="text.secondary">
          {t('No InferenceObjective applies to the pool {{pool}} yet.', { pool: poolName })}
        </Typography>
      )}
      {missing.length > 0 && !objectives.loading && (
        <Box>
          <GuardedButton
            size="small"
            check={{
              verb: 'create',
              group: objectiveGroup,
              resource: 'inferenceobjectives',
              namespace: form.namespace,
            }}
            label={
              missing.length === PRIORITY_CLASSES.length
                ? t('Create the priority classes')
                : t('Create the missing priority classes')
            }
            icon="mdi:flag-plus-outline"
            onClick={() => setCreating(true)}
          />
        </Box>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center' }}>
          <Box sx={{ flexGrow: 1 }}>{t('Priority classes of {{name}}', { name: form.name })}</Box>
          <IconButton aria-label={t('Close')} onClick={() => setCreating(false)}>
            <Icon icon="mdi:close" />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {t(
              'The InferenceObjectives are created now, separately from the other changes, and are owned by the service: Kubernetes deletes them with it.'
            )}
          </Typography>
          <MultiYamlEditor
            objects={toCreate}
            submitLabel={t('Create')}
            onCreated={() => {
              setCreating(false);
              objectives.refetch();
            }}
          />
        </DialogContent>
      </Dialog>
    </Box>
  );
}

/**
 * Priority classes of the service: InferenceObjectives of its pool that requests pick with a
 * header. A new service can get Critical / Standard / Batch with it; an existing one lists the
 * objectives of its pool and can create the missing classes.
 */
export function PriorityClasses({ form, update, discovery, live, editing }: StepProps) {
  const loc = locationsOf(discovery, 'inferenceobjectives')[0];
  // KServe reports the pool it created; the name is worked out the same way otherwise.
  const reportedPool = (live?.status as any)?.router?.scheduler?.inferencePool?.name as
    | string
    | undefined;
  const poolName = form.schedulerPool || reportedPool || kservePoolName(form.name || 'name');
  const header = objectiveHeader(form.eppVersion);
  const flow = flowControlState(form);

  const intro = (
    <Box>
      <Typography variant="body2">{t('Priority classes')}</Typography>
      <Typography variant="caption" color="text.secondary" component="div">
        {t(
          'InferenceObjectives of the pool {{pool}}. A request picks one with the header {{header}}: <name>; requests without it run at priority 0.',
          { pool: poolName, header }
        )}
      </Typography>
    </Box>
  );

  if (!loc || !isServed(discovery, 'inferenceobjectives')) {
    return (
      <Box>
        {intro}
        <Typography variant="caption" color="text.secondary" component="div">
          {t('The cluster does not serve the InferenceObjective API, so they are not offered.')}
        </Typography>
      </Box>
    );
  }

  const flowWarning =
    flow === 'off' && (editing || form.priorityClasses) ? (
      <Alert severity="warning">
        {t(
          'Flow control is off: requests of priority 0 and above are treated alike, so only the negative priority of Batch has an effect.'
        )}
      </Alert>
    ) : null;

  if (editing && live) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {intro}
        <ExistingClasses
          form={form}
          live={live}
          objectiveApiVersion={loc.apiVersion}
          objectiveGroup={loc.group}
          poolName={poolName}
        />
        {flowWarning}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {intro}
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={form.priorityClasses}
            onChange={e => update({ priorityClasses: e.target.checked })}
          />
        }
        label={t('Create priority classes with the service')}
      />
      {form.priorityClasses && (
        <>
          <ClassRows
            rows={PRIORITY_CLASSES.map(c => ({
              name: priorityObjectiveName(form.name || 'name', c.suffix),
              priority: c.priority,
              text: CLASS_TEXT[c.suffix],
            }))}
          />
          <Typography variant="caption" color="text.secondary">
            {t(
              'Created after the service and owned by it, so they are deleted with it. Change or add objectives later on the Inference Gateway page.'
            )}
          </Typography>
          {flowWarning}
        </>
      )}
    </Box>
  );
}
