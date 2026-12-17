import { describe, expect, it } from 'vitest';
import { shellWords } from '../utils/args';
import { cacheLocations, LocalModelNodeJson, storageKey } from './catalog';
import {
  applySpeculatorVolume,
  downloadsIn,
  helperBlocked,
  NO_SPECULATIVE,
  readSpeculative,
  speculativeConfig,
  speculativeError,
  SpeculativeSettings,
  withHelper,
  withSpeculativeArgs,
} from './speculative';

const main = { name: 'qwen3-32b', uri: 'hf://Qwen/Qwen3-32B', nodeGroups: ['h100', 'l40s'] };
const eagle = {
  name: 'qwen3-32b-eagle3',
  uri: 'hf://RedHatAI/Qwen3-32B-speculator.eagle3',
  nodeGroups: ['h100'],
};
const eagleSettings: SpeculativeSettings = withHelper(
  { ...NO_SPECULATIVE, method: 'eagle3', tokens: 3 },
  main,
  eagle,
  'h100'
);

function node(name: string, group: string, status?: string): LocalModelNodeJson {
  return {
    apiVersion: 'serving.kserve.io/v1alpha1',
    kind: 'LocalModelNode',
    metadata: { name },
    spec: { localModels: [{ modelName: eagle.name, nodeGroup: group }] },
    status: status ? { modelStatus: { [eagle.name]: status as any } } : {},
  };
}

describe('cache directory', () => {
  it('is the start of the SHA-256 of the URI as written', () => {
    expect(storageKey('hf://Qwen/Qwen3-32B')).toBe('551f5a10bdcc65f3');
    expect(storageKey('hf://Qwen/Qwen3-32B/')).toBe('506e4d1b0134c22e');
    expect(storageKey('')).toBe('');
  });

  it('lies on the disk of every node group and in the PVC of the namespace', () => {
    const groups = [
      {
        apiVersion: 'serving.kserve.io/v1alpha1',
        kind: 'LocalModelNodeGroup',
        metadata: { name: 'h100' },
        spec: { persistentVolumeSpec: { local: { path: '/mnt/nvme/' } } },
      },
    ];
    const entry = { name: main.name, nodeGroups: main.nodeGroups, storageKey: '551f5a10bdcc65f3' };
    expect(cacheLocations(entry, groups)).toEqual([
      {
        nodeGroup: 'h100',
        nodePath: '/mnt/nvme/models/551f5a10bdcc65f3',
        pvc: 'qwen3-32b-h100',
        pvcUri: 'pvc://qwen3-32b-h100/models/551f5a10bdcc65f3',
      },
      {
        nodeGroup: 'l40s',
        nodePath: undefined,
        pvc: 'qwen3-32b-l40s',
        pvcUri: 'pvc://qwen3-32b-l40s/models/551f5a10bdcc65f3',
      },
    ]);
  });
});

describe('speculative arguments', () => {
  it('reads the helper model through the PVC of the main model', () => {
    expect(eagleSettings).toMatchObject({
      cache: eagle.name,
      storageKey: storageKey(eagle.uri),
      pvc: 'qwen3-32b-h100',
    });
    expect(speculativeConfig(eagleSettings)).toEqual({
      method: 'eagle3',
      model: '/mnt/speculator/qwen3-32b-eagle3',
      num_speculative_tokens: 3,
    });
  });

  it('merges into the extra arguments in single quotes, replacing an earlier config', () => {
    const args = withSpeculativeArgs(
      `--max-model-len=32768 --speculative-config '{"method":"ngram"}' --enforce-eager`,
      { ...eagleSettings, extra: '{"draft_tensor_parallel_size":1,"method":"x"}' }
    );
    expect(args).toBe(
      `--max-model-len=32768 --speculative-config '{"draft_tensor_parallel_size":1,"method":"eagle3","model":"/mnt/speculator/qwen3-32b-eagle3","num_speculative_tokens":3}' --enforce-eager`
    );
    // The words vLLM gets once the preset's shell has read the variable.
    expect(JSON.parse(shellWords(args)[2])).toMatchObject({ method: 'eagle3' });
    expect(withSpeculativeArgs(args, NO_SPECULATIVE)).toBe('--max-model-len=32768 --enforce-eager');
  });

  it('writes the methods without a model', () => {
    const ngram = { ...NO_SPECULATIVE, method: 'ngram' as const, tokens: 4 };
    expect(speculativeConfig(ngram)).toEqual({
      method: 'ngram',
      num_speculative_tokens: 4,
      prompt_lookup_max: 4,
      prompt_lookup_min: 2,
    });
    const mtp = { ...NO_SPECULATIVE, method: 'mtp' as const, mtpMethod: 'deepseek_mtp', tokens: 1 };
    expect(speculativeConfig(mtp)).toEqual({ method: 'deepseek_mtp', num_speculative_tokens: 1 });
    expect(speculativeError({ ...ngram, lookupMin: 5 })).toMatch(/lookup window/);
    expect(speculativeError({ ...mtp, extra: '[1]' })).toMatch(/JSON object/);
    expect(speculativeError({ ...eagleSettings, pvc: '' })).toMatch(/Pick a draft/);
    expect(speculativeError(eagleSettings, 'Not downloaded')).toBe('Not downloaded');
    expect(speculativeError(ngram, 'Not downloaded')).toBeUndefined();
  });
});

