import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { QueenLayout } from '../components/QueenLayout';
import { QueenCourt } from '../components/QueenCourt';
import { MoveArrow } from '../components/MoveArrow';
import { toLiveBoard } from '../americano';
import { ladderRounds } from '../queen';
import { queenBoard, queenBracket, type QueenState } from './fixtures/queenBoard';
import type { ViewMode } from '../liveLayouts';
import type { PublicBracketData } from '../types';

const live = (state: QueenState, extra: Partial<Parameters<typeof queenBoard>[0]> = {}): PublicBracketData =>
    toLiveBoard(queenBracket(queenBoard({ state, ...extra })));

function renderView(bracket: PublicBracketData, view: ViewMode, isBigScreen: boolean, dir: 'rtl' | 'ltr' = 'ltr'): void {
    render(<div dir={dir}><QueenLayout view={view} bracket={bracket} isBigScreen={isBigScreen} /></div>);
}

const courtRanks = (): number[] => screen.getAllByTestId('queen-court').map(el => Number(el.getAttribute('data-court-rank')));

describe('the courts of the round on court', () => {
    it.each([true, false])('puts the TOP court first and labels the round "Round r of R" (big screen: %s)', isBig => {
        renderView(live('mid'), 'games', isBig);
        expect(courtRanks()).toEqual([4, 3, 2, 1]);
        expect(screen.getByTestId('queen-round-label')).toHaveTextContent('Round 5 of 8');
        // The top court says so; the others don't.
        const [top, ...rest] = screen.getAllByTestId('queen-court');
        expect(within(top).getByText('Top court')).toBeInTheDocument();
        rest.forEach(c => expect(within(c).queryByText('Top court')).toBeNull());
    });

    it('gives every player of round 5 the arrow the board sends, with a spoken label', () => {
        const bracket = live('mid');
        renderView(bracket, 'games', true);
        const moves = bracket.americano!.movement['5'];
        const arrows = screen.getAllByRole('img');
        expect(arrows).toHaveLength(16);
        const expected = Object.values(moves).sort();
        expect(arrows.map(a => a.getAttribute('data-movement')).sort()).toEqual(expected);
        const labels = new Set(arrows.map(a => a.getAttribute('aria-label')));
        labels.forEach(l => expect(['Moved up a court', 'Moved down a court', 'Same court']).toContain(l));
    });

    it('round 1 has no previous court, so no arrows', async () => {
        renderView(live('mid'), 'games', false);
        await userEvent.click(screen.getByRole('button', { name: /^Round 1/ }));
        expect(screen.getByTestId('queen-round-label')).toHaveTextContent('Round 1 of 8');
        expect(screen.queryAllByRole('img')).toHaveLength(0);
    });

    it('an older API with no movement and no ladder_rounds still draws the courts, with no arrows', () => {
        renderView(live('mid', { legacy: true }), 'games', true);
        expect(courtRanks()).toEqual([4, 3, 2, 1]);
        expect(screen.queryAllByRole('img')).toHaveLength(0);
        expect(screen.getByTestId('queen-round-label')).toHaveTextContent('Round 5');
    });

    it('says the playoff draw is next once the ladder is over, or that the cut is tied', () => {
        renderView(live('tie'), 'games', true);
        expect(screen.getByTestId('queen-round-label')).toHaveTextContent('Round 8 of 8');
        expect(screen.getByTestId('queen-ladder-note')).toHaveTextContent('Tied for a playoff seat');
    });
});

describe('a court', () => {
    const round = ladderRounds(live('mid')).find(r => r.round_number === 5)!;
    const played = round.matches.find(m => m.status === 'completed')!;

    it.each(['wide', 'card'] as const)('prints each score on its own, never one joined string (%s)', layout => {
        render(<div dir="rtl"><QueenCourt match={played} rank={4} isTop board={null} layout={layout} size="lg" /></div>);
        const [a, b] = [played.sets[0].team_a_score, played.sets[0].team_b_score];
        expect(screen.getByTestId('score-team_a')).toHaveTextContent(new RegExp(`^${a}$`));
        expect(screen.getByTestId('score-team_b')).toHaveTextContent(new RegExp(`^${b}$`));
        expect(screen.queryByText(`${a}–${b}`)).toBeNull();
        expect(screen.queryByText(`${a}-${b}`)).toBeNull();
    });
});

