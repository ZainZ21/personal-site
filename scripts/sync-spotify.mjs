import fs from 'node:fs'
import path from 'node:path'

const ENV_PATH = path.resolve(import.meta.dirname, '../.env.local')
const OUT_PATH = path.resolve(import.meta.dirname, '../src/data/spotify.json')

function loadEnv() {
  if (!fs.existsSync(ENV_PATH)) return {}
  const env = {}
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
  }
  return env
}

async function getAccessToken(clientId, clientSecret, refreshToken) {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  })
  if (!res.ok) {
    throw new Error(`Failed to refresh Spotify token (${res.status}): ${await res.text()}`)
  }
  const data = await res.json()
  return data.access_token
}

async function spotifyGet(accessToken, endpoint) {
  const res = await fetch(`https://api.spotify.com/v1${endpoint}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) {
    throw new Error(`Spotify API ${endpoint} failed (${res.status}): ${await res.text()}`)
  }
  return res.json()
}

async function main() {
  const env = loadEnv()
  const clientId = env.SPOTIFY_CLIENT_ID || process.env.SPOTIFY_CLIENT_ID
  const clientSecret = env.SPOTIFY_CLIENT_SECRET || process.env.SPOTIFY_CLIENT_SECRET
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN || process.env.SPOTIFY_REFRESH_TOKEN

  if (!clientId || !clientSecret || !refreshToken) {
    console.error(
      'Missing SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, or SPOTIFY_REFRESH_TOKEN in .env.local. Run `npm run auth:spotify` first.',
    )
    process.exit(1)
  }

  const token = await getAccessToken(clientId, clientSecret, refreshToken)

  const [me, savedAlbumsRes, topTracksRes, topArtistsRes] = await Promise.all([
    spotifyGet(token, '/me'),
    spotifyGet(token, '/me/albums?limit=12'),
    spotifyGet(token, '/me/top/tracks?time_range=short_term&limit=10'),
    spotifyGet(token, '/me/top/artists?time_range=medium_term&limit=10'),
  ])

  const savedAlbums = (savedAlbumsRes.items ?? [])
    .filter((item) => item?.album)
    .map(({ album }) => ({
      id: album.id,
      title: album.name,
      artist: (album.artists ?? []).map((a) => a.name).join(', '),
      year: album.release_date ? Number(album.release_date.slice(0, 4)) : null,
      poster: album.images?.[0]?.url ?? null,
      link: album.external_urls?.spotify ?? '',
    }))

  const topTracks = (topTracksRes.items ?? [])
    .filter(Boolean)
    .map((track) => ({
      id: track.id,
      title: track.name,
      artist: (track.artists ?? []).map((a) => a.name).join(', '),
      album: track.album?.name ?? '',
      year: track.album?.release_date ? Number(track.album.release_date.slice(0, 4)) : null,
      poster: track.album?.images?.[0]?.url ?? null,
      link: track.external_urls?.spotify ?? '',
    }))

  const topArtists = (topArtistsRes.items ?? [])
    .filter(Boolean)
    .map((artist) => ({
      id: artist.id,
      name: artist.name,
      genres: artist.genres ?? [],
      image: artist.images?.[0]?.url ?? null,
      link: artist.external_urls?.spotify ?? '',
    }))

  const output = {
    profile: {
      name: me.display_name ?? '',
      url: me.external_urls?.spotify ?? '',
    },
    fetchedAt: new Date().toISOString(),
    savedAlbums,
    topTracks,
    topArtists,
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true })
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n')
  console.log(
    `Saved ${savedAlbums.length} saved albums, ${topTracks.length} top tracks, and ${topArtists.length} top artists to ${OUT_PATH}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
