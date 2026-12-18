/**
 * EndpointPickerConfigs made of plugins picked in the form: scorers with weights, a picker, the
 * producer of prefix match data and plugins outside the catalogue, in one scheduling profile. The parameters, their defaults and the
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
  /** The value must be above this. */
  above?: number;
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
export const ACTIVE_REQUEST_SCORER = 'active-request-scorer';
export const NO_HIT_LRU_SCORER = 'no-hit-lru-scorer';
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
  {
    type: 'queue-scorer',
    role: 'scorer',
    label: 'Shortest queue',
    help: 'Scores the requests waiting in vLLM: 1 for the server with the fewest, 0 for the one with the most.',
    params: [],
  },
  {
    type: 'kv-cache-utilization-scorer',
    role: 'scorer',
    label: 'Free KV cache',
    help: 'Scores the share of the KV cache the server has free.',
    params: [],
  },
  {
    type: ACTIVE_REQUEST_SCORER,
    role: 'scorer',
    label: 'Fewest active requests',
    help: 'Scores the requests the scheduler sent the server that have not finished: 1 for an idle server, falling to 0 for the busiest.',
    params: [
      {
        key: 'idleThreshold',
        label: 'Active requests of an idle server',
        kind: 'int',
        defaultValue: fixed(0),
        help: 'Servers with this many or fewer score 1.',
        min: 0,
      },
      {
        key: 'maxBusyScore',
        label: 'Highest score of a busy server',
        kind: 'number',
        defaultValue: fixed(1),
        help: 'Between 0 and 1; below 1 keeps idle servers ahead of busy ones.',
        min: 0,
        max: 1,
      },
    ],
  },
  {
    type: 'running-requests-size-scorer',
    role: 'scorer',
    label: 'Fewest running requests',
    help: 'Scores the requests vLLM runs: 1 for the server with the fewest, 0 for the one with the most.',
    params: [],
  },
  {
    type: 'token-load-scorer',
    role: 'scorer',
    label: 'Fewest tokens in flight',
    help: 'Scores the tokens of the requests the scheduler sent the server that have not finished: 1 without any, falling to 0 at the threshold.',
    params: [
      {
        key: 'queueThresholdTokens',
        label: 'Tokens in flight for a score of 0',
        kind: 'int',
        defaultValue: fixed(4194304),
        min: 1,
      },
    ],
  },
  {
    type: NO_HIT_LRU_SCORER,
    role: 'scorer',
    label: 'Spread new prompts',
    help: 'For a prompt no server has cached, prefers the server that got such a prompt the longest ago, so the caches grow evenly. Reads the prefix matching below.',
    params: [
      {
        key: 'lruSize',
        label: 'Servers remembered',
        kind: 'int',
        defaultValue: fixed(1024),
        min: 1,
      },
    ],
  },
  {
    type: 'lora-affinity-scorer',
    role: 'scorer',
    label: 'LoRA adapter loaded',
    help: 'Scores 1 for a server with the LoRA adapter of the request loaded, 0.8 for one with room to load it.',
    params: [],
  },
  {
    type: 'context-length-aware',
    role: 'scorer',
    label: 'Context length range',
    help: 'Prefers servers whose label holds the length of the prompt, as a range of tokens such as 0-2048.',
    params: [
      {
        key: 'label',
        label: 'Pod label',
        kind: 'string',
        defaultValue: fixed('llm-d.ai/context-length-range'),
      },
      {
        key: 'enableFiltering',
        label: 'Leave out servers outside the range',
        kind: 'bool',
        defaultValue: fixed(false),
      },
      {
        key: 'includeMaxOutputTokens',
        label: 'Count the output tokens the request asks for',
        kind: 'bool',
        defaultValue: fixed(false),
        since: '1.1.0',
      },
    ],
  },
  {
    type: 'session-affinity-scorer',
    role: 'scorer',
    label: 'Same server for a session',
    help: 'The response names its server in a header; requests that send the header back go to the same server. From llm-d router 0.10 the header is set as encodedEndpointHeaderConfig.header in the further parameters.',
    params: [
      {
        key: 'headerName',
        label: 'Header',
        kind: 'string',
        defaultValue: fixed('x-session-token'),
        until: '0.10.0',
      },
    ],
  },
];

