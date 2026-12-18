/**
 * EndpointPickerConfigs made of plugins picked in the form: scorers with weights, a picker and the
 * producer of prefix match data, in one scheduling profile. The parameters, their defaults and the
 * releases that have them follow the llm-d router sources from 0.9 to 1.1.
 */
import * as yaml from 'js-yaml';
import { versionAtLeast } from './scheduler';

type Json = Record<string, any>;

export type ParamValue = number | string | boolean;

/** A parameter of a plugin with a field in the form. */
export interface ParamSpec {
  key: string;
  label: string;
  kind: 'int' | 'number' | 'string' | 'bool';
  /** The value the plugin uses when the parameter is not set, in a llm-d router release. */
  defaultValue: (eppVersion?: string) => ParamValue;
  help?: string;
  /** First release with the parameter. */
  since?: string;
  /** First release without it. */
  until?: string;
  min?: number;
  max?: number;
}

export interface PluginSpec {
  type: string;
  role: 'scorer' | 'picker' | 'producer';
  label: string;
  help: string;
  params: ParamSpec[];
}

/** The parameter is read by the llm-d router release. */
export function paramApplies(param: ParamSpec, eppVersion?: string): boolean {
  return (
    (!param.since || versionAtLeast(eppVersion, param.since)) &&
    (!param.until || !versionAtLeast(eppVersion, param.until))
  );
}

const fixed = (value: ParamValue) => () => value;

export const PROFILE_HANDLER = 'single-profile-handler';
export const PROFILE_NAME = 'default';
export const PREFIX_SCORER = 'prefix-cache-scorer';
export const LOAD_AWARE_SCORER = 'load-aware-scorer';
export const MAX_SCORE_PICKER = 'max-score-picker';
/** Indexes the prompts the scheduler sent to each server, for the prefix cache scorer. */
export const PREFIX_PRODUCER = 'approx-prefix-cache-producer';

export const SCORERS: PluginSpec[] = [
  {
    type: PREFIX_SCORER,
    role: 'scorer',
    label: 'Prefix cache',
    help: 'Prefers the server that most likely holds the start of the prompt in its KV cache, judged by the prompts the scheduler sent it.',
    params: [
      {
        key: 'matchLengthWeight',
        label: 'Weight of the matched length',
        kind: 'number',
        defaultValue: fixed(0),
        help: 'Between 0 and 1. At 0 only the share of the prompt that matches counts.',
        since: '1.1.0',
        min: 0,
        max: 1,
      },
      {
        key: 'matchLengthScaleTokens',
        label: 'Matched length scale (tokens)',
        kind: 'int',
        defaultValue: fixed(8192),
        since: '1.1.0',
        min: 1,
      },
    ],
  },
  {
    type: LOAD_AWARE_SCORER,
    role: 'scorer',
    label: 'Waiting requests',
    help: 'Scores 0.5 for a server without requests waiting in vLLM, falling to 0 as the waiting requests reach the threshold.',
    params: [
      {
        key: 'threshold',
        label: 'Waiting requests for a score of 0',
        kind: 'int',
        defaultValue: fixed(128),
        min: 1,
      },
    ],
  },
];

export const PICKERS: PluginSpec[] = [
  {
    type: MAX_SCORE_PICKER,
    role: 'picker',
    label: 'Highest score',
    help: 'Sends the request to the server with the highest total score.',
    params: [
      {
        key: 'maxNumOfEndpoints',
        label: 'Servers returned',
        kind: 'int',
        defaultValue: fixed(1),
        help: 'More than one gives the gateway servers to fall back to.',
        min: 1,
      },
    ],
  },
];

