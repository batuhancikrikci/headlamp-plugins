import { argWarnings, joinArgs, normalizeArg, parseArgs, splitArgs } from './args';

describe('splitArgs', () => {
  it('removes quotes, also around a value after "="', () => {
    expect(splitArgs(`--a=1 "--b c" --json='{"x": 1}' --d="e f"`)).toEqual([
      '--a=1',
      '--b c',
      '--json={"x": 1}',
      '--d=e f',
    ]);
  });
});

describe('parseArgs and joinArgs', () => {
  it('joins a value written after its flag', () => {
    expect(parseArgs('--max-model-len 32768 --enable-prefix-caching --seed -1')).toEqual([
      '--max-model-len=32768',
      '--enable-prefix-caching',
      '--seed=-1',
    ]);
  });

  it('keeps values with spaces as one argument through a round trip', () => {
    const entries = ['--max-model-len=8192', '--chat-template-kwargs={"enable_thinking": false}'];
    const stored = joinArgs(entries);
    expect(stored).toBe(`--max-model-len=8192 --chat-template-kwargs='{"enable_thinking": false}'`);
    expect(parseArgs(stored)).toEqual(entries);
  });

  it('normalizes one typed argument', () => {
    expect(normalizeArg('  --kv-cache-dtype fp8 ')).toBe('--kv-cache-dtype=fp8');
    expect(normalizeArg('--enforce-eager')).toBe('--enforce-eager');
    expect(normalizeArg('--a --b')).toBe('--a --b');
  });
});

describe('argWarnings', () => {
  it('flags non-flags, repeated flags and spaces in VLLM_ADDITIONAL_ARGS', () => {
    const entries = ['--max-model-len=1', 'fp8', '--max-model-len=2', '--x=a b'];
    const env = argWarnings(entries, 'env');
    expect(env[0]).toBe('');
    expect(env[1]).toMatch(/Not a flag/);
    expect(env[2]).toMatch(/--max-model-len is given twice/);
    expect(env[3]).toMatch(/Contains a space/);
    expect(argWarnings(['--x=a b'], 'args')).toEqual(['']);
  });
});
