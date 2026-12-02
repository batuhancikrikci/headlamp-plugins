/** Text the "Copy" menu of the details pages puts on the clipboard. */
import { dumpYaml } from '../common/yaml';

export interface Copyable {
  apiVersion?: string;
  kind?: string;
  metadata?: {
    name?: string;
    namespace?: string;
    annotations?: Record<string, string>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/** shell-safe word */
function q(value: string): string {
  return /^[A-Za-z0-9_.:/@=-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

/** kubectl's name for the kind: "deployment.apps", "pod", "certificate.cert-manager.io". */
export function kubectlType(object: Copyable): string {
  const kind = (object.kind ?? '').toLowerCase();
  const group = (object.apiVersion ?? '').includes('/') ? object.apiVersion!.split('/')[0] : '';
  return group ? `${kind}.${group}` : kind;
}

function target(object: Copyable): string {
  const ns = object.metadata?.namespace;
  return `${kubectlType(object)} ${q(object.metadata?.name ?? '')}${ns ? ` -n ${q(ns)}` : ''}`;
}

export function kubectlCommands(object: Copyable): Array<{ label: string; text: string }> {
  const commands = [
    { label: 'kubectl get -o yaml', text: `kubectl get ${target(object)} -o yaml` },
    { label: 'kubectl describe', text: `kubectl describe ${target(object)}` },
  ];
  if (object.kind === 'Pod') {
    commands.push({
      label: 'kubectl logs',
      text: `kubectl logs ${target(object).replace(/^pod /, '')} --all-containers`,
    });
  }
  return commands;
}

const SERVER_FIELDS = [
  'managedFields',
  'resourceVersion',
  'uid',
  'creationTimestamp',
  'generation',
  'selfLink',
];
const LAST_APPLIED = 'kubectl.kubernetes.io/last-applied-configuration';

/** The object as YAML without its status and the fields the server sets. */
export function cleanYaml(object: Copyable): string {
  const copy = JSON.parse(JSON.stringify(object)) as Copyable;
  delete copy.status;
  if (copy.metadata) {
    for (const field of SERVER_FIELDS) delete copy.metadata[field];
    if (copy.metadata.annotations) {
      delete copy.metadata.annotations[LAST_APPLIED];
      if (Object.keys(copy.metadata.annotations).length === 0) delete copy.metadata.annotations;
    }
  }
  return dumpYaml(copy);
}
