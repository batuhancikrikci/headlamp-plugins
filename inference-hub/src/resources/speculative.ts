/**
 * Speculative decoding for an LLMInferenceService. KServe 0.20 to 0.22 has no field for it, so
 * vLLM gets --speculative-config in VLLM_ADDITIONAL_ARGS of the decode pods. A draft or EAGLE model
 * from the catalog is mounted from the PVC KServe creates for the main model: every PVC of a node
 * group points at the same disk, so models/<id> of the helper model is reachable through it.
 */
import { argValue, withArg } from '../utils/args';
import { cachePvcName, LocalModelNodeJson, storageKey } from './catalog';

export const SPECULATIVE_FLAG = '--speculative-config';
export const SPECULATOR_VOLUME = 'speculator-model';
export const SPECULATOR_ROOT = '/mnt/speculator';
/** Annotation that picks the node group of a service's cached model. */
export const NODE_GROUP_ANNOTATION = 'serving.kserve.io/nodegroup';

export type SpeculativeMethod = '' | 'eagle3' | 'draft_model' | 'ngram' | 'mtp';

/**
 * Names vLLM takes for MTP. Since vLLM 0.11 "mtp" fits every model and the model-specific names
 * are read as "mtp"; earlier releases want the name of the model type.
 */
export const MTP_METHODS = [
  'mtp',
  'deepseek_mtp',
  'qwen3_next_mtp',
  'glm4_moe_mtp',
  'ernie_mtp',
  'mimo_mtp',
  'longcat_flash_mtp',
];

export interface SpeculativeSettings {
  method: SpeculativeMethod;
  /** Catalog entry of the draft or EAGLE model (eagle3, draft_model). */
  cache: string;
  /** Its directory under models/ (storage key of its URI). */
  storageKey: string;
  /** The PVC of the main model in the namespace, which the helper model is read through. */
  pvc: string;
  /** Method name written for mtp. */
  mtpMethod: string;
  tokens: number;
  lookupMax: number;
  lookupMin: number;
  /** More keys of the config as a JSON object; the fields of the form win over them. */
  extra: string;
}

export const NO_SPECULATIVE: SpeculativeSettings = {
  method: '',
  cache: '',
  storageKey: '',
  pvc: '',
  mtpMethod: 'mtp',
  tokens: 3,
  lookupMax: 4,
  lookupMin: 2,
  extra: '',
};

/** The method reads a model from the catalog. */
export function needsModel(method: SpeculativeMethod): boolean {
  return method === 'eagle3' || method === 'draft_model';
}

/** Where the helper model is mounted in the decode container. */
export function speculatorPath(cache: string): string {
  return `${SPECULATOR_ROOT}/${cache}`;
}

