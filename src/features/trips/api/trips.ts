import { useQuery } from '@tanstack/react-query'
import { events, FEATURED, type PadelEvent } from '../data/mockEvents'

/**
 * Everything the Trips page shows. Served from MOCK DATA (`data/mockEvents.ts`) until rally-api has a
 * trips endpoint: replace the body of `getTripsCatalog` with the API call and nothing else changes.
 */
export interface TripsCatalog {
  events: PadelEvent[]
  /** Ids of the events the scroll flight visits, in order. */
  featured: string[]
  /** Where the flight takes off from. */
  home: { lat: number; lon: number }
}

const TEL_AVIV = { lat: 32.0853, lon: 34.7818 }

export async function getTripsCatalog(): Promise<TripsCatalog> {
  return { events, featured: FEATURED, home: TEL_AVIV }
}

export const tripsKeys = {
  catalog: ['trips', 'catalog'] as const,
}

export function useTripsCatalog() {
  return useQuery({ queryKey: tripsKeys.catalog, queryFn: getTripsCatalog, staleTime: Infinity })
}
