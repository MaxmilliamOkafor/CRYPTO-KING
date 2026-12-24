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
