-- =====================================================================
-- Gaming Atlas: PostgreSQL schema
-- A Goodreads-style site for video games
-- Run with: psql -d gaming_atlas -f gaming_atlas_schema.sql
--
-- NOTE: this single file is the reference snapshot of the schema.
-- In the app repo it is split into numbered migrations (db/migrations/);
-- the DEV-ONLY drop block below is NOT part of the migrations.
-- Migration files omit BEGIN/COMMIT; the migration runner wraps each
-- file in its own transaction.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- DEV-ONLY clean slate (safe to re-run during development)
-- Never run this against the deployed database.
-- ---------------------------------------------------------------------
DROP VIEW  IF EXISTS game_stats;
DROP TABLE IF EXISTS user_platforms, game_list_entries, reviews, editorial_reviews,
                     game_platforms, game_genres, platforms, genres,
                     games, users CASCADE;
DROP FUNCTION IF EXISTS set_updated_at()        CASCADE;
DROP FUNCTION IF EXISTS reviews_autoadd_played() CASCADE;
DROP TYPE  IF EXISTS list_status;
DROP TYPE  IF EXISTS user_role;

-- ---------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------
CREATE TYPE list_status AS ENUM ('want_to_play', 'playing', 'played');
CREATE TYPE user_role   AS ENUM ('user', 'editor', 'admin');

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
CREATE TABLE users (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username       VARCHAR(30)  NOT NULL,
    email          VARCHAR(255) NOT NULL,
    password_hash  TEXT         NOT NULL,          -- bcrypt hash, never plain text
    role           user_role    NOT NULL DEFAULT 'user',
    bio            TEXT,
    -- NULL means "show my initial". The keys match src/lib/avatars.js.
    avatar_icon    VARCHAR(20),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- Usernames are public handles (profile URLs, review bylines); people log in
    -- with their email, which is never shown publicly.
    CONSTRAINT username_format CHECK (username ~ '^[A-Za-z0-9_]{3,30}$'),
    CONSTRAINT avatar_icon_choice CHECK (
        avatar_icon IN ('compass', 'map', 'spyglass', 'ships-wheel', 'crossbow', 'bow',
                        'sword', 'shield', 'anchor', 'lantern', 'key', 'potion')
    )
);

-- Case-insensitive uniqueness for username AND email
-- ("David" and "david" must not both exist)
CREATE UNIQUE INDEX users_username_lower_idx ON users (lower(username));
CREATE UNIQUE INDEX users_email_lower_idx    ON users (lower(email));

