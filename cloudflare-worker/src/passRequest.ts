const PARKRUN_ID = /^A\d{1,10}$/i
const MAX_NAME_LENGTH = 50

export type PassRequest = {
  barcode: string
  name?: string
  locations: string[]
}

/** The caller sent something unusable; the message is safe to show them. */
export class BadRequestError extends Error {}

export function parsePassRequest(url: URL): PassRequest {
  const barcode = url.searchParams.get('barcode')?.trim()

  if (!barcode) {
    throw new BadRequestError('Missing required query param: barcode')
  }
  // We sign whatever is in the pass, so only accept real parkrun IDs.
  if (!PARKRUN_ID.test(barcode)) {
    throw new BadRequestError('Invalid barcode: expected a parkrun ID such as A1234567')
  }

  // Spread so the cut lands between characters, never inside an emoji.
  const name = [...(url.searchParams.get('name')?.trim() ?? '')]
    .slice(0, MAX_NAME_LENGTH)
    .join('')
  const locations = url.searchParams
    .getAll('locations')
    .map(location => location.trim())
    .filter(Boolean)

  return {
    barcode: barcode.toUpperCase(),
    name: name || undefined,
    locations: [...new Set(locations)],
  }
}
