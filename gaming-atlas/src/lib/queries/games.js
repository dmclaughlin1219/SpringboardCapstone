import { query } from '@/lib/db';
import { igdbImageUrl } from '@/lib/igdbImages';
import { escapeLike, prefixTsQuery } from '@/lib/search';

// Platforms and genres for one game as JSON arrays, so a game row arrives complete in a
// single query instead of one extra query per game. Correlated subqueries run once per
// returned row, which after LIMIT is at most one page.
const PLATFORMS_JSON = `
  COALESCE((
    SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'family', p.family)
                    ORDER BY p.name)
    FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
    WHERE gp.game_id = g.id
  ), '[]')`;

const GENRES_JSON = `
  COALESCE((
    SELECT json_agg(json_build_object('id', ge.id, 'name', ge.name, 'slug', ge.slug)
                    ORDER BY ge.name)
    FROM game_genres gg JOIN genres ge ON ge.id = gg.genre_id
    WHERE gg.game_id = g.id
  ), '[]')`;

// ORDER BY clauses for each sort. These are fixed strings chosen by name, never built from
// input. Every one ends with g.id so games with equal values keep a stable order and
// pagination never repeats or skips a game.
const ORDER_BY = {
  // Exact title first ("Portal" before "Portal 2"), then titles that start with the
  // search, then the full-text rank, then the more-reviewed game.
  relevance: `lower(g.title) = lower(:q) DESC,
              lower(g.title) LIKE lower(:like) || '%' ESCAPE '\\' DESC,
              COALESCE(ts_rank(g.search_vector, to_tsquery('english', :tsq)), 0) DESC,
              s.review_count DESC, g.title, g.id`,
  rating: 's.avg_user_rating DESC NULLS LAST, s.review_count DESC, g.title, g.id',
  title: 'lower(g.title), g.id',
  release_date: 'g.release_date DESC NULLS LAST, g.title, g.id',
};

// Collects parameter values and hands back their $n placeholders, so a query with
// optional filters still sends every value separately from the SQL text. A value is only
// added where the SQL uses it: Postgres rejects a query with an unused parameter.
function createParams() {
  const values = [];
  const named = {};
  const add = (value) => {
    values.push(value);
    return `$${values.length}`;
  };
  // The same value used in several places gets one placeholder.
  const name = (key, value) => (named[key] ??= add(value));
  return {
    values,
    add,
    name,
    // Replaces :key markers in a fixed SQL string with placeholders for the given values.
    fill: (sql, valuesByKey) =>
      sql.replace(/(?<!:):(q|like|tsq)\b/g, (_, key) => name(key, valuesByKey[key])),
  };
}

function toGameSummary(row) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    releaseDate: row.release_date,
    coverImageId: row.cover_image_id,
    coverUrl: igdbImageUrl(row.cover_image_id),
    avgUserRating: row.avg_user_rating,
    reviewCount: row.review_count,
    platforms: row.platforms,
    genres: row.genres,
  };
}

