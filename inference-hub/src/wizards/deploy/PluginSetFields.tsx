import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Grid,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import * as yaml from 'js-yaml';
import React from 'react';
import { t } from '../../common/i18n';
import { CopyableCode } from '../../components/common/CopyableCode';
import {
  BuiltPlugin,
  LOAD_AWARE_SCORER,
  paramApplies,
  ParamSpec,
  ParamValue,
  PluginSet,
  pluginSpec,
  PREFIX_PRODUCER_SPEC,
  PREFIX_SCORER,
} from '../../resources/eppBuilder';
import { strategyConfig } from '../../resources/eppConfig';
import { flowControlOf } from './deployModel';
import { StepProps } from './stepTypes';

/** The plugin with a parameter set, or back to its default when the value is undefined. */
export function withParam(p: BuiltPlugin, key: string, value?: ParamValue): BuiltPlugin {
  const params = { ...p.params };
  if (value === undefined) delete params[key];
  else params[key] = value;
  return { ...p, params };
}

/** A field for one parameter of a plugin; empty keeps the plugin's default for the release. */
export function ParamField({
  param,
  value,
  eppVersion,
  onChange,
}: {
  param: ParamSpec;
  value?: ParamValue;
  eppVersion?: string;
  onChange: (value?: ParamValue) => void;
}) {
  const fallback = param.defaultValue(eppVersion);
  if (param.kind === 'bool') {
    return (
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={(value ?? fallback) === true}
            onChange={e => onChange(e.target.checked === fallback ? undefined : e.target.checked)}
          />
        }
        label={<Typography variant="body2">{t(param.label)}</Typography>}
      />
    );
  }
  const numeric = param.kind === 'int' || param.kind === 'number';
  return (
    <TextField
      fullWidth
      size="small"
      type={numeric ? 'number' : 'text'}
      label={t(param.label)}
      placeholder={String(fallback)}
      value={value ?? ''}
      onChange={e => {
        const text = e.target.value.trim();
        onChange(text === '' ? undefined : numeric ? Number(text) : text);
      }}
      helperText={
        param.help
          ? `${t(param.help)} ${t('Default: {{v}}.', { v: String(fallback) })}`
          : t('Default: {{v}}.', { v: String(fallback) })
      }
      InputLabelProps={{ shrink: true }}
    />
  );
}

/** The weight of a scorer in the profile; empty is the router's default of 1. */
export function WeightField({
  plugin,
  label,
  onChange,
}: {
  plugin: BuiltPlugin;
  label?: string;
  onChange: (p: BuiltPlugin) => void;
}) {
  return (
    <TextField
      fullWidth
      size="small"
      type="number"
      label={label || t('Weight')}
      placeholder="1"
      value={plugin.weight ?? ''}
      onChange={e => {
        const text = e.target.value.trim();
        const next = { ...plugin };
        if (text === '') delete next.weight;
        else next.weight = Number(text);
        onChange(next);
      }}
      helperText={t('Default: {{v}}.', { v: '1' })}
      InputLabelProps={{ shrink: true }}
    />
  );
}

/** Fields of the parameters of a plugin that the release reads. */
export function PluginParams({
  plugin,
  eppVersion,
  onChange,
  exclude = [],
}: {
  plugin: BuiltPlugin;
  eppVersion?: string;
  onChange: (p: BuiltPlugin) => void;
  exclude?: string[];
}) {
  const params = (pluginSpec(plugin.type)?.params || []).filter(
    p =>
      !exclude.includes(p.key) &&
      (paramApplies(p, eppVersion) || plugin.params[p.key] !== undefined)
  );
  return (
    <>
      {params.map(param => (
        <Grid item xs={12} sm={6} md={4} key={param.key}>
          <ParamField
            param={param}
            value={plugin.params[param.key]}
            eppVersion={eppVersion}
            onChange={v => onChange(withParam(plugin, param.key, v))}
          />
        </Grid>
      ))}
    </>
  );
}

