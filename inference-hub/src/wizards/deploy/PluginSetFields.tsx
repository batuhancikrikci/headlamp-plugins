import { Icon } from '@iconify/react';
import {
  Alert,
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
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
  builtPlugin,
  EMPTY_PLUGINS,
  HYBRID_PLUGINS,
  LEAST_BUSY_PLUGINS,
  LOAD_AWARE_SCORER,
  paramApplies,
  ParamSpec,
  ParamValue,
  parseExtra,
  PICKERS,
  PluginSet,
  pluginSpec,
  PREFIX_PRODUCER_SPEC,
  PREFIX_SCORER,
  refName,
  SCORERS,
  usesPrefixProducer,
} from '../../resources/eppBuilder';
import { lintEppConfig, strategyConfig } from '../../resources/eppConfig';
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
  withExtra = false,
}: {
  set: PluginSet;
  eppVersion?: string;
  onChange: (set: PluginSet) => void;
  /** Also a field for the further parameters. */
  withExtra?: boolean;
}) {
  const configured = Object.keys(set.producer.params).length > 0 || !!set.producer.extra.trim();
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
        {withExtra && (
          <Grid item xs={12}>
            <ExtraField
              plugin={set.producer}
              onChange={producer => onChange({ ...set, producer })}
            />
          </Grid>
        )}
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
      <Box>
        <Button
          size="small"
          startIcon={<Icon icon="mdi:puzzle-outline" />}
          onClick={() => update({ schedulerStrategy: 'builder' })}
        >
          {t('Customize in the builder')}
        </Button>
      </Box>
    </Box>
  );
}

/** Further parameters of a plugin, as YAML. */
function ExtraField({
  plugin,
  label,
  onChange,
}: {
  plugin: BuiltPlugin;
  label?: string;
  onChange: (p: BuiltPlugin) => void;
}) {
  const invalid = !parseExtra(plugin.extra);
  return (
    <TextField
      fullWidth
      multiline
      minRows={2}
      maxRows={12}
      size="small"
      label={label || t('Further parameters (YAML)')}
      value={plugin.extra}
      onChange={e => onChange({ ...plugin, extra: e.target.value })}
      error={invalid}
      helperText={
        invalid
          ? t('Enter a YAML mapping.')
          : t('A YAML mapping; fields above win over keys of the same name.')
      }
      inputProps={{ spellCheck: false, style: { fontFamily: 'monospace', fontSize: 13 } }}
      InputLabelProps={{ shrink: true }}
    />
  );
}

/** The name of a plugin in the config; empty uses its type. */
function NameField({
  plugin,
  onChange,
}: {
  plugin: BuiltPlugin;
  onChange: (p: BuiltPlugin) => void;
}) {
  return (
    <TextField
      fullWidth
      size="small"
      label={t('Name')}
      placeholder={plugin.type}
      value={plugin.name || ''}
      onChange={e => {
        const name = e.target.value.trim();
        const next = { ...plugin };
        if (name) next.name = name;
        else delete next.name;
        onChange(next);
      }}
      helperText={t('Needed when two plugins share a type.')}
      InputLabelProps={{ shrink: true }}
    />
  );
}

