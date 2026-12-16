import React from 'react';
import { fetchCRD, schemaFor } from '../api/crds';
import { Discovery, locationsOf } from '../api/discovery';
import { featuresFromSchema, KServeFeatures, UNKNOWN_FEATURES } from '../resources/kserveFeatures';
import { useCurrentCluster } from './useCluster';

/**
 * What the installed KServe accepts in an LLMInferenceService. While the CRD loads, or when it
 * cannot be read (no permission to get CRDs), every option is offered.
 */
export function useKServeFeatures(discovery: Discovery): KServeFeatures & { loading: boolean } {
  const cluster = useCurrentCluster();
  const location = locationsOf(discovery, 'llminferenceservices')[0];
  const [state, setState] = React.useState<{ key: string; features: KServeFeatures }>();
  const key = location ? `${cluster}/${location.apiVersion}` : '';

  React.useEffect(() => {
    if (!location) return;
    let cancelled = false;
    fetchCRD(cluster, location.group, 'LLMInferenceService')
      .then(crd => featuresFromSchema(schemaFor(crd, location.version).root))
      .catch(() => UNKNOWN_FEATURES)
      .then(features => {
        if (!cancelled) setState({ key, features });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!location) return { ...UNKNOWN_FEATURES, loading: false };
  if (state?.key !== key) return { ...UNKNOWN_FEATURES, loading: true };
  return { ...state.features, loading: false };
}
