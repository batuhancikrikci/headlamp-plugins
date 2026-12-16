/**
 * The llm-d scheduler (endpoint picker, EPP) of LLMInferenceServices: which llm-d router release
 * KServe deploys. Its EndpointPickerConfig format and plugin names change between releases, and
 * the EPP refuses to start on a config it does not know, so the wizard only offers settings that
 * the deployed release reads.
 */
import { KubeJson } from './types';

/** Suffix of the well-known LLMInferenceServiceConfig with the EPP Deployment and pool. */
export const SCHEDULER_PRESET_SUFFIX = 'config-llm-scheduler';
/** Status annotation where KServe pins the scheduler preset an LLMInferenceService uses. */
export const PINNED_SCHEDULER_ANNOTATION = `serving.kserve.io/${SCHEDULER_PRESET_SUFFIX}`;
const VERSION_ANNOTATION = 'app.kubernetes.io/version';

type Json = Record<string, any>;

/** [major, minor, patch] of "v0.9.0", "1.1", "0.10.0-rc1"; undefined when it is not a version. */
export function parseVersion(version?: string): [number, number, number] | undefined {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?/.exec((version || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : undefined;
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) || [0, 0, 0];
  const y = parseVersion(b) || [0, 0, 0];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Whether `version` is at least `min`; false when the version is unknown. */
export function versionAtLeast(version: string | undefined, min: string): boolean {
  return !!parseVersion(version) && compareVersions(version!, min) >= 0;
}

function mainContainer(template?: Json): Json | undefined {
  const containers = (template?.containers || []) as Json[];
  return containers.find(c => c.name === 'main') || containers[0];
}

/**
 * The llm-d router version of a scheduler spec (spec.router.scheduler of an
 * LLMInferenceService or LLMInferenceServiceConfig): the app.kubernetes.io/version annotation
 * KServe reads itself, else the tag of the main container image.
 */
export function eppVersionOf(scheduler?: Json): string | undefined {
  const annotated = scheduler?.annotations?.[VERSION_ANNOTATION];
  if (parseVersion(annotated)) return String(annotated).replace(/^v/, '');
  const image: string = mainContainer(scheduler?.template)?.image || '';
  const tag = image.includes('@') ? '' : image.split('/').pop()?.split(':')[1];
  return parseVersion(tag) ? tag!.replace(/^v/, '') : undefined;
}

export interface SchedulerEnv {
  /** llm-d router release of the EPP KServe deploys, e.g. "0.9.0". */
  eppVersion?: string;
  /** The LLMInferenceServiceConfig the version comes from. */
  source?: { namespace: string; name: string };
  /** The version is set on the service itself (spec.router.scheduler). */
  fromService?: boolean;
}

/**
 * The EPP release an LLMInferenceService gets, as KServe decides it: a version set on the
 * service wins; otherwise the scheduler preset KServe pinned for it (status annotation), or the
 * newest scheduler preset in the cluster for a new service.
 */
export function detectSchedulerEnv(configs: KubeJson[], service?: KubeJson): SchedulerEnv {
  const own = eppVersionOf((service?.spec as Json | undefined)?.router?.scheduler);
  if (own && (service?.spec as Json).router.scheduler.annotations?.[VERSION_ANNOTATION]) {
    return { eppVersion: own, fromService: true };
  }
  const presets = configs
    .filter(c => c.metadata.name.endsWith(SCHEDULER_PRESET_SUFFIX))
    .map(c => ({
      namespace: c.metadata.namespace || '',
      name: c.metadata.name,
      version: eppVersionOf((c.spec as Json | undefined)?.router?.scheduler),
    }))
    .filter(p => p.version);
  const pinned = (service?.status as Json | undefined)?.annotations?.[PINNED_SCHEDULER_ANNOTATION];
  const preset =
    presets.find(p => pinned && p.name === pinned) ||
    presets.sort((a, b) => compareVersions(b.version!, a.version!))[0];
  if (preset) {
    return {
      eppVersion: preset.version,
      source: { namespace: preset.namespace, name: preset.name },
    };
  }
  return own ? { eppVersion: own, fromService: true } : {};
}
