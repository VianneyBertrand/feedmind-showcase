import { createHmac } from 'node:crypto';

/**
 * The key under which a guest's IP is counted in `usageTracking`.
 *
 * Keyed (HMAC-SHA256 with `INTERNAL_API_SECRET`), not a bare SHA-256: the IPv4
 * space is 2^32 addresses, so an unkeyed hash of one is reversed by brute force
 * in minutes and the table would hold IPs in all but name. With the key, a row
 * leaked on its own says nothing. Truncated to 64 bits — enough that two
 * guests on the same day never share a bucket in practice.
 *
 * The domain prefix keeps this digest unrelated to any other use of the secret.
 */
export function hashGuestIp(ip: string, key: string): string {
  return createHmac('sha256', key)
    .update(`guest-budget:ip:${ip}`)
    .digest('hex')
    .slice(0, 16);
}

/** Message for a guest refused by the server-side budget. */
export function guestQuotaMessage(reason: 'ip' | 'global'): string {
  return reason === 'ip'
    ? 'Daily guest limit reached. Sign in to keep summarizing.'
    : 'Guest summaries are paused for today. Sign in to keep summarizing.';
}
