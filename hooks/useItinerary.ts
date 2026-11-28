'use client'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { findRuta } from '@/lib/data'
import type { Itinerary, ItineraryDay, ItineraryStop } from '@/lib/itinerary'

const EMPTY: Itinerary = { startDate: null, days: [] }
const cache = new Map<string, Itinerary>()
const listeners = new Set<() => void>()

const storageKey = (destinoId: string) => `rt-itinerario-${destinoId}`
const newDayId = () => `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

function isItinerary(value: unknown): value is Itinerary {
  const v = value as Itinerary
  return !!v && Array.isArray(v.days) && v.days.every(d => typeof d.id === 'string' && Array.isArray(d.stops))
}

function read(destinoId: string): Itinerary {
  const cached = cache.get(destinoId)
  if (cached) return cached
  let value = EMPTY
  try {
    const raw = localStorage.getItem(storageKey(destinoId))
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (isItinerary(parsed)) value = parsed
  } catch {
    // storage unavailable (private mode): keep the trip in memory only
  }
  cache.set(destinoId, value)
  return value
}

function write(destinoId: string, next: Itinerary) {
  cache.set(destinoId, next)
  try {
    localStorage.setItem(storageKey(destinoId), JSON.stringify(next))
  } catch {
    // storage unavailable: state stays in memory
  }
  listeners.forEach(l => l())
}

function mapDays(days: ItineraryDay[], dayIndex: number, fn: (stops: ItineraryStop[]) => ItineraryStop[]) {
  return days.map((d, i) => (i === dayIndex ? { ...d, stops: fn(d.stops) } : d))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith('rt-itinerario-')) {
      cache.clear()
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useItinerary(destinoId: string) {
  const itinerary = useSyncExternalStore(subscribe, () => read(destinoId), () => EMPTY)

  const update = useCallback((fn: (prev: Itinerary) => Itinerary) => {
    write(destinoId, fn(read(destinoId)))
  }, [destinoId])

  const actions = useMemo(() => ({
    addStop(stop: ItineraryStop, dayIndex?: number) {
      update(prev => {
        if (prev.days.some(d => d.stops.some(s => s.id === stop.id))) return prev
        const days = prev.days.length ? prev.days : [{ id: newDayId(), stops: [] }]
        const target = dayIndex ?? days.length - 1
        return { ...prev, days: mapDays(days, target, stops => [...stops, stop]) }
      })
    },
    removeStop(id: string) {
      update(prev => ({ ...prev, days: prev.days.map(d => ({ ...d, stops: d.stops.filter(s => s.id !== id) })) }))
    },
    moveStop(dayIndex: number, from: number, to: number) {
      update(prev => ({
        ...prev,
        days: mapDays(prev.days, dayIndex, stops => {
          if (to < 0 || to >= stops.length) return stops
          const next = [...stops]
          const [moved] = next.splice(from, 1)
          next.splice(to, 0, moved)
          return next
        }),
      }))
    },
    moveStopToDay(id: string, toDayIndex: number) {
      update(prev => {
        const stop = prev.days.flatMap(d => d.stops).find(s => s.id === id)
        if (!stop) return prev
        const days = prev.days.map(d => ({ ...d, stops: d.stops.filter(s => s.id !== id) }))
        return { ...prev, days: mapDays(days, toDayIndex, stops => [...stops, stop]) }
      })
    },
    setDayStops(dayIndex: number, stops: ItineraryStop[]) {
      update(prev => ({ ...prev, days: mapDays(prev.days, dayIndex, () => stops) }))
    },
    addDay() {
      update(prev => ({ ...prev, days: [...prev.days, { id: newDayId(), stops: [] }] }))
    },
    removeDay(dayIndex: number) {
      update(prev => ({ ...prev, days: prev.days.filter((_, i) => i !== dayIndex) }))
    },
    setStartDate(startDate: string | null) {
      update(prev => ({ ...prev, startDate }))
    },
    /** Adds the route's places as a new day, skipping places already in the trip. Returns how many were added. */
    addRouteAsDay(rutaId: string): number {
      const ruta = findRuta(rutaId)
      if (!ruta) return 0
      const prev = read(destinoId)
      const present = new Set(prev.days.flatMap(d => d.stops.map(s => s.id)))
      const stops = ruta.stops.filter(id => !present.has(id)).map(id => ({ id, kind: 'lugar' as const }))
      if (stops.length === 0) return 0
      const reuseEmpty = prev.days.length > 0 && prev.days[prev.days.length - 1].stops.length === 0
      const days = reuseEmpty
        ? mapDays(prev.days, prev.days.length - 1, () => stops)
        : [...prev.days, { id: newDayId(), stops }]
      write(destinoId, { ...prev, days })
      return stops.length
    },
    clear() {
      update(() => EMPTY)
    },
    replaceWith(next: Itinerary) {
      update(() => ({ startDate: next.startDate, days: next.days.map(d => ({ id: newDayId(), stops: d.stops })) }))
    },
  }), [update, destinoId])

  const dayOf = useCallback(
    (id: string) => itinerary.days.findIndex(d => d.stops.some(s => s.id === id)),
    [itinerary],
  )

  return { itinerary, dayOf, ...actions }
}