/** The extra keys as an object; undefined when the text is not a JSON object. */
export function parseExtra(text: string): Record<string, unknown> | undefined {
  if (!text.trim()) return {};
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The value of --speculative-config; undefined when speculative decoding is off. */
export function speculativeConfig(s: SpeculativeSettings): Record<string, unknown> | undefined {
  if (!s.method) return undefined;
  const config: Record<string, unknown> = {
    ...(parseExtra(s.extra) || {}),
    method: s.method === 'mtp' ? s.mtpMethod || 'mtp' : s.method,
  };
  if (needsModel(s.method)) config.model = speculatorPath(s.cache);
  config.num_speculative_tokens = s.tokens;
  if (s.method === 'ngram') {
    config.prompt_lookup_max = s.lookupMax;
    config.prompt_lookup_min = s.lookupMin;
  }
  return config;
}

/** The vLLM arguments of the decode pods: the extra arguments with --speculative-config. */
export function withSpeculativeArgs(extraArgs: string, s: SpeculativeSettings): string {
  const config = speculativeConfig(s);
  // The preset expands the variable in eval: the JSON goes in single quotes.
  return withArg(extraArgs, SPECULATIVE_FLAG, config ? JSON.stringify(config) : undefined);
}

/**
 * The problem of the settings, if any. `blocked` is why the picked helper model cannot be used,
 * which only the catalog tells.
 */
export function speculativeError(s: SpeculativeSettings, blocked?: string): string | undefined {
  if (!s.method) return undefined;
  if (needsModel(s.method) && blocked) return blocked;
  if (needsModel(s.method) && (!s.cache || !s.storageKey || !s.pvc)) {
    return 'Pick a draft or EAGLE model from the catalog.';
  }
  if (!Number.isInteger(s.tokens) || s.tokens < 1) return 'Enter 1 or more speculative tokens.';
  if (
    s.method === 'ngram' &&
    (!Number.isInteger(s.lookupMin) ||
      !Number.isInteger(s.lookupMax) ||
      s.lookupMin < 1 ||
      s.lookupMax < s.lookupMin)
  ) {
    return 'Enter a lookup window of 1 or more tokens, the largest at least the smallest.';
  }
  if (s.method === 'mtp' && !s.mtpMethod.trim()) return 'Enter the MTP method name.';
  if (!parseExtra(s.extra)) return 'The additional settings must be a JSON object.';
  return undefined;
}

interface Container {
  name?: string;
  volumeMounts?: Array<{ name?: string; mountPath?: string; subPath?: string }>;
  env?: Array<{ name?: string; value?: string }>;
}
interface PodTemplate {
  containers?: Container[];
  volumes?: Array<{ name?: string; persistentVolumeClaim?: { claimName?: string } }>;
}

/**
 * Speculative decoding of a live decode template, and the extra arguments without it. A config
 * the form cannot show stays in the extra arguments.
 */
export function readSpeculative(
  extraArgs: string,
  template: PodTemplate | undefined
): { settings: SpeculativeSettings; extraArgs: string } {
  const off = { settings: NO_SPECULATIVE, extraArgs };
  const text = argValue(extraArgs, SPECULATIVE_FLAG);
  const config = text === undefined ? undefined : parseExtra(text);
  if (!config || typeof config.method !== 'string') return off;
  const { method, model, num_speculative_tokens, prompt_lookup_max, prompt_lookup_min, ...rest } =
    config as Record<string, any>;
  const mtp = method === 'mtp' || method.endsWith('_mtp');
  const kind: SpeculativeMethod = mtp
    ? 'mtp'
    : ['eagle3', 'draft_model', 'ngram'].includes(method)
    ? (method as SpeculativeMethod)
    : '';
  if (!kind || !Number.isInteger(num_speculative_tokens)) return off;
  const settings: SpeculativeSettings = {
    ...NO_SPECULATIVE,
    method: kind,
    mtpMethod: mtp ? method : NO_SPECULATIVE.mtpMethod,
    tokens: num_speculative_tokens,
    extra: Object.keys(rest).length ? JSON.stringify(rest) : '',
  };
  if (kind === 'ngram') {
    if (!Number.isInteger(prompt_lookup_max) || !Number.isInteger(prompt_lookup_min)) return off;
    settings.lookupMax = prompt_lookup_max;
    settings.lookupMin = prompt_lookup_min;
  } else if (prompt_lookup_max !== undefined || prompt_lookup_min !== undefined) {
    return off;
  }
  if (needsModel(kind)) {
    const main = template?.containers?.find(c => c.name === 'main');
    const mount = main?.volumeMounts?.find(m => m.name === SPECULATOR_VOLUME);
    const claim = template?.volumes?.find(v => v.name === SPECULATOR_VOLUME)?.persistentVolumeClaim
      ?.claimName;
    const cache = mount?.mountPath?.startsWith(`${SPECULATOR_ROOT}/`)
      ? mount.mountPath.slice(SPECULATOR_ROOT.length + 1)
      : '';
    const key = /^models\/([0-9a-f]{16})$/.exec(mount?.subPath || '')?.[1];
    if (!cache || !key || !claim || model !== speculatorPath(cache)) return off;
    Object.assign(settings, { cache, storageKey: key, pvc: claim });
  } else if (model !== undefined) {
    return off;
  }
  return { settings, extraArgs: withArg(extraArgs, SPECULATIVE_FLAG) };
}

/** Writes the mount and volume of the helper model into a decode template, or removes them. */
export function applySpeculatorVolume(template: Record<string, any>, s: SpeculativeSettings) {
  const on = needsModel(s.method);
  template.containers = template.containers || [];
  let main = template.containers.find((c: Container) => c.name === 'main');
  if (!main && on) {
    main = { name: 'main' };
    template.containers.push(main);
  }
  if (main) {
    const mounts = (main.volumeMounts || []).filter(
      (m: { name?: string }) => m.name !== SPECULATOR_VOLUME
    );
    if (on) {
      mounts.push({
        name: SPECULATOR_VOLUME,
        mountPath: speculatorPath(s.cache),
        subPath: `models/${s.storageKey}`,
        readOnly: true,
      });
    }
    if (mounts.length) main.volumeMounts = mounts;
    else delete main.volumeMounts;
  }
  const volumes = (template.volumes || []).filter(
    (v: { name?: string }) => v.name !== SPECULATOR_VOLUME
  );
  if (on) {
    volumes.push({ name: SPECULATOR_VOLUME, persistentVolumeClaim: { claimName: s.pvc } });
  }
  if (volumes.length) template.volumes = volumes;
  else delete template.volumes;
}

/** A catalog entry the form can offer as the helper model. */
export interface HelperCandidate {
  name: string;
  uri: string;
  nodeGroups: string[];
}

/** The node group the main model is cached on for a service: its annotation, or the first one. */
export function mainNodeGroup(main: HelperCandidate, annotation?: string): string {
  return annotation || main.nodeGroups[0] || '';
}

/** Nodes of a node group that hold a cached model, and how many have it downloaded. */
export function downloadsIn(
  nodes: LocalModelNodeJson[],
  cache: string,
  nodeGroup: string
): { nodes: number; downloaded: number } {
  let count = 0;
  let downloaded = 0;
  for (const node of nodes) {
    if (!node.spec?.localModels?.some(m => m.modelName === cache && m.nodeGroup === nodeGroup)) {
      continue;
    }
    count++;
    if (node.status?.modelStatus?.[cache] === 'ModelDownloaded') downloaded++;
  }
  return { nodes: count, downloaded };
}

/**
 * Why a catalog entry cannot be the helper model of a main model; undefined when it can. Without
 * readable LocalModelNodes (`nodes` undefined) the download is not checked.
 */
export function helperBlocked(
  main: HelperCandidate | undefined,
  helper: HelperCandidate,
  nodeGroup: string,
  nodes: LocalModelNodeJson[] | undefined
): string | undefined {
  if (!main) {
    return 'The main model is not from the catalog, so KServe creates no PVC to read the helper model through.';
  }
  if (helper.name === main.name) return 'This is the main model.';
  if (!helper.nodeGroups.includes(nodeGroup)) {
    return `Not cached on node group ${nodeGroup}, where the main model is.`;
  }
  if (nodes && downloadsIn(nodes, helper.name, nodeGroup).downloaded === 0) {
    return `Not downloaded on node group ${nodeGroup} yet.`;
  }
  return undefined;
}

/** The settings for a helper model picked from the catalog. */
export function withHelper(
  s: SpeculativeSettings,
  main: HelperCandidate,
  helper: HelperCandidate,
  nodeGroup: string
): SpeculativeSettings {
  return {
    ...s,
    cache: helper.name,
    storageKey: storageKey(helper.uri),
    pvc: cachePvcName(main.name, nodeGroup),
  };
}

/** The settings in words, for summaries. */
export function describeSpeculative(s: SpeculativeSettings): string {
  if (!s.method) return 'off';
  const method = s.method === 'mtp' ? s.mtpMethod : s.method;
  const model = needsModel(s.method) ? ` with ${s.cache}` : '';
  return `${method}${model}, ${s.tokens} token(s)`;
}
