/**
 * Pod usage of a cluster from the metrics API, shared by every cell of the Pods table and
 * refreshed every 30 seconds while a cell shows it.
 */
import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import React from 'react';
import { Usage, usageByPod } from './podColumns';

const REFRESH_MS = 30_000;

interface Entry {
  data: Map<string, Usage> | null;
  failed: boolean;
  listeners: Set<() => void>;
  timer?: ReturnType<typeof setInterval>;
}

const entries = new Map<string, Entry>();

function entryOf(cluster: string): Entry {
  let entry = entries.get(cluster);
  if (!entry) {
    entry = { data: null, failed: false, listeners: new Set() };
    entries.set(cluster, entry);
  }
  return entry;
}

function load(cluster: string, entry: Entry) {
  ApiProxy.request('/apis/metrics.k8s.io/v1beta1/pods', cluster ? { cluster } : {})
    .then((list: { items?: Parameters<typeof usageByPod>[0] }) => {
      entry.data = usageByPod(list?.items ?? []);
      entry.failed = false;
    })
    .catch(() => {
      entry.failed = true;
    })
    .finally(() => entry.listeners.forEach(l => l()));
}

function subscribe(cluster: string, listener: () => void): () => void {
  const entry = entryOf(cluster);
  entry.listeners.add(listener);
  if (!entry.timer) {
    load(cluster, entry);
    entry.timer = setInterval(() => load(cluster, entry), REFRESH_MS);
  }
  return () => {
    entry.listeners.delete(listener);
    if (entry.listeners.size === 0 && entry.timer) {
      clearInterval(entry.timer);
      entry.timer = undefined;
    }
  };
}

/** The latest usage of a pod, undefined while loading or without metrics. */
export function currentUsage(cluster: string, key: string): Usage | undefined {
  return entries.get(cluster)?.data?.get(key);
}

export function usePodUsage(cluster: string): { data: Map<string, Usage> | null; failed: boolean } {
  const entry = entryOf(cluster);
  const version = React.useSyncExternalStore(
    React.useCallback(l => subscribe(cluster, l), [cluster]),
    () => entry.data
  );
  return { data: version, failed: entry.failed };
}
