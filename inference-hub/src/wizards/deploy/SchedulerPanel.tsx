import { Icon } from '@iconify/react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Grid,
  Radio,
  RadioGroup,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import * as yaml from 'js-yaml';
import React from 'react';
import { isServed } from '../../api/discovery';
import { t } from '../../common/i18n';
import { ChoiceCard } from '../../components/common/ChoiceCard';
import { useCoreList, useResourceList } from '../../hooks/useLive';
import { HYBRID_PLUGINS, isHybrid, LEAST_BUSY_PLUGINS } from '../../resources/eppBuilder';
import {
  configFlowControl,
  EXPERIMENTAL_FLAG,
  flowControlAvailability,
  lintEppConfig,
  PRECISE_BLOCK_SIZE,
  SchedulerStrategy,
  strategyAvailability,
  strategyConfig,
  withPreciseArgs,
} from '../../resources/eppConfig';
import { FAIRNESS_HEADER, PRIORITY_CLASSES } from '../../resources/priorityClasses';
import { versionAtLeast } from '../../resources/scheduler';
import { KubeJson } from '../../resources/types';
import { withArg } from '../../utils/args';
import { DeployForm, MAX_NUM_SEQS, maxNumSeqs } from './deployModel';
import { HybridFields, PluginBuilder } from './PluginSetFields';
import { PriorityClasses } from './PriorityClasses';
import { fieldError, StepProps } from './stepTypes';

const STRATEGIES: Array<{ id: SchedulerStrategy; title: string; text: string; icon: string }> = [
  {
    id: 'default',
    title: 'KServe default',
    text: 'The config KServe ships for its release: prefix cache and load aware, with prefill and decode profiles when the split is on.',
    icon: 'mdi:auto-fix',
  },
  {
    id: 'load',
    title: 'Least busy server',
    text: 'Sends each request to the server with the fewest active requests, without prefix cache affinity. For short prompts, embeddings and speech or image models.',
    icon: 'mdi:scale-balance',
  },
  {
    id: 'hybrid',
    title: 'Prefix cache + load',
    text: 'Weighs the requests waiting on each server against how much of the prompt it most likely has cached, judged by the prompts the scheduler sent it. The weights and thresholds can be set.',
    icon: 'mdi:tune-variant',
  },
  {
    id: 'precise',
    title: 'Precise prefix cache',
    text: 'Sends each request to the server that holds the longest cached prefix of its prompt, from the KV cache events vLLM publishes. Best for long shared prompts and multi-turn chats.',
    icon: 'mdi:database-search-outline',
  },
  {
    id: 'builder',
    title: 'Build from plugins',
    text: 'Pick the scorers with their weights and parameters, and the picker; other plugins, such as filters, can be added with their parameters as YAML.',
    icon: 'mdi:puzzle-outline',
  },
  {
    id: 'configMap',
    title: 'Config from a ConfigMap',
    text: 'An EndpointPickerConfig your team keeps in a ConfigMap of this namespace.',
    icon: 'mdi:file-cog-outline',
  },
  {
    id: 'custom',
    title: 'Custom config',
    text: 'Write the EndpointPickerConfig here; it is checked against the llm-d router release.',
    icon: 'mdi:code-braces',
  },
];

interface ConfigMapJson extends KubeJson {
  data?: Record<string, string>;
}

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

function ConfigMapFields({ form, update, errors }: StepProps) {
  const configMaps = useCoreList<ConfigMapJson>(
    'v1',
    'configmaps',
    true,
    form.namespace ? { namespace: form.namespace } : null,
    60000
  );
  const selected = configMaps.items.find(c => c.metadata.name === form.schedulerConfigMap);
  const keys = Object.keys(selected?.data || {});
  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={7}>
        <Autocomplete
          freeSolo
          options={configMaps.items.map(c => c.metadata.name)}
          value={form.schedulerConfigMap}
          onInputChange={(_, v) => update({ schedulerConfigMap: v })}
          renderInput={p => (
            <TextField
              {...p}
              label={t('ConfigMap')}
              {...fieldError(errors, 'schedulerConfigMap')}
              helperText={errors.schedulerConfigMap || t('In the namespace of the service.')}
            />
          )}
        />
      </Grid>
      <Grid item xs={12} sm={5}>
        <Autocomplete
          freeSolo
          options={keys}
          value={form.schedulerConfigKey}
          onInputChange={(_, v) => update({ schedulerConfigKey: v })}
          renderInput={p => (
            <TextField
              {...p}
              label={t('Key')}
              {...fieldError(errors, 'schedulerConfigKey')}
              helperText={errors.schedulerConfigKey || t('The key that holds the YAML.')}
            />
          )}
        />
      </Grid>
    </Grid>
  );
}

