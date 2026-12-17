import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  Grid,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import { usePrometheus } from '../../hooks/usePrometheus';
import { ScalingActuator } from '../../resources/kserveFeatures';
import { decodeLoadQuery, inClusterPrometheus } from '../../utils/sweep';
import { lowerKedaTarget, totalGpus, usesFlowControl } from './deployModel';
import { QuotaCheck } from './QuotaCheck';
import { fieldError, StepProps } from './stepTypes';

const ACTUATORS: Record<ScalingActuator, { label: string; help: string }> = {
  keda: {
    label: 'KEDA trigger on the request load',
    help: 'KServe creates a KEDA ScaledObject that keeps the running and waiting requests per replica near a target. Needs KEDA.',
  },
  wva: {
    label: 'llm-d workload variant autoscaler',
    help: 'KServe creates an HPA or a KEDA ScaledObject that follows the replica count the workload variant autoscaler (WVA) computes. Needs the WVA controller.',
  },
};

/** Backend of spec.scaling of an LLMInferenceService and its settings. */
function LlmAutoscaler({ form, update, errors, features, editing }: StepProps) {
  const prometheus = usePrometheus();
  const offered = features.scalingActuators;
  const supported = offered.includes(form.scalingActuator);

  // A new endpoint starts with a backend the cluster supports; an edited one keeps its own.
  React.useEffect(() => {
    if (!editing && features.known && offered.length && !supported) {
      update({ scalingActuator: offered[0] });
    }
  }, [editing, features.known, offered, supported, update]);

  // Start the trigger with the Prometheus the plugin uses, as seen from inside the cluster.
  const suggested =
    prometheus.status === 'ready' ? inClusterPrometheus(prometheus.endpoint) : undefined;
  React.useEffect(() => {
    if (
      form.scalingActuator === 'keda' &&
      !form.customScaling &&
      !form.kedaPrometheus &&
      suggested &&
      !suggested.startsWith('<')
    ) {
      update({ kedaPrometheus: suggested });
    }
  }, [form.scalingActuator, form.customScaling, form.kedaPrometheus, suggested, update]);

  if (features.known && offered.length === 0) {
    return (
      <Alert severity="warning">
        {t(
          'This KServe release has no autoscaling backend for LLMInferenceService (spec.scaling.keda or spec.scaling.wva). Use a fixed number of replicas.'
        )}
      </Alert>
    );
  }
  const choices = Array.from(new Set([...offered, form.scalingActuator]));
  const lowerTarget = lowerKedaTarget(form);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {choices.length > 1 ? (
        <RadioGroup
          value={form.scalingActuator}
          onChange={e => update({ scalingActuator: e.target.value as ScalingActuator })}
        >
          {choices.map(id => (
            <FormControlLabel
              key={id}
              value={id}
              control={<Radio size="small" />}
              label={
                <Box>
                  <Typography variant="body2">{t(ACTUATORS[id].label)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t(ACTUATORS[id].help)}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: 'flex-start', mb: 1, '& .MuiRadio-root': { pt: 0.25 } }}
            />
          ))}
        </RadioGroup>
      ) : (
        <Box>
          <Typography variant="body2">{t(ACTUATORS[form.scalingActuator].label)}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t(ACTUATORS[form.scalingActuator].help)}
          </Typography>
        </Box>
      )}
      {features.known && !supported && (
        <Alert severity="warning">
          {form.scalingActuator === 'wva'
            ? t(
                'This KServe release no longer supports the workload variant autoscaler: it keeps spec.scaling.wva only to read old objects and does not scale with it. Switch to a KEDA trigger.'
              )
            : t('This KServe release does not support KEDA triggers in spec.scaling.keda.')}
        </Alert>
      )}

      {form.scalingActuator === 'keda' &&
        (form.customScaling ? (
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" onClick={() => update({ customScaling: false })}>
                {t('Replace')}
              </Button>
            }
          >
            {t(
              'The endpoint has its own KEDA triggers; they are kept. Replace them with a trigger on the request load to set it here.'
            )}
          </Alert>
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={8}>
              <TextField
                fullWidth
                label={t('Prometheus address')}
                placeholder="http://prometheus.monitoring.svc:9090"
                value={form.kedaPrometheus}
                onChange={e => update({ kedaPrometheus: e.target.value })}
                {...fieldError(errors, 'kedaPrometheus')}
                helperText={
                  errors.kedaPrometheus ||
                  t('In-cluster URL KEDA queries; it must scrape the vLLM metrics of the pods.')
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="number"
                label={t('Requests per replica')}
                value={form.kedaTarget}
                onChange={e => update({ kedaTarget: Number(e.target.value) })}
                {...fieldError(errors, 'kedaTarget')}
                helperText={
                  errors.kedaTarget ||
                  t('Running plus waiting requests; a Benchmark sweep measures a good value.')
                }
              />
            </Grid>
            <Grid item xs={12}>
              <Typography
                variant="caption"
                color="text.secondary"
                component="div"
                sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
              >
                {decodeLoadQuery(form.namespace || '<namespace>', form.name || '<name>')}
              </Typography>
            </Grid>
            {lowerTarget !== undefined && (
              <Grid item xs={12}>
                <Alert
                  severity="warning"
                  action={
                    form.kedaTarget > lowerTarget && (
                      <Button
                        color="inherit"
                        size="small"
                        onClick={() => update({ kedaTarget: lowerTarget })}
                      >
                        {t('Use {{n}}', { n: lowerTarget })}
                      </Button>
                    )
                  }
                >
                  {t(
                    'Flow control sends at most {{limit}} requests to a server, so the load per replica never gets far enough above this target to add a replica. Set it clearly below the limit.',
                    { limit: form.maxConcurrency }
                  )}
                </Alert>
              </Grid>
            )}
            {usesFlowControl(form) && (
              <Grid item xs={12}>
                <Alert severity="info">
                  {t(
                    'Flow control is on: the requests it queues wait in the scheduler, not in vLLM, so this trigger does not count them while the servers are saturated. Recent llm-d router releases export that queue as llm_d_epp_flow_control_queue_size; add it to your own trigger if Prometheus scrapes the scheduler.'
                  )}
                </Alert>
              </Grid>
            )}
          </Grid>
        ))}

      {form.scalingActuator === 'wva' && (
        <TextField
          select
          sx={{ width: 260 }}
          label={t('Actuator')}
          value={form.wvaActuator}
          onChange={e => update({ wvaActuator: e.target.value as 'hpa' | 'keda' })}
          helperText={t('What applies the replica count the autoscaler computes.')}
        >
          <MenuItem value="hpa">{t('HorizontalPodAutoscaler')}</MenuItem>
          <MenuItem value="keda">{t('KEDA ScaledObject')}</MenuItem>
        </TextField>
      )}
    </Box>
  );
}

