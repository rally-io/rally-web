import type { TFunction } from 'i18next';
import { isAmericanoLive } from './americano';
import { activeRoundIndex, roundStateOf } from './utils';
import type { PublicAmericano, PublicAmericanoStanding, PublicBracketData, PublicMatch, PublicRound } from './types';

/**
 * Queen of the Court (מלכת המגרש) on the live page — rally-api contract 2026-12-10, ranking rules
 * confirmed by the owner 2026-12-12 (ladder: wins, then ladder point difference; places 1–4: playoff
 * wins, then playoff point difference). The API breaks every remaining tie itself (addendum
 * 2026-12-12 (2): points scored, court history, a stable coin toss), so the order it sends is total —
 * no two rows share a place and the page marks no ties. A variant of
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

/** The playoff always seats four (rally-api `queen.PLAYOFF_SIZE`); the API sends no field for it. */
export const PLAYOFF_SIZE = 4;

/**
 * The index of the row the ladder table's cut line goes under; -1 for no line. The line always
 * stands for the playoff's four seats — never a count of `is_finalist` rows. The API's order is
 * total (it breaks every tie itself), so the line always sits under place 4:
 *
 * - Playoff drawn: under the last seated finalist still in (rows with a playoff line).
 * - Otherwise: under the fourth row still in (a disqualified row sits last and never counts).
 *
 * Nothing before the first game is in (the table is registration order then).
 */
export function playoffCut(board: PublicAmericano): number {
    const rows = board.standings;
    if (!rows.some(s => s.games > 0)) return -1;
    const active = rows.flatMap((s, i) => (s.is_disqualified ? [] : [i]));
    if (rows.some(hasPlayoffLine)) {
        const seated = active.filter(i => hasPlayoffLine(rows[i]));
        return seated[seated.length - 1] ?? -1;
    }
    if (active.length === 0) return -1;
    return active[Math.min(PLAYOFF_SIZE, active.length) - 1];
}
