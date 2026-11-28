'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDown, ArrowSquareOut, ArrowsDownUp, ArrowUp, CalendarBlank, Check, DownloadSimple, FilePdf, Path, Plus,
  ShareNetwork, SuitcaseRolling, Trash, Warning, X,
} from '@phosphor-icons/react'
import { EVENTOS, RUTAS } from '@/lib/data'
import { useItinerary } from '@/hooks/useItinerary'
import {
  dayDate, distanceKm, eventoOnDate, formatKm, formatShortDate, googleMapsUrl, kindLabel, parseSharedItinerary,
  resolveStop, shareQuery, sortByProximity, staticMapUrl,
  type ResolvedStop,
} from '@/lib/itinerary'
import type { ItineraryMapPoint } from '@/components/map/ItineraryMapView'

const ItineraryMapView = dynamic(() => import('@/components/map/ItineraryMapView'), {
  ssr: false,
  loading: () => <div className="w-full h-full animate-pulse" style={{ background: 'var(--color-map-placeholder)' }} />,
})

const DESTINO = 'puerto-varas'
const PV_CENTER: [number, number] = [-72.9854, -41.3194]
const PV_ORIGIN = { lat: PV_CENTER[1], lng: PV_CENTER[0] }
const PV_RUTAS = RUTAS.filter(r => r.destinoId === DESTINO)
const PV_EVENTOS = EVENTOS.filter(e => e.destinoId === DESTINO)

const headingStyle = { fontFamily: 'var(--font-family-heading)', color: 'var(--color-text-primary)' }
const mutedStyle = { color: 'var(--color-text-muted)' }

export default function DemoItinerarioPage() {
  return (
    <Suspense>
      <ItineraryView />
    </Suspense>
  )
}

