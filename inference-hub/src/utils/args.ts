/**
 * Extra server arguments, one entry per argument as vLLM receives it.
 *
 * The forms keep the arguments as one command line string. For an LLMInferenceService it is the
 * VLLM_ADDITIONAL_ARGS variable, which the KServe presets pass through `eval "exec vllm serve …"`,
 * so the shell reads it: quotes group words and are removed, and unquoted braces, `$` and the
 * like are expanded. For an InferenceService the string is turned into the container arguments,
 * which reach vLLM without a shell; the same quoting is used so each argument comes back exactly.
 *
 * An entry keeps the text it had in the stored string, so arguments nobody changed are written
 * back exactly as they were. New or edited arguments are written with shell quotes where needed.
 */

export type ArgsTarget = 'env' | 'args';

export interface ArgEntry {
  /** The words vLLM receives: a flag, a flag and its value, "--flag=value", or a lone value. */
  words: string[];
  /** The entry's text in the stored string; written back unchanged while the entry is kept. */
  raw?: string;
  /** The shell reads the stored text differently than it looks: an unclosed quote, or unquoted
   * characters it expands (braces, globs …). */
  shellIssue?: 'unclosed' | 'unquoted';
}

interface Token {
  word: string;
  start: number;
  end: number;
  unclosed: boolean;
  unquoted: boolean;
}

/**
 * Characters the shell expands or treats as syntax when they are not quoted. A variable such as
 * "$PORT" or "${PORT}" is left out: it is written that way on purpose.
 */
const SHELL_SPECIAL = /[{}`*?[\]|&;<>()]/;

/** Splits a command line as the shell does (quotes and backslashes, no expansions). */
function shellTokens(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;
    const start = i;
    let word = '';
    let unclosed = false;
    let unquoted = false;
    while (i < text.length && !/\s/.test(text[i])) {
      const c = text[i];
      if (c === "'") {
        const close = text.indexOf("'", i + 1);
        if (close < 0) {
          word += text.slice(i + 1);
          unclosed = true;
          i = text.length;
        } else {
          word += text.slice(i + 1, close);
          i = close + 1;
        }
      } else if (c === '"') {
        i++;
        let closed = false;
        while (i < text.length) {
          if (text[i] === '\\' && i + 1 < text.length && '"\\$`'.includes(text[i + 1])) {
            word += text[i + 1];
            i += 2;
          } else if (text[i] === '"') {
            closed = true;
            i++;
            break;
          } else if (text.startsWith('{{', i) && text.indexOf('}}', i + 2) > 0) {
            // A KServe template such as {{ ChildName .ObjectMeta.Name `-epp-service` }}: KServe
            // puts the value in before the pod starts, so its backticks never reach the shell.
            const close = text.indexOf('}}', i + 2) + 2;
            word += text.slice(i, close);
            i = close;
          } else {
            if (text[i] === '`') unquoted = true;
            word += text[i++];
          }
        }
        if (!closed) unclosed = true;
      } else if (c === '\\' && i + 1 < text.length) {
        word += text[i + 1];
        i += 2;
      } else if (c === '$' && text[i + 1] === '{' && text.indexOf('}', i) > 0) {
        const close = text.indexOf('}', i);
        word += text.slice(i, close + 1);
        i = close + 1;
      } else {
        if (SHELL_SPECIAL.test(c)) unquoted = true;
        word += c;
        i++;
      }
    }
    tokens.push({ word, start, end: i, unclosed, unquoted });
  }
  return tokens;
}

/** The words a command line gives, as the shell reads it. */
export function shellWords(text: string): string[] {
  return shellTokens(text).map(token => token.word);
}

const SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;

