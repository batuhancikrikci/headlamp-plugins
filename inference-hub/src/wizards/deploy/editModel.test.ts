import { describe, expect, it } from 'vitest';
import { BUILT, HAND_WRITTEN } from '../../resources/eppBuilder.fixtures';
import { GpuNode } from '../../resources/gpu';
import { NO_SPECULATIVE } from '../../resources/speculative';
import { KubeJson } from '../../resources/types';
import { checkFit, withoutEndpoint } from '../../utils/gpuFit';
import {
  buildInferenceService,
  buildLLMInferenceService,
  defaultForm,
  DeployForm,
  validateStep,
} from './deployModel';
import {
  applyFormToEndpoint,
  diffHunks,
  editableContentChanged,
  formChanges,
  formFromEndpoint,
  lineDiff,
  modelChangeError,
  restartsPods,
  writableCopy,
} from './editModel';

/** An LLMInferenceService as it comes back from the API server, with fields the form ignores. */
function liveLlm(): KubeJson {
  return {
    apiVersion: 'serving.kserve.io/v1alpha2',
    kind: 'LLMInferenceService',
    metadata: {
      name: 'qwen3-14b-fp8',
      namespace: 'llm',
      resourceVersion: '4711',
      uid: 'abc',
      generation: 3,
      labels: { 'app.kubernetes.io/managed-by': 'inference-hub', team: 'ml' },
      annotations: { 'serving.kserve.io/stop': 'true', note: 'keep me' },
      managedFields: [{ manager: 'kubectl' }],
    } as KubeJson['metadata'],
    spec: {
      model: { uri: 'hf://Qwen/Qwen3-14B-FP8', name: 'qwen3-14b-fp8' },
      baseRefs: [{ name: 'vllm-defaults' }],
      replicas: 1,
      parallelism: { tensor: 2 },
      router: {
        scheduler: { pool: { spec: { targetPorts: [{ number: 8000 }] } } },
        route: {},
        gateway: { refs: [{ name: 'default-gateway', namespace: 'kube-gateway' }] },
      },
      template: {
        tolerations: [{ key: 'nvidia.com/gpu', operator: 'Exists' }],
        nodeSelector: { 'nvidia.com/gpu.product': 'NVIDIA-L40S' },
        containers: [
          {
            name: 'main',
            image: 'vllm/vllm-openai:v0.30.0',
            env: [
              { name: 'HF_HUB_OFFLINE', value: '1' },
              { name: 'VLLM_ADDITIONAL_ARGS', value: '--max-model-len=32768' },
            ],
            resources: {
              requests: { cpu: '8', memory: '64Gi', 'nvidia.com/gpu': '2' },
              limits: { cpu: '16', memory: '64Gi', 'nvidia.com/gpu': '2' },
            },
          },
          { name: 'sidecar', image: 'busybox' },
        ],
      },
    },
    status: { conditions: [{ type: 'Ready', status: 'True' }] },
  };
}

function liveIsvc(): KubeJson {
  return {
    apiVersion: 'serving.kserve.io/v1beta1',
    kind: 'InferenceService',
    metadata: {
      name: 'gemma',
      namespace: 'llm',
      resourceVersion: '12',
      annotations: { 'serving.kserve.io/deploymentMode': 'Standard' },
    },
    spec: {
      predictor: {
        minReplicas: 1,
        maxReplicas: 1,
        tolerations: [{ key: 'gpu', operator: 'Exists' }],
        model: {
          modelFormat: { name: 'huggingface' },
          storageUri: 'hf://google/gemma-4-26B-A4B-it',
          args: ['--model_name', 'gemma4', '--max_model_len=8192', '--dtype', 'bfloat16'],
          resources: {
            requests: { cpu: '4', memory: '32Gi', 'nvidia.com/gpu': '1' },
            limits: { memory: '32Gi', 'nvidia.com/gpu': '1' },
          },
        },
      },
    },
    status: { url: 'http://gemma.llm' },
  };
}

function edited(live: KubeJson, patch: Partial<DeployForm>) {
  const kind = live.kind as 'LLMInferenceService' | 'InferenceService';
  const { form } = formFromEndpoint(live, kind);
  return applyFormToEndpoint(live, form, { ...form, ...patch });
}

