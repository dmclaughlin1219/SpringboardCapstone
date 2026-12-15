import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmptyState from '@/components/EmptyState/EmptyState';
import Field from '@/components/Field/Field';

describe('Field', () => {
  it('labels its input', () => {
    render(<Field label="Email" name="email" type="email" />);
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('name', 'email');
  });

  it('describes the input with its hint', () => {
    render(<Field label="Password" type="password" hint="At least 8 characters." />);
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('At least 8 characters.');
  });

  it('marks the input invalid and adds the error to its description', () => {
    render(<Field label="Username" hint="3-30 characters." error="That username is taken." />);
    const input = screen.getByRole('textbox', { name: 'Username' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('3-30 characters. That username is taken.');
  });

  it('renders a textarea when asked', () => {
    render(<Field label="Bio" as="textarea" />);
    expect(screen.getByRole('textbox', { name: 'Bio' }).tagName).toBe('TEXTAREA');
  });
});

describe('EmptyState', () => {
  it('shows the title, explanation, and action', () => {
    render(
      <EmptyState
        title="Nothing charted here yet."
        action={<button type="button">Browse games</button>}
      >
        <p>Add a game and it&rsquo;ll show up on your map.</p>
      </EmptyState>,
    );
    expect(screen.getByRole('heading', { name: 'Nothing charted here yet.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse games' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('announces itself when it reports an error', () => {
    render(<EmptyState title="Reviews didn't load." tone="error" />);
    expect(screen.getByRole('alert')).toHaveTextContent("Reviews didn't load.");
  });
});