/** One word written so the shell reads it back unchanged. */
export function shellQuote(word: string): string {
  if (SAFE.test(word)) return word;
  // A "--flag=value" word keeps the flag readable and quotes only the value.
  const eq = word.indexOf('=');
  if (isFlag(word) && eq > 0 && SAFE.test(word.slice(0, eq + 1))) {
    return word.slice(0, eq + 1) + shellQuote(word.slice(eq + 1));
  }
  return `'${word.replace(/'/g, `'\\''`)}'`;
}

/** Words written as one command line that the shell splits back into the same words. */
export function shellJoin(words: string[]): string {
  return words.map(shellQuote).join(' ');
}

const isFlag = (word: string) => word.startsWith('-') && !/^-\d/.test(word);

/** A flag without "=" followed by a value: the two words are one argument. */
function takesNext(entry: ArgEntry | undefined, word: string): boolean {
  return (
    !!entry &&
    entry.words.length === 1 &&
    isFlag(entry.words[0]) &&
    !entry.words[0].includes('=') &&
    !isFlag(word)
  );
}

/** The arguments of a stored command line, read as the shell reads it. */
export function parseArgEntries(text: string): ArgEntry[] {
  const entries: ArgEntry[] = [];
  // Where each entry starts in the text, for the raw text of a flag and its value.
  const starts: number[] = [];
  const issue = (token: Token) =>
    token.unclosed ? ('unclosed' as const) : token.unquoted ? ('unquoted' as const) : undefined;
  for (const token of shellTokens(text)) {
    const last = entries[entries.length - 1];
    if (takesNext(last, token.word)) {
      last.words.push(token.word);
      last.raw = text.slice(starts[starts.length - 1], token.end);
      last.shellIssue = last.shellIssue || issue(token);
    } else {
      entries.push({
        words: [token.word],
        raw: text.slice(token.start, token.end),
        shellIssue: issue(token),
      });
      starts.push(token.start);
    }
  }
  return entries;
}

/** The stored command line of the entries. */
export function serializeArgs(entries: ArgEntry[]): string {
  return entries.map(entry => entry.raw ?? shellJoin(entry.words)).join(' ');
}

/** Typed text has a quote that is not closed. */
export function hasUnclosedQuote(text: string): boolean {
  let quote = '';
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    }
  }
  return !!quote;
}

/** Strips one pair of quotes around a whole typed word, or around the value of "--flag=…". */
function unquoteTyped(token: string): string {
  const pair = /^(['"])([\s\S]*)\1$/.exec(token);
  if (pair) return pair[2];
  const eq = token.indexOf('=');
  if (isFlag(token) && eq > 0) {
    const value = /^(['"])([\s\S]*)\1$/.exec(token.slice(eq + 1));
    if (value) return token.slice(0, eq + 1) + value[2];
  }
  return token;
}

/**
 * Arguments typed into the editor. Words are separated by spaces outside quotes; quotes around a
 * whole word or around a value after "=" are removed, as in vLLM's documentation
 * (`--speculative-config '{"method": "mtp"}'`), and any other quote is part of the value, so a
 * JSON value can also be typed as it is (`--speculative-config {"method":"mtp"}`).
 * VLLM_ADDITIONAL_ARGS gets "--flag value", the container arguments one "--flag=value" word.
 */
export function entriesFromInput(text: string, target: ArgsTarget): ArgEntry[] {
  const tokens = (text.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []).map(unquoteTyped);
  const entries: ArgEntry[] = [];
  for (const word of tokens) {
    const last = entries[entries.length - 1];
    if (takesNext(last, word)) last.words.push(word);
    else entries.push({ words: [word] });
  }
  return entries.map(entry => {
    const [first, ...rest] = entry.words;
    const eq = first.indexOf('=');
    if (target === 'env' && rest.length === 0 && isFlag(first) && eq > 0) {
      return { words: [first.slice(0, eq), first.slice(eq + 1)] };
    }
    if (target === 'args' && rest.length === 1) return { words: [`${first}=${rest[0]}`] };
    return entry;
  });
}

/** Text that puts the entry back in the editor field and reads back as the same argument. */
export function editTextOf(entry: ArgEntry): string {
  // Text the shell reads differently is shown as written, so it can be fixed.
  if (entry.shellIssue && entry.raw) return entry.raw;
  const quote = (text: string) =>
    !text.includes("'") ? `'${text}'` : !text.includes('"') ? `"${text}"` : text;
  return entry.words
    .map(word => {
      if (!/\s/.test(word) && !/^['"]/.test(word) && !hasUnclosedQuote(word)) return word;
      const eq = word.indexOf('=');
      return isFlag(word) && eq > 0
        ? word.slice(0, eq + 1) + quote(word.slice(eq + 1))
        : quote(word);
    })
    .join(' ');
}

/** The flag of an entry, without its value. */
export function flagOf(entry: ArgEntry): string | undefined {
  const first = entry.words[0];
  return first && isFlag(first) ? first.split('=')[0] : undefined;
}

/** The value of an entry, as vLLM receives it. */
export function valueOf(entry: ArgEntry): string {
  const [first, second] = entry.words;
  if (second !== undefined) return second;
  const eq = first.indexOf('=');
  return isFlag(first) && eq > 0 ? first.slice(eq + 1) : '';
}

/** A flag as vLLM reads it: underscores and dashes are the same. */
const sameFlag = (entry: ArgEntry, flag: string) =>
  flagOf(entry)?.replace(/_/g, '-') === flag.replace(/_/g, '-');

/** The value of a flag in a command line (the last one counts), or undefined without it. */
export function argValue(text: string, flag: string): string | undefined {
  const entry = parseArgEntries(text)
    .filter(e => sameFlag(e, flag))
    .pop();
  return entry && valueOf(entry);
}

/**
 * The command line with a flag set to a value: it takes the place of the first entry of the flag,
 * or comes last; other entries of the flag are dropped. Without a value the flag is removed.
 */
export function withArg(text: string, flag: string, value?: string): string {
  const entries = parseArgEntries(text);
  const at = entries.findIndex(e => sameFlag(e, flag));
  const kept = entries.filter(e => !sameFlag(e, flag));
  if (value === undefined) return serializeArgs(kept);
  kept.splice(at < 0 ? kept.length : at, 0, { words: [flag, value] });
  return serializeArgs(kept);
}

/**
 * Warnings per entry (same index), empty strings for none: not a flag, a flag given again (the
 * last one counts), and stored text the preset's shell reads differently than it looks.
 */
export function argWarnings(entries: ArgEntry[], target: ArgsTarget): string[] {
  const seen = new Set<string>();
  return entries.map(entry => {
    const flag = flagOf(entry);
    const warnings: string[] = [];
    if (!flag) warnings.push('Not a flag: arguments start with "-" or "--".');
    if (flag && seen.has(flag)) warnings.push(`${flag} is given twice; the last one is used.`);
    if (flag) seen.add(flag);
    if (target === 'env' && entry.shellIssue === 'unclosed') {
      warnings.push('A quote is not closed, so the shell that starts vLLM cannot read this value.');
    }
    if (target === 'env' && entry.shellIssue === 'unquoted') {
      warnings.push(
        'Characters such as braces are not quoted, so the shell that starts vLLM changes ' +
          'this value. Edit it and press Enter to quote it.'
      );
    }
    return warnings.join(' ');
  });
}