export const PREFIX_PRODUCER_SPEC: PluginSpec = {
  type: PREFIX_PRODUCER,
  role: 'producer',
  label: 'Prefix matching',
  help: 'How the scheduler indexes the prompts it sent, which the prefix cache scorer reads. Empty fields keep the defaults of the release.',
  params: [
    {
      key: 'blockSizeTokens',
      label: 'Block size (tokens)',
      kind: 'int',
      defaultValue: v => (versionAtLeast(v, '1.0.0') ? 64 : 16),
      min: 1,
    },
    {
      key: 'maxPrefixTokensToMatch',
      label: 'Longest prefix matched (tokens)',
      kind: 'int',
      defaultValue: fixed(131072),
      min: 1,
    },
    {
      key: 'lruCapacityPerServer',
      label: 'Blocks indexed per server',
      kind: 'int',
      defaultValue: fixed(31250),
      min: 1,
    },
    {
      key: 'autoTune',
      label: 'Tune from the metrics of the servers',
      kind: 'bool',
      defaultValue: fixed(true),
    },
  ],
};

const SPECS = new Map<string, PluginSpec>(
  [...SCORERS, ...PICKERS, PREFIX_PRODUCER_SPEC].map(spec => [spec.type, spec])
);

/** The plugin of the catalogue with this type. */
export function pluginSpec(type: string): PluginSpec | undefined {
  return SPECS.get(type);
}

/** A plugin of a built config. */
export interface BuiltPlugin {
  type: string;
  /** Its name in the config, when it differs from the type. */
  name?: string;
  /** Weight in the profile (scorers); undefined: the router's default of 1. */
  weight?: number;
  /** Parameters with a field in the form; unset ones keep the plugin's default. */
  params: Record<string, ParamValue>;
  /** Further parameters as YAML; the fields win over keys of the same name. */
  extra: string;
  /** Plugins outside the catalogue: the profile refers to it. */
  inProfile?: boolean;
}

export interface PluginSet {
  scorers: BuiltPlugin[];
  picker: BuiltPlugin;
  /** Written only with parameters: otherwise the router adds it with its defaults. */
  producer: BuiltPlugin;
  /** Plugins outside the catalogue, with their parameters as YAML. */
  others: BuiltPlugin[];
}

export const builtPlugin = (type: string, weight?: number): BuiltPlugin => ({
  type,
  params: {},
  extra: '',
  ...(weight === undefined ? {} : { weight }),
});

/** Prefix cache and waiting requests, with the defaults of the plugins. */
export const HYBRID_PLUGINS: PluginSet = {
  scorers: [builtPlugin(LOAD_AWARE_SCORER), builtPlugin(PREFIX_SCORER)],
  picker: builtPlugin(MAX_SCORE_PICKER),
  producer: builtPlugin(PREFIX_PRODUCER),
  others: [],
};

/** The name profiles use for a plugin. */
export const refName = (p: BuiltPlugin) => p.name || p.type;

/** The further parameters as an object; undefined when the YAML is not a mapping. */
export function parseExtra(text: string): Json | undefined {
  if (!text.trim()) return {};
  try {
    const value = yaml.load(text);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Json)
      : undefined;
  } catch {
    return undefined;
  }
}

function pluginEntry(p: BuiltPlugin): Json {
  const parameters = { ...(parseExtra(p.extra) || {}), ...p.params };
  return {
    type: p.type,
    ...(p.name ? { name: p.name } : {}),
    ...(Object.keys(parameters).length ? { parameters } : {}),
  };
}

const profileRef = (p: BuiltPlugin) =>
  p.weight === undefined ? { pluginRef: refName(p) } : { pluginRef: refName(p), weight: p.weight };

/** The producer has settings, so the config names it. */
export function producerConfigured(set: PluginSet): boolean {
  return (
    !!set.producer.name ||
    Object.keys(set.producer.params).length > 0 ||
    Object.keys(parseExtra(set.producer.extra) || {}).length > 0
  );
}