function CustomConfigField({ form, update, errors }: StepProps) {
  const lint = React.useMemo(
    () => lintEppConfig(form.schedulerConfigYaml, form.eppVersion),
    [form.schedulerConfigYaml, form.eppVersion]
  );
  const template = strategyConfig('load', form.eppVersion);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <TextField
        multiline
        minRows={8}
        maxRows={24}
        fullWidth
        label={t('EndpointPickerConfig')}
        value={form.schedulerConfigYaml}
        onChange={e => update({ schedulerConfigYaml: e.target.value })}
        inputProps={{ spellCheck: false, style: { fontFamily: 'monospace', fontSize: 13 } }}
        {...fieldError(errors, 'schedulerConfigYaml')}
        helperText={
          errors.schedulerConfigYaml ||
          t('YAML; written to spec.router.scheduler.config.inline. KServe merges it as it is.')
        }
      />
      {lint.warnings.map(w => (
        <Alert key={w} severity="warning">
          {t(w)}
        </Alert>
      ))}
      {!form.schedulerConfigYaml.trim() && template && (
        <Box>
          <Button
            size="small"
            startIcon={<Icon icon="mdi:file-document-outline" />}
            onClick={() =>
              update({ schedulerConfigYaml: yaml.dump(template, { noRefs: true, lineWidth: -1 }) })
            }
          >
            {t('Start from the least busy server config')}
          </Button>
        </Box>
      )}
    </Box>
  );
}

const SATURATION: Array<{ id: DeployForm['saturation']; label: string; help: string }> = [
  {
    id: 'utilization',
    label: 'The load vLLM reports',
    help: 'The default (utilization-detector): a server is full with 5 requests waiting in vLLM or 80% of its KV cache used. Needs no tuning, but vLLM has a short queue of its own that does not know priorities.',
  },
  {
    id: 'concurrency',
    label: 'A number of requests per server',
    help: 'A server is full when the scheduler has sent it this many requests (concurrency-detector). It reacts at once and keeps the queue in the scheduler, where priorities apply. It does not see the KV cache, so measure the number first.',
  },
  {
    id: 'queue',
    label: 'Requests waiting in vLLM, with a limit of running requests',
    help: 'vLLM runs at most a set number of requests (--max-num-seqs), and a server is full as soon as requests wait in vLLM (utilization-detector). The queue stays in the scheduler, where priorities apply, judged by what vLLM reports rather than by the count of the scheduler. The scheduler reads the metrics every 50 ms, so a burst can put a few requests in the queue of vLLM first.',
  },
];

/** When the servers count as saturated, which is when requests start to wait by priority. */
function SaturationFields({ form, update, errors }: Pick<StepProps, 'form' | 'update' | 'errors'>) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="body2" id="saturation-label">
        {t('Requests start to wait when the servers are full, judged by')}
      </Typography>
      <RadioGroup
        aria-labelledby="saturation-label"
        value={form.saturation}
        onChange={e => update({ saturation: e.target.value as DeployForm['saturation'] })}
      >
        {SATURATION.map(s => (
          <FormControlLabel
            key={s.id}
            value={s.id}
            control={<Radio size="small" />}
            label={
              <Box>
                <Typography variant="body2">{t(s.label)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {t(s.help)}
                </Typography>
              </Box>
            }
            sx={{ alignItems: 'flex-start', mt: 1, '& .MuiRadio-root': { pt: 0.25 } }}
          />
        ))}
      </RadioGroup>
      {form.saturation === 'concurrency' && (
        <Box sx={{ mt: 1.5 }}>
          <TextField
            sx={{ width: 240 }}
            type="number"
            label={t('Requests per server')}
            value={form.maxConcurrency || ''}
            onChange={e => update({ maxConcurrency: Number(e.target.value) || 0 })}
            {...fieldError(errors, 'maxConcurrency')}
          />
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
            {t(
              'It depends on the model, the GPU and the length of prompts and answers. Measure it with a concurrency sweep in the Benchmark mode of the Playground, once per GPU type; when the replicas run on different GPU types, use the lower value.'
            )}
          </Typography>
        </Box>
      )}
      {form.saturation === 'queue' && (
        <QueueDepthFields form={form} update={update} errors={errors} />
      )}
    </Box>
  );
}

