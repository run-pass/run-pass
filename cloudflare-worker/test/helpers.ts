import { afterEach, beforeEach, expect, vi } from 'vitest'
import { locationCacheKey } from '../src/locationCache'
import { resetEventsJsonCache } from '../src/locationMapping'

export function eventFeature(eventname = 'bushy', longitude = -1.25, latitude = 51.5) {
  return {
    id: 1,
    type: 'Feature' as const,
    geometry: {
      type: 'Point' as const,
      coordinates: [longitude, latitude] as [number, number],
    },
    properties: {
      eventname,
      EventLongName: `${eventname} parkrun`,
      EventShortName: eventname,
      LocalisedEventLongName: null,
      countrycode: 97,
      seriesid: 1,
      EventLocation: eventname,
    },
  }
}

export function eventsJson(features = [eventFeature()]) {
  return {
    countries: {
      '97': {
        url: 'www.parkrun.org.uk',
        bounds: [-10, 45, 5, 60] as [number, number, number, number],
      },
    },
    events: {
      type: 'FeatureCollection' as const,
      features,
    },
  }
}

export function pointPlacemark(name: string, longitude: number, latitude: number) {
  return `
    <Placemark>
      <name>${name}</name>
      <Point>
        <coordinates>${longitude},${latitude},0</coordinates>
      </Point>
    </Placemark>
  `
}

export function routePlacemark(coordinates: string) {
  return `
    <Placemark>
      <name>Course</name>
      <LineString>
        <coordinates>${coordinates}</coordinates>
      </LineString>
    </Placemark>
  `
}

export function kml(...placemarks: string[]) {
  return `<?xml version="1.0" encoding="UTF-8"?><kml><Document>${placemarks.join('')}</Document></kml>`
}

export function courseHtml(mid = 'abc123') {
  return `<iframe src="https://www.google.com/maps/d/embed?t=h&amp;mid=${mid}"></iframe>`
}

type MockedFetchResponse = {
  url: string
  status?: number
  body?: string
  headers?: HeadersInit
}

let mockedFetchResponses: MockedFetchResponse[] = []

export function addFetchMock(response: MockedFetchResponse) {
  mockedFetchResponses.push(response)
}

export function mockEventsResponse(features = [eventFeature()]) {
  addFetchMock({
    url: 'https://images.parkrun.com/events.json',
    status: 200,
    body: JSON.stringify(eventsJson(features)),
    headers: { etag: '"events-etag"' },
  })
}

export function mockRouteResponses(mid = 'mid-1') {
  addFetchMock({
    url: 'https://www.parkrun.org.uk/bushy/course/',
    body: courseHtml(mid),
  })
  addFetchMock({
    url: `https://www.google.com/maps/d/kml?mid=${mid}&forcekml=1`,
    body: kml(pointPlacemark('Finish', -0.9, 51.9)),
  })
}

/** Serves only the responses a test registers, and fails if any go unused. */
export function installFetchMock() {
  beforeEach(async () => {
    resetEventsJsonCache()
    await caches.default.delete(locationCacheKey('bushy'))
    mockedFetchResponses = []
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
      const index = mockedFetchResponses.findIndex(response => response.url === url)

      if (index === -1) {
        throw new Error(`Unexpected fetch: ${url}`)
      }

      const [mock] = mockedFetchResponses.splice(index, 1)
      return new Response(mock.body || null, {
        status: mock.status || 200,
        headers: mock.headers,
      })
    })
  })

  afterEach(() => {
    expect(mockedFetchResponses).toEqual([])
    vi.unstubAllGlobals()
  })
}
