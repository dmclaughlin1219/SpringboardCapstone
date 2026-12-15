import { apiHandler } from '@/lib/apiHandler';
import { requireRole } from '@/lib/auth/session';
import { notFound } from '@/lib/errors';
import { deleteEditorial, getEditorial, saveEditorial } from '@/lib/queries/editorial';
import { findGameIdBySlug } from '@/lib/queries/games';
import { EDITORIAL_ROLES } from '@/lib/roles';
import { slugSchema } from '@/lib/validators/common';
import { editorialBodySchema } from '@/lib/validators/editorial';

async function gameIdFromSlug(query) {
  const slug = slugSchema.safeParse(query.slug);
  const gameId = slug.success ? await findGameIdBySlug(slug.data) : null;
  if (!gameId) throw notFound('Game not found.');
  return gameId;
}

// Creates or replaces the game's editorial review (the Wayfinder's Log). Editors and
// admins only; the role check comes first so other members learn nothing about the input.
async function putEditorial(req, res) {
  const user = await requireRole(req, EDITORIAL_ROLES, 'Only Wayfinders can write the log.');
  const gameId = await gameIdFromSlug(req.query);
  const input = editorialBodySchema.parse(req.body ?? {});
  const { created } = await saveEditorial(gameId, user.id, input);
  res.status(created ? 201 : 200).json({ editorial: await getEditorial(gameId) });
}

async function removeEditorial(req, res) {
  await requireRole(req, ['admin'], 'Only admins can remove a Wayfinder’s Log.');
  const gameId = await gameIdFromSlug(req.query);
  if (!(await deleteEditorial(gameId))) throw notFound('This game has no Wayfinder’s Log.');
  res.status(200).json({ deleted: true });
}

// apiHandler reads the JSON body itself, so a bad body gets the standard error response.
export const config = { api: { bodyParser: false } };

export default apiHandler({ PUT: putEditorial, DELETE: removeEditorial });
