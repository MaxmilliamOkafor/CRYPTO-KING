/** lib/price.ts — how a coin's price is written. Pure. */

/** "$0.0(5)1337" = five zeros after the point, then 1337: $0.000001337. */
export function fmtPrice(v: number): string {
  if (!(v > 0)) return '';
  if (v >= 1) return `$${v.toFixed(v >= 100 ? 2 : 4)}`;
  // From the rounded digits, not by cutting the decimal expansion: 0.000512 is stored as 0.00051199….
  const [digits, exp] = v.toExponential(3).split('e');
  const d = digits.replace('.', '');
  const zeros = -Number(exp) - 1;
  if (zeros < 0) return '$1.0000';
  return zeros >= 4 ? `$0.0(${zeros})${d}` : `$0.${'0'.repeat(zeros)}${d}`;
}

/** The price written out in full, for the hover text. */
export function priceTitle(v: number): string {
  if (!(v > 0)) return '';
  return v >= 1 ? `$${v}` : `$${v.toFixed(Math.min(20, 5 - Math.floor(Math.log10(v)))).replace(/0+$/, '')}`;
}
