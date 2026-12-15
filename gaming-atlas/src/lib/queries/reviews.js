import { query } from '@/lib/db';
import { igdbImageUrl } from '@/lib/igdbImages';

// A user's reviews for their profile page, newest first, each with the game it's about
// and the platform it was played on (LEFT JOIN: the platform is optional).
export async function listReviewsByUser(userId, { page = 1, limit = 24 }) {
  const [pageResult, countResult] = await Promise.all([
    query(
      `SELECT r.id, r.rating, r.body, r.created_at, r.updated_at,
              g.id AS game_id, g.slug, g.title, g.cover_image_id,
              p.id AS platform_id, p.name AS platform_name, p.slug AS platform_slug
       FROM reviews r
       JOIN games g ON g.id = r.game_id
       LEFT JOIN platforms p ON p.id = r.platform_id
       WHERE r.user_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, (page - 1) * limit],
    ),
    query('SELECT count(*)::int AS total FROM reviews WHERE user_id = $1', [userId]),
  ]);

  return {
    items: pageResult.rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      body: row.body,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      platform: row.platform_id
        ? { id: row.platform_id, name: row.platform_name, slug: row.platform_slug }
        : null,
      game: {
        id: row.game_id,
        slug: row.slug,
        title: row.title,
        coverImageId: row.cover_image_id,
        coverUrl: igdbImageUrl(row.cover_image_id),
      },
    })),
    total: countResult.rows[0].total,
  };
}
