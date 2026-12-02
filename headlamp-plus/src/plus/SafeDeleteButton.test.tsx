import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Headlamp's namespace lookup and its own buttons are the external dependency.
const labels = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Namespace: { useGet: () => [{ jsonData: { metadata: { labels: labels.value } } }, null] },
    },
  },
}));
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  DeleteButton: () => <button>stock delete</button>,
  ActionButton: ({ description, onClick }: { description: string; onClick: () => void }) => (
    <button onClick={onClick}>{description}</button>
  ),
}));

import { SafeDeleteButton } from './SafeDeleteButton';

const item = (namespace: string) => ({
  kind: 'ConfigMap',
  metadata: { name: 'settings', namespace },
  delete: vi.fn(async () => undefined),
});

describe('SafeDeleteButton', () => {
  it("keeps Headlamp's button outside protected namespaces", () => {
    labels.value = {};
    render(
      <MemoryRouter>
        <SafeDeleteButton item={item('shop')} />
      </MemoryRouter>
    );
    expect(screen.getByText('stock delete')).toBeTruthy();
  });

  it('asks for the name in a protected namespace', async () => {
    labels.value = { 'headlamp-plus/protected': 'true' };
    const target = item('payments');
    render(
      <MemoryRouter>
        <SafeDeleteButton item={target} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('Delete (protected namespace payments)'));
    const confirm = screen.getByRole('button', { name: 'Delete' });
    expect(confirm.hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Name to confirm'), { target: { value: 'settings' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(target.delete).toHaveBeenCalled());
  });
});
