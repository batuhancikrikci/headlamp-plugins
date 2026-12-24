# Changelog

All notable changes to the Cilium plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.2.4] — unreleased

### Fixed

- For a user who may not read every list, the overview said "Healthy" and "Nothing needs
  attention". It now says "No issues found" when only a part could be read and "Unknown" when
  nothing could, and cards of unreadable lists show "Unavailable" instead of 0.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.2.3] — 2026-12-10

### Fixed

- A long condition on a details page ran over its reason and message: the condition column is
  narrow and the condition label did not wrap. The label now wraps inside its column.

## [0.2.2] — 2026-12-07

### Fixed

- The policy visualization keeps the border of the selected endpoints and the colour bars of the
  peers when a theme plugin that restyles outlined cards (such as Headlamp Plus) is installed.
- The cards of the overview have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.2.1] — 2026-11-11

### Fixed

- Opening an object from a reference link could crash its details page (for example "Cannot
  read properties of undefined"). The link handed Headlamp a name-only object, which the details
  page rendered instead of loading the real one; it now only navigates.

## [0.2.0] — 2026-11-10

### Added

- **Cluster Mesh** page: this cluster's name and ID with what keeps it out of a mesh, the Cluster
  Mesh settings of `cilium-config`, the Cluster Mesh API server (pods, version, KVStoreMesh, how
  other clusters reach its Service), and the remote clusters from the `clustermesh-remote-users`
  ConfigMap, the agents' host aliases and, when Prometheus has them, the agents'
  `cilium_clustermesh_remote_cluster_*` metrics (ready agents, failures in the last hour, last
  failure). The `cilium-clustermesh` Secret is not read.
- **Global services**: the services marked `service.cilium.io/global` with their shared,
  affinity and EndpointSlice sync settings, filtered by namespace; a dialog edits them (merge patch of the annotations)
  and makes other services global. Global services also show the settings in the Cilium section
  of Headlamp's Service page.
- **Connect clusters** wizard: takes the Cilium values of two clusters (name, ID, maximum of
  connected clusters, routing mode, version, pod CIDRs, API server address) as entered, the first
  one optionally filled in from the cluster on the page, checks the
  documented prerequisites (unique names and IDs, the same maximum of connected clusters, the
  same datapath mode, non-overlapping pod CIDRs, Cilium versions, API servers) and gives the
  `cilium clustermesh` commands or the Helm values for both sides. It applies nothing.

## [0.1.0] — 2026-10-20

First public release.
