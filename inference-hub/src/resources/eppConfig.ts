/**
 * EndpointPickerConfig of the llm-d scheduler: the routing strategies the wizard offers, written
 * for the llm-d router release KServe deploys, and checks for a config typed by hand.
 *
 * The config format and plugin names change between releases and the endpoint picker refuses to
 * start on a config it does not know, so every template here follows the configs KServe ships
 * and tests for that release:
 * - llm-d router 0.9 (KServe 0.20): precise prefix cache routing is one plugin
 *   (precise-prefix-cache-scorer) that listens for the KV events of the vLLM pods;
 * - 0.10 and later (KServe 0.21+): a token producer, a precise prefix cache producer that
 *   discovers the pods, and the prefix cache scorer; KServe deploys the standalone tokenizer the
 *   token producer needs. 1.0 moves the config to apiVersion llm-d.ai/v1.
 */
import * as yaml from 'js-yaml';
import { parseArgEntries, serializeArgs } from '../utils/args';
import { isHybrid, parsePluginSet, PluginSet, pluginSetBody, sortedConfig } from './eppBuilder';
import { objectiveHeader, PRIORITY_CLASSES } from './priorityClasses';
import { parseVersion, versionAtLeast } from './scheduler';

type Json = Record<string, any>;

/**
 * How the scheduler picks a model server:
 * - default: KServe's own config for its release (nothing is written);
 * - load: the least busy server, without prefix cache affinity;
 * - precise: the server that holds the longest cached prefix of the prompt, from the KV events
 *   vLLM publishes;
 * - hybrid: prefix cache and waiting requests, with weights and thresholds set in the form;
 * - builder: scorers, a picker and other plugins picked in the form, in one profile;
 * - configMap: an EndpointPickerConfig kept in a ConfigMap;
 * - custom: an EndpointPickerConfig typed in the wizard.
 */
export type SchedulerStrategy =
  | 'default'
  | 'load'
  | 'hybrid'
  | 'precise'
  | 'builder'
  | 'configMap'
  | 'custom';

/** The strategies whose config the wizard writes. */
export function writesConfig(strategy: SchedulerStrategy): boolean {
  return ['load', 'hybrid', 'precise', 'builder'].includes(strategy);
}

/** Short names of the strategies, for summaries. */
export const STRATEGY_LABELS: Record<SchedulerStrategy, string> = {
  default: 'KServe default',
  load: 'Least busy server',
  hybrid: 'Prefix cache + load',
  precise: 'Precise prefix cache',
  builder: 'Built from plugins',
  configMap: 'Config from a ConfigMap',
  custom: 'Custom config',
};

export const EPP_KIND = 'EndpointPickerConfig';

/** vLLM KV cache block size and hash seed shared by vLLM and precise prefix cache routing. */
export const PRECISE_BLOCK_SIZE = 64;
export const PRECISE_HASH_SEED = '42';
/** Port of the vLLM KV event publisher. */
const KV_EVENTS_PORT = 5557;

/** apiVersion of an EndpointPickerConfig for a llm-d router release. */
export function eppApiVersion(eppVersion?: string): string {
  return versionAtLeast(eppVersion, '1.0.0') ? 'llm-d.ai/v1' : 'llm-d.ai/v1alpha1';
}

/** Releases whose configs the templates are written for (oldest first). */
const TEMPLATE_RELEASES = ['0.9.0', '0.10.0', '1.0.0'];

export interface StrategyContext {
  /** llm-d router release KServe deploys. */
  eppVersion?: string;
  /** KServe deploys the standalone tokenizer of the token producer (0.21 and later). */
  tokenizer: boolean;
  prefillDecode: boolean;
}