/** The requests vLLM runs at once and the waiting requests that make a server full. */
function QueueDepthFields({ form, update, errors }: Pick<StepProps, 'form' | 'update' | 'errors'>) {
  const running = maxNumSeqs(form);
  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField
          sx={{ width: 240 }}
          type="number"
          label={t('Running requests per server')}
          value={Number.isNaN(running) ? '' : running}
          onChange={e => {
            const n = Number(e.target.value);
            update({
              extraArgs: withArg(
                form.extraArgs,
                MAX_NUM_SEQS,
                Number.isInteger(n) && n > 0 ? String(n) : undefined
              ),
            });
          }}
          {...fieldError(errors, 'saturation')}
        />
        <TextField
          sx={{ width: 240 }}
          type="number"
          label={t('Waiting requests per server')}
          value={form.queueDepth || ''}
          onChange={e => update({ queueDepth: Number(e.target.value) || 0 })}
          {...fieldError(errors, 'queueDepth')}
        />
      </Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
        {t(
          'The running requests go into the extra vLLM arguments as --max-num-seqs, so changing them restarts the servers. Pick the highest number that still meets the response time you want: measure it on one replica with prompts and answers like your traffic. With 1 waiting request the queue of vLLM stays shortest; servers also count as full at 80% of their KV cache.'
        )}
      </Typography>
    </Box>
  );
}

/** How long and how many requests may wait in the queue of the scheduler. */
function QueueFields({ form, update, errors }: Pick<StepProps, 'form' | 'update' | 'errors'>) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Grid container spacing={2}>
        <Grid item xs={6} sm={3}>
          <TextField
            fullWidth
            type="number"
            label={t('Longest wait (seconds)')}
            value={form.queueTtl || ''}
            onChange={e => update({ queueTtl: Number(e.target.value) || 0 })}
            {...fieldError(errors, 'queueTtl')}
          />
        </Grid>
        {PRIORITY_CLASSES.map(c => (
          <Grid item xs={6} sm={3} key={c.suffix}>
            <TextField
              fullWidth
              type="number"
              label={t('{{title}} queue', { title: t(c.title) })}
              value={form.queueLimits[c.suffix] || ''}
              onChange={e =>
                update({
                  queueLimits: { ...form.queueLimits, [c.suffix]: Number(e.target.value) || 0 },
                })
              }
              error={!!errors.queueLimits && !(form.queueLimits[c.suffix] >= 1)}
            />
          </Grid>
        ))}
      </Grid>
      {errors.queueLimits && (
        <Typography variant="caption" color="error" component="div" sx={{ mt: 0.5 }}>
          {t(errors.queueLimits)}
        </Typography>
      )}
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
        {t(
          'The queues hold the requests of priority 100, 0 and -10 that wait for a server; other priorities get a queue of 5000 each. A request is refused when its queue is full (429) or when it waited too long (503 with llm-d router 0.9, 429 later). Shorter queues refuse sooner instead of letting clients wait.'
        )}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
        {t(
          'Teams of the same priority are served in turn, so one busy team does not hold up the others (round-robin-fairness-policy). A team is the value of the request header {{header}}; requests without it count as one team.',
          { header: FAIRNESS_HEADER }
        )}
      </Typography>
      <SaturationFields {...{ form, update, errors }} />
      <FormControlLabel
        sx={{ mt: 2 }}
        control={
          <Switch
            size="small"
            checked={form.teamFromClass}
            onChange={e => update({ teamFromClass: e.target.checked })}
          />
        }
        label={t('Count every API key as a team')}
      />
      <Typography variant="caption" color="text.secondary" component="div">
        {t(
          'For gateways that identify clients by API key: an API key policy writes one header, the class, so the scheduler reads the team from it too (agent-identity plugin). A team with three keys of a class gets three turns. Leave it off when the gateway writes both headers, for example from the claims of a JWT.'
        )}
      </Typography>
      {form.teamFromClass && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {versionAtLeast(form.eppVersion, '0.10.0')
            ? t(
                'The plugin is experimental in llm-d router {{v}}, so the scheduler is started with {{flag}}.',
                { v: form.eppVersion, flag: EXPERIMENTAL_FLAG }
              )
            : t(
                'After an upgrade to KServe 0.21 or later, open Edit and save once: the plugin is experimental from llm-d router 0.10 on, and the scheduler then needs {{flag}} to start.',
                { flag: EXPERIMENTAL_FLAG }
              )}
        </Typography>
      )}
    </Box>
  );
}

