/**
 * What the installed KServe accepts in an LLMInferenceService, read from the schema of its CRD.
 * Releases differ in ways that make an object valid on one and rejected on another (for example
 * the autoscaling backends), so the wizard writes only what the cluster takes.
 */
import { SchemaNode } from '../common/docs/crdSchema';

/** Autoscaling backend of spec.scaling: direct KEDA triggers or the llm-d workload variant autoscaler. */
export type ScalingActuator = 'keda' | 'wva';

export interface KServeFeatures {
  /** The CRD schema was read. When false, every option is offered and the API server decides. */
  known: boolean;
  /** Backends spec.scaling accepts, preferred first. */
  scalingActuators: ScalingActuator[];
  /** spec.router.scheduler.tokenizer: KServe deploys a standalone tokenizer (0.21 and later). */
  schedulerTokenizer: boolean;
  /** status.router.scheduler.features: KServe reports whether flow control is on. */
  flowControlStatus: boolean;
}

export const UNKNOWN_FEATURES: KServeFeatures = {
  known: false,
  scalingActuators: ['keda', 'wva'],
  schedulerTokenizer: false,
  flowControlStatus: false,
};

/**
 * Features from the openAPIV3Schema of an LLMInferenceService version:
 * - KServe 0.20 knows only spec.scaling.wva (and requires it whenever spec.scaling is set);
 * - KServe 0.21 adds direct KEDA triggers in spec.scaling.keda;
 * - later releases keep spec.scaling.wva only to read old objects (its description says it is
 *   deprecated) and reject new WVA settings.
 */
export function featuresFromSchema(root?: SchemaNode): KServeFeatures {
  const spec = root?.properties?.spec;
  if (!spec?.properties) return UNKNOWN_FEATURES;
  const scaling = spec.properties.scaling?.properties || {};
  const scalingActuators: ScalingActuator[] = [];
  if (scaling.keda) scalingActuators.push('keda');
  if (scaling.wva && !/deprecated/i.test(scaling.wva.description || '')) {
    scalingActuators.push('wva');
  }
  const scheduler = spec.properties.router?.properties?.scheduler?.properties || {};
  const observed =
    root?.properties?.status?.properties?.router?.properties?.scheduler?.properties || {};
  return {
    known: true,
    scalingActuators,
    schedulerTokenizer: !!scheduler.tokenizer,
    flowControlStatus: !!observed.features,
  };
}
