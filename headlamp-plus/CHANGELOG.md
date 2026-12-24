# Changelog

All notable changes to the Headlamp Plus plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.3.2] — unreleased

### Fixed

- **Headlamp 0.47**: the light and dark toggle, "Use system theme" and the theme lists in the
  settings switched to Headlamp's own themes. They now keep the plugin's light and dark theme,
  and the lists offer only those.
- With "Allowed namespaces" set in the cluster settings, the dashboards list the objects of those
  namespaces. Before, they asked for the whole cluster and showed nothing to a user who may not
  read it.
- The dashboards and the health chip said "Healthy" to a user who may not read every list. They now
  say "No issues found" when only a part could be read and "Unknown" when nothing could; the
  tooltip of the chip names the lists that are missing.
- The text of Headlamp's grey buttons, such as those of the Scale dialog, could not be read on the
  dark theme.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.3.1] — 2026-12-07

### Fixed

- The cards of the overview and the dashboards have 12px corners like the panels: with the
  plugin's 8px theme radius, stat and action cards had 16px corners next to 12px panels.
- The field cards of the CRD documentation show their border on hover again; the plugin's
  hairline card borders hid it.

## [0.3.0] — 2026-12-02

### Added

- **Namespace picker on every Headlamp Plus page**: Storage, Network, Security, Jobs and Upgrade
  readiness now have one, like Events, Images, Quotas, Recent changes and Resource efficiency.
  With a namespace chosen, a page shows its objects: Storage its claims, the volumes bound to
  them and the classes they use; Security its pods, its Pod Security level and its service
  accounts bound to cluster-admin. The storage class count, kubelet versions and deprecated APIs
  stay cluster-wide. On Security, a system namespace picked by name is shown even with "Include
  system namespaces" off.

- **Pods table column**: the reason and exit code of the last container restart, in Headlamp's
  Pods table.
- **Readiness section** on the Pod, Deployment, StatefulSet and DaemonSet pages, right below the metadata: ready, or why not, from the status and the namespace's recent warning events (refreshed every 15 seconds) — not scheduled, init container failures, image pull and configuration errors, crash loops with the last exit (and a hint for OOMKilled), containers stuck in creation with the mount events, readiness probe failures, out-of-memory restarts and evictions. Workloads add failed pod creation (for example a quota) and stalled rollouts, and merge the same finding across their pods.

- **Deployment revisions** at the end of the Deployment page: the revisions it rolled out (its ReplicaSets, by owner) with their age, ready pods, images and `kubernetes.io/change-cause`, and a line diff of the pod templates of any two (current against the previous one by default, without the `pod-template-hash` label).

- **Protected namespaces**: on a details page, Delete asks for the object's name when the object is in a protected namespace — `kube-system`, `kube-public`, `kube-node-lease`, or any namespace labelled `headlamp-plus/protected=true` — or is such a namespace. Elsewhere Headlamp's own Delete button is kept. Bulk delete from the lists is not covered, because plugins cannot change it.

- **Copy menu** on every details page: the `kubectl get -o yaml`, `kubectl describe` and, for pods, `kubectl logs` commands for the object, or its YAML without the status, `managedFields`, `resourceVersion`, `uid` and the other fields the server sets.

- **Cluster health chip** in the app bar while a cluster is open: the errors and warnings of the cluster, counted with the rules of the cluster overview from nodes, pods, deployments, stateful and daemon sets read once a minute (not watched, to stay light on every page). A click opens the cluster overview.

- **Warnings panel** at the bottom while a cluster is open: a thin bar with the number of Warning events of the last 15 minutes (read every 15 seconds); opened, it lists them newest first with the object, reason, message and how often they happened. Whether it is open is remembered in the browser.

- **Headlamp Plus menu**: one sidebar group, "Headlamp Plus", holds the pages of the plugin; the group opens its first
  page. Its icon is the plugin mark of the
  Artifact Hub logo, drawn in the single colour of the other sidebar icons.

