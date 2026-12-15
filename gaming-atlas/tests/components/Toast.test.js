import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION_MS, ToastProvider } from '@/context/ToastContext';
import { useToast } from '@/hooks/useToast';

function SaveButton() {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast('Saved.')}>
      Save
    </button>
  );
}

function renderToasts() {
  return render(
    <ToastProvider>
      <SaveButton />
    </ToastProvider>,
  );
}

describe('toasts', () => {
  it('puts the message in a polite live region', async () => {
    const { container } = renderToasts();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).toHaveTextContent('Saved.');
  });

  it('can be dismissed', async () => {
    renderToasts();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('disappears on its own after a few seconds', () => {
    vi.useFakeTimers();
    renderToasts();
    act(() => screen.getByRole('button', { name: 'Save' }).click());
    expect(screen.getByText('Saved.')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('refuses to be used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<SaveButton />)).toThrow('useToast must be used inside <ToastProvider>.');
  });
});
