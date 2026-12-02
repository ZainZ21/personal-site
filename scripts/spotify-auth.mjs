import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const ENV_PATH = path.resolve(import.meta.dirname, '../.env.local')
const REDIRECT_URI = 'http://127.0.0.1:8888/callback'
const SCOPES = [
  'user-read-currently-playing',
  'user-top-read',
  'user-library-read',
  'user-read-recently-played',
  'playlist-read-private',
].join(' ')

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

function saveEnvVar(key, value) {
  let content = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : ''
  const re = new RegExp(`^${key}=.*$`, 'm')
  if (re.test(content)) {
    content = content.replace(re, `${key}=${value}`)
  } else {
    content = `${content.trimEnd()}\n${key}=${value}\n`
  }
  fs.writeFileSync(ENV_PATH, content)
}

const env = loadEnv()
const clientId = env.SPOTIFY_CLIENT_ID || process.env.SPOTIFY_CLIENT_ID
const clientSecret = env.SPOTIFY_CLIENT_SECRET || process.env.SPOTIFY_CLIENT_SECRET

if (!clientId || !clientSecret) {
  console.error('Please fill in SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.local first.')
  process.exit(1)
}

const authUrl = new URL('https://accounts.spotify.com/authorize')
authUrl.searchParams.set('response_type', 'code')
authUrl.searchParams.set('client_id', clientId)
authUrl.searchParams.set('scope', SCOPES)
authUrl.searchParams.set('redirect_uri', REDIRECT_URI)

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1:8888')
  if (url.pathname !== '/callback') {
    res.writeHead(404)
    res.end('Not found')
    return
  }

  const error = url.searchParams.get('error')
  const code = url.searchParams.get('code')
  if (error || !code) {
    res.writeHead(400, { 'Content-Type': 'text/plain' })
    res.end(`Spotify authorization failed: ${error ?? 'missing code'}`)
    server.close()
    process.exit(1)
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
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
      }),
    })

    if (!tokenRes.ok) {
      const text = await tokenRes.text()
      throw new Error(`Token exchange failed (${tokenRes.status}): ${text}`)
    }

    const tokenData = await tokenRes.json()
    if (!tokenData.refresh_token) {
      throw new Error('No refresh_token returned by Spotify')
    }

    saveEnvVar('SPOTIFY_REFRESH_TOKEN', tokenData.refresh_token)
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<h2>Spotify connected!</h2><p>You can close this tab and return to your terminal.</p>')
    console.log('Saved SPOTIFY_REFRESH_TOKEN to .env.local')
    server.close()
  } catch (err) {
    console.error(err)
    res.writeHead(500, { 'Content-Type': 'text/plain' })
    res.end('Token exchange failed. Check terminal output.')
    server.close()
    process.exit(1)
  }
})

server.listen(8888, '127.0.0.1', () => {
  console.log('\nOpen this URL in your browser to authorize Spotify:\n')
  console.log(authUrl.toString())
  console.log('\nWaiting for callback on http://127.0.0.1:8888/callback ...')
})
