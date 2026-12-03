import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ArgsEditor } from './ArgsEditor';

function Harness({ initial = '', onValue }: { initial?: string; onValue?: (v: string) => void }) {
  const [value, setValue] = React.useState(initial);
  return (
    <ArgsEditor
      label="Extra vLLM arguments"
      target="env"
      value={value}
      onChange={v => {
        setValue(v);
        onValue?.(v);
      }}
    />
  );
}

const input = () => screen.getByLabelText('Extra vLLM arguments');
const type = (text: string) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.keyDown(input(), { key: 'Enter' });
};

describe('ArgsEditor', () => {
  it('adds typed and pasted arguments as rows and stores them as one string', () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    type('--max-model-len 32768');
    type('--enable-prefix-caching --kv-cache-dtype=fp8');
    expect(screen.getByText('--max-model-len')).toBeTruthy();
    expect(screen.getByText('32768')).toBeTruthy();
    expect(screen.getByText('--kv-cache-dtype')).toBeTruthy();
    expect(onValue).toHaveBeenLastCalledWith(
      '--max-model-len 32768 --enable-prefix-caching --kv-cache-dtype fp8'
    );
    expect((input() as HTMLInputElement).value).toBe('');
  });

  it('shows the stored rows, edits and removes them', () => {
    const onValue = vi.fn();
    render(<Harness initial="--max-model-len=8192 --enforce-eager" onValue={onValue} />);
    fireEvent.click(screen.getByLabelText('Edit --max-model-len=8192'));
    // The chip is edited in the field and goes back to its place.
    expect((input() as HTMLInputElement).value).toBe('--max-model-len=8192');
    fireEvent.change(input(), { target: { value: '--max-model-len 4096' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onValue).toHaveBeenLastCalledWith('--max-model-len 4096 --enforce-eager');
    expect((input() as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByLabelText('Remove --enforce-eager'));
    expect(onValue).toHaveBeenLastCalledWith('--max-model-len 4096');
  });

  it('warns about a repeated flag and keeps an argument typed before leaving the field', () => {
    const onValue = vi.fn();
    render(<Harness initial="--max-model-len=8192" onValue={onValue} />);
    fireEvent.change(input(), { target: { value: '--max-model-len=4096' } });
    fireEvent.blur(input());
    expect(onValue).toHaveBeenLastCalledWith('--max-model-len=8192 --max-model-len 4096');
    expect(
      screen.getAllByLabelText('--max-model-len is given twice; the last one is used.').length
    ).toBeGreaterThan(0);
  });

  it('cancels an edit with Escape and keeps the argument', () => {
    const onValue = vi.fn();
    render(<Harness initial="--enforce-eager --max-model-len=8192" onValue={onValue} />);
    fireEvent.click(screen.getByLabelText('Edit --enforce-eager'));
    fireEvent.change(input(), { target: { value: '--foo' } });
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.getByLabelText('Edit --enforce-eager')).toBeTruthy();
    expect(onValue).not.toHaveBeenCalled();
  });

  it('removes a chip before the one being edited without losing the edit', () => {
    const onValue = vi.fn();
    render(<Harness initial="--a --b --c" onValue={onValue} />);
    fireEvent.click(screen.getByLabelText('Edit --c'));
    fireEvent.click(screen.getByLabelText('Remove --a'));
    fireEvent.change(input(), { target: { value: '--d' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onValue).toHaveBeenLastCalledWith('--b --d');
  });

  it('keeps the stored text of an argument opened and saved without a change', () => {
    const onValue = vi.fn();
    const stored = `--speculative-config '{"method":"mtp","num_speculative_tokens":3}' --x=1`;
    render(<Harness initial={stored} onValue={onValue} />);
    const label = 'Edit --speculative-config {"method":"mtp","num_speculative_tokens":3}';
    fireEvent.click(screen.getByLabelText(label));
    expect((input() as HTMLInputElement).value).toBe(
      '--speculative-config {"method":"mtp","num_speculative_tokens":3}'
    );
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onValue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Edit --x=1'));
    fireEvent.change(input(), { target: { value: '--x 2' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onValue).toHaveBeenLastCalledWith(
      `--speculative-config '{"method":"mtp","num_speculative_tokens":3}' --x 2`
    );
  });

  it('quotes a JSON value so the shell keeps it one argument', () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    type('--speculative-config {"method":"mtp"}');
    expect(onValue).toHaveBeenLastCalledWith(`--speculative-config '{"method":"mtp"}'`);
    expect(screen.getByText('{"method":"mtp"}')).toBeTruthy();
  });

  it('repairs an unquoted value when it is saved', () => {
    const onValue = vi.fn();
    render(<Harness initial={'--speculative-config {"method":"mtp"}'} onValue={onValue} />);
    // The chip shows what the shell gives vLLM: the quotes are gone.
    const label = 'Edit --speculative-config {method:mtp}';
    expect(screen.getAllByLabelText(/braces are not quoted/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText(label));
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onValue).toHaveBeenLastCalledWith(`--speculative-config '{"method":"mtp"}'`);
  });

  it('does not add text with an unclosed quote', () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    type(`--x '{"a": 1}`);
    expect(onValue).not.toHaveBeenCalled();
    expect(screen.getByText('Close the quote to add the argument.')).toBeTruthy();
  });
});
