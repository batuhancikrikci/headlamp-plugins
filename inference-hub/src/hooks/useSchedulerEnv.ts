import React from 'react';
import { Discovery, isServed } from '../api/discovery';
import { detectSchedulerEnv, SchedulerEnv } from '../resources/scheduler';
import { KubeJson } from '../resources/types';
import { useResourceList } from './useLive';

/**
 * The llm-d router release KServe deploys for an LLMInferenceService (a new one when `service`
 * is not given), from the scheduler presets in the cluster. Unknown while they load or when
 * they cannot be listed.
 */
export function useSchedulerEnv(
  discovery: Discovery | undefined,
  service?: KubeJson
): SchedulerEnv & { loading: boolean } {
  const configs = useResourceList<KubeJson>(
    'llminferenceserviceconfigs',
    isServed(discovery, 'llminferenceserviceconfigs') ? {} : null,
    60000
  );
  const env = React.useMemo(
    () => detectSchedulerEnv(configs.items, service),
    [configs.items, service]
  );
  return { ...env, loading: configs.loading };
}
