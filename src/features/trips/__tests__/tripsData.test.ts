import { describe, expect, it } from 'vitest'
import en from '@/i18n/locales/en.json'
import he from '@/i18n/locales/he.json'
import { getTripsCatalog } from '../api/trips'
import { dateText, formatPrice, shortWhen, summary, type PadelEvent } from '../data/mockEvents'

const LRI = '⁦'
const PDI = '⁩'

describe('trips mock catalog', () => {
  it('serves 12 events, 4 of them featured, every featured id a real event', async () => {
    const catalog = await getTripsCatalog()
    expect(catalog.events).toHaveLength(12)
    expect(catalog.featured).toHaveLength(4)
    for (const id of catalog.featured) expect(catalog.events.some((e) => e.id === id)).toBe(true)
  })

  it('gives every event at least one package with a price, and exactly one pick at most', async () => {
    const { events } = await getTripsCatalog()
    for (const e of events) {
      expect(e.packages.length).toBeGreaterThan(0)
      expect(e.packages.every((p) => p.price > 0)).toBe(true)
      expect(e.packages.filter((p) => p.pick).length).toBeLessThanOrEqual(1)
    }
  })
})

describe('trips formatting', () => {
  const confirmed = {
    date: { status: 'confirmed', start: '2027-01-21', end: '2027-01-24' },
    packages: [{ price: 1190 }, { price: 790 }],
  } as unknown as PadelEvent

  it('isolates Hebrew date ranges and euro prices so RTL does not flip them', () => {
    expect(dateText(confirmed, 'he')).toContain(`${LRI}21–24${PDI}`)
    expect(formatPrice(1190, 'he')).toBe(`${LRI}€1,190${PDI}`)
    expect(formatPrice(1190, 'en')).toBe('€1,190')
  })

  it('labels an unconfirmed month with the translated word', () => {
    const expected = { date: { status: 'expected', month: '2027-03' } } as unknown as PadelEvent
    expect(shortWhen(expected, 'en', 'expected')).toBe('Mar · expected')
  })

  it('builds the package summary from the cheapest package', () => {
    expect(summary(confirmed, 'en', (count, price) => `${count}|${price}`)).toBe('2|€790')
  })
})

/** Keys built at runtime in TripsExperience (`trips.q.${...}`) and plural forms of `trips.summary`. */
const DYNAMIC_KEYS = ['mode', 'season', 'budget', 'watch', 'play', 'both', 'q1', 'q2', 'q3', 'q4', 'b1000', 'b2000', 'bany']

describe('trips dynamic translation keys', () => {
  it.each([
    ['en', en],
    ['he', he],
  ])('exist in %s', (_, bundle) => {
    const trips = (bundle as { trips: { q: Record<string, string>; summary_other: string } }).trips
    for (const key of DYNAMIC_KEYS) expect(typeof trips.q[key]).toBe('string')
    expect(trips.summary_other).toContain('{{price}}')
  })
})
