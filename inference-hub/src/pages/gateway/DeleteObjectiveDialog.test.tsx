import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { deleteObject } from '../../api/mutations';
import { normalizePool } from '../../resources/inference';
import { DeleteObjectiveDialog } from './DeleteObjectiveDialog';

vi.mock('../../hooks/useCluster', () => ({ useCurrentCluster: () => 'c1' }));
vi.mock('../../api/mutations', () => ({ deleteObject: vi.fn() }));

const pool = (name: string) =>
  normalizePool({
    apiVersion: 'inference.networking.k8s.io/v1',
    kind: 'InferencePool',
    metadata: { name, namespace: 'ai' },
  });
const objective = (...pools: string[]) => ({
  apiVersion: 'llm-d.ai/v1',
  kind: 'InferenceObjective',
  metadata: { name: 'q-critical', namespace: 'ai' },
  spec: { priority: 100, poolRefs: pools.map(name => ({ name })) },
});

describe('DeleteObjectiveDialog', () => {
  beforeEach(() => {
    vi.mocked(deleteObject).mockReset();
  });

  it('deletes only after the confirmation', async () => {
    vi.mocked(deleteObject).mockResolvedValue(undefined);
    const onClose = vi.fn();
    const target = objective('a');
    render(
      <DeleteObjectiveDialog objective={target} pools={[pool('a'), pool('b')]} onClose={onClose} />
    );
    expect(screen.getByText('InferenceObjective ai/q-critical, priority 100.')).toBeTruthy();
    expect(screen.queryByText(/It applies to/)).toBeNull();
    expect(deleteObject).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Delete'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(deleteObject).toHaveBeenCalledWith(target, { cluster: 'c1' });
  });

  it('names every pool the objective applies to', () => {
    render(
      <DeleteObjectiveDialog
        objective={objective('a', 'b')}
        pools={[pool('a'), pool('b'), pool('c')]}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('It applies to 2 pools: a, b.')).toBeTruthy();
  });

  it('stays open and shows the error when deleting fails', async () => {
    vi.mocked(deleteObject).mockRejectedValue(new Error('forbidden'));
    const onClose = vi.fn();
    render(
      <DeleteObjectiveDialog objective={objective('a')} pools={[pool('a')]} onClose={onClose} />
    );
    fireEvent.click(screen.getByText('Delete'));
    expect(await screen.findByText('forbidden')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
