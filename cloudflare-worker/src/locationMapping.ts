// --- Types for parkrun events.json ---
export interface Country {
  url: string | null;
  bounds: [number, number, number, number];
}

export interface EventProperties {
  eventname: string;
  EventLongName: string;
  EventShortName: string;
  LocalisedEventLongName: string | null;
  countrycode: number;
  seriesid: number;
  EventLocation: string;
  [key: string]: any;
}

export interface EventFeature {
  id: number;
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: EventProperties;
}

export interface EventsJson {
  countries: Record<string, Country>;
  events: {
    type: 'FeatureCollection';
    features: EventFeature[];
  };
}

export type LocationMapping = Record<string, EventFeature>;
// cloudflare-worker/src/locationMapping.ts
// Shared helper to fetch and cache events.json and build location mapping



let cachedEventsJson: EventsJson | null = null;
let cachedEtag: string | null = null;
let cachedAt = 0;
const EVENTS_URL = 'https://images.parkrun.com/events.json';
export const EVENTS_CACHE_TTL_SECONDS = 60 * 60;

export const resetEventsJsonCache = () => {
  cachedEventsJson = null;
  cachedEtag = null;
  cachedAt = 0;
};

export const getEventsJson = async (): Promise<{ data: EventsJson, etag: string | null }> => {
  if (cachedEventsJson && Date.now() - cachedAt < EVENTS_CACHE_TTL_SECONDS * 1000) {
    return { data: cachedEventsJson, etag: cachedEtag };
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json, text/javascript, */*; q=0.01',
    'Accept-Encoding': 'gzip',
    'Accept-Language': 'en-GB,en;q=0.9',
    'Priority': 'u=3, i',
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15',
  };
  if (cachedEtag) {
    headers['If-None-Match'] = cachedEtag;
  }
  const response = await fetch(EVENTS_URL, {
    headers,
    method: 'GET',
    cf: {
      cacheEverything: true,
      cacheTtlByStatus: {
        '200-299': EVENTS_CACHE_TTL_SECONDS,
        '404': 60,
        '500-599': 0,
      },
    },
  });
  if (response.status === 304 && cachedEventsJson) {
    // Not modified, return cached
    cachedAt = Date.now();
    return { data: cachedEventsJson, etag: cachedEtag };
  }
  if (!response.ok) {
    // An old list beats none. Either way, try again on the next request.
    return cachedEventsJson
      ? { data: cachedEventsJson, etag: cachedEtag }
      : { data: await response.json() as EventsJson, etag: null };
  }
  const etag = response.headers.get('etag');
  const data = await response.json() as EventsJson;
  cachedEventsJson = data;
  cachedEtag = etag;
  cachedAt = Date.now();
  return { data, etag };
};

/** Just what the site's parkrun picker uses, which is under half of the full list. */
export const toPickerEvents = (data: EventsJson) => ({
  events: {
    features: data.events.features.map(({ geometry, properties }) => ({
      geometry: { coordinates: geometry.coordinates },
      properties: {
        eventname: properties.eventname,
        EventShortName: properties.EventShortName,
        seriesid: properties.seriesid,
      },
    })),
  },
});

export const getLocationMapping = async (): Promise<LocationMapping> => {
  const { data } = await getEventsJson();
  return createLocationMapping(data);
};

export const createLocationMapping = (data: EventsJson): LocationMapping => {
  // No prototype, so that a name like "constructor" isn't found.
  const mapping: LocationMapping = Object.create(null);
  const features = (data.events && data.events.features) ? data.events.features : [];
  for (let i = 0; i < features.length; i++) {
    const d = features[i];
    mapping[d.properties.eventname] = d;
  }
  return mapping;
};