const SERVERS_RETURNED: ParamSpec = {
  key: 'maxNumOfEndpoints',
  label: 'Servers returned',
  kind: 'int',
  defaultValue: fixed(1),
  help: 'More than one gives the gateway servers to fall back to.',
  min: 1,
};

export const PICKERS: PluginSpec[] = [
  {
    type: MAX_SCORE_PICKER,
    role: 'picker',
    label: 'Highest score',
    help: 'Sends the request to the server with the highest total score.',
    params: [SERVERS_RETURNED],
  },
  {
    type: 'weighted-random-picker',
    role: 'picker',
    label: 'Random, weighted by score',
    help: 'Picks a server at random, with a chance that grows with its total score; servers with a score of 0 are left out. Spreads the requests more than the highest score.',
    params: [
      SERVERS_RETURNED,
      {
        key: 'temperature',
        label: 'Temperature',
        kind: 'number',
        defaultValue: fixed(1),
        help: 'Below 1 favours the highest scores more, above 1 picks more evenly.',
        since: '1.1.0',
        above: 0,
      },
      {
        key: 'explorationBudget',
        label: 'Chance of a server with a score of 0',
        kind: 'number',
        defaultValue: fixed(0),
        help: 'Between 0 and 1.',
        since: '1.1.0',
        min: 0,
        max: 1,
      },
    ],
  },
  {
    type: 'random-picker',
    role: 'picker',
    label: 'Random',
    help: 'Picks a server at random and ignores the scores.',
    params: [SERVERS_RETURNED],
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

/** The least busy server, as the load strategy writes it. */
export const LEAST_BUSY_PLUGINS: PluginSet = {
  scorers: [builtPlugin(ACTIVE_REQUEST_SCORER)],
  picker: builtPlugin(MAX_SCORE_PICKER),
  producer: builtPlugin(PREFIX_PRODUCER),
  others: [],
};

/** Only the picker. */
export const EMPTY_PLUGINS: PluginSet = {
  scorers: [],
  picker: builtPlugin(MAX_SCORE_PICKER),
  producer: builtPlugin(PREFIX_PRODUCER),
  others: [],
};

/** Scorers that read the prefix matching data of the producer. */
const PREFIX_CONSUMERS = [PREFIX_SCORER, NO_HIT_LRU_SCORER];

/** The prefix matching settings apply to the set. */
export function usesPrefixProducer(set: PluginSet): boolean {
  return set.scorers.some(s => PREFIX_CONSUMERS.includes(s.type)) || producerConfigured(set);
}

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
    const built = (withSpec?: PluginSpec): BuiltPlugin => ({
      type: entry.type,
      ...(entry.name && entry.name !== entry.type ? { name: entry.name } : {}),
      ...splitParams(withSpec, entry.parameters || {}),
      ...(weights.get(name) === undefined ? {} : { weight: weights.get(name) }),
    });
    if (spec?.role === 'producer' && !inProfile && !producer) producer = built(spec);
    else if (spec?.role === 'scorer' && inProfile) scorers.push(built(spec));
    else if (spec?.role === 'picker' && inProfile && !picker && weights.get(name) === undefined) {
      picker = built(spec);
    } else others.push({ ...built(), inProfile });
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

/**
 * The first problem of a plugin set, if any. `reserved` names the plugins the wizard adds next to
 * the set (those of flow control).
 */
export function pluginSetError(
  set: PluginSet,
  eppVersion?: string,
  reserved: string[] = []
): string | undefined {
  const all = [...set.scorers, set.picker, set.producer, ...set.others];
  const added = new Set([PROFILE_HANDLER, ...reserved]);
  const seen = new Set<string>();
  for (const p of all) {
    if (p === set.producer && !producerConfigured(set)) continue;
    const label = pluginSpec(p.type)?.label || p.type || 'A plugin';
    if (!p.type.trim()) return 'Enter the type of every other plugin.';
    if (added.has(refName(p))) {
      return `The wizard adds ${refName(p)} itself; remove it from the other plugins.`;
    }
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
        (param.max !== undefined && n > param.max) ||
        (param.above !== undefined && n <= param.above)
      ) {
        const range =
          param.max !== undefined
            ? `between ${param.min} and ${param.max}`
            : param.above !== undefined
            ? `a number above ${param.above}`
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
