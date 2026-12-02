/** Pure helpers of the image inventory: image references and their use across the pods. */

export interface ImageRef {
  registry: string;
  repository: string;
  tag?: string;
  digest?: string;
}

/** Splits an image reference the way the container runtime reads it. */
export function parseImage(ref: string): ImageRef {
  let rest = ref.trim();
  let digest: string | undefined;
  const at = rest.indexOf('@');
  if (at >= 0) {
    digest = rest.slice(at + 1);
    rest = rest.slice(0, at);
  }
  let tag: string | undefined;
  const slash = rest.lastIndexOf('/');
  const colon = rest.lastIndexOf(':');
  if (colon > slash) {
    tag = rest.slice(colon + 1);
    rest = rest.slice(0, colon);
  }
  const first = rest.split('/')[0];
  const hasRegistry =
    rest.includes('/') && (first.includes('.') || first.includes(':') || first === 'localhost');
  const registry = hasRegistry ? first : 'docker.io';
  let repository = hasRegistry ? rest.slice(first.length + 1) : rest;
  if (registry === 'docker.io' && !repository.includes('/')) repository = `library/${repository}`;
  return { registry, repository, tag, digest };
}

/** The tag that is pulled: an image without tag or digest means "latest". */
export function usesLatest(ref: ImageRef): boolean {
  return !ref.digest && (!ref.tag || ref.tag === 'latest');
}

interface Container {
  name?: string;
  image?: string;
  imagePullPolicy?: string;
}

export interface InventoryPod {
  metadata?: { name?: string; namespace?: string };
  spec?: { containers?: Container[]; initContainers?: Container[] };
  status?: {
    phase?: string;
    containerStatuses?: Array<{ name?: string; image?: string; imageID?: string }>;
    initContainerStatuses?: Array<{ name?: string; image?: string; imageID?: string }>;
  };
}

export interface ImageRow {
  image: string;
  ref: ImageRef;
  pods: string[];
  namespaces: string[];
  pullPolicies: string[];
  init: boolean;
  /** Image digests the pods actually run (from imageID). */
  digests: string[];
  latest: boolean;
}

function digestOf(imageID?: string): string | undefined {
  const at = imageID?.indexOf('@sha256:') ?? -1;
  return at >= 0 ? imageID!.slice(at + 1) : undefined;
}

/** One row per image reference used by the running and pending pods. */
export function inventory(pods: InventoryPod[]): ImageRow[] {
  const rows = new Map<
    string,
    ImageRow & {
      podSet: Set<string>;
      nsSet: Set<string>;
      policySet: Set<string>;
      digestSet: Set<string>;
    }
  >();
  for (const pod of pods) {
    if (pod.status?.phase === 'Succeeded' || pod.status?.phase === 'Failed') continue;
    const ns = pod.metadata?.namespace ?? '';
    const podName = `${ns}/${pod.metadata?.name ?? ''}`;
    const statuses = [
      ...(pod.status?.containerStatuses ?? []),
      ...(pod.status?.initContainerStatuses ?? []),
    ];
    const containers = [
      ...(pod.spec?.containers ?? []).map(c => ({ c, init: false })),
      ...(pod.spec?.initContainers ?? []).map(c => ({ c, init: true })),
    ];
    for (const { c, init } of containers) {
      if (!c.image) continue;
      let row = rows.get(c.image);
      if (!row) {
        const ref = parseImage(c.image);
        row = {
          image: c.image,
          ref,
          pods: [],
          namespaces: [],
          pullPolicies: [],
          init: false,
          digests: [],
          latest: usesLatest(ref),
          podSet: new Set(),
          nsSet: new Set(),
          policySet: new Set(),
          digestSet: new Set(),
        };
        rows.set(c.image, row);
      }
      row.podSet.add(podName);
      row.nsSet.add(ns);
      row.policySet.add(c.imagePullPolicy || (row.latest ? 'Always' : 'IfNotPresent'));
      row.init = row.init || init;
      const digest = digestOf(statuses.find(s => s.name === c.name)?.imageID);
      if (digest) row.digestSet.add(digest);
    }
  }
  return [...rows.values()]
    .map(({ podSet, nsSet, policySet, digestSet, ...row }) => ({
      ...row,
      pods: [...podSet].sort(),
      namespaces: [...nsSet].sort(),
      pullPolicies: [...policySet].sort(),
      digests: [...digestSet].sort(),
    }))
    .sort((a, b) => b.pods.length - a.pods.length || a.image.localeCompare(b.image));
}

/** What to look at for an image: "latest" and one tag running as several images. */
export function imageFlags(row: ImageRow): string[] {
  const flags: string[] = [];
  if (row.latest) flags.push(row.ref.tag ? 'Uses latest' : 'No tag (latest)');
  if (row.digests.length > 1) flags.push(`${row.digests.length} different digests`);
  return flags;
}

export function registryCounts(rows: ImageRow[]): Array<{ key: string; count: number }> {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.ref.registry, (counts.get(r.ref.registry) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}