/** A plugin of the builder, in a box of its own. */
function PluginCard({
  title,
  subtitle,
  help,
  onRemove,
  children,
}: {
  title: string;
  /** Type and name in the config. */
  subtitle?: string;
  help?: string;
  onRemove?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        p: 1.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography
              variant="caption"
              color="text.secondary"
              component="div"
              sx={{ fontFamily: 'monospace', wordBreak: 'break-word' }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
        {onRemove && (
          <IconButton
            size="small"
            aria-label={t('Remove {{name}}', { name: title })}
            onClick={onRemove}
          >
            <Icon icon="mdi:close" width={18} />
          </IconButton>
        )}
      </Box>
      {help && (
        <Typography variant="caption" color="text.secondary">
          {t(help)}
        </Typography>
      )}
      {children}
    </Box>
  );
}

/** Name and further parameters of a plugin of the catalogue, opened when set. */
function MoreSettings({
  plugin,
  onChange,
}: {
  plugin: BuiltPlugin;
  onChange: (p: BuiltPlugin) => void;
}) {
  return (
    <Expandable title={t('More settings')} initiallyOpen={!!plugin.name || !!plugin.extra.trim()}>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={4}>
          <NameField plugin={plugin} onChange={onChange} />
        </Grid>
        <Grid item xs={12}>
          <ExtraField plugin={plugin} onChange={onChange} />
        </Grid>
      </Grid>
    </Expandable>
  );
}

const typeAndName = (p: BuiltPlugin) => (p.name ? `${p.type} (${p.name})` : p.type);

const STARTS: Array<{ label: string; set: PluginSet }> = [
  { label: 'Prefix cache + load', set: HYBRID_PLUGINS },
  { label: 'Least busy server', set: LEAST_BUSY_PLUGINS },
  { label: 'Empty', set: EMPTY_PLUGINS },
];

/** Scorers, picker and other plugins of a config built in the form. */
export function PluginBuilder({ form, update, errors }: StepProps) {
  const set = form.schedulerPlugins;
  const v = form.eppVersion;
  const change = (next: Partial<PluginSet>) => update({ schedulerPlugins: { ...set, ...next } });
  const config = strategyConfig('builder', v, flowControlOf(form), set);
  const text = config ? yaml.dump(config, { noRefs: true, lineWidth: -1 }) : '';
  const warnings = React.useMemo(() => (text ? lintEppConfig(text, v).warnings : []), [text, v]);
  const unused = SCORERS.filter(s => !set.scorers.some(p => p.type === s.type));
  const setScorer = (i: number, p: BuiltPlugin) =>
    change({ scorers: set.scorers.map((s, j) => (j === i ? p : s)) });
  const setOther = (i: number, p: BuiltPlugin) =>
    change({ others: set.others.map((s, j) => (j === i ? p : s)) });
  const pickerSpec = pluginSpec(set.picker.type);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography variant="caption" color="text.secondary">
        {t(
          'Each server gets the weighted sum of the scores of the scorers, and the picker picks a server by these sums. Empty fields keep the defaults of the plugins in llm-d router {{v}}.',
          { v }
        )}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <Typography variant="body2">{t('Start from')}</Typography>
        {STARTS.map(s => (
          <Button
            key={s.label}
            size="small"
            variant="outlined"
            onClick={() => update({ schedulerPlugins: s.set })}
          >
            {t(s.label)}
          </Button>
        ))}
      </Box>

      <Typography variant="subtitle2">{t('Scorers')}</Typography>
      {set.scorers.map((p, i) => {
        const spec = pluginSpec(p.type);
        return (
          <PluginCard
            key={`${refName(p)}-${i}`}
            title={t(spec?.label || p.type)}
            subtitle={typeAndName(p)}
            help={spec?.help}
            onRemove={() => change({ scorers: set.scorers.filter((_, j) => j !== i) })}
          >
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={4}>
                <WeightField plugin={p} onChange={next => setScorer(i, next)} />
              </Grid>
              <PluginParams plugin={p} eppVersion={v} onChange={next => setScorer(i, next)} />
            </Grid>
            <MoreSettings plugin={p} onChange={next => setScorer(i, next)} />
          </PluginCard>
        );
      })}
      {set.scorers.length === 0 && (
        <Typography variant="caption" color="text.secondary">
          {t('No scorers: every server scores 0.')}
        </Typography>
      )}
      {unused.length > 0 && (
        <TextField
          select
          size="small"
          sx={{ maxWidth: 420 }}
          label={t('Add a scorer')}
          value=""
          onChange={e => change({ scorers: [...set.scorers, builtPlugin(e.target.value)] })}
        >
          {unused.map(s => (
            <MenuItem key={s.type} value={s.type}>
              {t(s.label)} ({s.type})
            </MenuItem>
          ))}
        </TextField>
      )}

      <Typography variant="subtitle2">{t('Picker')}</Typography>
      <PluginCard
        title={t(pickerSpec?.label || set.picker.type)}
        subtitle={typeAndName(set.picker)}
        help={pickerSpec?.help}
      >
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={4}>
            <TextField
              select
              fullWidth
              size="small"
              label={t('Picker')}
              value={set.picker.type}
              onChange={e => {
                const keys = pluginSpec(e.target.value)?.params.map(p => p.key) || [];
                const params = Object.fromEntries(
                  Object.entries(set.picker.params).filter(([k]) => keys.includes(k))
                );
                change({ picker: { ...set.picker, type: e.target.value, params } });
              }}
            >
              {PICKERS.map(s => (
                <MenuItem key={s.type} value={s.type}>
                  {t(s.label)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <PluginParams
            plugin={set.picker}
            eppVersion={v}
            onChange={picker => change({ picker })}
          />
        </Grid>
        <MoreSettings plugin={set.picker} onChange={picker => change({ picker })} />
      </PluginCard>

      {usesPrefixProducer(set) && (
        <PrefixProducerFields
          set={set}
          eppVersion={v}
          withExtra
          onChange={schedulerPlugins => update({ schedulerPlugins })}
        />
      )}

      <Expandable
        title={t('Other plugins ({{n}})', { n: set.others.length })}
        initiallyOpen={set.others.length > 0}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography variant="caption" color="text.secondary">
            {t(
              'Plugins outside the lists above, such as filters, with their parameters as YAML. Those in the profile run for every request, in this order after the scorers; the others serve plugins that refer to them by name. Only the YAML is checked here.'
            )}
          </Typography>
          {set.others.map((p, i) => (
            <PluginCard
              key={i}
              title={p.type || t('New plugin')}
              subtitle={p.name}
              onRemove={() => change({ others: set.others.filter((_, j) => j !== i) })}
            >
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6} md={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label={t('Type')}
                    value={p.type}
                    onChange={e => setOther(i, { ...p, type: e.target.value.trim() })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={4}>
                  <NameField plugin={p} onChange={next => setOther(i, next)} />
                </Grid>
                <Grid item xs={12} sm={6} md={4}>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={!!p.inProfile}
                        onChange={e => {
                          const next = { ...p, inProfile: e.target.checked };
                          if (!e.target.checked) delete next.weight;
                          setOther(i, next);
                        }}
                      />
                    }
                    label={<Typography variant="body2">{t('In the profile')}</Typography>}
                  />
                </Grid>
                {p.inProfile && (
                  <Grid item xs={12} sm={6} md={4}>
                    <WeightField
                      plugin={p}
                      label={t('Weight, for a scorer')}
                      onChange={next => setOther(i, next)}
                    />
                  </Grid>
                )}
                <Grid item xs={12}>
                  <ExtraField
                    plugin={p}
                    label={t('Parameters (YAML)')}
                    onChange={next => setOther(i, next)}
                  />
                </Grid>
              </Grid>
            </PluginCard>
          ))}
          <Box>
            <Button
              size="small"
              startIcon={<Icon icon="mdi:plus" />}
              onClick={() =>
                change({ others: [...set.others, { ...builtPlugin(''), inProfile: true }] })
              }
            >
              {t('Add a plugin')}
            </Button>
          </Box>
        </Box>
      </Expandable>

      {errors.schedulerPlugins && (
        <Typography variant="caption" color="error">
          {t(errors.schedulerPlugins)}
        </Typography>
      )}
      {warnings.map(w => (
        <Alert key={w} severity="warning">
          {t(w)}
        </Alert>
      ))}
      <ConfigPreview form={form} />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<Icon icon="mdi:code-braces" />}
          disabled={!text}
          onClick={() =>
            update({ schedulerStrategy: 'custom', schedulerConfigYaml: text, flowControl: false })
          }
        >
          {t('Edit as YAML')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t(
            'Copies the config into a custom config to edit by hand; changes there do not come back to the builder.'
          )}
        </Typography>
      </Box>
    </Box>
  );
}
