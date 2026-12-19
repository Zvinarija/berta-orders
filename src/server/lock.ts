export function withScriptLock<T>(fn: () => T, waitMs = 30000): T {
  const lock = LockService.getScriptLock();
  lock.waitLock(waitMs);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