- **Events explorer** (Headlamp Plus › Events): the events of the whole cluster over the last 15 minutes to 24 hours, filtered by type, namespace and text, with counts, a timeline of warning and normal events, the most frequent reasons, the objects with the most warnings, and the list (newest 500). Kubernetes keeps events for about an hour by default.

- **Image inventory** (Headlamp Plus › Images): the container images of the running and pending pods with their registry, pods, namespaces and pull policy, the registries in use, and flags for images that pull `latest` (or have no tag) and for tags whose pods run different image digests (tag drift).

- **Quotas and limits** (Headlamp Plus › Quotas and limits): the use of every ResourceQuota of the cluster, fullest first and coloured at 75 % and 90 %; the default requests and limits, min and max of every LimitRange; and the namespaces that run pods without a quota (system namespaces left out).

- **Recent changes** (Headlamp Plus › Recent changes): the objects of 16 kinds (workloads, services, configuration, claims, networking, autoscaling, RBAC, namespaces) changed in the last hour, day or week, newest first, with the field manager that changed them (`metadata.managedFields`: kubectl, Helm, Argo CD, a controller…) and whether they were created. Status updates do not count, controller changes can be hidden, and Secrets are not read, because listing them returns their data.

- **Node overview** at the top of each node page: requests, limits and usage against what the node can allocate, pod slots, conditions and failing pods, taints, the heaviest pods and the node's usage trend.

- **Storage, Network, Security, Jobs, Upgrade readiness and Resource efficiency** pages under Headlamp Plus: claims, volumes and storage classes with the fullest volumes; services, endpoints, ingresses and NetworkPolicy coverage; pod isolation findings, Pod Security levels and cluster-admin bindings (Secrets are not read); cron jobs with their runs, missed schedules, failing streaks and runs outlasting their schedule; kubelet version skew, PodDisruptionBudgets that block drains and deprecated APIs still requested; and requested against used CPU and memory per workload, now or over the last 24 hours (no costs).

### Changed

- **A more modern look**, in the colours of Headlamp's own themes:
  - hairline borders on cards, tables and the app bar (menus and popovers keep the theme's
    divider);
  - softer corners: 8px for buttons and fields, 12px for cards and dialogs (6px before);
  - equal-width digits, so numbers line up in tables and counters;
  - the selected sidebar item is an inset pill;
  - a focus ring in the theme's primary colour for keyboard navigation;
  - a light row hover in tables, with a short transition unless the system asks for reduced
    motion;
  - outlined buttons with a neutral border, so the filled button stands out as the main action;
  - soft status chips: filled success, error, warning and info chips are a light tint of the
    theme's status colour with that colour as text, darkened (light) or lightened (dark) only as
    far as needed to read at 4.5:1.

### Fixed

- **Stutter when changing pages**: the scrollbar was styled with `::-webkit-scrollbar` rules,
  which make Chromium restyle much of the page whenever elements are added or measured (on
  the Pods list about 18 times as long). The thin, neutral scrollbar now uses the standard
  `scrollbar-width` and `scrollbar-color`; its thumb is no longer rounded or darker on hover.

- **Cluster overview events**: the object link of an event opened a broken details page (for a
  pod: errors reading `spec.containers`, `spec.nodeName` and `status.containerStatuses`). The
  link handed Headlamp a name-only object, which Headlamp kept as the object itself; it now
  only opens the page, which loads the object.

## [0.2.0] — 2026-11-10

### Added

- **Namespace overview** at the top of each namespace page: pods, workloads, jobs and volume
  claims; what needs attention, including claims that stay unbound and quotas at 90 % or more;
  the use of every ResourceQuota, or the pods' requests against their usage when there is no
  quota; the pods using the most CPU and memory (metrics API); and the usage trend. Headlamp's own
  sections (quotas, limit ranges, pods, events) stay below it.
- **Usage trend** on the cluster and namespace dashboards: CPU and memory used over the last
  hour, 6 hours, day or week from Prometheus (cAdvisor container metrics), with the allocatable
  capacity or the namespace quota as a dashed line. A Prometheus compatible service is found
  automatically or can be entered by hand for the session.

## [0.1.0] — 2026-10-20

First public release.
