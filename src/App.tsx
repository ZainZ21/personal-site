import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import './App.css'
import letterboxdData from './data/letterboxd.json'
import backloggdData from './data/backloggd.json'
import topArtistsData from './data/top-artists.json'
import playlistsData from './data/playlists.json'
import booksData from './data/books.json'
import showsData from './data/shows.json'
import initialStickyNotes from './data/sticky-notes.json'
import { TravelMap } from './TravelMap'

const AdminStudio = lazy(() => import('./AdminStudio'))

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.location.pathname.replace(/\/+$/, '') === '/admin' ||
    window.location.hash === '#admin'
  )
}

type TabId = 'about' | 'media' | 'travel'
type MediaCategory = 'movies' | 'shows' | 'games' | 'music' | 'books'

type PlaylistTrack = {
  title: string
  artist: string
  cover?: string | null
  link: string
  previewUrl?: string | null
}

const previewCache = new Map<string, string | null>()

async function resolvePreviewUrl(
  title: string,
  artist: string,
  knownUrl?: string | null,
): Promise<string | null> {
  if (knownUrl) return knownUrl
  const cacheKey = `${title}::${artist}`.toLowerCase()
  if (previewCache.has(cacheKey)) return previewCache.get(cacheKey) ?? null

  try {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
    const term = encodeURIComponent(`${title} ${artist.split(',')[0] ?? ''}`.trim())
    const res = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=8&term=${term}`)
    if (!res.ok) return null
    const data = (await res.json()) as {
      results?: { trackName?: string; previewUrl?: string }[]
    }
    const target = norm(title)
    const hit =
      (data.results ?? []).find((r) => r.previewUrl && norm(r.trackName ?? '').includes(target)) ??
      (data.results ?? []).find((r) => r.previewUrl)
    const url = hit?.previewUrl ?? null
    previewCache.set(cacheKey, url)
    return url
  } catch {
    return null
  }
}

function useAudioPreview() {
  const [playingKey, setPlayingKey] = useState<string | null>(null)
  const [loadingKey, setLoadingKey] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const stop = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    setPlayingKey(null)
    setLoadingKey(null)
    setProgress(0)
  }, [])

  const toggle = async (
    key: string,
    title: string,
    artist: string,
    knownUrl?: string | null,
    fallbackLink?: string,
  ) => {
    let audio = audioRef.current
    if (!audio) {
      audio = new Audio()
      audio.volume = 0.7
      audio.addEventListener('timeupdate', () => {
        if (audio && audio.duration > 0) {
          setProgress(audio.currentTime / audio.duration)
        }
      })
      audio.addEventListener('ended', () => {
        setPlayingKey(null)
        setProgress(0)
      })
      audioRef.current = audio
    }

    if (playingKey === key && !audio.paused) {
      stop()
      return
    }

    setLoadingKey(key)
    const url = await resolvePreviewUrl(title, artist, knownUrl)
    setLoadingKey(null)

    if (!url) {
      if (fallbackLink) window.open(fallbackLink, '_blank', 'noopener,noreferrer')
      return
    }

    audio.src = url
    setProgress(0)
    setPlayingKey(key)
    void audio.play().catch(() => {
      setPlayingKey(null)
      setProgress(0)
    })
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
      }
    }
  }, [])

  return { playingKey, loadingKey, progress, toggle, stop }
}

type SelectedFilm = {
  title: string
  subtitle?: string | null
  link: string
  poster?: string
  year?: number | null
  rating?: number | null
  liked?: boolean
  watchedDate?: string | null
  review?: string | null
  tracks?: PlaylistTrack[]
  caretX?: number
}

// Optional custom reviews keyed by Letterboxd film slug (overrides Letterboxd RSS review)
const CUSTOM_REVIEWS: Record<string, string> = {}

const CAROUSEL_STEPS = 3
const CAROUSEL_INTERVAL_MS = 4000

function getFilmSlug(url: string) {
  const match = url.match(/\/film\/([^/]+)\//)
  return match ? match[1] : null
}

function formatStars(rating: number | null | undefined) {
  if (rating === null || rating === undefined) return null
  const full = Math.floor(rating)
  const half = rating % 1 >= 0.5 ? '½' : ''
  return `${'★'.repeat(full)}${half}`
}

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

type MediaListItem = {
  title: string
  subtitle?: string | null
  link: string
  poster?: string | null
  year?: number | null
  rating?: number | null
  liked?: boolean
  watchedDate?: string | null
  review?: string | null
  tracks?: PlaylistTrack[]
}

type MediaList = {
  id: string
  title: string
  link: string
  items: MediaListItem[]
}

type LetterboxdList = (typeof letterboxdData.lists)[number]
type LetterboxdEntry = (typeof letterboxdData.entries)[number]

function toMovieMediaList(
  list: LetterboxdList,
  entryBySlug: Map<string, LetterboxdEntry>,
): MediaList {
  return {
    id: list.id,
    title: list.title,
    link: list.link,
    items: list.films.map((film) => {
      const slug = getFilmSlug(film.link)
      const matchedEntry = slug ? entryBySlug.get(slug) : undefined
      const poster =
        ('poster' in film && typeof film.poster === 'string' ? film.poster : undefined) ??
        matchedEntry?.poster ??
        undefined
      const review = (slug && CUSTOM_REVIEWS[slug]) || matchedEntry?.review || null
      return {
        title: film.title,
        link: matchedEntry?.link ?? film.link,
        poster,
        year: matchedEntry?.filmYear,
        rating: matchedEntry?.rating,
        liked: matchedEntry?.liked,
        watchedDate: matchedEntry?.watchedDate,
        review,
      }
    }),
  }
}

function useBodyScrollLock(locked: boolean, maxWidth = 600) {
  useEffect(() => {
    if (!locked || window.innerWidth > maxWidth) return
    const scrollY = window.scrollY
    const html = document.documentElement
    const body = document.body
    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow
    const prevBodyPosition = body.style.position
    const prevBodyTop = body.style.top
    const prevBodyLeft = body.style.left
    const prevBodyRight = body.style.right

    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'

    return () => {
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
      body.style.position = prevBodyPosition
      body.style.top = prevBodyTop
      body.style.left = prevBodyLeft
      body.style.right = prevBodyRight
      window.scrollTo(0, scrollY)
    }
  }, [locked, maxWidth])
}

function useSwipeToClose(onClose: () => void) {
  const [dragY, setDragY] = useState(0)
  const [sheetEl, setSheetEl] = useState<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const startYRef = useRef<number | null>(null)
  const startTimeRef = useRef(0)
  const dragYRef = useRef(0)
  const draggingRef = useRef(false)
  const mouseDraggingRef = useRef(false)

  useEffect(() => {
    const el = sheetEl
    if (!el) return

    let touchStartY: number | null = null
    let touchStartTime = 0
    let isSwiping = false
    let innerScroller: HTMLElement | null = null

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 600 || e.touches.length !== 1) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input, textarea, .sticky-mobile-board, .sticky-draw-area, .sticky-note')) return
      innerScroller = target?.closest('.playlist-tracks-scroll') ?? null
      touchStartY = e.touches[0].clientY
      touchStartTime = Date.now()
      isSwiping = false
      dragYRef.current = 0
    }

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null || e.touches.length !== 1) return
      const dy = e.touches[0].clientY - touchStartY
      const atTop = el.scrollTop <= 0 && (!innerScroller || innerScroller.scrollTop <= 0)

      if (!isSwiping) {
        if (dy > 6 && atTop) {
          isSwiping = true
        } else if (dy < -6) {
          touchStartY = null
          return
        } else {
          return
        }
      }

      if (isSwiping) {
        e.preventDefault()
        const clamped = Math.max(0, dy)
        dragYRef.current = clamped
        setDragY(clamped)
      }
    }

    const onTouchEnd = () => {
      if (isSwiping) {
        const elapsed = Math.max(1, Date.now() - touchStartTime)
        const velocity = dragYRef.current / elapsed
        const shouldClose = dragYRef.current > 75 || (dragYRef.current > 28 && velocity > 0.45)
        dragYRef.current = 0
        setDragY(0)
        if (shouldClose) onCloseRef.current()
      }
      touchStartY = null
      isSwiping = false
      innerScroller = null
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [sheetEl])

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || window.innerWidth > 600) return
    const target = e.target as HTMLElement
    if (target.closest('button, a, input, textarea, .playlist-tracks-scroll')) return
    if (e.currentTarget.scrollTop > 0) return
    startYRef.current = e.clientY
    startTimeRef.current = Date.now()
    dragYRef.current = 0
    draggingRef.current = true
    mouseDraggingRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!mouseDraggingRef.current || !draggingRef.current || startYRef.current === null) return
    const dy = Math.max(0, e.clientY - startYRef.current)
    dragYRef.current = dy
    setDragY(dy)
  }

  const onPointerUp = () => {
    if (!mouseDraggingRef.current || !draggingRef.current) return
    draggingRef.current = false
    mouseDraggingRef.current = false
    startYRef.current = null
    const elapsed = Math.max(1, Date.now() - startTimeRef.current)
    const velocity = dragYRef.current / elapsed
    const shouldClose = dragYRef.current > 75 || (dragYRef.current > 28 && velocity > 0.45)
    dragYRef.current = 0
    setDragY(0)
    if (shouldClose) onCloseRef.current()
  }

  return {
    dragY,
    ref: setSheetEl,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
  }
}

function MediaListBlock({
  list,
  sourceLabel,
  active,
  square = false,
}: {
  list: MediaList
  sourceLabel?: string
  active: boolean
  square?: boolean
}) {
  const [carouselStep, setCarouselStep] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(false)
  const [canScroll, setCanScroll] = useState(list.items.length > 4)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(list.items.length > 4)
  const [selectedFilm, setSelectedFilm] = useState<SelectedFilm | null>(null)
  const [displayedFilm, setDisplayedFilm] = useState<SelectedFilm | null>(null)
  const preview = useAudioPreview()
  const closeFilm = useCallback(() => setSelectedFilm(null), [])
  const sheetSwipe = useSwipeToClose(closeFilm)
  useBodyScrollLock(Boolean(selectedFilm), 600)
  const carouselRef = useRef<HTMLDivElement>(null)
  const listBlockRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const skipNextStepScrollRef = useRef(false)
  const programmaticScrollUntilRef = useRef(0)

  useEffect(() => {
    const el = carouselRef.current
    if (!el) return
    const checkScrollable = () => {
      const maxScroll = el.scrollWidth - el.clientWidth
      setCanScroll(maxScroll > 2)
      setCanScrollLeft(el.scrollLeft > 2)
      setCanScrollRight(el.scrollLeft < maxScroll - 2)
    }
    checkScrollable()
    const observer = new ResizeObserver(checkScrollable)
    observer.observe(el)
    return () => observer.disconnect()
  }, [list.items.length])

  const isCarousel = canScroll

  const { stop: stopPreview } = preview

  useEffect(() => {
    if (selectedFilm) {
      setDisplayedFilm(selectedFilm)
      return
    }
    stopPreview()
    const timeout = window.setTimeout(() => setDisplayedFilm(null), 280)
    return () => window.clearTimeout(timeout)
  }, [selectedFilm, stopPreview])

  useEffect(() => {
    if (!active || !isCarousel || carouselPaused || selectedFilm) return
    const timer = window.setInterval(() => {
      setCarouselStep((prev) => (prev + 1) % CAROUSEL_STEPS)
    }, CAROUSEL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [active, isCarousel, carouselPaused, selectedFilm])

  useEffect(() => {
    if (!selectedFilm) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedFilm(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedFilm])

  useEffect(() => {
    if (!active || !isCarousel) return
    if (skipNextStepScrollRef.current) {
      skipNextStepScrollRef.current = false
      return
    }
    const el = carouselRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    const target = CAROUSEL_STEPS > 1 ? (maxScroll * carouselStep) / (CAROUSEL_STEPS - 1) : 0
    programmaticScrollUntilRef.current = Date.now() + 500
    el.scrollTo({ left: target, behavior: 'smooth' })
  }, [active, isCarousel, carouselStep])

  useEffect(() => {
    if (!active || !isCarousel) return
    const el = carouselRef.current
    if (!el) return

    const onScroll = () => {
      const maxScroll = el.scrollWidth - el.clientWidth
      if (maxScroll <= 2) return
      setCanScrollLeft(el.scrollLeft > 2)
      setCanScrollRight(el.scrollLeft < maxScroll - 2)

      if (Date.now() < programmaticScrollUntilRef.current) return
      const nearestStep =
        CAROUSEL_STEPS > 1
          ? Math.max(
              0,
              Math.min(
                CAROUSEL_STEPS - 1,
                Math.round((el.scrollLeft / maxScroll) * (CAROUSEL_STEPS - 1)),
              ),
            )
          : 0
      setCarouselStep((prev) => {
        if (prev === nearestStep) return prev
        skipNextStepScrollRef.current = true
        return nearestStep
      })
    }

    const onUserScrollIntent = () => {
      programmaticScrollUntilRef.current = 0
    }

    el.addEventListener('wheel', onUserScrollIntent, { passive: true })
    el.addEventListener('touchstart', onUserScrollIntent, { passive: true })
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('wheel', onUserScrollIntent)
      el.removeEventListener('touchstart', onUserScrollIntent)
      el.removeEventListener('scroll', onScroll)
    }
  }, [active, isCarousel])

  const selectedTitle = selectedFilm?.title ?? null

  useEffect(() => {
    if (!selectedTitle) return
    const carousel = carouselRef.current
    if (!carousel) return

    const updateCaret = () => {
      const card = cardRefs.current.get(selectedTitle)
      const container = listBlockRef.current
      if (!card || !container) return
      const cardRect = card.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()
      const rawX = cardRect.left + cardRect.width / 2 - containerRect.left
      const nextCaretX = Math.max(28, Math.min(containerRect.width - 28, rawX))
      setSelectedFilm((prev) =>
        prev && prev.title === selectedTitle && Math.abs((prev.caretX ?? 0) - nextCaretX) > 0.5
          ? { ...prev, caretX: nextCaretX }
          : prev,
      )
    }

    carousel.addEventListener('scroll', updateCaret, { passive: true })
    window.addEventListener('resize', updateCaret)
    return () => {
      carousel.removeEventListener('scroll', updateCaret)
      window.removeEventListener('resize', updateCaret)
    }
  }, [selectedTitle])

  const reviewTitleId = `film-review-title-${list.id}`

  return (
    <div
      ref={listBlockRef}
      className="lb-list-block"
      onMouseEnter={() => setCarouselPaused(true)}
      onMouseLeave={() => setCarouselPaused(false)}
    >
      <div className="lb-list-header-row">
        {list.link ? (
          <a href={list.link} target="_blank" rel="noreferrer" className="lb-list-title">
            {list.title} ↗
          </a>
        ) : (
          <h3 className="lb-list-title">{list.title}</h3>
        )}
        {!selectedFilm && (
          <span className="mobile-tap-hint" aria-hidden="true">
            {list.items.some((i) => i.tracks && i.tracks.length > 0)
              ? 'Tap for songs'
              : 'Tap for details'}
          </span>
        )}
      </div>
      <div className="lb-carousel" ref={carouselRef}>
        {list.items.map((film) => {
          const poster = film.poster ?? undefined
          const review = film.review ?? null

          return (
            <button
              key={film.link}
              ref={(el) => {
                if (el) {
                  cardRefs.current.set(film.title, el)
                } else {
                  cardRefs.current.delete(film.title)
                }
              }}
              type="button"
              className={`lb-carousel-card ${selectedFilm?.title === film.title ? 'is-selected' : ''}`}
              aria-expanded={selectedFilm?.title === film.title}
              onClick={(e) => {
                const isDeselecting = selectedFilm?.title === film.title
                const cardEl = e.currentTarget
                const carousel = carouselRef.current
                const containerRect = listBlockRef.current?.getBoundingClientRect()
                const cardRect = cardEl.getBoundingClientRect()

                let targetScrollLeft = carousel?.scrollLeft ?? 0

                if (!isDeselecting && carousel && isCarousel) {
                  const carouselRect = carousel.getBoundingClientRect()
                  const cardLeft = cardRect.left - carouselRect.left + carousel.scrollLeft
                  const cardWidth = cardRect.width
                  const cardRight = cardLeft + cardWidth
                  const viewLeft = carousel.scrollLeft
                  const viewRight = viewLeft + carousel.clientWidth
                  const isClippedLeft = cardLeft < viewLeft + 2
                  const isClippedRight = cardRight > viewRight - 2

                  if (isClippedLeft || isClippedRight) {
                    const maxScroll = Math.max(0, carousel.scrollWidth - carousel.clientWidth)
                    let bestStep: number | null = null
                    let bestDistance = Infinity

                    for (let step = 0; step < CAROUSEL_STEPS; step++) {
                      const stepLeft =
                        CAROUSEL_STEPS > 1 ? (maxScroll * step) / (CAROUSEL_STEPS - 1) : 0
                      if (
                        cardLeft >= stepLeft - 2 &&
                        cardRight <= stepLeft + carousel.clientWidth + 2
                      ) {
                        const dist = Math.abs(step - carouselStep)
                        if (dist < bestDistance) {
                          bestDistance = dist
                          bestStep = step
                        }
                      }
                    }

                    if (bestStep !== null) {
                      targetScrollLeft =
                        CAROUSEL_STEPS > 1 ? (maxScroll * bestStep) / (CAROUSEL_STEPS - 1) : 0
                      if (bestStep !== carouselStep) {
                        setCarouselStep(bestStep)
                      } else {
                        carousel.scrollTo({
                          left: targetScrollLeft,
                          behavior: 'smooth',
                        })
                      }
                    } else {
                      targetScrollLeft = Math.max(
                        0,
                        Math.min(maxScroll, cardLeft - (carousel.clientWidth - cardWidth) / 2),
                      )
                      carousel.scrollTo({
                        left: targetScrollLeft,
                        behavior: 'smooth',
                      })
                      const nearestStep =
                        maxScroll > 0 && CAROUSEL_STEPS > 1
                          ? Math.round((targetScrollLeft / maxScroll) * (CAROUSEL_STEPS - 1))
                          : 0
                      if (nearestStep !== carouselStep) {
                        skipNextStepScrollRef.current = true
                        setCarouselStep(nearestStep)
                      }
                    }
                  }
                }

                let caretX = 74
                if (containerRect) {
                  const scrollDelta = targetScrollLeft - (carousel?.scrollLeft ?? 0)
                  const rawX = cardRect.left - scrollDelta + cardRect.width / 2 - containerRect.left
                  caretX = Math.max(28, Math.min(containerRect.width - 28, rawX))
                }
                setSelectedFilm((prev) =>
                  prev?.title === film.title
                    ? null
                    : {
                        title: film.title,
                        subtitle: film.subtitle,
                        link: film.link,
                        poster,
                        year: film.year,
                        rating: film.rating,
                        liked: film.liked,
                        watchedDate: film.watchedDate,
                        review,
                        tracks: film.tracks,
                        caretX,
                      },
                )
              }}
            >
              <div className="lb-carousel-poster-wrap">
                {poster ? (
                  <img
                    src={poster}
                    alt={`${film.title} cover`}
                    className={`lb-carousel-poster ${square ? 'is-square' : ''}`}
                    loading="lazy"
                  />
                ) : (
                  <div className={`lb-carousel-poster lb-carousel-fallback ${square ? 'is-square' : ''}`}>
                    {film.title}
                  </div>
                )}
                <span className="mobile-card-badge" aria-hidden="true">
                  {film.tracks && film.tracks.length > 0 ? `${film.tracks.length} ♫` : '•••'}
                </span>
              </div>
              <span className="lb-carousel-caption">{film.title}</span>
              {film.subtitle && <span className="lb-carousel-subcaption">{film.subtitle}</span>}
            </button>
          )
        })}
      </div>

      {selectedFilm && (
        <div
          className="mobile-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setSelectedFilm(null)}
        />
      )}

      <div className={`film-review-collapse ${selectedFilm ? 'is-open' : ''}`}>
        <div className="film-review-collapse-inner">
          {displayedFilm && (
            <div
              ref={sheetSwipe.ref}
              className={`film-review-box ${sheetSwipe.dragY > 0 ? 'is-swiping' : ''}`}
              role="region"
              aria-labelledby={reviewTitleId}
              style={
                {
                  '--caret-x': `${displayedFilm.caretX ?? 74}px`,
                  '--sheet-drag-y': `${sheetSwipe.dragY}px`,
                } as CSSProperties
              }
              {...sheetSwipe.handlers}
            >
              <div className="mobile-drawer-handle" aria-hidden="true" />
              {displayedFilm.poster && (
                <div
                  className="mobile-drawer-glow"
                  aria-hidden="true"
                  style={{ backgroundImage: `url(${displayedFilm.poster})` }}
                />
              )}
              <button
                type="button"
                className="film-review-close"
                aria-label="Close review"
                onClick={() => setSelectedFilm(null)}
              >
                ×
              </button>

              {displayedFilm.tracks && displayedFilm.tracks.length > 0 ? (
                <div key={displayedFilm.title} className="playlist-drawer-content">
                  <div className="playlist-drawer-header film-stagger-1">
                    <div className="playlist-drawer-title-group">
                      <h3 id={reviewTitleId} className="film-review-title">
                        {displayedFilm.title}
                      </h3>
                      <span className="film-review-year">
                        {displayedFilm.tracks.length} {displayedFilm.tracks.length === 1 ? 'song' : 'songs'}
                      </span>
                    </div>
                    <a
                      href={displayedFilm.link}
                      target="_blank"
                      rel="noreferrer"
                      className="playlist-open-link"
                    >
                      Open in {sourceLabel} ↗
                    </a>
                  </div>

                  {displayedFilm.review && (
                    <p className="playlist-drawer-desc film-stagger-2">{displayedFilm.review}</p>
                  )}

                  <ol className="artist-songs-list playlist-tracks-scroll film-stagger-2">
                    {displayedFilm.tracks.map((tr, idx) => {
                      const trackKey = `${displayedFilm.title}-${tr.title}-${idx}`
                      const isPlaying = preview.playingKey === trackKey
                      const isLoading = preview.loadingKey === trackKey
                      return (
                        <li
                          key={trackKey}
                          className={`artist-song-item ${isPlaying ? 'is-playing' : ''}`}
                        >
                          <div className="artist-song-row playlist-song-row">
                            <span className="artist-song-rank">{idx + 1}</span>
                            <button
                              type="button"
                              className="artist-song-play playlist-song-play"
                              aria-label={isPlaying ? `Pause ${tr.title}` : `Preview ${tr.title}`}
                              disabled={isLoading}
                              onClick={() =>
                                void preview.toggle(trackKey, tr.title, tr.artist, tr.previewUrl, tr.link)
                              }
                            >
                              {tr.cover && (
                                <img
                                  src={tr.cover}
                                  alt={`${tr.title} cover`}
                                  className="artist-song-cover playlist-song-cover"
                                  loading="lazy"
                                />
                              )}
                              <span className="artist-song-play-overlay" aria-hidden="true">
                                {isPlaying ? (
                                  <svg viewBox="0 0 24 24" fill="currentColor">
                                    <rect x="6" y="5" width="4" height="14" rx="1" />
                                    <rect x="14" y="5" width="4" height="14" rx="1" />
                                  </svg>
                                ) : (
                                  <svg viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M8 5.14v14l11-7-11-7z" />
                                  </svg>
                                )}
                              </span>
                            </button>

                            <button
                              type="button"
                              className="artist-song-meta artist-song-meta-btn"
                              disabled={isLoading}
                              onClick={() =>
                                void preview.toggle(trackKey, tr.title, tr.artist, tr.previewUrl, tr.link)
                              }
                            >
                              <span className="artist-song-title">{tr.title}</span>
                              <span className="artist-song-album">{tr.artist}</span>
                            </button>

                            <a
                              href={tr.link}
                              target="_blank"
                              rel="noreferrer"
                              className="artist-song-ext"
                              aria-label={`Open ${tr.title} on Spotify`}
                              title="Open on Spotify"
                            >
                              ↗
                            </a>
                          </div>
                          {isPlaying && (
                            <div className="artist-song-progress" aria-hidden="true">
                              <div
                                className="artist-song-progress-fill"
                                style={{ transform: `scaleX(${preview.progress})` }}
                              />
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ) : (
                <div key={displayedFilm.title} className="film-review-content">
                  <div className="film-review-left">
                    <div className="film-review-header film-stagger-1">
                      <h3 id={reviewTitleId} className="film-review-title">
                        {displayedFilm.title}
                      </h3>
                      {displayedFilm.year && (
                        <span className="film-review-year">{displayedFilm.year}</span>
                      )}
                    </div>

                    {(displayedFilm.subtitle ||
                      displayedFilm.rating != null ||
                      displayedFilm.liked ||
                      displayedFilm.watchedDate) && (
                      <div className="film-review-meta film-stagger-2">
                        {displayedFilm.subtitle && <span>{displayedFilm.subtitle}</span>}
                        {displayedFilm.rating != null && (
                          <span className="lb-stars">{formatStars(displayedFilm.rating)}</span>
                        )}
                        {displayedFilm.liked && <span className="lb-like">♥</span>}
                        {displayedFilm.watchedDate && (
                          <span>Watched {formatDate(displayedFilm.watchedDate)}</span>
                        )}
                      </div>
                    )}

                    {displayedFilm.review ? (
                      <p className="film-review-text film-stagger-3">{displayedFilm.review}</p>
                    ) : (
                      !displayedFilm.subtitle && (
                        <p className="film-review-empty film-stagger-3">No review written yet.</p>
                      )
                    )}

                    {sourceLabel && (
                      <a
                        href={displayedFilm.link}
                        target="_blank"
                        rel="noreferrer"
                        className="film-review-link film-stagger-4"
                      >
                        View on {sourceLabel} ↗
                      </a>
                    )}
                  </div>

                  {displayedFilm.poster && (
                    <div className="film-review-right">
                      <div className="film-review-poster-wrap">
                        <img
                          src={displayedFilm.poster}
                          alt={`${displayedFilm.title} cover`}
                          className={`film-review-poster ${square ? 'is-square' : ''}`}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isCarousel && (
        <div
          className={`lb-notches ${selectedFilm ? 'is-hidden' : ''}`}
          aria-hidden={Boolean(selectedFilm)}
        >
          <button
            type="button"
            tabIndex={selectedFilm ? -1 : 0}
            className={`lb-carousel-arrow is-left ${canScrollLeft ? '' : 'is-disabled'}`}
            aria-label={`Scroll ${list.title} left`}
            disabled={!canScrollLeft}
            onClick={() => setCarouselStep((prev) => Math.max(0, prev - 1))}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <div className="lb-notches-group" role="tablist" aria-label="Carousel pages">
            {Array.from({ length: CAROUSEL_STEPS }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                tabIndex={selectedFilm ? -1 : 0}
                className={`lb-notch ${carouselStep === idx ? 'is-active' : ''} ${carouselPaused || selectedFilm ? 'is-paused' : ''}`}
                aria-label={`Slide ${idx + 1} of ${CAROUSEL_STEPS}`}
                aria-current={carouselStep === idx ? 'true' : undefined}
                onClick={() => setCarouselStep(idx)}
              />
            ))}
          </div>

          <button
            type="button"
            tabIndex={selectedFilm ? -1 : 0}
            className={`lb-carousel-arrow is-right ${canScrollRight ? '' : 'is-disabled'}`}
            aria-label={`Scroll ${list.title} right`}
            disabled={!canScrollRight}
            onClick={() => setCarouselStep((prev) => Math.min(CAROUSEL_STEPS - 1, prev + 1))}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}

type TopArtist = (typeof topArtistsData)[number]

function TopArtistsSection() {
  const [selectedArtist, setSelectedArtist] = useState<(TopArtist & { caretX: number }) | null>(null)
  const [displayedArtist, setDisplayedArtist] = useState<(TopArtist & { caretX: number }) | null>(null)
  const [playingUrl, setPlayingUrl] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const closeArtist = useCallback(() => setSelectedArtist(null), [])
  const artistSwipe = useSwipeToClose(closeArtist)
  useBodyScrollLock(Boolean(selectedArtist), 600)
  const sectionRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const stopPreview = () => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    setPlayingUrl(null)
    setProgress(0)
  }

  const togglePreview = (previewUrl: string | null | undefined) => {
    if (!previewUrl) return
    let audio = audioRef.current
    if (!audio) {
      audio = new Audio()
      audio.volume = 0.7
      audio.addEventListener('timeupdate', () => {
        if (audio && audio.duration > 0) {
          setProgress(audio.currentTime / audio.duration)
        }
      })
      audio.addEventListener('ended', () => {
        setPlayingUrl(null)
        setProgress(0)
      })
      audioRef.current = audio
    }

    if (playingUrl === previewUrl && !audio.paused) {
      stopPreview()
      return
    }

    audio.src = previewUrl
    setProgress(0)
    setPlayingUrl(previewUrl)
    void audio.play().catch(() => {
      setPlayingUrl(null)
      setProgress(0)
    })
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
      }
    }
  }, [])

  useEffect(() => {
    if (selectedArtist) {
      setDisplayedArtist(selectedArtist)
      return
    }
    stopPreview()
    const timeout = window.setTimeout(() => setDisplayedArtist(null), 280)
    return () => window.clearTimeout(timeout)
  }, [selectedArtist])

  useEffect(() => {
    if (!selectedArtist) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedArtist(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedArtist])

  return (
    <div ref={sectionRef} className="lb-subsection">
      <div className="lb-list-header-row">
        <h3 className="lb-list-title">My Top Artists</h3>
        {!selectedArtist && (
          <span className="mobile-tap-hint" aria-hidden="true">
            Tap for top 5
          </span>
        )}
      </div>
      <div className="music-artists-grid">
        {topArtistsData.map((artist) => {
          const isSelected = selectedArtist?.name === artist.name
          return (
            <button
              key={artist.name}
              type="button"
              className={`music-artist-card ${isSelected ? 'is-selected' : ''}`}
              aria-expanded={isSelected}
              onClick={(e) => {
                if (isSelected) {
                  setSelectedArtist(null)
                  return
                }
                const cardRect = e.currentTarget.getBoundingClientRect()
                const containerRect = sectionRef.current?.getBoundingClientRect()
                let caretX = 100
                if (containerRect) {
                  const rawX = cardRect.left + cardRect.width / 2 - containerRect.left
                  caretX = Math.max(28, Math.min(containerRect.width - 28, rawX))
                }
                setSelectedArtist({ ...artist, caretX })
              }}
            >
              <img
                src={artist.image}
                alt={artist.name}
                className="music-artist-cover"
                loading="lazy"
              />
              <span className="mobile-card-badge mobile-card-badge--top" aria-hidden="true">
                ♪ 5
              </span>
              <span className="music-artist-name">{artist.name}</span>
            </button>
          )
        })}
      </div>

      {selectedArtist && (
        <div
          className="mobile-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setSelectedArtist(null)}
        />
      )}

      <div className={`film-review-collapse ${selectedArtist ? 'is-open' : ''}`}>
        <div className="film-review-collapse-inner">
          {displayedArtist && (
            <div
              ref={artistSwipe.ref}
              className={`film-review-box artist-songs-box ${artistSwipe.dragY > 0 ? 'is-swiping' : ''}`}
              role="region"
              aria-labelledby="artist-songs-title"
              style={
                {
                  '--caret-x': `${displayedArtist.caretX}px`,
                  '--sheet-drag-y': `${artistSwipe.dragY}px`,
                } as CSSProperties
              }
              {...artistSwipe.handlers}
            >
              <div className="mobile-drawer-handle" aria-hidden="true" />
              {displayedArtist.image && (
                <div
                  className="mobile-drawer-glow"
                  aria-hidden="true"
                  style={{ backgroundImage: `url(${displayedArtist.image})` }}
                />
              )}
              <button
                type="button"
                className="film-review-close"
                aria-label="Close top songs"
                onClick={() => setSelectedArtist(null)}
              >
                ×
              </button>

              <div key={displayedArtist.name} className="artist-songs-content">
                <div className="film-review-header film-stagger-1">
                  <h4 id="artist-songs-title" className="film-review-title">
                    My top 5 favorite songs from {displayedArtist.name}
                  </h4>
                </div>

                <ol className="artist-songs-list film-stagger-2">
                  {displayedArtist.songs.slice(0, 5).map((song, idx) => {
                    const isPlaying = Boolean(song.previewUrl && playingUrl === song.previewUrl)
                    const hasPreview = Boolean(song.previewUrl)
                    return (
                      <li
                        key={`${song.title}-${idx}`}
                        className={`artist-song-item ${isPlaying ? 'is-playing' : ''}`}
                      >
                        <div className="artist-song-row">
                          <span className="artist-song-rank">{idx + 1}</span>
                          {hasPreview ? (
                            <button
                              type="button"
                              className="artist-song-play"
                              aria-label={isPlaying ? `Pause ${song.title}` : `Preview ${song.title}`}
                              onClick={() => togglePreview(song.previewUrl)}
                            >
                              <img
                                src={song.cover}
                                alt={`${song.album} cover`}
                                className="artist-song-cover"
                                loading="lazy"
                              />
                              <span className="artist-song-play-overlay" aria-hidden="true">
                                {isPlaying ? (
                                  <svg viewBox="0 0 24 24" fill="currentColor">
                                    <rect x="6" y="5" width="4" height="14" rx="1" />
                                    <rect x="14" y="5" width="4" height="14" rx="1" />
                                  </svg>
                                ) : (
                                  <svg viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M8 5.14v14l11-7-11-7z" />
                                  </svg>
                                )}
                              </span>
                            </button>
                          ) : (
                            <img
                              src={song.cover}
                              alt={`${song.album} cover`}
                              className="artist-song-cover"
                              loading="lazy"
                            />
                          )}

                          {hasPreview ? (
                            <button
                              type="button"
                              className="artist-song-meta artist-song-meta-btn"
                              onClick={() => togglePreview(song.previewUrl)}
                            >
                              <span className="artist-song-title">{song.title}</span>
                              <span className="artist-song-album">{song.album}</span>
                            </button>
                          ) : (
                            <a
                              href={song.link}
                              target="_blank"
                              rel="noreferrer"
                              className="artist-song-meta artist-song-meta-link"
                            >
                              <span className="artist-song-title">{song.title}</span>
                              <span className="artist-song-album">{song.album}</span>
                            </a>
                          )}

                          <a
                            href={song.link}
                            target="_blank"
                            rel="noreferrer"
                            className="artist-song-ext"
                            aria-label={`Open ${song.title} on Spotify`}
                            title="Open on Spotify"
                          >
                            ↗
                          </a>
                        </div>
                        {isPlaying && (
                          <div className="artist-song-progress" aria-hidden="true">
                            <div
                              className="artist-song-progress-fill"
                              style={{ transform: `scaleX(${progress})` }}
                            />
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const MEDIA_CATEGORIES: MediaCategory[] = ['movies', 'shows', 'games', 'music', 'books']

const MEDIA_LABELS: Record<MediaCategory, string> = {
  movies: 'Movies',
  shows: 'Shows',
  games: 'Video Games',
  music: 'Music',
  books: 'Books',
}

type NowPlayingTrack = {
  isPlaying: boolean
  title?: string
  artist?: string
  album?: string
  cover?: string | null
  link?: string
}

type StickyNoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'lavender'

type StickyNoteSide = 'left' | 'right'

type StickyStroke = {
  color: string
  points: [number, number][]
}

type StickyNote = {
  id: string
  text: string
  author: string
  color: StickyNoteColor
  side?: StickyNoteSide
  x: number
  y: number
  rotate: number
  strokes?: StickyStroke[]
  createdAt: string
}

const STICKY_INK_COLORS = [
  { hex: '#1c1917', label: 'Black ink' },
  { hex: '#dc2626', label: 'Red ink' },
  { hex: '#2563eb', label: 'Blue ink' },
  { hex: '#15803d', label: 'Green ink' },
]

function strokeToPath(points: [number, number][]) {
  if (points.length === 0) return ''
  return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')
}

const STICKY_COLORS: { id: StickyNoteColor; label: string }[] = [
  { id: 'yellow', label: 'Yellow' },
  { id: 'pink', label: 'Pink' },
  { id: 'blue', label: 'Blue' },
  { id: 'green', label: 'Green' },
  { id: 'lavender', label: 'Lavender' },
]

const WELCOME_HINT_NOTE: StickyNote = {
  id: 'welcome-note',
  text: 'add your own sticky note up there & drag it anywhere!',
  author: 'zain',
  color: 'yellow',
  side: 'left',
  x: 14,
  y: 15,
  rotate: -3,
  createdAt: '',
}

const STICKY_ADDED_STORAGE_KEY = 'zain-site-added-sticky'

function StickyNotesBoard() {
  const [notes, setNotes] = useState<StickyNote[]>(initialStickyNotes as StickyNote[])
  const [hasAddedNote, setHasAddedNote] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STICKY_ADDED_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [composerOpen, setComposerOpen] = useState(false)
  useBodyScrollLock(composerOpen, 1099)
  const [composerMode, setComposerMode] = useState<'write' | 'draw'>('write')
  const [text, setText] = useState('')
  const [author, setAuthor] = useState('')
  const [color, setColor] = useState<StickyNoteColor>('yellow')
  const [inkColor, setInkColor] = useState('#1c1917')
  const [strokes, setStrokes] = useState<StickyStroke[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [mobileFormOpen, setMobileFormOpen] = useState(false)
  const drawSvgRef = useRef<SVGSVGElement>(null)
  const mobileBoardRef = useRef<HTMLDivElement>(null)
  const isDrawingRef = useRef(false)
  const [topId, setTopId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<{ id: string; px: number; py: number } | null>(null)
  const [boardDrag, setBoardDrag] = useState<{ id: string; leftPct: number; topPct: number } | null>(null)
  const boardDragRef = useRef<{
    id: string
    grabOffsetX: number
    grabOffsetY: number
    noteW: number
    noteH: number
    moved: boolean
    leftPct: number
    topPct: number
  } | null>(null)
  const dragRef = useRef<{
    id: string
    grabOffsetX: number
    grabOffsetY: number
    startClientX: number
    startClientY: number
    moved: boolean
    px: number
    py: number
  } | null>(null)

  const handleCloseSheet = useCallback(() => {
    setComposerOpen(false)
    setMobileFormOpen(false)
  }, [])
  const sheetSwipe = useSwipeToClose(handleCloseSheet)

  useEffect(() => {
    let cancelled = false
    fetch('/api/notes')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { notes?: StickyNote[] } | null) => {
        if (!cancelled && Array.isArray(data?.notes)) {
          setNotes(data.notes)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const getDrawPoint = (e: React.PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = drawSvgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const x = Math.round(Math.max(0, Math.min(200, ((e.clientX - rect.left) / rect.width) * 200)) * 10) / 10
    const y = Math.round(Math.max(0, Math.min(140, ((e.clientY - rect.top) / rect.height) * 140)) * 10) / 10
    return [x, y]
  }

  const handleDrawDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getDrawPoint(e)
    if (!pt) return
    e.currentTarget.setPointerCapture(e.pointerId)
    isDrawingRef.current = true
    setStrokes((prev) => [...prev.slice(-59), { color: inkColor, points: [pt, [pt[0] + 0.1, pt[1] + 0.1]] }])
  }

  const handleDrawMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingRef.current) return
    const pt = getDrawPoint(e)
    if (!pt) return
    setStrokes((prev) => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      const prevPt = last.points[last.points.length - 1]
      if (prevPt && Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]) < 1.8) return prev
      if (last.points.length >= 120) return prev
      const updated = { ...last, points: [...last.points, pt] }
      return [...prev.slice(0, -1), updated]
    })
  }

  const handleDrawUp = () => {
    isDrawingRef.current = false
  }

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if ((!trimmed && strokes.length === 0) || submitting) return

    setSubmitting(true)
    const leftCount = notes.filter((n) => (n.side ?? 'left') === 'left').length
    const rightCount = notes.length - leftCount
    const side: StickyNoteSide = leftCount <= rightCount ? 'left' : 'right'
    const x = Math.round(10 + Math.random() * 34)
    const y = Math.round(16 + Math.random() * 52)
    const rotate = Number(((Math.random() - 0.5) * 8).toFixed(1))

    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          author: author.trim(),
          color,
          side,
          x,
          y,
          rotate,
          strokes,
        }),
      })
      if (res.ok) {
        const data = (await res.json()) as { note?: StickyNote; notes?: StickyNote[] }
        if (Array.isArray(data.notes)) {
          setNotes(data.notes)
        }
        if (data.note) setTopId(data.note.id)
        setHasAddedNote(true)
        try {
          window.localStorage.setItem(STICKY_ADDED_STORAGE_KEY, '1')
        } catch {
          // ignore storage errors
        }
        setText('')
        setAuthor('')
        setStrokes([])
        if (window.innerWidth < 1100) {
          setMobileFormOpen(false)
        } else {
          setComposerOpen(false)
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, note: StickyNote) => {
    const noteRect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    setTopId(note.id)
    setDragging({ id: note.id, px: noteRect.left, py: noteRect.top })
    dragRef.current = {
      id: note.id,
      grabOffsetX: e.clientX - noteRect.left,
      grabOffsetY: e.clientY - noteRect.top,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      px: noteRect.left,
      py: noteRect.top,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return

    if (
      Math.abs(e.clientX - drag.startClientX) > 2 ||
      Math.abs(e.clientY - drag.startClientY) > 2
    ) {
      drag.moved = true
    }

    const px = e.clientX - drag.grabOffsetX
    const py = e.clientY - drag.grabOffsetY
    drag.px = px
    drag.py = py
    setDragging({ id: drag.id, px, py })
  }

  const handlePointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setDragging(null)
    if (!drag || !drag.moved) return
    if (drag.id === WELCOME_HINT_NOTE.id) return

    const noteW = 124
    const noteH = 104
    const vw = window.innerWidth
    const vh = window.innerHeight
    const marginWidth = Math.max(132, (vw - 704) / 2)
    const noteCenterX = drag.px + noteW / 2
    const targetSide: StickyNoteSide = noteCenterX > vw / 2 ? 'right' : 'left'
    const wallLeft = targetSide === 'right' ? vw - marginWidth : 0

    const maxX = Math.max(4, ((marginWidth - noteW - 8) / marginWidth) * 100)
    const maxY = Math.max(10, ((vh - noteH - 12) / vh) * 100)
    const nextX = Math.max(2, Math.min(maxX, ((drag.px - wallLeft) / marginWidth) * 100))
    const nextY = Math.max(8, Math.min(maxY, (drag.py / vh) * 100))

    setNotes((prev) =>
      prev.map((n) => (n.id === drag.id ? { ...n, side: targetSide, x: nextX, y: nextY } : n)),
    )

    void fetch('/api/notes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: drag.id,
        side: targetSide,
        x: Number(nextX.toFixed(2)),
        y: Number(nextY.toFixed(2)),
      }),
    }).catch(() => {})
  }

  const noteToBoardCoords = (note: StickyNote) => {
    const isRight = note.side === 'right'
    const baseLeft = isRight
      ? 48 + (Math.max(0, Math.min(100, note.x)) / 100) * 18
      : 4 + (Math.max(0, Math.min(100, note.x)) / 100) * 34
    const leftPct = Math.max(2, Math.min(64, baseLeft))
    const topPct = Math.max(3, Math.min(68, note.y))
    return { leftPct, topPct }
  }

  const handleBoardNoteDown = (e: React.PointerEvent<HTMLDivElement>, note: StickyNote) => {
    const board = mobileBoardRef.current
    if (!board) return
    e.stopPropagation()
    const boardRect = board.getBoundingClientRect()
    const noteRect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    setTopId(note.id)
    const leftPct = ((noteRect.left - boardRect.left) / boardRect.width) * 100
    const topPct = ((noteRect.top - boardRect.top) / boardRect.height) * 100
    setBoardDrag({ id: note.id, leftPct, topPct })
    boardDragRef.current = {
      id: note.id,
      grabOffsetX: e.clientX - noteRect.left,
      grabOffsetY: e.clientY - noteRect.top,
      noteW: noteRect.width,
      noteH: noteRect.height,
      moved: false,
      leftPct,
      topPct,
    }
  }

  const handleBoardNoteMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = boardDragRef.current
    const board = mobileBoardRef.current
    if (!drag || !board) return
    e.stopPropagation()
    const boardRect = board.getBoundingClientRect()
    const maxLeft = Math.max(0, boardRect.width - drag.noteW - 4)
    const maxTop = Math.max(0, boardRect.height - drag.noteH - 4)
    const rawX = Math.max(4, Math.min(maxLeft, e.clientX - boardRect.left - drag.grabOffsetX))
    const rawY = Math.max(4, Math.min(maxTop, e.clientY - boardRect.top - drag.grabOffsetY))
    const leftPct = (rawX / boardRect.width) * 100
    const topPct = (rawY / boardRect.height) * 100
    if (Math.abs(leftPct - drag.leftPct) > 0.4 || Math.abs(topPct - drag.topPct) > 0.4) {
      drag.moved = true
    }
    drag.leftPct = leftPct
    drag.topPct = topPct
    setBoardDrag({ id: drag.id, leftPct, topPct })
  }

  const handleBoardNoteUp = () => {
    const drag = boardDragRef.current
    boardDragRef.current = null
    setBoardDrag(null)
    if (!drag || !drag.moved) return

    const targetSide: StickyNoteSide = drag.leftPct >= 34 ? 'right' : 'left'
    const nextX =
      targetSide === 'right'
        ? Math.max(4, Math.min(92, ((drag.leftPct - 34) / 30) * 92))
        : Math.max(4, Math.min(92, (drag.leftPct / 34) * 92))
    const nextY = Math.max(6, Math.min(82, drag.topPct))

    setNotes((prev) =>
      prev.map((n) => (n.id === drag.id ? { ...n, side: targetSide, x: nextX, y: nextY } : n)),
    )

    void fetch('/api/notes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: drag.id,
        side: targetSide,
        x: Number(nextX.toFixed(2)),
        y: Number(nextY.toFixed(2)),
      }),
    }).catch(() => {})
  }

  const visibleNotes = hasAddedNote ? notes : [WELCOME_HINT_NOTE, ...notes]

  return (
    <>
      <button
        type="button"
        className={`sticky-toggle-btn ${composerOpen ? 'is-open' : ''}`}
        aria-expanded={composerOpen}
        onClick={() => {
          setComposerOpen((v) => {
            const next = !v
            if (next && notes.length === 0) setMobileFormOpen(true)
            if (!next) setMobileFormOpen(false)
            return next
          })
        }}
      >
        {composerOpen
          ? '× Close'
          : notes.length > 0
            ? `+ Sticky Notes (${notes.length})`
            : '+ Sticky Note'}
      </button>

      {composerOpen && (
        <>
          <div
            className="sticky-sheet-backdrop"
            aria-hidden="true"
            onClick={handleCloseSheet}
          />
          <div
            className={`sticky-composer-wrap ${mobileFormOpen ? 'is-form-open' : ''}`}
            role="dialog"
            aria-label="Sticky notes"
            style={
              sheetSwipe.dragY > 0
                ? { transform: `translateY(${sheetSwipe.dragY}px)`, transition: 'none' }
                : undefined
            }
          >
            <div
              ref={sheetSwipe.ref}
              className="sticky-sheet-handle"
              {...sheetSwipe.handlers}
              aria-hidden="true"
            >
              <span className="mobile-drawer-handle-bar" />
            </div>
            <div className="sticky-sheet-header">
              <span className="sticky-sheet-title">
                {mobileFormOpen
                  ? 'New Sticky Note'
                  : `Sticky Notes${notes.length > 0 ? ` (${notes.length})` : ''}`}
              </span>
              <div className="sticky-sheet-actions">
                <button
                  type="button"
                  className={`sticky-sheet-add-btn ${mobileFormOpen ? 'is-active' : ''}`}
                  onClick={() => setMobileFormOpen((v) => !v)}
                >
                  {mobileFormOpen ? '← Board' : '+ New'}
                </button>
                <button
                  type="button"
                  className="sticky-sheet-close"
                  aria-label="Close sticky notes"
                  onClick={handleCloseSheet}
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>
            </div>
            <form className={`sticky-composer sticky-color--${color}`} onSubmit={(e) => void handleAddNote(e)}>
            <div className="sticky-mode-bar">
              <div className="sticky-mode-tabs" role="tablist" aria-label="Sticky note mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={composerMode === 'write'}
                  className={`sticky-mode-btn ${composerMode === 'write' ? 'is-active' : ''}`}
                  onClick={() => setComposerMode('write')}
                >
                  Write
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={composerMode === 'draw'}
                  className={`sticky-mode-btn ${composerMode === 'draw' ? 'is-active' : ''}`}
                  onClick={() => setComposerMode('draw')}
                >
                  Draw
                </button>
              </div>
              {composerMode === 'draw' && strokes.length > 0 && (
                <button
                  type="button"
                  className="sticky-clear-btn"
                  onClick={() => setStrokes([])}
                >
                  Clear
                </button>
              )}
            </div>

            {composerMode === 'write' ? (
              <textarea
                className="sticky-composer-input"
                placeholder="leave a note..."
                maxLength={140}
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    void handleAddNote(e)
                  }
                }}
              />
            ) : (
              <div className="sticky-draw-area">
                <div className="sticky-draw-canvas-wrap">
                  <svg
                    ref={drawSvgRef}
                    viewBox="0 0 200 140"
                    className="sticky-draw-canvas"
                    onPointerDown={handleDrawDown}
                    onPointerMove={handleDrawMove}
                    onPointerUp={handleDrawUp}
                    onPointerCancel={handleDrawUp}
                  >
                    {strokes.map((s, idx) => (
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
                  {strokes.length === 0 && (
                    <span className="sticky-draw-hint" aria-hidden="true">
                      doodle here...
                    </span>
                  )}
                </div>
                <div className="sticky-ink-row" role="radiogroup" aria-label="Pen color">
                  {STICKY_INK_COLORS.map((ink) => (
                    <button
                      key={ink.hex}
                      type="button"
                      role="radio"
                      aria-checked={inkColor === ink.hex}
                      aria-label={ink.label}
                      className={`sticky-ink-dot ${inkColor === ink.hex ? 'is-selected' : ''}`}
                      style={{ backgroundColor: ink.hex }}
                      onClick={() => setInkColor(ink.hex)}
                    />
                  ))}
                </div>
              </div>
            )}

            <input
              type="text"
              className="sticky-composer-author"
              placeholder="– your name (optional)"
              maxLength={24}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
            <div className="sticky-composer-footer">
              <div className="sticky-color-swatches" role="radiogroup" aria-label="Sticky note color">
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={color === c.id}
                    aria-label={c.label}
                    className={`sticky-swatch sticky-color--${c.id} ${color === c.id ? 'is-selected' : ''}`}
                    onClick={() => setColor(c.id)}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="sticky-submit-btn"
                disabled={(!text.trim() && strokes.length === 0) || submitting}
              >
                Stick it
              </button>
            </div>
          </form>

            <div
              ref={mobileBoardRef}
              className="sticky-mobile-board"
              aria-label="Draggable sticky notes board"
            >
              {notes.length === 0 ? (
                <p className="sticky-mobile-empty">No sticky notes yet — tap + New to leave one!</p>
              ) : (
                <>
                  <span className="sticky-board-hint" aria-hidden="true">
                    drag notes anywhere
                  </span>
                  {notes.map((note) => {
                    const isDragged = boardDrag?.id === note.id
                    const pos = isDragged
                      ? { leftPct: boardDrag.leftPct, topPct: boardDrag.topPct }
                      : noteToBoardCoords(note)
                    return (
                      <div
                        key={note.id}
                        className={`sticky-note sticky-note--board sticky-color--${note.color} ${
                          isDragged ? 'is-dragging' : ''
                        }`}
                        style={
                          {
                            left: `${pos.leftPct}%`,
                            top: `${pos.topPct}%`,
                            '--note-rot': `${note.rotate}deg`,
                            zIndex: isDragged ? 60 : topId === note.id ? 25 : 2,
                          } as React.CSSProperties
                        }
                        onPointerDown={(e) => handleBoardNoteDown(e, note)}
                        onPointerMove={handleBoardNoteMove}
                        onPointerUp={handleBoardNoteUp}
                        onPointerCancel={handleBoardNoteUp}
                      >
                        {note.strokes && note.strokes.length > 0 && (
                          <svg viewBox="0 0 200 140" className="sticky-note-drawing" aria-label="Doodle">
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
                    )
                  })}
                </>
              )}
            </div>
          </div>
        </>
      )}

      <div className="sticky-wall" aria-label="Sticky notes wall">
        {visibleNotes.map((note) => {
          const side: StickyNoteSide = note.side ?? 'left'
          const isDragging = dragging?.id === note.id
          const isTop = topId === note.id
          const isWelcome = note.id === WELCOME_HINT_NOTE.id
          const leftExpr = isDragging
            ? `${dragging.px}px`
            : isWelcome
              ? '1.8rem'
              : side === 'right'
                ? `clamp(calc(50vw + 22rem + 4px), calc(50vw + 22rem + 4px + max(0px, (100vw - 44rem) / 2 - 130px) * ${note.x / 100}), calc(100vw - 126px))`
                : `clamp(4px, calc(4px + max(0px, (100vw - 44rem) / 2 - 130px) * ${note.x / 100}), calc(50vw - 22rem - 128px))`
          const topExpr = isDragging
            ? `${dragging.py}px`
            : isWelcome
              ? '4.4rem'
              : `clamp(10px, ${note.y}%, calc(100vh - 112px))`
          const showHintArrow = note.id === 'welcome-note'
          return (
            <div
              key={note.id}
              className={`sticky-note sticky-color--${note.color} ${isDragging ? 'is-dragging' : ''} ${isTop ? 'is-top' : ''}`}
              style={
                {
                  left: leftExpr,
                  top: topExpr,
                  '--note-rot': `${note.rotate}deg`,
                } as CSSProperties
              }
              title="Drag anywhere on the left or right side"
              onPointerDown={(e) => handlePointerDown(e, note)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {showHintArrow && (
                <svg
                  className="sticky-hint-arrow"
                  viewBox="0 0 36 32"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M24 28 Q16 20 14 5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="3 4.5"
                  />
                  <path
                    d="M8.5 11.5 L14 4.5 L20 11"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {note.strokes && note.strokes.length > 0 && (
                <svg viewBox="0 0 200 140" className="sticky-note-drawing" aria-label="Doodle">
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
          )
        })}
      </div>
    </>
  )
}

function NowPlayingWidget() {
  const [track, setTrack] = useState<NowPlayingTrack | null>(null)

  useEffect(() => {
    let cancelled = false

    const poll = async () => {
      try {
        const res = await fetch('/api/spotify/now-playing')
        if (!res.ok) return
        const data = (await res.json()) as NowPlayingTrack
        if (!cancelled) {
          setTrack(data.isPlaying && data.title ? data : null)
        }
      } catch {
        if (!cancelled) setTrack(null)
      }
    }

    void poll()
    const interval = window.setInterval(() => void poll(), 15000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  if (!track) return null

  return (
    <a
      href={track.link ?? 'https://open.spotify.com'}
      target="_blank"
      rel="noreferrer"
      className="now-playing"
      aria-label={`Currently listening to ${track.title} by ${track.artist} on Spotify`}
    >
      <div className="now-playing-header">
        <span className="now-playing-bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="now-playing-label">I&apos;m currently listening to</span>
      </div>
      <div className="now-playing-body">
        {track.cover && (
          <img src={track.cover} alt={`${track.album || track.title} cover`} className="now-playing-cover" />
        )}
        <div className="now-playing-info">
          <span className="now-playing-title">{track.title}</span>
          {track.artist && <span className="now-playing-artist">{track.artist}</span>}
        </div>
      </div>
    </a>
  )
}

function App() {
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminLocation())
  const [activeTab, setActiveTab] = useState<TabId>('about')
  const [mediaCategory, setMediaCategory] = useState<MediaCategory>('movies')
  const [highFiveCount, setHighFiveCount] = useState(0)
  const [handHovered, setHandHovered] = useState(false)
  const [isSlapping, setIsSlapping] = useState(false)
  const [highFiveAngle, setHighFiveAngle] = useState({ rx: -28, ry: 0, rz: 0, tx: 0, ty: -3 })
  const waveSvgRef = useRef<SVGSVGElement>(null)
  const slapTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const syncRoute = () => setAdminMode(isAdminLocation())
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        setAdminMode((prev) => {
          const next = !prev
          window.history.pushState(null, '', next ? '/admin' : '/')
          return next
        })
      }
    }
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('hashchange', syncRoute)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (slapTimerRef.current) window.clearTimeout(slapTimerRef.current)
    }
  }, [])

  if (adminMode) {
    return (
      <Suspense
        fallback={
          <main className="admin-page">
            <p className="admin-loading">Loading Studio…</p>
          </main>
        }
      >
        <AdminStudio
          onExit={() => {
            setAdminMode(false)
            window.history.pushState(null, '', '/')
          }}
        />
      </Suspense>
    )
  }

  const triggerHighFive = (clientX: number, clientY: number) => {
    const svg = waveSvgRef.current
    if (svg) {
      const rect = svg.getBoundingClientRect()
      const nx = Math.max(-1, Math.min(1, (clientX - (rect.left + rect.width / 2)) / (rect.width / 2)))
      const ny = Math.max(-1, Math.min(1, (clientY - (rect.top + rect.height / 2)) / (rect.height / 2)))
      setHighFiveAngle({
        rx: -28 - ny * 12,
        ry: nx * 24,
        rz: nx * 18,
        tx: nx * 5,
        ty: ny * 3 - 3,
      })
    }
    setHighFiveCount((c) => c + 1)
    setIsSlapping(true)
    if (slapTimerRef.current) window.clearTimeout(slapTimerRef.current)
    slapTimerRef.current = window.setTimeout(() => {
      setIsSlapping(false)
    }, 560)
  }

  const entryBySlug = new Map<string, LetterboxdEntry>()
  for (const entry of letterboxdData.entries) {
    const slug = getFilmSlug(entry.link)
    if (slug && !entryBySlug.has(slug)) {
      entryBySlug.set(slug, entry)
    }
  }

  const allTimeList = letterboxdData.lists.find((list) => /all[- ]?time/i.test(list.title))
  const featuredLists = letterboxdData.lists.filter((list) => list.id !== allTimeList?.id)

  const renderMediaSection = (cat: MediaCategory) => {
    if (cat === 'movies') {
      return (
        <div key={cat} className="media-section">
          {featuredLists.map((list) => (
            <MediaListBlock
              key={list.id}
              list={toMovieMediaList(list, entryBySlug)}
              sourceLabel="Letterboxd"
              active={activeTab === 'media' && mediaCategory === 'movies'}
            />
          ))}

          {allTimeList && allTimeList.films.length > 0 ? (
            <MediaListBlock
              key={allTimeList.id}
              list={toMovieMediaList(allTimeList, entryBySlug)}
              sourceLabel="Letterboxd"
              active={activeTab === 'media' && mediaCategory === 'movies'}
            />
          ) : (
            <div className="lb-subsection">
              <h3 className="lb-list-title">All-Time Favorites</h3>
              <div className="lb-favorites-grid" aria-label="All-time favorite movies coming soon">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="lb-favorite-placeholder">
                    <span>Soon</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )
    }

    if (cat === 'shows') {
      return (
        <div key={cat} className="media-section">
          <MediaListBlock
            list={showsData}
            active={activeTab === 'media' && mediaCategory === 'shows'}
          />
        </div>
      )
    }

    if (cat === 'games') {
      return (
        <div key={cat} className="media-section">
          {backloggdData.lists.map((list) => (
            <MediaListBlock
              key={list.id}
              list={list}
              active={activeTab === 'media' && mediaCategory === 'games'}
            />
          ))}
        </div>
      )
    }

    if (cat === 'books') {
      return (
        <div key={cat} className="media-section">
          <MediaListBlock
            list={booksData}
            active={activeTab === 'media' && mediaCategory === 'books'}
          />
        </div>
      )
    }

    return (
      <div key={cat} className="media-section">
        <TopArtistsSection />

        <MediaListBlock
          list={playlistsData}
          sourceLabel="Spotify"
          square
          active={activeTab === 'media' && mediaCategory === 'music'}
        />
      </div>
    )
  }

  return (
    <main className="page">
      <button type="button" className="pro-mode-btn">
        Professional Mode
      </button>

      <section className="hero">
        <div className="hero-content">
          <div className="hero-main">
            <h1 className="hero-title">Hi, I&apos;m Zain!</h1>
            <div className="socials" aria-label="Social links">
              <span className="social-icon" aria-label="LinkedIn" title="LinkedIn">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
              </span>

              <span className="social-icon" aria-label="GitHub" title="GitHub">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
              </span>

              <span className="social-icon" aria-label="Letterboxd" title="Letterboxd">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5.75" cy="12" r="3.9" fillOpacity="0.72" />
                  <circle cx="12" cy="12" r="3.9" fillOpacity="0.72" />
                  <circle cx="18.25" cy="12" r="3.9" fillOpacity="0.72" />
                </svg>
              </span>

              <span className="social-icon" aria-label="Spotify" title="Spotify">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm4.586 14.424a.623.623 0 0 1-.857.207c-2.348-1.435-5.304-1.76-8.785-.964a.622.622 0 1 1-.277-1.215c3.809-.87 7.076-.496 9.712 1.115a.623.623 0 0 1 .207.857zm1.224-2.722a.78.78 0 0 1-1.072.257c-2.687-1.652-6.785-2.131-9.965-1.166a.78.78 0 0 1-.453-1.493c3.632-1.102 8.147-.568 11.233 1.329a.78.78 0 0 1 .257 1.073zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.935.935 0 1 1-.543-1.79c3.532-1.072 9.404-.865 13.115 1.338a.935.935 0 0 1-.954 1.609z" />
                </svg>
              </span>
            </div>
          </div>
          <button
            type="button"
            className={`hero-wave ${handHovered ? 'is-hovered' : ''} ${isSlapping ? 'is-slapping' : ''}`}
            aria-label="High five!"
            style={
              {
                '--hf-rx': `${highFiveAngle.rx}deg`,
                '--hf-ry': `${highFiveAngle.ry}deg`,
                '--hf-rz': `${highFiveAngle.rz}deg`,
                '--hf-tx': `${highFiveAngle.tx}px`,
                '--hf-ty': `${highFiveAngle.ty}px`,
              } as CSSProperties
            }
            onMouseEnter={(e) => {
              setHandHovered(true)
              triggerHighFive(e.clientX, e.clientY)
            }}
            onMouseLeave={() => setHandHovered(false)}
            onClick={(e) => triggerHighFive(e.clientX, e.clientY)}
          >
            <svg ref={waveSvgRef} viewBox="0 0 48 48" className="wave-svg" fill="none" aria-hidden="true">
              <g className="wave-arc wave-arc-left" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round">
                <path d="M7.5 19.5a12 12 0 0 1 3-6.5" />
                <path d="M4.2 18a16 16 0 0 1 3.8-8.2" opacity="0.6" />
              </g>
              <g className="wave-arc wave-arc-right" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round">
                <path d="M40.5 19.5a12 12 0 0 0-3-6.5" />
                <path d="M43.8 18a16 16 0 0 0-3.8-8.2" opacity="0.6" />
              </g>
              {isSlapping && (
                <g key={highFiveCount} transform="translate(24 20)" className="highfive-burst">
                  <circle className="highfive-ring" cx="0" cy="0" r="12" stroke="#60a5fa" strokeWidth="2" />
                  <line className="highfive-ray" x1="0" y1="-15" x2="0" y2="-21" stroke="#FFCA3A" strokeWidth="2.2" strokeLinecap="round" />
                  <line className="highfive-ray" x1="13" y1="-10" x2="18" y2="-15" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round" />
                  <line className="highfive-ray" x1="16" y1="2" x2="22" y2="3" stroke="#FFCA3A" strokeWidth="2.2" strokeLinecap="round" />
                  <line className="highfive-ray" x1="-13" y1="-10" x2="-18" y2="-15" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round" />
                  <line className="highfive-ray" x1="-16" y1="2" x2="-22" y2="3" stroke="#FFCA3A" strokeWidth="2.2" strokeLinecap="round" />
                </g>
              )}
              <g key={isSlapping ? `slap-${highFiveCount}` : 'idle'} className="wave-hand">
                {/* Thumb */}
                <rect
                  x="9.2"
                  y="22.5"
                  width="5.2"
                  height="13.5"
                  rx="2.6"
                  transform="rotate(-38 11.8 29.2)"
                  fill="#FFCA3A"
                />
                {/* Index finger */}
                <rect
                  x="14.2"
                  y="10.2"
                  width="4.9"
                  height="17"
                  rx="2.45"
                  transform="rotate(-11 16.6 18.7)"
                  fill="#FFCA3A"
                />
                {/* Middle finger */}
                <rect
                  x="20.4"
                  y="7.8"
                  width="5.1"
                  height="19"
                  rx="2.55"
                  transform="rotate(-2 23 17.3)"
                  fill="#FFCA3A"
                />
                {/* Ring finger */}
                <rect
                  x="26.6"
                  y="9.4"
                  width="4.9"
                  height="17.8"
                  rx="2.45"
                  transform="rotate(7 29 18.3)"
                  fill="#FFCA3A"
                />
                {/* Pinky finger */}
                <rect
                  x="32"
                  y="13.8"
                  width="4.5"
                  height="14.5"
                  rx="2.25"
                  transform="rotate(17 34.2 21)"
                  fill="#FFCA3A"
                />
                {/* Palm */}
                <path
                  d="M14.2 23.5c0-2.5 2-4.5 4.5-4.5h11.6c2.8 0 5 2.2 5 5v5.2c0 6.2-4.8 11-11 11h-1.2c-5.4 0-9.6-4.1-9.6-9.5l.7-7.2z"
                  fill="#FFCA3A"
                />
                {/* Subtle finger separation creases */}
                <path
                  d="M18.6 17.5l.6 5.2M24.8 16.5l-.1 5.6M30.5 17.8l-.8 5.2M15.8 27.2c2.2.8 3.6 2.8 3.8 5.2"
                  stroke="#D99B26"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              </g>
            </svg>
          </button>
        </div>
        <div className="hero-image-frame">
          <img
            src="/snoopy.jpg"
            alt="Snoopy wearing sunglasses holding a green drink"
            className="hero-image"
          />
        </div>
      </section>

      <section className="leaflet" aria-label="Profile sections">
        <div className="leaflet-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            id="tab-about"
            aria-selected={activeTab === 'about'}
            aria-controls="panel-about"
            className={`leaflet-tab ${activeTab === 'about' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            About me
          </button>
          <button
            type="button"
            role="tab"
            id="tab-media"
            aria-selected={activeTab === 'media'}
            aria-controls="panel-media"
            className={`leaflet-tab ${activeTab === 'media' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('media')}
          >
            Favorite Media
          </button>
          <button
            type="button"
            role="tab"
            id="tab-travel"
            aria-selected={activeTab === 'travel'}
            aria-controls="panel-travel"
            className={`leaflet-tab ${activeTab === 'travel' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('travel')}
          >
            Travel
          </button>
        </div>

        <div className="leaflet-body">
          {activeTab === 'about' ? (
            <div role="tabpanel" id="panel-about" aria-labelledby="tab-about">
              <p className="leaflet-lead">
                Hey, I&apos;m Zain. This is my little corner of the internet.
              </p>
              <p className="leaflet-muted">
                More about me coming soon — edit <code>src/App.tsx</code> to write your bio.
              </p>
            </div>
          ) : activeTab === 'travel' ? (
            <div role="tabpanel" id="panel-travel" aria-labelledby="tab-travel">
              <TravelMap />
            </div>
          ) : (
            <div role="tabpanel" id="panel-media" aria-labelledby="tab-media" className="media-panel">
              <div className="media-nav" role="tablist" aria-label="Media categories">
                {MEDIA_CATEGORIES.map((cat, idx) => (
                  <Fragment key={cat}>
                    {idx > 0 && (
                      <span className="media-nav-sep" aria-hidden="true">
                        /
                      </span>
                    )}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaCategory === cat}
                      className={`media-nav-item ${mediaCategory === cat ? 'is-active' : ''}`}
                      onClick={() => setMediaCategory(cat)}
                    >
                      {MEDIA_LABELS[cat]}
                    </button>
                  </Fragment>
                ))}
              </div>

              <div className="media-stage">{renderMediaSection(mediaCategory)}</div>
            </div>
          )}
        </div>
      </section>

      <StickyNotesBoard />
      <NowPlayingWidget />
    </main>
  )
}

export default App