/** Flow control: queue requests while the model servers are saturated and serve by priority. */
function FlowControlField({ form, update, live, errors }: StepProps) {
  const availability = flowControlAvailability(form.schedulerStrategy);
  const customOn =
    form.schedulerStrategy === 'custom' &&
    configFlowControl(lintEppConfig(form.schedulerConfigYaml, form.eppVersion).value);
  const reported = (live?.status as any)?.router?.scheduler?.features?.flowControl as
    | string
    | undefined;
  return (
    <Box>
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={availability.ok ? form.flowControl : customOn}
            disabled={!availability.ok}
            onChange={e => update({ flowControl: e.target.checked })}
          />
        }
        label={t('Flow control')}
      />
      <Typography variant="caption" color="text.secondary" component="div">
        {t(
          'Queues requests while the model servers are saturated and serves higher priorities first. Without it, requests of priority 0 and above are treated alike.'
        )}
      </Typography>
      {!availability.ok && (
        <Typography variant="caption" color="text.secondary" component="div">
          {t(availability.reason)}
        </Typography>
      )}
      {errors.flowControl && (
        <Typography variant="caption" color="error" component="div">
          {t(errors.flowControl)}
        </Typography>
      )}
      {availability.ok && form.flowControl && <QueueFields {...{ form, update, errors }} />}
      {reported && (
        <Typography variant="caption" color="text.secondary" component="div">
          {t('KServe reports flow control of the running scheduler as {{state}}.', {
            state: reported,
          })}
        </Typography>
      )}
    </Box>
  );
}

