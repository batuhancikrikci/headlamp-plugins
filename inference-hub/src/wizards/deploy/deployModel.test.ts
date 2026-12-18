import {
  builtPlugin,
  HYBRID_PLUGINS,
  LOAD_AWARE_SCORER,
  PluginSet,
  pluginSetBody,
  PREFIX_SCORER,
} from '../../resources/eppBuilder';
import { NO_SPECULATIVE } from '../../resources/speculative';
import {
  buildObjects,
  defaultForm,
  DeployForm,
  describeScheduler,
  endpointOf,
  lowerKedaTarget,
  schedulerConfigFor,
  serverLimit,
  suggestName,
  suggestServedName,
  totalGpus,
  validateStep,
  validateUri,
  withFlowLimit,
} from './deployModel';

function form(patch: Partial<DeployForm> = {}): DeployForm {
  return {
    ...defaultForm('ai'),
    source: 'custom',
    uri: 'hf://Qwen/Qwen2.5-7B-Instruct',
    servedModelName: 'Qwen/Qwen2.5-7B-Instruct',
    name: 'qwen2-5-7b-instruct',
    ...patch,
  };
}

const V = {
  llm: 'serving.kserve.io/v1alpha2',
  isvc: 'serving.kserve.io/v1beta1',
  cache: 'serving.kserve.io/v1alpha1',
};

describe('suggestions', () => {
  it('derives resource and served names', () => {
    expect(suggestName('Qwen/Qwen2.5-7B-Instruct')).toBe('qwen25-7b-instruct');
    // Dots are removed, not replaced.
    expect(suggestName('Qwen/Qwen3.8-27B')).toBe('qwen38-27b');
    expect(suggestName('mistralai/Mistral-Small-3.2-24B-Instruct-2506')).toBe(
      'mistral-small-32-24b-instruct-2506'
    );
    expect(suggestName('ibm-granite/granite_3.3 8b')).toBe('granite-33-8b');
    const long = suggestName('meta-llama/Meta-Llama-3.1-70B-Instruct-FP8-dynamic-extra-long-name');
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long).toMatch(/^[a-z][-a-z0-9]*[a-z0-9]$/);
    expect(suggestName('1234')).toBe('model');
    expect(suggestServedName('hf://Qwen/Qwen3.5-2B')).toBe('qwen35-2b');
    expect(suggestServedName('hf://Qwen/Qwen3.5-122B-A10B-FP8')).toBe('qwen35-122b-a10b-fp8');
    expect(suggestServedName('hf://google/gemma-4-26B-A4B-it@main')).toBe('gemma-4-26b-a4b-it');
    expect(suggestServedName('hf://meta-llama/Llama-3.1-8B-Instruct')).toBe('llama-31-8b-instruct');
    expect(suggestServedName('s3://bucket/models/Llama-3.1-8B/')).toBe('llama-31-8b');
    expect(suggestServedName('pvc://models/granite-8b')).toBe('granite-8b');
    expect(suggestServedName('oci://quay.io/org/modelcar:1.0')).toBe('modelcar');
    expect(suggestServedName('hf://org/Model_Name v2')).toBe('model-name-v2');
  });
});

describe('validation', () => {
  it('checks URIs', () => {
    expect(validateUri('hf://Qwen/Qwen2.5-7B')).toBeUndefined();
    expect(validateUri('pvc://my-pvc/path')).toBeUndefined();
    expect(validateUri('hf://Qwen')).toMatch(/organization/);
    expect(validateUri('ftp://x/y')).toMatch(/Use one of/);
    expect(validateUri('')).toMatch(/Enter/);
  });

  it('reports errors per step', () => {
    expect(validateStep('source', form())).toEqual({});
    expect(validateStep('source', form({ name: 'Bad_Name' }))).toHaveProperty('name');
    expect(validateStep('source', form({ source: 'catalog', cacheName: '' }))).toHaveProperty(
      'cacheName'
    );
    expect(
      validateStep(
        'source',
        form({ addToCatalog: true, catalogModelSize: '', catalogNodeGroups: [] })
      )
    ).toMatchObject({
      catalogModelSize: expect.any(String),
      catalogNodeGroups: expect.any(String),
    });
    expect(validateStep('resources', form({ cpu: 'lots', gpus: -1 }))).toMatchObject({
      cpu: expect.any(String),
      gpus: expect.any(String),
    });
    expect(
      validateStep('scaling', form({ autoscale: true, minReplicas: 3, maxReplicas: 2 }))
    ).toHaveProperty('maxReplicas');
    expect(validateStep('review', form())).toEqual({});
  });
});

