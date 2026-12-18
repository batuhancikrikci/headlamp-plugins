import { argWarnings, parseArgEntries } from '../utils/args';
import { BUILT, HAND_WRITTEN } from './eppBuilder.fixtures';
import {
  configFlowControl,
  DEFAULT_FLOW_CONTROL,
  experimentalPlugins,
  flowControlAvailability,
  lintEppConfig,
  recognizeStrategy,
  schedulerOverview,
  strategyAvailability,
  strategyConfig,
  withPreciseArgs,
} from './eppConfig';

const ctx = { eppVersion: '0.10.0', tokenizer: true, prefillDecode: false };

describe('strategyAvailability', () => {
  it('needs a known release for the templates', () => {
    expect(strategyAvailability('default', { ...ctx, eppVersion: undefined }).ok).toBe(true);
    expect(strategyAvailability('custom', { ...ctx, eppVersion: undefined }).ok).toBe(true);
    expect(strategyAvailability('load', { ...ctx, eppVersion: undefined }).ok).toBe(false);
    expect(strategyAvailability('load', { ...ctx, eppVersion: '0.8.0' }).ok).toBe(false);
    expect(strategyAvailability('load', ctx).ok).toBe(true);
  });

  it('needs the standalone tokenizer for precise routing from 0.10 on', () => {
    expect(strategyAvailability('precise', { ...ctx, tokenizer: false }).ok).toBe(false);
    expect(
      strategyAvailability('precise', { ...ctx, eppVersion: '0.9.0', tokenizer: false }).ok
    ).toBe(true);
  });

  it('offers no template with the prefill/decode split', () => {
    expect(strategyAvailability('load', { ...ctx, prefillDecode: true }).ok).toBe(false);
    expect(strategyAvailability('configMap', { ...ctx, prefillDecode: true }).ok).toBe(true);
  });
});

describe('strategyConfig', () => {
  it('writes the config format of the release', () => {
    expect(strategyConfig('load', '0.9.0')?.apiVersion).toBe('llm-d.ai/v1alpha1');
    expect(strategyConfig('load', '1.1.0')?.apiVersion).toBe('llm-d.ai/v1');
    expect(strategyConfig('default', '1.1.0')).toBeUndefined();
    expect(strategyConfig('load', undefined)).toBeUndefined();
  });

  it('uses one precise plugin on 0.9 and the producer chain later', () => {
    const types = (v: string) =>
      (strategyConfig('precise', v)?.plugins as Array<{ type: string }>).map(p => p.type);
    expect(types('0.9.0')).toContain('precise-prefix-cache-scorer');
    expect(types('0.9.0')).not.toContain('token-producer');
    expect(types('1.0.0')).toEqual(
      expect.arrayContaining([
        'token-producer',
        'precise-prefix-cache-producer',
        'prefix-cache-scorer',
      ])
    );
    expect(types('1.0.0')).not.toContain('precise-prefix-cache-scorer');
  });

  it('writes configs that pass its own checks', () => {
    for (const v of ['0.9.0', '0.10.0', '1.1.0']) {
      for (const s of ['load', 'precise'] as const) {
        const lint = lintEppConfig(JSON.stringify(strategyConfig(s, v)), v);
        expect(lint.errors).toEqual([]);
      }
    }
  });
});

