import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { GET as handleSearchGet } from './api/search.ts'

function loadLocalEnv() {
  const envPath = path.resolve(import.meta.dirname, '.env.local')
  if (!fs.existsSync(envPath)) return {}
  const env: Record<string, string> = {}
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
  }
  return env
}

function spotifyNowPlayingPlugin(): Plugin {
  return {
    name: 'spotify-now-playing',
    configureServer(server) {
      server.middlewares.use('/api/spotify/now-playing', async (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')

        const env = loadLocalEnv()
        const clientId = env.SPOTIFY_CLIENT_ID || process.env.SPOTIFY_CLIENT_ID
        const clientSecret = env.SPOTIFY_CLIENT_SECRET || process.env.SPOTIFY_CLIENT_SECRET
        const refreshToken = env.SPOTIFY_REFRESH_TOKEN || process.env.SPOTIFY_REFRESH_TOKEN

        if (!clientId || !clientSecret || !refreshToken) {
          res.end(JSON.stringify({ isPlaying: false }))
          return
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
            res.end(JSON.stringify({ isPlaying: false }))
            return
          }
          const { access_token: accessToken } = (await tokenRes.json()) as {
            access_token?: string
          }
          if (!accessToken) {
            res.end(JSON.stringify({ isPlaying: false }))
            return
          }

          const nowRes = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
            headers: { Authorization: `Bearer ${accessToken}` },
          })
          if (nowRes.status === 204 || !nowRes.ok) {
            res.end(JSON.stringify({ isPlaying: false }))
            return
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
            res.end(JSON.stringify({ isPlaying: false }))
            return
          }

          res.end(
            JSON.stringify({
              isPlaying: true,
              title: data.item.name ?? '',
              artist: (data.item.artists ?? []).map((a) => a.name).join(', '),
              album: data.item.album?.name ?? '',
              cover: data.item.album?.images?.[0]?.url ?? null,
              link: data.item.external_urls?.spotify ?? 'https://open.spotify.com',
            }),
          )
        } catch {
          res.end(JSON.stringify({ isPlaying: false }))
        }
      })
    },
  }
}

const ALLOWED_NOTE_COLORS = new Set(['yellow', 'pink', 'blue', 'green', 'lavender'])
const ALLOWED_INK_COLORS = new Set(['#1c1917', '#dc2626', '#2563eb', '#15803d'])
const MAX_NOTES = 30

type StickyStroke = {
  color: string
  points: [number, number][]
}

type StickyNoteRecord = {
  id: string
  text: string
  author: string
  color: string
  side?: 'left' | 'right'
  x: number
  y: number
  rotate: number
  strokes?: StickyStroke[]
  createdAt: string
}

function sanitizeStrokes(raw: unknown): StickyStroke[] {
  if (!Array.isArray(raw)) return []
  const result: StickyStroke[] = []
  for (const item of raw.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue
    const obj = item as { color?: unknown; points?: unknown }
    const color = ALLOWED_INK_COLORS.has(String(obj.color)) ? String(obj.color) : '#1c1917'
    if (!Array.isArray(obj.points)) continue
    const points: [number, number][] = []
    for (const pt of obj.points.slice(0, 120)) {
      if (!Array.isArray(pt) || pt.length < 2) continue
      const px = Number(pt[0])
      const py = Number(pt[1])
      if (Number.isNaN(px) || Number.isNaN(py)) continue
      points.push([
        Math.round(Math.max(0, Math.min(200, px)) * 10) / 10,
        Math.round(Math.max(0, Math.min(140, py)) * 10) / 10,
      ])
    }
    if (points.length >= 2) {
      result.push({ color, points })
    }
  }
  return result
}

