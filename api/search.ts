const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=300',
}

interface SearchResult {
  title: string
  year: number | null
  subtitle?: string | null
  poster: string | null
  link?: string
}

async function handleSearch(type: string, q: string): Promise<unknown> {
  if (type === 'movie') {
    const res = await fetch(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`,
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      d?: {
        id?: string
        l?: string
        y?: number
        s?: string
        qid?: string
        i?: { imageUrl?: string }
      }[]
    }
    return (data.d ?? [])
      .filter((r) => r.l && (r.qid === 'movie' || r.qid === 'tvMovie' || r.qid === 'short'))
      .slice(0, 8)
      .map(
        (r): SearchResult => ({
          title: r.l ?? '',
          year: r.y ?? null,
          subtitle: r.s ?? null,
          poster: r.i?.imageUrl
            ? r.i.imageUrl.replace(/\._V1_\.jpg$/i, '._V1_UX600_.jpg')
            : null,
          link: '',
        }),
      )
  }

  if (type === 'show') {
    const [tvRes, aniRes] = await Promise.allSettled([
      fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`).then((r) =>
        r.ok ? r.json() : [],
      ),
      fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query ($search: String) {
            Page(perPage: 5) {
              media(search: $search, type: ANIME) {
                title { english romaji }
                seasonYear
                coverImage { large }
                siteUrl
              }
            }
          }`,
          variables: { search: q },
        }),
      }).then((r) => (r.ok ? r.json() : null)),
    ])

    const results: SearchResult[] = []
    const seen = new Set<string>()

    if (aniRes.status === 'fulfilled' && aniRes.value) {
      const payload = aniRes.value as {
        data?: {
          Page?: {
            media?: {
              title?: { english?: string | null; romaji?: string | null }
              seasonYear?: number | null
              coverImage?: { large?: string | null }
              siteUrl?: string | null
            }[]
          }
        }
      }
      const list = payload.data?.Page?.media ?? []
      for (const item of list) {
        const title = item.title?.english || item.title?.romaji || ''
        if (!title || seen.has(title.toLowerCase())) continue
        seen.add(title.toLowerCase())
        results.push({
          title,
          year: item.seasonYear ?? null,
          subtitle: 'Anime',
          poster: item.coverImage?.large ?? null,
          link: item.siteUrl ?? '',
        })
      }
    }

    if (tvRes.status === 'fulfilled' && Array.isArray(tvRes.value)) {
      const list = tvRes.value as {
        show?: {
          name?: string
          premiered?: string | null
          image?: { original?: string; medium?: string } | null
          url?: string
        }
      }[]
      for (const row of list.slice(0, 6)) {
        const s = row.show
        if (!s?.name || seen.has(s.name.toLowerCase())) continue
        seen.add(s.name.toLowerCase())
        results.push({
          title: s.name,
          year: s.premiered ? Number(s.premiered.slice(0, 4)) || null : null,
          subtitle: 'TV Series',
          poster: s.image?.original || s.image?.medium || null,
          link: s.url ?? '',
        })
      }
    }

    return results.slice(0, 8)
  }

  if (type === 'book') {
    const res = await fetch(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=8&fields=key,title,author_name,first_publish_year,cover_i`,
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      docs?: {
        key?: string
        title?: string
        author_name?: string[]
        first_publish_year?: number
        cover_i?: number
      }[]
    }
    return (data.docs ?? [])
      .filter((d) => d.title)
      .map(
        (d): SearchResult => ({
          title: d.title ?? '',
          year: d.first_publish_year ?? null,
          subtitle: d.author_name?.[0] ?? null,
          poster: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
          link: d.key ? `https://openlibrary.org${d.key}` : '',
        }),
      )
  }

  if (type === 'game') {
    const res = await fetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=english&cc=US`,
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      items?: { id?: number; name?: string; tiny_image?: string }[]
    }
    return (data.items ?? []).slice(0, 8).map(
      (item): SearchResult => ({
        title: item.name ?? '',
        year: null,
        subtitle: 'Steam',
        poster: item.id
          ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.id}/library_600x900_2x.jpg`
          : item.tiny_image ?? null,
        link: item.id ? `https://store.steampowered.com/app/${item.id}/` : '',
      }),
    )
  }

  if (type === 'place') {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`,
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      results?: {
        name?: string
        country?: string
        admin1?: string
        longitude?: number
        latitude?: number
      }[]
    }
    return (data.results ?? [])
      .filter((r) => r.name && r.longitude != null && r.latitude != null)
      .map((r) => ({
        name: r.name ?? '',
        country: r.country ?? '',
        admin1: r.admin1,
        coords: [Number(r.longitude), Number(r.latitude)],
      }))
  }

  return []
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const type = url.searchParams.get('type') ?? ''
  const q = (url.searchParams.get('q') ?? '').trim()

  if (!type || q.length < 2) {
    return new Response(JSON.stringify({ results: [] }), { headers: JSON_HEADERS })
  }

  try {
    const results = await handleSearch(type, q)
    return new Response(JSON.stringify({ results }), { headers: JSON_HEADERS })
  } catch {
    return new Response(JSON.stringify({ results: [] }), { headers: JSON_HEADERS })
  }
}
