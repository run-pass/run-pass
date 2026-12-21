import { waitUntil } from 'cloudflare:workers'
import type { ResolvedPassLocation } from './routeCoordinates'

// Courses rarely change, but a failed lookup may well work later.
const FOUND_TTL_SECONDS = 60 * 60 * 24 * 7
const NOT_FOUND_TTL_SECONDS = 60 * 60

export const locationCacheKey = (eventname: string) =>
  `https://location-cache.getrunpass.com/v1/${encodeURIComponent(eventname)}`

/**
 * Remembers where a parkrun's pass should appear, so only the first person to
 * pick it waits for the course page and map. Failures are remembered too.
 */
export async function withLocationCache(
  eventname: string,
  resolve: () => Promise<ResolvedPassLocation>,
): Promise<ResolvedPassLocation> {
  const key = locationCacheKey(eventname)
  // The cache only saves time, so a problem with it must never cost a pass.
  const hit = await caches.default.match(key)
    .then(response => response?.json<ResolvedPassLocation>())
    .catch(() => undefined)

  if (hit) {
    return hit
  }

  const location = await resolve()
  const ttl = location.source === 'events-json-point' ? NOT_FOUND_TTL_SECONDS : FOUND_TTL_SECONDS

  waitUntil(
    caches.default
      .put(key, Response.json(location, { headers: { 'Cache-Control': `max-age=${ttl}` } }))
      .catch(e => console.error('Error caching location:', e)),
  )

  return location
}
