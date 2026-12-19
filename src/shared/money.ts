function assertCents(cents: number): void {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError(`Invalid amount in cents: ${String(cents)}`);
  }
}

export function formatAmount(cents: number): string {
  assertCents(cents);
  const euros = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, '0');
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped},${rest}`;
}

export function formatEur(cents: number): string {
  return `${formatAmount(cents)}\u00A0€`;
}
