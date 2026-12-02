/** The namespace filter of the dashboards: '' means all namespaces. */

interface Namespaced {
  metadata?: { namespace?: string };
}

/** The objects of one namespace, or all of them when no namespace is chosen. */
export function inNamespace<T extends Namespaced>(
  items: T[] | null | undefined,
  namespace: string
): T[] {
  const list = items ?? [];
  return namespace ? list.filter(item => item.metadata?.namespace === namespace) : list;
}

/** Sorted namespaces of the given objects, for the namespace picker. */
export function namespacesOf(...lists: Array<Namespaced[] | null | undefined>): string[] {
  const names = new Set<string>();
  for (const list of lists) {
    for (const item of list ?? []) {
      if (item.metadata?.namespace) names.add(item.metadata.namespace);
    }
  }
  return [...names].sort();
}
