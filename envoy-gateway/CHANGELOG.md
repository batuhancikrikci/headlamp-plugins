# Changelog

All notable changes to the Envoy Gateway plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.1.5] — unreleased

### Fixed

- For a user who may not read every list, the overview said "Healthy" and "Nothing needs
  attention". It now says "No issues found" when only a part could be read and "Unknown" when
  nothing could, and cards of unreadable lists show "Unavailable" instead of 0.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.1.4] — 2026-12-10

### Fixed

- A long condition on a policy's details page ran over its reason and message: the condition
  column is narrow and the condition label did not wrap. The label now wraps inside its column.

## [0.1.3] — 2026-12-07

### Fixed

- The cards of the SecurityPolicy and BackendTrafficPolicy wizards no longer show a grey overlay
  on hover: like the other cards, they show a highlighted border and background, and selected
  cards keep their border when a theme plugin that restyles outlined cards (such as Headlamp Plus)
  is installed.
- The cards of the overview have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.1.2] — 2026-11-11

### Fixed

- Opening an object from a reference link (for example the target HTTPRoute in a policy list)
  crashed its details page with "Cannot read properties of undefined (reading 'rules')". The link
  handed Headlamp a name-only object, which the details page rendered instead of loading the real
  one; it now only navigates.

## [0.1.1] — 2026-11-02

### Fixed

- Policies and routes no longer look broken because of old status entries the controller left
  behind for removed targets or parents; the policy status and the route problems of the
  Overview only consider entries the controller still maintains.

## [0.1.0] — 2026-10-20

First public release.
