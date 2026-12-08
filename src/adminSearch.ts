export interface MediaSearchResult {
  title: string
  year: number | null
  subtitle?: string | null
  poster: string | null
  link?: string
}

async function runProxySearch<T>(type: string, query: string): Promise<T[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const res = await fetch(`/api/search?type=${encodeURIComponent(type)}&q=${encodeURIComponent(q)}`)
  if (!res.ok) return []
  const data = (await res.json()) as { results?: T[] }
  return data.results ?? []
}

export function searchMovies(query: string): Promise<MediaSearchResult[]> {
  return runProxySearch<MediaSearchResult>('movie', query)
}

export function searchShows(query: string): Promise<MediaSearchResult[]> {
  return runProxySearch<MediaSearchResult>('show', query)
}

export function searchBooks(query: string): Promise<MediaSearchResult[]> {
  return runProxySearch<MediaSearchResult>('book', query)
}

export function searchGames(query: string): Promise<MediaSearchResult[]> {
  return runProxySearch<MediaSearchResult>('game', query)
}

export interface PlaceSearchResult {
  name: string
  country: string
  admin1?: string
  coords: [number, number]
}

export function searchPlaces(query: string): Promise<PlaceSearchResult[]> {
  return runProxySearch<PlaceSearchResult>('place', query)
}