describe('recognizeStrategy', () => {
  it('recognizes what the wizard writes', () => {
    expect(recognizeStrategy(undefined).strategy).toBe('default');
    expect(recognizeStrategy({ ref: { name: 'cm', key: 'epp.yaml' } })).toEqual({
      strategy: 'configMap',
      configMap: { name: 'cm', key: 'epp.yaml' },
    });
    for (const v of ['0.9.0', '0.10.0', '1.0.0', '1.1.0']) {
      expect(recognizeStrategy({ inline: strategyConfig('load', v) }).strategy).toBe('load');
      expect(recognizeStrategy({ inline: strategyConfig('precise', v) }).strategy).toBe('precise');
    }
    const custom = recognizeStrategy({ inline: { kind: 'EndpointPickerConfig', plugins: [] } });
    expect(custom.strategy).toBe('custom');
    expect(custom.yaml).toContain('kind: EndpointPickerConfig');
  });

  it('recognizes a prefix cache + load config with any weights, also written by hand', () => {
    const hand = recognizeStrategy({ inline: HAND_WRITTEN });
    expect(hand).toMatchObject({ strategy: 'hybrid', flowControl: false });
    expect(hand.plugins?.scorers.map(s => [s.type, s.weight, s.params])).toEqual([
      ['prefix-cache-scorer', 2, {}],
      ['load-aware-scorer', 5, { threshold: 5 }],
    ]);
    const flow = { ...DEFAULT_FLOW_CONTROL, queueDepth: 1, teamFromClass: true };
    for (const v of ['0.9.0', '1.0.0', '1.1.0']) {
      const written = strategyConfig('hybrid', v, flow, hand.plugins);
      expect(written?.apiVersion).toBe(v === '0.9.0' ? 'llm-d.ai/v1alpha1' : 'llm-d.ai/v1');
      expect(recognizeStrategy({ inline: written })).toMatchObject({
        strategy: 'hybrid',
        flowControl: true,
        flow,
        plugins: hand.plugins,
      });
    }
    // Another scorer makes it a config of the builder.
    const more = {
      ...HAND_WRITTEN,
      plugins: [...HAND_WRITTEN.plugins, { type: 'queue-scorer' }],
      schedulingProfiles: [
        {
          name: 'default',
          plugins: [...HAND_WRITTEN.schedulingProfiles[0].plugins, { pluginRef: 'queue-scorer' }],
        },
      ],
    };
    expect(recognizeStrategy({ inline: more }).strategy).toBe('builder');
  });

  it('reads other configs of one profile into the builder, the rest stays custom', () => {
    const built = recognizeStrategy({ inline: BUILT });
    expect(built.strategy).toBe('builder');
    const set = built.plugins!;
    expect(set.scorers.map(s => [s.type, s.name, s.weight])).toEqual([
      ['session-affinity-scorer', undefined, 10],
      ['queue-scorer', 'queue', 2],
    ]);
    // Parameters without a field stay as YAML.
    expect(set.scorers[0].extra).toContain('header: x-chat');
    expect(set.picker).toMatchObject({
      type: 'weighted-random-picker',
      params: { maxNumOfEndpoints: 2, temperature: 0.5 },
    });
    expect(set.producer.extra).toContain('maxPrefixBlocksToMatch: 256');
    expect(set.others).toEqual([
      {
        type: 'prefix-cache-affinity-filter',
        params: {},
        extra: 'affinityThreshold: 0.5\n',
        inProfile: true,
      },
    ]);
    // Written again, with flow control, it is read back the same.
    for (const v of ['0.10.0', '1.1.0']) {
      const written = strategyConfig('builder', v, DEFAULT_FLOW_CONTROL, set);
      expect(lintEppConfig(JSON.stringify(written), v).errors).toEqual([]);
      expect(recognizeStrategy({ inline: written })).toMatchObject({
        strategy: 'builder',
        flowControl: true,
        plugins: set,
      });
    }
    expect(experimentalPlugins(BUILT, '1.1.0')).toEqual(['session-affinity-scorer']);
    expect(experimentalPlugins(BUILT, '0.9.0')).toEqual([]);

    const twoProfiles = {
      ...BUILT,
      schedulingProfiles: [...BUILT.schedulingProfiles, { name: 'other', plugins: [] }],
    };
    expect(recognizeStrategy({ inline: twoProfiles }).strategy).toBe('custom');
    const unknownKey = { ...BUILT, data: {} };
    expect(recognizeStrategy({ inline: unknownKey }).strategy).toBe('custom');
  });
});

