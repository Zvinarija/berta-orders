const REPLACEMENT = '�';

export function replaceLoneSurrogates(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += s.slice(i, i + 2);
        i++;
      } else {
        out += REPLACEMENT;
      }
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      out += REPLACEMENT;
    } else {
      out += s.charAt(i);
    }
  }
  return out;
}
