import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionToken } from '@/lib/auth/session';
import { query } from '@/lib/db';
import editorialHandler from '@/pages/api/games/[slug]/editorial';
import gameHandler from '@/pages/api/games/[slug]/index';
import { callApi } from '../helpers/api.js';
import { truncateAll } from '../helpers/db.js';
import { createEditorialReview, createGame, createUser } from '../helpers/fixtures.js';

let hades;
let sessions;

beforeEach(async () => {
  await truncateAll();
  hades = await createGame({ title: 'Hades', slug: 'hades' });
  const [member, editor, otherEditor, admin] = await Promise.all([
    createUser({ username: 'member' }),
    createUser({ username: 'wayfinder', role: 'editor' }),
    createUser({ username: 'second_wayfinder', role: 'editor' }),
    createUser({ username: 'boss', role: 'admin' }),
  ]);
  sessions = {
    member: await createSessionToken(member.id),
    editor: await createSessionToken(editor.id),
    otherEditor: await createSessionToken(otherEditor.id),
    admin: await createSessionToken(admin.id),
    ids: { editor: editor.id },
  };
});

const entry = { score: 4.5, headline: '  Death is just the beginning  ', body: '  Superb.  ' };
const put = (body, { as, slug = 'hades' } = {}) =>
  callApi(editorialHandler, {
    method: 'PUT',
    query: { slug },
    body,
    session: as ? sessions[as] : undefined,
  });
const remove = ({ as, slug = 'hades' } = {}) =>
  callApi(editorialHandler, {
    method: 'DELETE',
    query: { slug },
    session: as ? sessions[as] : undefined,
  });

describe('PUT /api/games/[slug]/editorial', () => {
  it('lets an editor publish the log (201), trimmed and signed', async () => {
    const res = await put(entry, { as: 'editor' });
    expect(res.status).toBe(201);
    expect(res.body.editorial).toMatchObject({
      score: 4.5,
      headline: 'Death is just the beginning',
      body: 'Superb.',
      author: { username: 'wayfinder', avatarIcon: null },
    });

    const game = await callApi(gameHandler, { query: { slug: 'hades' } });
    expect(game.body.game.editorial).toMatchObject({ score: 4.5, body: 'Superb.' });
  });

  it('keeps one log per game: a second save replaces it (200) and takes the byline', async () => {
    await put(entry, { as: 'editor' });
    const first = await query('SELECT published_at FROM editorial_reviews');

    const res = await put({ score: 3, body: 'Rewritten.' }, { as: 'otherEditor' });
    expect(res.status).toBe(200);
    expect(res.body.editorial).toMatchObject({
      score: 3,
      headline: null,
      body: 'Rewritten.',
      author: { username: 'second_wayfinder' },
    });

    const rows = await query('SELECT published_at FROM editorial_reviews');
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].published_at).toEqual(first.rows[0].published_at);
  });

  it('lets an admin write the log too', async () => {
    expect((await put(entry, { as: 'admin' })).status).toBe(201);
  });

  it('needs a login (401) and the editor or admin role (403)', async () => {
    expect((await put(entry)).status).toBe(401);
    const res = await put(entry, { as: 'member' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({ code: 'FORBIDDEN' });
    expect((await query('SELECT 1 FROM editorial_reviews')).rowCount).toBe(0);
  });

  it('checks the role before the game, so members learn nothing from it', async () => {
    expect((await put(entry, { as: 'member', slug: 'no-such-game' })).status).toBe(403);
  });

  it('is a 404 for an unknown game', async () => {
    const res = await put(entry, { as: 'editor', slug: 'no-such-game' });
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Game not found.');
  });

  it.each([
    [{ score: 4.3, body: 'Text' }, 'score'],
    [{ score: 6, body: 'Text' }, 'score'],
    [{ body: 'Text' }, 'score'],
    [{ score: 4, body: '   ' }, 'body'],
    [{ score: 4, body: 'Text', headline: 'x'.repeat(201) }, 'headline'],
  ])('rejects %j with a message for %s (400)', async (body, field) => {
    const res = await put(body, { as: 'editor' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.fields).toHaveProperty(field);
  });
});

describe('DELETE /api/games/[slug]/editorial', () => {
  beforeEach(async () => {
    await createEditorialReview({ gameId: hades.id, authorId: sessions.ids.editor });
  });

  it('lets an admin remove the log', async () => {
    const res = await remove({ as: 'admin' });
    expect(res).toMatchObject({ status: 200, body: { deleted: true } });
    expect((await query('SELECT 1 FROM editorial_reviews')).rowCount).toBe(0);
  });

  it('is for admins only, even the editor who wrote it', async () => {
    expect((await remove()).status).toBe(401);
    expect((await remove({ as: 'member' })).status).toBe(403);
    expect((await remove({ as: 'editor' })).status).toBe(403);
    expect((await query('SELECT 1 FROM editorial_reviews')).rowCount).toBe(1);
  });

  it('is a 404 when there is no log or no game', async () => {
    await remove({ as: 'admin' });
    expect((await remove({ as: 'admin' })).status).toBe(404);
    expect((await remove({ as: 'admin', slug: 'no-such-game' })).status).toBe(404);
  });

  it('answers other methods with 405 and an Allow header', async () => {
    const res = await callApi(editorialHandler, { method: 'POST', query: { slug: 'hades' } });
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('PUT, DELETE');
  });
});
