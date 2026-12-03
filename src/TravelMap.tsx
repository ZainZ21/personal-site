import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { geoDistance, geoOrthographic, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import worldAtlas from 'world-atlas/countries-110m.json'
import rawTravelData from './data/travel.json'
import { TravelLandmarkIcon } from './TravelLandmarks'

export interface TravelPhoto {
  url: string
  caption?: string
}

export interface TravelPlace {
  id: string
  city: string
  country: string
  isoNumeric: string
  coords: [number, number]
  date?: string
  note?: string
  photos?: TravelPhoto[]
}

const travelData = rawTravelData as unknown as TravelPlace[]

const DESKTOP_WIDTH = 760
const DESKTOP_HEIGHT = 440
const DESKTOP_RADIUS = 192

const MOBILE_WIDTH = 440
const MOBILE_HEIGHT = 440
const MOBILE_RADIUS = 184

const MIN_ZOOM = 0.85
const MAX_ZOOM = 4.2
const DEFAULT_ROTATION: [number, number] = [98, -36]

interface GlobeCamera {
  lambda: number
  phi: number
  zoom: number
  offsetX: number
}

type LabelSide = 'top' | 'bottom' | 'left' | 'right'

const LABEL_SIDES: Record<string, LabelSide> = {
  seattle: 'left',
  oregon: 'right',
  california: 'left',
  florida: 'right',
  nyc: 'right',
  hawaii: 'bottom',
  'south-korea': 'right',
  vietnam: 'bottom',
  pakistan: 'bottom',
  turkey: 'top',
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + 540) % 360) - 180
  if (diff < -180) diff += 360
  return diff
}

