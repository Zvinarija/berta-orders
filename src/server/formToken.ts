const MIN_AGE_MS = 4000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type TokenState = 'ok' | 'invalid' | 'too-fast' | 'expired';

export function issueToken(nowMs: number, sign: (s: string) => string): string {
  return `${String(nowMs)}.${sign(String(nowMs))}`;
}

export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function verifyToken(token: unknown, nowMs: number, sign: (s: string) => string): TokenState {
  if (typeof token !== 'string') return 'invalid';
  const m = /^(\d{1,15})\.(.+)$/.exec(token);
  if (!m) return 'invalid';
  const issued = m[1] ?? '';
  if (!safeEqual(m[2] ?? '', sign(issued))) return 'invalid';
  const age = nowMs - Number(issued);
  if (age < MIN_AGE_MS) return 'too-fast';
  if (age > MAX_AGE_MS) return 'expired';
  return 'ok';
}
