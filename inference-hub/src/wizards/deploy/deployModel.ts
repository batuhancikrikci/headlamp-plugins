/**
 * Deploy Model wizard: form state, validation and generation of the Kubernetes objects.
 * Everything here is pure so it can be unit tested.
 */
import * as yaml from 'js-yaml';
import { HYBRID_PLUGINS, PluginSet, pluginSetError } from '../../resources/eppBuilder';
import {
  DEFAULT_FLOW_CONTROL,
  EXPERIMENTAL_FLAG,
  experimentalPlugins,
  flowControlAvailability,
  flowControlPluginNames,
  FlowControlSettings,
  lintEppConfig,
  PRECISE_ENV,
  SchedulerStrategy,
  STRATEGY_LABELS,
  strategyConfig,
  writesConfig,
} from '../../resources/eppConfig';
import { ScalingActuator } from '../../resources/kserveFeatures';
import {
  ClientClasses,
  clientObjectives,
  clientsError,
  hasClients,
  kservePoolName,
  NO_CLIENTS,
  PRIORITY_CLASSES,
  priorityObjectives,
} from '../../resources/priorityClasses';
import {
  applySpeculatorVolume,
  needsModel,
  NO_SPECULATIVE,
  speculativeError,
  SpeculativeSettings,
  withSpeculativeArgs,
} from '../../resources/speculative';
import { KubeJson } from '../../resources/types';
import { argValue, shellWords } from '../../utils/args';
import { uriScheme } from '../../utils/modelInfo';
import { parseQuantity } from '../../utils/quantity';
import { decodeLoadQuery } from '../../utils/sweep';

export type DeployMode = 'llm' | 'isvc';
/** LLMInferenceService routing: llm-d scheduler, plain HTTPRoute, or in-cluster service only. */
export type RoutingMode = 'scheduler' | 'route' | 'none';
export type IsvcDeploymentMode = '' | 'Standard' | 'Knative';

export interface CacheOption {
  /** LocalModelCache name */
  name: string;
  uri: string;
  modelSize?: string;
  nodeGroups: string[];
}

export interface DeployForm {
  // Source
  source: 'catalog' | 'custom';
  cacheName: string;
  uri: string;
  servedModelName: string;
  /** Create a LocalModelCache for a custom URI. */
  addToCatalog: boolean;
  catalogModelSize: string;
  catalogNodeGroups: string[];
  // Identity
  name: string;
  namespace: string;
  // Serving
  mode: DeployMode;
  routing: RoutingMode;
  gatewayName: string;
  gatewayNamespace: string;
  /** llm-d scheduler: how it picks a model server (see SchedulerStrategy). */
  schedulerStrategy: SchedulerStrategy;
  /** ConfigMap and key with the EndpointPickerConfig (configMap strategy). */
  schedulerConfigMap: string;
  schedulerConfigKey: string;
  /** EndpointPickerConfig typed in the wizard (custom strategy). */
  schedulerConfigYaml: string;
  /** Scorers, picker and their settings (hybrid and builder strategies). */
  schedulerPlugins: PluginSet;
  /** Scheduler (endpoint picker) replicas; 0 leaves KServe's default. */
  schedulerReplicas: number;
  /** Existing InferencePool to use instead of the one KServe creates with its scheduler. */
  schedulerPool: string;
  /** CPU and memory of the scheduler container; empty keeps KServe's preset. */
  schedulerCpu: string;
  schedulerMemory: string;
  /** llm-d router release KServe deploys (detected, not edited): templates are written for it. */
  eppVersion: string;
  /** Flow control in the config of a template strategy: queue requests by priority. */
  flowControl: boolean;
  /** Seconds a request may wait in the scheduler's queue. */
  queueTtl: number;
  /** Requests that may wait per priority class, by the suffix of the class. */
  queueLimits: Record<string, number>;
  /** Take the team from the class header, which an API key policy fills with the client ID. */
  teamFromClass: boolean;
  /**
   * When flow control starts to queue: by the queue and KV cache of vLLM (the default of the
   * endpoint picker), at a number of requests per server, or as soon as requests wait in vLLM,
   * which runs a set number of them (--max-num-seqs in the extra arguments).
   */
  saturation: 'utilization' | 'concurrency' | 'queue';
  /** Requests one server handles at once (concurrency); 0 is not entered yet. */
  maxConcurrency: number;
  /** Requests waiting in vLLM at which a server is full (queue); 0 is not entered yet. */
  queueDepth: number;
  /** Create the Critical / Standard / Batch InferenceObjectives with the service (new only). */
  priorityClasses: boolean;
  /** Clients that get an InferenceObjective of their own with the service (new only). */
  clients: ClientClasses;
  profiles: string[];
  prefillDecode: boolean;
  prefillReplicas: number;
  isvcDeploymentMode: IsvcDeploymentMode;
  runtime: string;
  image: string;
  extraArgs: string;
  /** Speculative decoding of the decode pods (LLMInferenceService). */
  speculative: SpeculativeSettings;
  /** Why the picked helper model cannot be used, from the catalog; not stored. */
  speculativeBlocked: string;
  /** serving.kserve.io/nodegroup of a live service: the node group of its cached model. */
  nodeGroup: string;
  serviceAccountName: string;
  // Resources
  gpuResource: string;
  gpus: number;
  cpu: string;
  memory: string;
  nodeSelector: Record<string, string>;
  // Scaling
  autoscale: boolean;
  replicas: number;
  minReplicas: number;
  maxReplicas: number;
  /** LLMInferenceService autoscaling backend: KEDA triggers or the workload variant autoscaler. */
  scalingActuator: ScalingActuator;
  /** In-cluster Prometheus address the KEDA trigger queries. */
  kedaPrometheus: string;
  /** Concurrent requests (running plus waiting) per replica the KEDA trigger keeps. */
  kedaTarget: number;
  /** Actuator of the workload variant autoscaler. */
  wvaActuator: 'hpa' | 'keda';
  /** The endpoint has KEDA triggers the wizard did not write; they are kept. */
  customScaling: boolean;
}

