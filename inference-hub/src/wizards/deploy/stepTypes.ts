import { Discovery } from '../../api/discovery';
import { KServeFeatures } from '../../resources/kserveFeatures';
import { SchedulerEnv } from '../../resources/scheduler';
import { KubeJson } from '../../resources/types';
import { DeployForm, Errors } from './deployModel';

export interface StepProps {
  form: DeployForm;
  update: (patch: Partial<DeployForm>) => void;
  /** Validation errors; only shown after the user tried to continue. */
  errors: Errors;
  discovery: Discovery;
  /** What the installed KServe accepts in an LLMInferenceService. */
  features: KServeFeatures;
  /** The llm-d router release KServe deploys for this service. */
  scheduler: SchedulerEnv & { loading: boolean };
  /** Set when an existing endpoint is edited: its identity and kind cannot change. */
  editing?: EditingEndpoint;
  /** The live object being edited. */
  live?: KubeJson;
}

export interface EditingEndpoint {
  kind: 'LLMInferenceService' | 'InferenceService';
  name: string;
  namespace: string;
}

export function fieldError(errors: Errors, key: keyof DeployForm) {
  const message = errors[key];
  return { error: !!message, helperText: message };
}
