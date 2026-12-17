/**
 * Priority classes of an endpoint behind the llm-d scheduler: InferenceObjectives of the
 * InferencePool KServe creates for the service. A request picks one with a header; with flow
 * control on, the scheduler serves higher priorities first when the pool is saturated.
 */
import { versionAtLeast } from './scheduler';
import { objectivePoolTarget } from './templates';
import { KubeJson, ObjectMeta } from './types';

/** API group of the InferencePool KServe creates (and the endpoint picker watches). */
export const POOL_GROUP = 'inference.networking.k8s.io';

/** The classes the wizard creates, highest first. */
export const PRIORITY_CLASSES = [
  { suffix: 'critical', title: 'Critical', priority: 100 },
  { suffix: 'standard', title: 'Standard', priority: 0 },
  { suffix: 'batch', title: 'Batch', priority: -10 },
] as const;

/** MD5 of a UTF-8 string, as hex (knative's ChildName hashes long names with it). */
export function md5Hex(text: string): string {
  const bytes = Array.from(new TextEncoder().encode(text));
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push(Math.floor(bitLength / 2 ** (8 * i)) & 0xff);

  const shifts = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9,
    14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const k = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < bytes.length; offset += 64) {
    const m = Array.from(
      { length: 16 },
      (_, i) =>
        bytes[offset + i * 4] |
        (bytes[offset + i * 4 + 1] << 8) |
        (bytes[offset + i * 4 + 2] << 16) |
        (bytes[offset + i * 4 + 3] << 24)
    );
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const sum = (a + f + k[i] + m[g]) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((sum << shifts[i]) | (sum >>> (32 - shifts[i])))) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }
  return [a0, b0, c0, d0]
    .map(word =>
      [0, 8, 16, 24].map(s => ((word >>> s) & 0xff).toString(16).padStart(2, '0')).join('')
    )
    .join('');
}

const LONGEST = 63;
const HEAD = LONGEST - 32;

/**
 * Name of a child resource as knative's kmeta.ChildName builds it (KServe names the InferencePool
 * and the scheduler service with it): parent + suffix, or, when that is longer than 63
 * characters, a shortened parent and the MD5 of the parent before the suffix.
 */
export function childName(parent: string, suffix: string): string {
  if (parent.length <= LONGEST - suffix.length) return parent + suffix;
  if (HEAD - suffix.length <= 0) {
    let name = parent.slice(0, HEAD) + md5Hex(parent + suffix);
    if (name.length < LONGEST) name += suffix.slice(0, LONGEST - name.length);
    return name.replace(/[^a-zA-Z0-9]+$/, '');
  }
  return parent.slice(0, HEAD - suffix.length) + md5Hex(parent) + suffix;
}

/** Name of the InferencePool KServe creates for an LLMInferenceService. */
export function kservePoolName(service: string): string {
  return childName(service, '-inference-pool');
}

/**
 * Request header that selects an InferenceObjective. llm-d router 0.9 and later read it; releases
 * before that only know x-gateway-inference-objective, which later ones still accept.
 */
export function objectiveHeader(eppVersion?: string): string {
  return eppVersion && !versionAtLeast(eppVersion, '0.9.0')
    ? 'x-gateway-inference-objective'
    : 'x-llm-d-inference-objective';
}

/** Request header that names the team of a request; the teams of a priority are served in turn. */
export const FAIRNESS_HEADER = 'x-llm-d-inference-fairness-id';

export interface PriorityTarget {
  name: string;
  namespace: string;
  /** apiVersion of InferenceObjective the cluster serves. */
  objectiveApiVersion: string;
  /** The InferencePool the classes apply to. */
  poolName: string;
  /** The LLMInferenceService that owns the classes; uid is filled in once it exists. */
  owner: { apiVersion: string; kind: string; name: string; uid?: string };
  /** Only these classes (default: all). */
  only?: string[];
}

/** Name of a priority class InferenceObjective of a service. */
export function priorityObjectiveName(service: string, suffix: string): string {
  return `${service}-${suffix}`;
}

/** An InferenceObjective of the service's pool, owned by the service so it goes with it. */
function objective(target: PriorityTarget, name: string, priority: number): KubeJson {
  return {
    apiVersion: target.objectiveApiVersion,
    kind: 'InferenceObjective',
    metadata: {
      name,
      namespace: target.namespace,
      ownerReferences: [
        {
          apiVersion: target.owner.apiVersion,
          kind: target.owner.kind,
          name: target.owner.name,
          ...(target.owner.uid ? { uid: target.owner.uid } : {}),
        },
      ] as ObjectMeta['ownerReferences'],
    },
    spec: {
      priority,
      ...objectivePoolTarget(target.objectiveApiVersion, {
        name: target.poolName,
        group: POOL_GROUP,
      }),
    },
  };
}

/** InferenceObjectives of the priority classes of a service. */
export function priorityObjectives(target: PriorityTarget): KubeJson[] {
  return PRIORITY_CLASSES.filter(c => !target.only || target.only.includes(c.suffix)).map(c =>
    objective(target, priorityObjectiveName(target.name, c.suffix), c.priority)
  );
}

/**
 * Client IDs per priority class, by the suffix of the class. A client is what the gateway
 * identifies, e.g. an API key: one per team and job, so a team can have jobs of several classes.
 */
export type ClientClasses = Record<string, string[]>;

export const NO_CLIENTS: ClientClasses = Object.fromEntries(
  PRIORITY_CLASSES.map(c => [c.suffix, []])
);

/** Splits typed or pasted client IDs (spaces, commas, semicolons, new lines), without repeats. */
export function splitClients(values: string[]): string[] {
  return Array.from(new Set(values.flatMap(v => v.split(/[\s,;]+/)).filter(Boolean)));
}

export function hasClients(clients: ClientClasses): boolean {
  return Object.values(clients).some(ids => ids.length > 0);
}

/**
 * InferenceObjectives named after the clients, so the client ID the gateway writes into the class
 * header picks the priority of the client.
 */
export function clientObjectives(
  target: Omit<PriorityTarget, 'only'>,
  clients: ClientClasses
): KubeJson[] {
  return PRIORITY_CLASSES.flatMap(c =>
    (clients[c.suffix] || []).map(id => objective(target, id, c.priority))
  );
}

/** Why the client IDs cannot be used as names of InferenceObjectives of a service. */
export function clientsError(clients: ClientClasses, service: string): string | undefined {
  const seen = new Set(PRIORITY_CLASSES.map(c => priorityObjectiveName(service, c.suffix)));
  for (const id of Object.values(clients).flat()) {
    if (
      id.length > 253 ||
      !/^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/.test(id)
    ) {
      return `${id}: use lowercase letters, digits, "-" and ".", starting and ending with a letter or digit.`;
    }
    if (seen.has(id)) return `${id} is used more than once.`;
    seen.add(id);
  }
  return undefined;
}

/**
 * Fills in the uid of owner references that name an object created earlier in the same run (the
 * uid only exists once the owner is created).
 */
export function withOwnerUids(obj: KubeJson, created: KubeJson[]): KubeJson {
  const refs = obj.metadata.ownerReferences;
  if (!refs?.some(r => !r.uid)) return obj;
  return {
    ...obj,
    metadata: {
      ...obj.metadata,
      ownerReferences: refs.map(ref => {
        if (ref.uid) return ref;
        const owner = created.find(
          c =>
            c.kind === ref.kind &&
            c.metadata.name === ref.name &&
            c.metadata.namespace === obj.metadata.namespace
        );
        return owner?.metadata.uid ? { ...ref, uid: owner.metadata.uid } : ref;
      }),
    },
  };
}