/** Whether a strategy can be used, and why not. */
export function strategyAvailability(
  strategy: SchedulerStrategy,
  ctx: StrategyContext
): { ok: true } | { ok: false; reason: string } {
  if (strategy === 'default' || strategy === 'configMap' || strategy === 'custom') {
    return { ok: true };
  }
  if (ctx.prefillDecode) {
    return {
      ok: false,
      reason: 'Not with the prefill/decode split: it needs separate prefill and decode profiles.',
    };
  }
  if (!parseVersion(ctx.eppVersion)) {
    return { ok: false, reason: 'Needs the llm-d router version, which could not be read.' };
  }
  if (!versionAtLeast(ctx.eppVersion, '0.9.0')) {
    return { ok: false, reason: 'Needs llm-d router 0.9 or later.' };
  }
  if (strategy === 'precise' && versionAtLeast(ctx.eppVersion, '0.10.0') && !ctx.tokenizer) {
    return {
      ok: false,
      reason: 'Needs a KServe release that deploys the standalone tokenizer (0.21 or later).',
    };
  }
  return { ok: true };
}

const scorer = (pluginRef: string, weight?: number) =>
  weight === undefined ? { pluginRef } : { pluginRef, weight };

/** EndpointPickerConfig of the load-only strategy: the least busy server. */
function loadConfig(eppVersion: string): Json {
  return {
    apiVersion: eppApiVersion(eppVersion),
    kind: EPP_KIND,
    plugins: [
      { type: 'single-profile-handler' },
      { type: 'active-request-scorer' },
      { type: 'max-score-picker' },
    ],
    schedulingProfiles: [
      {
        name: 'default',
        plugins: [scorer('active-request-scorer'), scorer('max-score-picker')],
      },
    ],
  };
}

/**
 * EndpointPickerConfig of precise prefix cache routing, with the load scorers KServe's sample
 * for the release puts next to it.
 */
function preciseConfig(eppVersion: string): Json {
  const load = [
    { type: 'kv-cache-utilization-scorer' },
    { type: 'queue-scorer' },
    { type: 'active-request-scorer' },
    { type: 'max-score-picker' },
  ];
  const loadRefs = [
    scorer('kv-cache-utilization-scorer', 2),
    scorer('queue-scorer', 2),
    scorer('active-request-scorer', 3),
    scorer('max-score-picker'),
  ];
  if (!versionAtLeast(eppVersion, '0.10.0')) {
    return {
      apiVersion: eppApiVersion(eppVersion),
      kind: EPP_KIND,
      plugins: [
        { type: 'single-profile-handler' },
        {
          type: 'precise-prefix-cache-scorer',
          parameters: {
            tokenProcessorConfig: { blockSize: PRECISE_BLOCK_SIZE, hashSeed: PRECISE_HASH_SEED },
            kvEventsConfig: { zmqEndpoint: `tcp://*:${KV_EVENTS_PORT}` },
          },
        },
        ...load,
      ],
      schedulingProfiles: [
        { name: 'default', plugins: [scorer('precise-prefix-cache-scorer', 3), ...loadRefs] },
      ],
    };
  }
  return {
    apiVersion: eppApiVersion(eppVersion),
    kind: EPP_KIND,
    plugins: [
      { type: 'single-profile-handler' },
      { type: 'token-producer' },
      {
        type: 'precise-prefix-cache-producer',
        parameters: {
          tokenProcessorConfig: { blockSize: PRECISE_BLOCK_SIZE },
          kvEventsConfig: {
            topicFilter: 'kv@',
            discoverPods: true,
            podDiscoveryConfig: { socketPort: KV_EVENTS_PORT },
          },
        },
      },
      {
        type: 'prefix-cache-scorer',
        parameters: { prefixMatchInfoProducerName: 'precise-prefix-cache-producer' },
      },
      ...load,
    ],
    schedulingProfiles: [
      { name: 'default', plugins: [scorer('prefix-cache-scorer', 3), ...loadRefs] },
    ],
  };
}

/** Feature gate of flow control (queueing by priority when the pool is saturated). */
export const FLOW_CONTROL_GATE = 'flowControl';

