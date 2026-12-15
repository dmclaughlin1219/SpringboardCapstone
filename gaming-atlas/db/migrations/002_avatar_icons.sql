-- 002_avatar_icons: members pick their avatar from a fixed set of icons instead of linking
-- to any image on the web. NULL means "show my initial". The keys match AVATAR_ICONS in
-- src/lib/avatars.js. Linked images aren't carried over: those members see their initial
-- until they pick an icon.
ALTER TABLE users ADD COLUMN avatar_icon VARCHAR(20);

ALTER TABLE users ADD CONSTRAINT avatar_icon_choice CHECK (
    avatar_icon IN ('compass', 'map', 'spyglass', 'ships-wheel', 'crossbow', 'bow',
                    'sword', 'shield', 'anchor', 'lantern', 'key', 'potion')
);

ALTER TABLE users DROP COLUMN avatar_url;
