import * as haversine from "haversine";

export const MAX_LOCATIONS = 10;
export const ADULT_SERIES = 1;
export const JUNIOR_SERIES = 2;

const LOCATION_TIMEOUT_MS = 15000;

// Rejects if the visitor refuses, or their location can't be found.
export async function sortByDistanceFromMe(parkruns: any[]): Promise<any[]> {
    const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: LOCATION_TIMEOUT_MS }));
    const me = { longitude: coords.longitude, latitude: coords.latitude };

    return parkruns
        .map(parkrun => {
            const [longitude, latitude] = parkrun.geometry.coordinates;
            return { parkrun, distance: haversine(me, { longitude, latitude }) };
        })
        .sort((a, b) => a.distance - b.distance)
        .map(({ parkrun }) => parkrun);
}