/** Flow control of the configs the wizard writes. */
export interface FlowControlSettings {
  /** Seconds a request may wait in the scheduler before it is refused. */
  ttl: number;
  /** Requests that may wait per priority class, by the suffix of the class (PRIORITY_CLASSES). */
  queueLimits: Record<string, number>;
  /**
   * Take the team from the header that picks the priority class when the request names no team. An
   * API key policy of a gateway writes a single header, the client ID of the key.
   */
  teamFromClass?: boolean;
  /**
   * Requests one server handles at once: at that many the pool counts as saturated and requests
   * wait in the scheduler. Unset: the endpoint picker judges by the queue and KV cache of vLLM.
   */
  maxConcurrency?: number;
  /**
   * Requests waiting in vLLM at which a server counts as saturated (utilization-detector). With a
   * low value and --max-num-seqs on vLLM the queue stays in the scheduler without the request
   * count of the scheduler. Unset: the detector's default of 5.
   */
  queueDepth?: number;
}

/** Requests that may wait per priority: the default of llm-d router 0.10 and later. */
export const DEFAULT_QUEUE_LIMIT = 5000;

/**
 * The defaults of llm-d router 0.10 and later, written out because 0.9 (KServe 0.20) has no time
 * limit: there a request waits until the client gives up.
 */
export const DEFAULT_FLOW_CONTROL: FlowControlSettings = {
  ttl: 60,
  queueLimits: Object.fromEntries(PRIORITY_CLASSES.map(c => [c.suffix, DEFAULT_QUEUE_LIMIT])),
};

/**
 * Serves the flows of one priority in turn. A flow is the team a request names (its fairness ID);
 * the default policy of the endpoint picker does not tell teams apart.
 */
const FAIRNESS_POLICY = 'round-robin-fairness-policy';

/**
 * Judges saturation by the requests the scheduler has sent to the servers. Without it the
 * endpoint picker adds utilization-detector, which reads the metrics of vLLM.
 */
const CONCURRENCY_DETECTOR = 'concurrency-detector';

/** Judges saturation by the queue and KV cache vLLM reports; the endpoint picker's default. */
const UTILIZATION_DETECTOR = 'utilization-detector';

/** Reads the team of a request from other headers when it carries no fairness ID. */
const AGENT_IDENTITY = 'agent-identity';

/**
 * Plugins llm-d router marks experimental: from 0.10 on the endpoint picker refuses to start with
 * them unless it gets EXPERIMENTAL_FLAG, which 0.9 does not know.
 */
const EXPERIMENTAL_PLUGINS = new Set([
  AGENT_IDENTITY,
  'session-affinity-scorer',
  'qos-contract',
  'weighted-fair-share-fairness-policy',
]);
export const EXPERIMENTAL_FLAG = '--allow-experimental-plugins';

/** The plugins of a config that need EXPERIMENTAL_FLAG in a llm-d router release. */
export function experimentalPlugins(config: unknown, eppVersion?: string): string[] {
  const plugins = (config as Json | undefined)?.plugins;
  if (!Array.isArray(plugins) || !versionAtLeast(eppVersion, '0.10.0')) return [];
  return plugins.map(p => p?.type).filter(type => EXPERIMENTAL_PLUGINS.has(type));
}

/** Whether container arguments allow experimental plugins. */
export function allowsExperimental(args: unknown): boolean {
  return (
    Array.isArray(args) &&
    args.some(a => a === EXPERIMENTAL_FLAG || a === `${EXPERIMENTAL_FLAG}=true`)
  );
}

/**
 * The flowControl section: a band per priority class, and the template of the bands the endpoint
 * picker adds for other priorities. The fields exist in every release since 0.9.
 */