describe('flow control', () => {
  it('turns on the feature gate in the template configs only', () => {
    const fairnessPolicyRef = 'round-robin-fairness-policy';
    const on = strategyConfig('load', '0.9.0', DEFAULT_FLOW_CONTROL)!;
    expect(on.featureGates).toEqual(['flowControl']);
    expect(on.flowControl).toEqual({
      defaultRequestTTL: '60s',
      defaultPriorityBand: { maxRequests: '5000', fairnessPolicyRef },
      priorityBands: [
        { priority: 100, maxRequests: '5000', fairnessPolicyRef },
        { priority: 0, maxRequests: '5000', fairnessPolicyRef },
        { priority: -10, maxRequests: '5000', fairnessPolicyRef },
      ],
    });
    // A policy the bands refer to has to be in plugins, and is no part of a scheduling profile.
    expect(on.plugins).toContainEqual({ type: fairnessPolicyRef });
    expect(lintEppConfig(JSON.stringify(on), '0.9.0').errors).toEqual([]);
    expect(Object.keys(on).slice(0, 3)).toEqual(['apiVersion', 'kind', 'featureGates']);
    expect(strategyConfig('load', '0.9.0')!.featureGates).toBeUndefined();
    expect(lintEppConfig(JSON.stringify(on), '0.9.0').errors).toEqual([]);
    expect(flowControlAvailability('precise').ok).toBe(true);
    expect(flowControlAvailability('default').ok).toBe(false);
    expect(flowControlAvailability('custom').ok).toBe(false);
  });

  it('recognizes it in the configs the wizard writes and in others', () => {
    for (const v of ['0.9.0', '0.10.0', '1.1.0']) {
      const flow = { ttl: 90, queueLimits: { critical: 500, standard: 200, batch: 50 } };
      expect(recognizeStrategy({ inline: strategyConfig('precise', v, flow) })).toEqual({
        strategy: 'precise',
        flowControl: true,
        flow,
      });
    }
    expect(recognizeStrategy({ inline: strategyConfig('load', '1.0.0') }).flowControl).toBe(false);
    const custom = recognizeStrategy({
      inline: { kind: 'EndpointPickerConfig', featureGates: ['flowControl'] },
    });
    expect(custom).toMatchObject({ strategy: 'custom', flowControl: true });
    const keyed = strategyConfig('load', '1.0.0', { ...DEFAULT_FLOW_CONTROL, teamFromClass: true });
    expect(keyed!.plugins).toContainEqual({
      type: 'agent-identity',
      parameters: { additionalSessionHeaders: ['x-llm-d-inference-objective'] },
    });
    expect(recognizeStrategy({ inline: keyed }).flow?.teamFromClass).toBe(true);
    const limited = strategyConfig('precise', '0.9.0', {
      ...DEFAULT_FLOW_CONTROL,
      maxConcurrency: 24,
    });
    expect(limited!.flowControl.saturationDetector).toEqual({ pluginRef: 'concurrency-detector' });
    expect(limited!.plugins).toContainEqual({
      type: 'concurrency-detector',
      parameters: { maxConcurrency: 24, concurrencyMode: 'requests' },
    });
    expect(lintEppConfig(JSON.stringify(limited), '0.9.0').errors).toEqual([]);
    expect(recognizeStrategy({ inline: limited })).toMatchObject({
      strategy: 'precise',
      flow: { maxConcurrency: 24 },
    });
    for (const version of ['0.9.0', '1.1.0']) {
      const queued = strategyConfig('load', version, { ...DEFAULT_FLOW_CONTROL, queueDepth: 1 });
      expect(queued!.flowControl.saturationDetector).toEqual({ pluginRef: 'utilization-detector' });
      expect(queued!.plugins).toContainEqual({
        type: 'utilization-detector',
        parameters: { queueDepthThreshold: 1 },
      });
      expect(lintEppConfig(JSON.stringify(queued), version).errors).toEqual([]);
      expect(recognizeStrategy({ inline: queued })).toMatchObject({
        strategy: 'load',
        flow: { queueDepth: 1 },
      });
    }
    // Only the feature gate, or limits the form cannot show: kept as a custom config.
    const gateOnly = { ...strategyConfig('load', '0.9.0')!, featureGates: ['flowControl'] };
    expect(recognizeStrategy({ inline: gateOnly })).toMatchObject({
      strategy: 'custom',
      flowControl: true,
    });
    const other = strategyConfig('load', '0.9.0', DEFAULT_FLOW_CONTROL)!;
    other.flowControl.maxRequests = '9';
    expect(recognizeStrategy({ inline: other }).strategy).toBe('custom');
    expect(configFlowControl({ featureGates: ['flowControl=true', 'flowControl=false'] })).toBe(
      false
    );
    expect(configFlowControl({ featureGates: ['other', 'flowControl=TRUE'] })).toBe(true);
    expect(configFlowControl(undefined)).toBe(false);
  });
});

describe('lintEppConfig', () => {
  const base = 'apiVersion: llm-d.ai/v1alpha1\nkind: EndpointPickerConfig\n';
  it('reports broken configs', () => {
    expect(lintEppConfig('', '1.0.0').errors).toHaveLength(1);
    expect(lintEppConfig('a: [', '1.0.0').errors).toHaveLength(1);
    expect(lintEppConfig('kind: Foo', '1.0.0').errors.join(' ')).toMatch(/kind must be/);
    expect(
      lintEppConfig('apiVersion: llm-d.ai/v1\nkind: EndpointPickerConfig', '0.10.0').errors[0]
    ).toMatch(/needs llm-d router 1.0/);
    const refs = `${base}plugins:\n- type: queue-scorer\nschedulingProfiles:\n- name: default\n  plugins:\n  - pluginRef: kv\n`;
    expect(lintEppConfig(refs, '1.0.0').errors[0]).toMatch(/refers to kv/);
    const handlers = `${base}plugins:\n- type: single-profile-handler\n- type: disagg-profile-handler\n`;
    expect(lintEppConfig(handlers, '1.0.0').errors).toContain(
      'Only one profile handler is allowed.'
    );
    const flow = `${base}flowControl:\n  defaultRequestTTL: 30s\n`;
    expect(lintEppConfig(flow, '1.0.0').errors[0]).toMatch(/featureGates/);
    // Policies and detectors have to be in plugins, except the ones the endpoint picker adds.
    const band = (ref: string) =>
      `${base}featureGates: [flowControl]\nflowControl:\n  priorityBands:\n  - priority: 0\n    fairnessPolicyRef: ${ref}\n`;
    expect(lintEppConfig(band('round-robin-fairness-policy'), '1.0.0').errors[0]).toMatch(
      /flowControl refers to round-robin-fairness-policy/
    );
    expect(lintEppConfig(band('global-strict-fairness-policy'), '1.0.0').errors).toEqual([]);
  });

  it('knows removed plugins and the ones KServe migrates', () => {
    const removed = `${base}plugins:\n- type: by-label\n- type: precise-prefix-cache-scorer\n`;
    const lint = lintEppConfig(removed, '1.0.0');
    expect(lint.errors).toEqual(['by-label was removed in llm-d router 0.11.0.']);
    expect(lint.warnings[0]).toMatch(/KServe rewrites it/);
    expect(lintEppConfig(removed, '0.10.0').errors).toEqual([]);
  });
});