export function defaultForm(namespace: string): DeployForm {
  return {
    source: 'catalog',
    cacheName: '',
    uri: '',
    servedModelName: '',
    addToCatalog: false,
    catalogModelSize: '',
    catalogNodeGroups: [],
    name: '',
    namespace,
    mode: 'llm',
    routing: 'scheduler',
    gatewayName: '',
    gatewayNamespace: '',
    schedulerStrategy: 'default',
    schedulerConfigMap: '',
    schedulerConfigKey: '',
    schedulerConfigYaml: '',
    schedulerPlugins: HYBRID_PLUGINS,
    schedulerReplicas: 0,
    schedulerPool: '',
    schedulerCpu: '',
    schedulerMemory: '',
    eppVersion: '',
    flowControl: false,
    queueTtl: DEFAULT_FLOW_CONTROL.ttl,
    queueLimits: { ...DEFAULT_FLOW_CONTROL.queueLimits },
    teamFromClass: false,
    saturation: 'utilization',
    maxConcurrency: 0,
    queueDepth: 1,
    priorityClasses: false,
    clients: NO_CLIENTS,
    profiles: [],
    prefillDecode: false,
    prefillReplicas: 1,
    isvcDeploymentMode: '',
    runtime: '',
    image: '',
    extraArgs: '',
    speculative: NO_SPECULATIVE,
    speculativeBlocked: '',
    nodeGroup: '',
    serviceAccountName: '',
    gpuResource: 'nvidia.com/gpu',
    gpus: 1,
    cpu: '4',
    memory: '32Gi',
    nodeSelector: {},
    autoscale: false,
    replicas: 1,
    minReplicas: 1,
    maxReplicas: 3,
    scalingActuator: 'keda',
    kedaPrometheus: '',
    kedaTarget: 16,
    wvaActuator: 'hpa',
    customScaling: false,
  };
}

/** Form fields of the llm-d scheduler settings. */
export const SCHEDULER_KEYS = [
  'schedulerStrategy',
  'schedulerConfigMap',
  'schedulerConfigKey',
  'schedulerConfigYaml',
  'schedulerPlugins',
  'schedulerReplicas',
  'schedulerPool',
  'schedulerCpu',
  'schedulerMemory',
  'flowControl',
  'queueTtl',
  'queueLimits',
  'teamFromClass',
  'saturation',
  'maxConcurrency',
  'queueDepth',
] as const;

/** Form fields of the LLMInferenceService autoscaler (besides the replica range). */
export const AUTOSCALER_KEYS = [
  'scalingActuator',
  'kedaPrometheus',
  'kedaTarget',
  'wvaActuator',
  'customScaling',
] as const;

