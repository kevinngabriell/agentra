// Approximate coordinates for an Indonesian wilayah (kelurahan/desa, falling back to kecamatan).
// Uses OpenStreetMap Nominatim: free, no key, but its usage policy allows about one request per second
// and forbids heavy use. Calls come from a person picking a location, so the volume stays small.
// The result is the centre of the area, not the building, so callers must label it as an estimate.

export interface Coordinates {
    latitude: number
    longitude: number
}

export interface WilayahQuery {
    village?: string
    district?: string
    city?: string
    province?: string
}

const ENDPOINT = "https://nominatim.openstreetmap.org/search"

async function searchOnce(q: string, signal: AbortSignal): Promise<Coordinates | null> {
    const params = new URLSearchParams({ format: "json", limit: "1", countrycodes: "id", q })
    const res = await fetch(`${ENDPOINT}?${params.toString()}`, { signal, headers: { Accept: "application/json" } })
    if (!res.ok) return null
    const hits = (await res.json()) as { lat: string; lon: string }[]
    if (!Array.isArray(hits) || hits.length === 0) return null
    const latitude = Number(hits[0].lat)
    const longitude = Number(hits[0].lon)
    return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null
}

/**
 * Looks up the centre of a kelurahan first; if Nominatim does not know it, the kecamatan.
 * Returns null when nothing is found or the request fails (the caller then leaves the fields empty).
 */
export async function geocodeWilayah(query: WilayahQuery, signal: AbortSignal): Promise<Coordinates | null> {
    const tail = [query.city, query.province, "Indonesia"].filter(Boolean).join(", ")
    const attempts = [
        query.village && query.district ? `${query.village}, ${query.district}, ${tail}` : "",
        query.district ? `${query.district}, ${tail}` : "",
    ].filter(Boolean)
    for (const q of attempts) {
        try {
            const found = await searchOnce(q, signal)
            if (found) return found
        } catch (err) {
            if (signal.aborted) throw err
            return null
        }
    }
    return null
}
