/**
 * lib/ed25519.ts — is this address a PERSON's wallet or a program's? Pure.
 *
 * Every wallet someone can sign for is a point on the ed25519 curve. Program-
 * controlled accounts (pool vaults, lockers, escrows, launchpad bots) use
 * addresses deliberately chosen OFF the curve so that no private key can
 * exist. So this one check separates "a whale who can dump" from "a pool",
 * for every venue, with no list to maintain and no network call.
 */

const P = (1n << 255n) - 19n;
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function powMod(b: bigint, e: bigint): bigint {
  let r = 1n;
  let base = b % P;
  for (let x = e; x > 0n; x >>= 1n) {
    if (x & 1n) r = (r * base) % P;
    base = (base * base) % P;
  }
  return r;
}

const memo = new Map<string, boolean | null>();

/** true = a signable wallet; false = program-controlled; null = not an address. */
export function isWalletAddress(addr: string): boolean | null {
  const hit = memo.get(addr);
  if (hit !== undefined) return hit;
  const r = compute(addr);
  if (memo.size > 5000) memo.clear();
  memo.set(addr, r);
  return r;
}

function compute(addr: string): boolean | null {
  let n = 0n;
  for (const c of addr) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  if (n >> 256n || addr.length < 32) return null;
  // base58 is big-endian; the curve encoding is little-endian with a sign bit on top.
  let y = 0n;
  for (let i = 0; i < 32; i++) {
    y = (y << 8n) | (n & 255n);
    n >>= 8n;
  }
  y &= (1n << 255n) - 1n;
  if (y >= P) return false;
  const y2 = (y * y) % P;
  const x2 = (((y2 - 1n + P) % P) * powMod((D * y2 + 1n) % P, P - 2n)) % P;
  return x2 === 0n || powMod(x2, (P - 1n) / 2n) === 1n;
}
