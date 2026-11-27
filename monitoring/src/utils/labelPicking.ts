/**
 * Choosing the labels of a ServiceMonitor or PodMonitor selector from the Service or Pod the user
 * starts from. The selector should match that object and not its neighbours, and it should keep
 * matching it after an upgrade, so labels that carry a version or a hash are never chosen.
 */
type Labels = Record<string, string>;

export interface Labelled {
  metadata: { name: string; namespace?: string; labels?: Labels };
}

/** Labels whose value changes with a chart, app or pod template version. */
const VOLATILE_LABELS = new Set([
  'helm.sh/chart',
  'chart',
  'heritage',
  'app.kubernetes.io/version',
  'pod-template-hash',
  'controller-revision-hash',
  'statefulset.kubernetes.io/pod-name',
  'apps.kubernetes.io/pod-index',
  'controller-uid',
  'batch.kubernetes.io/controller-uid',
]);

/** The labels selectors usually start from: the name and instance of an application. */
const IDENTITY_LABELS = [
  'app.kubernetes.io/name',
  'app.kubernetes.io/instance',
  'app',
  'k8s-app',
  'component',
];

export function isVolatileLabel(key: string): boolean {
  return VOLATILE_LABELS.has(key);
}

function matches(selector: Labels, labels: Labels = {}): boolean {
  return Object.entries(selector).every(([k, v]) => labels[k] === v);
}

const sameObject = (a: Labelled, b: Labelled) =>
  a.metadata.name === b.metadata.name &&
  (a.metadata.namespace || '') === (b.metadata.namespace || '');

export interface PickedSelector {
  matchLabels: Labels;
  /** Other objects the selector still matches: they carry the same labels as the target. */
  alsoMatched: Labelled[];
}

/**
 * The labels that select `target` among `candidates` (the objects in the monitor's scope): its
 * identity labels, then, while other objects still match, the stable label that leaves out the
 * most of them. Without identity labels and without neighbours to tell apart, all stable labels.
 */
export function pickSelector(target: Labelled, candidates: Labelled[]): PickedSelector {
  const stable = Object.fromEntries(
    Object.entries(target.metadata.labels || {}).filter(([k]) => !isVolatileLabel(k))
  );
  const others = candidates.filter(c => !sameObject(c, target));
  const chosen: Labels = Object.fromEntries(
    Object.entries(stable).filter(([k]) => IDENTITY_LABELS.includes(k))
  );
  const stillMatched = () => others.filter(o => matches(chosen, o.metadata.labels));

  for (;;) {
    const remaining = stillMatched();
    if (remaining.length === 0) break;
    let best: { key: string; left: number } | undefined;
    for (const key of Object.keys(stable).sort()) {
      if (key in chosen) continue;
      const left = remaining.filter(o => o.metadata.labels?.[key] === stable[key]).length;
      if (!best || left < best.left) best = { key, left };
    }
    if (!best || best.left === remaining.length) break;
    chosen[best.key] = stable[best.key];
  }

  // An empty selector would match everything: without stable labels, take them all (the form
  // then warns about the volatile ones).
  const matchLabels = Object.keys(chosen).length
    ? chosen
    : Object.keys(stable).length
    ? stable
    : { ...(target.metadata.labels || {}) };
  return {
    matchLabels,
    alsoMatched: others.filter(o => matches(matchLabels, o.metadata.labels)),
  };
}

/** Keys of a selector's matchLabels that change on upgrades. */
export function volatileSelectorKeys(matchLabels: Labels | undefined): string[] {
  return Object.keys(matchLabels || {}).filter(isVolatileLabel);
}
