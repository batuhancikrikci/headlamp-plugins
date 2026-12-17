# Inference Hub — Headlamp plugin

[English](#english) | [Türkçe](#turkce)

---

## English

Inference Hub turns [Headlamp](https://headlamp.dev) into a console for running LLMs on Kubernetes. It brings
**KServe**, **llm-d** and the **Gateway API Inference Extension**, **vLLM** and the **NVIDIA GPU
Operator** together under one sidebar entry. You can deploy models from a catalog, check GPU
capacity, watch serving metrics and chat with your endpoints.

Inference Hub works only with Kubernetes objects and the Kubernetes API. It keeps no database and runs no
backend of its own, and it makes no network calls beyond your cluster unless you configure a direct
Prometheus URL.

### Features

| Page                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Command Center**    | Overview of the platform: endpoint health, GPU capacity and use, top models by traffic, recent warnings from AI workloads, catalog and routing summaries, and a readiness check for every stack with install commands.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Model Catalog**     | The models your teams may deploy. Each entry is a KServe `LocalModelCache`, so the weights are cached on your GPU nodes ahead of time. Cards show the provider, family, size and quantization, the cache status per node and the endpoints that use the model. You can add models with a form and deploy any of them in one click.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Model Endpoints**   | `LLMInferenceService` and `InferenceService` objects in one list. The detail pages show the model, cache status, serving settings, access URLs, routing, containers and conditions. They also have tabs for live serving metrics, pods, events and logs, plus stop/resume and delete actions. For a service with the llm-d scheduler, an **llm-d scheduler** section shows how it routes, the llm-d router release, the scheduler replicas (with more than one, KServe keeps one active and the others stand by, not ready), whether flow control is on (as KServe reports it from 0.22, otherwise read from the spec) and the priority classes of its pool with the header that picks them. With flow control on and Prometheus scraping the scheduler, it also shows the saturation of the servers and, per class, the waiting requests, waiting time and refusals ([how to set it up](#flow-control-metrics)). **Edit** opens a form with the settings of the endpoint on one page (**Switch to the wizard** shows the same edit as the steps of the deploy wizard): it changes only the settings you touch, keeps everything the form does not show, and reviews the change as a YAML diff before saving; **Edit YAML** edits the object directly. The model and the served model name of an endpoint cannot change in any edit. The **Diagnose** tab explains why an endpoint is not ready: it checks the conditions, the model cache, scheduling (for example not enough free GPUs), image pulls, crashes and OOM kills, the model download, readiness and the llm-d scheduler (pointing at a scheduler config of the service's own when the endpoint picker crashes), and on request scans the logs for known failures (GPU out of memory, KV cache too small, gated Hugging Face models, unknown vLLM arguments, …), each with evidence and a fix. **Ask a model** sends the findings, the spec (env values and secrets masked) and the scanned log lines to another model running in the cluster, through the Kubernetes API proxy, after you review the text; nothing leaves the cluster (a feature switch in Settings). You set the token limit, can turn off the model's thinking (`enable_thinking: false` for chat templates that read it, such as Qwen3) and can continue an answer cut off by the limit, stopped or interrupted by an error. Follow-up questions continue the conversation: each request sends the whole conversation to the same model, and **New conversation** starts over. When Agent Router is installed, the **Agent Router** section lists the AI routes that send requests to the endpoint and **Publish to Agent Router** adds a rule for its model names to an existing or new `AIGatewayRoute`: endpoints with the llm-d scheduler are reached through their `InferencePool`, others through an Envoy Gateway `Backend` and an `AIServiceBackend` that the endpoint owns (deleted with it); a `ReferenceGrant` is offered for routes in another namespace.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Deploy wizard**     | Five steps: model (from the catalog or `hf://`, `s3://`, `pvc://`, `oci://`), serving (LLM service with llm-d routing, or InferenceService), resources (GPU memory estimate and a live placement check against the GPU inventory), scaling, and review. With the llm-d scheduler, the serving step shows the llm-d router release KServe deploys (read from its scheduler preset) and how the scheduler picks a model server: KServe's default config, the least busy server, precise prefix cache routing (which also adds the KV cache event arguments and variables vLLM needs), an `EndpointPickerConfig` from a ConfigMap, or one typed in the wizard and checked against the release. Templates are written in the config format of that release. It also sets the scheduler replicas and resources, or joins an existing `InferencePool` instead. **Flow control** (queueing requests by priority while the servers are saturated) can be switched on for the least busy and precise prefix cache configs, as `featureGates: [flowControl]` in the config, with the longest time a request may wait (60 seconds unless changed; llm-d router 0.9 has no limit of its own) and how many requests may wait per priority class (5000 each). Teams of the same priority are served in turn (`round-robin-fairness-policy`); a team is the value of the request header `x-llm-d-inference-fairness-id`, and requests without it count as one team. Requests start to wait when the servers are full, judged by the load vLLM reports (the default), by a number of requests per server, which a concurrency sweep in the Playground measures, or by requests waiting in vLLM while vLLM runs a set number of requests: the wizard writes that number into the vLLM arguments as `--max-num-seqs` and configures `utilization-detector` with a waiting-request threshold (1 unless changed). The scaling step warns when the autoscaling target is too close to these numbers to ever add a replica. **Priority classes** can be created with a new service: `InferenceObjective`s Critical (100), Standard (0) and Batch (-10) for its pool, owned by the service so they are deleted with it; the step shows the request header that picks one (`x-llm-d-inference-objective`) and warns when flow control is off. When editing, it lists the objectives of the pool and creates the missing classes. **Give clients a class** creates an objective per client ID, for a gateway that writes the class from the API key or JWT of the client ([how to set up the gateway](#priority-by-client-identity)), and **Count every API key as a team** lets the scheduler take the team from the same header. With flow control on, the scaling step notes that the requests it queues wait in the scheduler, which the KEDA trigger on the vLLM queue does not count. For an `LLMInferenceService`, autoscaling offers the backends the installed KServe accepts (read from its CRD): a KEDA trigger that keeps the running and waiting requests per replica near a target (KServe 0.21 and later), or the llm-d workload variant autoscaler (KServe 0.20 and 0.21). The resources and scaling steps also check the namespace's ResourceQuota (GPUs, CPU, memory, pods, at the minimum and the autoscaling maximum) and show the GPU quota of its Kueue queues. The review step shows editable YAML, validates it with a server-side dry run and deploys it. |
| **Playground**        | Chat with any ready endpoint or vLLM pod through the Kubernetes service or pod proxy. Answers stream in as they are generated (SSE, with fallback), and each message shows TTFT, tokens and tokens/s. Also: Markdown and code rendering, reasoning display, "Copy as curl" and side-by-side comparison of two models. **Tool calling**: function definitions (JSON, with an example) and the tool choice are sent with each message; the calls the model makes are shown with their arguments, and the results you enter go back to the model. **Images** (PNG, JPEG, WebP, GIF; up to 4, large ones scaled down) can be attached for vision-language models. **Embed & rerank** tests pooling models: the cosine similarity of texts embedded with `/v1/embeddings`, and documents ordered by relevance to a query with `/v1/rerank`. An endpoint can also be reached **through a gateway**: through the route KServe manages for an `LLMInferenceService` (under `/<namespace>/<name>`) or through an Agent Router route, so requests run the gateway's routing, llm-d scheduler and policies. The implementation that runs the gateway is shown (from its GatewayClass: Envoy Gateway, Istio, kgateway, …). When it is Envoy Gateway, the `SecurityPolicy` of the gateway or route is shown too (API key, JWT, …); the policies of other implementations are not read. With any implementation, request headers such as an API key can be added; they are kept for the session only. When the pool of an `LLMInferenceService` has `InferenceObjective`s, one can be picked as the priority class of the requests, which sets the header the llm-d scheduler reads (a gateway that writes the header from the client's identity replaces it). Requests still go through the Kubernetes service proxy, so `Authorization` cannot be sent and routes limited to hostnames may answer 404. Playground, Benchmark and Ask a model all offer these targets. **Benchmark** mode sends a number of requests (up to 500, at most 32 at a time) to one endpoint or two in turn and reports TTFT and latency percentiles, tokens per second, errors, a latency histogram and, with Prometheus, the peak queue and KV cache use of the servers; results can be exported as CSV or JSON. A **concurrency sweep** runs the test at 1, 2, 4, … concurrent requests, stops at the first level that misses a TTFT p95 goal, marks the highest level within it, works out the load per replica and the replicas for an expected peak, and suggests the autoscaling YAML (a KEDA trigger on the vLLM queue for an `LLMInferenceService`, the concurrency target for an `InferenceService`) with a link to the edit form. For an `LLMInferenceService` a second link sets the load per replica as the limit of a server in flow control.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Inference Gateway** | `InferencePool`s (GA `inference.networking.k8s.io`), `InferenceObjective`s and `InferenceModelRewrite`s, shown as a Gateway → HTTPRoute → InferencePool → endpoint picker → model servers diagram for each pool. The objectives of a pool can be added, edited and deleted there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Serving Profiles**  | `LLMInferenceServiceConfig` presets and your own profiles: what each one configures and which services use it. A form creates new profiles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **vLLM Engines**      | Every vLLM model server on the GPU nodes with live metrics: running and waiting requests, KV cache, TTFT, inter-token latency, tokens/s and prefix cache hit rate. It handles the metric names of different vLLM versions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **GPU Fleet**         | GPU inventory per node and per GPU model: MIG, time-slicing and MPS, driver and CUDA versions, DRA devices, GPUs in use per pod and endpoint, DCGM utilization, memory, temperature and power, and GPU Operator health.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **GPU Efficiency**    | How much the GPUs held by each endpoint (and by GPU pods outside endpoints) were used over 1 hour, 24 hours or 7 days: GPU utilization from DCGM, requests and generated tokens from vLLM, tokens per GPU-hour. Endpoints below an adjustable utilization threshold are marked idle (no requests) or underused, idle ones can be stopped from the page, and the Command Center shows the idle GPUs of the last hour. Needs Prometheus.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Model Storage**     | Local model cache node groups (capacity), download status per node, and `ClusterStorageContainer`s.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Settings**          | Prometheus endpoint (auto-discovered with Thanos preferred when present, a service, or a URL), default namespace, refresh interval and feature switches.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Every YAML editor, form and wizard has **Documentation** generated from the CRD schema in your
cluster, so it always matches the installed version. You can browse nested fields with
breadcrumbs, search across all levels, and see types, required fields, allowed values, defaults,
limits and CEL validation rules. Fields set in the object you are editing are marked, and each kind
has a short introduction with a link to its upstream documentation.

Inference Hub also adds sections to native Headlamp pages: a **GPU** section on Node pages, and an **AI
workload** section with live engine metrics on Pod pages.

### Screenshots

**Command Center**

![Command Center](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/command-center.jpg)

**Model Catalog**

![Model Catalog](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/model-catalog.jpg)

**Deploy wizard**

![Deploy wizard](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/deploy-wizard.jpg)

**Playground**

![Playground](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/playground.jpg)

### Requirements

- Headlamp **0.45.0** or newer.
- Every component is optional; pages for missing components explain what is missing and how to install it.
- Optional: Prometheus (or Thanos, Mimir, VictoriaMetrics) scraping the DCGM exporter and vLLM pods. Without Prometheus, vLLM metrics are read through the pod proxy (up to 25 engines).
- The required permissions are listed in the [Permissions](#permissions) section.

### Installation

#### From the Headlamp plugin catalog (Artifact Hub)

The plugin is published on [Artifact Hub](https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/inference-hub). In the Headlamp desktop app, open the plugin
catalog, search for **Inference Hub** and install it. The catalog shows only official plugins by default; turn off the **Only Official** switch in the
catalog (or **Display only Official Plugins** in its settings) to see this plugin.

#### Manual installation

Download `inference-hub-<version>.tar.gz` from [GitHub Releases](https://github.com/batuhancikrikci/headlamp-plugins/releases), compare its SHA-256
checksum with the `.sha256` file and extract it into the Headlamp plugins directory:

| Platform | Plugins directory                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------- |
| Linux    | `~/.config/Headlamp/plugins/` (or `~/.local/share/Headlamp/plugins/` when it exists)                    |
| macOS    | `~/Library/Application Support/Headlamp/plugins/` (otherwise `~/Library/Preferences/Headlamp/plugins/`) |
| Windows  | `%APPDATA%\Headlamp\Config\plugins\` (or `%LOCALAPPDATA%\Headlamp\Data\plugins\` when it exists)        |

```bash
tar -xzf inference-hub-*.tar.gz -C ~/.config/Headlamp/plugins/
```

The directory must contain `inference-hub/main.js` and `inference-hub/package.json`. Reload Headlamp afterwards
(Ctrl+Shift+R / Cmd+Shift+R).

To confirm that the tarball was built from this repository by its release workflow, verify its
build provenance with the [GitHub CLI](https://cli.github.com):
`gh attestation verify inference-hub-<version>.tar.gz --repo batuhancikrikci/headlamp-plugins`.

#### From source

```bash
npm ci
npm run deploy        # icons, type-check, lint, tests, build, install
```

`npm run deploy` installs the plugin into the plugins directory of the Headlamp desktop app, found
the same way `headlamp-plugin start` finds it. Set `HEADLAMP_PLUGINS_DIR` to install somewhere
else, and use `npm run deploy:fast` to skip the checks. The previous version is replaced atomically,
and the script warns about other copies of the plugin that Headlamp might load instead.

#### In-cluster Headlamp

The plugin manager of the Headlamp Helm chart can install the plugin from Artifact Hub:

```yaml
pluginsManager:
  enabled: true
  configContent: |
    plugins:
      - name: inference-hub
        source: https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/inference-hub
```

Without a `version` field the latest release is installed; add `version: <x.y.z>` under `source`
to pin one.

Alternatively, extract the tarball built by `npm run package` into the directory passed to the
Headlamp server with `-plugins-dir` (`/headlamp/plugins` in the official image), from an init
container or with a custom image:

```dockerfile
FROM node:20-alpine AS build
WORKDIR /plugin
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && cp package.json dist/

FROM ghcr.io/headlamp-k8s/headlamp:v0.45.0
COPY --from=build /plugin/dist /headlamp/plugins/inference-hub
```

### Permissions

Inference Hub shows only what your Kubernetes user may see. It disables actions you may not perform and
explains why (checked with `SelfSubjectAccessReview`).

| Feature                        | Needs                                                                                                                                                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages                          | `get/list` on the resources shown; `nodes`, `pods` and `events` for GPU Fleet, vLLM Engines and Command Center                                                                                                                            |
| Deploy, edit, delete           | `create/update/patch/delete` on the resource                                                                                                                                                                                              |
| Playground                     | `create` on `services/proxy` (endpoints) or `pods/proxy` (vLLM pods)                                                                                                                                                                      |
| Playground through a gateway   | `list` on `services` (all namespaces), `httproutes`, `aigatewayroutes`, `aiservicebackends`, `gateways` and `gatewayclasses`, and on `securitypolicies` with Envoy Gateway; `create` on `services/proxy` in the gateway service namespace |
| Publish to Agent Router        | `create/update` on `aigatewayroutes`; `create` on `aiservicebackends`, `backends` (`gateway.envoyproxy.io`) and `referencegrants` when needed                                                                                             |
| Namespace quota check          | `list` on `resourcequotas` and `limitranges` in the namespace; `localqueues` and `clusterqueues` (`kueue.x-k8s.io`) for Kueue                                                                                                             |
| Pod metrics without Prometheus | `get` on `pods/proxy`                                                                                                                                                                                                                     |
| Prometheus through the cluster | `get` on `services/proxy` in the Prometheus namespace                                                                                                                                                                                     |
| Documentation views            | `get` on `customresourcedefinitions` (`apiextensions.k8s.io`)                                                                                                                                                                             |

### Configuration

In Headlamp under **Settings → Plugins → inference-hub**: the Prometheus endpoint (auto-discovered with Thanos preferred, a service, or a URL), the default namespace, the refresh interval and feature switches. Display name, description, license and tags of catalog entries are read from the `inference-hub.batuhancikrikci.github.io/*` annotations.

### Priority by client identity

A request picks its priority class with a header, which any client can send. Where the class follows a
contract or a fee, the gateway should remove that header from requests and write it from the identity of
the client. Inference Hub creates the `InferenceObjective`s; **it does not create or change gateway
policies**. The examples below are for Envoy Gateway.

1. In the deploy wizard or the edit form, use **Give clients a class** and list the client IDs under
   Critical, Standard and Batch. Each client gets an `InferenceObjective` named after it. Use one
   client per team and job, so a team can have jobs in different classes.
2. Let the gateway write the client ID to `x-llm-d-inference-objective`. With API keys:

   ```yaml
   # One key per team and job. The key name is the client ID, and the name of its InferenceObjective.
   apiVersion: v1
   kind: Secret
   metadata:
     name: model-clients
     namespace: ai
   stringData:
     team-a-live: <api key>
     team-a-nightly: <api key>
   ---
   apiVersion: gateway.envoyproxy.io/v1alpha1
   kind: SecurityPolicy
   metadata:
     name: model-clients
     namespace: ai
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: HTTPRoute
         name: qwen3-kserve-route # <service>-kserve-route, created by KServe
     apiKeyAuth:
       credentialRefs:
         - name: model-clients
       extractFrom:
         - headers: [x-api-key]
       forwardClientIDHeader: x-llm-d-inference-objective
       sanitize: true # the key is not sent on to the model server
   ```

   With JWTs, a claim holds the client ID, and a second claim can name the team:

   ```yaml
   spec:
     jwt:
       providers:
         - name: corporate
           issuer: https://sso.example.com
           remoteJWKS:
             uri: https://sso.example.com/jwks
           claimToHeaders:
             - claim: azp # the client ID
               header: x-llm-d-inference-objective
             - claim: team
               header: x-llm-d-inference-fairness-id
   ```

3. Remove the headers that clients send themselves, before authentication runs. This applies to every
   route of the Gateway:

   ```yaml
   apiVersion: gateway.envoyproxy.io/v1alpha1
   kind: ClientTrafficPolicy
   metadata:
     name: strip-inference-headers
     namespace: gateway-system # the namespace of the Gateway
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: inference-gateway
     headers:
       earlyRequestHeaders:
         remove:
           - x-llm-d-inference-objective
           - x-gateway-inference-objective
           - x-llm-d-inference-fairness-id
           - x-gateway-inference-fairness-id
           - x-llm-d-inference-ttl
   ```

4. Test it: send a request with a Batch key that sets `x-llm-d-inference-objective` to a Critical
   client itself, and check that it is still served as Batch.

What to know:

- **Teams of the same priority** are served in turn by `x-llm-d-inference-fairness-id`. An API key policy
  writes a single header, so switch on **Count every API key as a team** under flow control: the
  scheduler then takes the team from the objective header (`agent-identity` plugin). Leave it off when a
  JWT claim names the team.
- From llm-d router 0.10 (KServe 0.21) `agent-identity` is experimental, and the scheduler starts with it
  only with `--allow-experimental-plugins`. The plugin adds that argument. Router 0.9 (KServe 0.20) does
  not know it, so **after upgrading KServe from 0.20, open and save the edit form once**; until then the
  new scheduler does not start, and the endpoint page says so.
- Objectives are found by name in the namespace of the service. Up to KServe 0.21
  (`llm-d.ai/v1alpha2`) an objective applies to one pool, so a client can have a class on one model
  per namespace; from 0.22 (`llm-d.ai/v1`) it can list several pools.
- A client without an objective, or a name with a typing error, is not rejected: it runs at priority 0.

### Flow control metrics

With flow control on, the endpoint page shows how full the servers are and, per priority class, the
requests waiting now and the requests, waiting time and refusals of the last hour. The numbers come from
the `llm_d_epp_flow_control_*` metrics of the scheduler, so Prometheus has to scrape it. KServe does not
set that up. A `ServiceMonitor` for the schedulers of a namespace:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: llm-d-scheduler
  namespace: ai
  labels:
    release: prometheus # what your Prometheus selects
spec:
  selector:
    matchLabels:
      app.kubernetes.io/component: llminferenceservice-router-scheduler
  endpoints:
    - port: metrics
      bearerTokenFile: /var/run/secrets/kubernetes.io/serviceaccount/token
```

The scheduler answers only clients that may read `/metrics`: the service account of Prometheus needs a
ClusterRole with `nonResourceURLs: ["/metrics"]` and the verb `get`, which kube-prometheus-stack gives it.

Two things the numbers do not say by themselves:

- **A wrong class name is not an error.** The scheduler serves the request at priority 0 and its metrics do
  not name it. The page warns when every request ran at priority 0 although the pool has other classes. To
  find the name, start the scheduler with `--v=3` and look for "No associated InferenceObjective found" in
  its log.
- **When the gateway cannot reach the scheduler**, requests still go to the servers, without queue or
  priorities: KServe creates the `InferencePool` with `failureMode: FailOpen`.

### Compatibility

Inference Hub finds the API group and version of every resource at runtime, so no version is hard-coded.
It was built against:

| Component                       | Version                                   | APIs used                                                                                                                                                     |
| ------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headlamp                        | 0.45 (`@kinvolk/headlamp-plugin` 0.14)    |                                                                                                                                                               |
| KServe                          | 0.20 (0.21 RC)                            | `InferenceService`, `LLMInferenceService`, `LLMInferenceServiceConfig`, `LocalModelCache`, `LocalModelNode`, `LocalModelNodeGroup`, `ClusterStorageContainer` |
| Gateway API Inference Extension | 1.6                                       | `InferencePool` (`inference.networking.k8s.io`; the experimental copies KServe also creates are not shown)                                                    |
| llm-d                           | 0.9                                       | `InferenceObjective`, `InferenceModelRewrite` (`llm-d.ai` and `inference.networking.x-k8s.io`)                                                                |
| Gateway API                     | 1.5                                       | `Gateway`, `HTTPRoute`, `ReferenceGrant`                                                                                                                      |
| Agent Router / Envoy AI Gateway | API v1.1.0                                | `AIGatewayRoute`, `AIServiceBackend`, Envoy Gateway `Backend`                                                                                                 |
| NVIDIA DRA driver               | 0.5                                       | GPUs published as `ResourceSlice`s (driver `gpu.nvidia.com`)                                                                                                  |
| NVIDIA GPU Operator             | 26.x                                      | `ClusterPolicy`, `NVIDIADriver`, GPU Feature Discovery labels, DCGM exporter                                                                                  |
| Kueue                           | 0.20 (`v1beta2`; `v1beta1` is read too)   | `LocalQueue`, `ClusterQueue`                                                                                                                                  |
| vLLM                            | 0.30 (older V0 metric names are read too) | Prometheus metrics                                                                                                                                            |

All components are optional. Pages for missing components explain what is missing and how to install it.

### Conventions

- **Catalog entries** are `LocalModelCache` objects. Display details live in annotations:
  - `inference-hub.batuhancikrikci.github.io/display-name`
  - `inference-hub.batuhancikrikci.github.io/description`
  - `inference-hub.batuhancikrikci.github.io/license`
  - `inference-hub.batuhancikrikci.github.io/tags` (comma separated)
- **The model cache is used only when the URI matches exactly.** KServe uses a cached model only if
  the endpoint's model URI is identical to the entry's `sourceModelUri`. The Deploy wizard copies it
  verbatim.
- **Objects created by Inference Hub** carry `app.kubernetes.io/managed-by: inference-hub`. Serving profile
  descriptions use `inference-hub.batuhancikrikci.github.io/description`.
- **Gated Hugging Face models and S3 credentials:** attach a secret with `HF_TOKEN` (or the S3 keys)
  to a service account and pick that account in the wizard. KServe passes it to the model download.

### Troubleshooting

- **Playground says "stream buffered".** A proxy between Headlamp and the model delivered the answer
  in one piece. Chat still works; only live token streaming is lost.
- **Playground cannot connect to an HTTPS endpoint.** KServe enables TLS on the model server when
  its global TLS setting is on. The Playground uses the `https:` proxy scheme automatically when the
  service port is named `https`.
- **No GPU metrics.** Enable the DCGM exporter's ServiceMonitor in the GPU Operator and configure
  Prometheus under Settings.

### Development

Requires Node.js **20.11+** and npm **10+**. In the plugin directory:

```bash
npm ci
npm start             # rebuilds on every change and copies the result into the local Headlamp
```

| Command                             | What it does                                              |
| ----------------------------------- | --------------------------------------------------------- |
| `npm start`                         | Watch mode; every build is copied into the local Headlamp |
| `npm run build`                     | Production bundle in `dist/`                              |
| `npm run check`                     | Formatting, type-check, lint and unit tests               |
| `npm run tsc`                       | Type-check (strict)                                       |
| `npm run lint` / `npm run lint-fix` | ESLint, zero warnings allowed                             |
| `npm run format`                    | Prettier                                                  |
| `npm test`                          | Vitest unit tests                                         |
| `npm run storybook`                 | Component stories                                         |
| `npm run package`                   | `inference-hub-<version>.tar.gz` for distribution         |
| `npm run deploy` / `deploy:fast`    | Build and install into the local Headlamp desktop app     |

Icons are bundled, so the plugin works without internet access: `npm run icons` collects every
`mdi:` and `simple-icons:` id used in `src/` into `src/icons/bundle.json` (`start`, `build`,
`package` and `storybook` run it first).

`src/common/` holds the building blocks shared by every plugin of this repository (states, error
boundary, CRD documentation, form fields, editor and wizards). The copies are identical in every
plugin; `src/plugin.ts` describes this plugin to them.

#### Project layout

```text
src/
  index.tsx                 Registrations (sidebar, routes, native page sections, settings)
  plugin.ts                 Identity of the plugin, used by src/common
  common/                   Shared building blocks, identical in every plugin of this repository
  icons/                    Product icon, generated icon bundle
  api/                      Discovery, polling store, mutations, RBAC, Prometheus, DCGM, OpenAI client
  resources/                API definitions and pure models (endpoints, pods, GPUs, engines, catalog, routing)
  hooks/                    React hooks over the API layer
  components/               Shared UI (YAML editors, badges, charts, detail panels, kind introductions)
  pages/                    Product pages
  wizards/                  Deploy wizard, serving profile and catalog forms
  integrations/             Sections on native Headlamp pages
  utils/                    Parsing and calculations (model info, quantities, health, metrics, Markdown, GPU fit)
scripts/
  build-icons.mjs           Offline icon bundle (src/icons/bundle.json)
  deploy.mjs                Build and install into the local Headlamp desktop app
```

### License

Licensed under the [Apache License 2.0](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/inference-hub/LICENSE). Third-party components and trademark notices are listed in [NOTICE](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/inference-hub/NOTICE).

This is an independent project; it is not affiliated with or endorsed by the Headlamp project or the projects it works with. Kubernetes, Headlamp, KServe, llm-d, vLLM, NVIDIA, Hugging Face and the names and logos of the model providers are trademarks of their respective owners and are used only to identify the software this plugin works with.

### Contributing

Open an [issue](https://github.com/batuhancikrikci/headlamp-plugins/issues) for bugs and ideas. The contribution guidelines are in [CONTRIBUTING.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/CONTRIBUTING.md) and security reports are handled as described in [SECURITY.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/SECURITY.md).

---

## Turkce

Inference Hub, [Headlamp](https://headlamp.dev)'i Kubernetes üzerinde LLM çalıştırmak için bir konsola
dönüştürür. **KServe**, **llm-d** ve **Gateway API Inference Extension**, **vLLM** ve **NVIDIA GPU
Operator**'ü tek bir kenar çubuğu girdisi altında bir araya getirir. Katalogdan model dağıtabilir, GPU
kapasitesini kontrol edebilir, servis metriklerini izleyebilir ve endpoint'lerinizle sohbet
edebilirsiniz.

Inference Hub yalnızca Kubernetes nesneleri ve Kubernetes API'si ile çalışır. Veritabanı tutmaz,
kendine ait bir arka uç çalıştırmaz ve doğrudan bir Prometheus URL'si yapılandırmadığınız sürece
kümeniz dışına ağ isteği yapmaz.

### Özellikler

| Sayfa                 | Ne yapar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Command Center**    | Platformun genel görünümü: endpoint sağlığı, GPU kapasitesi ve kullanımı, trafiğe göre en çok kullanılan modeller, AI iş yüklerinden son uyarılar, katalog ve yönlendirme özetleri ve her stack için kurulum komutlarıyla hazır olma denetimi.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Model Catalog**     | Takımların dağıtabileceği modeller. Her kayıt bir KServe `LocalModelCache`'tir, böylece ağırlıklar GPU node'larınızda önceden önbelleğe alınır. Kartlar sağlayıcıyı, aileyi, boyutu ve kuantizasyonu, node başına önbellek durumunu ve modeli kullanan endpoint'leri gösterir. Modeller bir formla eklenebilir ve tek tıkla dağıtılabilir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Model Endpoints**   | `LLMInferenceService` ve `InferenceService` nesneleri tek listede. Detay sayfaları modeli, önbellek durumunu, sunum ayarlarını, erişim URL'lerini, yönlendirmeyi, container'ları ve koşulları gösterir; canlı metrik, pod, olay ve log sekmeleriyle durdurma/sürdürme ve silme eylemleri sunar. llm-d zamanlayıcılı bir serviste **llm-d scheduler** bölümü yönlendirme biçimini, llm-d router sürümünü, zamanlayıcı replikalarını (birden fazlaysa KServe birini etkin tutar, diğerleri hazır olmadan yedekte bekler), flow control'ün açık olup olmadığını (KServe 0.22'den itibaren KServe'ün bildirdiği, öncesinde spec'ten okunan) ve pool'un öncelik sınıflarını, onları seçen başlıkla birlikte gösterir. Flow control açıksa ve Prometheus zamanlayıcıyı tarıyorsa sunucuların doluluğunu ve sınıf başına bekleyen istekleri, bekleme süresini ve reddedilenleri de gösterir ([kurulumu](#flow-control-metrikleri)). **Edit** endpoint'in ayarlarını tek sayfalık bir formda açar (**Switch to the wizard** aynı düzenlemeyi deploy sihirbazının adımlarıyla gösterir): yalnızca değiştirdiğiniz ayarları değiştirir, formun göstermediği her şeyi korur ve kaydetmeden önce değişikliği YAML farkı olarak gösterir; **Edit YAML** nesneyi doğrudan düzenler. Bir endpoint'in modeli ve sunulan model adı hiçbir düzenlemede değiştirilemez. **Diagnose** sekmesi endpoint'in neden hazır olmadığını açıklar: koşulları, model önbelleğini, zamanlamayı (örneğin yeterli boş GPU olmaması), imaj çekmeyi, çökmeleri ve OOM'ları, model indirmeyi, hazır olma durumunu ve llm-d zamanlayıcısını (endpoint picker çöküyorsa servisin kendi zamanlayıcı yapılandırmasına işaret ederek) kontrol eder; istenirse logları bilinen hatalar için tarar (GPU belleği bitmesi, yetersiz KV cache, gated Hugging Face modelleri, bilinmeyen vLLM argümanları, …). Her bulgu kanıtı ve çözüm önerisiyle gelir. **Ask a model** bulguları, spec'i (env değerleri ve secret'lar maskelenmiş) ve taranan log satırlarını, metni gözden geçirdikten sonra kümede çalışan başka bir modele Kubernetes API proxy'si üzerinden gönderir; hiçbir şey kümeden çıkmaz (Settings'te açılıp kapatılabilir). Token sınırını siz belirlersiniz; modelin düşünmesini kapatabilir (bunu okuyan chat şablonları için `enable_thinking: false`, örneğin Qwen3) ve sınıra takılan, durdurulan ya da hatayla kesilen bir yanıtı devam ettirebilirsiniz. Ek sorularla sohbete devam edilir: her istek tüm sohbeti aynı modele gönderir, **New conversation** baştan başlatır. Agent Router kuruluysa **Agent Router** bölümü endpoint'e istek gönderen AI route'larını listeler; **Publish to Agent Router** model adları için mevcut ya da yeni bir `AIGatewayRoute`'a kural ekler: llm-d zamanlayıcılı endpoint'lere `InferencePool` üzerinden, diğerlerine endpoint'in sahibi olduğu (onunla birlikte silinen) bir Envoy Gateway `Backend` ve `AIServiceBackend` üzerinden ulaşılır; başka namespace'teki route'lar için `ReferenceGrant` önerilir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Deploy wizard**     | Beş adım: model (katalogdan ya da `hf://`, `s3://`, `pvc://`, `oci://`), sunum (llm-d yönlendirmeli LLM servisi veya InferenceService), kaynaklar (GPU bellek tahmini ve GPU envanterine karşı canlı yerleşim kontrolü), ölçekleme ve inceleme. llm-d zamanlayıcısı seçildiğinde sunum adımı, KServe'ün kurduğu llm-d router sürümünü (zamanlayıcı preset'inden okunur) ve zamanlayıcının model sunucusunu nasıl seçeceğini gösterir: KServe'ün varsayılan yapılandırması, en az meşgul sunucu, hassas önek önbelleği yönlendirmesi (vLLM'in ihtiyaç duyduğu KV cache olay argümanlarını ve değişkenlerini de ekler), bir ConfigMap'teki `EndpointPickerConfig` ya da sihirbazda yazılıp sürüme göre denetlenen bir yapılandırma. Şablonlar o sürümün yapılandırma biçiminde yazılır. Zamanlayıcının replika sayısı ve kaynakları da buradan ayarlanır ya da onun yerine mevcut bir `InferencePool` kullanılır. **Flow control** (sunucular doyduğunda istekleri önceliğe göre kuyruğa alma) en az meşgul sunucu ve hassas önek önbelleği yapılandırmalarında açılabilir; yapılandırmaya `featureGates: [flowControl]` olarak, bir isteğin en uzun bekleme süresi (değiştirilmezse 60 saniye; llm-d router 0.9'un kendi sınırı yoktur) ve öncelik sınıfı başına bekleyebilecek istek sayısıyla (her biri 5000) birlikte yazılır. Aynı öncelikteki ekiplere sırayla hizmet verilir (`round-robin-fairness-policy`); ekip, `x-llm-d-inference-fairness-id` istek başlığının değeridir ve bu başlığı taşımayan istekler tek ekip sayılır. İstekler sunucular dolunca beklemeye başlar; doluluk vLLM'in bildirdiği yüke (varsayılan), sunucu başına istek sayısına (Playground'daki eşzamanlılık taraması ölçer) ya da vLLM belirli sayıda isteği çalıştırırken vLLM'de bekleyen isteklere göre belirlenir. Son seçenekte sihirbaz o sayıyı vLLM argümanlarına `--max-num-seqs` olarak yazar ve `utilization-detector`'ı bir bekleyen istek eşiğiyle (değiştirilmezse 1) ayarlar. Otomatik ölçekleme hedefi bu sayılara replika eklenemeyecek kadar yakınsa ölçekleme adımı uyarır. Yeni bir servisle birlikte **öncelik sınıfları** oluşturulabilir: servisin pool'u için Critical (100), Standard (0) ve Batch (-10) `InferenceObjective`'leri; servise ait oldukları için onunla birlikte silinirler. Adım, sınıfı seçen istek başlığını (`x-llm-d-inference-objective`) gösterir ve flow control kapalıysa uyarır. Düzenlemede pool'un objective'lerini listeler ve eksik sınıfları oluşturur. **Give clients a class** her istemci kimliği için bir objective oluşturur; sınıfı istemcinin API anahtarından ya da JWT'sinden gateway yazar ([gateway'in ayarlanması](#istemci-kimliğine-göre-öncelik)). **Count every API key as a team** ise zamanlayıcının ekibi aynı başlıktan almasını sağlar. Flow control açıkken ölçekleme adımı, onun kuyruğa aldığı isteklerin zamanlayıcıda beklediğini ve vLLM kuyruğuna bakan KEDA tetikleyicisinin bunları saymadığını belirtir. Bir `LLMInferenceService` için otomatik ölçekleme, kurulu KServe'ün kabul ettiği yöntemleri sunar (CRD'sinden okunur): replika başına çalışan ve bekleyen istekleri bir hedefe yakın tutan bir KEDA tetikleyicisi (KServe 0.21 ve sonrası) ya da llm-d workload variant autoscaler (KServe 0.20 ve 0.21). Kaynaklar ve ölçekleme adımları namespace'in ResourceQuota'sını da (GPU, CPU, bellek, pod; en az ve otomatik ölçeklemenin en fazla boyutunda) denetler ve Kueue kuyruklarının GPU kotasını gösterir. İnceleme adımı düzenlenebilir YAML gösterir, sunucu tarafı dry run ile doğrular ve dağıtır. |
| **Playground**        | Hazır herhangi bir endpoint veya vLLM pod'u ile Kubernetes service ya da pod proxy üzerinden sohbet. Yanıtlar üretildikçe akar (SSE, yedekli); her mesaj TTFT, token ve token/s gösterir. Ayrıca Markdown ve kod gösterimi, akıl yürütme gösterimi, "Copy as curl" ve iki modelin yan yana karşılaştırılması. **Tool calling**: fonksiyon tanımları (JSON, örnekli) ve tool choice her mesajla gönderilir; modelin yaptığı çağrılar argümanlarıyla gösterilir, girilen sonuçlar modele geri gider. Görsel-dil modelleri için **görsel** (PNG, JPEG, WebP, GIF; en fazla 4, büyükler küçültülür) eklenebilir. **Embed & rerank** pooling modellerini dener: `/v1/embeddings` ile gömülen metinlerin kosinüs benzerliği ve `/v1/rerank` ile bir sorguya göre sıralanan belgeler. Bir endpoint'e **gateway üzerinden** de ulaşılabilir: KServe'ün bir `LLMInferenceService` için yönettiği route (`/<namespace>/<name>` altında) ya da bir Agent Router route'u üzerinden; böylece istekler gateway'in yönlendirmesinden, llm-d zamanlayıcısından ve politikalarından geçer. Gateway'i çalıştıran uygulama gösterilir (GatewayClass'ından: Envoy Gateway, Istio, kgateway, …). Bu Envoy Gateway ise gateway'in ya da route'un `SecurityPolicy`'si de gösterilir (API anahtarı, JWT, …); diğer uygulamaların politikaları okunmaz. Hangi uygulama olursa olsun API anahtarı gibi istek başlıkları eklenebilir; başlıklar yalnızca oturum boyunca tutulur. Bir `LLMInferenceService`'in pool'unda `InferenceObjective`'ler varsa isteklerin öncelik sınıfı olarak biri seçilebilir; bu, llm-d zamanlayıcısının okuduğu başlığı ekler (başlığı istemci kimliğinden yazan bir gateway bunu değiştirir). İstekler yine Kubernetes service proxy'sinden geçtiği için `Authorization` gönderilemez ve hostname ile sınırlı route'lar 404 dönebilir. Playground, Benchmark ve Ask a model bu hedeflerin hepsini sunar. **Benchmark** modu bir endpoint'e ya da sırayla iki endpoint'e belirli sayıda istek gönderir (en fazla 500, aynı anda en fazla 32) ve TTFT ile gecikme yüzdeliklerini, saniye başına token'ı, hataları, bir gecikme dağılımını ve Prometheus varsa sunucuların en yüksek kuyruk ve KV cache kullanımını gösterir; sonuçlar CSV ya da JSON olarak indirilebilir. **Eşzamanlılık taraması** testi 1, 2, 4, … eşzamanlı istekle koşar, TTFT p95 hedefini kaçıran ilk seviyede durur, hedefi karşılayan en yüksek seviyeyi işaretler, replika başına yükü ve beklenen tepe yük için gereken replika sayısını hesaplar ve otomatik ölçekleme YAML'ını önerir (`LLMInferenceService` için vLLM kuyruğuna bağlı bir KEDA tetikleyicisi, `InferenceService` için eşzamanlılık hedefi); Edit formuna bağlantı da verir. `LLMInferenceService` için ikinci bir bağlantı, replika başına yükü flow control'de sunucu başına sınır olarak ayarlar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Inference Gateway** | `InferencePool`'lar (GA `inference.networking.k8s.io`), `InferenceObjective`'ler ve `InferenceModelRewrite`'lar; her havuz için Gateway → HTTPRoute → InferencePool → endpoint picker → model sunucuları diyagramı. Havuzun objective'leri buradan eklenebilir, düzenlenebilir ve silinebilir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Serving Profiles**  | `LLMInferenceServiceConfig` ön ayarları ve kendi profilleriniz: her birinin neyi yapılandırdığı ve hangi servislerin kullandığı. Yeni profiller bir formla oluşturulur.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **vLLM Engines**      | GPU node'larındaki her vLLM model sunucusu, canlı metrikleriyle: çalışan ve bekleyen istekler, KV cache, TTFT, token'lar arası gecikme (inter-token latency), token/s ve prefix cache isabet oranı. Farklı vLLM sürümlerinin metrik adlarını tanır.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **GPU Fleet**         | Node ve GPU modeli başına GPU envanteri: MIG, time-slicing ve MPS, sürücü ve CUDA sürümleri, DRA cihazları, pod ve endpoint başına kullanılan GPU'lar, DCGM kullanımı, bellek, sıcaklık ve güç ile GPU Operator sağlığı.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **GPU Efficiency**    | Her endpoint'in (ve endpoint dışındaki GPU pod'larının) tuttuğu GPU'ların son 1 saat, 24 saat ya da 7 günde ne kadar kullanıldığını gösterir: DCGM'den GPU kullanımı, vLLM'den istek ve üretilen token sayısı, GPU saati başına token. Ayarlanabilir bir kullanım eşiğinin altındaki endpoint'ler boşta (istek yok) ya da az kullanılıyor olarak işaretlenir; boştakiler sayfadan durdurulabilir ve Command Center son saatin boştaki GPU'larını gösterir. Prometheus gerektirir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Model Storage**     | Yerel model önbelleği node grupları (kapasite), node başına indirme durumu ve `ClusterStorageContainer`'lar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Settings**          | Prometheus uç noktası, varsayılan namespace, yenileme aralığı ve özellik anahtarları.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Her YAML editörü, form ve sihirbazda kümedeki CRD şemasından üretilen **dokümantasyon** bulunur, böylece
her zaman kurulu sürümle eşleşir: iç içe alanlarda gezinme, tüm seviyelerde arama, tipler, zorunlu
alanlar, izin verilen değerler, varsayılanlar, limitler ve CEL doğrulama kuralları. Düzenlenen
nesnede dolu alanlar işaretlenir ve her türün upstream dokümantasyonuna bağlantılı kısa bir tanıtımı vardır.

Inference Hub ayrıca yerel Headlamp sayfalarına bölümler ekler: Node sayfalarında bir **GPU** bölümü
ve Pod sayfalarında canlı engine metrikleriyle bir **AI iş yükü** bölümü.

### Ekran görüntüleri

**Command Center**

![Command Center](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/command-center.jpg)

**Model Catalog**

![Model Catalog](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/model-catalog.jpg)

**Deploy wizard**

![Deploy wizard](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/deploy-wizard.jpg)

**Playground**

![Playground](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/inference-hub/docs/screenshots/playground.jpg)

### Gereksinimler

- Headlamp **0.45.0** veya üstü.
- Bileşenlerin hepsi isteğe bağlıdır; eksik bileşenlerin sayfaları neyin eksik olduğunu ve nasıl kurulacağını açıklar.
- İsteğe bağlı: DCGM exporter ve vLLM pod'larını toplayan Prometheus (veya Thanos, Mimir, VictoriaMetrics). Prometheus yoksa vLLM metrikleri pod proxy üzerinden okunur (en fazla 25 engine).
- Gerekli yetkiler [Yetkiler](#yetkiler) bölümünde.

### Kurulum

#### Headlamp eklenti kataloğundan (Artifact Hub)

Eklenti [Artifact Hub](https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/inference-hub) üzerinde yayınlanır. Headlamp masaüstü uygulamasında eklenti
kataloğunu açın, **Inference Hub** araması yapın ve eklentiyi kurun. Katalog varsayılan olarak yalnızca resmî (official) eklentileri gösterir; bu eklentiyi görmek için
katalogdaki **Only Official** anahtarını (ya da ayarlarındaki **Display only Official Plugins** seçeneğini) kapatın.

#### Elle kurulum

[GitHub Releases](https://github.com/batuhancikrikci/headlamp-plugins/releases) sayfasından `inference-hub-<sürüm>.tar.gz` dosyasını indirin, SHA-256
sağlama toplamını (checksum) `.sha256` dosyasıyla doğrulayın ve Headlamp eklenti dizinine açın:

| Platform | Eklenti dizini                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------- |
| Linux    | `~/.config/Headlamp/plugins/` (varsa `~/.local/share/Headlamp/plugins/`)                            |
| macOS    | `~/Library/Application Support/Headlamp/plugins/` (yoksa `~/Library/Preferences/Headlamp/plugins/`) |
| Windows  | `%APPDATA%\Headlamp\Config\plugins\` (varsa `%LOCALAPPDATA%\Headlamp\Data\plugins\`)                |

```bash
tar -xzf inference-hub-*.tar.gz -C ~/.config/Headlamp/plugins/
```

Dizinde `inference-hub/main.js` ve `inference-hub/package.json` bulunmalıdır. Ardından Headlamp'i yeniden
yükleyin (Ctrl+Shift+R / Cmd+Shift+R).

Paketin bu depodaki sürüm iş akışıyla derlendiğini, derleme kaynağı kanıtını
[GitHub CLI](https://cli.github.com) ile denetleyerek doğrulayabilirsiniz:
`gh attestation verify inference-hub-<sürüm>.tar.gz --repo batuhancikrikci/headlamp-plugins`.

#### Kaynaktan kurulum

```bash
npm ci
npm run deploy        # ikonlar, tip denetimi, lint, testler, derleme, kurulum
```

`npm run deploy` eklentiyi Headlamp masaüstü uygulamasının eklenti dizinine, `headlamp-plugin start`
ile aynı kuralla bulduğu dizine kurar. Başka bir dizin için `HEADLAMP_PLUGINS_DIR` ayarlayın;
denetimleri atlamak için `npm run deploy:fast` kullanın. Önceki sürüm atomik olarak değiştirilir ve
betik, Headlamp'in onun yerine yükleyebileceği başka kopyalar hakkında uyarır.

#### Küme içi Headlamp

Headlamp Helm chart'ının eklenti yöneticisiyle eklenti Artifact Hub'dan kurulabilir:

```yaml
pluginsManager:
  enabled: true
  configContent: |
    plugins:
      - name: inference-hub
        source: https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/inference-hub
```

`version` alanı yazılmazsa en son sürüm kurulur; bir sürümü sabitlemek için `source` altına
`version: <x.y.z>` ekleyin.

Ya da `npm run package` ile üretilen tarball'ı Headlamp sunucusuna `-plugins-dir` ile verilen dizine
(resmî imajda `/headlamp/plugins`) bir init container ile veya özel bir imajla açın:

```dockerfile
FROM node:20-alpine AS build
WORKDIR /plugin
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && cp package.json dist/

FROM ghcr.io/headlamp-k8s/headlamp:v0.45.0
COPY --from=build /plugin/dist /headlamp/plugins/inference-hub
```

### Yetkiler

Inference Hub yalnızca Kubernetes kullanıcınızın görebildiklerini gösterir. Yapamayacağınız
eylemleri devre dışı bırakır ve nedenini açıklar (`SelfSubjectAccessReview` ile denetlenir).

| Özellik                           | Gerekenler                                                                                                                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sayfalar                          | Gösterilen kaynaklarda `get/list`; GPU Fleet, vLLM Engines ve Command Center için `nodes`, `pods` ve `events`                                                                                                                                                |
| Dağıtma, düzenleme, silme         | Kaynakta `create/update/patch/delete`                                                                                                                                                                                                                        |
| Playground                        | `services/proxy` (endpoint'ler) veya `pods/proxy` (vLLM pod'ları) üzerinde `create`                                                                                                                                                                          |
| Gateway üzerinden Playground      | `services` (tüm namespace'ler), `httproutes`, `aigatewayroutes`, `aiservicebackends`, `gateways` ve `gatewayclasses` üzerinde, Envoy Gateway ile `securitypolicies` üzerinde de `list`; gateway servisinin namespace'inde `services/proxy` üzerinde `create` |
| Publish to Agent Router           | `aigatewayroutes` üzerinde `create/update`; gerektiğinde `aiservicebackends`, `backends` (`gateway.envoyproxy.io`) ve `referencegrants` üzerinde `create`                                                                                                    |
| Namespace kota kontrolü           | namespace'te `resourcequotas` ve `limitranges` üzerinde `list`; Kueue için `localqueues` ve `clusterqueues` (`kueue.x-k8s.io`)                                                                                                                               |
| Prometheus olmadan pod metrikleri | `pods/proxy` üzerinde `get`                                                                                                                                                                                                                                  |
| Küme üzerinden Prometheus         | Prometheus namespace'inde `services/proxy` üzerinde `get`                                                                                                                                                                                                    |
| Belge görünümleri                 | `customresourcedefinitions` (`apiextensions.k8s.io`) üzerinde `get`                                                                                                                                                                                          |

### Yapılandırma

Headlamp'te **Settings → Plugins → inference-hub** altında: Prometheus uç noktası (Thanos varsa onu tercih eden otomatik keşif, bir service veya bir URL), varsayılan namespace, yenileme aralığı ve özellik anahtarları. Katalog kayıtlarının görünen adı, açıklaması, lisansı ve etiketleri `inference-hub.batuhancikrikci.github.io/*` annotation'larından okunur.

### İstemci kimliğine göre öncelik

Bir istek öncelik sınıfını bir başlıkla seçer ve bu başlığı her istemci gönderebilir. Sınıf bir sözleşmeye
ya da ücrete bağlıysa gateway'in bu başlığı gelen isteklerden silmesi ve istemcinin kimliğine göre kendisinin
yazması gerekir. Inference Hub `InferenceObjective`'leri oluşturur; **gateway politikalarını oluşturmaz ve
değiştirmez**. Aşağıdaki örnekler Envoy Gateway içindir.

1. Deploy sihirbazında ya da düzenleme formunda **Give clients a class** ile istemci kimliklerini Critical,
   Standard ve Batch altına yazın. Her istemci için onun adıyla bir `InferenceObjective` oluşturulur. Bir ekibin
   işleri farklı sınıflarda olabilsin diye her ekip ve iş için ayrı bir istemci kullanın.
2. Gateway, istemci kimliğini `x-llm-d-inference-objective` başlığına yazsın. API anahtarlarıyla:

   ```yaml
   # Her ekip ve iş için bir anahtar. Anahtar adı istemci kimliğidir ve InferenceObjective'in adıdır.
   apiVersion: v1
   kind: Secret
   metadata:
     name: model-clients
     namespace: ai
   stringData:
     team-a-live: <api key>
     team-a-nightly: <api key>
   ---
   apiVersion: gateway.envoyproxy.io/v1alpha1
   kind: SecurityPolicy
   metadata:
     name: model-clients
     namespace: ai
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: HTTPRoute
         name: qwen3-kserve-route # <servis>-kserve-route, KServe oluşturur
     apiKeyAuth:
       credentialRefs:
         - name: model-clients
       extractFrom:
         - headers: [x-api-key]
       forwardClientIDHeader: x-llm-d-inference-objective
       sanitize: true # anahtar model sunucusuna iletilmez
   ```

   JWT ile istemci kimliği bir claim'den, ekip de istenirse ikinci bir claim'den gelir:

   ```yaml
   spec:
     jwt:
       providers:
         - name: corporate
           issuer: https://sso.example.com
           remoteJWKS:
             uri: https://sso.example.com/jwks
           claimToHeaders:
             - claim: azp # istemci kimliği
               header: x-llm-d-inference-objective
             - claim: team
               header: x-llm-d-inference-fairness-id
   ```

3. İstemcilerin kendi gönderdiği başlıkları kimlik doğrulamadan önce silin. Bu, Gateway'in bütün route'ları
   için geçerlidir:

   ```yaml
   apiVersion: gateway.envoyproxy.io/v1alpha1
   kind: ClientTrafficPolicy
   metadata:
     name: strip-inference-headers
     namespace: gateway-system # Gateway'in namespace'i
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: inference-gateway
     headers:
       earlyRequestHeaders:
         remove:
           - x-llm-d-inference-objective
           - x-gateway-inference-objective
           - x-llm-d-inference-fairness-id
           - x-gateway-inference-fairness-id
           - x-llm-d-inference-ttl
   ```

4. Deneyin: Batch sınıfındaki bir anahtarla, `x-llm-d-inference-objective` başlığına Critical bir istemcinin
   adını yazarak istek gönderin ve isteğin yine Batch olarak işlendiğini kontrol edin.

Bilinmesi gerekenler:

- **Aynı öncelikteki ekiplere** `x-llm-d-inference-fairness-id` başlığına göre sırayla hizmet verilir. API
  anahtarı politikası tek bir başlık yazar; bu yüzden flow control altındaki **Count every API key as a team**
  anahtarını açın: zamanlayıcı ekibi objective başlığından alır (`agent-identity` eklentisi). Ekibi bir JWT
  claim'i belirtiyorsa kapalı bırakın.
- llm-d router 0.10'dan (KServe 0.21) itibaren `agent-identity` deneyseldir ve zamanlayıcı onunla ancak
  `--allow-experimental-plugins` argümanı verilirse başlar. Eklenti bu argümanı ekler. Router 0.9 (KServe 0.20)
  argümanı tanımaz; bu yüzden **KServe'ü 0.20'den yükselttikten sonra düzenleme formunu bir kez açıp kaydedin**.
  O zamana kadar yeni zamanlayıcı başlamaz ve endpoint sayfası bunu bildirir.
- Objective'ler servisin namespace'inde adlarıyla bulunur. KServe 0.21'e kadar (`llm-d.ai/v1alpha2`) bir
  objective tek pool için geçerlidir; yani bir istemcinin namespace başına tek modelde sınıfı olabilir. 0.22'den
  itibaren (`llm-d.ai/v1`) birden çok pool yazılabilir.
- Objective'i olmayan ya da adı yanlış yazılmış bir istemci reddedilmez, 0 önceliğiyle çalışır.

### Flow control metrikleri

Flow control açıkken endpoint sayfası sunucuların ne kadar dolu olduğunu ve her öncelik sınıfı için şu an
bekleyen istekleri, son bir saatin isteklerini, bekleme süresini ve reddedilenleri gösterir. Sayılar
zamanlayıcının `llm_d_epp_flow_control_*` metriklerinden gelir; bu yüzden Prometheus'un onu taraması gerekir.
KServe bunu kurmaz. Bir namespace'teki zamanlayıcılar için bir `ServiceMonitor`:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: llm-d-scheduler
  namespace: ai
  labels:
    release: prometheus # Prometheus'unuzun seçtiği etiket
spec:
  selector:
    matchLabels:
      app.kubernetes.io/component: llminferenceservice-router-scheduler
  endpoints:
    - port: metrics
      bearerTokenFile: /var/run/secrets/kubernetes.io/serviceaccount/token
```

Zamanlayıcı yalnızca `/metrics` okuma yetkisi olan istemcilere yanıt verir: Prometheus'un servis hesabında
`nonResourceURLs: ["/metrics"]` ve `get` içeren bir ClusterRole olmalıdır; kube-prometheus-stack bunu verir.

Sayıların tek başına söylemediği iki şey:

- **Yanlış sınıf adı hata vermez.** Zamanlayıcı isteği 0 önceliğiyle işler ve metriklerinde adı göstermez.
  Pool'da başka sınıflar varken bütün istekler 0 önceliğiyle çalıştıysa sayfa uyarır. Adı bulmak için
  zamanlayıcıyı `--v=3` ile başlatın ve logunda "No associated InferenceObjective found" satırını arayın.
- **Gateway zamanlayıcıya ulaşamazsa** istekler yine sunuculara gider, ama kuyruk ve öncelik olmadan: KServe
  `InferencePool`'u `failureMode: FailOpen` ile oluşturur.

### Uyumluluk

Inference Hub her kaynağın API grubunu ve sürümünü çalışma zamanında bulur, bu yüzden hiçbir sürüm sabit
kodlanmamıştır. Şu sürümlerle geliştirildi:

| Bileşen                         | Sürüm                                  | Kullanılan API'ler                                                                                                                                            |
| ------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headlamp                        | 0.45 (`@kinvolk/headlamp-plugin` 0.14) |                                                                                                                                                               |
| KServe                          | 0.20 (0.21 RC)                         | `InferenceService`, `LLMInferenceService`, `LLMInferenceServiceConfig`, `LocalModelCache`, `LocalModelNode`, `LocalModelNodeGroup`, `ClusterStorageContainer` |
| Gateway API Inference Extension | 1.6                                    | `InferencePool` (`inference.networking.k8s.io`; KServe'ün oluşturduğu deneysel kopyalar gösterilmez)                                                          |
| llm-d                           | 0.9                                    | `InferenceObjective`, `InferenceModelRewrite` (`llm-d.ai` and `inference.networking.x-k8s.io`)                                                                |
| Gateway API                     | 1.5                                    | `Gateway`, `HTTPRoute`, `ReferenceGrant`                                                                                                                      |
| Agent Router / Envoy AI Gateway | API v1.1.0                             | `AIGatewayRoute`, `AIServiceBackend`, Envoy Gateway `Backend`                                                                                                 |
| NVIDIA DRA driver               | 0.5                                    | `ResourceSlice` olarak yayınlanan GPU'lar (driver `gpu.nvidia.com`)                                                                                           |
| NVIDIA GPU Operator             | 26.x                                   | `ClusterPolicy`, `NVIDIADriver`, GPU Feature Discovery etiketleri, DCGM exporter                                                                              |
| Kueue                           | 0.20 (`v1beta2`; `v1beta1` de okunur)  | `LocalQueue`, `ClusterQueue`                                                                                                                                  |
| vLLM                            | 0.30 (eski V0 metrik adları da okunur) | Prometheus metrikleri                                                                                                                                         |

Tüm bileşenler isteğe bağlıdır. Eksik bileşenlerin sayfaları neyin eksik olduğunu ve nasıl kurulacağını açıklar.

### Kurallar

- **Katalog kayıtları** `LocalModelCache` nesneleridir. Görünen bilgiler annotation'lardadır:
  - `inference-hub.batuhancikrikci.github.io/display-name`
  - `inference-hub.batuhancikrikci.github.io/description`
  - `inference-hub.batuhancikrikci.github.io/license`
  - `inference-hub.batuhancikrikci.github.io/tags` (virgülle ayrılmış)
- **Model önbelleği yalnızca URI bire bir eşleştiğinde devreye girer.** KServe önbellekteki modeli ancak
  endpoint'in model URI'si kaydın `sourceModelUri` değeriyle aynıysa kullanır. Deploy wizard bu
  değeri olduğu gibi kopyalar.
- **Inference Hub'ın oluşturduğu nesneler** `app.kubernetes.io/managed-by: inference-hub` etiketini
  taşır. Sunum profili açıklamaları `inference-hub.batuhancikrikci.github.io/description` kullanır.
- **Erişimi kısıtlı Hugging Face modelleri ve S3 kimlik bilgileri:** `HF_TOKEN` (veya S3
  anahtarları) içeren bir secret'ı bir servis hesabına bağlayın ve sihirbazda o hesabı seçin; KServe
  bunu model indirmeye aktarır.

### Sorun giderme

- **Playground arayüzünde "stream buffered" uyarısı görüntülenmesi.** Headlamp ile model arasındaki bir proxy yanıtı tek parça
  hâlinde iletmiştir. Sohbet yine çalışır; yalnızca canlı token akışı kaybolur.
- **Playground bir HTTPS endpoint'ine bağlanamıyor.** KServe genel TLS ayarı açıkken model sunucusunda
  TLS'i etkinleştirir. Service portunun adı `https` ise Playground `https:` proxy şemasını otomatik
  kullanır.
- **GPU metrikleri yok.** GPU Operator'da DCGM exporter'ın ServiceMonitor'ünü etkinleştirin ve
  Prometheus'u Settings altında yapılandırın.

### Geliştirme

Node.js **20.11+** ve npm **10+** gerekir. Eklenti dizininde:

```bash
npm ci
npm start             # her değişiklikte derler ve sonucu yerel Headlamp'e kopyalar
```

| Komut                               | Ne yapar                                             |
| ----------------------------------- | ---------------------------------------------------- |
| `npm start`                         | İzleme modu; her derleme yerel Headlamp'e kopyalanır |
| `npm run build`                     | `dist/` altında üretim paketi                        |
| `npm run check`                     | Biçim denetimi, tip denetimi, lint ve birim testleri |
| `npm run tsc`                       | Tip denetimi (strict)                                |
| `npm run lint` / `npm run lint-fix` | ESLint, sıfır uyarı                                  |
| `npm run format`                    | Prettier                                             |
| `npm test`                          | Vitest birim testleri                                |
| `npm run storybook`                 | Bileşen hikâyeleri                                   |
| `npm run package`                   | Dağıtım için `inference-hub-<sürüm>.tar.gz`          |
| `npm run deploy` / `deploy:fast`    | Derleyip yerel Headlamp masaüstüne kurar             |

İkonlar pakete gömülüdür, eklenti internet erişimi olmadan çalışır: `npm run icons`, `src/` içinde
kullanılan her `mdi:` ve `simple-icons:` kimliğini `src/icons/bundle.json` dosyasına toplar
(`start`, `build`, `package` ve `storybook` komutları öncelikli olarak bu adımı çalıştırır).

`src/common/` bu depodaki tüm eklentilerde ortak olan yapı taşlarını içerir (durum ekranları, hata
yakalama, CRD dokümantasyonu, form alanları, editör ve sihirbazlar). Kopyalar her eklentide tamamen
aynıdır; `src/plugin.ts` bu eklentiyi onlara tanıtır.

#### Dosya yapısı

```text
src/
  index.tsx                 Kayıtlar (kenar çubuğu, rotalar, yerel sayfa bölümleri, ayarlar)
  plugin.ts                 Eklentinin kimliği (src/common tarafından kullanılır)
  common/                   Ortak yapı taşları, bu depodaki tüm eklentilerde tamamen aynı
  icons/                    Ürün ikonu, üretilen ikon paketi
  api/                      Keşif, polling store, mutasyonlar, RBAC, Prometheus, DCGM, OpenAI istemcisi
  resources/                API tanımları ve saf modeller (endpoint, pod, GPU, engine, katalog, yönlendirme)
  hooks/                    API katmanı üzerinde React hook'ları
  components/               Ortak arayüz (YAML editörleri, rozetler, grafikler, detay panelleri, tür tanıtımları)
  pages/                    Ürün sayfaları
  wizards/                  Deploy wizard, sunum profili ve katalog formları
  integrations/             Yerel Headlamp sayfalarındaki bölümler
  utils/                    Ayrıştırma ve hesaplamalar (model bilgisi, miktarlar, sağlık, metrikler, Markdown, GPU uyumu)
scripts/
  build-icons.mjs           Çevrimdışı ikon paketi (src/icons/bundle.json)
  deploy.mjs                Derler ve yerel Headlamp masaüstüne kurar
```

### Lisans

[Apache License 2.0](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/inference-hub/LICENSE) ile lisanslanmıştır. Üçüncü taraf bileşenler ve marka bildirimleri [NOTICE](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/inference-hub/NOTICE) dosyasındadır.

Bu bağımsız bir projedir; Headlamp projesiyle ya da birlikte çalıştığı projelerle bağlantılı değildir ve onlar tarafından onaylanmamıştır. Kubernetes, Headlamp, KServe, llm-d, vLLM, NVIDIA, Hugging Face ile model sağlayıcılarının adları ve logoları ilgili sahiplerinin ticari markalarıdır; yalnızca eklentinin birlikte çalıştığı yazılımı tanımlamak için kullanılır.

### Katkıda bulunma

Hata bildirimleri ve öneriler için [issue](https://github.com/batuhancikrikci/headlamp-plugins/issues) açın. Katkı kuralları [CONTRIBUTING.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/CONTRIBUTING.md), güvenlik bildirimleri [SECURITY.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/SECURITY.md) içindedir.
