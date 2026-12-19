const DUPLICATE_SECONDS = 120;
const HOUR_SECONDS = 3700;

function digest(s: string): string {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8),
  );
}

function duplicateKeys(email: string, telefon: string): string[] {
  const digits = telefon.replace(/\D/g, '');
  return [`dup:e:${digest(email.toLowerCase())}`, `dup:t:${digest(digits)}`];
}

// The caller holds the script lock. True when the same e-mail or phone number was submitted under a different key in the last two minutes.
export function isRecentDuplicate(email: string, telefon: string, kljuc: string): boolean {
  const cache = CacheService.getScriptCache();
  return duplicateKeys(email, telefon).some((k) => {
    const seen = cache.get(k);
    return seen !== null && seen !== kljuc;
  });
}

// The caller holds the script lock.
export function markSubmitted(email: string, telefon: string, kljuc: string): void {
  const cache = CacheService.getScriptCache();
  for (const k of duplicateKeys(email, telefon)) cache.put(k, kljuc, DUPLICATE_SECONDS);
}

// True once per hour, for alerts that must not repeat.
export function firstThisHour(name: string, hourKey: string): boolean {
  const cache = CacheService.getScriptCache();
  const key = `once:${name}:${hourKey}`;
  if (cache.get(key) !== null) return false;
  cache.put(key, '1', HOUR_SECONDS);
  return true;
}
