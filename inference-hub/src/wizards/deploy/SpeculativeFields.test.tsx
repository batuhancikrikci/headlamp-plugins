import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { storageKey } from '../../resources/catalog';
import { UNKNOWN_FEATURES } from '../../resources/kserveFeatures';
import { NO_SPECULATIVE } from '../../resources/speculative';
import { defaultForm, DeployForm } from './deployModel';
import { SpeculativeFields } from './SpeculativeFields';
import { StepProps } from './stepTypes';

const cache = (name: string, uri: string, nodeGroups: string[]) => ({
  metadata: { name },
  spec: { sourceModelUri: uri, nodeGroups },
});
const node = (name: string, model: string, downloaded: boolean) => ({
  metadata: { name },
  spec: { localModels: [{ modelName: model, nodeGroup: 'h100' }] },
  status: downloaded ? { modelStatus: { [model]: 'ModelDownloaded' } } : {},
});

vi.mock('../../hooks/useLive', () => ({
  useResourceList: (id: string) => ({
    items:
      id === 'localmodelcaches'
        ? [
            cache('qwen3-32b', 'hf://Qwen/Qwen3-32B', ['h100']),
            cache('qwen3-32b-eagle3', 'hf://org/Qwen3-32B-eagle3', ['h100']),
            cache('qwen3-0-6b', 'hf://Qwen/Qwen3-0.6B', ['h100']),
            cache('llama-draft', 'hf://org/llama-draft', ['l40s']),
          ]
        : [
            node('a', 'qwen3-32b-eagle3', true),
            node('b', 'qwen3-32b-eagle3', false),
            node('a', 'qwen3-0-6b', false),
          ],
    loading: false,
  }),
}));

function Harness({ onForm }: { onForm: (f: DeployForm) => void }) {
  const [form, setForm] = React.useState<DeployForm>({
    ...defaultForm('ai'),
    source: 'catalog',
    cacheName: 'qwen3-32b',
    name: 'qwen3-32b',
    speculative: { ...NO_SPECULATIVE, method: 'eagle3' },
  });
  const update = React.useCallback((p: Partial<DeployForm>) => {
    setForm(f => {
      const next = { ...f, ...p };
      onForm(next);
      return next;
    });
  }, []);
  const props: StepProps = {
    form,
    update,
    errors: {},
    discovery: {
      resources: {
        localmodelcaches: [
          {
            group: 'serving.kserve.io',
            version: 'v1alpha1',
            apiVersion: 'serving.kserve.io/v1alpha1',
          },
        ],
      },
      groups: {},
      warnings: [],
      discoveredAt: 0,
    },
    features: { ...UNKNOWN_FEATURES, known: true },
    scheduler: { loading: false },
  };
  return <SpeculativeFields {...props} />;
}

describe('SpeculativeFields', () => {
  it('offers catalog models of the node group and reads the pick through the main PVC', () => {
    let form: DeployForm | undefined;
    render(<Harness onForm={f => (form = f)} />);
    fireEvent.mouseDown(screen.getByLabelText('Draft or EAGLE model'));
    const list = within(screen.getByRole('listbox'));
    // The main model is not offered.
    expect(list.queryByText('qwen3-32b')).toBeNull();
    expect(list.getByText('Not cached on node group h100, where the main model is.')).toBeTruthy();
    expect(list.getByText('Not downloaded on node group h100 yet.')).toBeTruthy();

    fireEvent.click(list.getByText('qwen3-32b-eagle3'));
    expect(form?.speculative).toMatchObject({
      cache: 'qwen3-32b-eagle3',
      storageKey: storageKey('hf://org/Qwen3-32B-eagle3'),
      pvc: 'qwen3-32b-h100',
    });
    expect(form?.speculativeBlocked).toBe('');
    expect(screen.getByText('Downloaded on 1 of 2 nodes of h100.')).toBeTruthy();
  });
});
