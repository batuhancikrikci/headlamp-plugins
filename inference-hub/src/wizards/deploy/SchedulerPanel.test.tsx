import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { UNKNOWN_FEATURES } from '../../resources/kserveFeatures';
import { defaultForm, DeployForm } from './deployModel';
import { SchedulerPanel } from './SchedulerPanel';
import { StepProps } from './stepTypes';

vi.mock('../../hooks/useLive', () => ({
  useResourceList: () => ({ items: [], loading: false, notInstalled: false }),
  useCoreList: () => ({ items: [{ metadata: { name: 'epp' }, data: { 'c.yaml': '' } }] }),
}));

function Harness({
  patch = {},
  eppVersion,
  onForm,
  objectives = false,
}: {
  patch?: Partial<DeployForm>;
  eppVersion?: string;
  onForm?: (f: DeployForm) => void;
  objectives?: boolean;
}) {
  const [form, setForm] = React.useState<DeployForm>({
    ...defaultForm('ai'),
    name: 'm',
    servedModelName: 'qwen',
    ...patch,
  });
  const update = React.useCallback((p: Partial<DeployForm>) => {
    setForm(f => {
      const next = { ...f, ...p };
      onForm?.(next);
      return next;
    });
  }, []);
  const props: StepProps = {
    form,
    update,
    errors: {},
    discovery: {
      resources: objectives
        ? { inferenceobjectives: [{ group: 'llm-d.ai', version: 'v1', apiVersion: 'llm-d.ai/v1' }] }
        : {},
      groups: {},
      warnings: [],
      discoveredAt: 0,
    },
    features: { ...UNKNOWN_FEATURES, known: true, schedulerTokenizer: true },
    scheduler: eppVersion
      ? {
          eppVersion,
          source: { namespace: 'kserve', name: 'kserve-config-llm-scheduler' },
          loading: false,
        }
      : { loading: false },
  };
  return <SchedulerPanel {...props} />;
}

const card = (title: string) => screen.getByText(title).closest('button') as HTMLButtonElement;

