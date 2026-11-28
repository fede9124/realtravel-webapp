'use client'

import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!

export interface ItineraryMapPoint {
  id: string
  lat: number
  lng: number
  label: string
  title: string
}

interface Props {
  points: ItineraryMapPoint[]
  center: [number, number]
}

const EMPTY_LINE: GeoJSON.Feature<GeoJSON.LineString> = {
  type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] },
}

function createStopMarkerEl(label: string, title: string) {
  // Root element: no position:relative / transform (Mapbox positions it)
  const el = document.createElement('div')
  el.style.cssText = 'width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;'
  el.title = title
  const inner = document.createElement('div')
  inner.style.cssText = `
    width: 30px; height: 30px; border-radius: 50%;
    background: #c41230; border: 2.5px solid #ffffff; color: #ffffff;
    display: flex; align-items: center; justify-content: center;
    font: 700 12px system-ui, sans-serif;
    box-shadow: 0 2px 8px rgba(196,18,48,0.35);
  `
  inner.textContent = label
  el.appendChild(inner)
  return el
}

export default function ItineraryMapView({ points, center }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center,
      zoom: 10,
      attributionControl: false,
    })
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-left')
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => {
      map.addSource('itinerary', { type: 'geojson', data: EMPTY_LINE })
      map.addLayer({ id: 'itinerary-casing', type: 'line', source: 'itinerary', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 6 } })
      map.addLayer({ id: 'itinerary-line', type: 'line', source: 'itinerary', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#c41230', 'line-width': 3, 'line-dasharray': [2, 1.5] } })
      setLoaded(true)
    })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      markersRef.current = []
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return

    markersRef.current.forEach(m => m.remove())
    markersRef.current = points.map(p =>
      new mapboxgl.Marker({ element: createStopMarkerEl(p.label, p.title), anchor: 'center' })
        .setLngLat([p.lng, p.lat])
        .addTo(map),
    )

    const source = map.getSource('itinerary') as mapboxgl.GeoJSONSource | undefined
    source?.setData({ ...EMPTY_LINE, geometry: { type: 'LineString', coordinates: points.map(p => [p.lng, p.lat]) } })

    if (points.length === 0) {
      map.easeTo({ center, zoom: 10, duration: 600 })
    } else if (points.length === 1) {
      map.easeTo({ center: [points[0].lng, points[0].lat], zoom: 13, duration: 600 })
    } else {
      const bounds = points.reduce(
        (b, p) => b.extend([p.lng, p.lat]),
        new mapboxgl.LngLatBounds([points[0].lng, points[0].lat], [points[0].lng, points[0].lat]),
      )
      map.fitBounds(bounds, { padding: 60, maxZoom: 14, duration: 600 })
    }
  }, [points, loaded, center])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
