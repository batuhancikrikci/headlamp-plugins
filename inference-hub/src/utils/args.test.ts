import { execFileSync } from 'child_process';
import {
  ArgEntry,
  argValue,
  argWarnings,
  editTextOf,
  entriesFromInput,
  flagOf,
  parseArgEntries,
  serializeArgs,
  shellJoin,
  shellQuote,
  shellWords,
  valueOf,
  withArg,
} from './args';

/** The words vLLM gets from VLLM_ADDITIONAL_ARGS, read the way the KServe presets read it:
 * `eval "exec vllm serve … ${VLLM_ADDITIONAL_ARGS} …"`. */
function presetWords(value: string): string[] {
  const out = execFileSync(
    'bash',
    ['-c', 'eval "set -- ${VLLM_ADDITIONAL_ARGS}"; printf "%s\\0" "$@"'],
    {
      env: { VLLM_ADDITIONAL_ARGS: value },
      cwd: '/',
    }
  ).toString();
  return out.split('\0').slice(0, -1);
}

const hasBash = (() => {
  try {
    execFileSync('bash', ['-c', 'true']);
    return true;
  } catch {
    return false;
  }
})();

const USER_ARGS =
  `--enable-prefix-caching --quantization modelopt_fp4 --kv-cache-dtype fp8 ` +
  `--reasoning-parser qwen3 --enable-auto-tool-choice --tool-call-parser qwen3_coder ` +
  `--tensor-parallel-size 1 --language-model-only --max-model-len 262144 ` +
  `--speculative-config '{"method":"mtp","num_speculative_tokens":3}' ` +
  `--enable-log-requests --enable-log-outputs --max-log-len 0`;

const SPEC = '{"method":"mtp","num_speculative_tokens":3}';

describe('shellWords and shellJoin', () => {
  it('reads quotes and backslashes like the shell', () => {
    expect(shellWords(`--a=1 "--b c" --json='{"x": 1}' --d="e f" --e=\\"g\\"`)).toEqual([
      '--a=1',
      '--b c',
      '--json={"x": 1}',
      '--d=e f',
      '--e="g"',
    ]);
  });

  it('quotes only what needs it and reads back the same words', () => {
    const words = ['--max-model-len=8192', '--dtype', 'bfloat16', SPEC, `--x=it's`, ''];
    expect(shellQuote('--dtype')).toBe('--dtype');
    expect(shellQuote(SPEC)).toBe(`'${SPEC}'`);
    expect(shellQuote('--chat-template-kwargs={"a": 1}')).toBe(`--chat-template-kwargs='{"a": 1}'`);
    expect(shellWords(shellJoin(words))).toEqual(words);
  });

  it.skipIf(!hasBash)('writes words the shell reads back the same', () => {
    const words = ['--speculative-config', SPEC, '--x=a b', `--y=it's`, '--z={a,b}', '*', '$HOME'];
    expect(presetWords(shellJoin(words))).toEqual(words);
  });
});

describe('parseArgEntries and serializeArgs', () => {
  it('groups a flag with its value and keeps the stored text', () => {
    const entries = parseArgEntries(
      '--max-model-len 32768 --enable-prefix-caching --seed -1 --a=b'
    );
    expect(entries.map(e => e.words)).toEqual([
      ['--max-model-len', '32768'],
      ['--enable-prefix-caching'],
      ['--seed', '-1'],
      ['--a=b'],
    ]);
    expect(entries[0].raw).toBe('--max-model-len 32768');
  });

  it('writes untouched arguments back byte for byte', () => {
    const entries = parseArgEntries(USER_ARGS);
    expect(entries.find(e => e.words[0] === '--speculative-config')?.words).toEqual([
      '--speculative-config',
      SPEC,
    ]);
    expect(serializeArgs(entries)).toBe(USER_ARGS);
  });

  it.skipIf(!hasBash)('keeps the JSON one argument after another argument is removed', () => {
    const entries = parseArgEntries(USER_ARGS).filter(e => e.words[0] !== '--max-log-len');
    const words = presetWords(serializeArgs(entries));
    expect(words).toContain(SPEC);
    expect(words).toEqual(entries.flatMap(e => e.words));
  });

  it('marks text the shell reads differently', () => {
    const [braces, unclosed, variable] = [
      parseArgEntries(`--speculative-config {"method":"mtp"}`)[0],
      parseArgEntries(`--x 'abc`)[0],
      parseArgEntries(`--port $PORT --name \${NAME}`),
    ];
    expect(braces.shellIssue).toBe('unquoted');
    expect(unclosed.shellIssue).toBe('unclosed');
    expect(variable.map(e => e.shellIssue)).toEqual([undefined, undefined]);
  });
});

