import { fireEvent, render, screen } from '@testing-library/react';
import { TargetLabels } from './TargetLabels';

const svc = (name: string, component: string) => ({
  metadata: {
    name,
    namespace: 'llm',
    labels: {
      'app.kubernetes.io/name': 'qwen',
      'app.kubernetes.io/component': component,
      'helm.sh/chart': 'qwen-1.0.0',
    },
  },
});
const workload = svc('qwen-kserve-workload-svc', 'llminferenceservice-workload');
const epp = svc('qwen-epp-service', 'llminferenceservice-router-scheduler');

describe('TargetLabels', () => {
  it('warns that the selector also matches a neighbour and narrows it to the chosen Service', () => {
    const onSelector = vi.fn();
    render(
      <TargetLabels
        kind="ServiceMonitor"
        target={workload}
        selector={{ matchLabels: { 'app.kubernetes.io/name': 'qwen' } }}
        matched={[workload, epp]}
        candidates={[workload, epp]}
        onSelector={onSelector}
      />
    );
    expect(screen.getByText(/The selector also matches llm\/qwen-epp-service/)).toBeTruthy();
    fireEvent.click(screen.getByText('Only this Service'));
    expect(onSelector).toHaveBeenCalledWith({
      matchLabels: {
        'app.kubernetes.io/name': 'qwen',
        'app.kubernetes.io/component': 'llminferenceservice-workload',
      },
    });
  });

  it('adds and removes a label of the chosen Service', () => {
    const onSelector = vi.fn();
    render(
      <TargetLabels
        kind="ServiceMonitor"
        target={workload}
        selector={{ matchLabels: { 'app.kubernetes.io/name': 'qwen' } }}
        matched={[workload]}
        candidates={[workload]}
        onSelector={onSelector}
      />
    );
    fireEvent.click(screen.getByText('app.kubernetes.io/component=llminferenceservice-workload'));
    expect(onSelector).toHaveBeenLastCalledWith({
      matchLabels: {
        'app.kubernetes.io/name': 'qwen',
        'app.kubernetes.io/component': 'llminferenceservice-workload',
      },
    });
    fireEvent.click(screen.getByText('app.kubernetes.io/name=qwen'));
    expect(onSelector).toHaveBeenLastCalledWith({ matchLabels: {} });
  });

  it('says when a neighbour carries the same labels', () => {
    const twin = { metadata: { ...workload.metadata, name: 'qwen-headless' } };
    render(
      <TargetLabels
        kind="ServiceMonitor"
        target={workload}
        selector={{ matchLabels: { 'app.kubernetes.io/name': 'qwen' } }}
        matched={[workload, twin]}
        candidates={[workload, twin]}
        onSelector={() => undefined}
      />
    );
    expect(screen.getByText(/no label selector tells them apart/)).toBeTruthy();
    expect(screen.queryByText('Only this Service')).toBeNull();
  });
});
