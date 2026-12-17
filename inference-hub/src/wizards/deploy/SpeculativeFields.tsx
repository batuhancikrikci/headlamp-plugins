import { Alert, Autocomplete, Box, Grid, MenuItem, TextField, Typography } from '@mui/material';
import React from 'react';
import { isServed } from '../../api/discovery';
import { t } from '../../common/i18n';
import { useResourceList } from '../../hooks/useLive';
import { LocalModelNodeJson } from '../../resources/catalog';
import {
  downloadsIn,
  helperBlocked,
  HelperCandidate,
  mainNodeGroup,
  MTP_METHODS,
  needsModel,
  speculativeConfig,
  SpeculativeMethod,
  SpeculativeSettings,
  withHelper,
} from '../../resources/speculative';
import { cacheOptions, LocalModelCacheJson } from './SourceStep';
import { StepProps } from './stepTypes';

const METHODS: Array<{ id: SpeculativeMethod; label: string; help: string }> = [
  { id: '', label: 'Off', help: '' },
  {
    id: 'eagle3',
    label: 'EAGLE-3',
    help: 'A small EAGLE-3 head trained for the main model proposes the tokens. Pick it from the catalog.',
  },
  {
    id: 'draft_model',
    label: 'Draft model',
    help: 'A smaller model with the same tokenizer proposes the tokens. Pick it from the catalog.',
  },
  {
    id: 'ngram',
    label: 'N-gram',
    help: 'Proposes tokens from repeated text in the prompt; needs no model. Helps with code edits and summaries that quote the input.',
  },
  {
    id: 'mtp',
    label: 'MTP',
    help: 'Uses the multi-token prediction layers of the main model (DeepSeek, Qwen3-Next, GLM and others); needs no model.',
  },
];