function flowControlSection(flow: FlowControlSettings): Json {
  return {
    defaultRequestTTL: `${flow.ttl}s`,
    defaultPriorityBand: {
      maxRequests: String(DEFAULT_QUEUE_LIMIT),
      fairnessPolicyRef: FAIRNESS_POLICY,
    },
    priorityBands: PRIORITY_CLASSES.map(c => ({
      priority: c.priority,
      maxRequests: String(flow.queueLimits[c.suffix] ?? DEFAULT_QUEUE_LIMIT),
      fairnessPolicyRef: FAIRNESS_POLICY,
    })),
    ...(flow.maxConcurrency
      ? { saturationDetector: { pluginRef: CONCURRENCY_DETECTOR } }
      : flow.queueDepth
      ? { saturationDetector: { pluginRef: UTILIZATION_DETECTOR } }
      : {}),
  };
}

/** The settings behind a flowControl section the wizard wrote; undefined for any other. */
function readFlowControl(config: Json): FlowControlSettings | undefined {
  const section = config.flowControl;
  const ttl = /^(\d+)s$/.exec(String(section?.defaultRequestTTL ?? ''));
  if (!ttl || !Array.isArray(section.priorityBands)) return undefined;
  const queueLimits: Record<string, number> = {};
  for (const c of PRIORITY_CLASSES) {
    const band = (section.priorityBands as Json[]).find(b => b?.priority === c.priority);
    const limit = Number(band?.maxRequests);
    if (!Number.isInteger(limit)) return undefined;
    queueLimits[c.suffix] = limit;
  }
  const plugins: Array<Json | undefined> = Array.isArray(config.plugins) ? config.plugins : [];
  const teamFromClass = plugins.some(p => p?.type === AGENT_IDENTITY);
  const maxConcurrency = plugins.find(p => p?.type === CONCURRENCY_DETECTOR)?.parameters
    ?.maxConcurrency;
  const queueDepth = plugins.find(p => p?.type === UTILIZATION_DETECTOR)?.parameters
    ?.queueDepthThreshold;
  const positive = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;
  return {
    ttl: Number(ttl[1]),
    queueLimits,
    ...(teamFromClass ? { teamFromClass } : {}),
    ...(positive(maxConcurrency) ? { maxConcurrency } : {}),
    ...(positive(queueDepth) ? { queueDepth } : {}),
  };
}

/**
 * The EndpointPickerConfig a template strategy writes; undefined for the other strategies. With
 * flow control the config turns on its feature gate, sets the queue limits and serves the teams of
 * a priority in turn.
 */
export function strategyConfig(
  strategy: SchedulerStrategy,
  eppVersion?: string,
  flow?: FlowControlSettings,
  plugins?: PluginSet
): Json | undefined {
  if (!parseVersion(eppVersion)) return undefined;
  const config =
    strategy === 'load'
      ? loadConfig(eppVersion!)
      : strategy === 'precise'
      ? preciseConfig(eppVersion!)
      : (strategy === 'hybrid' || strategy === 'builder') && plugins
      ? { apiVersion: eppApiVersion(eppVersion), kind: EPP_KIND, ...pluginSetBody(plugins) }
      : undefined;
  return config && flow ? withFlowControl(config, eppVersion, flow) : config;
}

/** A config with flow control turned on and set up. */
function withFlowControl(config: Json, eppVersion: string | undefined, flow: FlowControlSettings) {
  const { apiVersion, kind, plugins, ...rest } = config;
  return {
    apiVersion,
    kind,
    featureGates: [FLOW_CONTROL_GATE],
    plugins: [
      ...plugins,
      { type: FAIRNESS_POLICY },
      ...(flow.teamFromClass
        ? [
            {
              type: AGENT_IDENTITY,
              parameters: { additionalSessionHeaders: [objectiveHeader(eppVersion)] },
            },
          ]
        : []),
      ...(flow.maxConcurrency
        ? [
            {
              type: CONCURRENCY_DETECTOR,
              parameters: { maxConcurrency: flow.maxConcurrency, concurrencyMode: 'requests' },
            },
          ]
        : flow.queueDepth
        ? [{ type: UTILIZATION_DETECTOR, parameters: { queueDepthThreshold: flow.queueDepth } }]
        : []),
    ],
    ...rest,
    flowControl: flowControlSection(flow),
  };
}

