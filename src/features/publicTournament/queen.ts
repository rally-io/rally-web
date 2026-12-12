import type { TFunction } from 'i18next';
import { isAmericanoLive } from './americano';
import { activeRoundIndex, roundStateOf } from './utils';
import type { PublicAmericano, PublicAmericanoStanding, PublicBracketData, PublicMatch, PublicRound } from './types';

/**
 * Queen of the Court (מלכת המגרש) on the live page — rally-api contract 2026-12-10, ranking rules
 * confirmed by the owner 2026-12-12 (ladder: wins, then ladder point difference; places 1–4: playoff
 * wins, then playoff point difference; still level on both → the organiser's order). A variant of
 * the Americano type (`structure='americano'`, `americano.variant === 'queen_of_court'`): every
 * player plays every ladder round, winners move up a court and losers down, court `courts` is the
 * TOP court; after `ladder_rounds` rounds the top four play three playoff games.
 *
 * Everything here reads the board `toLiveBoard` (./americano.ts) already produced, so the
 * playoff's games are in `knockout_rounds` with the ladder's (cancelled games dropped).
 */

export const QUEEN_VARIANT = 'queen_of_court';

/** The API's `round_name` on a playoff game. Read only as a fallback to `playoff_rounds`. */
const PLAYOFF_ROUND_NAME = 'playoff';

export type Movement = 'up' | 'down' | 'stay';

/** A live Queen of the Court evening: an Americano with its schedule out, in this variant. */
export function isQueenOfCourt(bracket: PublicBracketData | null | undefined): boolean {
    return isAmericanoLive(bracket) && bracket?.americano?.variant === QUEEN_VARIANT;
}

function isPlayoffRound(board: PublicAmericano | null | undefined, round: PublicRound): boolean {
    return (board?.playoff_rounds ?? []).includes(round.round_number)
        || round.round_name.trim().toLowerCase() === PLAYOFF_ROUND_NAME;
}

/** The ladder's rounds, in order — every round on the board that is not a playoff round. */
export function ladderRounds(bracket: PublicBracketData): PublicRound[] {
    return bracket.knockout_rounds.filter(r => !isPlayoffRound(bracket.americano, r));
}

/** The drawn playoff's rounds, in order (one game each); [] until the organiser draws it. */
export function playoffRounds(bracket: PublicBracketData): PublicRound[] {
    return bracket.knockout_rounds
        .filter(r => isPlayoffRound(bracket.americano, r))
        .sort((a, b) => a.round_number - b.round_number);
}

/** The ladder round the hall is on: the first not finished, else the last one played. */
export function currentLadderRound(rounds: PublicRound[]): PublicRound | undefined {
    return rounds[activeRoundIndex(rounds)];
}

/** A game's court rank: its seat in the round (court 1 the bottom). Falls back to the order sent. */
export function courtRank(match: PublicMatch, index: number): number {
    return match.position_in_round ?? index + 1;
}

/** A round's games, the TOP court first — the order the ladder reads in. */
export function courtsTopFirst(round: PublicRound): { match: PublicMatch; rank: number }[] {
    return round.matches
        .map((match, i) => ({ match, rank: courtRank(match, i) }))
        .sort((a, b) => b.rank - a.rank);
}

/** How a player came to this round's court; null in round 1, in the playoff, or from an older API. */
export function movementOf(board: PublicAmericano | null | undefined, roundNumber: number, playerId: string | null | undefined): Movement | null {
    if (!playerId) return null;
    const move = board?.movement[String(roundNumber)]?.[playerId];
    return move === 'up' || move === 'down' || move === 'stay' ? move : null;
}

/** "Round 3 of 8" — or "Round 3" when the API does not say how many ladder rounds there are. */
export function ladderRoundLabel(board: PublicAmericano | null | undefined, roundNumber: number, t: TFunction): string {
    const total = board?.ladder_rounds ?? null;
    return total != null
        ? t('public_bracket.queen.round_of', { num: roundNumber, total, defaultValue: 'Round {{num}} of {{total}}' })
        : t('public_bracket.rounds.round_n', { num: roundNumber, defaultValue: 'Round {{num}}' });
}

/** Every playoff game is in (or voided): the evening has its winner. */
export function isPlayoffFinished(bracket: PublicBracketData): boolean {
    const rounds = playoffRounds(bracket);
    if (rounds.length === 0) return false;
    return roundStateOf(rounds.flatMap(r => r.matches)) === 'done';
}

/**
 * The evening's winner: place 1 of the table, skipping a disqualified row (the API orders places
 * 1–4 by playoff wins, then playoff point difference). Only once the playoff is over or the
 * evening is finished; null before.
 */
export function queenWinner(bracket: PublicBracketData): PublicAmericanoStanding | null {
    const board = bracket.americano;
    if (!board) return null;
    if (!isPlayoffFinished(bracket) && !board.is_finished) return null;
    return board.standings.find(s => !s.is_disqualified && s.player) ?? null;
}

/**
 * A finalist's playoff line is in: the playoff wins the API sends (2026-12-12), or — from an API
 * before the ranking rules — its playoff points. False for every other row.
 */