export function ScalingStep(props: StepProps) {
  const { form, update, errors, editing } = props;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <RadioGroup
        value={form.autoscale ? 'auto' : 'fixed'}
        onChange={e => update({ autoscale: e.target.value === 'auto' })}
      >
        <FormControlLabel value="fixed" control={<Radio />} label={t('Fixed number of replicas')} />
        <FormControlLabel
          value="auto"
          control={<Radio />}
          label={t('Autoscale between a minimum and a maximum')}
        />
      </RadioGroup>

      {form.autoscale ? (
        <>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <TextField
                fullWidth
                type="number"
                label={t('Minimum')}
                value={form.minReplicas}
                onChange={e => update({ minReplicas: Number(e.target.value) })}
                {...fieldError(errors, 'minReplicas')}
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField
                fullWidth
                type="number"
                label={t('Maximum')}
                value={form.maxReplicas}
                onChange={e => update({ maxReplicas: Number(e.target.value) })}
                {...fieldError(errors, 'maxReplicas')}
              />
            </Grid>
          </Grid>
          {form.mode === 'llm' ? (
            <LlmAutoscaler {...props} />
          ) : (
            <Alert severity="info">
              {form.isvcDeploymentMode === 'Knative'
                ? t('Knative scales on concurrency and can scale to zero when the minimum is 0.')
                : t('KServe creates an HPA for the predictor (CPU utilization by default).')}
            </Alert>
          )}
        </>
      ) : (
        <TextField
          sx={{ width: 200 }}
          type="number"
          label={t('Replicas')}
          value={form.replicas}
          onChange={e => update({ replicas: Number(e.target.value) })}
          {...fieldError(errors, 'replicas')}
        />
      )}

      <Typography variant="body2" color="text.secondary">
        {t('This deployment requests {{n}} GPU device(s) at its minimum size.', {
          n: totalGpus(form),
        })}
      </Typography>

      <QuotaCheck form={form} editing={editing} />
    </Box>
  );
}
