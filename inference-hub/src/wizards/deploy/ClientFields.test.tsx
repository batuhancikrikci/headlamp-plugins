import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { NO_CLIENTS } from '../../resources/priorityClasses';
import { ClientFields, takenClients } from './ClientFields';

describe('ClientFields', () => {
  it('splits a pasted list into clients of the class', () => {
    const onChange = vi.fn();
    render(<ClientFields clients={NO_CLIENTS} onChange={onChange} />);
    const field = screen.getByLabelText('Critical clients (priority 100)');
    fireEvent.change(field, { target: { value: 'team-a-live, team-b-live' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith({
      ...NO_CLIENTS,
      critical: ['team-a-live', 'team-b-live'],
    });
  });

  it('keeps text that was not confirmed when the field loses focus', () => {
    const onChange = vi.fn();
    render(<ClientFields clients={NO_CLIENTS} onChange={onChange} />);
    const field = screen.getByLabelText('Batch clients (priority -10)');
    field.focus();
    fireEvent.change(field, { target: { value: 'nightly' } });
    fireEvent.blur(field);
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_CLIENTS, batch: ['nightly'] });
  });
});

describe('takenClients', () => {
  it('tells objectives of this pool from those of another one', () => {
    const objective = (name: string, pool: string) => ({
      apiVersion: 'llm-d.ai/v1alpha2',
      kind: 'InferenceObjective',
      metadata: { name, namespace: 'ai' },
      spec: {
        priority: 0,
        poolRef: { group: 'inference.networking.k8s.io', kind: 'InferencePool', name: pool },
      },
    });
    expect(
      takenClients(
        { critical: ['a', 'b'], batch: ['c'] },
        [objective('a', 'mine'), objective('b', 'other')],
        { name: 'mine', namespace: 'ai' }
      )
    ).toEqual({ here: ['a'], elsewhere: ['b'] });
  });
});
