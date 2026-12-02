import { useEffect, useRef, useState } from 'react'
import './App.css'
import letterboxdData from './data/letterboxd.json'

type TabId = 'about' | 'media'

const CAROUSEL_STEPS = 3
const CAROUSEL_INTERVAL_MS = 4000

function getFilmSlug(url: string) {
  const match = url.match(/\/film\/([^/]+)\//)
  return match ? match[1] : null
}

function App() {
  const [activeTab, setActiveTab] = useState<TabId>('about')
  const [carouselStep, setCarouselStep] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(false)
  const carouselRef = useRef<HTMLDivElement>(null)

  const posterBySlug = new Map<string, string>()
  for (const entry of letterboxdData.entries) {
    const slug = getFilmSlug(entry.link)
    if (slug && entry.poster && !posterBySlug.has(slug)) {
      posterBySlug.set(slug, entry.poster)
    }
  }

  useEffect(() => {
    if (activeTab !== 'media' || carouselPaused) return
    const timer = window.setInterval(() => {
      setCarouselStep((prev) => (prev + 1) % CAROUSEL_STEPS)
    }, CAROUSEL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [activeTab, carouselPaused])

  useEffect(() => {
    if (activeTab !== 'media') return
    const el = carouselRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    const target = CAROUSEL_STEPS > 1 ? (maxScroll * carouselStep) / (CAROUSEL_STEPS - 1) : 0
    el.scrollTo({ left: target, behavior: 'smooth' })
  }, [activeTab, carouselStep])

  return (
    <main className="page">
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
              {letterboxdData.lists.map((list) => (
                <div
                  key={list.id}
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
                      const poster =
                        ('poster' in film && typeof film.poster === 'string' ? film.poster : undefined) ??
                        (slug ? posterBySlug.get(slug) : undefined)
                      return (
                        <a
                          key={film.link}
                          href={film.link}
                          target="_blank"
                          rel="noreferrer"
                          className="lb-carousel-card"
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
                        </a>
                      )
                    })}
                  </div>
                  <div className="lb-notches" role="tablist" aria-label="Carousel pages">
                    {Array.from({ length: CAROUSEL_STEPS }).map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`lb-notch ${carouselStep === idx ? 'is-active' : ''} ${carouselPaused ? 'is-paused' : ''}`}
                        aria-label={`Slide ${idx + 1} of ${CAROUSEL_STEPS}`}
                        aria-current={carouselStep === idx ? 'true' : undefined}
                        onClick={() => setCarouselStep(idx)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default App