describe('volume and read-back', () => {
  it('adds the mount and volume, reads them back and removes them', () => {
    const template: Record<string, any> = {
      containers: [{ name: 'main', volumeMounts: [{ name: 'shm', mountPath: '/dev/shm' }] }],
      volumes: [{ name: 'shm', emptyDir: { medium: 'Memory' } }],
    };
    applySpeculatorVolume(template, eagleSettings);
    expect(template.containers[0].volumeMounts[1]).toEqual({
      name: 'speculator-model',
      mountPath: '/mnt/speculator/qwen3-32b-eagle3',
      subPath: `models/${storageKey(eagle.uri)}`,
      readOnly: true,
    });
    expect(template.volumes[1]).toEqual({
      name: 'speculator-model',
      persistentVolumeClaim: { claimName: 'qwen3-32b-h100' },
    });

    const args = withSpeculativeArgs('--max-model-len=32768', eagleSettings);
    expect(readSpeculative(args, template)).toEqual({
      settings: eagleSettings,
      extraArgs: '--max-model-len=32768',
    });

    applySpeculatorVolume(template, NO_SPECULATIVE);
    expect(template.containers[0].volumeMounts).toEqual([{ name: 'shm', mountPath: '/dev/shm' }]);
    expect(template.volumes).toEqual([{ name: 'shm', emptyDir: { medium: 'Memory' } }]);
  });

  it('keeps configs the form cannot show in the extra arguments', () => {
    const ngram = `--speculative-config '{"method":"ngram","num_speculative_tokens":4,"prompt_lookup_max":5,"prompt_lookup_min":1,"disable_by_batch_size":8}'`;
    expect(readSpeculative(ngram, {}).settings).toMatchObject({
      method: 'ngram',
      lookupMax: 5,
      lookupMin: 1,
      extra: '{"disable_by_batch_size":8}',
    });
    expect(
      readSpeculative(
        `--speculative-config '{"method":"qwen3_next_mtp","num_speculative_tokens":2}'`,
        {}
      ).settings
    ).toMatchObject({ method: 'mtp', mtpMethod: 'qwen3_next_mtp' });
    for (const text of [
      `--speculative-config '{"method":"medusa","num_speculative_tokens":2}'`,
      `--speculative-config '{"method":"eagle3","model":"/models/x","num_speculative_tokens":2}'`,
      `--speculative-config 'not json'`,
    ]) {
      expect(readSpeculative(text, {})).toEqual({ settings: NO_SPECULATIVE, extraArgs: text });
    }
  });
});

describe('helper model checks', () => {
  it('needs a cached main model and the node group of the main model', () => {
    const nodes = [node('a', 'h100', 'ModelDownloaded'), node('b', 'h100'), node('c', 'l40s')];
    expect(downloadsIn(nodes, eagle.name, 'h100')).toEqual({ nodes: 2, downloaded: 1 });
    expect(helperBlocked(undefined, eagle, 'h100', nodes)).toMatch(/not from the catalog/);
    expect(helperBlocked(main, main, 'h100', nodes)).toMatch(/main model/);
    expect(helperBlocked(main, eagle, 'l40s', nodes)).toMatch(/Not cached on node group l40s/);
    expect(helperBlocked(main, eagle, 'h100', nodes)).toBeUndefined();
    expect(helperBlocked(main, eagle, 'h100', [node('b', 'h100')])).toMatch(/Not downloaded/);
    // Without access to the nodes the download is not checked.
    expect(helperBlocked(main, eagle, 'h100', undefined)).toBeUndefined();
  });
});
