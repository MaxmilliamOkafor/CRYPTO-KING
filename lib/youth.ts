/**
 * lib/youth.ts — how old a coin must be before any score means something. Pure.
 *
 * Measured on 24–25 December 2026: every coin with $15k+ market cap and 100+
 * holders was looked up again about 20 hours later.
 *
 *   age when seen   coins   lost 80%+   lost half   higher
 *   under 3 hours    206      95%         98%         0%
 *   3–12 hours         8      25%         50%        12%
 *   12–24 hours       15       7%         13%        53%
 *   1–7 days          55       0%         13%        36%
 *
 * The first and last rows are solid; the two between are few coins on one day.
 *
 * Under 3 hours nothing told survivors apart: not holders, market cap, socials,
 * graduation or the dev's record. So a young coin cannot score well, whatever
 * it looks like, until it has lived.
 */

export const SETTLE_HOURS = 12;

export interface Youth {
  /** Highest score a coin this young may show. */
  ceiling: number;
  headline: string;
}

export const TOO_NEW_META = { label: '⏳ TOO NEW', color: '#6b2a2a', textColor: '#ffd9d9' };

export function youth(ageMinutes: number | null): Youth | null {
  if (ageMinutes === null || ageMinutes >= SETTLE_HOURS * 60) return null;
  const age = ageMinutes < 60 ? `${Math.max(1, Math.round(ageMinutes))} min old` : `${(ageMinutes / 60).toFixed(1)}h old`;
  return ageMinutes < 180
    ? { ceiling: 15, headline: `Only ${age}. We followed 206 coins this young for a day: 95% lost over 80% and none went up.` }
    : { ceiling: 35, headline: `Only ${age}. Of the 8 coins this age we followed for a day, 4 lost half or more and 2 lost over 80%. Wait until it is ${SETTLE_HOURS} hours old.` };
}

/** Old enough to be recommended at all. Unknown age is not. */
export const settled = (ageHours: number | null): boolean => ageHours !== null && ageHours >= SETTLE_HOURS;
