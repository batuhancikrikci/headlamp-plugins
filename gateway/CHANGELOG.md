# Changelog

All notable changes to the Gateway API plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.2.2] — unreleased

### Fixed

- For a user who may not read every list, the overview said "Healthy" and "Nothing needs
  attention". It now says "No issues found" when only a part could be read and "Unknown" when
  nothing could, and cards of unreadable lists show "Unavailable" instead of 0.
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.2.1] — 2026-12-07

### Fixed

- The topology keeps the status colour and the focus border of its nodes, and the GatewayClass
  picker of the Gateway wizard keeps the border of the selected class, when a theme plugin that
  restyles outlined cards (such as Headlamp Plus) is installed. The GatewayClass options also show
  a highlighted border and background on hover.
- The cards of the overview have 12px corners in every theme, instead of following the theme's corner radius.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.2.0] — 2026-11-10

### Added

- **GRPCRoute wizard**: parents → hostnames → methods (fully qualified service and optional
  method, with header matches) → filters → backends → summary, like the HTTPRoute wizard. The
  Create button of GRPCRoutes opens it; the form and YAML stay available.

## [0.1.1] — 2026-11-02

### Fixed

- A route whose parent was changed no longer stays Pending because of the status entry the
  controller left behind for the removed parent; the Overview condition count ignores it too.
- A BackendTLSPolicy no longer stays Pending because of ancestors the controller stopped
  maintaining (for example after a target was removed).

## [0.1.0] — 2026-10-20

First public release.