describe('formFromEndpoint', () => {
  it('reads an LLMInferenceService', () => {
    const { form, notes, blocked } = formFromEndpoint(liveLlm(), 'LLMInferenceService', [
      { name: 'qwen3-14b', uri: 'hf://Qwen/Qwen3-14B-FP8' },
    ]);
    expect(blocked).toBeUndefined();
    expect(form).toMatchObject({
      mode: 'llm',
      name: 'qwen3-14b-fp8',
      namespace: 'llm',
      source: 'catalog',
      cacheName: 'qwen3-14b',
      uri: 'hf://Qwen/Qwen3-14B-FP8',
      servedModelName: 'qwen3-14b-fp8',
      profiles: ['vllm-defaults'],
      routing: 'scheduler',
      gatewayName: 'default-gateway',
      gatewayNamespace: 'kube-gateway',
      image: 'vllm/vllm-openai:v0.30.0',
      extraArgs: '--max-model-len=32768',
      gpuResource: 'nvidia.com/gpu',
      gpus: 2,
      cpu: '8',
      memory: '64Gi',
      nodeSelector: { 'nvidia.com/gpu.product': 'NVIDIA-L40S' },
      autoscale: false,
      replicas: 1,
      prefillDecode: false,
    });
    expect(notes).toEqual(
      expect.arrayContaining([
        'Other router and scheduler settings are kept unless you change the routing mode.',
        'Other containers of the pod template are kept.',
        'Other environment variables of the container are kept.',
        'Tolerations, affinity and volumes of the pod template are kept.',
      ])
    );
  });

  it('reads an InferenceService, with both forms of --model_name', () => {
    const { form, notes } = formFromEndpoint(liveIsvc(), 'InferenceService');
    expect(form).toMatchObject({
      mode: 'isvc',
      source: 'custom',
      uri: 'hf://google/gemma-4-26B-A4B-it',
      servedModelName: 'gemma4',
      extraArgs: '--max_model_len=8192 --dtype bfloat16',
      isvcDeploymentMode: 'Standard',
      gpus: 1,
      cpu: '4',
      memory: '32Gi',
      replicas: 1,
      autoscale: false,
    });
    expect(notes).toContain('Tolerations, affinity and volumes of the predictor are kept.');
  });

  it('reads autoscaling', () => {
    const live = liveLlm();
    const spec = live.spec as Record<string, any>;
    delete spec.replicas;
    spec.scaling = { minReplicas: 0, maxReplicas: 4 };
    const source = formFromEndpoint(live, 'LLMInferenceService');
    expect(source.form).toMatchObject({
      autoscale: true,
      minReplicas: 0,
      maxReplicas: 4,
      scalingActuator: 'keda',
      customScaling: false,
    });
    expect(source.notes.join(' ')).toMatch(/KServe does not scale this endpoint/);
    const isvc = liveIsvc();
    (isvc.spec as Record<string, any>).predictor.maxReplicas = 3;
    expect(formFromEndpoint(isvc, 'InferenceService').form).toMatchObject({
      autoscale: true,
      minReplicas: 1,
      maxReplicas: 3,
    });
  });

  it('reads the autoscaler of an LLMInferenceService', () => {
    const live = liveLlm();
    const spec = live.spec as Record<string, any>;
    delete spec.replicas;
    const scaled = edited(live, {
      autoscale: true,
      maxReplicas: 4,
      kedaPrometheus: 'http://prom:9090',
      kedaTarget: 9,
    });
    expect(formFromEndpoint(scaled, 'LLMInferenceService').form).toMatchObject({
      scalingActuator: 'keda',
      kedaPrometheus: 'http://prom:9090',
      kedaTarget: 9,
      customScaling: false,
    });

    spec.scaling = {
      maxReplicas: 4,
      keda: { triggers: [{ type: 'cpu', metadata: { value: '80' } }] },
    };
    const custom = formFromEndpoint(live, 'LLMInferenceService');
    expect(custom.form).toMatchObject({ scalingActuator: 'keda', customScaling: true });
    expect(custom.notes).toContain('The KEDA triggers of spec.scaling.keda are kept.');

    spec.scaling = { maxReplicas: 4, wva: { variantCost: '5', keda: {} } };
    expect(formFromEndpoint(live, 'LLMInferenceService').form).toMatchObject({
      scalingActuator: 'wva',
      wvaActuator: 'keda',
    });
  });

  it('refuses InferenceServices without spec.predictor.model', () => {
    const live = liveIsvc();
    (live.spec as Record<string, any>).predictor = { containers: [{ name: 'kserve-container' }] };
    expect(formFromEndpoint(live, 'InferenceService').blocked).toMatch(/Edit it as YAML/);
  });
});

