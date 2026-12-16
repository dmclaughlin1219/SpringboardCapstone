// We store only IGDB's image id (games.cover_image_id) and build the URL when rendering.
// The size goes in the path as t_<size>; IGDB serves each size pre-cropped.
const IMAGE_BASE = 'https://images.igdb.com/igdb/image/upload';

// cover_small is 90x128, cover_big is 264x374; the _2x versions double both for sharp
// rendering on high-density screens. 720p and 1080p are wide crops for hero images.
export const IGDB_IMAGE_SIZES = [
  'cover_small',
  'cover_small_2x',
  'cover_big',
  'cover_big_2x',
  '720p',
  '1080p',
];

export function igdbImageUrl(imageId, size = 'cover_big') {
  if (!imageId) return null;
  if (!IGDB_IMAGE_SIZES.includes(size)) {
    throw new Error(`Unknown IGDB image size "${size}"`);
  }
  return `${IMAGE_BASE}/t_${size}/${encodeURIComponent(imageId)}.jpg`;
}
