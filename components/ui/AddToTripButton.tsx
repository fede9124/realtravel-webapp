'use client'

import Link from 'next/link'
import { Check, SuitcaseRolling, X } from '@phosphor-icons/react'
import { useItinerary } from '@/hooks/useItinerary'
import type { ItineraryStop } from '@/lib/itinerary'

interface Props {
  stop: ItineraryStop
  destinoId?: string
  itineraryHref?: string
}

export function AddToTripButton({ stop, destinoId = 'puerto-varas', itineraryHref = '/demo/itinerario' }: Props) {
  const { dayOf, addStop, removeStop } = useItinerary(destinoId)
  const day = dayOf(stop.id)

  if (day === -1) {
    return (
      <button
        onClick={() => addStop(stop)}
        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold transition-all active:scale-95"
        style={{ background: 'var(--color-card)', color: 'var(--color-crimson)', border: '1.5px solid var(--color-crimson)', fontFamily: 'var(--font-family-heading)' }}
      >
        <SuitcaseRolling size={16} weight="bold" aria-hidden="true" />
        Agregar a mi viaje
      </button>
    )
  }

  return (
    <div
      className="flex items-center gap-2 w-full pl-3.5 pr-1.5 py-1.5 rounded-xl text-sm"
      style={{ background: 'var(--color-crimson-light)', border: '1.5px solid rgba(196,18,48,0.2)' }}
      role="status"
    >
      <Check size={16} weight="bold" style={{ color: 'var(--color-crimson)' }} aria-hidden="true" />
      <span className="flex-1 font-semibold" style={{ color: 'var(--color-crimson)', fontFamily: 'var(--font-family-heading)' }}>
        En tu viaje · Día {day + 1}
      </span>
      <Link
        href={itineraryHref}
        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-90"
        style={{ background: 'var(--color-crimson)' }}
      >
        Ver viaje
      </Link>
      <button
        onClick={() => removeStop(stop.id)}
        aria-label="Quitar de mi viaje"
        className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors hover:bg-white/60"
        style={{ color: 'var(--color-crimson)' }}
      >
        <X size={14} weight="bold" aria-hidden="true" />
      </button>
    </div>
  )
}
