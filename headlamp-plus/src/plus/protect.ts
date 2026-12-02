/**
 * Protected namespaces: deleting an object in one (or the namespace itself) from its details page
 * asks for its name first. The system namespaces are always protected; others opt in with a label.
 */
export const SYSTEM_NAMESPACES = ['kube-system', 'kube-public', 'kube-node-lease'];

/** Label that protects a namespace: headlamp-plus/protected=true. */
export const PROTECTED_LABEL = 'headlamp-plus/protected';

export function isProtectedNamespace(name: string, labels?: Record<string, string>): boolean {
  return SYSTEM_NAMESPACES.includes(name) || labels?.[PROTECTED_LABEL] === 'true';
}

/** The namespace that decides: the object's own, or the namespace object's name. */
export function governingNamespace(object: {
  kind?: string;
  metadata?: { name?: string; namespace?: string };
}): string | undefined {
  return object.kind === 'Namespace' ? object.metadata?.name : object.metadata?.namespace;
}
