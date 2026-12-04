const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
}

export async function GET(): Promise<Response> {
  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN

  if (!clientId || !clientSecret || !refreshToken) {
    return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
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
    if (!tokenRes.ok) {
      return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
    }
    const { access_token: accessToken } = (await tokenRes.json()) as {
      access_token?: string
    }
    if (!accessToken) {
      return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
    }

    const nowRes = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (nowRes.status === 204 || !nowRes.ok) {
      return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
    }

    const data = (await nowRes.json()) as {
      is_playing?: boolean
      item?: {
        name?: string
        artists?: { name: string }[]
        album?: { name?: string; images?: { url: string }[] }
        external_urls?: { spotify?: string }
      }
    }

    if (!data.is_playing || !data.item) {
      return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
    }

    return new Response(
      JSON.stringify({
        isPlaying: true,
        title: data.item.name ?? '',
        artist: (data.item.artists ?? []).map((a) => a.name).join(', '),
        album: data.item.album?.name ?? '',
        cover: data.item.album?.images?.[0]?.url ?? null,
        link: data.item.external_urls?.spotify ?? 'https://open.spotify.com',
      }),
      { headers: JSON_HEADERS },
    )
  } catch {
    return new Response(JSON.stringify({ isPlaying: false }), { headers: JSON_HEADERS })
  }
}