function useIsMobile(maxWidth = 640) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= maxWidth : false,
  )

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`)
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [maxWidth])

  return isMobile
}

export function TravelMap() {
  const isMobile = useIsMobile(640)
  const [selected, setSelected] = useState<TravelPlace | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<TravelPhoto | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [sheetDragY, setSheetDragY] = useState(0)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetEl, setSheetEl] = useState<HTMLElement | null>(null)
  const [camera, setCamera] = useState<GlobeCamera>({
    lambda: DEFAULT_ROTATION[0],
    phi: DEFAULT_ROTATION[1],
    zoom: 1,
    offsetX: 0,
  })

  const svgRef = useRef<SVGSVGElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const cameraRef = useRef(camera)
  cameraRef.current = camera
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  const animRafRef = useRef<number | null>(null)
  const inertiaRafRef = useRef<number | null>(null)
  const touchFrameRef = useRef<number | null>(null)
  const isHoveringGlobeRef = useRef(false)
  const isDraggingRef = useRef(false)
  const mouseDragRef = useRef<{
    startX: number
    startY: number
    startLambda: number
    startPhi: number
    moved: boolean
  } | null>(null)

  const cancelAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current)
      animRafRef.current = null
    }
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current)
      inertiaRafRef.current = null
    }
    if (touchFrameRef.current !== null) {
      cancelAnimationFrame(touchFrameRef.current)
      touchFrameRef.current = null
    }
  }, [])

  const animateCameraTo = useCallback(
    (target: Partial<GlobeCamera>, duration = 720) => {
      cancelAnimation()
      const start = { ...cameraRef.current }
      const endLambda =
        target.lambda !== undefined
          ? start.lambda + shortestAngleDelta(start.lambda, target.lambda)
          : start.lambda
      const endPhi = target.phi ?? start.phi
      const endZoom = target.zoom ?? start.zoom
      const endOffsetX = target.offsetX ?? start.offsetX

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reducedMotion || duration <= 0) {
        setCamera({
          lambda: ((endLambda + 540) % 360) - 180,
          phi: endPhi,
          zoom: endZoom,
          offsetX: endOffsetX,
        })
        return
      }

      const startTime = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration)
        const eased = 1 - Math.pow(1 - t, 3)
        const nextLambda = start.lambda + (endLambda - start.lambda) * eased
        setCamera({
          lambda: ((nextLambda + 540) % 360) - 180,
          phi: start.phi + (endPhi - start.phi) * eased,
          zoom: start.zoom + (endZoom - start.zoom) * eased,
          offsetX: start.offsetX + (endOffsetX - start.offsetX) * eased,
        })
        if (t < 1) {
          animRafRef.current = requestAnimationFrame(step)
        } else {
          animRafRef.current = null
        }
      }
      animRafRef.current = requestAnimationFrame(step)
    },
    [cancelAnimation],
  )

  useEffect(() => () => cancelAnimation(), [cancelAnimation])

  // Trigger clean CSS transition entrance for the mobile sheet without forwards animation blocking drag
  useEffect(() => {
    if (!selected || !isMobile) {
      setSheetOpen(false)
      return
    }
    const raf = requestAnimationFrame(() => setSheetOpen(true))
    return () => cancelAnimationFrame(raf)
  }, [selected, isMobile])

  const selectPlace = useCallback(
    (place: TravelPlace | null) => {
      setSelected(place)
      setLightboxPhoto(null)
      setSheetDragY(0)
      if (!place) {
        animateCameraTo({ zoom: 1, offsetX: 0 }, 560)
        return
      }
      const isNarrow = window.innerWidth <= 640
      if (isNarrow && stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect()
        if (rect.top < 12 || rect.bottom > window.innerHeight * 0.62) {
          stageRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }
      animateCameraTo(
        {
          lambda: -place.coords[0],
          phi: -place.coords[1],
          zoom: isNarrow ? 1.8 : 2.25,
          offsetX: isNarrow ? 0 : -135,
        },
        760,
      )
    },
    [animateCameraTo],
  )

  const selectPlaceRef = useRef(selectPlace)
  selectPlaceRef.current = selectPlace

  const stepPlace = useCallback(
    (delta: number) => {
      if (!selected || travelData.length === 0) return
      const idx = travelData.findIndex((p) => p.id === selected.id)
      if (idx === -1) return
      const nextIdx = (idx + delta + travelData.length) % travelData.length
      selectPlace(travelData[nextIdx])
    },
    [selected, selectPlace],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) {
          setLightboxPhoto(null)
        } else if (selected) {
          selectPlace(null)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxPhoto, selected, selectPlace])

  // Swipe-to-dismiss on the mobile place bottom sheet
  useEffect(() => {
    if (!sheetEl || !isMobile) return

    let touchStartY: number | null = null
    let touchStartTime = 0
    let isSwiping = false
    let currentDragY = 0

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, .travel-photos-row')) return
      touchStartY = e.touches[0].clientY
      touchStartTime = Date.now()
      isSwiping = false
      currentDragY = 0
    }

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null || e.touches.length !== 1) return
      const dy = e.touches[0].clientY - touchStartY
      if (!isSwiping) {
        if (dy > 6 && sheetEl.scrollTop <= 0) {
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
        currentDragY = Math.max(0, dy)
        setSheetDragY(currentDragY)
      }
    }

    const onTouchEnd = () => {
      if (isSwiping) {
        const elapsed = Math.max(1, Date.now() - touchStartTime)
        const velocity = currentDragY / elapsed
        const shouldClose = currentDragY > 60 || (currentDragY > 22 && velocity > 0.4)
        setSheetDragY(0)
        if (shouldClose) selectPlaceRef.current(null)
      }
      touchStartY = null
      isSwiping = false
      currentDragY = 0
    }

    sheetEl.addEventListener('touchstart', onTouchStart, { passive: true })
    sheetEl.addEventListener('touchmove', onTouchMove, { passive: false })
    sheetEl.addEventListener('touchend', onTouchEnd, { passive: true })
    sheetEl.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      sheetEl.removeEventListener('touchstart', onTouchStart)
      sheetEl.removeEventListener('touchmove', onTouchMove)
      sheetEl.removeEventListener('touchend', onTouchEnd)
      sheetEl.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [sheetEl, isMobile])

  // Native multi-touch spin, pinch-to-zoom, tap-on-pin, double-tap & inertia on the globe SVG
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return

    let mode: 'none' | 'drag' | 'pinch' = 'none'
    let startX = 0
    let startY = 0
    let lastX = 0
    let lastY = 0
    let lastTime = 0
    let vx = 0
    let vy = 0
    let moved = false
    let tappedPinId: string | null = null
    let pinchStartDist = 0
    let pinchStartZoom = 1
    let lastTap: { time: number; x: number; y: number } | null = null
    let pendingCam: GlobeCamera | null = null

    const flushCam = () => {
      touchFrameRef.current = null
      if (pendingCam) {
        const next = pendingCam
        pendingCam = null
        cameraRef.current = next
        setCamera(next)
      }
    }

    const scheduleCam = (next: GlobeCamera) => {
      pendingCam = next
      cameraRef.current = next
      if (touchFrameRef.current === null) {
        touchFrameRef.current = requestAnimationFrame(flushCam)
      }
    }

    const startInertia = (initVx: number, initVy: number) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      let curVx = Math.max(-2.0, Math.min(2.0, initVx))
      let curVy = Math.max(-1.4, Math.min(1.4, initVy))
      if (Math.hypot(curVx, curVy) < 0.08) return

      const step = () => {
        curVx *= 0.92
        curVy *= 0.92
        if (Math.hypot(curVx, curVy) < 0.02) {
          inertiaRafRef.current = null
          return
        }
        const cur = cameraRef.current
        const sens = 0.48 / Math.max(1, cur.zoom)
        const next: GlobeCamera = {
          ...cur,
          lambda: ((cur.lambda + curVx * 14 * sens + 540) % 360) - 180,
          phi: Math.max(-72, Math.min(72, cur.phi - curVy * 14 * sens)),
        }
        cameraRef.current = next
        setCamera(next)
        inertiaRafRef.current = requestAnimationFrame(step)
      }
      inertiaRafRef.current = requestAnimationFrame(step)
    }

    const onTouchStart = (e: TouchEvent) => {
      cancelAnimation()
      isDraggingRef.current = true
      setIsDragging(true)

      if (e.touches.length === 2) {
        mode = 'pinch'
        moved = true
        tappedPinId = null
        const t0 = e.touches[0]
        const t1 = e.touches[1]
        pinchStartDist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY))
        pinchStartZoom = cameraRef.current.zoom
        return
      }

      if (e.touches.length === 1) {
        mode = 'drag'
        const t = e.touches[0]
        startX = lastX = t.clientX
        startY = lastY = t.clientY
        lastTime = performance.now()
        vx = 0
        vy = 0
        moved = false
        const target = e.target as Element | null
        const pinEl = target?.closest('.globe-pin') as HTMLElement | null
        tappedPinId = pinEl?.dataset.placeId ?? null
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'none') return
      e.preventDefault()

      if (e.touches.length === 2) {
        const t0 = e.touches[0]
        const t1 = e.touches[1]
        const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY))
        if (mode !== 'pinch') {
          mode = 'pinch'
          moved = true
          tappedPinId = null
          pinchStartDist = dist
          pinchStartZoom = cameraRef.current.zoom
          return
        }
        const nextZoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, pinchStartZoom * (dist / pinchStartDist)),
        )
        scheduleCam({ ...cameraRef.current, zoom: nextZoom })
        return
      }

      if (e.touches.length === 1 && mode === 'drag') {
        const t = e.touches[0]
        if (!moved && Math.hypot(t.clientX - startX, t.clientY - startY) > 8) {
          moved = true
          tappedPinId = null
        }
        const dx = t.clientX - lastX
        const dy = t.clientY - lastY
        const now = performance.now()
        const dt = Math.max(4, now - lastTime)
        vx = vx * 0.45 + (dx / dt) * 0.55
        vy = vy * 0.45 + (dy / dt) * 0.55
        lastX = t.clientX
        lastY = t.clientY
        lastTime = now

        const cur = cameraRef.current
        const sens = 0.48 / Math.max(1, cur.zoom)
        scheduleCam({
          ...cur,
          lambda: ((cur.lambda + dx * sens + 540) % 360) - 180,
          phi: Math.max(-72, Math.min(72, cur.phi - dy * sens)),
        })
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      // Flush any pending frame before handling release
      if (pendingCam) {
        const next = pendingCam
        pendingCam = null
        setCamera(next)
      }

      if (e.touches.length === 1) {
        // Transition cleanly from 2-finger pinch back to 1-finger drag
        mode = 'drag'
        const t = e.touches[0]
        startX = lastX = t.clientX
        startY = lastY = t.clientY
        lastTime = performance.now()
        vx = 0
        vy = 0
        moved = true
        tappedPinId = null
        return
      }

      if (e.touches.length === 0) {
        const prevMode = mode
        mode = 'none'
        isDraggingRef.current = false
        setIsDragging(false)

        if (prevMode === 'drag') {
          if (moved) {
            if (performance.now() - lastTime < 80) {
              startInertia(vx, vy)
            }
          } else if (tappedPinId) {
            e.preventDefault()
            const place = travelData.find((p) => p.id === tappedPinId) ?? null
            if (place) {
              const isSame = selectedRef.current?.id === place.id
              selectPlaceRef.current(isSame ? null : place)
            }
          } else {
            // Double-tap on globe toggles zoom
            const now = Date.now()
            if (
              lastTap &&
              now - lastTap.time < 300 &&
              Math.hypot(startX - lastTap.x, startY - lastTap.y) < 32
            ) {
              lastTap = null
              const nextZoom = cameraRef.current.zoom > 1.35 ? 1 : 2.0
              animateCameraTo({ zoom: nextZoom }, 320)
            } else {
              lastTap = { time: now, x: startX, y: startY }
            }
          }
        }
        tappedPinId = null
      }
    }

    svg.addEventListener('touchstart', onTouchStart, { passive: true })
    svg.addEventListener('touchmove', onTouchMove, { passive: false })
    svg.addEventListener('touchend', onTouchEnd, { passive: false })
    svg.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      svg.removeEventListener('touchstart', onTouchStart)
      svg.removeEventListener('touchmove', onTouchMove)
      svg.removeEventListener('touchend', onTouchEnd)
      svg.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [cancelAnimation, animateCameraTo])

  // Gentle idle globe drift when unselected and at default zoom
  useEffect(() => {
    if (selected) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let rafId = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(48, now - last)
      last = now
      if (
        !isDraggingRef.current &&
        !isHoveringGlobeRef.current &&
        animRafRef.current === null &&
        inertiaRafRef.current === null &&
        cameraRef.current.zoom <= 1.05
      ) {
        setCamera((prev) => ({
          ...prev,
          lambda: ((prev.lambda + dt * 0.0045 + 540) % 360) - 180,
        }))
      }
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [selected])

  // Mouse wheel zoom (desktop)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      cancelAnimation()
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
      setCamera((prev) => ({
        ...prev,
        zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor)),
      }))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [cancelAnimation])

  const zoomBy = (factor: number) => {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cameraRef.current.zoom * factor))
    animateCameraTo({ zoom: nextZoom }, 240)
  }

  const resetGlobe = () => {
    setSelected(null)
    setLightboxPhoto(null)
    setSheetDragY(0)
    animateCameraTo(
      {
        lambda: DEFAULT_ROTATION[0],
        phi: DEFAULT_ROTATION[1],
        zoom: 1,
        offsetX: 0,
      },
      620,
    )
  }

  // Desktop mouse-only pointer drag (touch is handled natively above)
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== 'mouse') return
    const target = e.target as HTMLElement
    if (target.closest('.globe-pin')) return
    cancelAnimation()
    e.currentTarget.setPointerCapture(e.pointerId)
    isDraggingRef.current = true
    setIsDragging(true)
    mouseDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startLambda: cameraRef.current.lambda,
      startPhi: cameraRef.current.phi,
      moved: false,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== 'mouse') return
    const drag = mouseDragRef.current
    if (!drag) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true
    const sensitivity = 0.36 / Math.max(1, cameraRef.current.zoom)
    const nextLambda = ((drag.startLambda + dx * sensitivity + 540) % 360) - 180
    const nextPhi = Math.max(-72, Math.min(72, drag.startPhi - dy * sensitivity))
    setCamera((prev) => ({ ...prev, lambda: nextLambda, phi: nextPhi }))
  }

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== 'mouse') return
    mouseDragRef.current = null
    isDraggingRef.current = false
    setIsDragging(false)
  }

  const countries = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>
    const fc = feature(topo, topo.objects.countries)
    return fc.features.filter((f) => String(f.id) !== '010')
  }, [])

  const visitedCountryIds = useMemo(
    () => new Set(travelData.map((p) => p.isoNumeric)),
    [],
  )

  const uniqueCountries = useMemo(
    () => new Set(travelData.map((p) => p.country)).size,
    [],
  )

  const svgWidth = isMobile ? MOBILE_WIDTH : DESKTOP_WIDTH
  const svgHeight = isMobile ? MOBILE_HEIGHT : DESKTOP_HEIGHT
  const baseRadius = isMobile ? MOBILE_RADIUS : DESKTOP_RADIUS

  const cx = svgWidth / 2 + (isMobile ? 0 : camera.offsetX)
  const cy = svgHeight / 2
  const radius = baseRadius * camera.zoom

  const projection = useMemo(
    () =>
      geoOrthographic()
        .scale(radius)
        .translate([cx, cy])
        .rotate([camera.lambda, camera.phi])
        .clipAngle(90),
    [radius, cx, cy, camera.lambda, camera.phi],
  )

  const pathGen = useMemo(() => geoPath(projection), [projection])

  const countryPaths = useMemo(
    () =>
      countries.map((country, idx) => ({
        key: `${String(country.id ?? '')}-${idx}`,
        isVisited: visitedCountryIds.has(String(country.id ?? '')),
        d: pathGen(country) ?? '',
      })),
    [countries, visitedCountryIds, pathGen],
  )

  const centerGeo: [number, number] = [-camera.lambda, -camera.phi]
  const visiblePins = useMemo(() => {
    return travelData
      .map((place) => {
        const dist = geoDistance(place.coords, centerGeo)
        if (dist > Math.PI / 2 - 0.03) return null
        const pt = projection(place.coords)
        if (!pt) return null
        const edgeFade = dist > Math.PI / 2 - 0.25 ? Math.max(0, (Math.PI / 2 - dist) / 0.25) : 1
        return { place, x: pt[0], y: pt[1], opacity: edgeFade }
      })
      .filter((p): p is { place: TravelPlace; x: number; y: number; opacity: number } => p !== null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projection, camera.lambda, camera.phi])

  const isMovedFromDefault =
    selected !== null || Math.abs(camera.zoom - 1) > 0.04 || Math.abs(camera.offsetX) > 1

  const photos = selected?.photos ?? []

  return (
    <div className="travel-panel">
      <div className="travel-header">
        <div>
          <h3 className="lb-list-title travel-title">Places I&apos;ve Been</h3>
          <p className="travel-stats">
            {travelData.length} {travelData.length === 1 ? 'place' : 'places'} · {uniqueCountries}{' '}
            {uniqueCountries === 1 ? 'country' : 'countries'} ·{' '}
            {isMobile ? 'drag to spin · pinch to zoom' : 'drag to spin, scroll to zoom'}
          </p>
        </div>
        <div className="travel-zoom-controls" aria-label="Globe zoom controls">
          {isMovedFromDefault && (
            <button
              type="button"
              className="travel-zoom-reset"
              aria-label="Reset globe view"
              onClick={resetGlobe}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className="travel-zoom-btn"
            aria-label="Zoom out"
            disabled={camera.zoom <= MIN_ZOOM + 0.01}
            onClick={() => zoomBy(1 / 1.32)}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M3.5 8h9" />
            </svg>
          </button>
          <button
            type="button"
            className="travel-zoom-btn"
            aria-label="Zoom in"
            disabled={camera.zoom >= MAX_ZOOM - 0.01}
            onClick={() => zoomBy(1.32)}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M8 3.5v9M3.5 8h9" />
            </svg>
          </button>
        </div>
      </div>

      {/* Clean borderless quick-jump city strip on mobile */}
      {isMobile && (
        <div className="travel-mobile-nav" role="list" aria-label="Visited places">
          {travelData.map((place) => {
            const active = selected?.id === place.id
            return (
              <button
                key={place.id}
                type="button"
                role="listitem"
                className={`travel-mobile-nav-item ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => selectPlace(active ? null : place)}
              >
                {place.city}
              </button>
            )
          })}
        </div>
      )}

      <div
        ref={stageRef}
        className={`travel-globe-stage ${camera.zoom > 1.18 ? 'is-zoomed-in' : ''}`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={`travel-globe-svg ${isDragging ? 'is-dragging' : ''}`}
          role="img"
          aria-label="Interactive 3D globe with pinned places Zain has visited"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseEnter={() => {
            isHoveringGlobeRef.current = true
          }}
          onMouseLeave={() => {
            isHoveringGlobeRef.current = false
          }}
        >
          <defs>
            <radialGradient id="globe-ocean" cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="var(--globe-ocean-light)" />
              <stop offset="65%" stopColor="var(--globe-ocean-mid)" />
              <stop offset="100%" stopColor="var(--globe-ocean-deep)" />
            </radialGradient>
            <radialGradient id="globe-sheen" cx="30%" cy="24%" r="55%">
              <stop offset="0%" stopColor="var(--globe-sheen)" stopOpacity="0.09" />
              <stop offset="100%" stopColor="var(--globe-sheen)" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Ocean sphere */}
          <circle cx={cx} cy={cy} r={radius} fill="url(#globe-ocean)" className="globe-sphere" />

          {/* Countries */}
          <g className="globe-countries">
            {countryPaths.map((c) =>
              c.d ? (
                <path
                  key={c.key}
                  d={c.d}
                  className={`globe-country ${c.isVisited ? 'is-visited' : ''}`}
                />
              ) : null,
            )}
          </g>

          {/* Subtle top-left specular sheen & hairline rim */}
          <circle cx={cx} cy={cy} r={radius} fill="url(#globe-sheen)" pointerEvents="none" />
          <circle cx={cx} cy={cy} r={radius} fill="none" className="globe-rim" pointerEvents="none" />

          {/* High-detail landmark markers with clean pill-free map labels */}
          <g className="globe-pins">
            {visiblePins.map(({ place, x, y, opacity }) => {
              const isSelected = selected?.id === place.id
              const isHovered = hoveredId === place.id
              const side: LabelSide = LABEL_SIDES[place.id] ?? 'top'
              const iconSize = isMobile ? 30 : 28
              let labelX = 0
              let labelY = -iconSize - 6
              let textAnchor: 'start' | 'middle' | 'end' = 'middle'
              const isFlag =
                place.id === 'south-korea' ||
                place.id === 'vietnam' ||
                place.id === 'pakistan' ||
                place.id === 'turkey'
              if (side === 'left') {
                labelX = -(iconSize / 2 + 2)
                labelY = -iconSize * 0.35
                textAnchor = 'end'
              } else if (side === 'right') {
                labelX = isFlag ? iconSize * 0.82 + 3 : iconSize / 2 + 2
                labelY = -iconSize * 0.35
                textAnchor = 'start'
              } else if (side === 'bottom') {
                labelX = 0
                labelY = 13
                textAnchor = 'middle'
              }

              return (
                <g
                  key={place.id}
                  data-place-id={place.id}
                  transform={`translate(${x} ${y})`}
                  style={{ opacity }}
                  className={`globe-pin ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${place.city}, ${place.country}`}
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    e.stopPropagation()
                    selectPlace(isSelected ? null : place)
                  }}
                  onMouseEnter={() => setHoveredId(place.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      selectPlace(isSelected ? null : place)
                    }
                  }}
                >
                  {/* Generous invisible hit area */}
                  <circle cx="0" cy={-iconSize * 0.45} r={isMobile ? 24 : 20} fill="transparent" />

                  {/* Slow radar pulse when selected */}
                  {isSelected && <circle cx="0" cy="0" r={isMobile ? 10 : 8} className="globe-pin-beacon" />}

                  {/* Tiny crisp surface anchor dot */}
                  <circle cx="0" cy="0" r="2.2" className="globe-pin-dot" />

                  {/* High-detail landmark illustration */}
                  <g className="globe-pin-landmark">
                    <TravelLandmarkIcon id={place.id} size={iconSize} />
                  </g>

                  {/* Clean pill-free floating city label */}
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={textAnchor}
                    className="globe-pin-label"
                  >
                    {place.city}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>

        {selected && !isMobile && (
          <aside
            className="travel-info-overlay"
            role="region"
            aria-label={`${selected.city}, ${selected.country}`}
          >
            <button
              type="button"
              className="film-review-close"
              aria-label="Close place details"
              onClick={() => selectPlace(null)}
            >
              ×
            </button>
            {(selected.country !== selected.city || selected.date) && (
              <div className="travel-info-eyebrow">
                {selected.country !== selected.city && <span>{selected.country}</span>}
                {selected.country !== selected.city && selected.date && (
                  <span aria-hidden="true">·</span>
                )}
                {selected.date && <span>{selected.date}</span>}
              </div>
            )}
            <h4 className="travel-info-city">{selected.city}</h4>
            {selected.note && <p className="travel-detail-note">{selected.note}</p>}
          </aside>
        )}
      </div>

      {/* Desktop photos strip */}
      {selected && !isMobile && (
        <div className="travel-photos-strip" aria-label={`Photos from ${selected.city}`}>
          <div className="travel-photos-header">
            <span className="travel-photos-title">Photos from {selected.city}</span>
            {photos.length > 0 && (
              <span className="travel-photos-count">
                {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
              </span>
            )}
          </div>

          {photos.length > 0 ? (
            <div className="travel-photos-row">
              {photos.map((photo, idx) => (
                <button
                  key={`${photo.url}-${idx}`}
                  type="button"
                  className="travel-photo-card"
                  onClick={() => setLightboxPhoto(photo)}
                >
                  <img
                    src={photo.url}
                    alt={photo.caption || `${selected.city} photo ${idx + 1}`}
                    loading="lazy"
                  />
                  {photo.caption && <span className="travel-photo-caption">{photo.caption}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="travel-photos-empty">
              <span>No photos added for {selected.city} yet</span>
            </div>
          )}
        </div>
      )}

      {/* Mobile native floating bottom sheet (keeps globe visible above!) */}
      {selected && isMobile && (
        <aside
          ref={setSheetEl}
          className={`travel-mobile-sheet ${sheetOpen ? 'is-open' : ''} ${sheetDragY > 0 ? 'is-swiping' : ''}`}
          role="region"
          aria-label={`${selected.city}, ${selected.country}`}
          style={{ '--sheet-drag-y': `${sheetDragY}px` } as CSSProperties}
        >
          <div className="travel-mobile-sheet-handle" aria-hidden="true" />
          <div className="travel-mobile-sheet-top">
            <div className="travel-mobile-sheet-heading">
              {(selected.country !== selected.city || selected.date) && (
                <div className="travel-info-eyebrow">
                  {selected.country !== selected.city && <span>{selected.country}</span>}
                  {selected.country !== selected.city && selected.date && (
                    <span aria-hidden="true">·</span>
                  )}
                  {selected.date && <span>{selected.date}</span>}
                </div>
              )}
              <h4 className="travel-info-city">{selected.city}</h4>
            </div>
            <div className="travel-mobile-sheet-actions">
              <button
                type="button"
                className="travel-sheet-icon-btn"
                aria-label="Previous place"
                onClick={() => stepPlace(-1)}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10 3.5L5.5 8 10 12.5" />
                </svg>
              </button>
              <button
                type="button"
                className="travel-sheet-icon-btn"
                aria-label="Next place"
                onClick={() => stepPlace(1)}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 3.5L10.5 8 6 12.5" />
                </svg>
              </button>
              <button
                type="button"
                className="travel-sheet-icon-btn"
                aria-label="Close place details"
                onClick={() => selectPlace(null)}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            </div>
          </div>

          {selected.note && <p className="travel-detail-note">{selected.note}</p>}

          <div className="travel-mobile-sheet-photos">
            {photos.length > 0 ? (
              <div className="travel-photos-row">
                {photos.map((photo, idx) => (
                  <button
                    key={`${photo.url}-${idx}`}
                    type="button"
                    className="travel-photo-card"
                    onClick={() => setLightboxPhoto(photo)}
                  >
                    <img
                      src={photo.url}
                      alt={photo.caption || `${selected.city} photo ${idx + 1}`}
                      loading="lazy"
                    />
                    {photo.caption && <span className="travel-photo-caption">{photo.caption}</span>}
                  </button>
                ))}
              </div>
            ) : (
              <div className="travel-photos-empty">
                <span>No photos added for {selected.city} yet</span>
              </div>
            )}
          </div>
        </aside>
      )}

      {lightboxPhoto && (
        <div
          className="travel-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="travel-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="travel-lightbox-close"
              aria-label="Close photo"
              onClick={() => setLightboxPhoto(null)}
            >
              ×
            </button>
            <img src={lightboxPhoto.url} alt={lightboxPhoto.caption || selected?.city || 'Travel photo'} />
            {lightboxPhoto.caption && <p className="travel-lightbox-caption">{lightboxPhoto.caption}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
