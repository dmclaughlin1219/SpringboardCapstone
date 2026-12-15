import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import StarRating, { RatingDisplay } from '@/components/StarRating/StarRating';

describe('RatingDisplay', () => {
  it('has one accessible name for the whole row', () => {
    render(<RatingDisplay value={4.3} label="Average rating" />);
    expect(screen.getByRole('img', { name: 'Average rating 4.3 out of 5' })).toBeInTheDocument();
  });

  it('writes whole ratings without a decimal', () => {
    render(<RatingDisplay value={4} />);
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeInTheDocument();
  });

  it('fills the last rose partly for a fractional average', () => {
    const { container } = render(<RatingDisplay value={4.3} />);
    const fills = [...container.querySelectorAll('[style*="width: "]')]
      .map((el) => el.style.width)
      .filter((width) => width.endsWith('%'));
    expect(fills).toHaveLength(5);
    expect(fills.slice(0, 4)).toEqual(['100%', '100%', '100%', '100%']);
    expect(parseFloat(fills[4])).toBeCloseTo(30, 5);
  });

  it('renders nothing when there is no rating', () => {
    const { container } = render(<RatingDisplay value={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// A controlled wrapper, the way a form uses the input.
function RatingField({ initial = null, onChange = () => {}, error }) {
  const [value, setValue] = useState(initial);
  return (
    <StarRating
      value={value}
      error={error}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('StarRating input', () => {
  it('is a labeled radio group with five described options', () => {
    render(<RatingField />);
    const group = screen.getByRole('group', { name: 'Your rating' });
    expect(group).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(
      screen.getByRole('radio', { name: '5 out of 5, An all-time favorite' }),
    ).toBeInTheDocument();
  });

  it('selects a rating on click and reports it', async () => {
    const onChange = vi.fn();
    render(<RatingField onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: /^4 out of 5/ }));
    expect(onChange).toHaveBeenCalledWith(4);
    expect(screen.getByRole('radio', { name: /^4 out of 5/ })).toBeChecked();
    expect(screen.getByText('4 of 5 / Great')).toBeInTheDocument();
  });

  it('can be changed with the arrow keys like any radio group', async () => {
    const onChange = vi.fn();
    render(<RatingField initial={2} onChange={onChange} />);
    screen.getByRole('radio', { name: /^2 out of 5/ }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(3);
    expect(screen.getByRole('radio', { name: /^3 out of 5/ })).toBeChecked();
  });

  it('previews a value on hover without choosing it', () => {
    const onChange = vi.fn();
    const { container } = render(<RatingField initial={1} onChange={onChange} />);
    const labels = container.querySelectorAll('label');
    fireEvent.mouseEnter(labels[4]);
    expect(screen.getByText('5 of 5 / An all-time favorite')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.mouseLeave(labels[4].parentElement.parentElement);
    expect(screen.getByText('1 of 5 / Not for me')).toBeInTheDocument();
  });

  it('prompts for a choice when nothing is selected', () => {
    render(<RatingField />);
    expect(screen.getByText('Choose 1 to 5')).toBeInTheDocument();
  });

  it('links an error message to the group', () => {
    render(<RatingField error="Choose a rating from 1 to 5." />);
    const group = screen.getByRole('group', { name: 'Your rating' });
    expect(group).toHaveAccessibleDescription('Choose a rating from 1 to 5.');
    expect(group).toHaveAttribute('aria-invalid', 'true');
  });
});