describe('applyFormToEndpoint', () => {
  it('writes back the same object when nothing changed', () => {
    for (const live of [liveLlm(), liveIsvc()]) {
      expect(edited(live, {})).toEqual(writableCopy(live));
    }
  });

  it('round-trips every object the deploy wizard creates', () => {
    const forms: Array<Partial<DeployForm>> = [
      {},
      { gpus: 2, autoscale: true, minReplicas: 1, maxReplicas: 3 },
      { prefillDecode: true, prefillReplicas: 2, gatewayName: 'gw', gatewayNamespace: 'infra' },
      { routing: 'none', image: 'vllm:custom', extraArgs: '--enable-prefix-caching' },
      { nodeSelector: { pool: 'gpu' }, serviceAccountName: 'hf', profiles: ['a', 'b'] },
      {
        prefillDecode: true,
        extraArgs: '--enable-prefix-caching',
        speculative: {
          ...NO_SPECULATIVE,
          method: 'draft_model',
          cache: 'small',
          storageKey: '0123456789abcdef',
          pvc: 'm-h100',
          extra: '{"draft_tensor_parallel_size":1}',
        },
      },
      { speculative: { ...NO_SPECULATIVE, method: 'mtp', mtpMethod: 'deepseek_mtp', tokens: 1 } },
    ];
    for (const patch of forms) {
      const form: DeployForm = {
        ...defaultForm('llm'),
        name: 'm',
        uri: 'hf://org/model',
        servedModelName: 'org/model',
        source: 'custom',
        ...patch,
      };
      const llm = buildLLMInferenceService(form, 'serving.kserve.io/v1alpha2');
      const back = formFromEndpoint(llm, 'LLMInferenceService').form;
      expect(applyFormToEndpoint(llm, back, back)).toEqual(llm);
      expect(back).toMatchObject(patch);

      const isvc = buildInferenceService({ ...form, mode: 'isvc' }, 'serving.kserve.io/v1beta1');
      const isvcBack = formFromEndpoint(isvc, 'InferenceService').form;
      expect(applyFormToEndpoint(isvc, isvcBack, isvcBack)).toEqual(isvc);
    }
  });

  it('changes only the replicas', () => {
    const before = writableCopy(liveLlm());
    const after = edited(liveLlm(), { replicas: 3 });
    expect((after.spec as Record<string, any>).replicas).toBe(3);
    (after.spec as Record<string, any>).replicas = 1;
    expect(after).toEqual(before);
  });

  it('switches between fixed replicas and autoscaling', () => {
    const scaled = edited(liveLlm(), {
      autoscale: true,
      minReplicas: 1,
      maxReplicas: 4,
      kedaPrometheus: 'http://prom:9090',
    });
    expect(scaled.spec).toMatchObject({
      scaling: {
        minReplicas: 1,
        maxReplicas: 4,
        keda: { triggers: [{ type: 'prometheus', metadata: { threshold: '16' } }] },
      },
    });
    expect((scaled.spec as Record<string, any>).replicas).toBeUndefined();

    const isvc = edited(liveIsvc(), { autoscale: true, minReplicas: 1, maxReplicas: 5 });
    expect((isvc.spec as Record<string, any>).predictor).toMatchObject({
      minReplicas: 1,
      maxReplicas: 5,
    });
  });

  it('keeps the autoscaler settings the form does not show', () => {
    const live = liveLlm();
    const spec = live.spec as Record<string, any>;
    delete spec.replicas;
    spec.scaling = {
      minReplicas: 1,
      maxReplicas: 4,
      keda: { pollingInterval: 15, triggers: [{ type: 'cpu', metadata: { value: '80' } }] },
    };
    // Custom triggers stay when only the range changes.
    const range = edited(live, { maxReplicas: 6 }).spec as Record<string, any>;
    expect(range.scaling).toEqual({ ...spec.scaling, maxReplicas: 6 });
    // Replacing them keeps the other KEDA settings.
    const replaced = edited(live, { customScaling: false, kedaPrometheus: 'http://prom:9090' })
      .spec as Record<string, any>;
    expect(replaced.scaling.keda.pollingInterval).toBe(15);
    expect(replaced.scaling.keda.triggers).toHaveLength(1);
    expect(replaced.scaling.keda.triggers[0].type).toBe('prometheus');
    // Switching to the workload variant autoscaler drops the KEDA triggers.
    const wva = edited(live, { scalingActuator: 'wva' }).spec as Record<string, any>;
    expect(wva.scaling).toEqual({ minReplicas: 1, maxReplicas: 4, wva: { hpa: {} } });

    spec.scaling = { minReplicas: 1, maxReplicas: 4, wva: { variantCost: '5', hpa: {} } };
    const actuator = edited(live, { wvaActuator: 'keda' }).spec as Record<string, any>;
    expect(actuator.scaling.wva).toEqual({ variantCost: '5', keda: {} });
  });

  it('reads and edits the llm-d scheduler settings field by field', () => {
    const live = liveLlm();
    const spec = live.spec as Record<string, any>;
    spec.router.scheduler = {
      replicas: 2,
      labels: { team: 'ml' },
      config: { ref: { name: 'epp', key: 'config.yaml' } },
      template: { containers: [{ name: 'main', resources: { requests: { cpu: '2' } } }] },
    };
    const { form, notes } = formFromEndpoint(live, 'LLMInferenceService');
    expect(form).toMatchObject({
      schedulerStrategy: 'configMap',
      schedulerConfigMap: 'epp',
      schedulerConfigKey: 'config.yaml',
      schedulerReplicas: 2,
      schedulerCpu: '2',
    });
    expect(notes).toContain(
      'Other router and scheduler settings are kept unless you change the routing mode.'
    );

    const replicas = edited(live, { schedulerReplicas: 0 }).spec as Record<string, any>;
    expect(replicas.router.scheduler).toEqual({
      labels: { team: 'ml' },
      config: { ref: { name: 'epp', key: 'config.yaml' } },
      template: { containers: [{ name: 'main', resources: { requests: { cpu: '2' } } }] },
    });

    const load = edited(live, { schedulerStrategy: 'load', eppVersion: '0.9.0', schedulerCpu: '' })
      .spec as Record<string, any>;
    expect(load.router.scheduler.config.inline.schedulingProfiles[0].plugins[0]).toEqual({
      pluginRef: 'active-request-scorer',
    });
    expect(load.router.scheduler.template).toBeUndefined();
    expect(load.router.scheduler.labels).toEqual({ team: 'ml' });
    expect(formFromEndpoint({ ...live, spec: load }, 'LLMInferenceService').form).toMatchObject({
      schedulerStrategy: 'load',
    });

    const pool = edited(live, { schedulerPool: 'shared' }).spec as Record<string, any>;
    expect(pool.router.scheduler).toEqual({
      labels: { team: 'ml' },
      pool: { ref: { name: 'shared' } },
    });
  });

  it('reads a prefix cache + load config written by hand and writes it for the release', () => {
    const live = liveLlm();
    (live.spec as any).router.scheduler = { config: { inline: HAND_WRITTEN } };
    const { form } = formFromEndpoint(live, 'LLMInferenceService');
    expect(form.schedulerStrategy).toBe('hybrid');
    expect(form.schedulerPlugins.scorers.map(s => s.weight)).toEqual([2, 5]);
    // Nothing changed: the config stays as it was written.
    expect(applyFormToEndpoint(live, form, form)).toEqual(writableCopy(live));

    const plugins = {
      ...form.schedulerPlugins,
      scorers: form.schedulerPlugins.scorers.map(s => ({ ...s, weight: 1 })),
    };
    const inline = (edited(live, { eppVersion: '0.9.0', schedulerPlugins: plugins }).spec as any)
      .router.scheduler.config.inline;
    expect(inline.apiVersion).toBe('llm-d.ai/v1alpha1');
    expect(inline.schedulingProfiles[0].plugins).toEqual([
      { pluginRef: 'prefix-cache-scorer', weight: 1 },
      { pluginRef: 'load-aware-scorer', weight: 1 },
      { pluginRef: 'max-score-picker' },
    ]);
    expect(inline.plugins).toContainEqual({
      type: 'load-aware-scorer',
      parameters: { threshold: 5 },
    });
  });

  it('reads a config of other plugins into the builder and saves it for the release', () => {
    const live = liveLlm();
    const old = { ...BUILT, apiVersion: 'inference.networking.x-k8s.io/v1alpha1' };
    (live.spec as any).router.scheduler = { config: { inline: old } };
    const { form } = formFromEndpoint(live, 'LLMInferenceService');
    expect(form.schedulerStrategy).toBe('builder');
    expect(applyFormToEndpoint(live, form, form)).toEqual(writableCopy(live));

    const plugins = {
      ...form.schedulerPlugins,
      scorers: form.schedulerPlugins.scorers.map(s => ({ ...s, weight: 1 })),
    };
    const scheduler = (edited(live, { eppVersion: '1.1.0', schedulerPlugins: plugins }).spec as any)
      .router.scheduler;
    expect(scheduler.config.inline.apiVersion).toBe('llm-d.ai/v1');
    expect(scheduler.config.inline.plugins).toContainEqual(
      old.plugins.find(p => p.type === 'prefix-cache-affinity-filter')
    );
    // session-affinity-scorer is experimental in llm-d router 1.1.
    expect(scheduler.template.containers[0].args).toEqual(['--allow-experimental-plugins']);
  });

  it('reads and switches flow control of a template config', () => {
    const live = liveLlm();
    (live.spec as Record<string, any>).router.scheduler = {};
    const on = edited(live, { schedulerStrategy: 'load', eppVersion: '0.10.0', flowControl: true })
      .spec as Record<string, any>;
    expect(on.router.scheduler.config.inline.featureGates).toEqual(['flowControl']);
    const read = formFromEndpoint({ ...live, spec: on }, 'LLMInferenceService').form;
    expect(read).toMatchObject({ schedulerStrategy: 'load', flowControl: true });
    const shorter = edited({ ...live, spec: on }, { queueTtl: 30, eppVersion: '0.10.0' })
      .spec as Record<string, any>;
    expect(shorter.router.scheduler.config.inline.flowControl.defaultRequestTTL).toBe('30s');
    expect(formFromEndpoint({ ...live, spec: shorter }, 'LLMInferenceService').form.queueTtl).toBe(
      30
    );
    const off = edited({ ...live, spec: on }, { flowControl: false, eppVersion: '0.10.0' })
      .spec as Record<string, any>;
    expect(off.router.scheduler.config.inline.featureGates).toBeUndefined();
    // Without the release the config cannot be written again, so the switch is refused.
    const { form: unknown } = formFromEndpoint({ ...live, spec: on }, 'LLMInferenceService');
    expect(validateStep('serving', { ...unknown, flowControl: false }, unknown)).toHaveProperty(
      'flowControl'
    );
  });

  it('adds the flag for experimental plugins, also when only KServe changed', () => {
    const live = liveLlm();
    (live.spec as Record<string, any>).router.scheduler = {};
    const on = { schedulerStrategy: 'load', flowControl: true, teamFromClass: true } as const;
    const old = edited(live, { ...on, eppVersion: '0.9.0' });
    const schedulerOf = (o: KubeJson) => (o.spec as Record<string, any>).router.scheduler;
    expect(schedulerOf(old).template).toBeUndefined();
    const read = formFromEndpoint(old, 'LLMInferenceService');
    expect(read.form.teamFromClass).toBe(true);
    // KServe was upgraded: the same form now adds the flag.
    const upgraded = edited(old, { eppVersion: '0.10.0' });
    expect(schedulerOf(upgraded).template.containers).toEqual([
      { name: 'main', args: ['--allow-experimental-plugins'] },
    ]);
    expect(schedulerOf(edited(upgraded, { eppVersion: '0.10.0' }))).toEqual(schedulerOf(upgraded));
    const off = edited(upgraded, { eppVersion: '0.10.0', teamFromClass: false });
    expect(schedulerOf(off).template).toBeUndefined();
  });

  it('reads the limit per server back and returns to the default detector', () => {
    const live = liveLlm();
    (live.spec as Record<string, any>).router.scheduler = {};
    const on = { schedulerStrategy: 'load', flowControl: true, eppVersion: '0.9.0' } as const;
    const limited = edited(live, { ...on, saturation: 'concurrency', maxConcurrency: 24 });
    const inline = (o: KubeJson) => (o.spec as Record<string, any>).router.scheduler.config.inline;
    expect(inline(limited).flowControl.saturationDetector.pluginRef).toBe('concurrency-detector');
    const { form } = formFromEndpoint(limited, 'LLMInferenceService');
    expect(form).toMatchObject({ saturation: 'concurrency', maxConcurrency: 24 });
    const usual = edited(limited, { eppVersion: '0.9.0', saturation: 'utilization' });
    expect(inline(usual).flowControl).not.toHaveProperty('saturationDetector');
  });

  it('reads the waiting requests back with the running ones in the vLLM arguments', () => {
    const live = liveLlm();
    (live.spec as Record<string, any>).router.scheduler = {};
    const on = { schedulerStrategy: 'load', flowControl: true, eppVersion: '0.9.0' } as const;
    const queued = edited(live, {
      ...on,
      saturation: 'queue',
      queueDepth: 2,
      extraArgs: '--max-num-seqs 16',
    });
    const spec = queued.spec as Record<string, any>;
    expect(spec.router.scheduler.config.inline.flowControl.saturationDetector.pluginRef).toBe(
      'utilization-detector'
    );
    expect(spec.template.containers[0].env).toContainEqual({
      name: 'VLLM_ADDITIONAL_ARGS',
      value: '--max-num-seqs 16',
    });
    const { form } = formFromEndpoint(queued, 'LLMInferenceService');
    expect(form).toMatchObject({
      saturation: 'queue',
      queueDepth: 2,
      extraArgs: '--max-num-seqs 16',
    });
    expect(restartsPods(form, { ...form, queueDepth: 1 })).toBe(false);
    expect(restartsPods(form, { ...form, extraArgs: '--max-num-seqs 8' })).toBe(true);
  });

  it('adds the precise routing environment once', () => {
    const live = liveLlm();
    (live.spec as Record<string, any>).router.scheduler = {};
    const after = edited(live, { schedulerStrategy: 'precise', eppVersion: '1.0.0' })
      .spec as Record<string, any>;
    const names = after.template.containers[0].env.map((e: { name: string }) => e.name);
    expect(names).toEqual(['HF_HUB_OFFLINE', 'VLLM_ADDITIONAL_ARGS', 'POD_IP', 'PYTHONHASHSEED']);
    expect(after.router.scheduler.config.inline.apiVersion).toBe('llm-d.ai/v1');
  });

  it('changes the GPUs, tensor parallelism and resources, keeping other limits', () => {
    const after = edited(liveLlm(), { gpus: 4, memory: '128Gi' }).spec as Record<string, any>;
    expect(after.parallelism).toEqual({ tensor: 4 });
    expect(after.template.containers[0].resources).toEqual({
      requests: { cpu: '8', memory: '128Gi', 'nvidia.com/gpu': '4' },
      limits: { cpu: '16', memory: '128Gi', 'nvidia.com/gpu': '4' },
    });
    const single = edited(liveLlm(), { gpus: 1 }).spec as Record<string, any>;
    expect(single.parallelism).toBeUndefined();
  });

  it('changes the extra arguments without touching other env vars', () => {
    const env = (edited(liveLlm(), { extraArgs: '--max-model-len=8192' }).spec as any).template
      .containers[0].env;
    expect(env).toEqual([
      { name: 'HF_HUB_OFFLINE', value: '1' },
      { name: 'VLLM_ADDITIONAL_ARGS', value: '--max-model-len=8192' },
    ]);
    const cleared = (edited(liveLlm(), { extraArgs: '' }).spec as any).template.containers[0].env;
    expect(cleared).toEqual([{ name: 'HF_HUB_OFFLINE', value: '1' }]);
  });

  it('keeps custom router settings when only the gateway changes', () => {
    const router = (
      edited(liveLlm(), { gatewayName: 'other', gatewayNamespace: '' }).spec as Record<string, any>
    ).router;
    expect(router.scheduler).toEqual({ pool: { spec: { targetPorts: [{ number: 8000 }] } } });
    expect(router.gateway).toEqual({ refs: [{ name: 'other' }] });
  });

  it('rebuilds or removes the router when the routing mode changes', () => {
    expect((edited(liveLlm(), { routing: 'none' }).spec as any).router).toBeUndefined();
    expect((edited(liveLlm(), { routing: 'route' }).spec as any).router).toEqual({
      route: {},
      gateway: { refs: [{ name: 'default-gateway', namespace: 'kube-gateway' }] },
    });
  });

  it('adds and removes the prefill pool', () => {
    const withPrefill = edited(liveLlm(), { prefillDecode: true, prefillReplicas: 2 }).spec as any;
    expect(withPrefill.prefill).toMatchObject({ replicas: 2, parallelism: { tensor: 2 } });
    const live = liveLlm();
    (live.spec as any).prefill = withPrefill.prefill;
    expect((edited(live, { prefillDecode: false }).spec as any).prefill).toBeUndefined();
    expect((edited(live, { prefillReplicas: 3 }).spec as any).prefill.replicas).toBe(3);
  });

  it('adds, reads back and removes speculative decoding in the decode pods only', () => {
    const live = liveLlm();
    (live.metadata.annotations as Record<string, string>)['serving.kserve.io/nodegroup'] = 'h100';
    (live.spec as any).prefill = { template: { containers: [{ name: 'main' }] } };
    const speculative = {
      ...NO_SPECULATIVE,
      method: 'eagle3' as const,
      cache: 'qwen3-14b-eagle3',
      storageKey: 'fedcba9876543210',
      pvc: 'qwen3-14b-fp8-h100',
    };
    const on = edited(live, { speculative });
    const spec = on.spec as any;
    const main = spec.template.containers[0];
    expect(main.env).toEqual([
      { name: 'HF_HUB_OFFLINE', value: '1' },
      {
        name: 'VLLM_ADDITIONAL_ARGS',
        value: `--max-model-len=32768 --speculative-config '{"method":"eagle3","model":"/mnt/speculator/qwen3-14b-eagle3","num_speculative_tokens":3}'`,
      },
    ]);
    expect(main.volumeMounts).toEqual([
      {
        name: 'speculator-model',
        mountPath: '/mnt/speculator/qwen3-14b-eagle3',
        subPath: 'models/fedcba9876543210',
        readOnly: true,
      },
    ]);
    expect(spec.template.volumes).toEqual([
      { name: 'speculator-model', persistentVolumeClaim: { claimName: 'qwen3-14b-fp8-h100' } },
    ]);
    expect(spec.template.containers[1]).toEqual({ name: 'sidecar', image: 'busybox' });
    expect(spec.prefill.template).toEqual({ containers: [{ name: 'main' }] });

    const { form } = formFromEndpoint(on, 'LLMInferenceService');
    expect(form).toMatchObject({
      speculative,
      nodeGroup: 'h100',
      extraArgs: '--max-model-len=32768',
    });
    expect(restartsPods(form, { ...form, speculative: { ...speculative, tokens: 5 } })).toBe(true);

    const off = applyFormToEndpoint(on, form, { ...form, speculative: NO_SPECULATIVE });
    expect(off).toEqual(writableCopy(live));
  });

  it('keeps labels, annotations (including stop) and the resourceVersion', () => {
    const after = edited(liveLlm(), { replicas: 2, uri: 'hf://Qwen/Qwen3-14B' });
    expect(after.metadata).toMatchObject({
      resourceVersion: '4711',
      labels: { team: 'ml' },
      annotations: { 'serving.kserve.io/stop': 'true', note: 'keep me' },
    });
    expect((after as any).status).toBeUndefined();
    expect((after.metadata as any).managedFields).toBeUndefined();
  });

  it('never changes the model, and keeps --model_name when the arguments change', () => {
    for (const live of [liveLlm(), liveIsvc()]) {
      expect(
        edited(live, { uri: 'hf://other/model', servedModelName: 'other', source: 'custom' })
      ).toEqual(writableCopy(live));
    }
    const model = (edited(liveIsvc(), { extraArgs: '--dtype half --model_name=evil' }).spec as any)
      .predictor.model;
    expect(model.args).toEqual(['--model_name=gemma4', '--dtype', 'half']);
    expect((edited(liveIsvc(), { replicas: 2 }).spec as any).predictor.model.args).toEqual(
      (liveIsvc().spec as any).predictor.model.args
    );
  });

  it('gives back InferenceService arguments with spaces and JSON exactly', () => {
    const live = liveIsvc();
    const spec = '--speculative-config={"method":"mtp","num_speculative_tokens":3}';
    const kwargs = '--chat-template-kwargs={"enable_thinking": false}';
    (live.spec as any).predictor.model.args = ['--model_name=gemma4', spec, kwargs, "--x=it's"];
    const { form } = formFromEndpoint(live, 'InferenceService');
    expect(form.extraArgs).toBe(
      `--speculative-config='{"method":"mtp","num_speculative_tokens":3}' ` +
        `--chat-template-kwargs='{"enable_thinking": false}' --x='it'\\''s'`
    );
    // Removing one argument keeps the others as they were.
    const model = (
      edited(live, { extraArgs: form.extraArgs.replace(` --x='it'\\''s'`, '') }).spec as any
    ).predictor.model;
    expect(model.args).toEqual(['--model_name=gemma4', spec, kwargs]);
  });
});

