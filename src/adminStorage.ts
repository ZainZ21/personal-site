export const GITHUB_OWNER = 'ZainZ21'
export const GITHUB_REPO = 'personal-site'
export const GITHUB_BRANCH = 'main'

const TOKEN_STORAGE_KEY = 'zain-admin-github-token'

export type StorageBackend = 'local' | 'github'

export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
}

export function getSavedGitHubToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveGitHubToken(token: string) {
  try {
    if (token.trim()) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token.trim())
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

function base64ToUtf8(base64: string): string {
  const clean = base64.replace(/\s+/g, '')
  const bin = atob(clean)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export async function verifyGitHubToken(
  token: string,
): Promise<{ ok: true; login?: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`, {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
      },
    })
    if (res.status === 401) return { ok: false, error: 'Invalid or expired token.' }
    if (res.status === 404) return { ok: false, error: 'Token does not have access to ZainZ21/personal-site.' }
    if (!res.ok) return { ok: false, error: `GitHub returned ${res.status}.` }
    const data = (await res.json()) as { permissions?: { push?: boolean }; owner?: { login?: string } }
    if (data.permissions && data.permissions.push === false) {
      return { ok: false, error: 'Token needs Contents: Read and Write permission.' }
    }
    return { ok: true, login: data.owner?.login }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error contacting GitHub.' }
  }
}

export async function readRepoJson<T>(
  relPath: string,
  backend: StorageBackend,
  token: string,
): Promise<{ data: T; sha?: string }> {
  if (backend === 'local') {
    const res = await fetch(`/api/admin/file?path=${encodeURIComponent(relPath)}`)
    if (!res.ok) {
      throw new Error(`Failed to read ${relPath} locally (${res.status})`)
    }
    const payload = (await res.json()) as { content: string }
    return { data: JSON.parse(payload.content) as T }
  }

  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${relPath}?ref=${GITHUB_BRANCH}`,
    {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    },
  )
  if (!res.ok) {
    throw new Error(`GitHub read failed for ${relPath} (${res.status})`)
  }
  const payload = (await res.json()) as { content: string; sha: string }
  return { data: JSON.parse(base64ToUtf8(payload.content)) as T, sha: payload.sha }
}

export async function writeRepoJson(
  relPath: string,
  data: unknown,
  message: string,
  backend: StorageBackend,
  token: string,
  knownSha?: string,
): Promise<{ sha?: string }> {
  const formatted = JSON.stringify(data, null, 2) + '\n'

  if (backend === 'local') {
    const res = await fetch('/api/admin/file', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: relPath, content: formatted, encoding: 'utf8' }),
    })
    if (!res.ok) {
      throw new Error(`Local save failed (${res.status})`)
    }
    return {}
  }

  let sha = knownSha
  if (!sha) {
    const getRes = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${relPath}?ref=${GITHUB_BRANCH}`,
      {
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          Accept: 'application/vnd.github+json',
        },
        cache: 'no-store',
      },
    )
    if (getRes.ok) {
      const existing = (await getRes.json()) as { sha?: string }
      sha = existing.sha
    }
  }

  const putRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${relPath}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        content: utf8ToBase64(formatted),
        branch: GITHUB_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    },
  )
  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '')
    throw new Error(`GitHub commit failed (${putRes.status}): ${errText.slice(0, 140)}`)
  }
  const result = (await putRes.json()) as { content?: { sha?: string } }
  return { sha: result.content?.sha }
}

export async function uploadRepoImage(
  relPath: string,
  base64Data: string,
  message: string,
  backend: StorageBackend,
  token: string,
): Promise<void> {
  if (backend === 'local') {
    const res = await fetch('/api/admin/file', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: relPath, content: base64Data, encoding: 'base64' }),
    })
    if (!res.ok) {
      throw new Error(`Local image upload failed (${res.status})`)
    }
    return
  }

  const putRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${relPath}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        content: base64Data,
        branch: GITHUB_BRANCH,
      }),
    },
  )
  if (!putRes.ok) {
    throw new Error(`GitHub image upload failed (${putRes.status})`)
  }
}

/** Resize an uploaded image file to max 1400px JPEG and return base64 (without data: prefix). */
export function compressImageToBase64(file: File, maxDim = 1400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file'))
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas unavailable'))
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', quality)
        resolve(dataUrl.replace(/^data:image\/jpeg;base64,/, ''))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
