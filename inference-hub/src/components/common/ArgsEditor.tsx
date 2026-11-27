/**
 * Editor of extra server arguments: type an argument and press Enter to add it as a row; rows can
 * be edited and removed. The value is the single string the resource stores, shown below.
 */
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  FormHelperText,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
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

function ArgRow({
  arg,
  warning,
  onChange,
  onRemove,
}: {
  arg: string;
  warning: string;
  onChange: (next: string) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(arg);
  const flag = flagOf(arg);
  const value = flag ? arg.slice(flag.length + 1) : '';
  const save = () => {
    setEditing(false);
    const next = normalizeArg(draft);
    if (!next) onRemove();
    else if (next !== arg) onChange(next);
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.25,
        py: 0.5,
        minHeight: 40,
        borderBottom: 1,
        borderColor: 'divider',
        '&:last-of-type': { borderBottom: 0 },
      }}
    >
      {editing ? (
        <TextField
          size="small"
          fullWidth
          value={draft}
          inputRef={el => el?.focus()}
          onChange={e => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            } else if (e.key === 'Escape') {
              setDraft(arg);
              setEditing(false);
            }
          }}
          inputProps={{ 'aria-label': t('Edit {{arg}}', { arg }), sx: { fontFamily: 'monospace' } }}
        />
      ) : (
        <Box
          sx={{
            flexGrow: 1,
            minWidth: 0,
            display: 'flex',
            gap: 1.5,
            alignItems: 'baseline',
            fontFamily: 'monospace',
            fontSize: '0.875rem',
          }}
        >
          <Box component="span" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            {flag || arg}
          </Box>
          {flag && value && (
            <Box component="span" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>
              {value}
            </Box>
          )}
        </Box>
      )}
      {warning && !editing && (
        <Tooltip title={t(warning)}>
          <Box sx={{ color: 'warning.main', display: 'flex' }} aria-label={t(warning)}>
            <Icon icon="mdi:alert" width={18} />
          </Box>
        </Tooltip>
      )}
      {!editing && (
        <Tooltip title={t('Edit')}>
          <IconButton
            size="small"
            aria-label={t('Edit {{arg}}', { arg })}
            onClick={() => {
              setDraft(arg);
              setEditing(true);
            }}
          >
            <Icon icon="mdi:pencil-outline" width={18} />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title={t('Remove')}>
        <IconButton size="small" aria-label={t('Remove {{arg}}', { arg })} onClick={onRemove}>
          <Icon icon="mdi:close" width={18} />
        </IconButton>
      </Tooltip>
    </Box>
  );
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
  placeholder?: string;
  helperText?: React.ReactNode;
  error?: boolean;
}) {
  const [entries, setEntries] = React.useState<string[]>(() => parseArgs(value));
  const [input, setInput] = React.useState('');
  // A value set from outside (a profile, an edited endpoint) replaces the rows.
  React.useEffect(() => {
    if (value !== joinArgs(entries)) setEntries(parseArgs(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: string[]) => {
    setEntries(next);
    onChange(joinArgs(next));
  };
  const add = () => {
    const added = parseArgs(input.trim()).map(normalizeArg).filter(Boolean);
    if (added.length === 0) return;
    commit([...entries, ...added]);
    setInput('');
  };
  const warnings = argWarnings(entries, target);
  const stored = joinArgs(entries);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <TextField
        fullWidth
        label={label}
        placeholder={placeholder}
        value={input}
        error={error}
        onChange={e => setInput(e.target.value)}
        // An argument typed but not added yet is kept when the field is left.
        onBlur={add}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <Button
                size="small"
                onMouseDown={e => e.preventDefault()}
                onClick={add}
                disabled={!input.trim()}
                startIcon={<Icon icon="mdi:keyboard-return" width={16} />}
              >
                {t('Add')}
              </Button>
            </InputAdornment>
          ),
          sx: { fontFamily: 'monospace' },
        }}
        helperText={t('Type an argument and press Enter. Paste several at once to add them all.')}
      />
      {entries.length > 0 && (
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          {entries.map((arg, i) => (
            <ArgRow
              key={`${i}-${arg}`}
              arg={arg}
              warning={warnings[i]}
              onChange={next => commit(entries.map((e, j) => (j === i ? next : e)))}
              onRemove={() => commit(entries.filter((_, j) => j !== i))}
            />
          ))}
        </Paper>
      )}
      {warnings.some(Boolean) && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
          {Array.from(new Set(warnings.filter(Boolean))).map(w => (
            <Typography key={w} variant="caption" color="warning.main">
              {t(w)}
            </Typography>
          ))}
        </Box>
      )}
      {stored && (
        <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>
          {target === 'env' ? 'VLLM_ADDITIONAL_ARGS: ' : t('Arguments: ')}
          <Box component="span" sx={{ fontFamily: 'monospace' }}>
            {stored}
          </Box>
        </Typography>
      )}
      {helperText && <FormHelperText error={error}>{helperText}</FormHelperText>}
    </Box>
  );
}