describe('LLMInferenceService generation', () => {
  it('builds a scheduler-routed service with resources and tensor parallelism', () => {
    const [llm] = buildObjects(
      form({ gpus: 2, profiles: ['long-context'], extraArgs: '--max-model-len=32768' }),
      V
    );
    expect(llm).toEqual({
      apiVersion: 'serving.kserve.io/v1alpha2',
      kind: 'LLMInferenceService',
      metadata: {
        name: 'qwen2-5-7b-instruct',
        namespace: 'ai',
        labels: { 'app.kubernetes.io/managed-by': 'inference-hub' },
      },
      spec: {
        model: { uri: 'hf://Qwen/Qwen2.5-7B-Instruct', name: 'Qwen/Qwen2.5-7B-Instruct' },
        baseRefs: [{ name: 'long-context' }],
        replicas: 1,
        parallelism: { tensor: 2 },
        router: { scheduler: {}, route: {}, gateway: {} },
        template: {
          containers: [
            {
              name: 'main',
              env: [{ name: 'VLLM_ADDITIONAL_ARGS', value: '--max-model-len=32768' }],
              resources: {
                requests: { cpu: '4', memory: '32Gi', 'nvidia.com/gpu': '2' },
                limits: { memory: '32Gi', 'nvidia.com/gpu': '2' },
              },
            },
          ],
        },
      },
    });
  });

  it('uses scaling with a KEDA trigger instead of replicas when autoscaling', () => {
    const [llm] = buildObjects(
      form({
        autoscale: true,
        minReplicas: 1,
        maxReplicas: 4,
        kedaPrometheus: ' http://prometheus.monitoring.svc:9090 ',
        kedaTarget: 12,
      }),
      V
    );
    const spec = llm.spec as Record<string, unknown>;
    const pods =
      'namespace="ai",pod=~"qwen2-5-7b-instruct-kserve-.*",pod!~"qwen2-5-7b-instruct-kserve-prefill-.*"';
    expect(spec.scaling).toEqual({
      minReplicas: 1,
      maxReplicas: 4,
      keda: {
        triggers: [
          {
            type: 'prometheus',
            metadata: {
              serverAddress: 'http://prometheus.monitoring.svc:9090',
              query: `sum(vllm:num_requests_running{${pods}}) + sum(vllm:num_requests_waiting{${pods}})`,
              threshold: '12',
            },
          },
        ],
      },
    });
    expect(spec).not.toHaveProperty('replicas');
  });

  it('writes the llm-d scheduler settings', () => {
    const router = (patch: Partial<DeployForm>) =>
      (buildObjects(form(patch), V)[0].spec as Record<string, any>).router;
    expect(router({}).scheduler).toEqual({});
    expect(
      router({
        schedulerStrategy: 'load',
        eppVersion: '1.1.0',
        schedulerReplicas: 2,
        schedulerCpu: '500m',
        schedulerMemory: '1Gi',
      }).scheduler
    ).toEqual({
      config: { inline: expect.objectContaining({ apiVersion: 'llm-d.ai/v1' }) },
      replicas: 2,
      template: {
        containers: [
          {
            name: 'main',
            resources: { requests: { cpu: '500m', memory: '1Gi' }, limits: { memory: '1Gi' } },
          },
        ],
      },
    });
    expect(
      router({ schedulerStrategy: 'configMap', schedulerConfigMap: 'epp', schedulerConfigKey: 'c' })
        .scheduler
    ).toEqual({ config: { ref: { name: 'epp', key: 'c' } } });
    expect(
      router({
        schedulerStrategy: 'custom',
        schedulerConfigYaml: 'apiVersion: llm-d.ai/v1alpha1\nkind: EndpointPickerConfig\n',
      }).scheduler
    ).toEqual({
      config: { inline: { apiVersion: 'llm-d.ai/v1alpha1', kind: 'EndpointPickerConfig' } },
    });
    // An existing pool replaces the scheduler KServe would deploy.
    expect(router({ schedulerPool: 'shared', schedulerReplicas: 3 }).scheduler).toEqual({
      pool: { ref: { name: 'shared' } },
    });
  });

  it('adds the vLLM environment of precise prefix cache routing', () => {
    const [llm] = buildObjects(form({ schedulerStrategy: 'precise', eppVersion: '0.10.0' }), V);
    const env = (llm.spec as Record<string, any>).template.containers[0].env;
    expect(env.map((e: { name: string }) => e.name)).toEqual(['POD_IP', 'PYTHONHASHSEED']);
  });

  it('writes the prefix cache + load config with the weights and thresholds set', () => {
    const scheduler = (patch: Partial<DeployForm>) =>
      (buildObjects(form({ schedulerStrategy: 'hybrid', ...patch }), V)[0].spec as any).router
        .scheduler;
    const plain = scheduler({ eppVersion: '0.9.0' }).config.inline;
    expect(plain).toEqual({
      apiVersion: 'llm-d.ai/v1alpha1',
      kind: 'EndpointPickerConfig',
      ...pluginSetBody(HYBRID_PLUGINS),
    });
    const tuned: PluginSet = {
      ...HYBRID_PLUGINS,
      scorers: [
        { ...builtPlugin(LOAD_AWARE_SCORER, 5), params: { threshold: 5 } },
        builtPlugin(PREFIX_SCORER, 2),
      ],
    };
    const inline = scheduler({ eppVersion: '1.0.0', schedulerPlugins: tuned, flowControl: true })
      .config.inline;
    expect(inline.apiVersion).toBe('llm-d.ai/v1');
    expect(inline.featureGates).toEqual(['flowControl']);
    expect(inline.schedulingProfiles[0].plugins[0]).toEqual({
      pluginRef: 'load-aware-scorer',
      weight: 5,
    });

    const bad = { ...tuned, scorers: [{ ...tuned.scorers[0], weight: -1 }, tuned.scorers[1]] };
    expect(
      validateStep(
        'serving',
        form({ schedulerStrategy: 'hybrid', eppVersion: '0.9.0', schedulerPlugins: bad })
      )
    ).toEqual({ schedulerPlugins: 'The weight of Waiting requests must be a number above 0.' });
    expect(
      validateStep('serving', form({ schedulerStrategy: 'hybrid', eppVersion: '0.9.0' }))
    ).toEqual({});
  });

  it('writes a config built from plugins, with the flag its experimental plugins need', () => {
    const set: PluginSet = {
      ...HYBRID_PLUGINS,
      scorers: [builtPlugin('session-affinity-scorer', 10), builtPlugin('queue-scorer')],
      picker: { ...builtPlugin('random-picker'), params: { maxNumOfEndpoints: 2 } },
    };
    const scheduler = (patch: Partial<DeployForm>) =>
      (
        buildObjects(form({ schedulerStrategy: 'builder', schedulerPlugins: set, ...patch }), V)[0]
          .spec as any
      ).router.scheduler;
    const on11 = scheduler({ eppVersion: '1.1.0' });
    expect(on11.config.inline).toEqual({
      apiVersion: 'llm-d.ai/v1',
      kind: 'EndpointPickerConfig',
      ...pluginSetBody(set),
    });
    expect(on11.template.containers[0].args).toEqual(['--allow-experimental-plugins']);
    // llm-d router 0.9 does not know the flag.
    expect(scheduler({ eppVersion: '0.9.0' }).template).toBeUndefined();
    expect(
      validateStep(
        'serving',
        form({ schedulerStrategy: 'builder', eppVersion: '1.1.0', schedulerPlugins: set })
      )
    ).toEqual({});

    // Flow control brings its own plugins, which the set must not repeat.
    const withDetector: PluginSet = {
      ...set,
      others: [{ ...builtPlugin('utilization-detector'), inProfile: false }],
    };
    const patch = { schedulerStrategy: 'builder' as const, eppVersion: '1.1.0' };
    expect(validateStep('serving', form({ ...patch, schedulerPlugins: withDetector }))).toEqual({});
    expect(
      validateStep('serving', form({ ...patch, schedulerPlugins: withDetector, flowControl: true }))
        .schedulerPlugins
    ).toBe('The wizard adds utilization-detector itself; remove it from the other plugins.');
  });

  it('writes flow control into the template configs only', () => {
    const [llm] = buildObjects(
      form({ schedulerStrategy: 'load', eppVersion: '1.0.0', flowControl: true }),
      V
    );
    expect((llm.spec as Record<string, any>).router.scheduler.config.inline.featureGates).toEqual([
      'flowControl',
    ]);
    expect(describeScheduler(form({ schedulerStrategy: 'load', flowControl: true }))).toBe(
      'Least busy server, flow control (60 s at most)'
    );
    const bad = form({
      schedulerStrategy: 'load',
      eppVersion: '0.9.0',
      flowControl: true,
      queueTtl: 0,
      queueLimits: { critical: 10, standard: 0, batch: 10 },
    });
    expect(validateStep('serving', bad)).toMatchObject({
      queueTtl: expect.any(String),
      queueLimits: expect.any(String),
    });
    expect(validateStep('serving', { ...bad, flowControl: false })).not.toHaveProperty('queueTtl');
    const [plain] = buildObjects(form({ flowControl: true }), V);
    expect((plain.spec as Record<string, any>).router.scheduler).toEqual({});
  });

  it('starts the scheduler with experimental plugins only when it needs them', () => {
    const scheduler = (patch: Partial<DeployForm>) =>
      (
        buildObjects(form({ schedulerStrategy: 'load', flowControl: true, ...patch }), V)[0]
          .spec as Record<string, any>
      ).router.scheduler;
    const keyed = scheduler({ eppVersion: '0.10.0', teamFromClass: true, schedulerCpu: '1' });
    expect(keyed.template.containers).toEqual([
      {
        name: 'main',
        args: ['--allow-experimental-plugins'],
        resources: { requests: { cpu: '1' } },
      },
    ]);
    // 0.9 does not know the flag and would not start with it.
    expect(scheduler({ eppVersion: '0.9.0', teamFromClass: true }).template).toBeUndefined();
    expect(scheduler({ eppVersion: '0.10.0' }).template).toBeUndefined();
  });

  it('limits the requests per server in flow control', () => {
    const on = {
      schedulerStrategy: 'load',
      flowControl: true,
      eppVersion: '0.9.0',
      saturation: 'concurrency',
    } as const;
    expect(validateStep('serving', form(on))).toHaveProperty('maxConcurrency');
    expect(validateStep('serving', form({ ...on, maxConcurrency: 20 }))).toEqual({});
    const config = schedulerConfigFor(form({ ...on, maxConcurrency: 20 })) as any;
    expect(config.inline.flowControl.saturationDetector.pluginRef).toBe('concurrency-detector');
    expect(describeScheduler(form({ ...on, maxConcurrency: 20 }))).toContain(
      '20 requests per server'
    );
    // The default detector is not written.
    const usual = schedulerConfigFor(form({ ...on, saturation: 'utilization' })) as any;
    expect(usual.inline.flowControl).not.toHaveProperty('saturationDetector');
  });

  it('queues as soon as requests wait in vLLM, which runs a set number', () => {
    const on = {
      schedulerStrategy: 'load',
      flowControl: true,
      eppVersion: '0.9.0',
      saturation: 'queue',
    } as const;
    expect(validateStep('serving', form(on))).toHaveProperty('saturation');
    expect(validateStep('serving', form({ ...on, extraArgs: '--max-num-seqs=0' }))).toHaveProperty(
      'saturation'
    );
    const ready = form({ ...on, extraArgs: '--enforce-eager --max-num-seqs 16' });
    expect(validateStep('serving', ready)).toEqual({});
    expect(validateStep('serving', { ...ready, queueDepth: 0 })).toHaveProperty('queueDepth');
    const config = schedulerConfigFor(ready) as any;
    expect(config.inline.flowControl.saturationDetector.pluginRef).toBe('utilization-detector');
    expect(config.inline.plugins).toContainEqual({
      type: 'utilization-detector',
      parameters: { queueDepthThreshold: 1 },
    });
    expect(describeScheduler(ready)).toContain('16 running and 1 waiting per server');
    expect(serverLimit(ready)).toBe(17);
    // A KEDA target at the running and waiting requests of a server never adds a replica.
    expect(lowerKedaTarget({ ...ready, kedaTarget: 16 })).toBe(13);
    expect(lowerKedaTarget({ ...ready, kedaTarget: 12 })).toBeUndefined();
    // The flag alone does not limit anything when another detector decides.
    expect(serverLimit({ ...ready, saturation: 'utilization' })).toBeUndefined();
  });

  it('finds KEDA targets that a limit per server keeps from scaling', () => {
    const on = {
      schedulerStrategy: 'load',
      flowControl: true,
      saturation: 'concurrency',
      maxConcurrency: 20,
    } as const;
    expect(lowerKedaTarget(form({ ...on, kedaTarget: 20 }))).toBe(16);
    expect(lowerKedaTarget(form({ ...on, kedaTarget: 19 }))).toBe(16);
    expect(lowerKedaTarget(form({ ...on, kedaTarget: 16 }))).toBeUndefined();
    expect(lowerKedaTarget(form({ ...on, flowControl: false, kedaTarget: 20 }))).toBeUndefined();
  });

  it('takes a limit measured by a sweep', () => {
    expect(withFlowLimit(form({ schedulerStrategy: 'load' }), 12)).toEqual({
      saturation: 'concurrency',
      maxConcurrency: 12,
      flowControl: true,
    });
    // KServe's default config cannot have flow control: the number waits for another strategy.
    expect(withFlowLimit(form({ schedulerStrategy: 'default' }), 12)).not.toHaveProperty(
      'flowControl'
    );
  });

  it('creates an objective per client with the service', () => {
    const versions = { ...V, objective: 'llm-d.ai/v1' };
    const clients = { critical: ['team-a-live'], standard: [], batch: ['team-a-nightly'] };
    const objects = buildObjects(form({ clients }), versions);
    expect(objects.map(o => o.metadata.name).slice(1)).toEqual(['team-a-live', 'team-a-nightly']);
    expect(validateStep('serving', form({ clients: { critical: ['A!'] } }))).toHaveProperty(
      'clients'
    );
  });

  it('creates the priority classes after the service, owned by it', () => {
    const versions = { ...V, objective: 'llm-d.ai/v1' };
    expect(buildObjects(form({ priorityClasses: true }), V)).toHaveLength(1);
    const objects = buildObjects(form({ priorityClasses: true }), versions);
    expect(objects.map(o => o.kind)).toEqual([
      'LLMInferenceService',
      'InferenceObjective',
      'InferenceObjective',
      'InferenceObjective',
    ]);
    expect(endpointOf(objects)).toBe(objects[0]);
    const [, critical] = objects;
    expect(critical.metadata.ownerReferences).toEqual([
      { apiVersion: V.llm, kind: 'LLMInferenceService', name: objects[0].metadata.name },
    ]);
    expect((critical.spec as Record<string, any>).poolRefs[0].name).toBe(
      `${objects[0].metadata.name}-inference-pool`
    );
    const shared = buildObjects(
      form({ priorityClasses: true, schedulerPool: 'shared' }),
      versions
    )[1];
    expect((shared.spec as Record<string, any>).poolRefs[0].name).toBe('shared');
    expect(buildObjects(form({ priorityClasses: true, routing: 'route' }), versions)).toHaveLength(
      1
    );
  });

  it('validates the llm-d scheduler settings', () => {
    expect(validateStep('serving', form({ schedulerStrategy: 'configMap' }))).toEqual({
      schedulerConfigMap: expect.any(String),
      schedulerConfigKey: expect.any(String),
    });
    expect(
      validateStep('serving', form({ schedulerStrategy: 'custom', schedulerConfigYaml: 'kind: X' }))
    ).toHaveProperty('schedulerConfigYaml');
    expect(validateStep('serving', form({ schedulerStrategy: 'load' }))).toHaveProperty(
      'schedulerStrategy'
    );
    expect(
      validateStep(
        'serving',
        form({ schedulerStrategy: 'load', eppVersion: '0.9.0', prefillDecode: true })
      )
    ).toHaveProperty('schedulerStrategy');
    expect(
      validateStep('serving', form({ schedulerCpu: 'lots', schedulerReplicas: -1 }))
    ).toMatchObject({ schedulerCpu: expect.any(String), schedulerReplicas: expect.any(String) });
    // Without the scheduler the settings are not checked.
    expect(validateStep('serving', form({ routing: 'route', schedulerCpu: 'lots' }))).toEqual({});
  });

  it('uses the workload variant autoscaler when picked', () => {
    const [llm] = buildObjects(
      form({ autoscale: true, maxReplicas: 4, scalingActuator: 'wva', wvaActuator: 'keda' }),
      V
    );
    expect((llm.spec as Record<string, unknown>).scaling).toEqual({
      minReplicas: 1,
      maxReplicas: 4,
      wva: { keda: {} },
    });
  });

  it('validates the autoscaler of an LLMInferenceService', () => {
    const auto = { autoscale: true, minReplicas: 1, maxReplicas: 3 };
    expect(validateStep('scaling', form(auto))).toHaveProperty('kedaPrometheus');
    expect(
      validateStep('scaling', form({ ...auto, kedaPrometheus: 'http://p:9090', kedaTarget: 0 }))
    ).toEqual({ kedaTarget: expect.any(String) });
    expect(
      validateStep('scaling', form({ ...auto, kedaPrometheus: 'http://p:9090', minReplicas: 0 }))
    ).toEqual({ minReplicas: 'Minimum must be at least 1.' });
    expect(validateStep('scaling', form({ ...auto, scalingActuator: 'wva' }))).toEqual({});
    expect(validateStep('scaling', form({ ...auto, customScaling: true }))).toEqual({});
    expect(validateStep('scaling', form({ ...auto, mode: 'isvc', minReplicas: 0 }))).toEqual({});
  });

  it('adds prefill, gateway refs, node selector and service account', () => {
    const [llm] = buildObjects(
      form({
        prefillDecode: true,
        prefillReplicas: 2,
        gatewayName: 'inference-gw',
        gatewayNamespace: 'gateways',
        nodeSelector: { 'nvidia.com/gpu.product': 'NVIDIA-H100-80GB-HBM3' },
        serviceAccountName: 'hf-reader',
      }),
      V
    );
    const spec = llm.spec as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(spec.router.gateway).toEqual({
      refs: [{ name: 'inference-gw', namespace: 'gateways' }],
    });
    expect(spec.prefill.replicas).toBe(2);
    expect(spec.template.nodeSelector).toEqual({
      'nvidia.com/gpu.product': 'NVIDIA-H100-80GB-HBM3',
    });
    expect(spec.prefill.template.serviceAccountName).toBe('hf-reader');
  });

  it('adds speculative decoding to the decode pods only', () => {
    const speculative = {
      ...NO_SPECULATIVE,
      method: 'eagle3' as const,
      cache: 'qwen-eagle3',
      storageKey: '0123456789abcdef',
      pvc: 'qwen-h100',
    };
    const [llm] = buildObjects(
      form({ prefillDecode: true, extraArgs: '--max-model-len=32768', speculative }),
      V
    );
    const spec = llm.spec as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const decode = spec.template.containers[0];
    expect(decode.env).toEqual([
      {
        name: 'VLLM_ADDITIONAL_ARGS',
        value: `--max-model-len=32768 --speculative-config '{"method":"eagle3","model":"/mnt/speculator/qwen-eagle3","num_speculative_tokens":3}'`,
      },
    ]);
    expect(decode.volumeMounts).toEqual([
      {
        name: 'speculator-model',
        mountPath: '/mnt/speculator/qwen-eagle3',
        subPath: 'models/0123456789abcdef',
        readOnly: true,
      },
    ]);
    expect(spec.template.volumes).toEqual([
      { name: 'speculator-model', persistentVolumeClaim: { claimName: 'qwen-h100' } },
    ]);
    const prefill = spec.prefill.template;
    expect(prefill.containers[0].env).toEqual([
      { name: 'VLLM_ADDITIONAL_ARGS', value: '--max-model-len=32768' },
    ]);
    expect(prefill.containers[0]).not.toHaveProperty('volumeMounts');
    expect(prefill).not.toHaveProperty('volumes');

    expect(
      validateStep('serving', form({ speculative: { ...speculative, pvc: '' } }))
    ).toHaveProperty('speculative');
    expect(
      validateStep('serving', form({ speculative, speculativeBlocked: 'Not downloaded' }))
    ).toEqual({ speculative: 'Not downloaded' });
    expect(validateStep('serving', form({ speculative }))).toEqual({});
  });

  it('omits the router for in-cluster only services and GPUs for CPU models', () => {
    const [llm] = buildObjects(form({ routing: 'none', gpus: 0 }), V);
    const spec = llm.spec as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(spec).not.toHaveProperty('router');
    expect(spec.template.containers[0].resources.limits).toEqual({ memory: '32Gi' });
  });
});

