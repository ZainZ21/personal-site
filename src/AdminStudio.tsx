import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  compressImageToBase64,
  getSavedGitHubToken,
  GITHUB_OWNER,
  GITHUB_REPO,
  isLocalDevHost,
  readRepoJson,
  saveGitHubToken,
  uploadRepoImage,
  verifyGitHubToken,
  writeRepoJson,
  type StorageBackend,
} from './adminStorage'
import {
  searchBooks,
  searchGames,
  searchMovies,
  searchShows,
  type MediaSearchResult,
} from './adminSearch'
import { AdminMapPicker } from './AdminMapPicker'
import type { TravelPlace } from './TravelMap'

type AdminSection = 'movies' | 'shows' | 'games' | 'books' | 'travel' | 'notes'

interface LetterboxdEntry {
  id: string
  filmTitle: string
  filmYear: number | null
  watchedDate: string | null
  pubDate?: string
  rating: number | null
  liked: boolean
  rewatch?: boolean
  hasSpoilers?: boolean
  review: string | null
  poster: string | null
  link: string
  tmdbId?: string
}

interface LetterboxdListFilm {
  title: string
  link: string
  poster: string | null
}

interface LetterboxdList {
  id: string
  title: string
  link: string
  pubDate?: string
  films: LetterboxdListFilm[]
}

interface LetterboxdData {
  username: string
  profileUrl: string
  fetchedAt?: string
  entries: LetterboxdEntry[]
  lists: LetterboxdList[]
}

interface SimpleMediaItem {
  title: string
  subtitle?: string | null
  year: number | null
  link: string
  poster: string | null
  rating: number | null
  review: string | null
}

interface SimpleMediaFile {
  id: string
  title: string
  link: string
  items: SimpleMediaItem[]
}

interface BackloggdFile {
  username: string
  profileUrl: string
  lists: SimpleMediaFile[]
}

interface StickyStroke {
  color: string
  points: [number, number][]
}

interface StickyNoteRecord {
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

const RATING_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]

function formatStarLabel(rating: number | null): string {
  if (rating == null) return 'No rating'
  const full = Math.floor(rating)
  const half = rating % 1 >= 0.5
  return `${'★'.repeat(full)}${half ? '½' : ''} (${rating})`
}

