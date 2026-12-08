import fs from 'node:fs'
import path from 'node:path'

const ALLOWED_NOTE_COLORS = new Set(['yellow', 'pink', 'blue', 'green', 'lavender'])
const ALLOWED_INK_COLORS = new Set(['#1c1917', '#dc2626', '#2563eb', '#15803d'])
const MAX_NOTES = 30
const REDIS_KEY = 'zain:sticky-notes'

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
}

function loadSeedNotes(): StickyNoteRecord[] {
  try {
    const filePath = path.resolve(process.cwd(), 'src/data/sticky-notes.json')
    if (!fs.existsSync(filePath)) return []
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    return Array.isArray(parsed) ? (parsed as StickyNoteRecord[]) : []
  } catch {
    return []
  }
}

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

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  if (!url || !token) return null
  return { url: url.replace(/\/+$/, ''), token }
}

async function loadNotes(): Promise<StickyNoteRecord[]> {
  const redis = getRedisConfig()
  const fallback = loadSeedNotes()
  if (!redis) return fallback

  try {
    const res = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_KEY)}`, {
      headers: { Authorization: `Bearer ${redis.token}` },
      cache: 'no-store',
    })
    if (!res.ok) return fallback
    const payload = (await res.json()) as { result?: string | null }
    if (!payload.result) {
      // Seed Redis once from repo notes so existing notes appear immediately
      await saveNotes(fallback)
      return fallback
    }
    const parsed = JSON.parse(payload.result)
    return Array.isArray(parsed) ? (parsed as StickyNoteRecord[]) : fallback
  } catch {
    return fallback
  }
}

async function saveNotes(notes: StickyNoteRecord[]): Promise<boolean> {
  const redis = getRedisConfig()
  if (!redis) return false

  const res = await fetch(redis.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redis.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', REDIS_KEY, JSON.stringify(notes)]),
  })
  return res.ok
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

export async function GET(): Promise<Response> {
  const notes = await loadNotes()
  return new Response(JSON.stringify({ notes }), { headers: JSON_HEADERS })
}

export async function POST(request: Request): Promise<Response> {
  try {
    const raw = (await request.json()) as Record<string, unknown>
    const text = String(raw.text ?? '').trim().slice(0, 140)
    const strokes = sanitizeStrokes(raw.strokes)
    if (!text && strokes.length === 0) {
      return new Response(JSON.stringify({ error: 'Note text or drawing is required' }), {
        status: 400,
        headers: JSON_HEADERS,
      })
    }

    const author = String(raw.author ?? '').trim().slice(0, 24)
    const color = ALLOWED_NOTE_COLORS.has(String(raw.color)) ? String(raw.color) : 'yellow'
    const side: 'left' | 'right' = raw.side === 'right' ? 'right' : 'left'
    const x = Math.max(4, Math.min(92, Number(raw.x ?? 12) || 12))
    const y = Math.max(6, Math.min(82, Number(raw.y ?? 20) || 20))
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

    const current = await loadNotes()
    const next = [...current, note].slice(-MAX_NOTES)
    await saveNotes(next)

    return new Response(JSON.stringify({ note, notes: next }), {
      status: 201,
      headers: JSON_HEADERS,
    })
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request' }), {
      status: 400,
      headers: JSON_HEADERS,
    })
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const raw = (await request.json()) as Record<string, unknown>
    const id = String(raw.id ?? '')
    const side: 'left' | 'right' | undefined =
      raw.side === 'right' ? 'right' : raw.side === 'left' ? 'left' : undefined
    const x = Math.max(2, Math.min(92, Number(raw.x)))
    const y = Math.max(6, Math.min(86, Number(raw.y)))
    if (!id || Number.isNaN(x) || Number.isNaN(y)) {
      return new Response(JSON.stringify({ error: 'Invalid coordinates' }), {
        status: 400,
        headers: JSON_HEADERS,
      })
    }

    const current = await loadNotes()
    const next = current.map((n) => (n.id === id ? { ...n, x, y, ...(side ? { side } : {}) } : n))
    await saveNotes(next)

    return new Response(JSON.stringify({ notes: next }), { headers: JSON_HEADERS })
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request' }), {
      status: 400,
      headers: JSON_HEADERS,
    })
  }
}

async function verifyAdminGitHubToken(token: string): Promise<boolean> {
  if (!token) return false
  try {
    const res = await fetch('https://api.github.com/repos/ZainZ21/personal-site', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    })
    if (!res.ok) return false
    const data = (await res.json()) as { permissions?: { push?: boolean } }
    return data.permissions?.push === true
  } catch {
    return false
  }
}

export async function PUT(request: Request): Promise<Response> {
  const authHeader = request.headers.get('authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!(await verifyAdminGitHubToken(token))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: JSON_HEADERS,
    })
  }

  try {
    const raw = (await request.json()) as { notes?: StickyNoteRecord[] }
    if (!Array.isArray(raw.notes)) {
      return new Response(JSON.stringify({ error: 'Invalid notes array' }), {
        status: 400,
        headers: JSON_HEADERS,
      })
    }
    const sanitized = raw.notes.slice(-MAX_NOTES).map((n) => ({
      id: String(n.id || `note-${Date.now()}`),
      text: String(n.text ?? '').trim().slice(0, 140),
      author: String(n.author ?? '').trim().slice(0, 24),
      color: ALLOWED_NOTE_COLORS.has(String(n.color)) ? String(n.color) : 'yellow',
      side: (n.side === 'right' ? 'right' : 'left') as 'left' | 'right',
      x: Math.max(2, Math.min(92, Number(n.x ?? 12) || 12)),
      y: Math.max(6, Math.min(86, Number(n.y ?? 20) || 20)),
      rotate: Math.max(-6, Math.min(6, Number(n.rotate ?? 0) || 0)),
      ...(n.strokes && n.strokes.length > 0 ? { strokes: sanitizeStrokes(n.strokes) } : {}),
      createdAt: String(n.createdAt || new Date().toISOString()),
    }))
    await saveNotes(sanitized)
    return new Response(JSON.stringify({ notes: sanitized }), { headers: JSON_HEADERS })
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request' }), {
      status: 400,
      headers: JSON_HEADERS,
    })
  }
}