function readBody(req: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += String(chunk)
      if (body.length > 50_000) reject(new Error('Body too large'))
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

function stickyNotesPlugin(): Plugin {
  const notesPath = path.resolve(import.meta.dirname, 'src/data/sticky-notes.json')

  const loadNotes = (): StickyNoteRecord[] => {
    try {
      if (!fs.existsSync(notesPath)) return []
      const parsed = JSON.parse(fs.readFileSync(notesPath, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const saveNotes = (notes: StickyNoteRecord[]) => {
    fs.mkdirSync(path.dirname(notesPath), { recursive: true })
    fs.writeFileSync(notesPath, JSON.stringify(notes, null, 2) + '\n')
  }

  return {
    name: 'sticky-notes-api',
    configureServer(server) {
      server.middlewares.use('/api/notes', async (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')

        if (req.method === 'GET') {
          res.end(JSON.stringify({ notes: loadNotes() }))
          return
        }

        if (req.method === 'POST') {
          try {
            const raw = JSON.parse(await readBody(req)) as Record<string, unknown>
            const text = String(raw.text ?? '').trim().slice(0, 140)
            const strokes = sanitizeStrokes(raw.strokes)
            if (!text && strokes.length === 0) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Note text or drawing is required' }))
              return
            }
            const author = String(raw.author ?? '').trim().slice(0, 24)
            const color = ALLOWED_NOTE_COLORS.has(String(raw.color)) ? String(raw.color) : 'yellow'
            const side: 'left' | 'right' = raw.side === 'right' ? 'right' : 'left'
            const x = Math.max(4, Math.min(72, Number(raw.x ?? 12) || 12))
            const y = Math.max(10, Math.min(82, Number(raw.y ?? 20) || 20))
            const rotate = Math.max(-6, Math.min(6, Number(raw.rotate ?? 0) || 0))

            const note: StickyNoteRecord = {
              id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              text,
              author,
              color,
              side,
              x,
              y,
              rotate,
              ...(strokes.length > 0 ? { strokes } : {}),
              createdAt: new Date().toISOString(),
            }
            const next = [...loadNotes(), note].slice(-MAX_NOTES)
            saveNotes(next)
            res.statusCode = 201
            res.end(JSON.stringify({ note, notes: next }))
          } catch {
            res.statusCode = 400
            res.end(JSON.stringify({ error: 'Invalid request' }))
          }
          return
        }

        if (req.method === 'PATCH') {
          try {
            const raw = JSON.parse(await readBody(req)) as Record<string, unknown>
            const id = String(raw.id ?? '')
            const side: 'left' | 'right' | undefined =
              raw.side === 'right' ? 'right' : raw.side === 'left' ? 'left' : undefined
            const x = Math.max(2, Math.min(78, Number(raw.x)))
            const y = Math.max(8, Math.min(86, Number(raw.y)))
            if (!id || Number.isNaN(x) || Number.isNaN(y)) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Invalid coordinates' }))
              return
            }
            const next = loadNotes().map((n) =>
              n.id === id ? { ...n, x, y, ...(side ? { side } : {}) } : n,
            )
            saveNotes(next)
            res.end(JSON.stringify({ notes: next }))
          } catch {
            res.statusCode = 400
            res.end(JSON.stringify({ error: 'Invalid request' }))
          }
          return
        }

        res.statusCode = 405
        res.end(JSON.stringify({ error: 'Method not allowed' }))
      })
    },
  }
}

const ADMIN_ALLOWED_JSON = new Set([
  'src/data/letterboxd.json',
  'src/data/shows.json',
  'src/data/backloggd.json',
  'src/data/books.json',
  'src/data/travel.json',
  'src/data/sticky-notes.json',
])

function isAllowedAdminPath(relPath: string): boolean {
  if (ADMIN_ALLOWED_JSON.has(relPath)) return true
  if (/^public\/travel\/[a-zA-Z0-9._-]+$/.test(relPath)) return true
  return false
}

function readLargeBody(req: NodeJS.ReadableStream, maxBytes = 6_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += String(chunk)
      if (body.length > maxBytes) reject(new Error('Body too large'))
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

function adminStudioPlugin(): Plugin {
  return {
    name: 'admin-studio-api',
    configureServer(server) {
      server.middlewares.use('/api/search', async (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        try {
          const fullUrl = new URL(req.url ?? '/', 'http://localhost')
          const response = await handleSearchGet(new Request(fullUrl.toString()))
          res.statusCode = response.status
          res.end(await response.text())
        } catch {
          res.end(JSON.stringify({ results: [] }))
        }
      })

      server.middlewares.use('/api/admin/file', async (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')

        const url = new URL(req.url ?? '/', 'http://localhost')

        if (req.method === 'GET') {
          const relPath = url.searchParams.get('path') ?? ''
          if (!ADMIN_ALLOWED_JSON.has(relPath)) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: 'Path not allowed' }))
            return
          }
          const abs = path.resolve(import.meta.dirname, relPath)
          if (!fs.existsSync(abs)) {
            res.statusCode = 404
            res.end(JSON.stringify({ error: 'File not found' }))
            return
          }
          res.end(JSON.stringify({ path: relPath, content: fs.readFileSync(abs, 'utf8') }))
          return
        }

        if (req.method === 'PUT') {
          try {
            const raw = JSON.parse(await readLargeBody(req)) as {
              path?: string
              content?: string
              encoding?: 'utf8' | 'base64'
            }
            const relPath = String(raw.path ?? '')
            if (!isAllowedAdminPath(relPath) || typeof raw.content !== 'string') {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Invalid path or content' }))
              return
            }
            const abs = path.resolve(import.meta.dirname, relPath)
            fs.mkdirSync(path.dirname(abs), { recursive: true })
            if (raw.encoding === 'base64') {
              fs.writeFileSync(abs, Buffer.from(raw.content, 'base64'))
            } else {
              fs.writeFileSync(abs, raw.content, 'utf8')
            }
            res.end(JSON.stringify({ ok: true, path: relPath }))
          } catch (err) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Write failed' }))
          }
          return
        }

        res.statusCode = 405
        res.end(JSON.stringify({ error: 'Method not allowed' }))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), spotifyNowPlayingPlugin(), stickyNotesPlugin(), adminStudioPlugin()],
})