describe('entriesFromInput', () => {
  it('reads values as in the vLLM documentation, with or without quotes', () => {
    expect(entriesFromInput(`--speculative-config '${SPEC}'`, 'env')[0].words).toEqual([
      '--speculative-config',
      SPEC,
    ]);
    expect(entriesFromInput(`--speculative-config ${SPEC}`, 'env')[0].words).toEqual([
      '--speculative-config',
      SPEC,
    ]);
    expect(entriesFromInput(`--speculative-config='${SPEC}'`, 'env')[0].words).toEqual([
      '--speculative-config',
      SPEC,
    ]);
  });

  it('writes "--flag value" for the variable and "--flag=value" for container arguments', () => {
    expect(entriesFromInput('--kv-cache-dtype fp8 --enforce-eager', 'env')).toEqual([
      { words: ['--kv-cache-dtype', 'fp8'] },
      { words: ['--enforce-eager'] },
    ]);
    expect(entriesFromInput('--kv-cache-dtype=fp8', 'env')[0].words).toEqual([
      '--kv-cache-dtype',
      'fp8',
    ]);
    expect(entriesFromInput(`--kv-cache-dtype fp8 --x '{"a": 1}'`, 'args')).toEqual([
      { words: ['--kv-cache-dtype=fp8'] },
      { words: ['--x={"a": 1}'] },
    ]);
  });

  it.skipIf(!hasBash)('gives vLLM the typed JSON as one argument', () => {
    const entries = [
      ...parseArgEntries('--max-model-len 8192'),
      ...entriesFromInput(`--speculative-config ${SPEC}`, 'env'),
      ...entriesFromInput(`--chat-template-kwargs '{"enable_thinking": false}'`, 'env'),
    ];
    expect(serializeArgs(entries)).toBe(
      `--max-model-len 8192 --speculative-config '${SPEC}' ` +
        `--chat-template-kwargs '{"enable_thinking": false}'`
    );
    expect(presetWords(serializeArgs(entries))).toEqual([
      '--max-model-len',
      '8192',
      '--speculative-config',
      SPEC,
      '--chat-template-kwargs',
      '{"enable_thinking": false}',
    ]);
  });
});

describe('editTextOf', () => {
  it('gives text that reads back as the same entry', () => {
    for (const entry of parseArgEntries(`${USER_ARGS} --x '{"a": 1}' --y="it's"`)) {
      const [read] = entriesFromInput(editTextOf(entry), 'env');
      expect([flagOf(read), valueOf(read)]).toEqual([flagOf(entry), valueOf(entry)]);
    }
  });

  it('shows text the shell reads differently as it is stored', () => {
    const entry = parseArgEntries(`--speculative-config {"method":"mtp"}`)[0];
    expect(editTextOf(entry)).toBe(`--speculative-config {"method":"mtp"}`);
    expect(serializeArgs(entriesFromInput(editTextOf(entry), 'env'))).toBe(
      `--speculative-config '{"method":"mtp"}'`
    );
  });
});

describe('argWarnings', () => {
  it('flags non-flags, repeated flags and text the shell reads differently', () => {
    const entries: ArgEntry[] = [
      { words: ['--max-model-len=1'] },
      { words: ['fp8'] },
      { words: ['--max-model-len', '2'] },
      { words: ['--x', 'a b'] },
      ...parseArgEntries(`--y {"a":1} --z 'b`),
    ];
    const env = argWarnings(entries, 'env');
    expect(env[0]).toBe('');
    expect(env[1]).toMatch(/Not a flag/);
    expect(env[2]).toMatch(/--max-model-len is given twice/);
    expect(env[3]).toBe('');
    expect(env[4]).toMatch(/braces are not quoted/);
    expect(env[5]).toMatch(/quote is not closed/);
    expect(argWarnings(entries, 'args').slice(3)).toEqual(['', '', '']);
  });

  it('leaves KServe templates in double quotes alone, but not other backticks', () => {
    const [template, backtick] = parseArgEntries(
      '--kv-events-config "{\\"endpoint\\":\\"tcp://{{ ChildName .ObjectMeta.Name `-epp-service` }}:5557\\"}" ' +
        '--x "`date`"'
    );
    expect(template.words[1]).toBe(
      '{"endpoint":"tcp://{{ ChildName .ObjectMeta.Name `-epp-service` }}:5557"}'
    );
    expect(argWarnings([template, backtick], 'env')).toEqual([
      '',
      expect.stringMatching(/braces are not quoted/),
    ]);
  });
});

describe('argValue and withArg', () => {
  it('read and set one flag, keeping the other arguments as they were', () => {
    const text = `--max_num_seqs=8 --kv-events-config '{"a":1}' --max-num-seqs 12`;
    expect(argValue(text, '--max-num-seqs')).toBe('12');
    expect(argValue('--enforce-eager', '--max-num-seqs')).toBeUndefined();
    expect(withArg(text, '--max-num-seqs', '16')).toBe(
      `--max-num-seqs 16 --kv-events-config '{"a":1}'`
    );
    expect(withArg('--enforce-eager', '--max-num-seqs', '4')).toBe(
      '--enforce-eager --max-num-seqs 4'
    );
    expect(withArg(text, '--max-num-seqs')).toBe(`--kv-events-config '{"a":1}'`);
    expect(withArg('', '--max-num-seqs', '4')).toBe('--max-num-seqs 4');
  });
});