-- ---------------------------------------------------------------------
-- games
-- igdb_id links a row back to IGDB so the import script can re-run
-- safely (upsert). It is nullable so games can also be added by hand.
-- ---------------------------------------------------------------------
CREATE TABLE games (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    igdb_id          BIGINT       UNIQUE,
    title            VARCHAR(200) NOT NULL,
    slug             VARCHAR(220) NOT NULL UNIQUE,   -- URL-friendly: /games/elden-ring
    description      TEXT,                           -- IGDB summary; some games have none
    release_date     DATE,
    developer        VARCHAR(150),
    publisher        VARCHAR(150),
    cover_image_id   VARCHAR(60),                    -- IGDB image id; the app builds the URL
    -- Full-text search over the title (see "search" notes at the bottom)
    search_vector    tsvector GENERATED ALWAYS AS (to_tsvector('english', title)) STORED,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX games_search_idx       ON games USING GIN (search_vector);
-- text_pattern_ops lets  lower(title) LIKE 'ela%'  use the index (prefix search)
CREATE INDEX games_title_prefix_idx ON games (lower(title) text_pattern_ops);
CREATE INDEX games_release_date_idx ON games (release_date);

-- ---------------------------------------------------------------------
-- genres  (many-to-many with games)
-- ---------------------------------------------------------------------
CREATE TABLE genres (
    id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    igdb_id  INT         UNIQUE,
    name     VARCHAR(50) NOT NULL UNIQUE,
    slug     VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE game_genres (
    game_id   BIGINT NOT NULL REFERENCES games(id)  ON DELETE CASCADE,
    genre_id  INT    NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
    PRIMARY KEY (game_id, genre_id)
);

CREATE INDEX game_genres_genre_idx ON game_genres (genre_id);

-- ---------------------------------------------------------------------
-- platforms  (many-to-many with games)
-- family groups platforms for the filter UI (PC, PlayStation, Xbox,
-- Nintendo, Mobile, Other).
-- ---------------------------------------------------------------------
CREATE TABLE platforms (
    id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    igdb_id  INT         UNIQUE,
    name     VARCHAR(50) NOT NULL UNIQUE,
    slug     VARCHAR(60) NOT NULL UNIQUE,
    family   VARCHAR(30)
);

CREATE TABLE game_platforms (
    game_id      BIGINT NOT NULL REFERENCES games(id)     ON DELETE CASCADE,
    platform_id  INT    NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
    PRIMARY KEY (game_id, platform_id)
);

CREATE INDEX game_platforms_platform_idx ON game_platforms (platform_id);

-- ---------------------------------------------------------------------
-- user_platforms  (platforms a user plays on)
-- Powers the platform-aware review sort: reviews from platforms you
-- play on are shown first.
-- ---------------------------------------------------------------------
CREATE TABLE user_platforms (
    user_id      BIGINT NOT NULL REFERENCES users(id)     ON DELETE CASCADE,
    platform_id  INT    NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, platform_id)
);

-- ---------------------------------------------------------------------
-- editorial_reviews  (the website's own review and score)
-- One per game for now; drop the UNIQUE constraint to allow multiple critics.
-- Written by users with role 'editor' or 'admin'. author_id is whoever saved
-- the current text most recently.
-- ---------------------------------------------------------------------
CREATE TABLE editorial_reviews (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    game_id       BIGINT       NOT NULL UNIQUE REFERENCES games(id) ON DELETE CASCADE,
    author_id     BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    score         NUMERIC(2,1) NOT NULL CHECK (score BETWEEN 1 AND 5),  -- e.g. 4.5
    headline      VARCHAR(200),
    body          TEXT         NOT NULL,
    published_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- Whole or half points only: 4.5 passes, 4.3 fails (4.3 * 2 = 8.6, not whole).
    CONSTRAINT editorial_score_half_steps CHECK (score * 2 = trunc(score * 2))
);

-- ---------------------------------------------------------------------
-- reviews  (user reviews and ratings)
-- A rating alone is valid; body is the optional written review.
-- ---------------------------------------------------------------------
CREATE TABLE reviews (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id      BIGINT      NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    platform_id  INT,                                   -- platform played on (optional)
    rating       SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body         TEXT        CHECK (body IS NULL OR char_length(body) <= 5000),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT one_review_per_user_per_game UNIQUE (user_id, game_id),
    -- You can only say you played a game on a platform it was released on.
    -- (When platform_id is NULL this check is skipped.)
    CONSTRAINT review_platform_is_valid_for_game
        FOREIGN KEY (game_id, platform_id) REFERENCES game_platforms (game_id, platform_id)
);

CREATE INDEX reviews_game_idx     ON reviews (game_id);
CREATE INDEX reviews_user_idx     ON reviews (user_id);
CREATE INDEX reviews_platform_idx ON reviews (game_id, platform_id);

-- ---------------------------------------------------------------------
-- game_list_entries  (Want to Play / Playing / Played)
-- A game is in exactly one list per user (PK on user_id + game_id);
-- moving a game between lists updates the same row.
-- ---------------------------------------------------------------------
CREATE TABLE game_list_entries (
    user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id     BIGINT      NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    status      list_status NOT NULL,
    added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, game_id)
);

CREATE INDEX game_list_entries_user_status_idx ON game_list_entries (user_id, status);
CREATE INDEX game_list_entries_game_idx        ON game_list_entries (game_id);

-- ---------------------------------------------------------------------
-- Trigger: keep updated_at current on every UPDATE
-- ---------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER games_set_updated_at
    BEFORE UPDATE ON games
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER editorial_reviews_set_updated_at
    BEFORE UPDATE ON editorial_reviews
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER reviews_set_updated_at
    BEFORE UPDATE ON reviews
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER game_list_entries_set_updated_at
    BEFORE UPDATE ON game_list_entries
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- Trigger: reviewing a game that is not on any of the user's lists
-- adds it to "Played". If the game is already on a list (including
-- Playing or Want to Play), its status is left alone.
-- ---------------------------------------------------------------------
CREATE FUNCTION reviews_autoadd_played() RETURNS trigger AS $$
BEGIN
    INSERT INTO game_list_entries (user_id, game_id, status)
    VALUES (NEW.user_id, NEW.game_id, 'played')
    ON CONFLICT (user_id, game_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER reviews_autoadd_played_trg
    AFTER INSERT ON reviews
    FOR EACH ROW EXECUTE FUNCTION reviews_autoadd_played();

-- ---------------------------------------------------------------------
-- game_stats view: aggregate user score per game
-- Always up to date, no denormalized columns to keep in sync.
-- The per-star counts power the rating histogram on the game page.
-- Casts: COUNT() returns bigint and AVG()/NUMERIC return numeric, which the
-- Node pg driver hands back as strings. ::int and ::float8 make them arrive
-- as plain JavaScript numbers.
-- ---------------------------------------------------------------------
CREATE VIEW game_stats AS
SELECT
    g.id AS game_id,
    ROUND(AVG(r.rating)::numeric, 2)::float8           AS avg_user_rating,
    COUNT(r.id)::int                                   AS review_count,
    (COUNT(*) FILTER (WHERE r.rating = 1))::int        AS rating_1_count,
    (COUNT(*) FILTER (WHERE r.rating = 2))::int        AS rating_2_count,
    (COUNT(*) FILTER (WHERE r.rating = 3))::int        AS rating_3_count,
    (COUNT(*) FILTER (WHERE r.rating = 4))::int        AS rating_4_count,
    (COUNT(*) FILTER (WHERE r.rating = 5))::int        AS rating_5_count,
    er.score::float8                                   AS editorial_score
FROM games g
LEFT JOIN reviews r            ON r.game_id  = g.id
LEFT JOIN editorial_reviews er ON er.game_id = g.id
GROUP BY g.id, er.score;

COMMIT;

-- =====================================================================
-- Query notes (used by the API; parameters shown as $1, $2 ...)
-- =====================================================================
--
-- Title search (full-text, ranked), where the last word may be partial.
-- $1 is the raw search text.
-- $2 is a tsquery built in application code from the letters and digits of
-- $1: every word must match and the last is a prefix ("legend zel" becomes
-- 'legend & zel:*'), so "zel" finds "The Legend of Zelda".
-- $3 is $1 with LIKE's special characters escaped (\ becomes \\, % becomes
-- \%, _ becomes \_), so "100%" means a literal percent sign. The LIKE catches
-- titles that full-text search splits oddly ("1080° Snowboarding").
--   SELECT g.*
--   FROM games g
--   WHERE g.search_vector @@ to_tsquery('english', $2)
--      OR lower(g.title) LIKE lower($3) || '%' ESCAPE '\'
--   ORDER BY lower(g.title) = lower($1) DESC,                    -- exact title first
--            lower(g.title) LIKE lower($3) || '%' ESCAPE '\' DESC, -- then title starts with it
--            ts_rank(g.search_vector, to_tsquery('english', $2)) DESC,
--            g.title;
--
-- Platform-aware review sort ("Most relevant to you"):
--   Reviews from platforms the viewer plays on come first, then the rest by newest.
--   COALESCE matters: reviews with no platform have a NULL flag, and Postgres
--   sorts NULLs FIRST on DESC, so we force them to false.
--   SELECT r.*,
--          COALESCE(r.platform_id IN (SELECT platform_id FROM user_platforms
--                                     WHERE user_id = $1), false) AS on_my_platform
--   FROM reviews r
--   WHERE r.game_id = $2
--   ORDER BY on_my_platform DESC, r.created_at DESC;
--
-- Game page stats:
--   SELECT * FROM game_stats WHERE game_id = $1;
--
-- Top-rated games (minimum 5 reviews):
--   SELECT g.title, s.avg_user_rating FROM games g
--   JOIN game_stats s ON s.game_id = g.id
--   WHERE s.review_count >= 5 ORDER BY s.avg_user_rating DESC LIMIT 10;