/** plugins and schedulingProfiles of the config. */
export function pluginSetBody(set: PluginSet): Json {
  return {
    plugins: [
      { type: PROFILE_HANDLER },
      ...set.scorers.map(pluginEntry),
      pluginEntry(set.picker),
      ...(producerConfigured(set) ? [pluginEntry(set.producer)] : []),
      ...set.others.map(pluginEntry),
    ],
    schedulingProfiles: [
      {
        name: PROFILE_NAME,
        plugins: [
          ...set.scorers.map(profileRef),
          ...set.others.filter(p => p.inProfile).map(profileRef),
          { pluginRef: refName(set.picker) },
        ],
      },
    ],
  };
}

/** Splits parameters into those with a field of the right kind and the rest, as YAML. */
function splitParams(
  spec: PluginSpec | undefined,
  parameters: Json
): Pick<BuiltPlugin, 'params' | 'extra'> {
  const params: Record<string, ParamValue> = {};
  const rest: Json = {};
  for (const [key, value] of Object.entries(parameters)) {
    const param = spec?.params.find(p => p.key === key);
    const fits =
      param &&
      (param.kind === 'int'
        ? Number.isInteger(value)
        : param.kind === 'number'
        ? typeof value === 'number' && Number.isFinite(value)
        : param.kind === 'bool'
        ? typeof value === 'boolean'
        : typeof value === 'string' && value !== '');
    if (fits) params[key] = value as ParamValue;
    else rest[key] = value;
  }
  return {
    params,
    extra: Object.keys(rest).length ? yaml.dump(rest, { noRefs: true, lineWidth: -1 }) : '',
  };
}

/**
 * The plugin set of the plugins and the single profile of a config; undefined for a config it
 * cannot hold. Plugins of the types in `skip` (those of flow control) are left out.
 */
export function parsePluginSet(config: Json, skip: Set<string>): PluginSet | undefined {
  const plugins = config.plugins;
  const profiles = config.schedulingProfiles;
  if (!Array.isArray(plugins) || !Array.isArray(profiles) || profiles.length !== 1) {
    return undefined;
  }
  const profile = profiles[0];
  const refs = profile?.plugins;
  if (
    !profile ||
    typeof profile !== 'object' ||
    Object.keys(profile).some(k => k !== 'name' && k !== 'plugins') ||
    profile.name !== PROFILE_NAME ||
    !Array.isArray(refs)
  ) {
    return undefined;
  }
  const weights = new Map<string, number | undefined>();
  for (const ref of refs) {
    if (
      !ref ||
      typeof ref.pluginRef !== 'string' ||
      Object.keys(ref).some(k => k !== 'pluginRef' && k !== 'weight') ||
      (ref.weight !== undefined && typeof ref.weight !== 'number') ||
      weights.has(ref.pluginRef)
    ) {
      return undefined;
    }
    weights.set(ref.pluginRef, ref.weight);
  }
  const names = new Set<string>();
  const scorers: BuiltPlugin[] = [];
  const others: BuiltPlugin[] = [];
  let picker: BuiltPlugin | undefined;
  let producer: BuiltPlugin | undefined;
  let handler = false;
  for (const entry of plugins) {
    if (
      !entry ||
      typeof entry.type !== 'string' ||
      !entry.type ||
      Object.keys(entry).some(k => !['type', 'name', 'parameters'].includes(k)) ||
      (entry.name !== undefined && (typeof entry.name !== 'string' || !entry.name)) ||
      (entry.parameters !== undefined &&
        (!entry.parameters ||
          typeof entry.parameters !== 'object' ||
          Array.isArray(entry.parameters)))
    ) {
      return undefined;
    }
    const name: string = entry.name || entry.type;
    if (names.has(name)) return undefined;
    names.add(name);
    if (skip.has(entry.type)) {
      if (weights.has(name)) return undefined;
      continue;
    }
    if (entry.type === PROFILE_HANDLER) {
      if (handler || entry.name || entry.parameters || weights.has(name)) return undefined;
      handler = true;
      continue;
    }
    const spec = pluginSpec(entry.type);
    const inProfile = weights.has(name);
    const built: BuiltPlugin = {
      type: entry.type,
      ...(entry.name && entry.name !== entry.type ? { name: entry.name } : {}),
      ...splitParams(spec, entry.parameters || {}),
      ...(weights.get(name) === undefined ? {} : { weight: weights.get(name) }),
    };
    if (spec?.role === 'producer' && !inProfile && !producer) producer = built;
    else if (spec?.role === 'scorer' && inProfile) scorers.push(built);
    else if (spec?.role === 'picker' && inProfile && !picker && built.weight === undefined) {
      picker = built;
    } else others.push({ ...built, inProfile });
  }
  if (!handler || !picker || [...weights.keys()].some(ref => !names.has(ref))) return undefined;
  return { scorers, picker, producer: producer || builtPlugin(PREFIX_PRODUCER), others };
}

