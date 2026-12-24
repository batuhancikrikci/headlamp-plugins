# Changelog

All notable changes to the Inference Hub plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the plugin uses
[semantic versioning](https://semver.org/).

## [0.8.1] — unreleased

### Added

- The deploy wizard and the edit pages of an endpoint have a link back and a Cancel button: from an
  edit page to the endpoint, from the deploy wizard to the endpoints or to the catalog entry it was
  opened from. The details pages of endpoints, catalog entries and serving profiles link back to
  their list, and the dialogs for a catalog model, a serving profile and priority classes have a
  Cancel button.
- The settings are described by a schema (`headlamp.settingsSchema`). Headlamp 0.47 logged a warning
  without one.

### Fixed

- With "Allowed namespaces" set in the cluster settings, the pages list the endpoints, routes, pods
  and other objects of those namespaces. Before, they asked for the whole cluster and showed
  nothing to a user who may not read it.
- The Command Center no longer says "Healthy" or "No endpoints" when some endpoints could not be
  read; it says "No issues found" or "Unknown".
- The Cancel button of the create and edit dialogs could not be read on a dark theme: its text had
  almost the colour of the dialog.
- The guided setup dialog has a Cancel button; before, only the X in its corner closed it.

## [0.8.0] — 2026-12-18

### Added

- With the llm-d scheduler, the serving step of the deploy wizard and the edit form shows the
  llm-d router release KServe deploys (read from its scheduler preset, or pinned on the service)
  and how the scheduler picks a model server: KServe's default config, the least busy server,
  precise prefix cache routing, an `EndpointPickerConfig` from a ConfigMap, or one typed in the
  wizard and checked against the release (plugin names, apiVersion, profile references). The
  templates are written in the config format of that release. Precise prefix cache routing also
  adds the KV cache event arguments and the `POD_IP` and `PYTHONHASHSEED` variables vLLM needs.
  The scheduler replicas, CPU and memory can be set, or the service can join an existing
  `InferencePool` instead.
- Flow control (queueing requests by priority while the model servers are saturated) can be
  switched on for the least busy and precise prefix cache configs, as
  `featureGates: [flowControl]` in the config. The longest time a request may wait (60 seconds) and
  the requests that may wait per priority class (5000) are written with it and can be changed:
  llm-d router 0.9 (KServe 0.20) has no time limit of its own. Teams of the same priority, told
  apart by the `x-llm-d-inference-fairness-id` header, are served in turn.
- Flow control can judge the load by a number of requests per server (`concurrency-detector`)
  instead of the metrics of vLLM. A Benchmark concurrency sweep measures the number and its results
  link to the edit form with it. The scaling step warns when the KEDA target is too close to it, as
  no replica would ever be added.
- Flow control can also judge the load by requests waiting in vLLM while vLLM runs a set number of
  requests: the form writes the number into the vLLM arguments as `--max-num-seqs` and configures
  `utilization-detector` with a waiting-request threshold (1 by default). The queue stays in the
  scheduler, where priorities apply, without relying on the request count of the scheduler.
- The check of a typed `EndpointPickerConfig` finds flow control policies and saturation detectors
  that are missing from `plugins`, which stops the endpoint picker.
- Priority classes: a new service can get Critical (100), Standard (0) and Batch (-10)
  `InferenceObjective`s for its pool, owned by it so they are deleted with it. The step shows the
  header that picks a class (`x-llm-d-inference-objective`) and warns when flow control is off. The
  edit form lists the objectives of the pool and creates the missing classes.
- Clients can get a priority class: the deploy wizard and the edit form create an `InferenceObjective`
  per client ID, for a gateway that writes the class from the API key or JWT of the client. The
  README has Envoy Gateway examples; the plugin does not create gateway policies. "Count every API
  key as a team" lets the scheduler take the team from the same header (`agent-identity` plugin) and
  adds `--allow-experimental-plugins` from llm-d router 0.10 on, which refuses to start without it.
  The endpoint page warns when the argument is missing.
- With more than one scheduler replica KServe keeps one active and the others as standbys that are
  not ready until they take over. The scheduler replicas field explains it, and the pods table, the
  llm-d scheduler section and Diagnose show those pods as standbys instead of a problem.
- The Playground can pick a priority class for requests through the gateway when the pool of an
  `LLMInferenceService` has `InferenceObjective`s.
- The endpoint page of a service with the llm-d scheduler has an llm-d scheduler section: how it
  routes, the llm-d router release, the scheduler replicas, flow control (as KServe reports it
  where it does, otherwise read from the spec) and the priority classes of its pool.
- With flow control on, that section shows the saturation of the servers and, per priority class, the
  requests waiting now and the requests, waiting time (p95) and refusals of the last hour, from the
  metrics of the scheduler in Prometheus. It warns when no request uses a class and notes that the
  gateway sends requests on without priorities while it cannot reach the scheduler. The README has a
  `ServiceMonitor` example.
- The Inference Gateway page can delete an `InferenceObjective`, after a confirmation that names
  every pool it applies to when there is more than one.
- Speculative decoding in the deploy wizard and the edit form: `--speculative-config` in
  `VLLM_ADDITIONAL_ARGS` of the decode pods with EAGLE-3 or a draft model from the catalog, n-gram
  lookup or MTP, the number of speculative tokens and optional extra JSON keys. A catalog model is
  mounted read-only at `/mnt/speculator/<name>` from the PVC KServe creates for the main model; the
  wizard blocks a helper model that is not cached, or not downloaded on any node, in the node group
  of the main model. Removing it deletes the argument, mount and volume together.
- A "Prefix cache + load" scheduler strategy: `prefix-cache-scorer` and `load-aware-scorer` with a
  max-score picker, as many teams write by hand. The weights, the waiting requests at which the
  load score reaches 0 and the prefix matching settings (`approx-prefix-cache-producer`) can be
  set; empty fields keep the defaults of the plugins for the llm-d router release (the block size,
  for example, is 16 tokens before 1.0 and 64 after). Flow control can be switched on with it. The
  edit form recognizes such a config with any weights and parameters, also one written by hand in
  another order or with the old `inference.networking.x-k8s.io/v1alpha1` apiVersion; saving a
  change writes it with the apiVersion of the release KServe deploys.
- A "Build from plugins" scheduler strategy: scorers picked from a list with their weights and
  typed parameters (queue, KV cache, active requests, running requests, tokens in flight, prefix
  cache, waiting requests, cold prompt spreading, LoRA adapter, context length range and session
  affinity), a picker (highest score, weighted random or random), the prefix matching settings when
  a scorer reads them, and other plugins such as filters with their parameters as YAML. Parameters
  without a field can be added as YAML to any plugin. It starts from prefix cache + load, the least
  busy server or nothing; "Show the config" and the lint warnings follow every change, and "Edit as
  YAML" hands the config to the custom config. Fields of a parameter another release does not read
  are refused. The edit form reads any config of one `default` profile and a
  `single-profile-handler` into the builder; others stay custom configs. `session-affinity-scorer`
  counts as experimental from llm-d router 0.10 on, so the scheduler is started with
  `--allow-experimental-plugins` for it.
- A catalog entry page shows where the weights lie: the directory ID KServe downloads them into, the
  path on the nodes of each node group and the `pvc://` URI of the model.

### Changed

- LLM autoscaling offers the backends the installed KServe accepts, read from its CRD: a KEDA
  trigger that keeps the running and waiting requests per replica near a target (KServe 0.21 and
  later; the Prometheus address is filled in from the plugin's Prometheus), or the llm-d workload
  variant autoscaler (KServe 0.20 and 0.21). The edit form keeps KEDA triggers it did not write.
  The edit link of a Benchmark sweep fills in the requests per replica it measured.
- With flow control on, the scaling step notes that the requests it queues wait in the scheduler,
  which the KEDA trigger on the vLLM queue does not count.
- When the endpoint picker crashes, Diagnose points at the service's own scheduler config if it
  sets one.

### Fixed

- Autoscaling an `LLMInferenceService` writes a backend KServe acts on: before, the scaling had
  neither KEDA triggers nor the workload variant autoscaler, which KServe 0.20 and 0.21 reject
  and later releases ignore. The edit form says when an endpoint's scaling has no backend.
- The Inference Gateway page links `llm-d.ai/v1` InferenceObjectives to their pools (`poolRefs`
  and `poolSelector`), and its "Add objective" template writes `poolRefs` for that version.
- The vLLM argument editor no longer warns about unquoted characters in the `--kv-events-config`
  that precise prefix cache routing writes for llm-d router 0.9: its backticks belong to a KServe
  template (`{{ ChildName … }}`) that KServe fills in before the shell starts vLLM. Quoting the
  value as the warning suggested would have kept `${POD_IP}` from being filled in.
- The change table of the edit form's review step wraps long values such as the JSON of a vLLM
  argument. Before, they widened the table past its box, which then scrolled and showed a band of
  another colour on the right.

## [0.7.1] — 2026-12-07

### Changed

- Extra vLLM and runtime arguments are chips inside the field instead of a list of rows below it,
  so the field takes far less room. Click a chip to edit it in the field (Enter puts it back in
  its place, Escape cancels) or remove it with its close icon. A chip with a warning is outlined
  in the warning colour and shows the warning in its tooltip. The stored string is in the tooltip
  of the info icon in the field.

### Fixed

- Extra arguments are written the way vLLM reads them. Changing the list no longer removes the
  quotes around a value such as `--speculative-config '{"method":"mtp"}'`: the KServe presets
  pass VLLM_ADDITIONAL_ARGS through a shell, which split such a value or dropped its inner quotes.
  Arguments you don't change keep their text, so opening a chip and saving it unchanged changes
  nothing. New and edited arguments are written as `--flag value`, with shell quotes where needed,
  and InferenceService arguments with spaces or JSON come back unchanged after an edit. The chips
  show the values vLLM gets, and a chip warns when the stored text has an unclosed quote or
  unquoted braces; editing it and pressing Enter quotes it.
- The summary tiles at the top of the Command Center and the other pages look like the stat
  cards of the other plugins (name, value, icon on the right), and clickable tiles show a
  highlighted border on hover and keyboard focus, as the other plugins' cards do.
- The source and model server cards of the deploy wizard no longer show a grey overlay on hover:
  like the other cards, they show a highlighted border and background.
- With a theme plugin that restyles outlined cards (such as Headlamp Plus) installed, the selected
  cards of the deploy wizard, the selected filter tile, the red border of a failed Playground
  answer and the health colours of the Inference Gateway topology are shown again.
- The cards of the Command Center, the catalog and the charts have 12px corners in every theme,
  like the other plugins.
- The field cards of the CRD documentation show their border on hover again when a theme plugin
  that restyles outlined cards (such as Headlamp Plus) is installed.

## [0.7.0] — 2026-12-02

### Changed

- Extra vLLM and runtime arguments in the deploy wizard, the edit form and the model profile form
  are a list instead of one text field: type an argument and press Enter to add it as a row
  (several pasted at once are added one by one, and "--flag value" becomes "--flag=value"); rows
  can be edited and removed. Warnings point at an argument that is not a flag, a flag given twice
  and, for `VLLM_ADDITIONAL_ARGS`, a value with a space. The arguments are still stored as one
  string, shown below the list.

### Fixed

- A quoted value after "=" (for example `--chat-template-kwargs='{"enable_thinking": false}'`)
  kept its quotes when the arguments of an InferenceService were split.

## [0.6.1] — 2026-11-11

### Fixed

- The namespace filter and the search field of the model server picker sit on the same line.
- The Playground warned "You are not allowed to use the services proxy" for every target reached
  through a gateway, even for cluster administrators. The permission is not checked for those
  targets, and the skipped check was taken as a denial; the warning now only follows a check the
  API server denied.

### Changed

- A target reached through a gateway shows the implementation that runs the gateway, from its
  GatewayClass (Envoy Gateway, Istio, kgateway, Cilium, NGINX Gateway Fabric, Traefik, GKE, or the
  controller name). Envoy Gateway `SecurityPolicy` hints are named as such and only shown when
  Envoy Gateway runs the gateway (or its class cannot be read); with another implementation a
  note says its policies are not read and that request headers can still be added.

## [0.6.0] — 2026-11-11

### Changed

- New model server picker in the Playground (chat, benchmark, embed & rerank) and in "Ask a
  model": the field shows the chosen server with its model and health, and opens a panel with a
  namespace filter (remembered for the session), a search over names and models, a filter for
  endpoints, gateway routes and vLLM pods, and "ready only".

### Fixed

- Choosing a model in the Playground could be undone by the background refresh: the rebuilt list
  reset the picker's search and highlight, and a server that dropped out of the list for a
  moment cleared the chosen one. Unchanged entries now keep their objects, and the chosen server
  stays until another one is picked.

## [0.5.0] — 2026-11-10

### Added

- Namespace quota check in the resources and scaling steps of the deploy wizard and the edit
  form: the model server pods (at the minimum and at the autoscaling maximum) against every
  ResourceQuota of the namespace for GPUs, CPU, memory and pods. A quota on CPU limits is
  flagged, since the pods set no CPU limit, unless a LimitRange gives a default. When an
  endpoint is edited, its current pods count as released. Scoped quotas are not checked.
- The GPU quota and usage of the namespace's Kueue queues (LocalQueue → ClusterQueue) are shown
  next to it, and Kueue appears as an optional stack in the platform readiness check.
- Playground tool calling: function definitions in the OpenAI format (with an example) and the
  tool choice are sent with each message. The calls the model makes are shown with their
  arguments (invalid JSON is flagged); the results entered for them go back to the model, which
  continues the answer. A server without tool calling set up gets a hint about vLLM's
  `--enable-auto-tool-choice` and `--tool-call-parser`.
- Playground image input for vision-language models: up to four PNG, JPEG, WebP or GIF images
  per message, scaled down to 1536 px; "Copy as curl" leaves the image data out.
- Playground **Embed & rerank** mode for pooling models: embeds texts with `/v1/embeddings` and
  shows their cosine similarity, or orders documents by relevance to a query with
  `/v1/rerank`, with tokens and latency.

## [0.4.0] — 2026-11-10

### Added

- Playground, Benchmark and Ask a model can reach an endpoint through a gateway: through the
  route KServe manages for an LLMInferenceService or through an Agent Router route, so the
  requests run the gateway's routing, llm-d scheduler and policies. The Envoy Gateway
  SecurityPolicy of the gateway or route is explained, and request headers such as an API key
  can be added for the session.
- Benchmark concurrency sweep: the test at 1, 2, 4, … concurrent requests up to the chosen
  maximum, stopping at the first level that misses a TTFT p95 goal. The highest level within
  the goal gives the load one replica handles and the replicas for an expected peak, with the
  autoscaling YAML (a KEDA trigger on the running and waiting requests of an
  LLMInferenceService, the concurrency target of an InferenceService) and a link to the edit
  form with those replicas.
- The edit form and the edit wizard warn when someone changes or deletes the endpoint while it
  is being edited; Reload starts again from the current version.

### Removed

- Benchmark no longer keeps the last runs in the browser, and removes the runs stored by 0.3.0.
  Export a run as CSV or JSON to keep it.

### Changed

- The scaling step explains that LLMInferenceService autoscaling needs KEDA triggers in
  spec.scaling.keda on KServe 0.21 and later (the workload variant autoscaler on earlier
  releases).
- Pods are listed per GPU node instead of across the whole cluster, and the warning events of
  the Command Center per endpoint namespace (plus `default`, where cluster-scoped objects such as
  ClusterPolicy record theirs), so pages stay light on clusters with thousands of pods. vLLM
  servers that run on nodes without GPUs are no longer listed.

### Fixed

- Saving an edit no longer fails when KServe only updated the status of the endpoint since the
  edit was opened.
- Lists and objects no page uses any more are dropped from memory after five minutes, so a long
  session no longer keeps every list it ever opened.

## [0.3.0] — 2026-11-02

### Added

- Edit endpoints with a form or the deploy wizard: "Edit" opens one page with the settings of
  the live endpoint and the review below them; "Switch to the wizard" opens the same edit as the
  steps of the deploy wizard, keeping what was entered. Both change only the settings you touch,
  keep everything the form does not show, and review the change as a YAML diff before saving
  with the live resourceVersion. The placement check counts the GPUs of the edited endpoint as
  free. The model and the served model name of an endpoint cannot change in any edit, Edit YAML
  included.
- Diagnose tab on the endpoint page: checks the conditions, the model cache, scheduling, image
  pulls, crashes and OOM kills, the model download, readiness and the llm-d scheduler, and on
  request scans the logs for known failures, each with evidence and a fix. The Command Center
  links endpoints that need attention to it.
- Ask a model: sends the diagnosis (secrets masked, reviewed before sending) to another model
  running in the cluster through the Kubernetes API proxy and shows its answer and reasoning.
  Follow-up questions continue the conversation; each request sends the whole conversation, and
  New conversation starts over. The token limit is set in the panel (16384 by default), Thinking
  can be turned off for models whose chat template reads enable_thinking (Qwen3 and others), an
  answer cut off by the limit, stopped or interrupted by an error can be continued, and a
  request that does not fit in the model's context length says so. It has a switch in Settings.
- Publish to Agent Router: the endpoint page lists the AI routes that use the endpoint and adds
  a rule for its model names to an existing or new AIGatewayRoute, through its InferencePool or
  through a Backend and AIServiceBackend owned by the endpoint, with a ReferenceGrant for other
  namespaces. Agent Router appears as an optional stack in Platform Readiness.
- GPU Efficiency page: GPU utilization, requests and tokens per GPU-hour of every endpoint and
  GPU pod over 1 hour, 24 hours or 7 days, idle and underused workloads with a stop action, and
  the idle GPUs of the last hour in the Command Center.
- Benchmark mode in the Playground: latency and throughput of one or two endpoints under a
  fixed concurrency, with the peak queue and KV cache use of the servers, CSV and JSON export
  and the last runs kept in the browser.

### Fixed

- InferencePools and routes no longer look failed because of old status entries of Gateways
  that no longer route to them.

### Changed

- The deploy wizard suggests served model names without the organization, in lowercase and
  without dots, e.g. `qwen35-122b-a10b-fp8` for `hf://Qwen/Qwen3.5-122B-A10B-FP8`.
- Updated the bundled Simple Icons set.

## [0.2.1] — 2026-10-20

First public release.
