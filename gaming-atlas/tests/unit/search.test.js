import { describe, expect, it } from 'vitest';
import { escapeLike, prefixTsQuery } from '@/lib/search';

describe('escapeLike', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('back\\slash')).toBe('back\\\\slash');
  });

  it('leaves ordinary text alone', () => {
    expect(escapeLike('The Witcher 3')).toBe('The Witcher 3');
  });
});

describe('prefixTsQuery', () => {
  it('requires every word and lets the last one be a prefix', () => {
    expect(prefixTsQuery('Witcher Wild')).toBe('witcher & wild:*');
    expect(prefixTsQuery('zel')).toBe('zel:*');
  });

  it('drops punctuation, including tsquery operators', () => {
    expect(prefixTsQuery("Assassin's Creed: Black-Flag!")).toBe(
      'assassin & s & creed & black & flag:*',
    );
    expect(prefixTsQuery('a & b | !c <-> d:*')).toBe('a & b & c & d:*');
  });

  it('keeps letters from any alphabet', () => {
    expect(prefixTsQuery('Pokémon ファイナル')).toBe('pokémon & ファイナル:*');
  });

  it('returns null when there are no words', () => {
    expect(prefixTsQuery('!!! ???')).toBeNull();
    expect(prefixTsQuery('')).toBeNull();
  });

  it('uses at most 8 words', () => {
    expect(prefixTsQuery('a b c d e f g h i j').split(' & ')).toHaveLength(8);
  });
});
