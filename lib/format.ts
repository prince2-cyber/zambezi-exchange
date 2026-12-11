// Shared display helpers. Presentation only: no rounding is stored here.

export function money(value: number | string): string {
  return `$${Number(value).toFixed(2)}`;
}

// 12 → "12%", 12.5 → "12.5%", 12.25 → "12.25%". Trailing zeros look like cents.
export function percent(value: number | string): string {
  const n = Number(value);
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
}
