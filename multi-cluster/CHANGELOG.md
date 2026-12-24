# Changelog

All notable changes to the Multicluster Hub plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.2.5] — unreleased

### Fixed

- For a user who may not read every list, the overview said "Healthy" and "Nothing needs
  attention". It now says "No issues found" when only a part could be read and "Unknown" when
  nothing could, and cards of unreadable lists show "Unavailable" instead of 0.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.2.4] — 2026-12-10

### Changed

- The join command of the import wizard sets the klusterlet feature gates
  `AddonManagement=true,AllAlpha=true,AllBeta=true,ClusterClaim=true,ExecutorValidatingCaches=true,MultipleHubs=false,RawFeedbackJsonString=true,V1beta1CSRAPICompatibility=true`
  instead of turning every gate on by name: AllAlpha and AllBeta turn on the alpha and beta
  gates, and MultipleHubs is off. ClusterProperty, ManifestWorkApplyLogs and
  ManifestWorkApplyMetrics are no longer named.

### Fixed

- A long condition on a details page, such as `ManagedClusterConditionAvailable: Unknown`, ran
  over its reason and message: the condition column is narrow and the condition label did not
  wrap. The label now wraps inside its column, also for the conditions of an ApplicationSet.

## [0.2.3] — 2026-12-07

### Fixed

- The join command of the import wizard takes the hub API server address only from the server
  in the hub's `kube-public/cluster-info` ConfigMap, exactly as it is written there. Without it the
  command keeps the `<hub API server URL>` placeholder. It used to take the address Headlamp
  connects to, which, with Headlamp running inside the hub, is the in-cluster service IP that
  managed clusters cannot reach.
- The guided action cards of the overview also highlight their background on hover, and the
  titles of the inventory cards, which open the section, highlight on hover and keyboard focus.
- The cards of the overview have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.2.2] — 2026-12-02

### Fixed

- Importing a cluster with add-ons stopped at the last step with "Namespace is required": the
  Namespace created for the add-ons was taken for a namespaced object, because kinds the plugin
  does not define were all treated as namespaced. The cluster-scoped built-in kinds (Namespace,
  ClusterRole, CustomResourceDefinition, …) are now known, also in the forms and the policy
  templates.

### Changed

- The add-on install namespace is filled in with OCM's default, `open-cluster-management-agent-addon`,
  in the import wizard, the add-on dialog of a cluster and the new ManagedClusterAddOn (v1alpha1)
  and AddOnDeploymentConfig forms, instead of being an empty field; cleared, OCM still uses its
  default.
- The join command of the import wizard turns on every klusterlet feature gate with
  `--feature-gates` (ClusterClaim, AddonManagement, ClusterProperty, V1beta1CSRAPICompatibility,
  MultipleHubs, ExecutorValidatingCaches, RawFeedbackJsonString, ManifestWorkApplyLogs and
  ManifestWorkApplyMetrics, the spoke gates of clusteradm v1.4). Older clusteradm versions may
  reject the names they do not know.
- The join command is ready to run: when the Join step opens, the wizard asks the TokenRequest API
  for a one-hour token of `open-cluster-management/agent-registration-bootstrap` (as
  `clusteradm get token` does; no Secret is read, the token is not stored) and fills in the hub
  API server Headlamp connects to, or the one in `kube-public/cluster-info` when Headlamp runs
  inside the hub. Without the permission or the ServiceAccount the token stays a placeholder with
  the reason.

## [0.2.1] — 2026-11-11

### Fixed

- Opening an object from a reference link could crash its details page (for example "Cannot
  read properties of undefined"). The link handed Headlamp a name-only object, which the details
  page rendered instead of loading the real one; it now only navigates.

## [0.2.0] — 2026-11-10

### Added

- Compliance matrix on the Policies tab: every root policy against every cluster it is placed
  on, with the compliance of each cell, links to the policy and the cluster, and a filter that
  keeps only non-compliant and pending policies and clusters.

## [0.1.0] — 2026-10-20

First public release.