describe('withPreciseArgs', () => {
  it('replaces the KV event flags and keeps the other arguments', () => {
    const args = withPreciseArgs('--max-model-len 8192 --block-size=16', 'qwen', '1.0.0');
    expect(args).toBe(
      '--max-model-len 8192 --prefix-caching-hash-algo sha256_cbor --block-size 64 ' +
        '--kv-events-config "{\\"enable_kv_cache_events\\":true,\\"publisher\\":\\"zmq\\",' +
        '\\"endpoint\\":\\"tcp://*:5557\\",\\"topic\\":\\"kv@${POD_IP}@qwen\\"}"'
    );
    // Applying it again changes nothing.
    expect(withPreciseArgs(args, 'qwen', '1.0.0')).toBe(args);
  });

  it('sends the events to the scheduler on 0.9', () => {
    const args = withPreciseArgs('', 'm', '0.9.0');
    expect(args).toContain('tcp://{{ ChildName .ObjectMeta.Name `-epp-service` }}:5557');
    // KServe fills in the template before the shell reads it: nothing to warn about.
    expect(argWarnings(parseArgEntries(args), 'env')).toEqual(['', '', '']);
  });
});

describe('experimental plugins', () => {
  const config = strategyConfig('load', '0.9.0', { ...DEFAULT_FLOW_CONTROL, teamFromClass: true });

  it('need the flag from 0.10 on', () => {
    expect(experimentalPlugins(config, '0.9.0')).toEqual([]);
    expect(experimentalPlugins(config, '0.10.0')).toEqual(['agent-identity']);
    expect(lintEppConfig(JSON.stringify(config), '0.10.0').warnings[0]).toMatch(/experimental/);
  });

  it('are reported when the scheduler may not load them', () => {
    const spec = { config: { inline: config } };
    expect(schedulerOverview(spec, undefined, '0.10.0').blockedPlugins).toEqual(['agent-identity']);
    expect(schedulerOverview(spec, undefined, '0.9.0').blockedPlugins).toEqual([]);
    const allowed = {
      ...spec,
      template: { containers: [{ name: 'main', args: ['--allow-experimental-plugins'] }] },
    };
    expect(schedulerOverview(allowed, undefined, '0.10.0').blockedPlugins).toEqual([]);
  });
});

describe('schedulerOverview', () => {
  it('reads the strategy and flow control from the spec or the status', () => {
    expect(schedulerOverview({})).toMatchObject({
      strategy: 'default',
      flowControl: 'Disabled',
      flowControlFrom: 'spec',
    });
    expect(
      schedulerOverview({
        config: { inline: strategyConfig('load', '0.9.0', DEFAULT_FLOW_CONTROL) },
        replicas: 2,
      })
    ).toMatchObject({ strategy: 'load', replicas: 2, flowControl: 'Enabled' });
    expect(schedulerOverview({ config: { ref: { name: 'cm', key: 'k' } } }).flowControl).toBe(
      'Unknown'
    );
    expect(
      schedulerOverview({
        template: { containers: [{ name: 'main', args: ['--feature-gates=flowControl=true'] }] },
      }).flowControl
    ).toBe('Unknown');
    expect(schedulerOverview({ pool: { ref: { name: 'shared' } } })).toMatchObject({
      poolRef: 'shared',
      flowControl: 'Unknown',
    });
    expect(schedulerOverview({}, { features: { flowControl: 'Enabled' } })).toMatchObject({
      flowControl: 'Enabled',
      flowControlFrom: 'status',
    });
  });
});
