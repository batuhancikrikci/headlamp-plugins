/**
 * The Delete action of the details pages. In a protected namespace (or for a protected namespace
 * itself) the object's name has to be typed to delete it; elsewhere Headlamp's own button is used.
 */
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { ActionButton, DeleteButton } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import React from 'react';
import { useHistory } from 'react-router-dom';
import {
  governingNamespace,
  isProtectedNamespace,
  PROTECTED_LABEL,
  SYSTEM_NAMESPACES,
} from './protect';

interface Item {
  kind?: string;
  metadata: { name: string; namespace?: string };
  jsonData?: { kind?: string };
  delete: () => Promise<unknown>;
}

function ConfirmDelete({
  item,
  namespace,
  onClose,
}: {
  item: Item;
  namespace: string;
  onClose: () => void;
}) {
  const history = useHistory();
  const [typed, setTyped] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = item.metadata.name;
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await item.delete();
      onClose();
      history.goBack();
    } catch (err) {
      setError((err as Error).message || String(err));
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Delete {name}?</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Alert severity="warning">
          {SYSTEM_NAMESPACES.includes(namespace)
            ? `${namespace} is a system namespace.`
            : `${namespace} is protected (label ${PROTECTED_LABEL}=true).`}{' '}
          {item.kind === 'Namespace'
            ? 'Deleting it deletes everything in it.'
            : 'Deleting this object can break the cluster or its applications.'}
        </Alert>
        <Typography variant="body2">
          Type <strong>{name}</strong> to confirm.
        </Typography>
        <TextField
          size="small"
          value={typed}
          onChange={e => setTyped(e.target.value)}
          inputProps={{ 'aria-label': 'Name to confirm' }}
        />
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          color="error"
          variant="contained"
          disabled={typed !== name || busy}
          onClick={remove}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ProtectedAwareDelete({ item, namespace }: { item: Item; namespace: string }) {
  const [ns] = K8s.ResourceClasses.Namespace.useGet(namespace);
  const [open, setOpen] = React.useState(false);
  const labels = (ns?.jsonData as { metadata?: { labels?: Record<string, string> } } | undefined)
    ?.metadata?.labels;
  if (!isProtectedNamespace(namespace, labels)) {
    return <DeleteButton item={item as never} />;
  }
  return (
    <>
      <ActionButton
        description={`Delete (protected namespace ${namespace})`}
        icon="mdi:delete-alert"
        onClick={() => setOpen(true)}
      />
      {open && <ConfirmDelete item={item} namespace={namespace} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SafeDeleteButton({ item }: { item: Item }) {
  const namespace = governingNamespace({
    kind: item.kind ?? item.jsonData?.kind,
    metadata: item.metadata,
  });
  // Cluster-scoped objects have no namespace to protect them.
  if (!namespace) return <DeleteButton item={item as never} />;
  return <ProtectedAwareDelete item={item} namespace={namespace} />;
}
