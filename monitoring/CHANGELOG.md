# Changelog

All notable changes to the Monitoring plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.5.3] — unreleased

### Added

- The settings are described by a schema (`headlamp.settingsSchema`). Headlamp 0.47 logged a warning
  without one.

### Fixed

- For a user who may not read every kind, or when Prometheus could not be asked for its targets, the
  overview said "Healthy". It now says "No issues found" when only a part could be read and
  "Unknown" when nothing could.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.5.2] — 2026-12-18

### Fixed

- The Creator and Comment fields of the silence dialog line up: Comment started two lines high
  next to the one-line Creator field. It now starts one line high and grows up to four lines as
  the comment gets longer.

## [0.5.1] — 2026-12-07

### Fixed

- The resource cards of the overview look like the stat cards of the other plugins (name, count
  and state, icon on the right) and show a highlighted border on hover instead of a grey overlay.
  The integration cards of the AlertmanagerConfig form show a highlighted border and background
  on hover instead of a grey overlay.
- The cards of the overview have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.5.0] — 2026-12-02

### Changed

- The ServiceMonitor and PodMonitor wizards choose a selector that matches only the Service or
  Pod they start from: its identity labels, plus the labels that tell it apart from the other
  objects in scope (for example `app.kubernetes.io/component`, which separates the workload and
  scheduler Services of a KServe LLMInferenceService). Labels that change on upgrades
  (`helm.sh/chart`, `app.kubernetes.io/version`, `pod-template-hash`, …) are never chosen.
- The labels of the chosen Service or Pod are shown as chips that add or remove them from the
  selector. A warning lists other objects the selector also matches, with "Only this Service" (or
  Pod) to narrow it, and says when they carry the same labels and cannot be told apart. Another
  warning appears when the selector uses a label that changes on upgrades.

## [0.4.0] — 2026-11-10

### Added

- Backtest for alerting rules in the PrometheusRule form: the expression is run as a range query
  over the last 1 hour to 7 days at the evaluation interval of its group, and the form shows how
  often, when and on which series the alert would have fired, taking `for` and
  `keep_firing_for` into account. Nothing is saved or sent to Alertmanager.

## [0.3.0] — 2026-10-20

First public release.
