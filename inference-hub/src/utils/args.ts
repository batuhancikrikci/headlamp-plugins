/**
 * Extra server arguments as a list: the forms edit one argument per row and store them as the
 * single string the resources keep (VLLM_ADDITIONAL_ARGS for an LLMInferenceService, the predictor
 * arguments for an InferenceService).
 */

/** Splits a command line into arguments; quotes group words and are removed. */
export function splitArgs(args: string): string[] {
  return (args.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []).map(a =>
    a.replace(/"([^"]*)"|'([^']*)'/g, (_, d, s) => d ?? s)
  );
}

const isFlag = (token: string) => token.startsWith('-') && !/^-\d/.test(token);

/** "--flag value" (one space) becomes "--flag=value"; anything else is only trimmed. */
export function normalizeArg(text: string): string {
  const trimmed = text.trim();
  const pair = trimmed.match(/^(--?[^\s=]+)\s+(\S.*)$/);
  return pair && !isFlag(pair[2]) ? `${pair[1]}=${pair[2]}` : trimmed;
}

/**
 * The arguments of a command line, one per entry: a value written after its flag
 * ("--max-model-len 32768") joins the flag as "--max-model-len=32768".
 */
export function parseArgs(text: string): string[] {
  const entries: string[] = [];
  for (const token of splitArgs(text)) {
    const last = entries[entries.length - 1];
    if (last && isFlag(last) && !last.includes('=') && !isFlag(token)) {
      entries[entries.length - 1] = `${last}=${token}`;
    } else {
      entries.push(token);
    }
  }
  return entries;
}

/** Quotes the value of an argument that contains spaces, so it splits back into one argument. */
function quote(arg: string): string {
  if (!/\s/.test(arg)) return arg;
  const q = arg.includes('"') ? "'" : '"';
  const eq = arg.indexOf('=');
  return isFlag(arg) && eq > 0
    ? `${arg.slice(0, eq + 1)}${q}${arg.slice(eq + 1)}${q}`
    : `${q}${arg}${q}`;
}

/** The single string stored in the resource. */
export function joinArgs(entries: string[]): string {
  return entries.map(quote).join(' ');
}

export function flagOf(arg: string): string | undefined {
  return isFlag(arg) ? arg.split('=')[0] : undefined;
}

export type ArgsTarget = 'env' | 'args';

/**
 * Warnings per entry (same index), empty strings for none: not a flag, a flag given again (the
 * last one counts), and, for VLLM_ADDITIONAL_ARGS, a space in a value (the variable is split at
 * spaces without regard to quotes).
 */
export function argWarnings(entries: string[], target: ArgsTarget): string[] {
  const seen = new Set<string>();
  return entries.map(entry => {
    const flag = flagOf(entry);
    const warnings: string[] = [];
    if (!flag) warnings.push('Not a flag: arguments start with "-" or "--".');
    if (flag && seen.has(flag)) warnings.push(`${flag} is given twice; the last one is used.`);
    if (flag) seen.add(flag);
    if (target === 'env' && /\s/.test(entry)) {
      warnings.push(
        'Contains a space: VLLM_ADDITIONAL_ARGS is split at spaces, so this value breaks.'
      );
    }
    return warnings.join(' ');
  });
}