/**
 * Whether flow control can be switched on for a strategy: the wizard turns it on in the configs
 * it writes, where it also sets the queue limits. A --feature-gates flag could turn it on for
 * KServe's default config, but only from llm-d router 1.0 on and without the limits.
 */
export function flowControlAvailability(
  strategy: SchedulerStrategy
): { ok: true } | { ok: false; reason: string } {
  if (writesConfig(strategy)) return { ok: true };
  if (strategy === 'custom') {
    return { ok: false, reason: 'Add featureGates: [flowControl] to the config above.' };
  }
  if (strategy === 'configMap') {
    return { ok: false, reason: 'Add featureGates: [flowControl] to the config in the ConfigMap.' };
  }
  return {
    ok: false,
    reason:
      "KServe's default config does not turn it on; pick a strategy whose config the wizard writes.",
  };
}

/** Whether the featureGates of an EndpointPickerConfig turn flow control on (the last entry wins). */
export function configFlowControl(config: unknown): boolean {
  const gates = (config as Json | undefined)?.featureGates;
  let on = false;
  for (const gate of Array.isArray(gates) ? gates : []) {
    const [name, value] = String(gate).split('=');
    if (name !== FLOW_CONTROL_GATE) continue;
    on = value === undefined || value.trim().toLowerCase() === 'true';
  }
  return on;
}

function canonical(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v as Json)
            .sort()
            .map(k => [k, sort((v as Json)[k])])
        )
      : v;
  return JSON.stringify(sort(value));
}

/**
 * The strategy of spec.router.scheduler.config of a live service: a template the wizard writes
 * (for any release), a ConfigMap reference, another inline config, or none (KServe's default).
 */
export function recognizeStrategy(config: Json | undefined): {
  strategy: SchedulerStrategy;
  configMap?: { name: string; key: string };
  yaml?: string;
  /** The inline config turns flow control on. */
  flowControl?: boolean;
  /** Its settings, for a config the wizard wrote. */
  flow?: FlowControlSettings;
  /** The plugins of a config built from them. */
  plugins?: PluginSet;
} {
  if (config?.ref?.name) {
    return {
      strategy: 'configMap',
      configMap: { name: config.ref.name, key: config.ref.key || '' },
    };
  }
  const inline = config?.inline;
  if (!inline || typeof inline !== 'object') return { strategy: 'default' };
  const text = canonical(inline);
  const flow = configFlowControl(inline) ? readFlowControl(inline) : undefined;
  for (const strategy of ['load', 'precise'] as const) {
    for (const release of TEMPLATE_RELEASES) {
      for (const version of [release, '1.1.0']) {
        if (text === canonical(strategyConfig(strategy, version, flow))) {
          return flow ? { strategy, flowControl: true, flow } : { strategy, flowControl: false };
        }
      }
    }
  }
  const plugins = readPluginSet(inline, flow);
  if (plugins) {
    const strategy = isHybrid(plugins) ? 'hybrid' : 'builder';
    return flow
      ? { strategy, flowControl: true, flow, plugins }
      : { strategy, flowControl: false, plugins };
  }
  return {
    strategy: 'custom',
    yaml: yaml.dump(inline, { noRefs: true, lineWidth: -1 }),
    flowControl: configFlowControl(inline),
  };
}

/** Plugins of the flow control the wizard writes. */
const FLOW_CONTROL_PLUGINS = new Set([
  FAIRNESS_POLICY,
  AGENT_IDENTITY,
  CONCURRENCY_DETECTOR,
  UTILIZATION_DETECTOR,
]);

