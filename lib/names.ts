/**
 * lib/names.ts — recycled names. Pure.
 *
 * Measured 24–25 December 2026 on 307 coins 12+ hours old ($15k–5M cap, 100+
 * holders), looked up again about 20 hours later:
 *
 *                                              coins   halved
 *   name shared with another recent coin          39    7 (18%)
 *   name nobody else in the sample used          268    8 (3%)
 *   looks like junk (digits, no vowels, short)    31    1 (3%)
 *   looks normal                                 276   14 (5%)
 *
 * The first gap showed in every age group; how a name LOOKS made no
 * difference, so nothing here judges that. One day of data and few recycled
 * names, so this orders lists and warns. It does not change a score.
 */

/** Minimal shape: anything with a mint and a symbol. */
export type Named = { mint: string; symbol: string | null };

const key = (s: string | null | undefined): string => (s ?? '').trim().replace(/^\$/, '').toUpperCase();

/** symbol → the different coins seen using it. */
export function nameIndex(coins: Iterable<Named>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const c of coins) {
    const k = key(c.symbol);
    if (!k) continue;
    const set = out.get(k);
    if (set) set.add(c.mint);
    else out.set(k, new Set([c.mint]));
  }
  return out;
}

/** How many OTHER coins use this coin's name. */
export function othersNamed(index: Map<string, Set<string>>, mint: string, symbol: string | null): number {
  const set = index.get(key(symbol));
  return set ? set.size - (set.has(mint) ? 1 : 0) : 0;
}