describe('InferenceService generation', () => {
  it('builds a Hugging Face runtime predictor', () => {
    const [isvc] = buildObjects(
      form({
        mode: 'isvc',
        isvcDeploymentMode: 'Standard',
        extraArgs: '--max_model_len 8192 --dtype "bfloat16"',
      }),
      V
    );
    expect(isvc.metadata.annotations).toEqual({ 'serving.kserve.io/deploymentMode': 'Standard' });
    expect((isvc.spec as Record<string, any>).predictor).toMatchObject({
      // eslint-disable-line @typescript-eslint/no-explicit-any
      minReplicas: 1,
      maxReplicas: 1,
      model: {
        modelFormat: { name: 'huggingface' },
        storageUri: 'hf://Qwen/Qwen2.5-7B-Instruct',
        args: [
          '--model_name=Qwen/Qwen2.5-7B-Instruct',
          '--max_model_len',
          '8192',
          '--dtype',
          'bfloat16',
        ],
      },
    });
  });
});

describe('catalog', () => {
  it('creates the LocalModelCache first for custom URIs', () => {
    const objects = buildObjects(
      form({ addToCatalog: true, catalogModelSize: '16Gi', catalogNodeGroups: ['gpu-workers'] }),
      V
    );
    expect(objects.map(o => o.kind)).toEqual(['LocalModelCache', 'LLMInferenceService']);
    expect(objects[0]).toMatchObject({
      metadata: { name: 'qwen2-5-7b-instruct' },
      spec: {
        sourceModelUri: 'hf://Qwen/Qwen2.5-7B-Instruct',
        modelSize: '16Gi',
        nodeGroups: ['gpu-workers'],
      },
    });
    expect(objects[0].metadata).not.toHaveProperty('namespace');
  });

  it('counts GPUs of all replicas', () => {
    expect(totalGpus(form({ gpus: 2, replicas: 3 }))).toBe(6);
    expect(totalGpus(form({ gpus: 1, prefillDecode: true, prefillReplicas: 2 }))).toBe(3);
  });
});