/** Plugins the wizard writes next to a plugin set, which the set must not name. */
export function flowControlPluginNames(flow?: FlowControlSettings): string[] {
  return flow ? [...FLOW_CONTROL_PLUGINS] : [];
}

const API_VERSIONS = ['llm-d.ai/v1', 'llm-d.ai/v1alpha1', 'inference.networking.x-k8s.io/v1alpha1'];

/**
 * The plugins of a config the form can build again: written back with the flow control settings,
 * it must give the same config, apart from the order of the plugins and the apiVersion (written
 * for the release when the form saves it).
 */
function readPluginSet(inline: Json, flow?: FlowControlSettings): PluginSet | undefined {
  const keys = [
    'apiVersion',
    'kind',
    'plugins',
    'schedulingProfiles',
    'featureGates',
    'flowControl',
  ];
  if (
    inline.kind !== EPP_KIND ||
    !API_VERSIONS.includes(inline.apiVersion) ||
    Object.keys(inline).some(k => !keys.includes(k))
  ) {
    return undefined;
  }
  const plugins = parsePluginSet(inline, flow ? FLOW_CONTROL_PLUGINS : new Set());
  if (!plugins) return undefined;
  const text = canonical(sortedConfig(inline));
  const body = { apiVersion: inline.apiVersion, kind: EPP_KIND, ...pluginSetBody(plugins) };
  // The agent-identity header of flow control depends on the release.
  for (const version of [...TEMPLATE_RELEASES, '1.1.0']) {
    const built = flow ? withFlowControl(body, version, flow) : body;
    if (text === canonical(sortedConfig(built))) return plugins;
  }
  return undefined;
}

/** Plugins removed from (or renamed in) the llm-d router, with the release that dropped them. */
const REMOVED_PLUGINS: Record<string, string> = {
  'active-request-filter': '0.10.0',
  'precise-prefix-cache-scorer': '0.11.0',
  'pd-profile-handler': '0.11.0',
  'prefill-header-handler': '0.11.0',
  'disagg-headers-handler': '0.11.0',
  'by-label': '0.11.0',
  'by-label-selector': '0.11.0',
  tokenizer: '0.11.0',
  'data-parallel-profile-handler': '1.0.0',
};
/** Removals KServe migrates itself when it renders the config. */
const MIGRATED_BY_KSERVE = new Set([
  'precise-prefix-cache-scorer',
  'pd-profile-handler',
  'prefill-header-handler',
  'disagg-headers-handler',
]);

/** Plugins the endpoint picker adds itself when a flowControl section refers to them. */
const FLOW_CONTROL_BUILT_IN = new Set([
  'fcfs-ordering-policy',
  'global-strict-fairness-policy',
  'utilization-detector',
]);

/** The plugins a flowControl section refers to. */
function flowControlRefs(section: Json): string[] {
  const bands = [
    section.defaultPriorityBand,
    section.defaultNegativePriorityBand,
    ...(Array.isArray(section.priorityBands) ? section.priorityBands : []),
  ] as Array<Json | undefined>;
  return [
    ...bands.flatMap(b => [b?.fairnessPolicyRef, b?.orderingPolicyRef]),
    section.saturationDetector?.pluginRef,
  ].filter((ref): ref is string => typeof ref === 'string' && !!ref);
}

export interface EppLint {
  errors: string[];
  warnings: string[];
  value?: Json;
}

