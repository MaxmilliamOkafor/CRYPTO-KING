/**
 * lib/socials.ts — is this link the coin's OWN presence? Pure, unit-tested.
 *
 * Of 948 real launches recorded in Dec 2026, 277 had an "X link" — and 217 of
 * those pointed at somebody else's tweet. Most "websites" were news stories,
 * YouTube videos or gov.uk pages. Counting those as a community is how a coin
 * nobody runs gets credited with a team. Only links the project itself
 * controls count; everything else reads as "none".
 */

const RESERVED_X = new Set(['i', 'home', 'search', 'explore', 'intent', 'share', 'hashtag', 'settings', 'messages', 'notifications']);
/** Public figures whose profile gets pasted onto coins they have nothing to do with. */
const FAMOUS_X = new Set(['elonmusk', 'realdonaldtrump', 'potus', 'whitehouse', 'x', 'grok', 'pumpdotfun', 'solana', 'toly', 'cz_binance', 'vitalikbuterin', 'openai', 'nasa', 'a1lon9']);
/** Sites anyone can link to — a page there is not a project website. */
const SHARED_HOSTS =
  /(^|\.)(x\.com|twitter\.com|t\.me|telegram\.(me|org)|youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|reddit\.com|wikipedia\.org|google\.com|medium\.com|discord\.(gg|com)|pump\.fun|dexscreener\.com|dextools\.io|gmgn\.ai|solscan\.io|birdeye\.so|jup\.ag|truthsocial\.com|twitch\.tv|change\.org|flightradar24\.com|polymarket\.com|bloomberg\.com|reuters\.com|bbc\.(com|co\.uk)|cnn\.com|yahoo\.com|gov|gov\.uk)$/i;

function parse(url: string | null | undefined): URL | null {
  if (!url) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.includes('.') ? u : null;
  } catch {
    return null;
  }
}

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** The coin's own X profile or community, or null. */
export function ownX(url: string | null | undefined, symbol: string | null, name: string | null): string | null {
  const u = parse(url);
  if (!u || !/(^|\.)(x|twitter)\.com$/i.test(u.hostname)) return null;
  const [first, second, third] = u.pathname.split('/').filter(Boolean);
  if (!first) return null;
  if (first === 'i' && second === 'communities' && third) return `https://x.com/i/communities/${third}`;
  const handle = first.replace(/^@/, '').toLowerCase();
  if (RESERVED_X.has(handle) || FAMOUS_X.has(handle) || !/^\w{1,15}$/.test(handle)) return null;
  if (second) {
    // A link to one tweet counts only when the account is clearly the coin's.
    const h = norm(handle);
    const mine = [norm(symbol), norm(name)].some((n) => n.length >= 3 && h.includes(n));
    if (!mine) return null;
  }
  return `https://x.com/${first.replace(/^@/, '')}`;
}

/** The coin's own website (a home page, not an article on someone else's site), or null. */
export function ownWebsite(url: string | null | undefined): string | null {
  const u = parse(url);
  if (!u || SHARED_HOSTS.test(u.hostname)) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  if (parts.length > 1 || (parts[0]?.length ?? 0) > 24) return null; // deep path = an article or a file
  return u.href;
}

/** A Telegram group or channel link, or null. */
export function ownTelegram(url: string | null | undefined): string | null {
  const u = parse(url);
  return u && /(^|\.)(t|telegram)\.me$/i.test(u.hostname) && u.pathname.length > 1 ? u.href : null;
}

/** The coin's X link leads to an account or community of its own, not to somebody's post. */
export const hasOwnXAccount = (url: string | null | undefined): boolean => Boolean(url) && !/\/status\//.test(url as string);
