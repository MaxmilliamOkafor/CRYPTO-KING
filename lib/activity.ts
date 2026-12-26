/**
 * lib/activity.ts — real people or bots? Pure, unit-tested.
 *
 * "Volume above 10× liquidity = wash trading" sounds right and was wrong: on
 * real young coins the MEDIAN is 10× and the top tenth 70× (75 live coins,
 * Dec 2026), so that rule threw out half of every healthy coin. Bots trade
 * everything; what separates coins is whether real people are there too.
 */

import { ACTIVITY } from '../config.ts';
import type { TokenActivity } from './types.ts';

/**
 * "+12% 24h", or "47× since launch". A coin under a day old has no 24-hour
 * change: the figure sources call that is measured from its first trade, and
 * "+4,624% 24h" reads like a coin that is pumping right now.
 */
export function priceMove(change24h: number | null, ageHours: number | null): string | null {
  if (change24h === null) return null;
  const x = 1 + change24h / 100;
  const size = x >= 3 ? `${x >= 10 ? Math.round(x).toLocaleString('en-US') : x.toFixed(1)}×` : `${change24h >= 0 ? '+' : ''}${Math.round(change24h)}%`;
  return `${size} ${ageHours !== null && ageHours < 24 ? 'since launch' : 'in 24h'}`;
}

export type FlowVerdict = 'fake' | 'thin' | 'real' | 'unknown';

export interface Flow {
  verdict: FlowVerdict;
  /** 24h volume ÷ liquidity. */
  volLiq: number | null;
  note: string | null;
}

export function assessFlow(volume24h: number | null, liquidity: number | null, a: TokenActivity | null | undefined, t = ACTIVITY): Flow {
  const volLiq = volume24h !== null && liquidity ? volume24h / liquidity : null;
  const people = a?.organicBuyers24h ?? null;
  if (volLiq !== null && volLiq > t.churnVolLiq && people !== null && people < t.fakeMaxPeople) {
    return {
      verdict: 'fake',
      volLiq,
      note: `Volume is ${Math.round(volLiq)}× its liquidity but only ${people} real ${people === 1 ? 'person' : 'people'} bought in 24h — bots trading with themselves.`,
    };
  }
  // Without the people count, only an extreme ratio is evidence on its own.
  if (volLiq !== null && people === null && volLiq > t.extremeVolLiq) {
    return { verdict: 'fake', volLiq, note: `Volume is ${Math.round(volLiq)}× its liquidity — almost certainly wash-traded.` };
  }
  if (people === null) return { verdict: 'unknown', volLiq, note: null };
  return people >= t.realMinPeople ? { verdict: 'real', volLiq, note: null } : { verdict: 'thin', volLiq, note: null };
}

/** New holders per hour right now, from the source's own 1h / 24h growth figures. */
export function holderPace(holderCount: number | null, ageHours: number | null, a: TokenActivity | null | undefined): number | null {
  if (holderCount === null) return null;
  if (ageHours !== null && ageHours < 1) return holderCount / Math.max(ageHours, 1 / 12); // all of them arrived since launch
  const added = (change: number | null | undefined) => (change == null || change <= -100 ? null : holderCount - holderCount / (1 + change / 100));
  return added(a?.holderChange1h);
}

/**
 * A crowd that is not one. Counted on the chain on 26 December 2026: SANT had
 * 11,825 holders and 6 real buyers in 24 hours, JESUS 8,695 and 9. The other
 * twelve coins had one real buyer per 10 to 80 holders. The holder count is
 * right, but what it suggests is not. Not tested as a forecast. 0 real buyers
 * is what the source says when it has no figure, so it proves nothing.
 */
export const madeUpCrowd = (holders: number | null, realBuyers24h: number | null, ageHours: number | null): boolean =>
  holders !== null && holders >= 1000 && !!realBuyers24h && realBuyers24h / holders < 0.003 && ageHours !== null && ageHours <= 72;

export const crowdNote = (holders: number, realBuyers24h: number): string => `${holders.toLocaleString('en-US')} holders but only ${realBuyers24h} real ${realBuyers24h === 1 ? 'buyer' : 'buyers'} in 24h: the crowd looks bot-made.`;