/** Checks an EndpointPickerConfig typed by hand against the llm-d router release. */
export function lintEppConfig(text: string, eppVersion?: string): EppLint {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!text.trim()) return { errors: ['Enter an EndpointPickerConfig.'], warnings };
  let value: unknown;
  try {
    value = yaml.load(text);
  } catch (err) {
    return { errors: [(err as Error).message.split('\n')[0]], warnings };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { errors: ['The config must be a YAML mapping.'], warnings };
  }
  const cfg = value as Json;
  if (cfg.kind !== EPP_KIND) errors.push(`kind must be ${EPP_KIND}.`);
  const apiVersion = String(cfg.apiVersion || '');
  if (!API_VERSIONS.includes(apiVersion)) {
    errors.push(
      'apiVersion must be llm-d.ai/v1, llm-d.ai/v1alpha1 or inference.networking.x-k8s.io/v1alpha1.'
    );
  } else if (
    apiVersion === 'llm-d.ai/v1' &&
    parseVersion(eppVersion) &&
    !versionAtLeast(eppVersion, '1.0.0')
  ) {
    errors.push(
      `apiVersion llm-d.ai/v1 needs llm-d router 1.0 or later (KServe deploys ${eppVersion}).`
    );
  }
  const plugins = Array.isArray(cfg.plugins) ? (cfg.plugins as Json[]) : [];
  if (cfg.plugins !== undefined && !Array.isArray(cfg.plugins))
    errors.push('plugins must be a list.');
  const names = new Set<string>();
  for (const [i, plugin] of plugins.entries()) {
    if (!plugin || typeof plugin.type !== 'string' || !plugin.type) {
      errors.push(`plugins[${i}] has no type.`);
      continue;
    }
    names.add(plugin.name || plugin.type);
    const removedIn = REMOVED_PLUGINS[plugin.type];
    if (removedIn && versionAtLeast(eppVersion, removedIn)) {
      (MIGRATED_BY_KSERVE.has(plugin.type) ? warnings : errors).push(
        MIGRATED_BY_KSERVE.has(plugin.type)
          ? `${plugin.type} was removed in llm-d router ${removedIn}; KServe rewrites it to its replacement.`
          : `${plugin.type} was removed in llm-d router ${removedIn}.`
      );
    }
  }
  const experimental = experimentalPlugins(cfg, eppVersion);
  if (experimental.length) {
    warnings.push(
      `${experimental.join(
        ', '
      )}: experimental in llm-d router ${eppVersion}; the scheduler is started with ${EXPERIMENTAL_FLAG}.`
    );
  }
  const handlers = plugins.filter(
    p => typeof p?.type === 'string' && p.type.endsWith('-profile-handler')
  );
  if (handlers.length > 1) errors.push('Only one profile handler is allowed.');
  const profiles = cfg.schedulingProfiles;
  if (profiles !== undefined && !Array.isArray(profiles)) {
    errors.push('schedulingProfiles must be a list.');
  } else {
    for (const profile of (profiles || []) as Json[]) {
      for (const entry of (profile?.plugins || []) as Json[]) {
        if (entry?.pluginRef && !names.has(entry.pluginRef)) {
          errors.push(
            `Profile ${profile.name || '?'} refers to ${entry.pluginRef}, which is not in plugins.`
          );
        }
      }
    }
  }
  const gates = Array.isArray(cfg.featureGates) ? (cfg.featureGates as unknown[]) : [];
  if (cfg.flowControl && !gates.some(g => String(g).split('=')[0] === FLOW_CONTROL_GATE)) {
    errors.push('flowControl needs featureGates: [flowControl].');
  }
  if (cfg.flowControl && typeof cfg.flowControl === 'object') {
    for (const ref of new Set(flowControlRefs(cfg.flowControl))) {
      if (!names.has(ref) && !FLOW_CONTROL_BUILT_IN.has(ref)) {
        errors.push(`flowControl refers to ${ref}, which is not in plugins.`);
      }
    }
  }
  return { errors, warnings, value: errors.length ? undefined : cfg };
}

/** The vLLM flags precise prefix cache routing depends on. */
const PRECISE_FLAGS = ['--prefix-caching-hash-algo', '--block-size', '--kv-events-config'];

/**
 * vLLM arguments that publish the KV cache events the scheduler indexes, merged into the extra
 * arguments (replacing earlier values of the same flags). The event topic carries the pod IP;
 * the value is double-quoted so the shell of KServe's preset puts the pod IP in when it starts
 * vLLM. On llm-d router 0.9 vLLM sends the events to the scheduler, later releases let the
 * scheduler connect to each pod.
 */
