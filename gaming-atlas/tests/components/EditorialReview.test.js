import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EditorialReview from '@/components/EditorialReview/EditorialReview';
import { mockFetch, renderWithProviders, sampleUser } from '../helpers/render.js';

const hades = { id: 49, slug: 'hades', title: 'Hades' };
const editor = { ...sampleUser, username: 'wayfinder', role: 'editor' };
const admin = { ...sampleUser, username: 'boss', role: 'admin' };
const log = {
  score: 4.5,
  headline: 'Death is just the beginning',
  body: 'Every run moves the story forward.',
  publishedAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-03T12:00:00.000Z',
  author: { username: 'wayfinder', avatarIcon: null },
};

const renderLog = (editorial, user, onSaved = vi.fn()) =>
  renderWithProviders(<EditorialReview game={hades} editorial={editorial} onSaved={onSaved} />, {
    user,
  });

describe('EditorialReview', () => {
  it('shows the score, headline, entry, and a signed byline to everyone', () => {
    renderLog(log, null);
    expect(screen.getByRole('img', { name: 'Wayfinder score 4.5 out of 5' })).toBeInTheDocument();
    expect(screen.getByText('Death is just the beginning')).toBeInTheDocument();
    expect(screen.getByText('Every run moves the story forward.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'wayfinder' })).toHaveAttribute('href', '/u/wayfinder');
    expect(screen.getByText(/updated/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders nothing for a member when there is no log', () => {
    renderLog(null, sampleUser);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Wayfinder/)).not.toBeInTheDocument();
  });

  it('credits a deleted author without a link', () => {
    renderLog({ ...log, author: null }, null);
    expect(screen.getByText(/a former Wayfinder/)).toBeInTheDocument();
  });

  it('lets a Wayfinder write the first log, checking the fields first', async () => {
    const fetchMock = mockFetch({ status: 201, body: { editorial: log } });
    const onSaved = vi.fn();
    renderLog(null, editor, onSaved);

    await userEvent.click(screen.getByRole('button', { name: 'Write the log' }));
    await userEvent.click(screen.getByRole('button', { name: 'Publish the log' }));
    const score = screen.getByRole('combobox', { name: 'Score' });
    expect(score).toHaveAccessibleDescription('Score is required (1-5).');
    expect(score).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.selectOptions(score, '4.5 out of 5');
    await userEvent.type(screen.getByRole('textbox', { name: 'Log entry' }), 'Superb.');
    await userEvent.click(screen.getByRole('button', { name: 'Publish the log' }));

    expect(await screen.findByText('Wayfinder’s Log published.')).toBeInTheDocument();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/games/hades/editorial');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({ score: 4.5, headline: null, body: 'Superb.' });
    expect(onSaved).toHaveBeenCalled();
  });

  it('opens an existing log for editing with its values filled in', async () => {
    const fetchMock = mockFetch({ status: 200, body: { editorial: log } });
    renderLog(log, editor);
    expect(screen.queryByRole('button', { name: 'Remove the log' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit the log' }));
    expect(screen.getByRole('combobox', { name: 'Score' })).toHaveValue('4.5');
    expect(screen.getByRole('textbox', { name: 'Headline (optional)' })).toHaveValue(
      'Death is just the beginning',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save the log' }));
    expect(await screen.findByText('Wayfinder’s Log updated.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows field messages from the API', async () => {
    mockFetch({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Some fields need attention.',
          fields: { body: 'Write the log entry.' },
        },
      },
    });
    renderLog(log, editor);
    await userEvent.click(screen.getByRole('button', { name: 'Edit the log' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save the log' }));
    expect(await screen.findByRole('textbox', { name: 'Log entry' })).toHaveAccessibleDescription(
      /Write the log entry\./,
    );
  });

  it('lets an admin remove the log after confirming', async () => {
    const fetchMock = mockFetch({ status: 200, body: { deleted: true } });
    const onSaved = vi.fn();
    renderLog(log, admin, onSaved);

    await userEvent.click(screen.getByRole('button', { name: 'Remove the log' }));
    const confirm = screen.getByRole('group', { name: 'Confirm removal' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove the log' }));

    expect(await screen.findByText('Wayfinder’s Log removed.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/games/hades/editorial',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(onSaved).toHaveBeenCalled();
  });
});