/** A section that opens on demand, like the scheduler resources. */
export function Expandable({
  title,
  initiallyOpen = false,
  children,
}: {
  title: string;
  initiallyOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(initiallyOpen);
  return (
    <Box>
      <Button
        size="small"
        onClick={() => setOpen(o => !o)}
        endIcon={<Icon icon={open ? 'mdi:chevron-up' : 'mdi:chevron-down'} />}
        aria-expanded={open}
      >
        {title}
      </Button>
      <Collapse in={open}>
        <Box sx={{ pt: 1.5 }}>{children}</Box>
      </Collapse>
    </Box>
  );
}

/** Settings of the producer of prefix match data. */
export function PrefixProducerFields({
  set,
  eppVersion,
  onChange,
}: {
  set: PluginSet;
  eppVersion?: string;
  onChange: (set: PluginSet) => void;
}) {
  const configured = Object.keys(set.producer.params).length > 0;
  return (
    <Expandable title={t(PREFIX_PRODUCER_SPEC.label)} initiallyOpen={configured}>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>
        {t(PREFIX_PRODUCER_SPEC.help)}
      </Typography>
      <Grid container spacing={2}>
        <PluginParams
          plugin={set.producer}
          eppVersion={eppVersion}
          onChange={producer => onChange({ ...set, producer })}
        />
      </Grid>
    </Expandable>
  );
}

/** The config the form writes, to read or copy. */
export function ConfigPreview({ form }: Pick<StepProps, 'form'>) {
  const config = strategyConfig(
    form.schedulerStrategy,
    form.eppVersion,
    flowControlOf(form),
    form.schedulerPlugins
  );
  if (!config) return null;
  return (
    <Expandable title={t('Show the config')}>
      <CopyableCode code={yaml.dump(config, { noRefs: true, lineWidth: -1 })} maxHeight={360} />
    </Expandable>
  );
}

/** Weights and thresholds of the prefix cache + load strategy. */
export function HybridFields({ form, update, errors }: StepProps) {
  const set = form.schedulerPlugins;
  const setScorer = (p: BuiltPlugin) =>
    update({
      schedulerPlugins: { ...set, scorers: set.scorers.map(s => (s.type === p.type ? p : s)) },
    });
  const load = set.scorers.find(s => s.type === LOAD_AWARE_SCORER);
  const prefix = set.scorers.find(s => s.type === PREFIX_SCORER);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography variant="caption" color="text.secondary">
        {t(
          'Each server gets the weighted sum of two scores, and the one with the highest sum gets the request. Waiting requests (load-aware-scorer): 0.5 without requests waiting in vLLM, falling to 0 at the threshold. Prefix cache (prefix-cache-scorer): the share of the prompt the server most likely has cached, judged by the prompts the scheduler sent it. Empty fields keep the defaults of the plugins.'
        )}
      </Typography>
      <Grid container spacing={2}>
        {load && (
          <>
            <Grid item xs={12} sm={6} md={4}>
              <WeightField
                plugin={load}
                label={t('Weight of waiting requests')}
                onChange={setScorer}
              />
            </Grid>
            <PluginParams plugin={load} eppVersion={form.eppVersion} onChange={setScorer} />
          </>
        )}
        {prefix && (
          <>
            <Grid item xs={12} sm={6} md={4}>
              <WeightField
                plugin={prefix}
                label={t('Weight of the prefix cache')}
                onChange={setScorer}
              />
            </Grid>
            <PluginParams plugin={prefix} eppVersion={form.eppVersion} onChange={setScorer} />
          </>
        )}
      </Grid>
      <PrefixProducerFields
        set={set}
        eppVersion={form.eppVersion}
        onChange={schedulerPlugins => update({ schedulerPlugins })}
      />
      {errors.schedulerPlugins && (
        <Typography variant="caption" color="error">
          {t(errors.schedulerPlugins)}
        </Typography>
      )}
      <ConfigPreview form={form} />
    </Box>
  );
}