export function withPreciseArgs(extraArgs: string, model: string, eppVersion?: string): string {
  const endpoint = versionAtLeast(eppVersion, '0.10.0')
    ? `tcp://*:${KV_EVENTS_PORT}`
    : `tcp://{{ ChildName .ObjectMeta.Name \`-epp-service\` }}:${KV_EVENTS_PORT}`;
  const events = `{\\"enable_kv_cache_events\\":true,\\"publisher\\":\\"zmq\\",\\"endpoint\\":\\"${endpoint}\\",\\"topic\\":\\"kv@\${POD_IP}@${model}\\"}`;
  const kept = parseArgEntries(extraArgs).filter(entry => {
    const flag = entry.words[0]?.split('=')[0].replace(/_/g, '-');
    return !PRECISE_FLAGS.includes(flag);
  });
  return serializeArgs([
    ...kept,
    { words: ['--prefix-caching-hash-algo', 'sha256_cbor'] },
    { words: ['--block-size', String(PRECISE_BLOCK_SIZE)] },
    { words: ['--kv-events-config'], raw: `--kv-events-config "${events}"` },
  ]);
}

/** Environment the precise prefix cache arguments read: the pod IP and a fixed hash seed. */
export const PRECISE_ENV = [
  {
    name: 'POD_IP',
    valueFrom: { fieldRef: { apiVersion: 'v1', fieldPath: 'status.podIP' } },
  },
  { name: 'PYTHONHASHSEED', value: PRECISE_HASH_SEED },
];

export type FlowControlState = 'Enabled' | 'Disabled' | 'Unknown';

export interface SchedulerOverview {
  /** spec.router.scheduler.pool.ref: an InferencePool managed outside the service. */
  poolRef?: string;
  strategy: SchedulerStrategy;
  configMap?: { name: string; key: string };
  replicas?: number;
  flowControl: FlowControlState;
  /** Where the flow control state comes from: KServe's status or the spec. */
  flowControlFrom: 'status' | 'spec';
  /** Experimental plugins of the config the scheduler is not allowed to load: it does not start. */
  blockedPlugins: string[];
}

/**
 * The llm-d scheduler of an LLMInferenceService in words: its strategy and whether flow control
 * is on. KServe 0.22 and later report flow control in status.router.scheduler.features; for older
 * releases it is read from the config, and is unknown when a ConfigMap or a --feature-gates flag
 * of the scheduler container may set it.
 */
export function schedulerOverview(
  spec: Json | undefined,
  status?: Json,
  eppVersion?: string
): SchedulerOverview {
  const recognized = recognizeStrategy(spec?.config);
  const reported = status?.features?.flowControl;
  const containers = (spec?.template?.containers || []) as Json[];
  const flagged = containers.some(c =>
    [...(c.command || []), ...(c.args || [])].some((a: unknown) =>
      String(a).startsWith('--feature-gates')
    )
  );
  let flowControl: FlowControlState;
  if (spec?.pool?.ref || recognized.strategy === 'configMap' || flagged) flowControl = 'Unknown';
  else flowControl = recognized.flowControl ? 'Enabled' : 'Disabled';
  return {
    poolRef: spec?.pool?.ref?.name,
    strategy: recognized.strategy,
    configMap: recognized.configMap,
    replicas: typeof spec?.replicas === 'number' ? spec.replicas : undefined,
    blockedPlugins: containers.some(
      c => allowsExperimental(c.args) || allowsExperimental(c.command)
    )
      ? []
      : experimentalPlugins(spec?.config?.inline, eppVersion),
    ...(['Enabled', 'Disabled', 'Unknown'].includes(reported)
      ? { flowControl: reported as FlowControlState, flowControlFrom: 'status' as const }
      : { flowControl, flowControlFrom: 'spec' as const }),
  };
}
