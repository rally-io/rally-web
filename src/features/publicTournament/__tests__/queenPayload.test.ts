import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';

import { toLiveBoard } from '../americano';
import { getLiveLayout } from '../liveLayouts';
import {
    courtsTopFirst, currentLadderRound, isPlayoffFinished, isQueenOfCourt, ladderRoundLabel, ladderRounds,
    movementOf, playoffRounds, queenWinner, sharedPlaces,
} from '../queen';
import { getRoundName } from '../utils';
import { RAW_BOARD, americanoBracket } from './fixtures/americanoBoard';
import { queenBoard, queenBracket } from './fixtures/queenBoard';
import type { PublicAmericano } from '../types';

const t = i18n.t.bind(i18n);
const live = (state: Parameters<typeof queenBoard>[0]['state'], extra: Partial<Parameters<typeof queenBoard>[0]> = {}) =>
    toLiveBoard(queenBracket(queenBoard({ state, ...extra })));

describe('the Queen of the Court board fields (rally-api contract 2026-12-10)', () => {
    it('parses every new field under its contract name', () => {
        const board = queenBracket(queenBoard({ state: 'tie' })).americano!;
        expect(board.variant).toBe('queen_of_court');
        expect(board.ladder_rounds).toBe(8);
        expect(board.courts).toBe(4);
        expect(board.playoff_cut_tied).toBe(true);
        expect(board.tie_groups.length).toBeGreaterThan(0);
        expect(Object.keys(board.movement).sort()).toEqual(['2', '3', '4', '5', '6', '7', '8']);
        expect(board.standings.filter(s => s.is_finalist)).toHaveLength(4);
        expect(board.standings.some(s => s.is_tied)).toBe(true);
        expect(board.standings.every(s => s.playoff_points == null)).toBe(true);
        expect(board.standings[0].registration_id).toMatch(/^reg-/);
    });

    it('reads playoff points and playoff rounds once the playoff is drawn', () => {
        const board = queenBracket(queenBoard({ state: 'playoff' })).americano!;
        expect(board.playoff_rounds).toEqual([9, 10, 11]);
        expect(board.standings.filter(s => s.playoff_points != null)).toHaveLength(4);
    });

    it('an API from before the contract parses to the "not this variant" defaults, without throwing', () => {
        const board = queenBracket(queenBoard({ state: 'playoff', legacy: true })).americano!;
        expect(board).toMatchObject({ movement: {}, playoff_rounds: [], tie_groups: [], playoff_cut_tied: false });
        expect(board.ladder_rounds ?? null).toBeNull();
        expect(board.standings.every(s => !s.is_tied && !s.is_finalist && s.playoff_points == null)).toBe(true);
    });

    it('a malformed field degrades that field only', () => {
        const raw = { ...queenBoard({ state: 'mid' }), movement: 'up', playoff_rounds: 'x', ladder_rounds: 'eight' };
        const board = queenBracket(raw).americano!;
        expect(board.movement).toEqual({});
        expect(board.playoff_rounds).toEqual([]);
        expect(board.ladder_rounds).toBeNull();
        expect(board.rounds.length).toBeGreaterThan(0);
        expect(board.variant).toBe('queen_of_court');
    });
});

