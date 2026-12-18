/** Configs for the tests of the EndpointPickerConfig builder. */

/** A prefix cache + load config as teams write it by hand, in their own order. */
export const HAND_WRITTEN = {
  apiVersion: 'inference.networking.x-k8s.io/v1alpha1',
  kind: 'EndpointPickerConfig',
  plugins: [
    { type: 'single-profile-handler' },
    { type: 'prefix-cache-scorer' },
    { type: 'max-score-picker' },
    { parameters: { threshold: 5 }, type: 'load-aware-scorer' },
  ],
  schedulingProfiles: [
    {
      name: 'default',
      plugins: [
        { pluginRef: 'load-aware-scorer', weight: 5 },
        { pluginRef: 'prefix-cache-scorer', weight: 2 },
        { pluginRef: 'max-score-picker' },
      ],
    },
  ],
};

/** A config of plugins outside the prefix cache + load strategy, with a filter and a named scorer. */
export const BUILT = {
  apiVersion: 'llm-d.ai/v1',
  kind: 'EndpointPickerConfig',
  plugins: [
    { type: 'single-profile-handler' },
    {
      type: 'session-affinity-scorer',
      parameters: { encodedEndpointHeaderConfig: { header: 'x-chat' } },
    },
    { type: 'queue-scorer', name: 'queue' },
    { type: 'prefix-cache-affinity-filter', parameters: { affinityThreshold: 0.5 } },
    { type: 'weighted-random-picker', parameters: { maxNumOfEndpoints: 2, temperature: 0.5 } },
    { type: 'approx-prefix-cache-producer', parameters: { maxPrefixBlocksToMatch: 256 } },
  ],
  schedulingProfiles: [
    {
      name: 'default',
      plugins: [
        { pluginRef: 'queue', weight: 2 },
        { pluginRef: 'session-affinity-scorer', weight: 10 },
        { pluginRef: 'prefix-cache-affinity-filter' },
        { pluginRef: 'weighted-random-picker' },
      ],
    },
  ],
};