export function hasPlayoffLine(row: PublicAmericanoStanding): boolean {
    return row.playoff_wins != null || row.playoff_points != null;
}

/** U+2212, the typographic minus: the same width as "+", so a column of signed numbers lines up. */
const MINUS = '\u2212';

/**
 * A point difference as the table prints it: "+12", "−5", "0". Render it inside a `dir="ltr"`
 * isolate — under RTL a leading sign is a neutral and lands on the far side of the digits
 * (wiki gotchas/web-rtl-score-string-mirroring).
 */
export function signedDiff(n: number): string {
    return n > 0 ? `+${n}` : n < 0 ? `${MINUS}${Math.abs(n)}` : '0';
}

/**
 * Row index → the place a tied row shares with the rest of its tie (5 on each of three rows
 * level on wins and point difference). The API numbers tied rows apart in display order and flags them `is_tied`; the
 * groups come from `tie_groups` (registration ids). A flagged row the groups do not cover (an API
 * without registration ids) joins the flagged rows next to it on the same ranking value.
 */
export function sharedPlaces(board: PublicAmericano): Map<number, number> {
    const rows = board.standings;
    const places = new Map<number, number>();
    const groupOf = new Map<string, number>();
    board.tie_groups.forEach((group, g) => group.forEach(id => groupOf.set(id, g)));
    const firstPlaceOfGroup = new Map<number, number>();
    rows.forEach(row => {
        const g = row.registration_id != null ? groupOf.get(row.registration_id) : undefined;
        if (!row.is_tied || g == null) return;
        firstPlaceOfGroup.set(g, Math.min(firstPlaceOfGroup.get(g) ?? Infinity, row.position));
    });
    // The ranking values a tie is level on (owner 2026-12-12): wins, then point difference — the
    // playoff's for a finalist once there is a playoff, else the ladder's.
    const rankingValue = (row: PublicAmericanoStanding): string =>
        row.playoff_wins != null ? `p${row.playoff_wins}:${row.playoff_diff ?? 0}`
            : row.playoff_points != null ? `pp${row.playoff_points}`
                : `w${row.wins}:${row.points_diff}`;
    let runStart = -1;
    rows.forEach((row, i) => {
        if (!row.is_tied) { runStart = -1; return; }
        const g = row.registration_id != null ? groupOf.get(row.registration_id) : undefined;
        if (g != null) {
            places.set(i, firstPlaceOfGroup.get(g) ?? row.position);
            runStart = -1;
            return;
        }
        const prev = rows[i - 1];
        const continues = runStart !== -1 && prev?.is_tied && rankingValue(prev) === rankingValue(row);
        if (!continues) runStart = i;
        places.set(i, rows[runStart].position);
    });
    return places;
}

/** The playoff always seats four (rally-api `queen.PLAYOFF_SIZE`); the API sends no field for it. */
export const PLAYOFF_SIZE = 4;

export type PlayoffCut = {
    /** Index of the row the cut line goes under; -1 for no line. */
    after: number;
    /**
     * While the cut is tied (`playoff_cut_tied`): the rows level with the 4th on ladder wins AND
     * ladder difference — the players contending for the last seat(s). Empty otherwise.
     */
    contenders: Set<number>;
};

/**
 * Where the ladder table's cut line goes, and who is still contending for a seat. The line always
 * stands for the playoff's four seats — never a count of `is_finalist` rows: while the cut is tied
 * the API flags only the certain qualifiers (rally-api `playoff_qualifiers().certain`), e.g. three,
 * and the line read "top 3" (E2E 2026-12-12).
 *
 * - Playoff drawn: under the last seated finalist still in (rows with a playoff line).
 * - Cut tied: under the whole tied group, whose rows all share place 4 — so the line reads
 *   "places 1–4 … top 4" with every contender above it, none wrongly shown as out.
 * - Otherwise: under the fourth row still in (a disqualified row sits last and never counts).
 *
 * Nothing before the first game is in (the table is registration order then).
 */
export function playoffCut(board: PublicAmericano): PlayoffCut {
    const rows = board.standings;
    const contenders = new Set<number>();
    if (!rows.some(s => s.games > 0)) return { after: -1, contenders };
    const active = rows.flatMap((s, i) => (s.is_disqualified ? [] : [i]));
    if (rows.some(hasPlayoffLine)) {
        const seated = active.filter(i => hasPlayoffLine(rows[i]));
        return { after: seated[seated.length - 1] ?? -1, contenders };
    }
    if (active.length === 0) return { after: -1, contenders };
    const fourth = active[Math.min(PLAYOFF_SIZE, active.length) - 1];
    if (!board.playoff_cut_tied) return { after: fourth, contenders };
    // Before the draw the table is in ladder order, so the rows level with the 4th are one run.
    const cut = rows[fourth];
    active.filter(i => rows[i].wins === cut.wins && rows[i].points_diff === cut.points_diff).forEach(i => contenders.add(i));
    return { after: Math.max(fourth, ...contenders), contenders };
}
