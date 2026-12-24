# Changelog

All notable changes to the Agent Router plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.3.3] — unreleased

### Fixed

- For a user who may not read every kind, the dashboard said "Healthy" and "Nothing needs
  attention". It now says "No issues found" when only a part could be read and "Unknown" when
  nothing could, and the note about kinds that could not be listed is shown again.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.3.2] — 2026-12-10

### Fixed

- A long condition on a details page ran over its reason and message: the condition column is
  narrow and the condition label did not wrap. The label now wraps inside its column.

## [0.3.1] — 2026-12-07

### Fixed

- The provider cards of the AIServiceBackend wizard no longer show a grey overlay on hover: like
  the other cards, they show a highlighted border and background, and the selected provider keeps
  its border when a theme plugin that restyles outlined cards (such as Headlamp Plus) is installed.
- The cards of the dashboard have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.3.0] — 2026-11-10

### Added

- Token usage on the overview: input and output tokens and requests per model over the last
  hour, day or week, from the `gen_ai_client_token_usage` metrics Agent Router exports.
- Estimated quota fill on the overview and the QuotaPolicy page, for default buckets and service
  quotas: the total tokens of the backend and model over the quota window, since the quota
  service does not export its counters. Quotas with a custom cost expression or a one-second
  window are shown without an estimate.
- Prometheus (or Thanos, Mimir, VictoriaMetrics) is found automatically through the Kubernetes
  service proxy; another service can be entered as `namespace/service:port` for the session.

## [0.2.0] — 2026-10-20

First public release.