describe('queen helpers', () => {
    it('tells a Queen of the Court evening from a plain Americano', () => {
        expect(isQueenOfCourt(live('mid'))).toBe(true);
        expect(isQueenOfCourt(toLiveBoard(americanoBracket()))).toBe(false);
        expect(isQueenOfCourt(toLiveBoard(americanoBracket({ ...RAW_BOARD, variant: 'mixed' })))).toBe(false);
        // No games drawn yet: the empty board every Americano shows before its schedule.
        expect(isQueenOfCourt(toLiveBoard(queenBracket({ ...queenBoard({ state: 'mid' }), rounds: [] })))).toBe(false);
    });

    it('splits the ladder from the playoff by playoff_rounds, and by the round name from an older API', () => {
        const bracket = live('playoff');
        expect(ladderRounds(bracket).map(r => r.round_number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
        expect(playoffRounds(bracket).map(r => r.round_number)).toEqual([9, 10, 11]);
        const legacy = live('playoff', { legacy: true });
        expect(playoffRounds(legacy).map(r => r.round_number)).toEqual([9, 10, 11]);
        expect(ladderRounds(legacy)).toHaveLength(8);
    });

    it('finds the round on court and orders its courts top first', () => {
        const round = currentLadderRound(ladderRounds(live('mid')))!;
        expect(round.round_number).toBe(5);
        expect(courtsTopFirst(round).map(c => c.rank)).toEqual([4, 3, 2, 1]);
    });

    it('reads movement by round and player id, and draws nothing for an unknown value', () => {
        const board = live('mid').americano!;
        const [id, move] = Object.entries(board.movement['5'])[0];
        expect(movementOf(board, 5, id)).toBe(move);
        expect(movementOf(board, 1, id)).toBeNull();                       // round 1: no previous court
        expect(movementOf({ ...board, movement: { 5: { [id]: 'sideways' } } }, 5, id)).toBeNull();
        expect(movementOf(board, 5, null)).toBeNull();
    });

    it('labels a ladder round "Round r of R", and falls back to "Round r" without ladder_rounds', () => {
        const board = live('mid').americano!;
        expect(ladderRoundLabel(board, 5, t)).toBe('Round 5 of 8');
        expect(ladderRoundLabel({ ...board, ladder_rounds: null }, 5, t)).toBe('Round 5');
    });

    it('localises the API\'s "Playoff" round name and leaves every Americano round name as it was', () => {
        expect(getRoundName('Playoff', t)).toBe('Playoff');
        expect(getRoundName('Final', t)).toBe('Final');
        expect(getRoundName('Round 3', t)).toBe('Round 3');
    });

    it('names a winner only once the playoff is over', () => {
        expect(queenWinner(live('tie'))).toBeNull();
        expect(queenWinner(live('playoff'))).toBeNull();
        expect(isPlayoffFinished(live('playoff'))).toBe(false);
        const done = live('done');
        expect(isPlayoffFinished(done)).toBe(true);
        expect(queenWinner(done)).toBe(done.americano!.standings[0]);
    });

    it('skips a disqualified row for the winner', () => {
        const done = live('done');
        const board = done.americano!;
        const standings = [{ ...board.standings[0], is_disqualified: true }, ...board.standings.slice(1)];
        expect(queenWinner({ ...done, americano: { ...board, standings } })).toBe(standings[1]);
    });
});

describe('sharedPlaces', () => {
    const row = (position: number, wins: number, tied: boolean, reg: string | null = null) => ({
        position, registration_id: reg, player: null, games: 8, points_for: 0, points_against: 0, points_diff: 0,
        wins, ties: 0, losses: 8 - wins, is_disqualified: false, projected_final_court: null,
        is_tied: tied, playoff_points: null, is_finalist: false,
    });
    const board = (standings: ReturnType<typeof row>[], tie_groups: string[][] = []): PublicAmericano =>
        ({ ...live('mid').americano!, standings, tie_groups });

    it('gives every row of a tie the place of its first row, from tie_groups', () => {
        const b = board([row(1, 6, false, 'a'), row(2, 5, true, 'b'), row(3, 5, true, 'c'), row(4, 5, true, 'd'), row(5, 3, false, 'e')], [['b', 'c', 'd']]);
        expect([...sharedPlaces(b)]).toEqual([[1, 2], [2, 2], [3, 2]]);
    });

    it('without registration ids, joins flagged neighbours on the same wins', () => {
        const b = board([row(1, 6, true), row(2, 6, true), row(3, 5, true), row(4, 5, true), row(5, 4, false)]);
        expect([...sharedPlaces(b)]).toEqual([[0, 1], [1, 1], [2, 3], [3, 3]]);
    });

    it('marks nothing on a row that is not flagged, even level on wins', () => {
        expect(sharedPlaces(board([row(1, 5, false, 'a'), row(2, 5, false, 'b')], [])).size).toBe(0);
    });
});

describe('the live layout', () => {
    it('Queen of the Court: the courts and the ladder, the courts first', () => {
        const layout = getLiveLayout(live('mid'));
        expect(layout.kind).toBe('queen');
        expect(layout.tabs(true)).toEqual(['games', 'standings']);
        expect(layout.defaultView).toBe('games');
        expect(layout.rotationViews).toEqual(['games', 'standings']);
        expect(layout.takeover).toBeNull();
        expect(layout.accepts('playoff')).toBe(false);
        expect(layout.accepts('final')).toBe(false);
    });

    it('Queen of the Court: the drawn playoff takes every screen', () => {
        const layout = getLiveLayout(live('playoff'));
        expect(layout.tabs(false)).toEqual(['games', 'standings', 'playoff']);
        expect(layout.defaultView).toBe('playoff');
        expect(layout.rotationViews).toEqual(['playoff', 'standings']);
        expect(layout.takeover).toBe('playoff');
    });

    it('a plain Americano keeps its own layout, exactly as before', () => {
        const layout = getLiveLayout(toLiveBoard(americanoBracket()));
        expect(layout.kind).toBe('americano');
        expect(layout.tabs(true)).toEqual(['standings', 'games']);
        expect(layout.defaultView).toBe('standings');
        expect(layout.rotationViews).toEqual(['games', 'standings']);
    });

    it('an Americano board carrying the new fields with variant "americano" is still a plain Americano', () => {
        const raw = { ...RAW_BOARD, variant: 'americano', ladder_rounds: null, movement: {}, playoff_rounds: [], tie_groups: [] };
        expect(getLiveLayout(toLiveBoard(americanoBracket(raw))).kind).toBe('americano');
    });
});
