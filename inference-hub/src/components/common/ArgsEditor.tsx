/**
 * Editor of extra server arguments: type an argument and press Enter to add it as a chip inside
 * the field; click a chip to edit it in the field, or remove it. The value is the single string the
 * resource stores, shown in the tooltip of the field's info icon.
 */
import { Icon } from '@iconify/react';
import { Box, Button, Chip, InputAdornment, TextField, Tooltip } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import {
  ArgsTarget,
  argWarnings,
  flagOf,
  joinArgs,
  normalizeArg,
  parseArgs,
} from '../../utils/args';

function ArgChip({
  arg,
  warning,
  onEdit,
  onRemove,
}: {
  arg: string;
  warning: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const flag = flagOf(arg);
  const value = flag ? arg.slice(flag.length + 1) : '';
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
          {flag && value && (
            <>
              =
              <Box component="span" sx={{ color: 'text.secondary' }}>
                {value}
              </Box>
            </>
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
  const [entries, setEntries] = React.useState<string[]>(() => parseArgs(value));
  const [input, setInput] = React.useState('');
  // The chip being edited in the field: it is hidden and the edited text goes back to its place.
  const [editing, setEditing] = React.useState<number | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // A value set from outside (a profile, an edited endpoint) replaces the chips.
  React.useEffect(() => {
    if (value !== joinArgs(entries)) {
      setEntries(parseArgs(value));
      setEditing(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: string[]) => {
    setEntries(next);
    onChange(joinArgs(next));
  };
  const add = () => {
    const added = parseArgs(input.trim()).map(normalizeArg).filter(Boolean);
    if (editing !== null) {
      // An emptied edit removes the argument.
      commit([...entries.slice(0, editing), ...added, ...entries.slice(editing + 1)]);
      setEditing(null);
    } else if (added.length > 0) {
      commit([...entries, ...added]);
    }
    setInput('');
  };
  const edit = (index: number) => {
    // Another chip's edit in progress goes back first, then this chip is edited.
    let list = entries;
    let at = index;
    if (editing !== null) {
      const kept = parseArgs(input.trim()).map(normalizeArg).filter(Boolean);
      list = [...entries.slice(0, editing), ...kept, ...entries.slice(editing + 1)];
      if (index > editing) at += kept.length - 1;
      if (list !== entries) commit(list);
    }
    setEditing(at);
    setInput(list[at]);
    inputRef.current?.focus();
  };
  const warnings = argWarnings(entries, target);
  const stored = joinArgs(entries);
  const shown = entries.map((arg, i) => ({ arg, i })).filter(({ i }) => i !== editing);

  return (
    <TextField
      fullWidth
      label={label}
      value={input}
      error={error}
      inputRef={inputRef}
      placeholder={
        shown.length > 0
          ? undefined
          : placeholder
          ? t('Type an argument and press Enter, e.g. {{example}}', { example: placeholder })
          : t('Type an argument and press Enter')
      }
      helperText={helperText}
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
              {shown.map(({ arg, i }) => (
                <ArgChip
                  key={`${i}-${arg}`}
                  arg={arg}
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
              disabled={!input.trim() && editing === null}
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