/** The set is the prefix cache + load strategy: those two scorers and the plain picker. */
export function isHybrid(set: PluginSet): boolean {
  const types = set.scorers.map(s => s.type).sort();
  const plain = (p: BuiltPlugin) => !p.name && !p.extra.trim();
  return (
    types.length === 2 &&
    types[0] === LOAD_AWARE_SCORER &&
    types[1] === PREFIX_SCORER &&
    set.scorers.every(plain) &&
    set.picker.type === MAX_SCORE_PICKER &&
    plain(set.picker) &&
    Object.keys(set.picker.params).length === 0 &&
    plain(set.producer) &&
    set.others.length === 0
  );
}

/** The first problem of a plugin set, if any. */
export function pluginSetError(set: PluginSet, eppVersion?: string): string | undefined {
  const all = [...set.scorers, set.picker, set.producer, ...set.others];
  const seen = new Set<string>();
  for (const p of all) {
    if (p === set.producer && !producerConfigured(set)) continue;
    const label = pluginSpec(p.type)?.label || p.type || 'A plugin';
    if (!p.type.trim()) return 'Enter the type of every other plugin.';
    if (seen.has(refName(p))) {
      return `Two plugins are named ${refName(p)}; give one of them a name.`;
    }
    seen.add(refName(p));
    if (p.weight !== undefined && !(Number.isFinite(p.weight) && p.weight > 0)) {
      return `The weight of ${label} must be a number above 0.`;
    }
    for (const param of pluginSpec(p.type)?.params || []) {
      const value = p.params[param.key];
      if (value === undefined || param.kind === 'bool' || param.kind === 'string') continue;
      const n = Number(value);
      if (
        (param.kind === 'int' && !Number.isInteger(n)) ||
        !Number.isFinite(n) ||
        (param.min !== undefined && n < param.min) ||
        (param.max !== undefined && n > param.max)
      ) {
        const range =
          param.max !== undefined
            ? `between ${param.min} and ${param.max}`
            : `${param.kind === 'int' ? 'a whole number' : 'a number'} of ${param.min} or more`;
        return `${label}: ${param.label} must be ${range}.`;
      }
      if (!paramApplies(param, eppVersion)) {
        return `${label}: ${param.label} needs another llm-d router release than ${eppVersion}.`;
      }
    }
    if (!parseExtra(p.extra)) return `${label}: the further parameters must be a YAML mapping.`;
  }
  return undefined;
}

/** Order-free form of a config for comparisons: plugin and profile entries sorted by name. */
export function sortedConfig(config: Json): Json {
  const byName = (a: Json, b: Json, key: (e: Json) => string) => key(a).localeCompare(key(b));
  const out: Json = { ...config };
  delete out.apiVersion;
  if (Array.isArray(out.plugins)) {
    out.plugins = [...out.plugins].sort((a, b) =>
      byName(a, b, e => String(e?.name || e?.type || ''))
    );
  }
  if (Array.isArray(out.schedulingProfiles)) {
    out.schedulingProfiles = out.schedulingProfiles.map((profile: Json) =>
      Array.isArray(profile?.plugins)
        ? {
            ...profile,
            plugins: [...profile.plugins].sort((a, b) =>
              byName(a, b, e => String(e?.pluginRef || ''))
            ),
          }
        : profile
    );
  }
  return out;
}
