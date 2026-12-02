import { describe, expect, it } from 'vitest';
import { DEFAULT_ADDON_INSTALL_NAMESPACE } from '../resources/models/addon';
import { newResource } from './templates';

describe('newResource', () => {
  it('writes out the default add-on install namespace where the API has the field', () => {
    expect(
      newResource('ManagedClusterAddOn', 'addon.open-cluster-management.io/v1alpha1', 'edge-1').spec
    ).toEqual({ installNamespace: DEFAULT_ADDON_INSTALL_NAMESPACE });
    expect(
      newResource('ManagedClusterAddOn', 'addon.open-cluster-management.io/v1beta1', 'edge-1').spec
    ).toEqual({});
    expect(
      newResource('AddOnDeploymentConfig', 'addon.open-cluster-management.io/v1alpha1', 'x').spec
    ).toEqual({ agentInstallNamespace: 'open-cluster-management-agent-addon' });
  });
});
