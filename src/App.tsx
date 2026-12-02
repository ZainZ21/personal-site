import { useEffect, useRef, useState, type CSSProperties } from 'react'
import './App.css'
import letterboxdData from './data/letterboxd.json'

type TabId = 'about' | 'media'
type MediaCategory = 'movies' | 'games' | 'music'

type SelectedFilm = {
  title: string
  link: string
  poster?: string
  year?: number | null
  rating?: number | null
  liked?: boolean
  watchedDate?: string | null
  review?: string | null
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

function App() {
  const [activeTab, setActiveTab] = useState<TabId>('about')
  const [mediaCategory, setMediaCategory] = useState<MediaCategory>('movies')
  const [carouselStep, setCarouselStep] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(false)
  const [selectedFilm, setSelectedFilm] = useState<SelectedFilm | null>(null)
  const [displayedFilm, setDisplayedFilm] = useState<SelectedFilm | null>(null)
  const carouselRef = useRef<HTMLDivElement>(null)
  const listBlockRef = useRef<HTMLDivElement>(null)

  const moviesConnected = mediaCategory === 'movies'

  useEffect(() => {
    if (selectedFilm) {
      setDisplayedFilm(selectedFilm)
      return
    }
    const timeout = window.setTimeout(() => setDisplayedFilm(null), 280)
    return () => window.clearTimeout(timeout)
  }, [selectedFilm])

  const entryBySlug = new Map<string, (typeof letterboxdData.entries)[number]>()
  for (const entry of letterboxdData.entries) {
    const slug = getFilmSlug(entry.link)
    if (slug && !entryBySlug.has(slug)) {
      entryBySlug.set(slug, entry)
    }
  }

  useEffect(() => {
    if (activeTab !== 'media' || !moviesConnected || carouselPaused || selectedFilm) return
    const timer = window.setInterval(() => {
      setCarouselStep((prev) => (prev + 1) % CAROUSEL_STEPS)
    }, CAROUSEL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [activeTab, moviesConnected, carouselPaused, selectedFilm])

  useEffect(() => {
    if (!selectedFilm) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedFilm(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedFilm])

  useEffect(() => {
    if (activeTab !== 'media' || !moviesConnected) return
    const el = carouselRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    const target = CAROUSEL_STEPS > 1 ? (maxScroll * carouselStep) / (CAROUSEL_STEPS - 1) : 0
    el.scrollTo({ left: target, behavior: 'smooth' })
  }, [activeTab, moviesConnected, carouselStep])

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
          <span className="hero-wave" aria-hidden="true">
            <svg viewBox="0 0 48 48" className="wave-svg" fill="none">
              <g className="wave-arc wave-arc-left" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round">
                <path d="M7.5 19.5a12 12 0 0 1 3-6.5" />
                <path d="M4.2 18a16 16 0 0 1 3.8-8.2" opacity="0.6" />
              </g>
              <g className="wave-arc wave-arc-right" stroke="#60a5fa" strokeWidth="2.2" strokeLinecap="round">
                <path d="M40.5 19.5a12 12 0 0 0-3-6.5" />
                <path d="M43.8 18a16 16 0 0 0-3.8-8.2" opacity="0.6" />
              </g>
              <g className="wave-hand">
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
          </span>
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
          ) : (
            <div role="tabpanel" id="panel-media" aria-labelledby="tab-media" className="media-panel">
              <div className="media-nav" role="tablist" aria-label="Media categories">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaCategory === 'movies'}
                  className={`media-nav-item ${mediaCategory === 'movies' ? 'is-active' : ''}`}
                  onClick={() => setMediaCategory('movies')}
                >
                  Movies
                </button>
                <span className="media-nav-sep" aria-hidden="true">/</span>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaCategory === 'games'}
                  className={`media-nav-item ${mediaCategory === 'games' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMediaCategory('games')
                    setSelectedFilm(null)
                  }}
                >
                  Video Games
                </button>
                <span className="media-nav-sep" aria-hidden="true">/</span>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaCategory === 'music'}
                  className={`media-nav-item ${mediaCategory === 'music' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMediaCategory('music')
                    setSelectedFilm(null)
                  }}
                >
                  Music
                </button>
              </div>

              {moviesConnected && (
                <div key="movies" className="media-section">
                  {letterboxdData.lists.map((list) => (
                    <div
                      key={list.id}
                      ref={listBlockRef}
                      className="lb-list-block"
                      onMouseEnter={() => setCarouselPaused(true)}
                      onMouseLeave={() => setCarouselPaused(false)}
                    >
                      <a href={list.link} target="_blank" rel="noreferrer" className="lb-list-title">
                        {list.title} ↗
                      </a>
                      <div className="lb-carousel" ref={carouselRef}>
                        {list.films.map((film) => {
                          const slug = getFilmSlug(film.link)
                          const matchedEntry = slug ? entryBySlug.get(slug) : undefined
                          const poster =
                            ('poster' in film && typeof film.poster === 'string' ? film.poster : undefined) ??
                            matchedEntry?.poster ??
                            undefined
                          const review =
                            (slug && CUSTOM_REVIEWS[slug]) || matchedEntry?.review || null

                          return (
                            <button
                              key={film.link}
                              type="button"
                              className={`lb-carousel-card ${selectedFilm?.title === film.title ? 'is-selected' : ''}`}
                              aria-expanded={selectedFilm?.title === film.title}
                              onClick={(e) => {
                                const cardRect = e.currentTarget.getBoundingClientRect()
                                const containerRect = listBlockRef.current?.getBoundingClientRect()
                                let caretX = 74
                                if (containerRect) {
                                  const rawX = cardRect.left + cardRect.width / 2 - containerRect.left
                                  caretX = Math.max(28, Math.min(containerRect.width - 28, rawX))
                                }
                                setSelectedFilm((prev) =>
                                  prev?.title === film.title
                                    ? null
                                    : {
                                        title: film.title,
                                        link: matchedEntry?.link ?? film.link,
                                        poster,
                                        year: matchedEntry?.filmYear,
                                        rating: matchedEntry?.rating,
                                        liked: matchedEntry?.liked,
                                        watchedDate: matchedEntry?.watchedDate,
                                        review,
                                        caretX,
                                      },
                                )
                              }}
                            >
                              {poster ? (
                                <img
                                  src={poster}
                                  alt={`${film.title} poster`}
                                  className="lb-carousel-poster"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="lb-carousel-poster lb-carousel-fallback">
                                  {film.title}
                                </div>
                              )}
                              <span className="lb-carousel-caption">{film.title}</span>
                            </button>
                          )
                        })}
                      </div>

                      <div className={`film-review-collapse ${selectedFilm ? 'is-open' : ''}`}>
                        <div className="film-review-collapse-inner">
                          {displayedFilm && (
                            <div
                              className="film-review-box"
                              role="region"
                              aria-labelledby="film-review-title"
                              style={{ '--caret-x': `${displayedFilm.caretX ?? 74}px` } as CSSProperties}
                            >
                              <button
                                type="button"
                                className="film-review-close"
                                aria-label="Close review"
                                onClick={() => setSelectedFilm(null)}
                              >
                                ×
                              </button>

                              <div key={displayedFilm.title} className="film-review-content">
                                <div className="film-review-left">
                                  <div className="film-review-header film-stagger-1">
                                    <h3 id="film-review-title" className="film-review-title">
                                      {displayedFilm.title}
                                    </h3>
                                    {displayedFilm.year && (
                                      <span className="film-review-year">{displayedFilm.year}</span>
                                    )}
                                  </div>

                                  {(displayedFilm.rating != null ||
                                    displayedFilm.liked ||
                                    displayedFilm.watchedDate) && (
                                    <div className="film-review-meta film-stagger-2">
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
                                    <p className="film-review-empty film-stagger-3">
                                      No review written yet.
                                    </p>
                                  )}

                                  <a
                                    href={displayedFilm.link}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="film-review-link film-stagger-4"
                                  >
                                    View on Letterboxd ↗
                                  </a>
                                </div>

                                {displayedFilm.poster && (
                                  <div className="film-review-right">
                                    <div className="film-review-poster-wrap">
                                      <img
                                        src={displayedFilm.poster}
                                        alt={`${displayedFilm.title} poster`}
                                        className="film-review-poster"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="lb-notches" role="tablist" aria-label="Carousel pages">
                        {Array.from({ length: CAROUSEL_STEPS }).map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`lb-notch ${carouselStep === idx ? 'is-active' : ''} ${carouselPaused || selectedFilm ? 'is-paused' : ''}`}
                            aria-label={`Slide ${idx + 1} of ${CAROUSEL_STEPS}`}
                            aria-current={carouselStep === idx ? 'true' : undefined}
                            onClick={() => setCarouselStep(idx)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}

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
                </div>
              )}

              {mediaCategory === 'games' && (
                <div key="games" className="media-section">
                  <div className="lb-subsection">
                    <h3 className="lb-list-title">All-Time Favorites</h3>
                    <div className="lb-favorites-grid" aria-label="Favorite video games coming soon">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="lb-favorite-placeholder">
                          <span>Soon</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {mediaCategory === 'music' && (
                <div key="music" className="media-section">
                  <div className="lb-subsection">
                    <h3 className="lb-list-title">Favorite Albums</h3>
                    <div className="lb-favorites-grid" aria-label="Favorite albums coming soon">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="lb-favorite-placeholder lb-favorite-placeholder--square">
                          <span>Soon</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default App