describe('modelChangeError', () => {
  it('rejects edits that change the model of an endpoint', () => {
    const llm = liveLlm();
    const otherUri = JSON.parse(JSON.stringify(llm));
    otherUri.spec.model.uri = 'hf://Qwen/Qwen3-32B';
    const otherName = JSON.parse(JSON.stringify(llm));
    otherName.spec.model.name = 'renamed';
    const replicas = JSON.parse(JSON.stringify(llm));
    replicas.spec.replicas = 3;
    expect(modelChangeError(llm, otherUri)).toMatch(/cannot change \(qwen3-14b-fp8\)/);
    expect(modelChangeError(llm, otherName)).toBeDefined();
    expect(modelChangeError(llm, replicas)).toBeUndefined();

    const isvc = liveIsvc();
    const renamed = JSON.parse(JSON.stringify(isvc));
    renamed.spec.predictor.model.args = ['--model_name=other'];
    const sameName = JSON.parse(JSON.stringify(isvc));
    sameName.spec.predictor.model.args = ['--model_name=gemma4'];
    expect(modelChangeError(isvc, renamed)).toBeDefined();
    expect(modelChangeError(isvc, sameName)).toBeUndefined();
  });
});

describe('review helpers', () => {
  it('describes the changes and whether pods restart', () => {
    const { form } = formFromEndpoint(liveLlm(), 'LLMInferenceService');
    const next = { ...form, replicas: 2 };
    expect(formChanges(form, next)).toEqual([{ label: 'Replicas', from: '1', to: '2' }]);
    expect(restartsPods(form, next)).toBe(false);
    expect(restartsPods(form, { ...form, image: 'vllm:new' })).toBe(true);
  });

  it('does not validate fields the API server already accepted', () => {
    const { form } = formFromEndpoint(liveIsvc(), 'InferenceService');
    const noCpu = { ...form, cpu: '' };
    expect(validateStep('resources', noCpu).cpu).toBeDefined();
    expect(validateStep('resources', noCpu, noCpu).cpu).toBeUndefined();
    expect(validateStep('resources', { ...noCpu, cpu: 'x' }, noCpu).cpu).toBeDefined();
  });

  it('diffs lines and keeps context around the changes', () => {
    const lines = lineDiff('a\nb\nc\nd\ne\nf\ng\nh', 'a\nb\nc\nX\ne\nf\ng\nh');
    expect(lines.filter(l => l.kind !== 'same')).toEqual([
      { kind: 'remove', text: 'd' },
      { kind: 'add', text: 'X' },
    ]);
    const hunks = diffHunks(lines, 1);
    expect(hunks.map(l => l && l.text)).toEqual(['c', 'd', 'X', 'e']);
    expect(diffHunks(lineDiff('a', 'a'))).toEqual([]);
  });
});