function ItineraryView() {
  const trip = useItinerary(DESTINO)
  const router = useRouter()
  const searchParams = useSearchParams()
  const sharedParam = searchParams.get('viaje')
  const shared = useMemo(
    () => parseSharedItinerary(sharedParam, searchParams.get('llegada')),
    [sharedParam, searchParams],
  )
  const readOnly = shared !== null
  const itinerary = shared ?? trip.itinerary
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle')

  const days = useMemo(
    () => itinerary.days.map(d => d.stops.map(resolveStop).filter((s): s is ResolvedStop => s !== null)),
    [itinerary.days],
  )
  const totalStops = days.reduce((n, d) => n + d.length, 0)
  const tripIds = useMemo(() => new Set(itinerary.days.flatMap(d => d.stops.map(s => s.id))), [itinerary.days])
  const dayOffsets = days.reduce<number[]>((acc, d, i) => [...acc, i === 0 ? 0 : acc[i - 1] + days[i - 1].length], [])

  const mapPoints = useMemo<ItineraryMapPoint[]>(
    () => days.flat().flatMap((s, i) => (s.lat != null && s.lng != null ? [{ id: s.id, lat: s.lat, lng: s.lng, label: String(i + 1), title: s.title }] : [])),
    [days],
  )

  function removeDay(i: number) {
    if (days[i].length > 0 && !window.confirm(`¿Eliminar el día ${i + 1} y sus ${days[i].length} paradas?`)) return
    trip.removeDay(i)
  }

  function clearTrip() {
    if (!window.confirm('¿Vaciar todo el viaje?')) return
    trip.clear()
  }

  function shareUrl() {
    return `${window.location.origin}/demo/itinerario?${shareQuery(itinerary)}`
  }

  async function share() {
    const url = shareUrl()
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Mi viaje a Puerto Varas', url })
        return
      } catch {
        // dismissed or unsupported: fall back to copying
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setShareState('copied')
      setTimeout(() => setShareState('idle'), 2500)
    } catch {
      window.prompt('Copiá este link para compartir tu viaje:', url)
    }
  }

  function saveShared() {
    if (!shared) return
    const hasOwn = trip.itinerary.days.some(d => d.stops.length > 0)
    if (hasOwn && !window.confirm('Esto reemplaza el viaje que tenés guardado. ¿Continuar?')) return
    trip.replaceWith(shared)
    router.replace('/demo/itinerario')
  }

  const isEmpty = itinerary.days.length === 0
  const invalidShared = sharedParam !== null && !shared

  return (
    <>
      <div data-print-hide className="flex flex-col md:flex-row md:h-[100dvh] md:overflow-hidden" style={{ background: 'var(--color-surface)' }}>
        {/* Map — top on mobile, right on desktop */}
        <div className="relative h-64 md:h-auto md:flex-1 md:order-2 flex-shrink-0">
          <ItineraryMapView points={mapPoints} center={PV_CENTER} />
          {!isEmpty && (
            <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: 'var(--color-card)', boxShadow: 'var(--shadow-card)', ...headingStyle }}>
              Todo el viaje · {mapPoints.length} {mapPoints.length === 1 ? 'parada' : 'paradas'} en el mapa
            </div>
          )}
        </div>

        {/* Panel */}
        <div className="md:order-1 md:w-[460px] md:flex-shrink-0 md:overflow-y-auto md:border-r"
          style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
          {readOnly && (
            <div className="px-5 md:px-6 py-4 flex flex-col gap-3" style={{ background: 'var(--color-crimson-light)' }}>
              <p className="text-sm" style={headingStyle}>
                <strong>Te compartieron este viaje.</strong> Guardalo para editarlo y sumarle paradas.
              </p>
              <div className="flex gap-2">
                <button onClick={saveShared}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold text-white"
                  style={{ background: 'var(--color-crimson)' }}>
                  <DownloadSimple size={15} weight="bold" aria-hidden="true" /> Guardar como mi viaje
                </button>
                <Link href="/demo/itinerario"
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold"
                  style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', ...headingStyle }}>
                  Ver mi viaje
                </Link>
              </div>
            </div>
          )}
          {invalidShared && (
            <p className="px-5 md:px-6 py-3 text-sm" style={{ background: '#fef3c7', color: '#92400e' }}>
              El link del viaje no es válido o está incompleto. Te mostramos tu viaje guardado.
            </p>
          )}

          <header className="px-5 md:px-6 pt-6 pb-5 border-b" style={{ borderColor: 'var(--color-border)' }}>
            <p className="text-[10px] font-semibold uppercase tracking-widest mb-1.5"
              style={{ color: 'var(--color-crimson)', fontFamily: 'var(--font-family-heading)', letterSpacing: '0.12em' }}>
              Puerto Varas
            </p>
            <div className="flex items-start justify-between gap-3">
              <h1 style={{ fontFamily: 'var(--font-family-display)', color: 'var(--color-text-primary)', fontSize: 'clamp(1.5rem, 2vw, 1.875rem)', fontWeight: 600, lineHeight: 1.1 }}>
                {readOnly ? 'Viaje compartido' : 'Mi viaje'}
              </h1>
              {!isEmpty && !readOnly && (
                <button onClick={clearTrip} className="text-xs font-medium transition-opacity hover:opacity-70 mt-1.5" style={mutedStyle}>
                  Vaciar viaje
                </button>
              )}
            </div>
            {!isEmpty && (
              <p className="mt-1.5 text-sm" style={mutedStyle}>
                {days.length} {days.length === 1 ? 'día' : 'días'} · {totalStops} {totalStops === 1 ? 'parada' : 'paradas'}
                {readOnly && itinerary.startDate && ` · llegada ${formatShortDate(itinerary.startDate)}`}
              </p>
            )}

            {!isEmpty && !readOnly && (
              <label className="mt-4 flex items-center gap-2.5 text-sm" style={mutedStyle}>
                <CalendarBlank size={16} aria-hidden="true" />
                <span>Llegada</span>
                <input
                  type="date"
                  value={itinerary.startDate ?? ''}
                  onChange={e => trip.setStartDate(e.target.value || null)}
                  className="ml-auto px-2.5 py-1.5 rounded-lg text-sm outline-none"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)' }}
                />
              </label>
            )}

            {totalStops > 0 && (
              <div className="mt-4 flex gap-2">
                {!readOnly && (
                  <button onClick={share}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold transition-all active:scale-95"
                    style={shareState === 'copied'
                      ? { background: 'var(--color-crimson-light)', color: 'var(--color-crimson)', border: '1.5px solid rgba(196,18,48,0.2)' }
                      : { background: 'var(--color-crimson)', color: 'white', border: '1.5px solid var(--color-crimson)' }}>
                    {shareState === 'copied'
                      ? <><Check size={15} weight="bold" aria-hidden="true" /> Link copiado</>
                      : <><ShareNetwork size={15} weight="bold" aria-hidden="true" /> Compartir</>}
                  </button>
                )}
                <button onClick={() => window.print()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold transition-all active:scale-95"
                  style={{ background: 'var(--color-card)', color: 'var(--color-text-primary)', border: '1.5px solid var(--color-border)' }}>
                  <FilePdf size={15} weight="bold" aria-hidden="true" /> PDF / Imprimir
                </button>
              </div>
            )}
            <span className="sr-only" aria-live="polite">{shareState === 'copied' ? 'Link copiado al portapapeles' : ''}</span>
          </header>

          {isEmpty ? (
            <EmptyState onAddRoute={trip.addRouteAsDay} />
          ) : (
            <div className="px-4 md:px-5 py-5 flex flex-col gap-4">
              {days.map((stops, dayIndex) => (
                <DayBlock
                  key={itinerary.days[dayIndex].id}
                  dayIndex={dayIndex}
                  totalDays={days.length}
                  stops={stops}
                  startNumber={dayOffsets[dayIndex] + 1}
                  date={dayDate(itinerary.startDate, dayIndex)}
                  readOnly={readOnly}
                  onRemoveDay={() => removeDay(dayIndex)}
                  onSortByProximity={() => trip.setDayStops(dayIndex, sortByProximity(stops, PV_ORIGIN).map(({ id, kind }) => ({ id, kind })))}
                  onMove={(from, to) => trip.moveStop(dayIndex, from, to)}
                  onMoveToDay={(id, to) => trip.moveStopToDay(id, to)}
                  onRemoveStop={trip.removeStop}
                  onAddEvento={id => trip.addStop({ id, kind: 'evento' }, dayIndex)}
                  tripIds={tripIds}
                />
              ))}

              {!readOnly && (
                <>
                  <button onClick={trip.addDay}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-colors"
                    style={{ border: '1.5px dashed var(--color-border)', ...mutedStyle }}>
                    <Plus size={14} weight="bold" aria-hidden="true" /> Agregar día
                  </button>
                  <RouteStarter onAddRoute={trip.addRouteAsDay} title="Sumar una ruta como día" tripIds={tripIds} />
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {totalStops > 0 && (
        <PrintItinerary
          days={days}
          dayOffsets={dayOffsets}
          startDate={itinerary.startDate}
          mapPoints={mapPoints}
          shareQueryString={shareQuery(itinerary)}
        />
      )}
    </>
  )
}

function PrintItinerary({ days, dayOffsets, startDate, mapPoints, shareQueryString }: {
  days: ResolvedStop[][]
  dayOffsets: number[]
  startDate: string | null
  mapPoints: ItineraryMapPoint[]
  shareQueryString: string
}) {
  const mapUrl = staticMapUrl(mapPoints, process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '')
  const total = days.reduce((n, d) => n + d.length, 0)
  const [origin, setOrigin] = useState('')
  useEffect(() => setOrigin(window.location.origin), [])
  const link = `${origin}/demo/itinerario?${shareQueryString}`

  return (
    <article className="hidden print:block" style={{ color: '#1a1a1a', fontSize: '11pt' }}>
      <header style={{ borderBottom: '2px solid #c41230', paddingBottom: '10pt', marginBottom: '14pt' }}>
        <p style={{ color: '#c41230', fontSize: '8pt', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Puerto Varas · powered by Real Travel</p>
        <h1 style={{ fontFamily: 'var(--font-family-display)', fontSize: '22pt', fontWeight: 600, margin: '4pt 0' }}>Mi viaje a Puerto Varas</h1>
        <p style={{ color: '#555' }}>
          {days.length} {days.length === 1 ? 'día' : 'días'} · {total} {total === 1 ? 'parada' : 'paradas'}
          {startDate && ` · llegada ${formatShortDate(startDate)}`}
        </p>
      </header>

      {mapUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- static map must load eagerly for print
        <img src={mapUrl} alt="Mapa del recorrido completo" loading="eager"
          style={{ width: '100%', borderRadius: '6pt', border: '1px solid #ddd', marginBottom: '14pt' }} />
      )}

      {days.map((stops, dayIndex) => {
        const date = dayDate(startDate, dayIndex)
        return (
          <section key={dayIndex} style={{ breakInside: 'avoid', marginBottom: '12pt' }}>
            <h2 style={{ fontSize: '13pt', fontWeight: 700, borderBottom: '1px solid #ddd', paddingBottom: '3pt', marginBottom: '6pt' }}>
              Día {dayIndex + 1}{date && <span style={{ fontWeight: 400, color: '#555' }}> · {formatShortDate(date)}</span>}
            </h2>
            {stops.length === 0 ? (
              <p style={{ color: '#777' }}>Día libre</p>
            ) : (
              <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {stops.map((s, i) => (
                  <li key={s.id} style={{ display: 'flex', gap: '8pt', padding: '4pt 0', breakInside: 'avoid' }}>
                    <span style={{ flex: '0 0 18pt', height: '18pt', borderRadius: '50%', background: '#c41230', color: 'white', fontSize: '9pt', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {dayOffsets[dayIndex] + i + 1}
                    </span>
                    <div>
                      <p style={{ fontWeight: 600 }}>{s.title}</p>
                      <p style={{ color: '#555', fontSize: '9.5pt' }}>
                        {kindLabel(s.kind)} · {s.subtitle}{s.detail ? ` · ${s.detail}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      })}

      <footer style={{ borderTop: '1px solid #ddd', paddingTop: '8pt', marginTop: '16pt', fontSize: '8.5pt', color: '#666', wordBreak: 'break-all' }}>
        Abrí y editá este viaje en: {link}
      </footer>
    </article>
  )
}

interface DayBlockProps {
  dayIndex: number
  totalDays: number
  stops: ResolvedStop[]
  startNumber: number
  date: string | null
  readOnly: boolean
  tripIds: Set<string>
  onRemoveDay: () => void
  onSortByProximity: () => void
  onMove: (from: number, to: number) => void
  onMoveToDay: (id: string, toDay: number) => void
  onRemoveStop: (id: string) => void
  onAddEvento: (id: string) => void
}

function DayBlock({
  dayIndex, totalDays, stops, startNumber, date, readOnly, tripIds,
  onRemoveDay, onSortByProximity, onMove, onMoveToDay, onRemoveStop, onAddEvento,
}: DayBlockProps) {
  const mapsUrl = googleMapsUrl(stops)
  const located = stops.filter(s => s.lat != null && s.lng != null).length
  const suggestedEventos = date && !readOnly ? PV_EVENTOS.filter(e => eventoOnDate(e, date) && !tripIds.has(e.id)) : []

  return (
    <section
      aria-labelledby={`day-${dayIndex}`}
      className="rounded-2xl"
      style={{ background: 'var(--color-surface)', border: '1.5px solid var(--color-border)' }}
    >
      <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
        <h2 id={`day-${dayIndex}`} className="flex-1 text-sm font-bold" style={headingStyle}>
          Día {dayIndex + 1}
          {date && <span className="font-medium" style={mutedStyle}> · {formatShortDate(date)}</span>}
        </h2>
        {!readOnly && (
          <button onClick={onRemoveDay} aria-label={`Eliminar día ${dayIndex + 1}`}
            className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors hover:bg-black/5" style={mutedStyle}>
            <Trash size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {stops.length === 0 && readOnly ? (
        <p className="px-4 pb-4 text-xs" style={mutedStyle}>Día libre</p>
      ) : stops.length === 0 ? (
        <p className="px-4 pb-4 text-xs leading-relaxed" style={mutedStyle}>
          Día vacío. Sumá paradas con «Agregar a mi viaje» desde{' '}
          <Link href="/demo/atractivos" className="underline">atractivos</Link>,{' '}
          <Link href="/demo/servicios" className="underline">servicios</Link> o{' '}
          <Link href="/demo/eventos" className="underline">eventos</Link>.
        </p>
      ) : (
        <ol className="px-2.5 pb-2">
          {stops.map((s, i) => {
            const prev = stops[i - 1]
            const gap = prev && prev.lat != null && prev.lng != null && s.lat != null && s.lng != null
              ? distanceKm({ lat: prev.lat, lng: prev.lng }, { lat: s.lat, lng: s.lng })
              : null
            const offDate = s.evento && date && !eventoOnDate(s.evento, date)
            return (
              <li key={s.id}>
                {gap !== null && (
                  <p className="pl-[52px] py-0.5 text-[11px]" style={mutedStyle}>↓ {formatKm(gap)} en línea recta</p>
                )}
                <div className="flex items-center gap-2.5 p-1.5 rounded-xl">
                  <span className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{ background: 'var(--color-crimson)' }}>
                    {startNumber + i}
                  </span>
                  <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden" style={{ background: 'var(--color-border)' }}>
                    <Image src={s.image} alt="" fill sizes="48px" className="object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link href={s.href}
                      className="block text-sm font-semibold leading-tight truncate hover:underline" style={headingStyle}>
                      {s.title}
                    </Link>
                    <p className="text-[11px] truncate mt-0.5" style={mutedStyle}>
                      {kindLabel(s.kind)} · {s.subtitle}{s.detail ? ` · ${s.detail}` : ''}
                    </p>
                    {offDate && s.evento && (
                      <p className="flex items-center gap-1 text-[11px] font-medium mt-0.5" style={{ color: '#b45309' }}>
                        <Warning size={11} weight="fill" aria-hidden="true" /> Este evento es el {formatShortDate(s.evento.dateStart)}
                      </p>
                    )}
                  </div>
                  {!readOnly && <div className="flex items-center flex-shrink-0">
                    <IconButton label="Subir" disabled={i === 0} onClick={() => onMove(i, i - 1)}><ArrowUp size={13} /></IconButton>
                    <IconButton label="Bajar" disabled={i === stops.length - 1} onClick={() => onMove(i, i + 1)}><ArrowDown size={13} /></IconButton>
                    {totalDays > 1 && (
                      <select
                        aria-label={`Mover ${s.title} a otro día`}
                        value=""
                        onChange={e => onMoveToDay(s.id, Number(e.target.value))}
                        className="w-8 h-8 rounded-lg text-[11px] cursor-pointer appearance-none text-center bg-transparent hover:bg-black/5"
                        style={mutedStyle}
                        title="Mover a otro día"
                      >
                        <option value="" disabled>⇄</option>
                        {Array.from({ length: totalDays }, (_, d) => d).filter(d => d !== dayIndex).map(d => (
                          <option key={d} value={d}>Día {d + 1}</option>
                        ))}
                      </select>
                    )}
                    <IconButton label={`Quitar ${s.title}`} onClick={() => onRemoveStop(s.id)}><X size={13} /></IconButton>
                  </div>}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {suggestedEventos.length > 0 && (
        <div className="mx-4 mb-3 p-3 rounded-xl text-xs" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
          <p className="font-semibold mb-1.5" style={headingStyle}>Ese día en Puerto Varas</p>
          <ul className="flex flex-col gap-1.5">
            {suggestedEventos.map(e => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="flex-1 min-w-0 truncate" style={mutedStyle}>{e.title}{e.time ? ` · ${e.time}` : ''}</span>
                <button onClick={() => onAddEvento(e.id)}
                  className="flex items-center gap-1 px-2 py-1 rounded-md font-semibold flex-shrink-0"
                  style={{ color: 'var(--color-crimson)', background: 'var(--color-crimson-light)' }}>
                  <Plus size={10} weight="bold" aria-hidden="true" /> Agregar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {stops.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-4">
          {located >= 2 && !readOnly && (
            <button onClick={onSortByProximity}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
              style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', ...headingStyle }}>
              <ArrowsDownUp size={13} aria-hidden="true" /> Ordenar por cercanía
            </button>
          )}
          {mapsUrl && (
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
              style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', ...headingStyle }}>
              <ArrowSquareOut size={13} aria-hidden="true" /> Abrir en Google Maps
            </a>
          )}
        </div>
      )}
    </section>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors hover:bg-black/5 disabled:opacity-30 disabled:hover:bg-transparent"
      style={mutedStyle}>
      {children}
    </button>
  )
}

function EmptyState({ onAddRoute }: { onAddRoute: (rutaId: string) => void }) {
  return (
    <div className="px-5 md:px-6 py-8 flex flex-col gap-8">
      <div className="text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center" style={{ background: 'var(--color-crimson-light)' }}>
          <SuitcaseRolling size={26} style={{ color: 'var(--color-crimson)' }} aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold mb-1.5" style={headingStyle}>Tu viaje está vacío</h2>
        <p className="text-sm leading-relaxed" style={mutedStyle}>
          Tocá «Agregar a mi viaje» en cualquier atractivo, servicio o evento, o empezá desde una de nuestras rutas.
        </p>
        <div className="flex flex-wrap justify-center gap-2 mt-5">
          {[['/demo/atractivos', 'Atractivos'], ['/demo/servicios', 'Servicios'], ['/demo/eventos', 'Eventos']].map(([href, label]) => (
            <Link key={href} href={href}
              className="px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', ...headingStyle }}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <RouteStarter onAddRoute={onAddRoute} title="Empezar desde una ruta" tripIds={new Set()} />
    </div>
  )
}

function RouteStarter({ onAddRoute, title, tripIds }: { onAddRoute: (rutaId: string) => void; title: string; tripIds: Set<string> }) {
  return (
    <section aria-labelledby="route-starter" className="pt-2">
      <h2 id="route-starter" className="text-[10px] font-semibold uppercase tracking-widest mb-3"
        style={{ ...mutedStyle, fontFamily: 'var(--font-family-heading)', letterSpacing: '0.1em' }}>
        {title}
      </h2>
      <ul className="flex flex-col gap-2">
        {PV_RUTAS.map(r => (
          <li key={r.id} className="flex items-center gap-3 p-2 rounded-xl" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden" style={{ background: 'var(--color-border)' }}>
              <Image src={r.image} alt="" fill sizes="48px" className="object-cover" />
            </div>
            <div className="flex-1 min-w-0">
              <Link href={`/demo/rutas/${r.id}`} className="block text-sm font-semibold truncate hover:underline" style={headingStyle}>{r.title}</Link>
              <p className="flex items-center gap-1 text-[11px]" style={mutedStyle}>
                <Path size={11} aria-hidden="true" /> {r.stops.length} paradas · {r.duration}
              </p>
            </div>
            {r.stops.every(id => tripIds.has(id)) ? (
              <span className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold flex-shrink-0" style={mutedStyle}>
                <Check size={11} weight="bold" aria-hidden="true" /> En tu viaje
              </span>
            ) : (
              <button onClick={() => onAddRoute(r.id)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex-shrink-0"
                style={{ color: 'var(--color-crimson)', background: 'var(--color-crimson-light)' }}>
                <Plus size={11} weight="bold" aria-hidden="true" /> Usar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