function strokeToPath(points: [number, number][]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]} l 0.1 0.1`
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ')
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  )
}

function MediaAutoSearch({
  kind,
  onSelect,
}: {
  kind: 'movies' | 'shows' | 'games' | 'books'
  onSelect: (result: MediaSearchResult) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MediaSearchResult[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    setQuery('')
    setResults([])
  }, [kind])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      return
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      const fn =
        kind === 'movies'
          ? searchMovies
          : kind === 'shows'
            ? searchShows
            : kind === 'games'
              ? searchGames
              : searchBooks
      void fn(trimmed)
        .then((res) => {
          if (!cancelled) setResults(res)
        })
        .catch(() => {
          if (!cancelled) setResults([])
        })
        .finally(() => {
          if (!cancelled) setSearching(false)
        })
    }, 260)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [kind, query])

  const placeholder =
    kind === 'movies'
      ? 'Search movies to auto-fill title & poster…'
      : kind === 'shows'
        ? 'Search TV shows or anime to auto-fill…'
        : kind === 'games'
          ? 'Search video games to auto-fill cover…'
          : 'Search books to auto-fill cover & author…'

  return (
    <div className="admin-autocomplete">
      <input
        type="search"
        className="admin-input"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {searching && <span className="admin-search-spinner">Searching…</span>}
      {results.length > 0 && (
        <ul className="admin-search-dropdown" role="listbox">
          {results.map((item, idx) => (
            <li key={`${item.title}-${idx}`}>
              <button
                type="button"
                className="admin-search-option"
                onClick={() => {
                  onSelect(item)
                  setQuery('')
                  setResults([])
                }}
              >
                {item.poster ? (
                  <img src={item.poster} alt="" className="admin-search-thumb" />
                ) : (
                  <span className="admin-search-thumb admin-search-thumb--empty" />
                )}
                <div className="admin-search-option-text">
                  <span className="admin-search-option-title">{item.title}</span>
                  <span className="admin-search-option-sub">
                    {[item.year, item.subtitle].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RatingPicker({
  value,
  onChange,
}: {
  value: number | null
  onChange: (next: number | null) => void
}) {
  return (
    <div className="admin-rating-picker">
      <div className="admin-rating-buttons">
        {RATING_OPTIONS.map((r) => (
          <button
            key={r}
            type="button"
            className={`admin-rating-btn ${value === r ? 'is-active' : ''}`}
            onClick={() => onChange(value === r ? null : r)}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="admin-rating-meta">
        <span>{formatStarLabel(value)}</span>
        {value !== null && (
          <button type="button" className="admin-text-btn" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

export default function AdminStudio({ onExit }: { onExit: () => void }) {
  const localAvailable = isLocalDevHost()
  const [backend, setBackend] = useState<StorageBackend>(() =>
    localAvailable ? 'local' : 'github',
  )
  const [token, setToken] = useState<string>(() => getSavedGitHubToken())
  const [tokenInput, setTokenInput] = useState<string>('')
  const [authReady, setAuthReady] = useState<boolean>(() => localAvailable || Boolean(getSavedGitHubToken()))
  const [authError, setAuthError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)

  const [section, setSection] = useState<AdminSection>('movies')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Loaded data + GitHub SHAs
  const [shas, setShas] = useState<Record<string, string | undefined>>({})
  const [letterboxd, setLetterboxd] = useState<LetterboxdData | null>(null)
  const [shows, setShows] = useState<SimpleMediaFile | null>(null)
  const [games, setGames] = useState<BackloggdFile | null>(null)
  const [books, setBooks] = useState<SimpleMediaFile | null>(null)
  const [travel, setTravel] = useState<TravelPlace[] | null>(null)
  const [notes, setNotes] = useState<StickyNoteRecord[] | null>(null)

  // Movies UI state
  const [movieView, setMovieView] = useState<string>('all-reviews')
  const [movieSearch, setMovieSearch] = useState('')
  const [selectedMovieKey, setSelectedMovieKey] = useState<string | null>(null)

  // Simple media selection
  const [selectedSimpleIdx, setSelectedSimpleIdx] = useState<number>(0)

  // Travel selection + upload
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null)
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setStatus({ kind, text })
  }, [])

  useEffect(() => {
    if (!status) return
    const timer = window.setTimeout(() => setStatus(null), 4200)
    return () => window.clearTimeout(timer)
  }, [status])

  const loadSectionData = useCallback(
    async (sec: AdminSection, activeBackend: StorageBackend, activeToken: string) => {
      if (activeBackend === 'github' && !activeToken) return
      setLoading(true)
      setStatus(null)
      try {
        if (sec === 'movies') {
          const { data, sha } = await readRepoJson<LetterboxdData>(
            'src/data/letterboxd.json',
            activeBackend,
            activeToken,
          )
          setLetterboxd(data)
          setShas((s) => ({ ...s, 'src/data/letterboxd.json': sha }))
          if (data.lists.length > 0 && movieView === 'all-reviews') {
            setMovieView(data.lists[0].id)
          }
        } else if (sec === 'shows') {
          const { data, sha } = await readRepoJson<SimpleMediaFile>(
            'src/data/shows.json',
            activeBackend,
            activeToken,
          )
          setShows(data)
          setShas((s) => ({ ...s, 'src/data/shows.json': sha }))
          setSelectedSimpleIdx(0)
        } else if (sec === 'games') {
          const { data, sha } = await readRepoJson<BackloggdFile>(
            'src/data/backloggd.json',
            activeBackend,
            activeToken,
          )
          setGames(data)
          setShas((s) => ({ ...s, 'src/data/backloggd.json': sha }))
          setSelectedSimpleIdx(0)
        } else if (sec === 'books') {
          const { data, sha } = await readRepoJson<SimpleMediaFile>(
            'src/data/books.json',
            activeBackend,
            activeToken,
          )
          setBooks(data)
          setShas((s) => ({ ...s, 'src/data/books.json': sha }))
          setSelectedSimpleIdx(0)
        } else if (sec === 'travel') {
          const { data, sha } = await readRepoJson<TravelPlace[]>(
            'src/data/travel.json',
            activeBackend,
            activeToken,
          )
          setTravel(data)
          setShas((s) => ({ ...s, 'src/data/travel.json': sha }))
          if (data.length > 0) setSelectedPlaceId((prev) => prev ?? data[0].id)
        } else if (sec === 'notes') {
          if (activeBackend === 'github') {
            const res = await fetch('/api/notes', { cache: 'no-store' })
            if (res.ok) {
              const payload = (await res.json()) as { notes?: StickyNoteRecord[] }
              if (Array.isArray(payload.notes)) {
                setNotes(payload.notes)
                return
              }
            }
          }
          const { data, sha } = await readRepoJson<StickyNoteRecord[]>(
            'src/data/sticky-notes.json',
            activeBackend,
            activeToken,
          )
          setNotes(data)
          setShas((s) => ({ ...s, 'src/data/sticky-notes.json': sha }))
        }
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Failed to load data')
      } finally {
        setLoading(false)
      }
    },
    [movieView, showToast],
  )

  useEffect(() => {
    if (!authReady) return
    void loadSectionData(section, backend, token)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, section, backend])

  const handleConnectGitHub = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = tokenInput.trim()
    if (!trimmed) return
    setVerifying(true)
    setAuthError(null)
    const result = await verifyGitHubToken(trimmed)
    setVerifying(false)
    if (!result.ok) {
      setAuthError(result.error)
      return
    }
    saveGitHubToken(trimmed)
    setToken(trimmed)
    setTokenInput('')
    setBackend('github')
    setAuthReady(true)
  }

  const handleSignOut = () => {
    saveGitHubToken('')
    setToken('')
    if (localAvailable) {
      setBackend('local')
      setAuthReady(true)
    } else {
      setAuthReady(false)
    }
  }

  const saveFile = async (relPath: string, data: unknown, commitMessage: string) => {
    setSaving(true)
    setStatus(null)
    try {
      const { sha } = await writeRepoJson(
        relPath,
        data,
        commitMessage,
        backend,
        token,
        shas[relPath],
      )
      if (sha) {
        setShas((s) => ({ ...s, [relPath]: sha }))
      }
      showToast(
        'ok',
        backend === 'github' ? 'Committed to GitHub — site will redeploy shortly.' : 'Saved locally.',
      )
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  // ---- MOVIES HELPERS ----
  const activeList = useMemo(
    () => letterboxd?.lists.find((l) => l.id === movieView) ?? null,
    [letterboxd, movieView],
  )

  const filteredEntries = useMemo(() => {
    if (!letterboxd) return []
    const q = movieSearch.trim().toLowerCase()
    if (!q) return letterboxd.entries
    return letterboxd.entries.filter(
      (e) =>
        e.filmTitle.toLowerCase().includes(q) ||
        (e.review ?? '').toLowerCase().includes(q),
    )
  }, [letterboxd, movieSearch])

  const findEntryByTitle = (title: string): LetterboxdEntry | undefined =>
    letterboxd?.entries.find((e) => e.filmTitle.trim().toLowerCase() === title.trim().toLowerCase())

  const upsertMovieEntry = (
    title: string,
    patch: Partial<LetterboxdEntry>,
    fallbackFilm?: LetterboxdListFilm,
  ) => {
    setLetterboxd((prev) => {
      if (!prev) return prev
      const idx = prev.entries.findIndex(
        (e) => e.filmTitle.trim().toLowerCase() === title.trim().toLowerCase(),
      )
      if (idx >= 0) {
        const updated = [...prev.entries]
        updated[idx] = { ...updated[idx], ...patch }
        return { ...prev, entries: updated }
      }
      const created: LetterboxdEntry = {
        id: `custom-${Date.now()}`,
        filmTitle: patch.filmTitle ?? title,
        filmYear: patch.filmYear ?? null,
        watchedDate: patch.watchedDate ?? new Date().toISOString().slice(0, 10),
        rating: patch.rating ?? null,
        liked: patch.liked ?? false,
        review: patch.review ?? null,
        poster: patch.poster ?? fallbackFilm?.poster ?? null,
        link: patch.link ?? fallbackFilm?.link ?? '',
      }
      return { ...prev, entries: [created, ...prev.entries] }
    })
  }

  const updateListFilm = (listId: string, filmIdx: number, patch: Partial<LetterboxdListFilm>) => {
    setLetterboxd((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        lists: prev.lists.map((l) => {
          if (l.id !== listId) return l
          const films = [...l.films]
          films[filmIdx] = { ...films[filmIdx], ...patch }
          return { ...l, films }
        }),
      }
    })
  }

  const moveListFilm = (listId: string, filmIdx: number, delta: number) => {
    setLetterboxd((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        lists: prev.lists.map((l) => {
          if (l.id !== listId) return l
          const nextIdx = filmIdx + delta
          if (nextIdx < 0 || nextIdx >= l.films.length) return l
          const films = [...l.films]
          const [moved] = films.splice(filmIdx, 1)
          films.splice(nextIdx, 0, moved)
          return { ...l, films }
        }),
      }
    })
  }

  const removeListFilm = (listId: string, filmIdx: number) => {
    setLetterboxd((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        lists: prev.lists.map((l) =>
          l.id === listId ? { ...l, films: l.films.filter((_, i) => i !== filmIdx) } : l,
        ),
      }
    })
    setSelectedMovieKey(null)
  }

  const addMovieToCurrentView = () => {
    if (!letterboxd) return
    if (activeList) {
      const newTitle = 'Untitled Movie'
      setLetterboxd({
        ...letterboxd,
        lists: letterboxd.lists.map((l) =>
          l.id === activeList.id
            ? { ...l, films: [{ title: newTitle, link: '', poster: null }, ...l.films] }
            : l,
        ),
      })
      setSelectedMovieKey(`list:${activeList.id}:0`)
    } else {
      const created: LetterboxdEntry = {
        id: `custom-${Date.now()}`,
        filmTitle: 'Untitled Movie',
        filmYear: new Date().getFullYear(),
        watchedDate: new Date().toISOString().slice(0, 10),
        rating: null,
        liked: false,
        review: '',
        poster: null,
        link: '',
      }
      setLetterboxd({ ...letterboxd, entries: [created, ...letterboxd.entries] })
      setSelectedMovieKey(`entry:${created.id}`)
    }
  }

  // ---- SIMPLE MEDIA HELPERS (Shows / Games / Books) ----
  const simpleItems: SimpleMediaItem[] = useMemo(() => {
    if (section === 'shows') return shows?.items ?? []
    if (section === 'games') return games?.lists[0]?.items ?? []
    if (section === 'books') return books?.items ?? []
    return []
  }, [section, shows, games, books])

  const setSimpleItems = (updater: (items: SimpleMediaItem[]) => SimpleMediaItem[]) => {
    if (section === 'shows') {
      setShows((prev) => (prev ? { ...prev, items: updater(prev.items) } : prev))
    } else if (section === 'games') {
      setGames((prev) => {
        if (!prev || prev.lists.length === 0) return prev
        const lists = [...prev.lists]
        lists[0] = { ...lists[0], items: updater(lists[0].items) }
        return { ...prev, lists }
      })
    } else if (section === 'books') {
      setBooks((prev) => (prev ? { ...prev, items: updater(prev.items) } : prev))
    }
  }

  const saveSimpleMedia = () => {
    if (section === 'shows' && shows) {
      void saveFile('src/data/shows.json', shows, 'Update Shows via /admin')
    } else if (section === 'games' && games) {
      void saveFile('src/data/backloggd.json', games, 'Update Video Games via /admin')
    } else if (section === 'books' && books) {
      void saveFile('src/data/books.json', books, 'Update Books via /admin')
    }
  }

  // ---- TRAVEL HELPERS ----
  const selectedPlace = useMemo(
    () => travel?.find((p) => p.id === selectedPlaceId) ?? null,
    [travel, selectedPlaceId],
  )

  const updatePlace = (id: string, patch: Partial<TravelPlace>) => {
    setTravel((prev) => (prev ? prev.map((p) => (p.id === id ? { ...p, ...patch } : p)) : prev))
  }

  const handlePhotoUpload = async (place: TravelPlace, files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploadingPhoto(true)
    setStatus(null)
    try {
      const added: { url: string; caption: string }[] = []
      for (const file of Array.from(files)) {
        const base64 = await compressImageToBase64(file)
        const filename = `${slugify(place.city)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`
        const relPath = `public/travel/${filename}`
        await uploadRepoImage(
          relPath,
          base64,
          `Add travel photo for ${place.city} via /admin`,
          backend,
          token,
        )
        added.push({ url: `/travel/${filename}`, caption: '' })
      }
      const nextTravel = (travel ?? []).map((p) =>
        p.id === place.id ? { ...p, photos: [...(p.photos ?? []), ...added] } : p,
      )
      setTravel(nextTravel)
      await saveFile(
        'src/data/travel.json',
        nextTravel,
        `Add ${added.length} photo(s) to ${place.city} via /admin`,
      )
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Photo upload failed')
    } finally {
      setUploadingPhoto(false)
    }
  }

  // ---- AUTH GATE (GitHub mode on live site) ----
  if (!authReady) {
    return (
      <main className="admin-page">
        <header className="admin-topbar">
          <button type="button" className="admin-back-btn" onClick={onExit}>
            ← Back to site
          </button>
          <span className="admin-brand">Studio</span>
        </header>

        <section className="admin-auth-card">
          <h1 className="admin-auth-title">Sign in to edit your site</h1>
          <p className="admin-auth-desc">
            Changes commit straight to <code>{GITHUB_OWNER}/{GITHUB_REPO}</code> so you can update
            reviews, ratings, and travel photos from anywhere — including your phone.
          </p>

          <ol className="admin-auth-steps">
            <li>
              Open{' '}
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noreferrer"
              >
                GitHub Fine-Grained Tokens ↗
              </a>
            </li>
            <li>
              Select <strong>Only select repositories</strong> → <code>{GITHUB_REPO}</code>
            </li>
            <li>
              Under <strong>Repository permissions</strong>, set <strong>Contents</strong> to{' '}
              <strong>Read and write</strong>, then paste the token below.
            </li>
          </ol>

          <form className="admin-auth-form" onSubmit={(e) => void handleConnectGitHub(e)}>
            <input
              type="password"
              className="admin-input"
              placeholder="github_pat_..."
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              autoComplete="off"
            />
            {authError && <p className="admin-error">{authError}</p>}
            <button
              type="submit"
              className="admin-primary-btn"
              disabled={!tokenInput.trim() || verifying}
            >
              {verifying ? 'Verifying…' : 'Connect GitHub'}
            </button>
          </form>
          <p className="admin-auth-note">
            Stored only in this browser&apos;s localStorage — never sent anywhere except GitHub.
          </p>
        </section>
      </main>
    )
  }

  return (
    <main className="admin-page">
      <header className="admin-topbar">
        <div className="admin-topbar-left">
          <button type="button" className="admin-back-btn" onClick={onExit}>
            ← Site
          </button>
          <span className="admin-brand">Studio</span>
        </div>

        <div className="admin-topbar-right">
          {localAvailable && (
            <button
              type="button"
              className="admin-mode-switch"
              onClick={() => {
                if (backend === 'local') {
                  if (!token) {
                    setBackend('github')
                    setAuthReady(false)
                  } else {
                    setBackend('github')
                  }
                } else {
                  setBackend('local')
                }
              }}
            >
              {backend === 'local' ? 'Local' : 'GitHub'}
            </button>
          )}
          {backend === 'github' && (
            <button type="button" className="admin-text-btn" onClick={handleSignOut}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <nav className="admin-nav" aria-label="Editor sections">
        {(
          [
            ['movies', 'Movies'],
            ['shows', 'Shows'],
            ['games', 'Games'],
            ['books', 'Books'],
            ['travel', 'Travel'],
            ['notes', 'Sticky Notes'],
          ] as [AdminSection, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`admin-nav-tab ${section === id ? 'is-active' : ''}`}
            onClick={() => setSection(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {status && (
        <div className={`admin-toast is-${status.kind}`} role="status">
          {status.text}
        </div>
      )}

      {loading ? (
        <p className="admin-loading">Loading…</p>
      ) : (
        <>
          {/* ==================== MOVIES ==================== */}
          {section === 'movies' && letterboxd && (
            <section className="admin-workspace">
              <div className="admin-toolbar">
                <div className="admin-subtabs">
                  {letterboxd.lists.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className={`admin-subtab ${movieView === l.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setMovieView(l.id)
                        setSelectedMovieKey(null)
                      }}
                    >
                      {l.title} ({l.films.length})
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`admin-subtab ${movieView === 'all-reviews' ? 'is-active' : ''}`}
                    onClick={() => {
                      setMovieView('all-reviews')
                      setSelectedMovieKey(null)
                    }}
                  >
                    From your Letterboxd ({letterboxd.entries.length})
                  </button>
                </div>

                <div className="admin-toolbar-actions">
                  <button type="button" className="admin-secondary-btn" onClick={addMovieToCurrentView}>
                    + Add Movie
                  </button>
                  <button
                    type="button"
                    className="admin-primary-btn"
                    disabled={saving}
                    onClick={() =>
                      void saveFile(
                        'src/data/letterboxd.json',
                        letterboxd,
                        'Update movie reviews & ratings via /admin',
                      )
                    }
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>

              <div className="admin-split">
                <div className="admin-list-col">
                  {movieView === 'all-reviews' && (
                    <input
                      type="search"
                      className="admin-input admin-search"
                      placeholder="Filter movies…"
                      value={movieSearch}
                      onChange={(e) => setMovieSearch(e.target.value)}
                    />
                  )}

                  {activeList ? (
                    <ul className="admin-item-list">
                      {activeList.films.map((film, idx) => {
                        const key = `list:${activeList.id}:${idx}`
                        const entry = findEntryByTitle(film.title)
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              className={`admin-item-row ${selectedMovieKey === key ? 'is-selected' : ''}`}
                              onClick={() => setSelectedMovieKey(key)}
                            >
                              {film.poster && (
                                <img src={film.poster} alt="" className="admin-item-thumb" />
                              )}
                              <div className="admin-item-meta">
                                <span className="admin-item-title">{film.title}</span>
                                <span className="admin-item-sub">
                                  {entry?.rating != null ? `${entry.rating}★` : 'Unrated'}
                                  {entry?.liked ? ' · ♥' : ''}
                                  {entry?.review ? ' · Has review' : ''}
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <ul className="admin-item-list">
                      {filteredEntries.map((entry) => {
                        const key = `entry:${entry.id}`
                        return (
                          <li key={key}>
                            <button
                              type="button"
                              className={`admin-item-row ${selectedMovieKey === key ? 'is-selected' : ''}`}
                              onClick={() => setSelectedMovieKey(key)}
                            >
                              {entry.poster && (
                                <img src={entry.poster} alt="" className="admin-item-thumb" />
                              )}
                              <div className="admin-item-meta">
                                <span className="admin-item-title">
                                  {entry.filmTitle} {entry.filmYear ? `(${entry.filmYear})` : ''}
                                </span>
                                <span className="admin-item-sub">
                                  {entry.rating != null ? `${entry.rating}★` : 'Unrated'}
                                  {entry.liked ? ' · ♥' : ''}
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>

                <div className="admin-editor-col">
                  {(() => {
                    if (!selectedMovieKey) {
                      return (
                        <p className="admin-empty-hint">
                          Select a movie on the left to edit its rating, review, or poster.
                        </p>
                      )
                    }

                    if (selectedMovieKey.startsWith('list:') && activeList) {
                      const idx = Number(selectedMovieKey.split(':')[2])
                      const film = activeList.films[idx]
                      if (!film) return null
                      const entry = findEntryByTitle(film.title)
                      return (
                        <div className="admin-form">
                          <div className="admin-form-head">
                            {film.poster && (
                              <img src={film.poster} alt="" className="admin-editor-poster" />
                            )}
                            <div className="admin-form-head-actions">
                              <button
                                type="button"
                                className="admin-secondary-btn"
                                disabled={idx === 0}
                                onClick={() => {
                                  moveListFilm(activeList.id, idx, -1)
                                  setSelectedMovieKey(`list:${activeList.id}:${idx - 1}`)
                                }}
                              >
                                ↑ Up
                              </button>
                              <button
                                type="button"
                                className="admin-secondary-btn"
                                disabled={idx === activeList.films.length - 1}
                                onClick={() => {
                                  moveListFilm(activeList.id, idx, 1)
                                  setSelectedMovieKey(`list:${activeList.id}:${idx + 1}`)
                                }}
                              >
                                ↓ Down
                              </button>
                              <button
                                type="button"
                                className="admin-danger-btn"
                                onClick={() => removeListFilm(activeList.id, idx)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          <div className="admin-field">
                            <span>Quick Fill</span>
                            <MediaAutoSearch
                              kind="movies"
                              onSelect={(res) => {
                                const oldTitle = film.title
                                updateListFilm(activeList.id, idx, {
                                  title: res.title,
                                  poster: res.poster,
                                })
                                upsertMovieEntry(
                                  oldTitle,
                                  {
                                    filmTitle: res.title,
                                    filmYear: res.year,
                                    poster: res.poster,
                                  },
                                  { ...film, title: res.title, poster: res.poster },
                                )
                              }}
                            />
                          </div>

                          <label className="admin-field">
                            <span>Title</span>
                            <input
                              type="text"
                              className="admin-input"
                              value={film.title}
                              onChange={(e) => {
                                const oldTitle = film.title
                                const nextTitle = e.target.value
                                updateListFilm(activeList.id, idx, { title: nextTitle })
                                if (entry) {
                                  upsertMovieEntry(oldTitle, { filmTitle: nextTitle }, film)
                                }
                              }}
                            />
                          </label>

                          <div className="admin-row-2">
                            <label className="admin-field">
                              <span>Year</span>
                              <input
                                type="number"
                                className="admin-input"
                                value={entry?.filmYear ?? ''}
                                onChange={(e) =>
                                  upsertMovieEntry(
                                    film.title,
                                    { filmYear: e.target.value ? Number(e.target.value) : null },
                                    film,
                                  )
                                }
                              />
                            </label>
                            <label className="admin-field">
                              <span>Watched Date</span>
                              <input
                                type="date"
                                className="admin-input"
                                value={entry?.watchedDate ?? ''}
                                onChange={(e) =>
                                  upsertMovieEntry(
                                    film.title,
                                    { watchedDate: e.target.value || null },
                                    film,
                                  )
                                }
                              />
                            </label>
                          </div>

                          <div className="admin-field">
                            <span>Rating</span>
                            <RatingPicker
                              value={entry?.rating ?? null}
                              onChange={(r) => upsertMovieEntry(film.title, { rating: r }, film)}
                            />
                          </div>

                          <label className="admin-checkbox">
                            <input
                              type="checkbox"
                              checked={Boolean(entry?.liked)}
                              onChange={(e) =>
                                upsertMovieEntry(film.title, { liked: e.target.checked }, film)
                              }
                            />
                            <span>Liked (♥)</span>
                          </label>

                          <label className="admin-field">
                            <span>Review</span>
                            <textarea
                              className="admin-textarea"
                              rows={4}
                              placeholder="Write your thoughts…"
                              value={entry?.review ?? ''}
                              onChange={(e) =>
                                upsertMovieEntry(
                                  film.title,
                                  { review: e.target.value || null },
                                  film,
                                )
                              }
                            />
                          </label>

                          <label className="admin-field">
                            <span>Poster URL</span>
                            <input
                              type="url"
                              className="admin-input"
                              value={film.poster ?? ''}
                              onChange={(e) => {
                                const poster = e.target.value || null
                                updateListFilm(activeList.id, idx, { poster })
                                if (entry) upsertMovieEntry(film.title, { poster }, film)
                              }}
                            />
                          </label>

                          <label className="admin-field">
                            <span>Letterboxd Link</span>
                            <input
                              type="url"
                              className="admin-input"
                              value={film.link}
                              onChange={(e) => {
                                updateListFilm(activeList.id, idx, { link: e.target.value })
                                if (entry) upsertMovieEntry(film.title, { link: e.target.value }, film)
                              }}
                            />
                          </label>
                        </div>
                      )
                    }

                    const entryId = selectedMovieKey.replace(/^entry:/, '')
                    const entry = letterboxd.entries.find((e) => e.id === entryId)
                    if (!entry) return null

                    const patchEntry = (patch: Partial<LetterboxdEntry>) => {
                      setLetterboxd((prev) =>
                        prev
                          ? {
                              ...prev,
                              entries: prev.entries.map((e) =>
                                e.id === entry.id ? { ...e, ...patch } : e,
                              ),
                            }
                          : prev,
                      )
                    }

                    return (
                      <div className="admin-form">
                        <div className="admin-form-head">
                          {entry.poster && (
                            <img src={entry.poster} alt="" className="admin-editor-poster" />
                          )}
                          <button
                            type="button"
                            className="admin-danger-btn"
                            onClick={() => {
                              setLetterboxd((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      entries: prev.entries.filter((e) => e.id !== entry.id),
                                    }
                                  : prev,
                              )
                              setSelectedMovieKey(null)
                            }}
                          >
                            Delete Review
                          </button>
                        </div>

                        <div className="admin-field">
                          <span>Quick Fill</span>
                          <MediaAutoSearch
                            kind="movies"
                            onSelect={(res) =>
                              patchEntry({
                                filmTitle: res.title,
                                filmYear: res.year,
                                poster: res.poster,
                              })
                            }
                          />
                        </div>

                        <label className="admin-field">
                          <span>Title</span>
                          <input
                            type="text"
                            className="admin-input"
                            value={entry.filmTitle}
                            onChange={(e) => patchEntry({ filmTitle: e.target.value })}
                          />
                        </label>

                        <div className="admin-row-2">
                          <label className="admin-field">
                            <span>Year</span>
                            <input
                              type="number"
                              className="admin-input"
                              value={entry.filmYear ?? ''}
                              onChange={(e) =>
                                patchEntry({ filmYear: e.target.value ? Number(e.target.value) : null })
                              }
                            />
                          </label>
                          <label className="admin-field">
                            <span>Watched Date</span>
                            <input
                              type="date"
                              className="admin-input"
                              value={entry.watchedDate ?? ''}
                              onChange={(e) => patchEntry({ watchedDate: e.target.value || null })}
                            />
                          </label>
                        </div>

                        <div className="admin-field">
                          <span>Rating</span>
                          <RatingPicker
                            value={entry.rating}
                            onChange={(r) => patchEntry({ rating: r })}
                          />
                        </div>

                        <label className="admin-checkbox">
                          <input
                            type="checkbox"
                            checked={entry.liked}
                            onChange={(e) => patchEntry({ liked: e.target.checked })}
                          />
                          <span>Liked (♥)</span>
                        </label>

                        <label className="admin-field">
                          <span>Review</span>
                          <textarea
                            className="admin-textarea"
                            rows={5}
                            value={entry.review ?? ''}
                            onChange={(e) => patchEntry({ review: e.target.value || null })}
                          />
                        </label>

                        <label className="admin-field">
                          <span>Poster URL</span>
                          <input
                            type="url"
                            className="admin-input"
                            value={entry.poster ?? ''}
                            onChange={(e) => patchEntry({ poster: e.target.value || null })}
                          />
                        </label>
                      </div>
                    )
                  })()}
                </div>
              </div>
            </section>
          )}

          {/* ==================== SHOWS / GAMES / BOOKS ==================== */}
          {(section === 'shows' || section === 'games' || section === 'books') && (
            <section className="admin-workspace">
              <div className="admin-toolbar">
                <span className="admin-toolbar-title">
                  {section === 'shows'
                    ? 'Shows'
                    : section === 'games'
                      ? 'Video Games'
                      : 'Books'}{' '}
                  ({simpleItems.length})
                </span>
                <div className="admin-toolbar-actions">
                  <button
                    type="button"
                    className="admin-secondary-btn"
                    onClick={() => {
                      const nextItem: SimpleMediaItem = {
                        title: 'Untitled',
                        ...(section === 'books' ? { subtitle: '' } : {}),
                        year: new Date().getFullYear(),
                        link: '',
                        poster: null,
                        rating: null,
                        review: null,
                      }
                      setSimpleItems((items) => [nextItem, ...items])
                      setSelectedSimpleIdx(0)
                    }}
                  >
                    + Add Item
                  </button>
                  <button
                    type="button"
                    className="admin-primary-btn"
                    disabled={saving}
                    onClick={saveSimpleMedia}
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>

              <div className="admin-split">
                <div className="admin-list-col">
                  <ul className="admin-item-list">
                    {simpleItems.map((item, idx) => (
                      <li key={`${item.title}-${idx}`}>
                        <button
                          type="button"
                          className={`admin-item-row ${selectedSimpleIdx === idx ? 'is-selected' : ''}`}
                          onClick={() => setSelectedSimpleIdx(idx)}
                        >
                          {item.poster && (
                            <img src={item.poster} alt="" className="admin-item-thumb" />
                          )}
                          <div className="admin-item-meta">
                            <span className="admin-item-title">{item.title}</span>
                            <span className="admin-item-sub">
                              {item.rating != null ? `${item.rating}★` : 'Unrated'}
                              {item.year ? ` · ${item.year}` : ''}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="admin-editor-col">
                  {simpleItems[selectedSimpleIdx] ? (
                    (() => {
                      const item = simpleItems[selectedSimpleIdx]
                      const patchItem = (patch: Partial<SimpleMediaItem>) => {
                        setSimpleItems((items) =>
                          items.map((it, i) => (i === selectedSimpleIdx ? { ...it, ...patch } : it)),
                        )
                      }
                      return (
                        <div className="admin-form">
                          <div className="admin-form-head">
                            {item.poster && (
                              <img src={item.poster} alt="" className="admin-editor-poster" />
                            )}
                            <div className="admin-form-head-actions">
                              <button
                                type="button"
                                className="admin-secondary-btn"
                                disabled={selectedSimpleIdx === 0}
                                onClick={() => {
                                  const idx = selectedSimpleIdx
                                  setSimpleItems((items) => {
                                    const copy = [...items]
                                    const [m] = copy.splice(idx, 1)
                                    copy.splice(idx - 1, 0, m)
                                    return copy
                                  })
                                  setSelectedSimpleIdx(idx - 1)
                                }}
                              >
                                ↑ Up
                              </button>
                              <button
                                type="button"
                                className="admin-secondary-btn"
                                disabled={selectedSimpleIdx === simpleItems.length - 1}
                                onClick={() => {
                                  const idx = selectedSimpleIdx
                                  setSimpleItems((items) => {
                                    const copy = [...items]
                                    const [m] = copy.splice(idx, 1)
                                    copy.splice(idx + 1, 0, m)
                                    return copy
                                  })
                                  setSelectedSimpleIdx(idx + 1)
                                }}
                              >
                                ↓ Down
                              </button>
                              <button
                                type="button"
                                className="admin-danger-btn"
                                onClick={() => {
                                  setSimpleItems((items) =>
                                    items.filter((_, i) => i !== selectedSimpleIdx),
                                  )
                                  setSelectedSimpleIdx(Math.max(0, selectedSimpleIdx - 1))
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          <div className="admin-field">
                            <span>Quick Fill</span>
                            <MediaAutoSearch
                              kind={section}
                              onSelect={(res) =>
                                patchItem({
                                  title: res.title,
                                  year: res.year ?? item.year,
                                  poster: res.poster ?? item.poster,
                                  ...(section === 'books' && res.subtitle
                                    ? { subtitle: res.subtitle }
                                    : {}),
                                  ...(res.link ? { link: res.link } : {}),
                                })
                              }
                            />
                          </div>

                          <label className="admin-field">
                            <span>Title</span>
                            <input
                              type="text"
                              className="admin-input"
                              value={item.title}
                              onChange={(e) => patchItem({ title: e.target.value })}
                            />
                          </label>

                          {section === 'books' && (
                            <label className="admin-field">
                              <span>Author</span>
                              <input
                                type="text"
                                className="admin-input"
                                value={item.subtitle ?? ''}
                                onChange={(e) => patchItem({ subtitle: e.target.value })}
                              />
                            </label>
                          )}

                          <label className="admin-field">
                            <span>Year</span>
                            <input
                              type="number"
                              className="admin-input"
                              value={item.year ?? ''}
                              onChange={(e) =>
                                patchItem({ year: e.target.value ? Number(e.target.value) : null })
                              }
                            />
                          </label>

                          <div className="admin-field">
                            <span>Rating</span>
                            <RatingPicker
                              value={item.rating}
                              onChange={(r) => patchItem({ rating: r })}
                            />
                          </div>

                          <label className="admin-field">
                            <span>Review</span>
                            <textarea
                              className="admin-textarea"
                              rows={4}
                              placeholder="Write your thoughts…"
                              value={item.review ?? ''}
                              onChange={(e) => patchItem({ review: e.target.value || null })}
                            />
                          </label>

                          <label className="admin-field">
                            <span>Cover / Poster URL</span>
                            <input
                              type="url"
                              className="admin-input"
                              value={item.poster ?? ''}
                              onChange={(e) => patchItem({ poster: e.target.value || null })}
                            />
                          </label>
                        </div>
                      )
                    })()
                  ) : (
                    <p className="admin-empty-hint">Select an item or click + Add Item.</p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ==================== TRAVEL ==================== */}
          {section === 'travel' && travel && (
            <section className="admin-workspace">
              <div className="admin-toolbar">
                <span className="admin-toolbar-title">Travel Pins ({travel.length})</span>
                <div className="admin-toolbar-actions">
                  <button
                    type="button"
                    className="admin-secondary-btn"
                    onClick={() => {
                      const id = `place-${Date.now()}`
                      const created: TravelPlace = {
                        id,
                        city: 'New Place',
                        country: '',
                        isoNumeric: '',
                        coords: [0, 20],
                        note: '',
                        photos: [],
                      }
                      setTravel([...travel, created])
                      setSelectedPlaceId(id)
                      setEditingLocationId(id)
                    }}
                  >
                    + Add Place
                  </button>
                  <button
                    type="button"
                    className="admin-primary-btn"
                    disabled={saving}
                    onClick={() =>
                      void saveFile('src/data/travel.json', travel, 'Update Travel pins via /admin')
                    }
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </div>

              <div className="admin-split">
                <div className="admin-list-col">
                  <ul className="admin-item-list">
                    {travel.map((place) => (
                      <li key={place.id}>
                        <button
                          type="button"
                          className={`admin-item-row ${selectedPlaceId === place.id ? 'is-selected' : ''}`}
                          onClick={() => setSelectedPlaceId(place.id)}
                        >
                          <div className="admin-item-meta">
                            <span className="admin-item-title">{place.city}</span>
                            <span className="admin-item-sub">
                              {place.country}
                              {place.photos && place.photos.length > 0
                                ? ` · ${place.photos.length} photo${place.photos.length === 1 ? '' : 's'}`
                                : ''}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="admin-editor-col">
                  {selectedPlace ? (
                    <div className="admin-form">
                      {editingLocationId === selectedPlace.id ? (
                        <div className="admin-field">
                          <div className="admin-field-header">
                            <span>Pick on Map or Search</span>
                            {selectedPlace.city !== 'New Place' && (
                              <button
                                type="button"
                                className="admin-text-btn"
                                onClick={() => setEditingLocationId(null)}
                              >
                                Done
                              </button>
                            )}
                          </div>
                          <AdminMapPicker
                            coords={selectedPlace.coords}
                            isoNumeric={selectedPlace.isoNumeric}
                            selectedName={selectedPlace.city}
                            onPick={(picked) => {
                              const patch: Partial<TravelPlace> = {
                                coords: picked.coords,
                              }
                              if (picked.isoNumeric) patch.isoNumeric = picked.isoNumeric
                              if (picked.country) patch.country = picked.country
                              if (picked.city) {
                                patch.city = picked.city
                              } else if (
                                picked.country &&
                                (!selectedPlace.city || selectedPlace.city === 'New Place')
                              ) {
                                patch.city = picked.country
                              }
                              updatePlace(selectedPlace.id, patch)
                            }}
                          />
                        </div>
                      ) : (
                        <div className="admin-location-summary">
                          <div>
                            <div className="admin-location-name">{selectedPlace.city}</div>
                            <div className="admin-location-sub">
                              {selectedPlace.country} · {selectedPlace.coords[1].toFixed(2)}°,{' '}
                              {selectedPlace.coords[0].toFixed(2)}°
                            </div>
                          </div>
                          <button
                            type="button"
                            className="admin-secondary-btn"
                            onClick={() => setEditingLocationId(selectedPlace.id)}
                          >
                            Change location
                          </button>
                        </div>
                      )}

                      <div className="admin-row-2">
                        <label className="admin-field">
                          <span>City / Name</span>
                          <input
                            type="text"
                            className="admin-input"
                            value={selectedPlace.city}
                            onChange={(e) => updatePlace(selectedPlace.id, { city: e.target.value })}
                          />
                        </label>
                        <label className="admin-field">
                          <span>Country</span>
                          <input
                            type="text"
                            className="admin-input"
                            value={selectedPlace.country}
                            onChange={(e) =>
                              updatePlace(selectedPlace.id, { country: e.target.value })
                            }
                          />
                        </label>
                      </div>

                      <label className="admin-field">
                        <span>Year / Date (optional)</span>
                        <input
                          type="text"
                          className="admin-input"
                          placeholder="e.g. 2026"
                          value={selectedPlace.date ?? ''}
                          onChange={(e) =>
                            updatePlace(selectedPlace.id, {
                              date: e.target.value || undefined,
                            })
                          }
                        />
                      </label>

                      <label className="admin-field">
                        <span>Note</span>
                        <textarea
                          className="admin-textarea"
                          rows={3}
                          placeholder="What stood out about this trip…"
                          value={selectedPlace.note ?? ''}
                          onChange={(e) => updatePlace(selectedPlace.id, { note: e.target.value })}
                        />
                      </label>

                      <div className="admin-field">
                        <span>Photos</span>
                        <label className="admin-upload-btn">
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={uploadingPhoto}
                            onChange={(e) => {
                              void handlePhotoUpload(selectedPlace, e.target.files)
                              e.target.value = ''
                            }}
                          />
                          {uploadingPhoto ? 'Uploading…' : '+ Upload Photos'}
                        </label>

                        {(selectedPlace.photos ?? []).length > 0 && (
                          <div className="admin-photos-grid">
                            {(selectedPlace.photos ?? []).map((photo, idx) => (
                              <div key={`${photo.url}-${idx}`} className="admin-photo-item">
                                <img src={photo.url} alt="" />
                                <input
                                  type="text"
                                  className="admin-input admin-photo-caption-input"
                                  placeholder="Caption (optional)"
                                  value={photo.caption ?? ''}
                                  onChange={(e) => {
                                    const nextPhotos = [...(selectedPlace.photos ?? [])]
                                    nextPhotos[idx] = { ...nextPhotos[idx], caption: e.target.value }
                                    updatePlace(selectedPlace.id, { photos: nextPhotos })
                                  }}
                                />
                                <button
                                  type="button"
                                  className="admin-text-btn"
                                  onClick={() => {
                                    const nextPhotos = (selectedPlace.photos ?? []).filter(
                                      (_, i) => i !== idx,
                                    )
                                    updatePlace(selectedPlace.id, { photos: nextPhotos })
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="admin-form-footer">
                        <button
                          type="button"
                          className="admin-danger-btn"
                          onClick={() => {
                            const next = travel.filter((p) => p.id !== selectedPlace.id)
                            setTravel(next)
                            setSelectedPlaceId(next[0]?.id ?? null)
                          }}
                        >
                          Delete Place
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="admin-empty-hint">Select a place to edit its note or photos.</p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ==================== STICKY NOTES ==================== */}
          {section === 'notes' && notes && (
            <section className="admin-workspace">
              <div className="admin-toolbar">
                <span className="admin-toolbar-title">Sticky Notes ({notes.length})</span>
                <button
                  type="button"
                  className="admin-primary-btn"
                  disabled={saving}
                  onClick={async () => {
                    if (backend === 'github') {
                      setSaving(true)
                      setStatus(null)
                      try {
                        const res = await fetch('/api/notes', {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token.trim()}`,
                          },
                          body: JSON.stringify({ notes }),
                        })
                        if (!res.ok) throw new Error(`Failed to update live Redis (${res.status})`)
                        await writeRepoJson(
                          'src/data/sticky-notes.json',
                          notes,
                          'Moderate sticky notes via /admin',
                          backend,
                          token,
                          shas['src/data/sticky-notes.json'],
                        )
                        showToast('ok', 'Updated live sticky notes immediately!')
                      } catch (err) {
                        showToast('err', err instanceof Error ? err.message : 'Save failed')
                      } finally {
                        setSaving(false)
                      }
                    } else {
                      void saveFile(
                        'src/data/sticky-notes.json',
                        notes,
                        'Moderate sticky notes via /admin',
                      )
                    }
                  }}
                >
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>

              {notes.length === 0 ? (
                <p className="admin-empty-hint">No sticky notes on the wall.</p>
              ) : (
                <div className="admin-notes-grid">
                  {notes.map((note) => (
                    <div key={note.id} className="admin-note-card">
                      <div className={`admin-note-preview sticky-color--${note.color}`}>
                        {note.strokes && note.strokes.length > 0 && (
                          <svg viewBox="0 0 200 140" className="sticky-note-drawing">
                            {note.strokes.map((s, idx) => (
                              <path
                                key={idx}
                                d={strokeToPath(s.points)}
                                stroke={s.color}
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                              />
                            ))}
                          </svg>
                        )}
                        {note.text && <p className="sticky-note-text">{note.text}</p>}
                        {note.author && <span className="sticky-note-author">– {note.author}</span>}
                      </div>
                      <input
                        type="text"
                        className="admin-input admin-photo-caption-input"
                        placeholder="Owner / author (optional)"
                        maxLength={24}
                        value={note.author}
                        onChange={(e) =>
                          setNotes(
                            notes.map((n) =>
                              n.id === note.id ? { ...n, author: e.target.value } : n,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        className="admin-danger-btn"
                        onClick={() => setNotes(notes.filter((n) => n.id !== note.id))}
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </main>
  )
}