describe('withoutEndpoint', () => {
  it('frees the GPUs of the edited endpoint for the placement check', () => {
    const node: GpuNode = {
      name: 'gpu-1',
      ready: true,
      unschedulable: false,
      migCapable: false,
      sharing: 'exclusive',
      resources: [{ name: 'nvidia.com/gpu', capacity: 2, allocatable: 2, requested: 2 }],
      workloads: [
        {
          namespace: 'llm',
          pod: 'qwen-0',
          node: 'gpu-1',
          requests: { 'nvidia.com/gpu': 2 },
          endpoint: { kind: 'LLMInferenceService', name: 'qwen' },
        },
      ],
      draDevices: [],
      labels: {},
    };
    const req = { resource: 'nvidia.com/gpu', gpusPerReplica: 2, replicas: 1 };
    expect(checkFit([node], req).fits).toBe(false);
    const freed = withoutEndpoint([node], {
      kind: 'LLMInferenceService',
      name: 'qwen',
      namespace: 'llm',
    });
    expect(checkFit(freed, req).fits).toBe(true);
    expect(
      withoutEndpoint([node], { kind: 'LLMInferenceService', name: 'qwen', namespace: 'other' })[0]
    ).toBe(node);
  });
});

describe('editableContentChanged', () => {
  it('ignores status updates and bookkeeping fields', () => {
    const before = liveLlm();
    const after = JSON.parse(JSON.stringify(before));
    after.metadata.resourceVersion = '999';
    after.metadata.managedFields = [{ manager: 'kserve' }];
    after.status = { conditions: [{ type: 'Ready', status: 'False' }] };
    expect(editableContentChanged(before, after)).toBe(false);
  });

  it('notices changes to the spec, labels and annotations', () => {
    const spec = JSON.parse(JSON.stringify(liveLlm()));
    spec.spec.replicas = 7;
    expect(editableContentChanged(liveLlm(), spec)).toBe(true);
    const labels = JSON.parse(JSON.stringify(liveLlm()));
    labels.metadata.labels = { ...(labels.metadata.labels || {}), team: 'b' };
    expect(editableContentChanged(liveLlm(), labels)).toBe(true);
  });
});