describe('SchedulerPanel', () => {
  it('shows the release and enables the templates it knows', () => {
    const onForm = vi.fn();
    render(<Harness eppVersion="1.1.0" onForm={onForm} />);
    expect(screen.getByText(/llm-d router 1.1.0, from the KServe scheduler preset/)).toBeTruthy();
    expect(onForm).toHaveBeenCalledWith(expect.objectContaining({ eppVersion: '1.1.0' }));
    expect(card('Least busy server').disabled).toBe(false);
    fireEvent.click(card('Precise prefix cache'));
    const last = onForm.mock.calls[onForm.mock.calls.length - 1][0] as DeployForm;
    expect(last.schedulerStrategy).toBe('precise');
    expect(last.extraArgs).toContain('--kv-events-config');
    expect(screen.getByText(/vLLM has to publish its KV cache events/)).toBeTruthy();
  });

  it('sets the weights and thresholds of the prefix cache + load config', () => {
    const onForm = vi.fn();
    render(<Harness eppVersion="0.9.0" onForm={onForm} />);
    fireEvent.click(card('Prefix cache + load'));
    const threshold = screen.getByLabelText(
      'Waiting requests for a score of 0'
    ) as HTMLInputElement;
    // Empty fields show the defaults of the plugins.
    expect(threshold.placeholder).toBe('128');
    fireEvent.change(threshold, { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Weight of waiting requests'), {
      target: { value: '5' },
    });
    const last = onForm.mock.calls[onForm.mock.calls.length - 1][0] as DeployForm;
    expect(last.schedulerStrategy).toBe('hybrid');
    expect(last.schedulerPlugins.scorers[0]).toMatchObject({
      type: 'load-aware-scorer',
      weight: 5,
      params: { threshold: 5 },
    });
    // The block size of prefix matching changed in llm-d router 1.0.
    fireEvent.click(screen.getByText('Prefix matching'));
    expect((screen.getByLabelText('Block size (tokens)') as HTMLInputElement).placeholder).toBe(
      '16'
    );
  });

  it('builds a config from plugins and hands it on as YAML', () => {
    const onForm = vi.fn();
    const last = () => onForm.mock.calls[onForm.mock.calls.length - 1][0] as DeployForm;
    render(<Harness eppVersion="1.1.0" onForm={onForm} />);
    fireEvent.click(card('Prefix cache + load'));
    fireEvent.change(screen.getByLabelText('Weight of the prefix cache'), {
      target: { value: '3' },
    });
    // The builder starts from the plugins set so far.
    fireEvent.click(screen.getByText('Customize in the builder'));
    expect(last().schedulerStrategy).toBe('builder');
    expect(last().schedulerPlugins.scorers[1]).toMatchObject({
      type: 'prefix-cache-scorer',
      weight: 3,
    });

    fireEvent.mouseDown(screen.getByLabelText('Add a scorer'));
    fireEvent.click(screen.getByRole('option', { name: /Same server for a session/ }));
    expect(last().schedulerPlugins.scorers.map(s => s.type)).toEqual([
      'load-aware-scorer',
      'prefix-cache-scorer',
      'session-affinity-scorer',
    ]);
    // Experimental from llm-d router 0.10 on.
    expect(
      screen.getByText(/session-affinity-scorer: experimental in llm-d router 1.1.0/)
    ).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Remove Waiting requests'));
    expect(last().schedulerPlugins.scorers.map(s => s.type)).toEqual([
      'prefix-cache-scorer',
      'session-affinity-scorer',
    ]);

    fireEvent.mouseDown(screen.getByLabelText('Picker'));
    fireEvent.click(screen.getByRole('option', { name: 'Random, weighted by score' }));
    fireEvent.change(screen.getByLabelText('Temperature'), { target: { value: '0.5' } });
    expect(last().schedulerPlugins.picker).toMatchObject({
      type: 'weighted-random-picker',
      params: { temperature: 0.5 },
    });

    fireEvent.click(screen.getByText('Edit as YAML'));
    expect(last().schedulerStrategy).toBe('custom');
    expect(last().schedulerConfigYaml).toContain('type: weighted-random-picker');
    expect(last().schedulerConfigYaml).toContain(
      'pluginRef: prefix-cache-scorer\n        weight: 3'
    );
  });

  it('disables the templates when the release is unknown', () => {
    render(<Harness />);
    expect(screen.getByText(/could not be read from the KServe scheduler preset/)).toBeTruthy();
    expect(card('Least busy server').disabled).toBe(true);
    expect(card('Custom config').disabled).toBe(false);
  });

  it('asks for the ConfigMap and offers a template for a custom config', () => {
    render(<Harness eppVersion="0.9.0" patch={{ schedulerStrategy: 'configMap' }} />);
    expect(screen.getByLabelText('ConfigMap')).toBeTruthy();
    fireEvent.click(card('Custom config'));
    fireEvent.click(screen.getByText('Start from the least busy server config'));
    const yamlField = screen.getByLabelText('EndpointPickerConfig') as HTMLTextAreaElement;
    expect(yamlField.value).toContain('apiVersion: llm-d.ai/v1alpha1');
  });

  it('hides the scheduler settings for an existing pool', () => {
    render(<Harness eppVersion="1.0.0" patch={{ schedulerPool: 'shared' }} />);
    expect(screen.getByLabelText('InferencePool')).toBeTruthy();
    expect(screen.queryByText('Least busy server')).toBeNull();
  });

  it('offers flow control only for the configs the wizard writes', () => {
    const onForm = vi.fn();
    render(<Harness eppVersion="1.1.0" onForm={onForm} patch={{ schedulerStrategy: 'load' }} />);
    const flow = screen.getByLabelText('Flow control') as HTMLInputElement;
    expect(flow.disabled).toBe(false);
    fireEvent.click(flow);
    expect(onForm).toHaveBeenLastCalledWith(expect.objectContaining({ flowControl: true }));
    fireEvent.click(card('KServe default'));
    expect(onForm).toHaveBeenLastCalledWith(
      expect.objectContaining({ schedulerStrategy: 'default', flowControl: false })
    );
    expect((screen.getByLabelText('Flow control') as HTMLInputElement).disabled).toBe(true);
  });

  it('sets the queue limits of flow control and explains the standby schedulers', () => {
    const onForm = vi.fn();
    render(
      <Harness
        eppVersion="0.9.0"
        onForm={onForm}
        patch={{ schedulerStrategy: 'load', flowControl: true }}
      />
    );
    const wait = screen.getByLabelText('Longest wait (seconds)') as HTMLInputElement;
    expect(wait.value).toBe('60');
    expect(screen.getByText(/served in turn.*x-llm-d-inference-fairness-id/)).toBeTruthy();
    fireEvent.change(wait, { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Batch queue'), { target: { value: '50' } });
    expect(onForm).toHaveBeenLastCalledWith(
      expect.objectContaining({
        queueTtl: 30,
        queueLimits: { critical: 5000, standard: 5000, batch: 50 },
      })
    );
    expect(screen.queryByText(/KServe runs one active scheduler/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Scheduler replicas'), { target: { value: '2' } });
    expect(screen.getByText(/KServe runs one active scheduler/)).toBeTruthy();
  });

  it('asks for the requests per server when they decide the saturation', () => {
    const onForm = vi.fn();
    render(
      <Harness
        eppVersion="0.9.0"
        onForm={onForm}
        patch={{ schedulerStrategy: 'load', flowControl: true }}
      />
    );
    expect(screen.queryByLabelText('Requests per server')).toBeNull();
    fireEvent.click(screen.getByLabelText(/A number of requests per server/));
    fireEvent.change(screen.getByLabelText('Requests per server'), { target: { value: '24' } });
    expect(onForm).toHaveBeenLastCalledWith(
      expect.objectContaining({ saturation: 'concurrency', maxConcurrency: 24 })
    );
    expect(screen.queryByText(/needs --allow-experimental-plugins/)).toBeNull();
    fireEvent.click(screen.getByLabelText('Count every API key as a team'));
    expect(onForm).toHaveBeenLastCalledWith(expect.objectContaining({ teamFromClass: true }));
    expect(screen.getByText(/needs --allow-experimental-plugins to start/)).toBeTruthy();
  });

  it('writes the running requests into the vLLM arguments', () => {
    const onForm = vi.fn();
    render(
      <Harness
        eppVersion="0.9.0"
        onForm={onForm}
        patch={{ schedulerStrategy: 'load', flowControl: true, extraArgs: '--enforce-eager' }}
      />
    );
    fireEvent.click(screen.getByLabelText(/Requests waiting in vLLM/));
    fireEvent.change(screen.getByLabelText('Running requests per server'), {
      target: { value: '16' },
    });
    expect(onForm).toHaveBeenLastCalledWith(
      expect.objectContaining({
        saturation: 'queue',
        queueDepth: 1,
        extraArgs: '--enforce-eager --max-num-seqs 16',
      })
    );
    expect((screen.getByLabelText('Running requests per server') as HTMLInputElement).value).toBe(
      '16'
    );
    fireEvent.change(screen.getByLabelText('Running requests per server'), {
      target: { value: '' },
    });
    expect(onForm).toHaveBeenLastCalledWith(
      expect.objectContaining({ extraArgs: '--enforce-eager' })
    );
  });

  it('creates priority classes with a new service and warns without flow control', () => {
    const onForm = vi.fn();
    render(<Harness eppVersion="0.10.0" onForm={onForm} objectives />);
    expect(screen.getByText(/x-llm-d-inference-objective/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Create priority classes with the service'));
    expect(onForm).toHaveBeenLastCalledWith(expect.objectContaining({ priorityClasses: true }));
    expect(screen.getByText('m-critical')).toBeTruthy();
    expect(screen.getByText(/Flow control is off/)).toBeTruthy();
  });

  it('says when the cluster has no InferenceObjective API', () => {
    render(<Harness eppVersion="1.1.0" />);
    expect(screen.getByText(/does not serve the InferenceObjective API/)).toBeTruthy();
  });
});
