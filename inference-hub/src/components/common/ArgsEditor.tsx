/**
 * Editor of extra server arguments: type an argument and press Enter to add it as a chip inside
 * the field; click a chip to edit it in the field, or remove it. The chips show the arguments as
 * vLLM receives them; the value is the single string the resource stores, shown in the tooltip of
 * the field's info icon. Arguments that are not changed keep their text in that string.
 */
import { Icon } from '@iconify/react';
import { Box, Button, Chip, InputAdornment, TextField, Tooltip } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import {
  ArgEntry,
  ArgsTarget,
  argWarnings,
  editTextOf,
  entriesFromInput,
  flagOf,
  hasUnclosedQuote,
  parseArgEntries,
  serializeArgs,
  valueOf,
} from '../../utils/args';

function ArgChip({
  entry,
  warning,
  onEdit,
  onRemove,
}: {
  entry: ArgEntry;
  warning: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const flag = flagOf(entry);
  const value = valueOf(entry);
  const arg = entry.words.join(' ');
  const chip = (
    <Chip
      size="small"
      variant="outlined"
      color={warning ? 'warning' : 'default'}
      aria-label={t('Edit {{arg}}', { arg })}
      onClick={onEdit}
      onDelete={onRemove}
      deleteIcon={
        <Box
          component="span"
          role="button"
          aria-label={t('Remove {{arg}}', { arg })}
          sx={{ display: 'flex' }}
        >
          <Icon icon="mdi:close" width={16} />
        </Box>
      }
      icon={
        warning ? (
          <Box component="span" sx={{ display: 'flex' }} aria-label={t(warning)}>
            <Icon icon="mdi:alert" width={16} />
          </Box>
        ) : undefined
      }
      label={
        <Box component="span" sx={{ fontFamily: 'monospace' }}>
          <Box component="span" sx={{ fontWeight: 600 }}>
            {flag || arg}
          </Box>
          {flag && entry.words.length > 1 ? ' ' : flag && value ? '=' : null}
          {flag && value && (
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {value}
            </Box>
          )}
        </Box>
      }
      sx={{ maxWidth: '100%' }}
    />
  );
  return warning ? <Tooltip title={t(warning)}>{chip}</Tooltip> : chip;
}

export function ArgsEditor({
  label,
  value,
  onChange,
  target,
  placeholder,
  helperText,
  error,
}: {
  label: string;
  /** The stored string. */
  value: string;
  onChange: (value: string) => void;
  /** Where the string goes: VLLM_ADDITIONAL_ARGS ("env") or container arguments ("args"). */
  target: ArgsTarget;
  /** An example argument, shown in the empty field. */
  placeholder?: string;
  helperText?: React.ReactNode;
  error?: boolean;
}) {
  const [entries, setEntries] = React.useState<ArgEntry[]>(() => parseArgEntries(value));
  const [input, setInput] = React.useState('');
  // The chip being edited in the field: it is hidden and the edited text goes back to its place.
  const [editing, setEditing] = React.useState<number | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // A value set from outside (a profile, an edited endpoint) replaces the chips.
  React.useEffect(() => {
    if (value !== serializeArgs(entries)) {
      setEntries(parseArgEntries(value));
      setEditing(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: ArgEntry[]) => {
    setEntries(next);
    onChange(serializeArgs(next));
  };
  // The entries the field gives for the chip being edited: the chip itself when its text was not
  // changed, so it keeps its stored text.
  const edited = (index: number): ArgEntry[] => {
    const entry = entries[index];
    if (!entry.shellIssue && input.trim() === editTextOf(entry)) return [entry];
    return entriesFromInput(input.trim(), target);
  };
  const unclosed = hasUnclosedQuote(input);
  const add = () => {
    if (unclosed) return;
    if (editing !== null) {
      // An emptied edit removes the argument.
      const replaced = edited(editing);
      if (replaced.length !== 1 || replaced[0] !== entries[editing]) {
        commit([...entries.slice(0, editing), ...replaced, ...entries.slice(editing + 1)]);
      }
      setEditing(null);
    } else {
      const added = entriesFromInput(input.trim(), target);
      if (added.length > 0) commit([...entries, ...added]);
    }
    setInput('');
  };
  const edit = (index: number) => {
    if (unclosed) return;
    // Another chip's edit in progress goes back first, then this chip is edited.
    let list = entries;
    let at = index;
    if (editing !== null) {
      const kept = edited(editing);
      if (kept.length !== 1 || kept[0] !== entries[editing]) {
        list = [...entries.slice(0, editing), ...kept, ...entries.slice(editing + 1)];
        commit(list);
      }
      if (index > editing) at += kept.length - 1;
    }
    setEditing(at);
    setInput(editTextOf(list[at]));
    inputRef.current?.focus();
  };
  const warnings = argWarnings(entries, target);
  const stored = serializeArgs(entries);
  const shown = entries.map((entry, i) => ({ entry, i })).filter(({ i }) => i !== editing);

  return (
    <TextField
      fullWidth
      label={label}
      value={input}
      error={error || unclosed}
      inputRef={inputRef}
      placeholder={
        shown.length > 0
          ? undefined
          : placeholder
          ? t('Type an argument and press Enter, e.g. {{example}}', { example: placeholder })
          : t('Type an argument and press Enter')
      }
      helperText={unclosed ? t('Close the quote to add the argument.') : helperText}
      onChange={e => setInput(e.target.value)}
      // An argument typed but not added yet is kept when the field is left.
      onBlur={add}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          add();
        } else if (e.key === 'Escape' && editing !== null) {
          e.preventDefault();
          setEditing(null);
          setInput('');
        }
      }}
      InputLabelProps={shown.length > 0 ? { shrink: true } : undefined}
      InputProps={{
        startAdornment:
          shown.length > 0 ? (
            <Box
              sx={{ display: 'contents' }}
              // Clicks on the chips must not take the focus away from the field.
              onMouseDown={e => e.preventDefault()}
            >
              {shown.map(({ entry, i }) => (
                <ArgChip
                  key={`${i}-${entry.words.join(' ')}`}
                  entry={entry}
                  warning={warnings[i]}
                  onEdit={() => edit(i)}
                  onRemove={() => {
                    commit(entries.filter((_, j) => j !== i));
                    if (editing !== null && i < editing) setEditing(editing - 1);
                  }}
                />
              ))}
            </Box>
          ) : undefined,
        endAdornment: (
          <InputAdornment position="end" sx={{ alignSelf: 'flex-end', mb: 1.25 }}>
            {stored && (
              <Tooltip
                title={
                  <Box sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {target === 'env' ? 'VLLM_ADDITIONAL_ARGS=' : t('Arguments: ')}
                    {stored}
                  </Box>
                }
              >
                <Box
                  sx={{ display: 'flex', color: 'text.secondary', mr: 0.5 }}
                  aria-label={t('Stored value')}
                >
                  <Icon icon="mdi:information-outline" width={18} />
                </Box>
              </Tooltip>
            )}
            <Button
              size="small"
              onMouseDown={e => e.preventDefault()}
              onClick={add}
              disabled={unclosed || (!input.trim() && editing === null)}
              startIcon={<Icon icon="mdi:keyboard-return" width={16} />}
            >
              {editing !== null ? t('Save') : t('Add')}
            </Button>
          </InputAdornment>
        ),
        sx: {
          flexWrap: 'wrap',
          gap: 0.75,
          py: 1,
          '& .MuiInputBase-input': {
            fontFamily: 'monospace',
            fontSize: '0.875rem',
            flexGrow: 1,
            minWidth: 180,
            width: 0,
            py: 0.5,
          },
        },
      }}
    />
  );
}
