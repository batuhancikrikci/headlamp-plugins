import { describe, expect, it } from 'vitest';
import {
  BuiltPlugin,
  builtPlugin,
  EMPTY_PLUGINS,
  HYBRID_PLUGINS,
  isHybrid,
  LEAST_BUSY_PLUGINS,
  LOAD_AWARE_SCORER,
  parsePluginSet,
  PluginSet,
  pluginSetBody,
  pluginSetError,
  PREFIX_PRODUCER,
  PREFIX_SCORER,
  usesPrefixProducer,
} from './eppBuilder';
import { HAND_WRITTEN } from './eppBuilder.fixtures';

describe('plugin sets', () => {
  it('writes the plugins with the defaults left out', () => {
    expect(pluginSetBody(HYBRID_PLUGINS)).toEqual({
      plugins: [
        { type: 'single-profile-handler' },
        { type: 'load-aware-scorer' },
        { type: 'prefix-cache-scorer' },
        { type: 'max-score-picker' },
      ],
      schedulingProfiles: [
        {
          name: 'default',
          plugins: [
            { pluginRef: 'load-aware-scorer' },
            { pluginRef: 'prefix-cache-scorer' },
            { pluginRef: 'max-score-picker' },
          ],
        },
      ],
    });
  });

  it('writes weights, parameters and the producer when they are set', () => {
    const set: PluginSet = {
      ...HYBRID_PLUGINS,
      scorers: [
        { ...builtPlugin(LOAD_AWARE_SCORER, 5), params: { threshold: 5 } },
        builtPlugin(PREFIX_SCORER, 2),
      ],
      producer: { ...builtPlugin(PREFIX_PRODUCER), params: { blockSizeTokens: 64 } },
    };
    const body = pluginSetBody(set);
    expect(body.plugins).toContainEqual({
      type: 'load-aware-scorer',
      parameters: { threshold: 5 },
    });
    expect(body.plugins).toContainEqual({
      type: 'approx-prefix-cache-producer',
      parameters: { blockSizeTokens: 64 },
    });
    expect(body.schedulingProfiles[0].plugins).toEqual([
      { pluginRef: 'load-aware-scorer', weight: 5 },
      { pluginRef: 'prefix-cache-scorer', weight: 2 },
      { pluginRef: 'max-score-picker' },
    ]);
  });

  it('reads a hand-written config back, in any order', () => {
    const set = parsePluginSet(HAND_WRITTEN, new Set())!;
    expect(isHybrid(set)).toBe(true);
    expect(set.scorers).toEqual([
      { type: 'prefix-cache-scorer', params: {}, extra: '', weight: 2 },
      { type: 'load-aware-scorer', params: { threshold: 5 }, extra: '', weight: 5 },
    ]);
    expect(set.picker).toEqual(builtPlugin('max-score-picker'));
  });

  it('keeps parameters without a field as YAML, and tells other sets apart', () => {
    const config = {
      ...HAND_WRITTEN,
      plugins: [
        ...HAND_WRITTEN.plugins.slice(0, 3),
        { type: 'load-aware-scorer', parameters: { threshold: 5, other: 'x' } },
      ],
    };
    const set = parsePluginSet(config, new Set())!;
    expect(set.scorers[1]).toMatchObject({ params: { threshold: 5 }, extra: 'other: x\n' });
    expect(isHybrid(set)).toBe(false);
    expect(pluginSetBody(set).plugins[2]).toEqual({
      type: 'load-aware-scorer',
      parameters: { other: 'x', threshold: 5 },
    });
    // Two profiles, a missing picker or a reference to nothing: not a plugin set.
    for (const broken of [
      { ...HAND_WRITTEN, schedulingProfiles: [...HAND_WRITTEN.schedulingProfiles, {}] },
      { ...HAND_WRITTEN, plugins: HAND_WRITTEN.plugins.filter(p => p.type !== 'max-score-picker') },
      {
        ...HAND_WRITTEN,
        plugins: HAND_WRITTEN.plugins.filter(p => p.type !== 'prefix-cache-scorer'),
      },
    ]) {
      expect(parsePluginSet(broken, new Set())).toBeUndefined();
    }
  });

  it('checks weights, parameters and the release', () => {
    const scorers = (load: Partial<ReturnType<typeof builtPlugin>>) => ({
      ...HYBRID_PLUGINS,
      scorers: [{ ...builtPlugin(LOAD_AWARE_SCORER), ...load }, builtPlugin(PREFIX_SCORER)],
    });
    expect(pluginSetError(HYBRID_PLUGINS, '0.9.0')).toBeUndefined();
    expect(pluginSetError(scorers({ weight: 0 }), '0.9.0')).toMatch(/weight of Waiting requests/);
    expect(pluginSetError(scorers({ params: { threshold: 2.5 } }), '0.9.0')).toMatch(
      /whole number of 1 or more/
    );
    expect(pluginSetError(scorers({ extra: '- a' }), '0.9.0')).toMatch(/YAML mapping/);
    const prefix = {
      ...HYBRID_PLUGINS,
      scorers: [
        builtPlugin(LOAD_AWARE_SCORER),
        { ...builtPlugin(PREFIX_SCORER), params: { matchLengthWeight: 0.5 } },
      ],
    };
    expect(pluginSetError(prefix, '1.1.0')).toBeUndefined();
    expect(pluginSetError(prefix, '1.0.0')).toMatch(/another llm-d router release/);
  });

  it('checks the other plugins, the names and the picker', () => {
    const other = (p: Partial<BuiltPlugin>): PluginSet => ({
      ...EMPTY_PLUGINS,
      others: [{ ...builtPlugin('prefix-cache-affinity-filter'), inProfile: true, ...p }],
    });
    expect(pluginSetError(other({}), '1.1.0')).toBeUndefined();
    expect(pluginSetError(other({ type: '' }), '1.1.0')).toMatch(/type of every other plugin/);
    expect(pluginSetError(other({ type: 'single-profile-handler' }), '1.1.0')).toMatch(
      /adds single-profile-handler itself/
    );
    // Flow control brings its own plugins.
    expect(pluginSetError(other({ type: 'utilization-detector' }), '1.1.0')).toBeUndefined();
    expect(
      pluginSetError(other({ type: 'utilization-detector' }), '1.1.0', ['utilization-detector'])
    ).toMatch(/adds utilization-detector itself/);
    const twice: PluginSet = {
      ...EMPTY_PLUGINS,
      scorers: [builtPlugin('queue-scorer'), builtPlugin('queue-scorer')],
    };
    expect(pluginSetError(twice, '1.1.0')).toMatch(/Two plugins are named queue-scorer/);
    twice.scorers[1] = { ...twice.scorers[1], name: 'queue-2' };
    expect(pluginSetError(twice, '1.1.0')).toBeUndefined();
    const picker = (params: BuiltPlugin['params']): PluginSet => ({
      ...EMPTY_PLUGINS,
      picker: { ...builtPlugin('weighted-random-picker'), params },
    });
    expect(pluginSetError(picker({ temperature: 0.5 }), '1.1.0')).toBeUndefined();
    expect(pluginSetError(picker({ temperature: 0 }), '1.1.0')).toMatch(/a number above 0/);
    expect(pluginSetError(picker({ explorationBudget: 2 }), '1.1.0')).toMatch(/between 0 and 1/);
    expect(pluginSetError(picker({ temperature: 0.5 }), '1.0.0')).toMatch(
      /another llm-d router release/
    );
  });

  it('shows the prefix matching only for the scorers that read it', () => {
    expect(usesPrefixProducer(HYBRID_PLUGINS)).toBe(true);
    expect(usesPrefixProducer(LEAST_BUSY_PLUGINS)).toBe(false);
    expect(
      usesPrefixProducer({ ...EMPTY_PLUGINS, scorers: [builtPlugin('no-hit-lru-scorer')] })
    ).toBe(true);
    // Settings that were set stay in sight.
    expect(
      usesPrefixProducer({
        ...EMPTY_PLUGINS,
        producer: { ...builtPlugin(PREFIX_PRODUCER), params: { autoTune: false } },
      })
    ).toBe(true);
  });
});
