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
