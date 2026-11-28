import { findComercio, findEvento, findLugar, type Evento } from '@/lib/data'

export type StopKind = 'lugar' | 'comercio' | 'evento'

export interface ItineraryStop {
  id: string
  kind: StopKind
}

export interface ItineraryDay {
  id: string
  stops: ItineraryStop[]
}

export interface Itinerary {
  startDate: string | null
  days: ItineraryDay[]
}

export interface ResolvedStop extends ItineraryStop {
  title: string
  image: string
  subtitle: string
  detail?: string
  href: string
  lat?: number
  lng?: number
  evento?: Evento
}

const KIND_LABEL: Record<StopKind, string> = { lugar: 'Atractivo', comercio: 'Servicio', evento: 'Evento' }

export function resolveStop(stop: ItineraryStop): ResolvedStop | null {
  if (stop.kind === 'lugar') {
    const l = findLugar(stop.id)
    if (!l) return null
    return { ...stop, title: l.title, image: l.image, subtitle: l.category, detail: l.hours, href: `/demo/atractivos/${l.id}`, lat: l.lat, lng: l.lng }
  }
  if (stop.kind === 'comercio') {
    const c = findComercio(stop.id)
    if (!c) return null
    return { ...stop, title: c.title, image: c.image, subtitle: c.category, detail: c.hours, href: `/demo/servicios/${c.id}`, lat: c.lat, lng: c.lng }
  }
  const e = findEvento(stop.id)
  if (!e) return null
  return {
    ...stop, title: e.title, image: e.image, subtitle: e.category,
    detail: [formatShortDate(e.dateStart) + (e.dateEnd ? ` – ${formatShortDate(e.dateEnd)}` : ''), e.time].filter(Boolean).join(' · '),
    href: `/demo/eventos/${e.id}`, lat: e.lat, lng: e.lng, evento: e,
  }
}

export const kindLabel = (kind: StopKind) => KIND_LABEL[kind]

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const hasCoords = (s: ResolvedStop): s is ResolvedStop & { lat: number; lng: number } => s.lat != null && s.lng != null

/** Nearest-neighbour starting from the stop closest to `origin`; stops without coordinates go last. */
export function sortByProximity(stops: ResolvedStop[], origin: { lat: number; lng: number }): ResolvedStop[] {
  const located = stops.filter(hasCoords)
  const rest = stops.filter(s => !hasCoords(s))
  if (located.length < 2) return [...located, ...rest]
  const pending = [...located]
  let first = 0
  for (let i = 1; i < pending.length; i++) {
    if (distanceKm(origin, pending[i]) < distanceKm(origin, pending[first])) first = i
  }
  const ordered = pending.splice(first, 1)
  while (pending.length) {
    const last = ordered[ordered.length - 1]
    let best = 0
    for (let i = 1; i < pending.length; i++) {
      if (distanceKm(last, pending[i]) < distanceKm(last, pending[best])) best = i
    }
    ordered.push(pending.splice(best, 1)[0])
  }
  return [...ordered, ...rest]
}

export function googleMapsUrl(stops: ResolvedStop[]): string | null {
  const pts = stops.filter(hasCoords).map(s => `${s.lat},${s.lng}`)
  if (pts.length === 0) return null
  const params = new URLSearchParams({ api: '1', destination: pts[pts.length - 1], travelmode: 'driving' })
  if (pts.length > 1) params.set('origin', pts[0])
  if (pts.length > 2) params.set('waypoints', pts.slice(1, -1).join('|'))
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function dayDate(startDate: string | null, dayIndex: number): string | null {
  if (!startDate) return null
  const d = new Date(startDate + 'T12:00:00')
  d.setDate(d.getDate() + dayIndex)
  return d.toISOString().slice(0, 10)
}

export function eventoOnDate(e: Evento, date: string): boolean {
  return date >= e.dateStart && date <= (e.dateEnd ?? e.dateStart)
}

export function formatShortDate(date: string): string {
  return new Date(date + 'T12:00:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })
}

// ─── Share link ───────────────────────────────────────────────────────────────

const KIND_CODE: Record<StopKind, string> = { lugar: 'l', comercio: 'c', evento: 'e' }
const CODE_KIND: Record<string, StopKind> = { l: 'lugar', c: 'comercio', e: 'evento' }
const MAX_SHARED_DAYS = 14
const MAX_SHARED_STOPS = 20

/** Format: `viaje=l.lago-llanquihue,c.cerveceria-chester~e.festival-cerveza-pv&llegada=2026-11-05` */
export function shareQuery(it: Itinerary): string {
  const params = new URLSearchParams({
    viaje: it.days.map(d => d.stops.map(s => `${KIND_CODE[s.kind]}.${s.id}`).join(',')).join('~'),
  })
  if (it.startDate) params.set('llegada', it.startDate)
  return params.toString()
}

export function parseSharedItinerary(viaje: string | null, llegada: string | null): Itinerary | null {
  if (!viaje) return null
  const seen = new Set<string>()
  const days = viaje.split('~').slice(0, MAX_SHARED_DAYS).map((chunk, i) => ({
    id: `shared-${i}`,
    stops: chunk.split(',').slice(0, MAX_SHARED_STOPS).flatMap(token => {
      const dot = token.indexOf('.')
      const kind = CODE_KIND[token.slice(0, dot)]
      const id = token.slice(dot + 1)
      if (!kind || !/^[a-z0-9-]+$/i.test(id) || seen.has(id)) return []
      const stop = { id, kind }
      if (!resolveStop(stop)) return []
      seen.add(id)
      return [stop]
    }),
  }))
  if (seen.size === 0) return null
  const startDate = llegada && /^\d{4}-\d{2}-\d{2}$/.test(llegada) ? llegada : null
  return { startDate, days }
}

// ─── Static map (print) ───────────────────────────────────────────────────────

function encodePolyline(points: { lat: number; lng: number }[]): string {
  let lastLat = 0
  let lastLng = 0
  let out = ''
  const encode = (value: number) => {
    let v = value < 0 ? ~(value << 1) : value << 1
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63)
      v >>= 5
    }
    out += String.fromCharCode(v + 63)
  }
  for (const p of points) {
    const lat = Math.round(p.lat * 1e5)
    const lng = Math.round(p.lng * 1e5)
    encode(lat - lastLat)
    encode(lng - lastLng)
    lastLat = lat
    lastLng = lng
  }
  return out
}

export function staticMapUrl(points: { lat: number; lng: number; label: string }[], token: string): string | null {
  if (points.length === 0 || !token) return null
  const overlays = [
    ...(points.length > 1 ? [`path-3+c41230-0.8(${encodeURIComponent(encodePolyline(points))})`] : []),
    ...points.map(p => `pin-s-${Number(p.label) <= 99 ? p.label : 'circle'}+c41230(${p.lng.toFixed(5)},${p.lat.toFixed(5)})`),
  ]
  return `https://api.mapbox.com/styles/v1/mapbox/light-v11/static/${overlays.join(',')}/auto/1000x560@2x?padding=50&access_token=${token}`
}

export function formatKm(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('es', { maximumFractionDigits: 1 })} km`
}
