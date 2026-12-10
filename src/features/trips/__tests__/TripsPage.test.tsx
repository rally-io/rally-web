import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ClientData } from '../scene/mountTrips'

// The motion layer needs WebGL, GSAP and layout, none of which jsdom has: the page's markup is what is tested here.
const mount = vi.hoisted(() => vi.fn<(root: HTMLElement, data: ClientData) => () => void>())
vi.mock('../scene/mountTrips', () => ({ mountTrips: mount }))

import TripsPage from '../TripsPage'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/trips']}>
        <TripsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TripsPage', () => {
  beforeEach(() => {
    mount.mockReset()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    mount.mockReturnValue(() => {})
  })

  it('renders the hero, the four featured stops and a ring tile for every event', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Padel events worth flying for.' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Featured events' }).querySelectorAll('.stop')).toHaveLength(4)
    expect(within(screen.getByRole('list', { name: 'Event ring' })).getAllByRole('button')).toHaveLength(12)
  })

  it('labels every price as a demo price and never shows a seat count', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByText('Demo price').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/(seats?|spots?) left/i)
  })

  it('hands the motion layer the catalog in the page language, then disposes it on unmount', async () => {
    const dispose = vi.fn()
    mount.mockReturnValue(dispose)
    const { unmount } = renderPage()
    await waitFor(() => expect(mount).toHaveBeenCalledTimes(1))
    const data = mount.mock.calls[0][1]
    expect(data.rtl).toBe(false)
    expect(data.events).toHaveLength(12)
    expect(data.featured).toHaveLength(4)
    expect(data.text.closePick).toBe('You picked: {event} · {package}')
    expect(document.documentElement.classList.contains('trips-page')).toBe(true)
    unmount()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(document.documentElement.classList.contains('trips-page')).toBe(false)
  })

  it('renders one hidden event page per event, with packages and their CTA', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 1 })
    const sources = document.querySelectorAll('[data-event-source]')
    expect(sources).toHaveLength(12)
    for (const source of sources) {
      expect(source.querySelectorAll('.pkg').length).toBeGreaterThanOrEqual(3)
      // Ids are given to the clone only, so the hidden copy never duplicates them.
      expect(source.querySelector('[id]')).toBeNull()
    }
  })
})
