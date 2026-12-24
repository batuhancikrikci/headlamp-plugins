/**
 * Reads of the dashboards through Headlamp's API proxy, refreshed on an interval. They work on
 * plain Kubernetes JSON, so the pure helpers next to each dashboard can be tested without
 * Headlamp's resource classes.
 */
import { ApiProxy, K8s } from '@kinvolk/headlamp-plugin/lib';
import React from 'react';
import { Coverage, coverageOf } from '../overview/clusterHealth';

export interface ApiState<T> {
  /** Undefined while loading; null when the read failed. */
  data: T | undefined | null;
  error?: unknown;
}

export function errorStatus(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

/** GET of a path (none when it is null), repeated every `refreshMs`. */
export function useApiGet<T>(path: string | null, refreshMs = 30_000): ApiState<T> {
  const cluster = K8s.useCluster() || '';
  const [state, setState] = React.useState<ApiState<T>>({ data: undefined });
  React.useEffect(() => {
    if (!path) return;
    let cancelled = false;
    setState({ data: undefined });
    const load = () =>
      ApiProxy.request(path, cluster ? { cluster } : {})
        .then((data: T) => !cancelled && setState({ data }))
        .catch((error: unknown) => !cancelled && setState({ data: null, error }));
    load();
    const timer = window.setInterval(load, refreshMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [path, cluster, refreshMs]);
  return state;
}

/** Kinds without a namespace among those the dashboards list. */
const CLUSTER_SCOPED = new Set([
  'nodes',
  'namespaces',
  'persistentvolumes',
  'storageclasses',
  'clusterroles',
  'clusterrolebindings',
]);

/**
 * The paths that list a kind for this user: with "Allowed namespaces" set for the cluster, one
 * path per namespace like in Headlamp's own lists, because such users may not list the kind in
 * the whole cluster.
 */
export function listPaths(path: string, allowedNamespaces: string[]): string[] {
  const [collection, query] = path.split('?');
  const at = collection.lastIndexOf('/');
  const plural = collection.slice(at + 1);
  if (
    allowedNamespaces.length === 0 ||
    CLUSTER_SCOPED.has(plural) ||
    collection.includes('/namespaces/')
  ) {
    return [path];
  }
  return allowedNamespaces.map(
    ns =>
      `${collection.slice(0, at)}/namespaces/${encodeURIComponent(ns)}/${plural}${
        query ? `?${query}` : ''
      }`
  );
}

/** "Allowed namespaces" of a cluster in Headlamp's settings; empty without a restriction. */
export function allowedNamespaces(cluster: string): string[] {
  return K8s.cluster.getAllowedNamespaces(cluster);
}

/**
 * Reads a list from every path that serves it. What could be read is kept: `data` is null only
 * when every path failed, `error` is set when any did.
 */
export async function readList<T>(paths: string[], cluster: string): Promise<ApiState<T[]>> {
  const results = await Promise.allSettled(
    paths.map(
      path => ApiProxy.request(path, cluster ? { cluster } : {}) as Promise<{ items?: T[] }>
    )
  );
  const errors = results.flatMap(r => (r.status === 'rejected' ? [r.reason as unknown] : []));
  return {
    data:
      errors.length === results.length
        ? null
        : results.flatMap(r => (r.status === 'fulfilled' ? r.value?.items ?? [] : [])),
    ...(errors.length > 0
      ? { error: errors.find(e => errorStatus(e) !== 403) ?? errors[0] ?? new Error('Failed') }
      : {}),
  };
}

/**
 * The items of a list path (none when it is null), repeated every `refreshMs`. `wholeCluster`
 * ignores the allowed namespaces, for numbers that are wrong without the other namespaces.
 */
export function useApiList<T>(
  path: string | null,
  refreshMs = 30_000,
  { wholeCluster = false } = {}
): ApiState<T[]> {
  const cluster = K8s.useCluster() || '';
  const paths = path ? listPaths(path, wholeCluster ? [] : allowedNamespaces(cluster)) : [];
  const joined = paths.join('\n');
  const [state, setState] = React.useState<ApiState<T[]>>({ data: undefined });
  React.useEffect(() => {
    if (!joined) return;
    let cancelled = false;
    setState({ data: undefined });
    const load = () =>
      readList<T>(joined.split('\n'), cluster).then(next => !cancelled && setState(next));
    load();
    const timer = window.setInterval(load, refreshMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [joined, cluster, refreshMs]);
  return state;
}

export interface ListStatus {
  /** Labels of the lists still loading. */
  pending: string[];
  /** Labels of the lists the user may not read, in some namespace at least. */
  forbidden: string[];
  /** Labels of the lists that failed for another reason. */
  failed: string[];
  coverage: Coverage;
}

export function listStatus(lists: Array<[string, ApiState<unknown>]>): ListStatus {
  const withError = lists.filter(([, s]) => s.data === null || s.error !== undefined);
  return {
    pending: lists.filter(([, s]) => s.data === undefined).map(([label]) => label),
    forbidden: withError.filter(([, s]) => errorStatus(s.error) === 403).map(([label]) => label),
    failed: withError.filter(([, s]) => errorStatus(s.error) !== 403).map(([label]) => label),
    coverage: coverageOf(
      lists.map(([, s]) => ({
        failed: s.data === null || s.error !== undefined,
        read: s.data !== null && s.data !== undefined,
      }))
    ),
  };
}
