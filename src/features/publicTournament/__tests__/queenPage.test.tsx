import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type { PublicBracketData } from '../types';

vi.mock('../api/publicBracket', () => ({ fetchPublicBracket: vi.fn() }));
import { fetchPublicBracket } from '../api/publicBracket';
import PublicTournamentPage from '../pages/PublicTournamentPage';
import { queenBoard, queenBracket } from './fixtures/queenBoard';
import { americanoBracket } from './fixtures/americanoBoard';

/** `matches` decides phone (false) or venue TV (true); jsdom has no matchMedia of its own. */
function setScreen(isBig: boolean): void {
    window.matchMedia = ((query: string) => ({
        matches: isBig, media: query, onchange: null,
        addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
        dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
}

/** The real page, fed the parsed bracket exactly as `fetchPublicBracket` returns it. */
function renderPage(bracket: PublicBracketData): void {
    vi.mocked(fetchPublicBracket).mockResolvedValue(bracket);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/live/tok']}>
                <Routes><Route path="/live/:token" element={<PublicTournamentPage />} /></Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

const tabs = async (): Promise<string[]> =>
    (await screen.findAllByRole('button')).map(b => b.textContent ?? '').filter(t => ['Matches', 'Standings', 'Playoff', 'Final'].includes(t));

describe('the live page for a Queen of the Court evening', () => {
    it.each([false, true])('opens on the courts of the round on court (big screen: %s)', async isBig => {
        setScreen(isBig);
        renderPage(queenBracket(queenBoard({ state: 'mid' })));
        expect(await screen.findByTestId('queen-round-label')).toHaveTextContent('Round 5 of 8');
        expect(screen.getAllByTestId('queen-court')).toHaveLength(4);
        expect(await tabs()).toEqual(['Matches', 'Standings']);
    });

    it('the Standings tab is the ladder', async () => {
        setScreen(false);
        renderPage(queenBracket(queenBoard({ state: 'ladder' })));
        await userEvent.click((await screen.findAllByRole('button', { name: 'Standings' }))[0]);
        expect(screen.getAllByTestId('queen-row')).toHaveLength(16);
        expect(screen.getByTestId('queen-cut-line')).toHaveTextContent('Top 4 play the playoff');
    });

    it('jumps to the playoff once it is drawn, under its own "Playoff" tab', async () => {
        setScreen(true);
        renderPage(queenBracket(queenBoard({ state: 'playoff' })));
        expect(await screen.findByTestId('queen-playoff-games')).toBeInTheDocument();
        expect(await tabs()).toEqual(['Matches', 'Standings', 'Playoff']);
    });

    it('an API from before the contract still renders the evening, without arrows or a playoff tab', async () => {
        setScreen(false);
        renderPage(queenBracket(queenBoard({ state: 'mid', legacy: true })));
        expect(await screen.findByTestId('queen-round-label')).toHaveTextContent('Round 5');
        expect(screen.queryAllByRole('img')).toHaveLength(0);
    });
});

describe('a plain Americano on the same page is untouched', () => {
    it('keeps its own tabs and its points table', async () => {
        setScreen(false);
        renderPage(americanoBracket());
        expect(await tabs()).toEqual(['Standings', 'Matches']);
        expect(screen.queryByTestId('queen-round-label')).toBeNull();
        expect(screen.queryByTestId('queen-row')).toBeNull();
        expect(screen.getByText('Pts')).toBeInTheDocument();
    });
});
