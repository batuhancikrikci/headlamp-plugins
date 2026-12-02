/** Pure helpers of the quotas page: quota use and LimitRange defaults across namespaces. */
import { formatCores, formatGiB } from '../overview/clusterHealth';
import { QuotaJson, QuotaRow, quotaRows } from '../overview/namespaceHealth';

export interface NamespacedQuotaRow extends QuotaRow {
  namespace: string;
  /** used / hard; Infinity when something is used of a zero quota. */
  ratio: number;
}

/** Every limited resource of every quota of the cluster, fullest first. */
export function clusterQuotaRows(quotas: QuotaJson[]): NamespacedQuotaRow[] {
  return quotas
    .flatMap(q =>
      quotaRows([q]).map(row => ({
        ...row,
        namespace: q.metadata?.namespace ?? '',
        ratio: row.hard > 0 ? row.used / row.hard : row.used > 0 ? Infinity : 0,
      }))
    )
    .sort((a, b) => b.ratio - a.ratio || a.namespace.localeCompare(b.namespace));
}

export function formatQuotaValue(row: QuotaRow, value: number): string {
  if (row.kind === 'cpu') return `${formatCores(value)} cores`;
  if (row.kind === 'memory') return `${formatGiB(value)} GiB`;
  return String(Math.round(value));
}

export interface LimitRangeJson {
  metadata?: { name?: string; namespace?: string };
  spec?: {
    limits?: Array<{
      type?: string;
      default?: Record<string, string>;
      defaultRequest?: Record<string, string>;
      min?: Record<string, string>;
      max?: Record<string, string>;
      maxLimitRequestRatio?: Record<string, string>;
    }>;
  };
}

export interface LimitRow {
  namespace: string;
  name: string;
  type: string;
  defaultRequest: string;
  defaultLimit: string;
  min: string;
  max: string;
}

const list = (values?: Record<string, string>) =>
  values && Object.keys(values).length
    ? Object.entries(values)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')
    : '—';

export function limitRows(ranges: LimitRangeJson[]): LimitRow[] {
  return ranges
    .flatMap(r =>
      (r.spec?.limits ?? []).map(l => ({
        namespace: r.metadata?.namespace ?? '',
        name: r.metadata?.name ?? '',
        type: l.type ?? 'Container',
        defaultRequest: list(l.defaultRequest),
        defaultLimit: list(l.default),
        min: list(l.min),
        max: list(l.max),
      }))
    )
    .sort((a, b) => a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name));
}

/** Namespaces that run pods but have no ResourceQuota. */
export function namespacesWithoutQuota(
  podNamespaces: string[],
  quotas: QuotaJson[],
  skip: string[] = ['kube-system', 'kube-public', 'kube-node-lease']
): string[] {
  const limited = new Set(quotas.map(q => q.metadata?.namespace));
  return [...new Set(podNamespaces)].filter(ns => !limited.has(ns) && !skip.includes(ns)).sort();
}
