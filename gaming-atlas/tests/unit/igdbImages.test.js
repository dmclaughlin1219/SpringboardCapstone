import { describe, expect, it } from 'vitest';
import { igdbImageUrl } from '@/lib/igdbImages';

describe('igdbImageUrl', () => {
  it('builds a cover_big URL by default', () => {
    expect(igdbImageUrl('co4rs3')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_cover_big/co4rs3.jpg',
    );
  });

  it('uses the requested size', () => {
    expect(igdbImageUrl('co4rs3', 'cover_small_2x')).toBe(
      'https://images.igdb.com/igdb/image/upload/t_cover_small_2x/co4rs3.jpg',
    );
  });

  it('returns null when a game has no cover', () => {
    expect(igdbImageUrl(null)).toBeNull();
    expect(igdbImageUrl('')).toBeNull();
  });

  it('rejects sizes IGDB does not serve', () => {
    expect(() => igdbImageUrl('co4rs3', 'huge')).toThrow(/Unknown IGDB image size/);
  });
});
