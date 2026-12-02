# Headlamp Plus — Headlamp plugin

[English](#english) | [Türkçe](#turkce)

---

## English

An out-of-tree [Headlamp](https://headlamp.dev) plugin that keeps Headlamp's original look while
adding a few refinements and restrictions. It does not modify Headlamp itself and works the same
in the web (in-cluster) and desktop (Electron) versions.

Target: **Headlamp 0.45.0**, `@kinvolk/headlamp-plugin` **0.14.x**.

### Features

| Feature                                                                  | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Headlamp Plus Light / Dark** themes                                    | Headlamp's stock light and dark palettes, registered with `registerAppTheme` (`src/themes.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Only these two themes                                                    | Other theme cards are hidden in Settings; any other active theme is switched back through Headlamp's store. On first run the theme follows the OS colour scheme (`src/themeLock.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| English-only UI                                                          | The language is pinned to English (query string, cookie and stored preference) and the language selector is hidden (`src/language.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Cluster overview                                                         | A card-based dashboard replaces the cluster home: health, what needs attention, capacity and usage, the usage trend, nodes and workloads. Headlamp's events table is kept (`src/overview/`)                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Workloads overview                                                       | The same dashboard layout for the Workloads page; Headlamp's workloads table is kept and the dashboard follows its namespace filter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Namespace overview                                                       | A dashboard at the top of each namespace page: pods, workloads, jobs and volume claims, what needs attention (also unbound claims and quotas at 90 %), quota use or requests against usage, the busiest pods and the usage trend. Headlamp's own sections stay below it                                                                                                                                                                                                                                                                                                                                                                           |
| Usage trend                                                              | CPU and memory used over the last hour, 6 hours, day or week, for the cluster (against the allocatable capacity) and for a namespace (against its quota), from Prometheus. The service is found automatically or entered by hand                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Same-tab OIDC sign-in (web only)                                         | "Sign In" goes to the identity provider in the same tab instead of a popup and returns to the page the user wanted (`src/oidcRedirect.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Style refinements                                                        | Neutral scrollbars, selection colour and keyboard focus ring from the active theme, native controls following light/dark, "Custom Resources" kept last in the sidebar. A more modern look in the theme's own colours: hairline borders on cards, tables and the app bar, 8px corners for buttons and fields and 12px for cards and dialogs, equal-width digits, the selected sidebar item as an inset pill, a light table row hover, outlined buttons with a neutral border, and soft status chips whose text is the theme's status colour, darkened or lightened only as far as needed to read at 4.5:1 (`src/styles.ts`, `src/statusColors.ts`) |
| Pods table column                                                        | The reason and exit code of the last container restart, added to Headlamp's Pods table (`src/plus/PodColumns.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Readiness section                                                        | On Pod, Deployment, StatefulSet and DaemonSet pages: ready, or why not — not scheduled, init container or image pull errors, configuration errors, crash loops with the last exit, containers stuck in creation (with mount events), failing readiness probes, out-of-memory restarts, evictions; workloads also show failed pod creation and stalled rollouts, with equal pod findings merged (`src/plus/ReadinessSection.tsx`)                                                                                                                                                                                                                  |
| Deployment revisions                                                     | At the end of the Deployment page: the revisions it rolled out (its ReplicaSets) with age, ready pods, images and change cause, and a line diff of the pod templates of any two (`src/plus/RevisionsSection.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Protected namespaces                                                     | On a details page, Delete asks for the object's name when it is in a protected namespace (kube-system, kube-public, kube-node-lease, or a namespace labelled `headlamp-plus/protected=true`) or is such a namespace; elsewhere Headlamp's own Delete is kept (`src/plus/SafeDeleteButton.tsx`). Bulk delete in the lists is not covered: plugins cannot reach it                                                                                                                                                                                                                                                                                  |
| Copy menu                                                                | On every details page: copy `kubectl get -o yaml`, `kubectl describe` (and `kubectl logs` for pods) for the object, or its YAML without status and server-set fields (`src/plus/CopyMenu.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Cluster health chip                                                      | In the app bar while a cluster is open: its errors and warnings, counted with the rules of the cluster overview and read once a minute (nodes, pods, deployments, stateful and daemon sets); a click opens the cluster overview (`src/plus/HealthChip.tsx`)                                                                                                                                                                                                                                                                                                                                                                                       |
| Warnings panel                                                           | A thin bar at the bottom while a cluster is open: the number of Warning events of the last 15 minutes (read every 15 seconds); opened, it lists them newest first with the object, reason, message and count. Open or closed is remembered in the browser (`src/plus/WarningsPanel.tsx`)                                                                                                                                                                                                                                                                                                                                                          |
| Headlamp Plus menu                                                       | One sidebar group, "Headlamp Plus", holds every page of the plugin (`src/plus/pages.tsx`); the group uses the plugin mark of the Artifact Hub logo in the single colour of the other sidebar icons                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Events explorer                                                          | Headlamp Plus › Events: the events of the whole cluster over 15 minutes to 24 hours, filtered by type, namespace and text, with counts, a timeline, the most frequent reasons and the objects with the most warnings (`src/plus/EventsPage.tsx`). Kubernetes keeps events for about an hour by default                                                                                                                                                                                                                                                                                                                                            |
| Image inventory                                                          | Headlamp Plus › Images: the container images of the running and pending pods with their registry, pods, namespaces and pull policy; flags images that pull latest (or have no tag) and tags that run as several digests; filters by text, namespace and flags (`src/plus/ImagesPage.tsx`)                                                                                                                                                                                                                                                                                                                                                         |
| Quotas and limits                                                        | Headlamp Plus › Quotas and limits: the use of every ResourceQuota of the cluster (fullest first, warning at 75 % and 90 %), the defaults, min and max of every LimitRange, and the namespaces that run pods without a quota (`src/plus/QuotasPage.tsx`)                                                                                                                                                                                                                                                                                                                                                                                           |
| Recent changes                                                           | Headlamp Plus › Recent changes: the objects changed in the last hour, day or week, newest first, with the field manager that changed them (kubectl, Helm, Argo CD, a controller…) and whether they were created; status updates do not count, controller changes can be hidden, Secrets are not read (`src/plus/ChangesPage.tsx`)                                                                                                                                                                                                                                                                                                                 |
| Node overview                                                            | At the top of each node page: CPU, memory and pod slots requested against allocatable, usage, limits over allocatable, conditions and failing pods on the node, taints, the heaviest pods and the node's usage trend (`src/plus/NodeOverview.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                |
| Storage, Network, Security, Jobs, Upgrade readiness, Resource efficiency | Headlamp Plus pages: claims, volumes and storage classes with the fullest volumes; services, endpoints, ingresses and NetworkPolicy coverage; pod isolation findings, Pod Security levels and cluster-admin bindings; cron jobs with missed runs and failing streaks; kubelet skew, blocking PodDisruptionBudgets and deprecated APIs; requested against used CPU and memory per workload, now or over a day. Every page has a namespace picker; with a namespace chosen, the storage class count, kubelet versions and deprecated APIs stay cluster-wide, and cluster-admin lists only its service accounts (`src/plus/*Dashboard.tsx`)          |

The plugin can be disabled or removed from Settings > Plugins like any other plugin; Headlamp then
returns to its stock themes and language selector.

### Screenshots

**Cluster overview**

![Cluster overview](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/headlamp-plus/docs/screenshots/cluster-overview.jpg)

**Workloads overview**

![Workloads overview](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/headlamp-plus/docs/screenshots/workloads-overview.jpg)

### Requirements

- Headlamp **0.45.0** (`@kinvolk/headlamp-plugin` 0.14). The selectors rely on this version's DOM structure; check them after upgrading Headlamp.
- Do not install it together with another plugin that registers themes; two theme locks would fight over the active theme.
- Optional: metrics-server for CPU and memory usage, and Prometheus (or Thanos, Mimir, VictoriaMetrics) scraping the kubelet's cAdvisor metrics for the usage trend. Prometheus is reached through the Kubernetes service proxy (`list` on `services`, `get` on `services/proxy` in its namespace); pod usage needs `list` on `pods.metrics.k8s.io`.

### Installation

#### From the Headlamp plugin catalog (Artifact Hub)

The plugin is published on [Artifact Hub](https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/headlamp-plus). In the Headlamp desktop app, open the plugin
catalog, search for **Headlamp Plus** and install it. The catalog shows only official plugins by default; turn off the **Only Official** switch in the
catalog (or **Display only Official Plugins** in its settings) to see this plugin.

#### Manual installation

Download `headlamp-plus-<version>.tar.gz` from [GitHub Releases](https://github.com/batuhancikrikci/headlamp-plugins/releases), compare its SHA-256
checksum with the `.sha256` file and extract it into the Headlamp plugins directory:

| Platform | Plugins directory                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------- |
| Linux    | `~/.config/Headlamp/plugins/` (or `~/.local/share/Headlamp/plugins/` when it exists)                    |
| macOS    | `~/Library/Application Support/Headlamp/plugins/` (otherwise `~/Library/Preferences/Headlamp/plugins/`) |
| Windows  | `%APPDATA%\Headlamp\Config\plugins\` (or `%LOCALAPPDATA%\Headlamp\Data\plugins\` when it exists)        |

```bash
tar -xzf headlamp-plus-*.tar.gz -C ~/.config/Headlamp/plugins/
```

The directory must contain `headlamp-plus/main.js` and `headlamp-plus/package.json`. Reload Headlamp afterwards
(Ctrl+Shift+R / Cmd+Shift+R).

To confirm that the tarball was built from this repository by its release workflow, verify its
build provenance with the [GitHub CLI](https://cli.github.com):
`gh attestation verify headlamp-plus-<version>.tar.gz --repo batuhancikrikci/headlamp-plugins`.

#### From source

```bash
npm ci
npm run deploy        # icons, type-check, lint, tests, build, install
```

`npm run deploy` installs the plugin into the plugins directory of the Headlamp desktop app, found
the same way `headlamp-plugin start` finds it. Set `HEADLAMP_PLUGINS_DIR` to install somewhere
else, and use `npm run deploy:fast` to skip the checks. The previous version is replaced atomically,
and the script warns about other copies of the plugin that Headlamp might load instead.

Because Headlamp Plus registers themes, `npm run deploy` also warns about other installed plugins that register themes (two theme locks would fight over the active theme); `npm run deploy -- --strict` fails instead.

#### In-cluster Headlamp

The plugin manager of the Headlamp Helm chart can install the plugin from Artifact Hub:

```yaml
pluginsManager:
  enabled: true
  configContent: |
    plugins:
      - name: headlamp-plus
        source: https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/headlamp-plus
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
COPY --from=build /plugin/dist /headlamp/plugins/headlamp-plus
```

### Configuration

The product name and theme names come from `PRODUCT_NAME` in `src/config.ts`. Rebuild the plugin after changing it.

### Compatibility

| Component              | Version                                   |
| ---------------------- | ----------------------------------------- |
| Headlamp               | 0.45.0 (`@kinvolk/headlamp-plugin` 0.14)  |
| Browser (CSS `:has()`) | Chromium 105+, Firefox 121+, Safari 15.4+ |

API versions are discovered at runtime; the table lists the versions used during development and testing.

### Notes and limitations

- **Electron main process:** the window title, application menu, tray and window icon are created
  by Electron's main process; plugins cannot change them.
- **Language lock:** Headlamp's i18next instance is not exposed to plugins, so the language is
  pinned where its detector reads it and the page reloads once when needed.
- **First start:** before plugins load, Headlamp may briefly paint its own theme. The theme choice is
  stored, so later starts open with the Headlamp Plus theme directly.
- **Selectors:** the language selector, theme cards and sidebar ordering rely on Headlamp 0.45 /
  plugin lib 0.14 DOM structure and CSS `:has()` (Chromium 105+, Firefox 121+, Safari 15.4+); check
  them after upgrading Headlamp.
- **OIDC redirect:** relies on Headlamp opening the login popup with `window.open` and returning to
  `/auth?cluster=…`; test it in-cluster after upgrading Headlamp.
- **Dashboards:** registered on Headlamp's `/` and `/workloads` routes so they replace the stock
  pages (plugin routes match first). Charts added with `registerOverviewChartsProcessor` are not shown.
  The namespace dashboard is added to Headlamp's namespace page as a details section.
- **Headlamp Plus pages and actions:** the pages under "Headlamp Plus", the node overview, the warnings panel,
  the health chip and the readiness section read their lists through the API proxy with the
  user's permissions (the health chip and the pages every 15 to 60 seconds, not watched). Lists
  the user may not read are reported on the page. Pod usage needs the metrics API.
- **Prometheus metrics of the dashboards:** volume fill from `kubelet_volume_stats_used_bytes` /
  `kubelet_volume_stats_capacity_bytes`; deprecated APIs from `apiserver_requested_deprecated_apis`
  (reset when an API server restarts); the 24 hour efficiency view from the cAdvisor metrics.
  The node's usage trend filters on the `node` label, which the Prometheus operator sets on the
  kubelet targets.
- **Missed cron job runs:** schedules are evaluated in UTC (the time zone of
  kube-controller-manager on most clusters); cron jobs with another `timeZone` are not checked.
- **Security dashboard:** "runs as root" is reported only when the spec sets UID 0; an image that
  runs as root without saying so in the spec is not detected. CNI specific policies (for example
  Cilium's or Calico's own kinds) are not counted in the network policy coverage.
- **Limits of the plugin API (Headlamp 0.45):** only the Pods table has an id plugins can add
  columns to; bulk delete in the lists cannot be changed, so the protected-namespace check only
  covers the Delete action of the details pages.
- **Usage trend:** container usage from cAdvisor (`container_cpu_usage_seconds_total`,
  `container_memory_working_set_bytes`). The allocatable capacity line uses today's nodes, so it
  does not show past changes of the node pool.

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
| `npm run package`                   | `headlamp-plus-<version>.tar.gz` for distribution         |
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
  index.tsx                 Registrations and start-up
  plugin.ts                 Identity of the plugin, used by src/common
  common/                   Shared building blocks, identical in every plugin of this repository
  icons/                    Generated icon bundle
  config.ts                 Product name, theme names, locked language
  themes.ts                 Headlamp Plus Light / Dark (Headlamp's stock palettes)
  themeLock.tsx             Theme lock: store guard, hidden theme cards, first-run theme
  language.ts               English-only language lock
  styles.ts                 Global CSS refinements and hiding rules
  oidcRedirect.ts           Web: OIDC sign-in in the same tab
  overview/                 Cluster, Workloads and namespace dashboards, usage trend
  plus/                     Headlamp Plus pages, columns, sections, actions and panels
scripts/
  build-icons.mjs           Offline icon bundle (src/icons/bundle.json)
  deploy.mjs                Build and install into the local Headlamp desktop app
```

### License

Licensed under the [Apache License 2.0](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/headlamp-plus/LICENSE). Third-party components and trademark notices are listed in [NOTICE](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/headlamp-plus/NOTICE).

This is an independent project; it is not affiliated with or endorsed by the Headlamp project or the projects it works with. Kubernetes and Headlamp are trademarks of their respective owners and are used only to identify the software this plugin works with. The package logo is based on the Headlamp logo and is used for the same purpose only.

### Contributing

Open an [issue](https://github.com/batuhancikrikci/headlamp-plugins/issues) for bugs and ideas. The contribution guidelines are in [CONTRIBUTING.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/CONTRIBUTING.md) and security reports are handled as described in [SECURITY.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/SECURITY.md).

---

## Turkce

Headlamp'in orijinal görünümünü korurken harici (out-of-tree) iyileştirmeler ve yapılandırma kuralları ekleyen
bir [Headlamp](https://headlamp.dev) eklentisi. Headlamp çekirdek kodunu değiştirmeden
web (küme içi) ve masaüstü (Electron) sürümlerinde sorunsuz çalışır.

Hedef: **Headlamp 0.45.0**, `@kinvolk/headlamp-plugin` **0.14.x**.

### Özellikler

| Özellik                                                                  | Nasıl                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Headlamp Plus Light / Dark** temaları                                  | `registerAppTheme` ile kaydedilen, Headlamp'in standart açık ve koyu paletleri (`src/themes.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Yalnızca bu iki tema                                                     | Ayarlar'daki diğer tema kartları gizlenir; başka bir tema aktif olursa Headlamp'in store'u üzerinden geri çevrilir. İlk açılışta tema işletim sisteminin renk şemasını izler (`src/themeLock.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Yalnızca İngilizce arayüz                                                | Dil İngilizceye sabitlenir (sorgu dizesi, çerez ve kayıtlı tercih) ve dil seçici gizlenir (`src/language.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Küme genel bakışı                                                        | Küme ana sayfasının yerine kartlardan oluşan bir pano: sağlık, dikkat gerektirenler, kapasite ve kullanım, kullanım trendi, node'lar ve iş yükleri. Headlamp'in olay tablosu korunur (`src/overview/`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| İş yükleri genel bakışı                                                  | Workloads sayfası için aynı pano düzeni; Headlamp'in iş yükü tablosu korunur ve pano onun namespace filtresini izler                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Namespace genel bakışı                                                   | Her namespace sayfasının üstünde bir pano: pod'lar, iş yükleri, job'lar ve volume claim'ler, dikkat gerektirenler (bağlanmamış claim'ler ve %90'a ulaşan kotalar dahil), kota kullanımı ya da istekler ile kullanım, en çok kaynak kullanan pod'lar ve kullanım trendi. Headlamp'in kendi bölümleri altında kalır                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Kullanım trendi                                                          | Son 1 saat, 6 saat, gün ya da haftada kullanılan CPU ve bellek; küme için ayrılabilir kapasiteye, namespace için kotasına karşı, Prometheus'tan. Servis otomatik bulunur ya da elle girilir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Aynı sekmede OIDC girişi (yalnızca web)                                  | Giriş ("Sign In") işlemi kullanıcıyı açılır pencere yerine doğrudan aynı sekmede kimlik sağlayıcıya yönlendirir ve doğrulama tamamlandığında istenen sayfaya geri aktarır (`src/oidcRedirect.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Stil iyileştirmeleri                                                     | Aktif temadan nötr kaydırma çubukları, seçim rengi ve klavye odak halkası; açık/koyu temayı izleyen yerel kontroller; kenar çubuğunda en sonda tutulan "Custom Resources". Temanın kendi renkleriyle daha modern görünüm: kart, tablo ve üst çubukta ince çerçeveler, buton ve alanlarda 8px, kart ve diyaloglarda 12px köşeler, eşit genişlikli rakamlar, kenar çubuğunda hap biçimli seçim, tablolarda hafif satır vurgusu, nötr çerçeveli ikincil butonlar ve yazısı temanın durum renginden (4.5:1 okunacak kadar koyulaştırılıp ya da açılarak) gelen yumuşak durum chip'leri (`src/styles.ts`, `src/statusColors.ts`)                                                                                                                    |
| Pod tablosu sütunu                                                       | Son container yeniden başlatmasının nedeni ve çıkış kodu, Headlamp'in Pod tablosuna eklenir (`src/plus/PodColumns.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Hazır olma bölümü                                                        | Pod, Deployment, StatefulSet ve DaemonSet sayfalarında: hazır, ya da neden değil — zamanlanamama, init container ya da imaj çekme hataları, yapılandırma hataları, son çıkışıyla CrashLoop, oluşturmada takılan container'lar (mount olaylarıyla), geçmeyen readiness probe'ları, bellek yetmezliğiyle yeniden başlamalar, tahliyeler; iş yüklerinde ayrıca oluşturulamayan pod'lar ve duran rollout'lar, aynı pod bulguları birleştirilerek (`src/plus/ReadinessSection.tsx`)                                                                                                                                                                                                                                                                 |
| Deployment revizyonları                                                  | Deployment sayfasının sonunda: yaptığı revizyonlar (ReplicaSet'leri) yaşı, hazır pod'ları, imajları ve değişiklik nedeniyle, ve herhangi iki revizyonun pod şablonlarının satır satır farkı (`src/plus/RevisionsSection.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Korumalı namespace'ler                                                   | Detay sayfasında Delete, nesne korumalı bir namespace'teyse (kube-system, kube-public, kube-node-lease ya da `headlamp-plus/protected=true` etiketli bir namespace) veya böyle bir namespace'in kendisiyse nesnenin adını ister; diğerlerinde Headlamp'in kendi Delete'i kalır (`src/plus/SafeDeleteButton.tsx`). Listelerdeki toplu silme kapsanmaz: plugin'ler ona erişemez                                                                                                                                                                                                                                                                                                                                                                  |
| Kopyalama menüsü                                                         | Her detay sayfasında: nesne için `kubectl get -o yaml`, `kubectl describe` (pod'larda `kubectl logs`) komutlarını ya da status ve sunucunun koyduğu alanlar olmadan YAML'ını kopyalar (`src/plus/CopyMenu.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Küme sağlık rozeti                                                       | Bir küme açıkken üst çubukta: küme panosunun kurallarıyla sayılan ve dakikada bir okunan hataları ve uyarıları (node, pod, deployment, stateful ve daemon set); tıklayınca küme panosu açılır (`src/plus/HealthChip.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Uyarılar paneli                                                          | Bir küme açıkken altta ince bir şerit: son 15 dakikadaki Warning olaylarının sayısı (15 saniyede bir okunur); açılınca nesne, neden, mesaj ve tekrar sayısıyla en yeniden eskiye listeler. Açık ya da kapalı olması tarayıcıda hatırlanır (`src/plus/WarningsPanel.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Headlamp Plus menüsü                                                     | Eklentinin bütün sayfaları kenar çubuğunda tek bir "Headlamp Plus" grubunda (`src/plus/pages.tsx`); grup, Artifact Hub logosundaki işareti diğer kenar çubuğu ikonlarıyla aynı tek renkte kullanır                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Olay gezgini                                                             | Headlamp Plus › Events: kümenin bütün olayları, 15 dakikadan 24 saate, tür, namespace ve metne göre süzülerek; sayılar, zaman çizelgesi, en sık nedenler ve en çok uyarı alan nesnelerle (`src/plus/EventsPage.tsx`). Kubernetes olayları varsayılan olarak yaklaşık bir saat tutar                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| İmaj envanteri                                                           | Headlamp Plus › Images: çalışan ve bekleyen pod'ların container imajları registry, pod, namespace ve pull politikasıyla; latest çeken (ya da etiketsiz) imajları ve birden çok digest ile çalışan etiketleri işaretler; metne, namespace'e ve işaretlere göre süzer (`src/plus/ImagesPage.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Kotalar ve limitler                                                      | Headlamp Plus › Quotas and limits: kümedeki her ResourceQuota'nın kullanımı (en dolu önce, %75 ve %90'da uyarı), her LimitRange'in varsayılanları, alt ve üst sınırları ve kotası olmadan pod çalıştıran namespace'ler (`src/plus/QuotasPage.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Son değişiklikler                                                        | Headlamp Plus › Recent changes: son bir saatte, günde ya da haftada değişen nesneler, en yeniden eskiye, onları değiştiren field manager'la (kubectl, Helm, Argo CD, bir denetleyici…) ve oluşturulup oluşturulmadıklarıyla; status güncellemeleri sayılmaz, denetleyici değişiklikleri gizlenebilir, Secret'lar okunmaz (`src/plus/ChangesPage.tsx`)                                                                                                                                                                                                                                                                                                                                                                                          |
| Node genel bakışı                                                        | Her node sayfasının üstünde: ayrılabilir kapasiteye karşı istenen CPU, bellek ve pod yuvaları, kullanım, kapasiteyi aşan limitler, node'un durumları ve üzerinde hata veren pod'lar, taint'ler, en yoğun pod'lar ve node'un kullanım trendi (`src/plus/NodeOverview.tsx`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Storage, Network, Security, Jobs, Upgrade readiness, Resource efficiency | Headlamp Plus sayfaları: claim, volume ve storage class'lar ile en dolu volume'lar; servisler, endpoint'ler, ingress'ler ve NetworkPolicy kapsamı; pod yalıtım bulguları, Pod Security seviyeleri ve cluster-admin bağlantıları; kaçırılan çalışmaları ve art arda başarısızlıklarıyla cron job'lar; kubelet sürüm farkı, drain'i engelleyen PodDisruptionBudget'lar ve kullanımdan kalkmış API'ler; iş yükü başına istenen ve kullanılan CPU ve bellek, şimdi ya da son 24 saat. Her sayfada namespace seçici var; bir namespace seçilince storage class sayısı, kubelet sürümleri ve kullanımdan kalkmış API'ler küme genelinde kalır, cluster-admin listesi yalnızca o namespace'in servis hesaplarını gösterir (`src/plus/*Dashboard.tsx`) |

Eklenti diğer eklentiler gibi Settings > Plugins üzerinden kapatılabilir veya kaldırılabilir; Headlamp
bu durumda standart temalarına ve dil seçicisine döner.

### Ekran görüntüleri

**Küme genel bakışı**

![Küme genel bakışı](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/headlamp-plus/docs/screenshots/cluster-overview.jpg)

**İş yükleri genel bakışı**

![İş yükleri genel bakışı](https://raw.githubusercontent.com/batuhancikrikci/headlamp-plugins/main/headlamp-plus/docs/screenshots/workloads-overview.jpg)

### Gereksinimler

- Headlamp **0.45.0** (`@kinvolk/headlamp-plugin` 0.14). Seçiciler bu sürümün DOM yapısına dayanır; Headlamp sürüm yükseltmelerinden sonra kontrol edilmelidir.
- Tema kaydeden başka bir eklentiyle birlikte kurmayın; iki tema kilidi aktif tema için çakışır.
- İsteğe bağlı: CPU ve bellek kullanımı için metrics-server; kullanım trendi için kubelet'in cAdvisor metriklerini toplayan Prometheus (ya da Thanos, Mimir, VictoriaMetrics). Prometheus'a Kubernetes service proxy üzerinden erişilir (`services` üzerinde `list`, onun namespace'inde `services/proxy` üzerinde `get`); pod kullanımı için `pods.metrics.k8s.io` üzerinde `list` gerekir.

### Kurulum

#### Headlamp eklenti kataloğundan (Artifact Hub)

Eklenti [Artifact Hub](https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/headlamp-plus) üzerinde yayınlanır. Headlamp masaüstü uygulamasında eklenti
kataloğunu açın, **Headlamp Plus** araması yapın ve eklentiyi kurun. Katalog varsayılan olarak yalnızca resmî (official) eklentileri gösterir; bu eklentiyi görmek için
katalogdaki **Only Official** anahtarını (ya da ayarlarındaki **Display only Official Plugins** seçeneğini) kapatın.

#### Elle kurulum

[GitHub Releases](https://github.com/batuhancikrikci/headlamp-plugins/releases) sayfasından `headlamp-plus-<sürüm>.tar.gz` dosyasını indirin, SHA-256
sağlama toplamını (checksum) `.sha256` dosyasıyla doğrulayın ve Headlamp eklenti dizinine açın:

| Platform | Eklenti dizini                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------- |
| Linux    | `~/.config/Headlamp/plugins/` (varsa `~/.local/share/Headlamp/plugins/`)                            |
| macOS    | `~/Library/Application Support/Headlamp/plugins/` (yoksa `~/Library/Preferences/Headlamp/plugins/`) |
| Windows  | `%APPDATA%\Headlamp\Config\plugins\` (varsa `%LOCALAPPDATA%\Headlamp\Data\plugins\`)                |

```bash
tar -xzf headlamp-plus-*.tar.gz -C ~/.config/Headlamp/plugins/
```

Dizinde `headlamp-plus/main.js` ve `headlamp-plus/package.json` bulunmalıdır. Ardından Headlamp'i yeniden
yükleyin (Ctrl+Shift+R / Cmd+Shift+R).

Paketin bu depodaki sürüm iş akışıyla derlendiğini, derleme kaynağı kanıtını
[GitHub CLI](https://cli.github.com) ile denetleyerek doğrulayabilirsiniz:
`gh attestation verify headlamp-plus-<sürüm>.tar.gz --repo batuhancikrikci/headlamp-plugins`.

#### Kaynaktan kurulum

```bash
npm ci
npm run deploy        # ikonlar, tip denetimi, lint, testler, derleme, kurulum
```

`npm run deploy` eklentiyi Headlamp masaüstü uygulamasının eklenti dizinine, `headlamp-plugin start`
ile aynı kuralla bulduğu dizine kurar. Başka bir dizin için `HEADLAMP_PLUGINS_DIR` ayarlayın;
denetimleri atlamak için `npm run deploy:fast` kullanın. Önceki sürüm atomik olarak değiştirilir ve
betik, Headlamp'in onun yerine yükleyebileceği başka kopyalar hakkında uyarır.

Headlamp Plus tema kaydettiği için `npm run deploy`, tema kaydeden diğer kurulu eklentiler hakkında da uyarır (iki tema kilidi aktif tema için çakışır); `npm run deploy -- --strict` bu durumda hata verir.

#### Küme içi Headlamp

Headlamp Helm chart'ının eklenti yöneticisiyle eklenti Artifact Hub'dan kurulabilir:

```yaml
pluginsManager:
  enabled: true
  configContent: |
    plugins:
      - name: headlamp-plus
        source: https://artifacthub.io/packages/headlamp/batuhancikrikci-headlamp-plugins/headlamp-plus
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
COPY --from=build /plugin/dist /headlamp/plugins/headlamp-plus
```

### Yapılandırma

Ürün adı ve tema adları `src/config.ts` dosyasındaki `PRODUCT_NAME` sabitinden gelir. Değiştirdikten sonra eklentiyi yeniden derleyin.

### Uyumluluk

| Bileşen                | Sürüm                                     |
| ---------------------- | ----------------------------------------- |
| Headlamp               | 0.45.0 (`@kinvolk/headlamp-plugin` 0.14)  |
| Browser (CSS `:has()`) | Chromium 105+, Firefox 121+, Safari 15.4+ |

API sürümleri çalışma zamanında keşfedilir; tabloda geliştirme ve test sırasında kullanılan sürümler yer alır.

### Notlar ve sınırlamalar

- **Electron ana süreci:** pencere başlığı, uygulama menüsü, tepsi ve pencere ikonu Electron'un ana
  sürecinde oluşturulur; eklentiler bunları değiştiremez.
- **Dil kilidi:** Headlamp'in i18next örneği eklentilere açık değildir; bu yüzden dil, dil
  algılayıcısının okuduğu yerlerde sabitlenir ve gerektiğinde sayfa bir kez yeniden yüklenir.
- **İlk açılış:** eklentiler yüklenmeden önce Headlamp kısa bir süre kendi temasını çizebilir. Tema
  seçimi saklandığı için sonraki açılışlar doğrudan Headlamp Plus temasıyla başlar.
- **Seçiciler:** dil seçici, tema kartları ve kenar çubuğu sıralaması Headlamp 0.45 / plugin lib 0.14
  DOM yapısına ve CSS `:has()` desteğine (Chromium 105+, Firefox 121+, Safari 15.4+) dayanır;
  Headlamp sürüm yükseltmelerinden sonra kontrol edilmelidir.
- **OIDC yönlendirmesi:** Headlamp'in giriş penceresini `window.open` ile açmasına ve
  `/auth?cluster=…` adresine dönmesi varsayımına dayanır; Headlamp sürümü yükseltildiğinde küme içinde test edilmelidir.
- **Panolar:** stok sayfaların yerine geçmeleri için Headlamp'in `/` ve `/workloads` rotalarına
  kaydedilir (eklenti rotaları önce eşleşir). `registerOverviewChartsProcessor` ile eklenen grafikler
  gösterilmez. Namespace panosu Headlamp'in namespace sayfasına bir detay bölümü olarak eklenir.
- **Headlamp Plus sayfaları ve eylemleri:** "Headlamp Plus" altındaki sayfalar, node panosu, uyarılar paneli,
  sağlık rozeti ve hazır olma bölümü listelerini kullanıcının yetkileriyle API proxy üzerinden
  okur (rozet ve sayfalar 15 ile 60 saniyede bir, canlı izlenmez). Kullanıcının okuyamadığı
  listeler sayfada belirtilir. Pod kullanımı metrics API gerektirir.
- **Panoların Prometheus metrikleri:** volume doluluğu `kubelet_volume_stats_used_bytes` /
  `kubelet_volume_stats_capacity_bytes`; kullanımdan kalkmış API'ler
  `apiserver_requested_deprecated_apis` (API sunucusu yeniden başlayınca sıfırlanır); 24 saatlik
  verimlilik görünümü cAdvisor metrikleri. Node'un kullanım trendi, Prometheus operator'ün kubelet
  hedeflerine koyduğu `node` etiketiyle süzülür.
- **Kaçırılan cron job çalışmaları:** zamanlamalar UTC'ye göre değerlendirilir (çoğu kümede
  kube-controller-manager'ın saat dilimi); başka bir `timeZone` kullanan cron job'lar denetlenmez.
- **Güvenlik panosu:** "root olarak çalışır" yalnızca spec UID 0 belirttiğinde bildirilir; spec'te
  belirtmeden root çalışan imajlar algılanmaz. CNI'ye özgü politikalar (ör. Cilium'un ya da
  Calico'nun kendi türleri) network policy kapsamında sayılmaz.
- **Plugin API'sinin sınırları (Headlamp 0.45):** plugin'lerin sütun ekleyebildiği tek tablo Pod
  tablosudur; listelerdeki toplu silme değiştirilemez, bu yüzden korumalı namespace kontrolü
  yalnızca detay sayfalarındaki Delete eylemini kapsar.
- **Kullanım trendi:** cAdvisor'dan gelen container kullanımı (`container_cpu_usage_seconds_total`,
  `container_memory_working_set_bytes`). Ayrılabilir kapasite çizgisi bugünkü node'ları kullanır;
  node havuzunun geçmişteki değişimlerini göstermez.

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
| `npm run package`                   | Dağıtım için `headlamp-plus-<sürüm>.tar.gz`          |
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
  index.tsx                 Kayıtlar ve başlangıç
  plugin.ts                 Eklentinin kimliği (src/common tarafından kullanılır)
  common/                   Ortak yapı taşları, bu depodaki tüm eklentilerde tamamen aynı
  icons/                    Üretilen ikon paketi
  config.ts                 Ürün adı, tema adları, kilitli dil
  themes.ts                 Headlamp Plus Light / Dark (Headlamp'in standart paletleri)
  themeLock.tsx             Tema kilidi: store koruması, gizlenen tema kartları, ilk açılış teması
  language.ts               Yalnızca İngilizce dil kilidi
  styles.ts                 Genel CSS iyileştirmeleri ve gizleme kuralları
  oidcRedirect.ts           Web: aynı sekmede OIDC girişi
  overview/                 Küme, iş yükü ve namespace panoları, kullanım trendi
  plus/                     Headlamp Plus sayfaları, sütunları, bölümleri, eylemleri ve panelleri
scripts/
  build-icons.mjs           Çevrimdışı ikon paketi (src/icons/bundle.json)
  deploy.mjs                Derler ve yerel Headlamp masaüstüne kurar
```

### Lisans

[Apache License 2.0](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/headlamp-plus/LICENSE) ile lisanslanmıştır. Üçüncü taraf bileşenler ve marka bildirimleri [NOTICE](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/headlamp-plus/NOTICE) dosyasındadır.

Bu bağımsız bir projedir; Headlamp projesiyle ya da birlikte çalıştığı projelerle bağlantılı değildir ve onlar tarafından onaylanmamıştır. Kubernetes ve Headlamp ilgili sahiplerinin ticari markalarıdır; yalnızca eklentinin birlikte çalıştığı yazılımı tanımlamak için kullanılır. Paket logosu, Headlamp logosundan esinlenmiştir ve yalnızca aynı amaçla kullanılır.

### Katkıda bulunma

Hata bildirimleri ve öneriler için [issue](https://github.com/batuhancikrikci/headlamp-plugins/issues) açın. Katkı kuralları [CONTRIBUTING.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/CONTRIBUTING.md), güvenlik bildirimleri [SECURITY.md](https://github.com/batuhancikrikci/headlamp-plugins/blob/main/SECURITY.md) içindedir.
