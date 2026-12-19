import { describe, expect, it } from 'vitest';
import { replaceLoneSurrogates } from '../src/shared/text';

describe('replaceLoneSurrogates', () => {
  it('replaces a lone high surrogate', () => {
    expect(replaceLoneSurrogates('a\ud800b')).toBe('a�b');
  });

  it('replaces a lone low surrogate', () => {
    expect(replaceLoneSurrogates('a\udc00b')).toBe('a�b');
  });

  it('keeps a valid pair', () => {
    expect(replaceLoneSurrogates('a\u{1F600}b')).toBe('a\u{1F600}b');
  });

  it('keeps a valid pair at the end and replaces a trailing lone high surrogate', () => {
    expect(replaceLoneSurrogates('a\u{1F600}')).toBe('a\u{1F600}');
    expect(replaceLoneSurrogates('a\ud800')).toBe('a�');
  });

  it('returns an empty string unchanged', () => {
    expect(replaceLoneSurrogates('')).toBe('');
  });
});
