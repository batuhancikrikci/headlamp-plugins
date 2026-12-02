/** "Copy" header action of the details pages: kubectl commands and the object's clean YAML. */
import { ActionButton } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Menu, MenuItem, Snackbar } from '@mui/material';
import React from 'react';
import { cleanYaml, Copyable, kubectlCommands } from './copy';

export function CopyMenu({ item }: { item: { jsonData: Copyable } }) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const [copied, setCopied] = React.useState<string | null>(null);
  const json = item.jsonData;
  const entries = [
    ...kubectlCommands(json),
    { label: 'YAML without status and server fields', text: '' },
  ];
  const copy = async (label: string, text: string) => {
    setAnchor(null);
    try {
      await navigator.clipboard.writeText(text || cleanYaml(json));
      setCopied(`Copied: ${label}`);
    } catch {
      setCopied('The clipboard is not available');
    }
  };
  return (
    <>
      <span onClickCapture={e => setAnchor(e.currentTarget as HTMLElement)}>
        <ActionButton description="Copy" icon="mdi:content-copy" onClick={() => undefined} />
      </span>
      <Menu open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {entries.map(e => (
          <MenuItem key={e.label} onClick={() => copy(e.label, e.text)}>
            {e.label}
          </MenuItem>
        ))}
      </Menu>
      <Snackbar
        open={!!copied}
        autoHideDuration={2500}
        onClose={() => setCopied(null)}
        message={copied}
      />
    </>
  );
}