export const STEPS = ['source', 'serving', 'resources', 'scaling', 'review'] as const;
export type StepId = (typeof STEPS)[number];

export type Errors = Partial<Record<keyof DeployForm, string>>;

const DNS_LABEL = /^[a-z]([-a-z0-9]*[a-z0-9])?$/;
const SUPPORTED_SCHEMES = ['hf', 's3', 'gs', 'pvc', 'oci', 'http', 'https', 'azure'];

/**
 * Suggests a DNS-1035 resource name from a model name. Dots are dropped (version numbers stay
 * together) and other invalid characters become "-", e.g. "Qwen/Qwen3.8-27B" -> "qwen38-27b".
 */
export function suggestName(model: string): string {
  const base = model.split('/').pop() || model;
  return (
    base
      .toLowerCase()
      .replace(/\./g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[^a-z]+/, '')
      .replace(/-+$/, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'model'
  );
}

/**
 * Served model name suggestion for a URI: the model name without its organization or provider,
 * lowercase, without dots, e.g. "hf://Qwen/Qwen3.5-122B-A10B-FP8" -> "qwen35-122b-a10b-fp8".
 */
export function suggestServedName(uri: string): string {
  const path = uri.replace(/^[a-z0-9+.-]+:\/\//i, '').replace(/\/+$/, '');
  const name = path.split('@')[0].split('/').pop()?.split(':')[0] || '';
  return name
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function validateUri(uri: string): string | undefined {
  const value = uri.trim();
  if (!value) return 'Enter the model storage URI.';
  const scheme = /^([a-z0-9+.-]+):\/\//i.exec(value)?.[1]?.toLowerCase();
  if (!scheme || !SUPPORTED_SCHEMES.includes(scheme === 'huggingface' ? 'hf' : scheme)) {
    return 'Use one of hf://, s3://, gs://, pvc://, oci://, https:// or azure://.';
  }
  const rest = value.slice(scheme.length + 3);
  if (!rest || rest.startsWith('/')) return 'The URI has no path.';
  if (uriScheme(value) === 'hf' && rest.split('/').filter(Boolean).length < 2) {
    return 'Hugging Face URIs look like hf://<organization>/<model>.';
  }
  if (/\s/.test(value)) return 'The URI must not contain spaces.';
  return undefined;
}

function validQuantity(v: string) {
  return v.trim() !== '' && isFinite(parseQuantity(v)) && parseQuantity(v) > 0;
}

/**
 * Errors of one step. When editing, `original` is the form of the live object: fields still equal
 * to it are not validated, because the API server already accepted them.
 */
export function validateStep(step: StepId, form: DeployForm, original?: DeployForm): Errors {
  const e: Errors = {};
  if (step === 'source' || step === 'review') {
    if (form.source === 'catalog' && !form.cacheName)
      e.cacheName = 'Pick a model from the catalog.';
    const uriError = validateUri(form.uri);
    if (uriError) e.uri = uriError;
    if (!form.servedModelName.trim()) e.servedModelName = 'Enter the model name clients will use.';
    if (!form.name) e.name = 'Enter a name.';
    else if (!DNS_LABEL.test(form.name) || form.name.length > 63) {
      e.name = 'Use lowercase letters, digits and "-", starting with a letter (max 63).';
    }
    if (!form.namespace) e.namespace = 'Pick a namespace.';
    if (form.source === 'custom' && form.addToCatalog) {
      if (!validQuantity(form.catalogModelSize))
        e.catalogModelSize = 'Enter the model size, e.g. 20Gi.';
      if (form.catalogNodeGroups.length === 0)
        e.catalogNodeGroups = 'Pick at least one node group.';
    }
  }
  if (step === 'serving' || step === 'review') {
    if (
      form.mode === 'llm' &&
      form.prefillDecode &&
      (!Number.isInteger(form.prefillReplicas) || form.prefillReplicas < 1)
    ) {
      e.prefillReplicas = 'Prefill replicas must be at least 1.';
    }
    if (form.gatewayName && !DNS_LABEL.test(form.gatewayName.replace(/\./g, '-'))) {
      e.gatewayName = 'Invalid gateway name.';
    }
    if (form.image && /\s/.test(form.image)) e.image = 'The image must not contain spaces.';
    if (form.mode === 'llm') {
      const error = speculativeError(form.speculative, form.speculativeBlocked);
      if (error) e.speculative = error;
    }
    if (form.mode === 'llm' && form.routing === 'scheduler')
      Object.assign(e, schedulerErrors(form));
  }
  if (step === 'resources' || step === 'review') {
    if (!Number.isInteger(form.gpus) || form.gpus < 0 || form.gpus > 64)
      e.gpus = 'Enter 0 to 64 GPUs.';
    if (!validQuantity(form.cpu)) e.cpu = 'Enter a CPU quantity, e.g. 4 or 500m.';
    if (!validQuantity(form.memory)) e.memory = 'Enter a memory quantity, e.g. 32Gi.';
  }
  if (step === 'scaling' || step === 'review') {
    if (form.autoscale) {
      // spec.scaling.minReplicas of an LLMInferenceService is at least 1.
      const floor = form.mode === 'llm' ? 1 : 0;
      if (!Number.isInteger(form.minReplicas) || form.minReplicas < floor)
        e.minReplicas = floor ? 'Minimum must be at least 1.' : 'Minimum must be 0 or more.';
      if (!Number.isInteger(form.maxReplicas) || form.maxReplicas < Math.max(1, form.minReplicas)) {
        e.maxReplicas = 'Maximum must be at least the minimum (and at least 1).';
      }
      if (form.mode === 'llm' && form.scalingActuator === 'keda' && !form.customScaling) {
        if (!/^https?:\/\/\S+$/.test(form.kedaPrometheus.trim()))
          e.kedaPrometheus =
            'Enter the in-cluster Prometheus URL, e.g. http://prometheus.monitoring.svc:9090.';
        if (!Number.isInteger(form.kedaTarget) || form.kedaTarget < 1)
          e.kedaTarget = 'Enter 1 or more requests per replica.';
      }
    } else if (!Number.isInteger(form.replicas) || form.replicas < 1) {
      e.replicas = 'Replicas must be at least 1.';
    }
  }
  if (original) {
    for (const key of Object.keys(e) as Array<keyof DeployForm>) {
      if (JSON.stringify(form[key]) === JSON.stringify(original[key])) delete e[key];
    }
  }
  return e;
}

/** Errors of the llm-d scheduler settings. */
function schedulerErrors(form: DeployForm): Errors {
  const e: Errors = {};
  const clients = clientsError(form.clients, form.name);
  if (clients) e.clients = clients;
  if (form.schedulerPool) {
    if (!DNS_LABEL.test(form.schedulerPool.replace(/\./g, '-'))) {
      e.schedulerPool = 'Invalid InferencePool name.';
    }
    return e;
  }
  if (form.schedulerStrategy === 'configMap') {
    if (!form.schedulerConfigMap) e.schedulerConfigMap = 'Pick the ConfigMap with the config.';
    if (!form.schedulerConfigKey) e.schedulerConfigKey = 'Pick the key that holds the config.';
  }
  if (form.schedulerStrategy === 'custom') {
    const lint = lintEppConfig(form.schedulerConfigYaml, form.eppVersion);
    if (lint.errors.length) e.schedulerConfigYaml = lint.errors[0];
  }
  if (writesConfig(form.schedulerStrategy)) {
    const config = strategyConfig(
      form.schedulerStrategy,
      form.eppVersion,
      undefined,
      form.schedulerPlugins
    );
    if (form.prefillDecode) {
      e.schedulerStrategy =
        'This strategy has no prefill and decode profiles; pick another one for the split.';
    } else if (!config) {
      e.schedulerStrategy = 'The llm-d router version is unknown; pick another strategy.';
      // Switching flow control writes the config again, which needs the release.
      e.flowControl = 'The llm-d router version is unknown, so the config cannot be written.';
    } else if (form.schedulerStrategy === 'hybrid' || form.schedulerStrategy === 'builder') {
      const flow = flowControlOf(form);
      const error =
        pluginSetError(form.schedulerPlugins, form.eppVersion, flowControlPluginNames(flow)) ||
        lintEppConfig(
          yaml.dump(
            strategyConfig(form.schedulerStrategy, form.eppVersion, flow, form.schedulerPlugins)
          ),
          form.eppVersion
        ).errors[0];
      if (error) e.schedulerPlugins = error;
    }
  }
  if (usesFlowControl(form)) {
    if (!Number.isInteger(form.queueTtl) || form.queueTtl < 1) {
      e.queueTtl = 'Enter 1 or more seconds.';
    }
    if (
      PRIORITY_CLASSES.some(c => {
        const limit = form.queueLimits[c.suffix];
        return !Number.isInteger(limit) || limit < 1;
      })
    ) {
      e.queueLimits = 'Enter 1 or more requests for every class.';
    }
    if (
      form.saturation === 'concurrency' &&
      (!Number.isInteger(form.maxConcurrency) || form.maxConcurrency < 1)
    ) {
      e.maxConcurrency = 'Enter 1 or more requests per server.';
    }
    if (form.saturation === 'queue') {
      if (!(maxNumSeqs(form) >= 1)) e.saturation = 'Enter 1 or more running requests per server.';
      if (!Number.isInteger(form.queueDepth) || form.queueDepth < 1) {
        e.queueDepth = 'Enter 1 or more waiting requests.';
      }
    }
  }
  if (!Number.isInteger(form.schedulerReplicas) || form.schedulerReplicas < 0) {
    e.schedulerReplicas = 'Enter 1 or more, or leave it empty.';
  }
  if (form.schedulerCpu && !validQuantity(form.schedulerCpu)) {
    e.schedulerCpu = 'Enter a CPU quantity, e.g. 500m, or leave it empty.';
  }
  if (form.schedulerMemory && !validQuantity(form.schedulerMemory)) {
    e.schedulerMemory = 'Enter a memory quantity, e.g. 1Gi, or leave it empty.';
  }
  return e;
}

export interface ApiVersions {
  llm?: string;
  isvc?: string;
  cache?: string;
  /** InferenceObjective (priority classes). */
  objective?: string;
}

export function resources(form: DeployForm) {
  const gpu = form.gpus > 0 ? { [form.gpuResource]: String(form.gpus) } : {};
  return {
    requests: { cpu: form.cpu, memory: form.memory, ...gpu },
    limits: { memory: form.memory, ...gpu },
  };
}

/** The scheduler writes a strategy that needs settings of the model server. */
export function usesPreciseRouting(form: DeployForm): boolean {
  return (
    form.mode === 'llm' &&
    form.routing === 'scheduler' &&
    !form.schedulerPool &&
    form.schedulerStrategy === 'precise'
  );
}

/** The vLLM arguments of the decode pods: the extra arguments and speculative decoding. */
export function decodeArgs(form: DeployForm): string {
  return form.mode === 'llm'
    ? withSpeculativeArgs(form.extraArgs, form.speculative)
    : form.extraArgs;
}

/** The main container; the prefill pods (`decode` false) get no speculative decoding. */
export function llmContainer(form: DeployForm, decode = true) {
  const args = (decode ? decodeArgs(form) : form.extraArgs).trim();
  const env = [
    ...(args ? [{ name: 'VLLM_ADDITIONAL_ARGS', value: args }] : []),
    ...(usesPreciseRouting(form) ? PRECISE_ENV : []),
  ];
  return {
    name: 'main',
    ...(form.image ? { image: form.image } : {}),
    ...(env.length ? { env } : {}),
    resources: resources(form),
  };
}

/** The flow control settings of the form; undefined when it is off. */
export function flowControlOf(form: DeployForm): FlowControlSettings | undefined {
  return usesFlowControl(form)
    ? {
        ttl: form.queueTtl,
        queueLimits: form.queueLimits,
        ...(form.teamFromClass ? { teamFromClass: true } : {}),
        ...(form.saturation === 'concurrency' && form.maxConcurrency > 0
          ? { maxConcurrency: form.maxConcurrency }
          : {}),
        ...(form.saturation === 'queue' && form.queueDepth > 0
          ? { queueDepth: form.queueDepth }
          : {}),
      }
    : undefined;
}

/** vLLM's flag for the requests it runs at once. */
export const MAX_NUM_SEQS = '--max-num-seqs';

/** The requests vLLM runs at once by the extra arguments; NaN without a whole number. */
export function maxNumSeqs(form: DeployForm): number {
  const value = argValue(form.extraArgs, MAX_NUM_SEQS);
  return value && /^\d+$/.test(value) ? Number(value) : NaN;
}

/** spec.router.scheduler.config for the strategy; undefined for KServe's default. */
export function schedulerConfigFor(form: DeployForm): Record<string, unknown> | undefined {
  switch (form.schedulerStrategy) {
    case 'load':
    case 'hybrid':
    case 'precise':
    case 'builder': {
      const inline = strategyConfig(
        form.schedulerStrategy,
        form.eppVersion,
        flowControlOf(form),
        form.schedulerPlugins
      );
      return inline ? { inline } : undefined;
    }
    case 'configMap':
      return { ref: { name: form.schedulerConfigMap, key: form.schedulerConfigKey } };
    case 'custom': {
      const inline = lintEppConfig(form.schedulerConfigYaml, form.eppVersion).value;
      return inline ? { inline } : undefined;
    }
    default:
      return undefined;
  }
}

/** Resources of the scheduler container; undefined when the preset's are kept. */
export function schedulerResources(form: DeployForm) {
  if (!form.schedulerCpu && !form.schedulerMemory) return undefined;
  return {
    requests: {
      ...(form.schedulerCpu ? { cpu: form.schedulerCpu } : {}),
      ...(form.schedulerMemory ? { memory: form.schedulerMemory } : {}),
    },
    ...(form.schedulerMemory ? { limits: { memory: form.schedulerMemory } } : {}),
  };
}

/**
 * spec.router.scheduler: an existing InferencePool, or the scheduler KServe deploys with the
 * strategy, replicas and resources of the form. KServe merges it over its scheduler preset.
 */
export function schedulerSpec(form: DeployForm): Record<string, unknown> {
  if (form.schedulerPool) return { pool: { ref: { name: form.schedulerPool } } };
  const config = schedulerConfigFor(form);
  const res = schedulerResources(form);
  // KServe keeps the arguments of its preset in command, so args here only add to them.
  const args = experimentalPlugins(config?.inline, form.eppVersion).length
    ? [EXPERIMENTAL_FLAG]
    : undefined;
  return {
    ...(config ? { config } : {}),
    ...(form.schedulerReplicas > 0 ? { replicas: form.schedulerReplicas } : {}),
    ...(res || args
      ? {
          template: {
            containers: [
              { name: 'main', ...(args ? { args } : {}), ...(res ? { resources: res } : {}) },
            ],
          },
        }
      : {}),
  };
}

/** spec.router of an LLMInferenceService for the routing choice; undefined for in-cluster only. */
export function routerFor(form: DeployForm) {
  const gateway = form.gatewayName
    ? {
        refs: [
          {
            name: form.gatewayName,
            ...(form.gatewayNamespace ? { namespace: form.gatewayNamespace } : {}),
          },
        ],
      }
    : {};
  switch (form.routing) {
    case 'scheduler':
      return { scheduler: schedulerSpec(form), route: {}, gateway };
    case 'route':
      return { route: {}, gateway };
    default:
      return undefined;
  }
}

/** KEDA trigger that keeps the concurrent requests per decode replica near the target. */
export function loadTrigger(form: DeployForm) {
  return {
    type: 'prometheus',
    metadata: {
      serverAddress: form.kedaPrometheus.trim(),
      query: decodeLoadQuery(form.namespace, form.name),
      threshold: String(form.kedaTarget),
    },
  };
}

/**
 * spec.scaling of an LLMInferenceService. KServe only scales with a backend: direct KEDA
 * triggers (0.21 and later) or the workload variant autoscaler (0.20 and 0.21; 0.20 requires it).
 */
export function llmScaling(form: DeployForm): Record<string, unknown> {
  const range = { minReplicas: form.minReplicas, maxReplicas: form.maxReplicas };
  return form.scalingActuator === 'wva'
    ? { ...range, wva: { [form.wvaActuator]: {} } }
    : { ...range, keda: { triggers: [loadTrigger(form)] } };
}

/** The autoscaler in words, for summaries. */
export function describeAutoscaler(form: DeployForm): string {
  if (form.scalingActuator === 'wva') {
    return `Workload variant autoscaler (${form.wvaActuator === 'keda' ? 'KEDA' : 'HPA'})`;
  }
  return form.customScaling
    ? 'KEDA (custom triggers)'
    : `KEDA, ${form.kedaTarget} concurrent request(s) per replica`;
}

/** The config the scheduler gets from the form turns flow control on. */
export function usesFlowControl(form: DeployForm): boolean {
  return form.flowControl && !form.schedulerPool && writesConfig(form.schedulerStrategy);
}

/** The changes that make flow control queue at a number of requests per server. */
export function withFlowLimit(form: DeployForm, limit: number): Partial<DeployForm> {
  return {
    saturation: 'concurrency',
    maxConcurrency: limit,
    // Only the configs the wizard writes can have it; the form explains it for the others.
    ...(!form.schedulerPool && flowControlAvailability(form.schedulerStrategy).ok
      ? { flowControl: true }
      : {}),
  };
}

/**
 * With a limit of requests per server, a KEDA target at or near it never adds a replica: the load
 * per replica stays at the limit while the rest waits in the scheduler. Returns a target that
 * leaves room (80% of the limit), or undefined when the target is fine. An HPA ignores a load up
 * to 10% above its target.
 */
export function lowerKedaTarget(form: DeployForm): number | undefined {
  const limit = serverLimit(form);
  if (!limit || form.kedaTarget * 1.1 < limit) return undefined;
  return Math.max(1, Math.floor(limit * 0.8));
}

/**
 * The requests a server holds at most (running and waiting in vLLM) when flow control keeps the
 * rest in the scheduler; undefined when no number limits them.
 */
export function serverLimit(form: DeployForm): number | undefined {
  if (!usesFlowControl(form)) return undefined;
  if (form.saturation === 'concurrency' && form.maxConcurrency >= 1) return form.maxConcurrency;
  const running = maxNumSeqs(form);
  if (form.saturation === 'queue' && running >= 1 && form.queueDepth >= 1) {
    return running + form.queueDepth;
  }
  return undefined;
}

/** The scheduler settings in words, for summaries. */
export function describeScheduler(form: DeployForm): string {
  if (form.schedulerPool) return `Existing InferencePool ${form.schedulerPool}`;
  const parts = [
    form.schedulerStrategy === 'configMap'
      ? `${STRATEGY_LABELS.configMap} (${form.schedulerConfigMap}/${form.schedulerConfigKey})`
      : STRATEGY_LABELS[form.schedulerStrategy],
  ];
  if (usesFlowControl(form)) {
    const limit =
      form.saturation === 'concurrency'
        ? `, ${form.maxConcurrency} requests per server`
        : form.saturation === 'queue'
        ? `, ${maxNumSeqs(form) || '?'} running and ${form.queueDepth} waiting per server`
        : '';
    const teams = form.teamFromClass ? ', every API key a team' : '';
    parts.push(`flow control (${form.queueTtl} s at most${limit}${teams})`);
  }
  if (form.schedulerReplicas > 0) parts.push(`${form.schedulerReplicas} replica(s)`);
  if (form.schedulerCpu || form.schedulerMemory) {
    parts.push([form.schedulerCpu, form.schedulerMemory].filter(Boolean).join(' / '));
  }
  return parts.join(', ');
}

/** Pod settings shared by the decode and prefill templates. */
export function podExtras(form: DeployForm) {
  return {
    ...(Object.keys(form.nodeSelector).length ? { nodeSelector: form.nodeSelector } : {}),
    ...(form.serviceAccountName ? { serviceAccountName: form.serviceAccountName } : {}),
  };
}

/** spec.prefill of an LLMInferenceService: same server settings as the decode pool. */
export function prefillSpec(form: DeployForm) {
  return {
    replicas: form.prefillReplicas,
    ...(form.gpus > 1 ? { parallelism: { tensor: form.gpus } } : {}),
    template: { ...podExtras(form), containers: [llmContainer(form, false)] },
  };
}

/** The decode template: pod settings, the main container and the helper model's volume. */
export function decodeTemplate(form: DeployForm): Record<string, unknown> {
  const template: Record<string, unknown> = {
    ...podExtras(form),
    containers: [llmContainer(form)],
  };
  if (needsModel(form.speculative.method)) applySpeculatorVolume(template, form.speculative);
  return template;
}

export function buildLLMInferenceService(form: DeployForm, apiVersion: string): KubeJson {
  const r = routerFor(form);
  const spec: Record<string, unknown> = {
    model: { uri: form.uri.trim(), name: form.servedModelName.trim() },
    ...(form.profiles.length ? { baseRefs: form.profiles.map(name => ({ name })) } : {}),
    // spec.replicas and spec.scaling are mutually exclusive.
    ...(form.autoscale ? { scaling: llmScaling(form) } : { replicas: form.replicas }),
    ...(form.gpus > 1 ? { parallelism: { tensor: form.gpus } } : {}),
    ...(r ? { router: r } : {}),
    template: decodeTemplate(form),
  };
  if (form.prefillDecode) spec.prefill = prefillSpec(form);
  return {
    apiVersion,
    kind: 'LLMInferenceService',
    metadata: {
      name: form.name,
      namespace: form.namespace,
      labels: { 'app.kubernetes.io/managed-by': 'inference-hub' },
    },
    spec,
  };
}

export function buildInferenceService(form: DeployForm, apiVersion: string): KubeJson {
  const args = shellWords(form.extraArgs);
  const hasModelName = args.some(a => a.startsWith('--model_name'));
  return {
    apiVersion,
    kind: 'InferenceService',
    metadata: {
      name: form.name,
      namespace: form.namespace,
      labels: { 'app.kubernetes.io/managed-by': 'inference-hub' },
      ...(form.isvcDeploymentMode
        ? { annotations: { 'serving.kserve.io/deploymentMode': form.isvcDeploymentMode } }
        : {}),
    },
    spec: {
      predictor: {
        ...(form.autoscale
          ? { minReplicas: form.minReplicas, maxReplicas: form.maxReplicas }
          : { minReplicas: form.replicas, maxReplicas: form.replicas }),
        ...(Object.keys(form.nodeSelector).length ? { nodeSelector: form.nodeSelector } : {}),
        ...(form.serviceAccountName ? { serviceAccountName: form.serviceAccountName } : {}),
        model: {
          modelFormat: { name: 'huggingface' },
          ...(form.runtime ? { runtime: form.runtime } : {}),
          ...(form.image ? { image: form.image } : {}),
          storageUri: form.uri.trim(),
          args: [...(hasModelName ? [] : [`--model_name=${form.servedModelName.trim()}`]), ...args],
          resources: resources(form),
        },
      },
    },
  };
}

export function buildLocalModelCache(form: DeployForm, apiVersion: string): KubeJson {
  return {
    apiVersion,
    kind: 'LocalModelCache',
    metadata: { name: form.name, labels: { 'app.kubernetes.io/managed-by': 'inference-hub' } },
    spec: {
      sourceModelUri: form.uri.trim(),
      modelSize: form.catalogModelSize,
      nodeGroups: form.catalogNodeGroups,
    },
  };
}

/** All objects the wizard creates, in apply order (the cache first so the endpoint can use it). */
export function buildObjects(form: DeployForm, versions: ApiVersions): KubeJson[] {
  const objects: KubeJson[] = [];
  if (form.source === 'custom' && form.addToCatalog && versions.cache) {
    objects.push(buildLocalModelCache(form, versions.cache));
  }
  if (form.mode === 'llm' && versions.llm)
    objects.push(buildLLMInferenceService(form, versions.llm));
  if (form.mode === 'isvc' && versions.isvc)
    objects.push(buildInferenceService(form, versions.isvc));
  objects.push(...buildPriorityObjectives(form, versions));
  return objects;
}

/** The endpoint among the objects the wizard creates. */
export function endpointOf(objects: KubeJson[]): KubeJson | undefined {
  return objects.find(o => o.kind === 'LLMInferenceService' || o.kind === 'InferenceService');
}

/** The wizard creates InferenceObjectives with the service. */
export function createsObjectives(form: DeployForm): boolean {
  return (
    form.mode === 'llm' &&
    form.routing === 'scheduler' &&
    (form.priorityClasses || hasClients(form.clients))
  );
}

/**
 * The priority class and client InferenceObjectives of a new service, after it so they can be owned by it
 * (the editor fills in the owner's uid once the service exists).
 */
export function buildPriorityObjectives(form: DeployForm, versions: ApiVersions): KubeJson[] {
  if (!createsObjectives(form) || !versions.llm || !versions.objective) return [];
  const target = {
    name: form.name,
    namespace: form.namespace,
    objectiveApiVersion: versions.objective,
    poolName: form.schedulerPool || kservePoolName(form.name),
    owner: { apiVersion: versions.llm, kind: 'LLMInferenceService', name: form.name },
  };
  return [
    ...(form.priorityClasses ? priorityObjectives(target) : []),
    ...clientObjectives(target, form.clients),
  ];
}

/** Total GPUs of one deployment: decode/primary replicas plus prefill replicas. */
export function totalGpus(form: DeployForm): number {
  const primary = form.autoscale ? Math.max(1, form.minReplicas) : form.replicas;
  const prefill = form.mode === 'llm' && form.prefillDecode ? form.prefillReplicas : 0;
  return form.gpus * (primary + prefill);
}
