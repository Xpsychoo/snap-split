/**
 * All amounts are whole paise (1 rupee = 100 paise), so sums never drift
 * the way floating-point rupees do (0.1 + 0.2 !== 0.3).
 */

export const MAX_AMOUNT = 100_00_000_00; // ₹1 crore

const formatters = new Map<number, Intl.NumberFormat>();

function formatter(fraction: number) {
  let f = formatters.get(fraction);
  if (!f) {
    f = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction,
    });
    formatters.set(fraction, f);
  }
  return f;
}

/** ₹1,250 or ₹1,250.50 — decimals only when there are paise. */
export function formatINR(paise: number): string {
  return formatter(paise % 100 === 0 ? 0 : 2).format(paise / 100);
}

/** Parses user input such as "1,250.5" or "₹ 80" into paise. Returns null when it isn't a number. */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]|rs\.?/gi, "");
  if (!/^-?\d*\.?\d*$/.test(cleaned) || !/\d/.test(cleaned)) return null;
  const value = Math.round(Number(cleaned) * 100);
  if (!Number.isFinite(value) || Math.abs(value) > MAX_AMOUNT) return null;
  return value;
}

/** Plain rupee string for inputs and UPI links: 1250.50, 80 */
export function toRupeeInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/**
 * Splits `total` into parts proportional to `weights` that add up exactly to
 * `total`, giving leftover paise to the largest remainders (ties: first wins).
 * All-zero weights split equally.
 */
export function allocate(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  let w = weights.map((x) => Math.max(0, x));
  let sum = w.reduce((a, b) => a + b, 0);
  if (sum === 0) {
    w = w.map(() => 1);
    sum = w.length;
  }
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = w.map((x) => (abs * x) / sum);
  const parts = raw.map(Math.floor);
  let left = abs - parts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    parts[i]! += 1;
    left--;
  }
  return parts.map((p) => p * sign);
}