/** Settings of the llm-d scheduler, shown when the routing uses it. */
export function SchedulerPanel(props: StepProps) {
  const { form, update, errors, discovery, features, scheduler } = props;

  // Templates are written for the release KServe deploys.
  React.useEffect(() => {
    if (!scheduler.loading && (scheduler.eppVersion || '') !== form.eppVersion) {
      update({ eppVersion: scheduler.eppVersion || '' });
    }
  }, [scheduler.loading, scheduler.eppVersion, form.eppVersion, update]);

  const pools = useResourceList<KubeJson>(
    'inferencepools',
    isServed(discovery, 'inferencepools') && form.namespace ? { namespace: form.namespace } : null,
    60000
  );
  const [usePool, setUsePool] = React.useState(!!form.schedulerPool);
  const [advanced, setAdvanced] = React.useState(!!(form.schedulerCpu || form.schedulerMemory));
  const ctx = {
    eppVersion: form.eppVersion,
    tokenizer: features.schedulerTokenizer,
    prefillDecode: form.prefillDecode,
  };

  const pick = (id: SchedulerStrategy) => {
    // Flow control stays on only for the configs the wizard writes.
    const flow = flowControlAvailability(id).ok ? {} : { flowControl: false };
    if (id === 'precise') {
      update({
        schedulerStrategy: id,
        extraArgs: withPreciseArgs(form.extraArgs, form.servedModelName, form.eppVersion),
        ...flow,
      });
    } else if (id === 'hybrid' && !isHybrid(form.schedulerPlugins)) {
      update({ schedulerStrategy: id, schedulerPlugins: HYBRID_PLUGINS, ...flow });
    } else if (id === 'builder' && form.schedulerStrategy === 'load') {
      // The builder starts from the plugins of the strategy in use.
      update({ schedulerStrategy: id, schedulerPlugins: LEAST_BUSY_PLUGINS, ...flow });
    } else {
      update({ schedulerStrategy: id, ...flow });
    }
  };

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
        <EppVersionLine scheduler={scheduler} />
      </Box>

      <Box>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={usePool}
              onChange={e => {
                setUsePool(e.target.checked);
                if (!e.target.checked) update({ schedulerPool: '' });
              }}
            />
          }
          label={t('Use an existing InferencePool')}
        />
        <Typography variant="caption" color="text.secondary" component="div">
          {t(
            'The service joins a pool and endpoint picker you manage (spec.router.scheduler.pool.ref); KServe then deploys no scheduler, so the settings below do not apply.'
          )}
        </Typography>
        {usePool && (
          <Autocomplete
            sx={{ mt: 1, maxWidth: 420 }}
            freeSolo
            options={pools.items.map(p => p.metadata.name)}
            value={form.schedulerPool}
            onInputChange={(_, v) => update({ schedulerPool: v })}
            renderInput={p => (
              <TextField
                {...p}
                size="small"
                label={t('InferencePool')}
                {...fieldError(errors, 'schedulerPool')}
              />
            )}
          />
        )}
      </Box>

      {!usePool && (
        <>
          <Box>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {t('How the scheduler picks a model server')}
            </Typography>
            <Grid container spacing={1.5}>
              {STRATEGIES.map(s => {
                const availability = strategyAvailability(s.id, ctx);
                const selected = form.schedulerStrategy === s.id;
                return (
                  <Grid item xs={12} sm={6} md={4} key={s.id}>
                    <ChoiceCard
                      selected={selected}
                      // A strategy the service already uses stays selectable.
                      disabled={!availability.ok && !selected}
                      onClick={() => pick(s.id)}
                      aria-pressed={selected}
                      sx={{ p: 1.5 }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Icon icon={s.icon} width={18} />
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {t(s.title)}
                        </Typography>
                      </Box>
                      <Typography variant="caption" color="text.secondary">
                        {t(s.text)}
                      </Typography>
                      {!availability.ok && (
                        <Typography variant="caption" color="warning.main" component="div">
                          {t(availability.reason)}
                        </Typography>
                      )}
                    </ChoiceCard>
                  </Grid>
                );
              })}
            </Grid>
            {errors.schedulerStrategy && (
              <Typography variant="caption" color="error" component="div" sx={{ mt: 1 }}>
                {t(errors.schedulerStrategy)}
              </Typography>
            )}
          </Box>

          {form.schedulerStrategy === 'precise' && (
            <Alert severity="info">
              {t(
                'vLLM has to publish its KV cache events: the extra arguments get --prefix-caching-hash-algo sha256_cbor, --block-size {{b}} and --kv-events-config, and the container the POD_IP and PYTHONHASHSEED variables. They stay when you pick another strategy; remove them from the extra arguments if they are no longer needed.',
                { b: PRECISE_BLOCK_SIZE }
              )}
            </Alert>
          )}
          {form.schedulerStrategy === 'hybrid' && <HybridFields {...props} />}
          {form.schedulerStrategy === 'builder' && <PluginBuilder {...props} />}
          {form.schedulerStrategy === 'configMap' && <ConfigMapFields {...props} />}
          {form.schedulerStrategy === 'custom' && <CustomConfigField {...props} />}

          <FlowControlField {...props} />

          <TextField
            sx={{ width: 240 }}
            type="number"
            label={t('Scheduler replicas')}
            value={form.schedulerReplicas || ''}
            onChange={e => update({ schedulerReplicas: Number(e.target.value) || 0 })}
            {...fieldError(errors, 'schedulerReplicas')}
            helperText={errors.schedulerReplicas || t('Empty: KServe default (1).')}
          />
          {form.schedulerReplicas > 1 && (
            <Alert severity="info">
              {t(
                'KServe runs one active scheduler; the others are standbys that take over when it stops. Standby pods stay "not ready", which is expected, and more replicas do not add queue capacity. Requests waiting in the queue are not handed over to the standby.'
              )}
            </Alert>
          )}

          <Box>
            <Button
              size="small"
              onClick={() => setAdvanced(open => !open)}
              endIcon={<Icon icon={advanced ? 'mdi:chevron-up' : 'mdi:chevron-down'} />}
              aria-expanded={advanced}
            >
              {t('Scheduler resources')}
            </Button>
            <Collapse in={advanced}>
              <Box sx={{ pt: 1.5 }}>
                <Grid container spacing={2}>
                  <Grid item xs={6} sm={3}>
                    <TextField
                      fullWidth
                      label={t('CPU request')}
                      placeholder="1"
                      value={form.schedulerCpu}
                      onChange={e => update({ schedulerCpu: e.target.value.trim() })}
                      {...fieldError(errors, 'schedulerCpu')}
                    />
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <TextField
                      fullWidth
                      label={t('Memory')}
                      placeholder="2Gi"
                      value={form.schedulerMemory}
                      onChange={e => update({ schedulerMemory: e.target.value.trim() })}
                      {...fieldError(errors, 'schedulerMemory')}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      {t(
                        'Empty fields keep the values of the KServe preset. Memory is set as request and limit.'
                      )}
                    </Typography>
                  </Grid>
                </Grid>
              </Box>
            </Collapse>
          </Box>
        </>
      )}

      <PriorityClasses {...props} />
    </Box>
  );
}
