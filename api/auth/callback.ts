const ALLOWED_LOGIN = 'ZainZ21'

function parseCookies(header: string | null): Record<string, string> {
  const map: Record<string, string> = {}
  if (!header) return map
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    map[part.slice(0, eq).trim()] = part.slice(eq + 1).trim()
  }
  return map
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const cookies = parseCookies(request.headers.get('cookie'))

  if (!code || !state || cookies.gh_oauth_state !== state) {
    return new Response(null, {
      status: 302,
      headers: { Location: '/admin?auth_error=invalid_state' },
    })
  }

  const clientId = process.env.GITHUB_CLIENT_ID
  const clientSecret = process.env.GITHUB_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    return new Response(null, {
      status: 302,
      headers: { Location: '/admin?auth_error=missing_config' },
    })
  }

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
      }),
    })

    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string }
    const accessToken = tokenData.access_token
    if (!accessToken) {
      return new Response(null, {
        status: 302,
        headers: { Location: '/admin?auth_error=token_exchange_failed' },
      })
    }

    // Verify the signed-in GitHub user is ZainZ21
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
      },
    })
    const userData = (await userRes.json()) as { login?: string }
    if (!userData.login || userData.login.toLowerCase() !== ALLOWED_LOGIN.toLowerCase()) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: '/admin?auth_error=unauthorized_user',
          'Set-Cookie': 'gh_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
        },
      })
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: `/admin#gh_token=${encodeURIComponent(accessToken)}`,
        'Set-Cookie': 'gh_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      },
    })
  } catch {
    return new Response(null, {
      status: 302,
      headers: { Location: '/admin?auth_error=oauth_failed' },
    })
  }
}
