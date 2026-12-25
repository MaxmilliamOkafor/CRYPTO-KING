/**
 * Map a raw score under a ceiling. MUST be monotonic: a better raw score can
 * never produce a lower grade.
 *
 * The previous version left raw ≤ ceiling untouched but squeezed raw > ceiling
 * into a band BELOW it — so under the 50% "unverified" cap, raw 49 showed 49%
 * while raw 51 showed ~28%. In the live feed that meant coins with MORE
 * positive signals (the Q10 ones) were shown as 30% WEAK next to plainer coins
 * at 50% MIXED. Now: identity up to a knee at 70% of the ceiling, then a
 * smooth compression of everything above it into (knee, ceiling]. Continuous,
 * strictly increasing, never above the ceiling, and no pile-up at the cap.
 */
export function capCurve(raw: number, ceiling: number): number {
  if (ceiling >= 100) return raw;
  const knee = ceiling * 0.7;
  if (raw <= knee) return raw;
  return knee + (ceiling - knee) * ((Math.min(raw, 100) - knee) / (100 - knee));
}
