/**
 * Revisions of a Deployment: its ReplicaSets, one per pod template it has rolled out, and a line
 * diff of two pod templates.
 */
import { dumpYaml } from '../common/yaml';

export interface ReplicaSetJson {
  metadata?: {
    name?: string;
    uid?: string;
    creationTimestamp?: string;
    annotations?: Record<string, string>;
    ownerReferences?: Array<{ uid?: string }>;
  };
  spec?: {
    replicas?: number;
    template?: {
      metadata?: { labels?: Record<string, string>; annotations?: Record<string, string> };
      spec?: { containers?: Array<{ name?: string; image?: string }> };
    };
  };
  status?: { readyReplicas?: number };
}

export interface Revision {
  revision: number;
  name: string;
  created?: string;
  replicas: number;
  ready: number;
  changeCause?: string;
  images: string[];
  template: string;
}

const REVISION = 'deployment.kubernetes.io/revision';

/** The pod template as YAML, without what Kubernetes adds per revision. */
export function templateYaml(rs: ReplicaSetJson): string {
  const template = JSON.parse(JSON.stringify(rs.spec?.template ?? {}));
  if (template.metadata?.labels) delete template.metadata.labels['pod-template-hash'];
  return dumpYaml(template).trimEnd();
}

/** The revisions of a Deployment (by owner uid), newest first. */
export function revisionsOf(deploymentUid: string, replicaSets: ReplicaSetJson[]): Revision[] {
  return replicaSets
    .filter(rs => rs.metadata?.ownerReferences?.some(o => o.uid === deploymentUid))
    .map(rs => ({
      revision: Number(rs.metadata?.annotations?.[REVISION] ?? 0),
      name: rs.metadata?.name ?? '',
      created: rs.metadata?.creationTimestamp,
      replicas: rs.spec?.replicas ?? 0,
      ready: rs.status?.readyReplicas ?? 0,
      changeCause: rs.metadata?.annotations?.['kubernetes.io/change-cause'],
      images: (rs.spec?.template?.spec?.containers ?? []).map(c => c.image ?? ''),
      template: templateYaml(rs),
    }))
    .sort((a, b) => b.revision - a.revision);
}

export type DiffLine = { kind: ' ' | '-' | '+'; text: string };

/** Line diff (longest common subsequence) of two texts. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array(b.length + 1).fill(0)
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: ' ', text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ kind: '-', text: a[i++] });
    } else {
      out.push({ kind: '+', text: b[j++] });
    }
  }
  while (i < a.length) out.push({ kind: '-', text: a[i++] });
  while (j < b.length) out.push({ kind: '+', text: b[j++] });
  return out;
}

export type Hunk = DiffLine | { kind: 'gap'; count: number };

/** The changed lines with `context` unchanged lines around them; longer runs fold into a gap. */
export function withContext(lines: DiffLine[], context = 3): Hunk[] {
  const keep = lines.map(() => false);
  lines.forEach((line, i) => {
    if (line.kind === ' ') return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) {
      keep[k] = true;
    }
  });
  const out: Hunk[] = [];
  let skipped = 0;
  lines.forEach((line, i) => {
    if (keep[i]) {
      if (skipped) out.push({ kind: 'gap', count: skipped });
      skipped = 0;
      out.push(line);
    } else {
      skipped++;
    }
  });
  if (skipped) out.push({ kind: 'gap', count: skipped });
  return out;
}