describe('the arrow', () => {
    it('is vertical for up and down whatever the page direction — a court is a rank, not a side', () => {
        const { container } = render(<div dir="rtl"><MoveArrow move="up" px={14} /><MoveArrow move="down" px={14} /><MoveArrow move="stay" px={14} /></div>);
        const icons = [...container.querySelectorAll('svg')].map(s => s.getAttribute('class') ?? '');
        expect(icons[0]).toContain('arrow-up');
        expect(icons[1]).toContain('arrow-down');
        expect(icons.join(' ')).not.toMatch(/arrow-(left|right)/);
    });

    it('draws nothing without a movement', () => {
        const { container } = render(<MoveArrow move={null} px={14} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('the ladder table', () => {
    it.each([true, false])('highlights the four playoff seats and draws the cut under them (big screen: %s)', isBig => {
        renderView(live('mid'), 'standings', isBig);
        const rows = screen.getAllByTestId('queen-row');
        expect(rows).toHaveLength(16);
        expect(rows.slice(0, 4).every(r => r.hasAttribute('data-finalist'))).toBe(true);
        expect(rows.slice(4).some(r => r.hasAttribute('data-finalist'))).toBe(false);
        expect(screen.getByTestId('queen-cut-line')).toHaveTextContent('Top 4 play the playoff');
    });

    it('reads wins, losses, points for and against in that order, wins first', () => {
        const bracket = live('mid');
        renderView(bracket, 'standings', true);
        const s = bracket.americano!.standings[0];
        const cells = [...screen.getAllByTestId('queen-row')[0].querySelectorAll(':scope > span')].map(el => el.textContent);
        expect(cells.slice(2, 6)).toEqual([String(s.wins), String(s.losses), String(s.points_for), String(s.points_against)]);
        expect(screen.getAllByText('PF').length).toBeGreaterThan(0);
        expect(screen.getAllByText('PA').length).toBeGreaterThan(0);
    });

    it('shows a tied row the place its tie shares, as a plain number with no "="', () => {
        const bracket = live('tie');
        renderView(bracket, 'standings', true);
        const tiedRows = screen.getAllByTestId('queen-row').filter(r => r.hasAttribute('data-tied'));
        expect(tiedRows.length).toBe(bracket.americano!.standings.filter(s => s.is_tied).length);
        const marks = screen.getAllByTestId('tied-place');
        expect(marks).toHaveLength(tiedRows.length);
        marks.forEach(m => expect(m.textContent).toMatch(/^\d+$/));
        // Rows of one tie share one place.
        expect(new Set(marks.map(m => m.textContent)).size).toBeLessThan(marks.length);
        expect(screen.getByTestId('queen-cut-tied')).toHaveTextContent('Tied for a playoff seat');
    });

    it('marks nothing before the first game is in', () => {
        const raw = queenBoard({ state: 'mid' });
        const fresh = {
            ...raw,
            standings: raw.standings.map(s => ({ ...s, games: 0, wins: 0, losses: 0, points_for: 0, points_against: 0, is_tied: true })),
        };
        renderView(toLiveBoard(queenBracket(fresh)), 'standings', true);
        expect(screen.queryAllByTestId('tied-place')).toHaveLength(0);
        expect(screen.queryByTestId('queen-cut-line')).toBeNull();
        expect(screen.getAllByTestId('queen-row').some(r => r.hasAttribute('data-finalist'))).toBe(false);
    });

    it('shows a playoff column only once a playoff exists', () => {
        const { unmount } = render(<QueenLayout view="standings" bracket={live('tie')} isBigScreen />);
        expect(screen.queryByText('Playoff')).toBeNull();
        expect(screen.queryAllByTestId('playoff-points')).toHaveLength(0);
        unmount();
        const bracket = live('playoff');
        render(<QueenLayout view="standings" bracket={bracket} isBigScreen />);
        expect(screen.getByText('Playoff')).toBeInTheDocument();
        const shown = screen.getAllByTestId('playoff-points').map(el => el.textContent).filter(Boolean);
        expect(shown).toEqual(bracket.americano!.standings.slice(0, 4).map(s => String(s.playoff_points)));
    });

    it('a disqualified row says so', () => {
        renderView(live('mid', { dqIndex: 9 }), 'standings', false);
        const rows = screen.getAllByTestId('queen-row');
        const last = rows[rows.length - 1];
        expect(within(last).getByText('Disqualified')).toBeInTheDocument();
        expect(last).toHaveTextContent('—');
    });
});

describe('the playoff', () => {
    it.each([true, false])('shows the three games and the playoff points, and no winner yet (big screen: %s)', isBig => {
        const bracket = live('playoff');
        renderView(bracket, 'playoff', isBig);
        expect(screen.getByTestId('queen-round-label')).toHaveTextContent('Playoff');
        ['Game 1 of 3', 'Game 3 of 3'].forEach(l => expect(screen.getByText(l)).toBeInTheDocument());
        expect(screen.getAllByText('Game 2 of 3').length).toBe(2);                  // the game list and the "now" pill
        expect(within(screen.getByTestId('queen-playoff-games')).getAllByText(/^Game \d of 3$/)).toHaveLength(3);
        const points = within(screen.getByTestId('queen-playoff-points'));
        bracket.americano!.standings.slice(0, 4).forEach(s => {
            expect(points.getByText(`${s.player!.first_name} ${s.player!.last_name}`)).toBeInTheDocument();
        });
        expect(screen.queryByTestId('queen-winner')).toBeNull();
    });

    it('names the winner — place 1 — once every playoff game is in', () => {
        const bracket = live('done');
        renderView(bracket, 'playoff', true);
        const winner = bracket.americano!.standings[0].player!;
        expect(screen.getByTestId('queen-winner')).toHaveTextContent(`${winner.first_name} ${winner.last_name}`);
        expect(screen.getByTestId('queen-winner')).toHaveTextContent('Champion of the evening');
    });

    it('falls back to the courts when asked for a playoff that is not drawn', () => {
        renderView(live('tie'), 'playoff', true);
        expect(screen.queryByTestId('queen-playoff-games')).toBeNull();
        expect(screen.getAllByTestId('queen-court')).toHaveLength(4);
    });
});