// Search, filter, sort, and paginate games. Filters combine as the API plan describes:
// several platforms match any of them (OR), and platform + genre must both match (AND).
export async function listGames({
  q,
  platform = [],
  genre = [],
  sort = 'rating',
  page = 1,
  limit = 24,
}) {
  const params = createParams();
  const search = q ? { q, like: escapeLike(q), tsq: prefixTsQuery(q) } : {};
  const where = [];

  if (q) {
    // Full-text match on the title, or the title simply starts with what was typed
    // (catches titles full-text search splits oddly, like "1080° Snowboarding").
    // to_tsquery(NULL) is NULL, so text with no words falls through to the LIKE.
    where.push(
      params.fill(
        `(g.search_vector @@ to_tsquery('english', :tsq)
          OR lower(g.title) LIKE lower(:like) || '%' ESCAPE '\\')`,
        search,
      ),
    );
  }
  if (platform.length > 0) {
    where.push(`EXISTS (SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
                        WHERE gp.game_id = g.id AND p.slug = ANY(${params.add(platform)}))`);
  }
  if (genre.length > 0) {
    where.push(`EXISTS (SELECT 1 FROM game_genres gg JOIN genres ge ON ge.id = gg.genre_id
                        WHERE gg.game_id = g.id AND ge.slug = ANY(${params.add(genre)}))`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const filterValues = [...params.values];

  const orderBy = params.fill(ORDER_BY[sort] ?? ORDER_BY.rating, search);
  const limit$ = params.add(limit);
  const offset$ = params.add((page - 1) * limit);

  // The count and the page share the same WHERE clause and parameters; the page query
  // just has LIMIT/OFFSET values appended.
  const [countResult, pageResult] = await Promise.all([
    query(`SELECT count(*)::int AS total FROM games g ${whereSql}`, filterValues),
    query(
      `SELECT g.id, g.slug, g.title, g.release_date, g.cover_image_id,
              s.avg_user_rating, s.review_count,
              ${PLATFORMS_JSON} AS platforms,
              ${GENRES_JSON} AS genres
       FROM games g
       JOIN game_stats s ON s.game_id = g.id
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ${limit$} OFFSET ${offset$}`,
      params.values,
    ),
  ]);

  return { items: pageResult.rows.map(toGameSummary), total: countResult.rows[0].total };
}

// Everything the game page needs in one query. viewerId (or null) adds the viewer's list
// status and their own review; both come back null for a logged-out visitor.
export async function getGameBySlug(slug, viewerId = null) {
  const { rows } = await query(
    `SELECT g.id, g.slug, g.title, g.description, g.release_date, g.developer, g.publisher,
            g.cover_image_id,
            s.avg_user_rating, s.review_count,
            s.rating_1_count, s.rating_2_count, s.rating_3_count, s.rating_4_count, s.rating_5_count,
            ${PLATFORMS_JSON} AS platforms,
            ${GENRES_JSON} AS genres,
            er.score::float8 AS editorial_score, er.headline AS editorial_headline,
            er.body AS editorial_body, er.published_at AS editorial_published_at,
            er.updated_at AS editorial_updated_at,
            ea.username AS editorial_author_username, ea.avatar_icon AS editorial_author_avatar_icon,
            le.status AS my_list_status,
            mr.id AS my_review_id, mr.rating AS my_review_rating, mr.body AS my_review_body,
            mr.created_at AS my_review_created_at, mr.updated_at AS my_review_updated_at,
            mp.id AS my_review_platform_id, mp.name AS my_review_platform_name,
            mp.slug AS my_review_platform_slug
     FROM games g
     JOIN game_stats s ON s.game_id = g.id
     LEFT JOIN editorial_reviews er ON er.game_id = g.id
     LEFT JOIN users ea ON ea.id = er.author_id
     -- With no viewer ($2 is NULL) these joins match nothing and the columns are NULL.
     LEFT JOIN game_list_entries le ON le.game_id = g.id AND le.user_id = $2
     LEFT JOIN reviews mr ON mr.game_id = g.id AND mr.user_id = $2
     LEFT JOIN platforms mp ON mp.id = mr.platform_id
     WHERE g.slug = $1`,
    [slug, viewerId],
  );
  const row = rows[0];
  if (!row) return null;

  return {
    ...toGameSummary(row),
    description: row.description,
    developer: row.developer,
    publisher: row.publisher,
    ratingHistogram: {
      1: row.rating_1_count,
      2: row.rating_2_count,
      3: row.rating_3_count,
      4: row.rating_4_count,
      5: row.rating_5_count,
    },
    editorial:
      row.editorial_score === null
        ? null
        : {
            score: row.editorial_score,
            headline: row.editorial_headline,
            body: row.editorial_body,
            publishedAt: row.editorial_published_at,
            updatedAt: row.editorial_updated_at,
            author: row.editorial_author_username
              ? {
                  username: row.editorial_author_username,
                  avatarIcon: row.editorial_author_avatar_icon,
                }
              : null,
          },
    myListStatus: row.my_list_status,
    myReview:
      row.my_review_id === null
        ? null
        : {
            id: row.my_review_id,
            rating: row.my_review_rating,
            body: row.my_review_body,
            platform: row.my_review_platform_id
              ? {
                  id: row.my_review_platform_id,
                  name: row.my_review_platform_name,
                  slug: row.my_review_platform_slug,
                }
              : null,
            createdAt: row.my_review_created_at,
            updatedAt: row.my_review_updated_at,
          },
  };
}

export async function findGameIdBySlug(slug) {
  const { rows } = await query('SELECT id FROM games WHERE slug = $1', [slug]);
  return rows[0]?.id ?? null;
}

// Filter options. gameCount lets the Browse page put common platforms first and leave
// rarely used ones (most retro systems) behind a "more" control.
export async function listGenres() {
  const { rows } = await query(
    `SELECT ge.id, ge.name, ge.slug, count(gg.game_id)::int AS game_count
     FROM genres ge LEFT JOIN game_genres gg ON gg.genre_id = ge.id
     GROUP BY ge.id
     ORDER BY ge.name`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    gameCount: row.game_count,
  }));
}

// Families come in a fixed order that matches the filter UI, then platforms by name.
export async function listPlatforms() {
  const { rows } = await query(
    `SELECT p.id, p.name, p.slug, p.family, count(gp.game_id)::int AS game_count
     FROM platforms p LEFT JOIN game_platforms gp ON gp.platform_id = p.id
     GROUP BY p.id
     ORDER BY array_position(ARRAY['PC','PlayStation','Xbox','Nintendo','Mobile','Other'], p.family),
              p.name`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    family: row.family,
    gameCount: row.game_count,
  }));
}
