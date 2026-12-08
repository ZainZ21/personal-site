import { useEffect, useMemo, useRef, useState } from 'react'
import { geoAlbersUsa, geoCentroid, geoContains, geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import worldAtlas from 'world-atlas/countries-110m.json'
import usAtlas from 'us-atlas/states-10m.json'
import { searchPlaces, type PlaceSearchResult } from './adminSearch'

const MAP_W = 640
const MAP_H = 340

interface GeoNameProps {
  name?: string
}

export interface MapPickResult {
  coords: [number, number]
  country?: string
  city?: string
  isoNumeric?: string
}

export function AdminMapPicker({
  coords,
  isoNumeric,
  selectedName,
  onPick,
}: {
  coords: [number, number]
  isoNumeric: string
  selectedName?: string
  onPick: (result: MapPickResult) => void
}) {
  const [mapMode, setMapMode] = useState<'world' | 'us'>(() =>
    isoNumeric === '840' ? 'us' : 'world',
  )
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const world = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<GeoNameProps> }>
    const fc = feature(topo, topo.objects.countries)
    const filtered = {
      ...fc,
      features: fc.features.filter((f) => String(f.id) !== '010'),
    }
    const proj = geoNaturalEarth1().fitExtent(
      [
        [6, 6],
        [MAP_W - 6, MAP_H - 6],
      ],
      filtered,
    )
    return { features: filtered.features, projection: proj, pathGen: geoPath(proj) }
  }, [])

  const usStates = useMemo(() => {
    const topo = usAtlas as unknown as Topology<{ states: GeometryCollection<GeoNameProps> }>
    const fc = feature(topo, topo.objects.states)
    const proj = geoAlbersUsa().fitExtent(
      [
        [14, 10],
        [MAP_W - 14, MAP_H - 10],
      ],
      fc,
    )
    return { features: fc.features, projection: proj, pathGen: geoPath(proj) }
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      return
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      void searchPlaces(trimmed)
        .then((res) => {
          if (!cancelled) setResults(res)
        })
        .catch(() => {
          if (!cancelled) setResults([])
        })
        .finally(() => {
          if (!cancelled) setSearching(false)
        })
    }, 240)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query])

  const findCountryAt = (pt: [number, number]) => {
    for (const c of world.features) {
      if (geoContains(c, pt)) {
        return {
          isoNumeric: String(c.id ?? ''),
          name: c.properties?.name ?? '',
        }
      }
    }
    return null
  }

  const handleWorldClick = (
    e: React.MouseEvent<SVGSVGElement | SVGPathElement>,
    countryFeature?: (typeof world.features)[number],
  ) => {
    const svg = svgRef.current
    if (!svg || !world.projection.invert) return
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = ((e.clientX - rect.left) / rect.width) * MAP_W
    const y = ((e.clientY - rect.top) / rect.height) * MAP_H
    const inverted = world.projection.invert([x, y])
    if (!inverted) return
    const nextCoords: [number, number] = [
      Number(inverted[0].toFixed(4)),
      Number(inverted[1].toFixed(4)),
    ]
    const matched = countryFeature
      ? {
          isoNumeric: String(countryFeature.id ?? ''),
          name: countryFeature.properties?.name ?? '',
        }
      : findCountryAt(nextCoords)

    onPick({
      coords: nextCoords,
      isoNumeric: matched?.isoNumeric || undefined,
      country: matched?.name || undefined,
    })
  }

  const handleStateClick = (stateFeature: (typeof usStates.features)[number]) => {
    const stateName = stateFeature.properties?.name ?? ''
    const centroid = geoCentroid(stateFeature)
    if (!centroid || Number.isNaN(centroid[0]) || Number.isNaN(centroid[1])) return
    onPick({
      coords: [Number(centroid[0].toFixed(4)), Number(centroid[1].toFixed(4))],
      city: stateName,
      country: 'United States',
      isoNumeric: '840',
    })
  }

  const handlePickSearch = (item: PlaceSearchResult) => {
    const matched = findCountryAt(item.coords)
    onPick({
      coords: [Number(item.coords[0].toFixed(4)), Number(item.coords[1].toFixed(4))],
      city: item.name,
      country: item.country || matched?.name || '',
      isoNumeric: matched?.isoNumeric || '',
    })
    setQuery('')
    setResults([])
  }

  const activePinPt =
    mapMode === 'world' ? world.projection(coords) : usStates.projection(coords)

  return (
    <div className="admin-map-picker">
      <div className="admin-map-top-row">
        <div className="admin-autocomplete admin-map-search">
          <input
            type="search"
            className="admin-input"
            placeholder="Search city, state, or country (e.g. Tokyo, Texas, Paris)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {searching && <span className="admin-search-spinner">Searching…</span>}
          {results.length > 0 && (
            <ul className="admin-search-dropdown" role="listbox">
              {results.map((item, idx) => (
                <li key={`${item.name}-${idx}`}>
                  <button
                    type="button"
                    className="admin-search-option"
                    onClick={() => handlePickSearch(item)}
                  >
                    <div className="admin-search-option-text">
                      <span className="admin-search-option-title">{item.name}</span>
                      <span className="admin-search-option-sub">
                        {[item.admin1, item.country].filter(Boolean).join(', ')}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="admin-map-mode-tabs" role="tablist" aria-label="Map region">
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'world'}
            className={`admin-map-mode-btn ${mapMode === 'world' ? 'is-active' : ''}`}
            onClick={() => setMapMode('world')}
          >
            World
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'us'}
            className={`admin-map-mode-btn ${mapMode === 'us' ? 'is-active' : ''}`}
            onClick={() => setMapMode('us')}
          >
            US States
          </button>
        </div>
      </div>

      <div className="admin-map-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="admin-map-svg"
          onClick={(e) => {
            if (mapMode === 'world') handleWorldClick(e)
          }}
        >
          {mapMode === 'world'
            ? world.features.map((c, idx) => {
                const id = String(c.id ?? '')
                const d = world.pathGen(c)
                if (!d) return null
                const isSelected = Boolean(isoNumeric) && id === isoNumeric
                return (
                  <path
                    key={`${id}-${idx}`}
                    d={d}
                    className={`admin-map-country ${isSelected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHoveredLabel(c.properties?.name ?? null)}
                    onMouseLeave={() => setHoveredLabel(null)}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleWorldClick(e, c)
                    }}
                  />
                )
              })
            : usStates.features.map((s, idx) => {
                const id = String(s.id ?? '')
                const name = s.properties?.name ?? ''
                const d = usStates.pathGen(s)
                if (!d) return null
                const isSelected =
                  Boolean(selectedName) && name.toLowerCase() === selectedName?.toLowerCase()
                return (
                  <path
                    key={`${id}-${idx}`}
                    d={d}
                    className={`admin-map-country ${isSelected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setHoveredLabel(name || null)}
                    onMouseLeave={() => setHoveredLabel(null)}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleStateClick(s)
                    }}
                  />
                )
              })}

          {activePinPt && (
            <g transform={`translate(${activePinPt[0]} ${activePinPt[1]})`} pointerEvents="none">
              <circle r="7" className="admin-map-pin-ring" />
              <circle r="3.5" className="admin-map-pin-dot" />
            </g>
          )}
        </svg>
        <div className="admin-map-caption">
          <span>
            {hoveredLabel
              ? hoveredLabel
              : mapMode === 'us'
                ? 'Click any US state to select it'
                : 'Click any country on the map to drop pin'}
          </span>
          <span className="admin-map-coords-readout">
            {coords[1].toFixed(2)}°, {coords[0].toFixed(2)}°
          </span>
        </div>
      </div>
    </div>
  )
}