/** Speculative decoding of the decode pods of an LLMInferenceService. */
export function SpeculativeFields({ form, update, errors, discovery }: StepProps) {
  const s = form.speculative;
  const set = (patch: Partial<SpeculativeSettings>) => update({ speculative: { ...s, ...patch } });
  const catalogServed = isServed(discovery, 'localmodelcaches');
  const caches = useResourceList<LocalModelCacheJson>(
    'localmodelcaches',
    catalogServed && needsModel(s.method) ? {} : null,
    60000
  );
  const nodeList = useResourceList<LocalModelNodeJson>(
    'localmodelnodes',
    catalogServed && needsModel(s.method) ? {} : null,
    60000
  );
  const candidates: HelperCandidate[] = cacheOptions(caches.items);
  const main =
    form.source === 'catalog' ? candidates.find(c => c.name === form.cacheName) : undefined;
  const nodeGroup = main ? mainNodeGroup(main, form.nodeGroup) : '';
  // Without read access to the nodes the download is not checked.
  const nodes = nodeList.forbidden || nodeList.loading ? undefined : nodeList.items;
  const helper = candidates.find(c => c.name === s.cache);
  const ready = !caches.loading && !nodeList.loading;
  const blocked =
    needsModel(s.method) && helper && ready
      ? helperBlocked(main, helper, nodeGroup, nodes) || ''
      : '';

  // Keep the reason and the PVC in step with the catalog and the main model.
  React.useEffect(() => {
    if (!ready || !needsModel(s.method)) return;
    const patch: Partial<typeof form> = {};
    if (blocked !== form.speculativeBlocked) patch.speculativeBlocked = blocked;
    if (main && helper) {
      const next = withHelper(s, main, helper, nodeGroup);
      if (next.pvc !== s.pvc || next.storageKey !== s.storageKey) patch.speculative = next;
    }
    if (Object.keys(patch).length) update(patch);
  }, [ready, s, blocked, form.speculativeBlocked, main, helper, nodeGroup, update]);

  const config = speculativeConfig(s);
  const help = METHODS.find(m => m.id === s.method)?.help;

  return (
    <Box>
      <Typography variant="subtitle2">{t('Speculative decoding')}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>
        {t(
          'vLLM gets --speculative-config in VLLM_ADDITIONAL_ARGS of the decode pods (KServe has no field for it). It speeds up answers at low load and costs GPU memory and compute.'
        )}
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={4}>
          <TextField
            select
            fullWidth
            label={t('Method')}
            value={s.method}
            onChange={e => {
              const method = e.target.value as SpeculativeMethod;
              set({
                method,
                ...(needsModel(method) ? {} : { cache: '', storageKey: '', pvc: '' }),
              });
            }}
          >
            {METHODS.map(m => (
              <MenuItem key={m.id || 'off'} value={m.id}>
                {t(m.label)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        {s.method && (
          <Grid item xs={6} sm={4}>
            <TextField
              fullWidth
              type="number"
              label={t('Speculative tokens')}
              value={s.tokens || ''}
              onChange={e => set({ tokens: Number(e.target.value) || 0 })}
            />
          </Grid>
        )}
        {s.method === 'mtp' && (
          <Grid item xs={6} sm={4}>
            <Autocomplete
              freeSolo
              options={MTP_METHODS}
              value={s.mtpMethod}
              onInputChange={(_, v) => set({ mtpMethod: v.trim() })}
              renderInput={p => (
                <TextField
                  {...p}
                  label={t('MTP method name')}
                  helperText={t(
                    'vLLM 0.11 and later take "mtp" for every model; earlier releases want the name of the model type.'
                  )}
                />
              )}
            />
          </Grid>
        )}
        {s.method === 'ngram' && (
          <>
            <Grid item xs={6} sm={2}>
              <TextField
                fullWidth
                type="number"
                label={t('Lookup max')}
                value={s.lookupMax || ''}
                onChange={e => set({ lookupMax: Number(e.target.value) || 0 })}
              />
            </Grid>
            <Grid item xs={6} sm={2}>
              <TextField
                fullWidth
                type="number"
                label={t('Lookup min')}
                value={s.lookupMin || ''}
                onChange={e => set({ lookupMin: Number(e.target.value) || 0 })}
              />
            </Grid>
          </>
        )}
        {needsModel(s.method) && (
          <Grid item xs={12}>
            <HelperPicker
              candidates={candidates}
              main={main}
              nodeGroup={nodeGroup}
              nodes={nodes}
              value={s.cache}
              onPick={c =>
                main ? update({ speculative: withHelper(s, main, c, nodeGroup) }) : undefined
              }
            />
          </Grid>
        )}
        {s.method && (
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              minRows={1}
              label={t('Additional settings (JSON, optional)')}
              placeholder='{"draft_tensor_parallel_size": 1}'
              value={s.extra}
              onChange={e => set({ extra: e.target.value })}
              helperText={t(
                'More keys of --speculative-config, for settings the form has no field for. The fields above replace keys of the same name.'
              )}
            />
          </Grid>
        )}
      </Grid>
      {help && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
          {t(help)}
        </Typography>
      )}
      {errors.speculative && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {t(errors.speculative)}
        </Alert>
      )}
      {config && !errors.speculative && (
        <Typography
          variant="caption"
          component="pre"
          sx={{ mt: 1, mb: 0, fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}
        >
          --speculative-config '{JSON.stringify(config)}'
        </Typography>
      )}
      {config && form.prefillDecode && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {t('Only the decode pods get it; the prefill pods keep the extra arguments alone.')}
        </Typography>
      )}
    </Box>
  );
}

/** Catalog entries that can be the helper model, with the reason for those that cannot. */
function HelperPicker({
  candidates,
  main,
  nodeGroup,
  nodes,
  value,
  onPick,
}: {
  candidates: HelperCandidate[];
  main?: HelperCandidate;
  nodeGroup: string;
  nodes?: LocalModelNodeJson[];
  value: string;
  onPick: (c: HelperCandidate) => void;
}) {
  if (!main) {
    return (
      <Alert severity="warning">
        {t(
          'The main model is not from the catalog. A draft or EAGLE model is read through the PVC KServe creates for a cached main model, so pick the main model from the catalog first.'
        )}
      </Alert>
    );
  }
  const options = candidates.filter(c => c.name !== main.name);
  const reason = (c: HelperCandidate) => helperBlocked(main, c, nodeGroup, nodes);
  const selected = options.find(c => c.name === value) || null;
  const counts = selected && nodes ? downloadsIn(nodes, selected.name, nodeGroup) : undefined;
  return (
    <Box>
      <Autocomplete
        options={options}
        value={selected}
        getOptionLabel={c => c.name}
        isOptionEqualToValue={(a, b) => a.name === b.name}
        getOptionDisabled={c => !!reason(c)}
        onChange={(_, c) => c && onPick(c)}
        renderOption={(props, c) => (
          <li {...props} key={c.name}>
            <Box>
              <Typography variant="body2">{c.name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {reason(c) ? t(reason(c)!) : c.uri}
              </Typography>
            </Box>
          </li>
        )}
        renderInput={p => (
          <TextField
            {...p}
            label={t('Draft or EAGLE model')}
            helperText={t(
              'From the catalog, cached on node group {{g}} like the main model. It is mounted read-only at /mnt/speculator/<name>.',
              { g: nodeGroup }
            )}
          />
        )}
      />
      {counts && counts.downloaded < counts.nodes && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {t('Downloaded on {{d}} of {{n}} nodes of {{g}}.', {
            d: counts.downloaded,
            n: counts.nodes,
            g: nodeGroup,
          })}
        </Typography>
      )}
      {!nodes && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {t('The local model nodes cannot be read, so the download is not checked.')}
        </Typography>
      )}
    </Box>
  );
}
