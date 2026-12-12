import { PublicBracketSchema, type PublicBracketData } from '../../types';

/**
 * A Queen of the Court evening shaped like rally-api's `AmericanoBoard` JSON under the build
 * contract of 2026-12-10 (`variant: 'queen_of_court'`) and the owner's ranking rules of 2026-12-12,
 * simulated by those rules so every number on the board agrees with every other: winners of court k
 * move to min(k+1, courts), losers to max(k-1, 1); each court picks a pairing that repeats no
 * partnership (else the fallback); the ladder ranks by wins, then ladder point difference; the top
 * four play the three pairings on the top court; places 1–4 by playoff wins, then playoff point
 * difference. Rows level on both are a tie (the organiser's to order; here: ladder order, then seat
 * index). Deterministic (seeded), and a plain module: importing it registers no tests.
 *
 * Shared by the tests and by the preview harness (src/preview.tsx, `?variant=queen`).
 */

export type QueenState = 'mid' | 'tie' | 'playoff' | 'done';

export type QueenOptions = {
    state: QueenState;
    /** [first, last] per player; 4 × courts of them. Defaults to sixteen English names. */
    names?: Array<[string, string]>;
    courts?: number;
    ladderRounds?: number;
    /** A court's name as the club calls it. */
    courtName?: (rank: number) => string;
    /** Disqualify this player (index into `names`): their row goes last, struck through. */
    dqIndex?: number;
    /** Leave out every field the contract adds — an API from before Queen of the Court. */
    legacy?: boolean;
};

export const ENGLISH_NAMES: Array<[string, string]> = [
    ['Noa', 'Levi'], ['Dan', 'Cohen'], ['Gal', 'Mizrahi'], ['Maya', 'Peretz'],
    ['Tom', 'Biton'], ['Roi', 'Dahan'], ['Lior', 'Avraham'], ['Ido', 'Friedman'],
    ['Eden', 'Malka'], ['Yael', 'Azoulay'], ['Omer', 'Katz'], ['Shira', 'Ohana'],
    ['Amit', 'Segal'], ['Tal', 'Golan'], ['Noam', 'Shapira'], ['Hila', 'Rosen'],
];

/** mulberry32: a tiny seeded PRNG, so the evening is the same on every run. */
function prng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

type Seat = [number, number, number, number];
type Game = { round: number; rank: number; seat: Seat; score: [number, number] | null; status: string; fallback: boolean };

const PAIRINGS = (c: number[]): Seat[] => [
    [c[0], c[1], c[2], c[3]],
    [c[0], c[2], c[1], c[3]],
    [c[0], c[3], c[1], c[2]],
];
const key = (x: number, y: number): string => (x < y ? `${x}-${y}` : `${y}-${x}`);

/** The full ladder, every round played, under one seed. */
function simulateLadder(seed: number, n: number, courts: number, rounds: number): Game[] {
    const rand = prng(seed);
    const strength = Array.from({ length: n }, (_, i) => n - i + rand() * 6);
    const order = Array.from({ length: n }, (_, i) => i).sort(() => rand() - 0.5);
    let onCourt: number[][] = Array.from({ length: courts }, (_, k) => order.slice(4 * k, 4 * k + 4));
    const partners = new Set<string>();
    const games: Game[] = [];
    for (let r = 1; r <= rounds; r++) {
        const next: number[][] = Array.from({ length: courts }, () => []);
        onCourt.forEach((players, k) => {
            const rank = k + 1;
            const fresh = PAIRINGS(players).filter(([a1, a2, b1, b2]) => !partners.has(key(a1, a2)) && !partners.has(key(b1, b2)));
            const pool = fresh.length > 0 ? fresh : PAIRINGS(players);
            const seat = pool[Math.floor(rand() * pool.length)];
            partners.add(key(seat[0], seat[1]));
            partners.add(key(seat[2], seat[3]));
            const a = strength[seat[0]] + strength[seat[1]] + rand() * 10;
            const b = strength[seat[2]] + strength[seat[3]] + rand() * 10;
            // A ladder game may not end level: 24 points shared, 13–11 at the closest.
            const won = 13 + Math.floor(rand() * 7);
            const score: [number, number] = a >= b ? [won, 24 - won] : [24 - won, won];
            games.push({ round: r, rank, seat, score, status: 'completed', fallback: fresh.length === 0 });
            const [winners, losers] = a >= b ? [[seat[0], seat[1]], [seat[2], seat[3]]] : [[seat[2], seat[3]], [seat[0], seat[1]]];
            next[Math.min(rank + 1, courts) - 1].push(...winners);
            next[Math.max(rank - 1, 1) - 1].push(...losers);
        });
        onCourt = next;
    }
    return games;
}

type Tally = { wins: number; losses: number; pf: number; pa: number; games: number };

function tally(n: number, games: Game[]): Tally[] {
    const t: Tally[] = Array.from({ length: n }, () => ({ wins: 0, losses: 0, pf: 0, pa: 0, games: 0 }));
    games.filter(g => g.status === 'completed' && g.score).forEach(g => {
        const [sa, sb] = g.score!;
        [[g.seat[0], g.seat[1], sa, sb], [g.seat[2], g.seat[3], sb, sa]].forEach(([p1, p2, mine, theirs]) => {
            [p1, p2].forEach(p => {
                t[p].games += 1;
                t[p].pf += mine;
                t[p].pa += theirs;
                if (mine > theirs) t[p].wins += 1; else t[p].losses += 1;
            });
        });
    });
    return t;
}

/** The ladder order: wins, then ladder point difference, then the organiser's tie order (here: seat index). */
function ladderOrder(n: number, t: Tally[], dq: number | undefined): number[] {
    return Array.from({ length: n }, (_, i) => i).sort((x, y) => {
        if ((x === dq) !== (y === dq)) return x === dq ? 1 : -1;
        return t[y].wins - t[x].wins || (t[y].pf - t[y].pa) - (t[x].pf - t[x].pa) || x - y;
    });
}

const diffOf = (t: Tally): number => t.pf - t.pa;
/** Level on both ranking values: wins AND point difference. */
const level = (a: Tally, b: Tally): boolean => a.wins === b.wins && diffOf(a) === diffOf(b);

/**
 * The first seed whose finished ladder leaves 4th and 5th level on wins AND point difference, with
 * 3rd clear of them (the tie-at-the-cut case).
 */
function seedWithCutTie(n: number, courts: number, rounds: number, dq: number | undefined): number {
    for (let seed = 1; seed < 5000; seed++) {
        const t = tally(n, simulateLadder(seed, n, courts, rounds));
        const order = ladderOrder(n, t, dq).filter(i => i !== dq);
        if (level(t[order[3]], t[order[4]]) && !level(t[order[2]], t[order[3]])) return seed;
    }
    return 1;
}

export function queenBoard(options: QueenOptions) {
    const courts = options.courts ?? 4;
    const n = 4 * courts;
    const rounds = options.ladderRounds ?? 8;
    const names = options.names ?? (n === 16 ? ENGLISH_NAMES : Array.from({ length: n }, (_, i): [string, string] => [`P${i + 1}`, 'L']));
    const courtName = options.courtName ?? ((rank: number) => `Court ${rank}`);
    const dq = options.dqIndex;
    const { state } = options;

    const seed = seedWithCutTie(n, courts, rounds, dq);
    let games = simulateLadder(seed, n, courts, rounds);

    // Mid-ladder: rounds 1–4 played, round 5 on court — its top two courts in, the next one live
    // at 9–7, the bottom one not started. Later rounds are not drawn yet.
    const liveRound = Math.min(5, rounds);
    if (state === 'mid') {
        games = games.filter(g => g.round <= liveRound).map(g => {
            if (g.round < liveRound || g.rank > courts - 2) return g;
            if (g.rank === courts - 2) return { ...g, status: 'in_progress', score: [9, 7] as [number, number] };
            return { ...g, status: 'scheduled', score: null };
        });
    }

    const ladderTally = tally(n, games);
    const ladder = ladderOrder(n, ladderTally, dq);
    const finalists = ladder.filter(i => i !== dq).slice(0, 4);

    // The playoff: the three pairings of the four finalists on the top court, one game a round.
    const playoff: Game[] = [];
    if (state === 'playoff' || state === 'done') {
        const [f1, f2, f3, f4] = finalists;
        const seats: Seat[] = [[f1, f2, f3, f4], [f1, f3, f2, f4], [f1, f4, f2, f3]];
        const scores: Array<[number, number]> = [[14, 10], [11, 13], [15, 9]];
        seats.forEach((seat, i) => {
            const status = state === 'done' || i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'scheduled';
            const score = status === 'completed' ? scores[i] : status === 'in_progress' ? [6, 5] as [number, number] : null;
            playoff.push({ round: rounds + 1 + i, rank: 1, seat, score, status, fallback: false });
        });
    }
    // The playoff starts from zero: points for (kept for older clients), wins and point difference
    // over the three playoff games only.
    const playoffTally = new Map<number, Tally>();
    if (playoff.length > 0) {
        tally(n, playoff).forEach((pt, i) => { if (finalists.includes(i)) playoffTally.set(i, pt); });
    }
    const po = (i: number): Tally => playoffTally.get(i)!;

    // Places: with a playoff, 1–4 by playoff wins, then playoff difference (still level: ladder
    // order — the organiser's), then the ladder. A disqualified row last.
    const order = playoff.length > 0
        ? [...[...finalists].sort((x, y) => (po(y).wins - po(x).wins) || (diffOf(po(y)) - diffOf(po(x))) || finalists.indexOf(x) - finalists.indexOf(y)),
            ...ladder.filter(i => !finalists.includes(i))]
        : ladder;

    // Ties the organiser has not ordered: rows level on wins AND difference (the playoff's for a
    // finalist, else the ladder's). Before the playoff the organiser has ordered nothing; once it is
    // drawn, the cut group was ordered (it had to be).
    const value = (i: number): string => (playoffTally.has(i)
        ? `p${po(i).wins}:${diffOf(po(i))}`
        : `w${ladderTally[i].wins}:${diffOf(ladderTally[i])}`);
    const ordered = (i: number): boolean => playoff.length > 0 && !playoffTally.has(i) && level(ladderTally[i], ladderTally[finalists[3]]);
    const tieGroups: number[][] = [];
    order.forEach((i, pos) => {
        if (i === dq || ordered(i)) return;
        const prev = order[pos - 1];
        const last = tieGroups[tieGroups.length - 1];
        if (prev !== undefined && prev !== dq && !ordered(prev) && value(prev) === value(i)) {
            if (last && last[last.length - 1] === prev) last.push(i); else tieGroups.push([prev, i]);
        }
    });
    const tied = new Set(tieGroups.flat());
    const ladderDone = state !== 'mid';
    const playoffCutTied = state === 'tie' && tied.has(finalists[3]) && tied.has(ladder.filter(i => i !== dq)[4]);

    // `is_finalist` as rally-api sets it (`rank_places`): once the playoff is drawn, the four seated;
    // before, only the CERTAIN qualifiers (`playoff_qualifiers().certain`) — while the 4th is level
    // with the 5th on ladder wins AND difference and unordered, the rows above that group only
    // (three in the `tie` state). The organiser orders nothing before the draw here, so a level cut
    // is always unordered.
    const eligible = ladder.filter(i => i !== dq);
    const cutLevel = playoff.length === 0 && eligible.length > 4 && level(ladderTally[eligible[3]], ladderTally[eligible[4]]);
    const isFinalist = new Set(cutLevel ? finalists.filter(i => !level(ladderTally[i], ladderTally[finalists[3]])) : finalists);

    const id = (i: number): string => `p${i + 1}`;
    const reg = (i: number): string => `reg-${i + 1}`;
    const player = (i: number) => ({
        id: id(i), first_name: names[i][0], last_name: names[i][1], is_guest: false, skill_level: null,
        level_verified: null, level_reliability: null, mapped_skill_level: null, skill_tier: null,
    });
    const rawGame = (g: Game, isPlayoff: boolean) => ({
        id: `g${g.round}-${g.rank}`,
        tournament_id: 't-qc',
        round_number: g.round,
        round_name: isPlayoff ? 'Playoff' : `Round ${g.round}`,
        position_in_round: g.rank,
        match_format: 'tournament_social',
        team_a: { registration_id: null, team_name: null, player_1: player(g.seat[0]), player_2: player(g.seat[1]), is_lucky_loser: false },
        team_b: { registration_id: null, team_name: null, player_1: player(g.seat[2]), player_2: player(g.seat[3]), is_lucky_loser: false },
        team_a_placeholder: null,
        team_b_placeholder: null,
        winner_team: g.status === 'completed' && g.score ? (g.score[0] > g.score[1] ? 'team_a' : g.score[0] < g.score[1] ? 'team_b' : null) : null,
        status: g.status,
        sets: g.score ? [{ set_number: 1, team_a_score: g.score[0], team_b_score: g.score[1], is_tiebreak: false }] : [],
        scheduled_at: null,
        court_name: courtName(isPlayoff ? courts : g.rank),
        next_match_id: null,
        match_label: null,
    });

    // Movement: each player's court against the previous ladder round's.
    const courtOf = new Map<string, number>();
    games.forEach(g => g.seat.forEach(p => courtOf.set(`${g.round}:${p}`, g.rank)));
    const movement: Record<string, Record<string, string>> = {};
    const roundNumbers = [...new Set(games.map(g => g.round))];
    roundNumbers.filter(r => r > 1).forEach(r => {
        movement[String(r)] = {};
        games.filter(g => g.round === r).forEach(g => g.seat.forEach(p => {
            const before = courtOf.get(`${r - 1}:${p}`)!;
            movement[String(r)][id(p)] = g.rank > before ? 'up' : g.rank < before ? 'down' : 'stay';
        }));
    });

    const roundsOut = [
        ...roundNumbers.map(r => ({ round_number: r, round_name: `Round ${r}`, matches: games.filter(g => g.round === r).map(g => rawGame(g, false)) })),
        ...playoff.map(g => ({ round_number: g.round, round_name: 'Playoff', matches: [rawGame(g, true)] })),
    ];
    const playoffRounds = playoff.map(g => g.round);

    const standings = order.map((i, pos) => ({
        position: pos + 1,
        registration_id: reg(i),
        player: player(i),
        games: ladderTally[i].games,
        points_for: ladderTally[i].pf,
        points_against: ladderTally[i].pa,
        points_diff: ladderTally[i].pf - ladderTally[i].pa,
        wins: ladderTally[i].wins,
        ties: 0,
        losses: ladderTally[i].losses,
        is_paused: false,
        is_disqualified: i === dq,
        projected_final_court: null,
        is_tied: tied.has(i),
        playoff_points: playoffTally.has(i) ? po(i).pf : null,
        playoff_wins: playoffTally.has(i) ? po(i).wins : null,
        playoff_diff: playoffTally.has(i) ? diffOf(po(i)) : null,
        is_finalist: isFinalist.has(i),
    }));

    const board = {
        variant: 'queen_of_court',
        games_per_player: 7,
        courts,
        rounds_estimate: rounds + 3,
        current_round: state === 'mid' ? liveRound : null,
        next_round: null,
        rounds: roundsOut,
        extras: {},
        resting: {},
        owed: [],
        needs_rebuild_from: null,
        standings,
        is_finished: state === 'done',
        final_round_enabled: true,
        final_round_number: playoffRounds[0] ?? null,
        final_round_ready: ladderDone && playoff.length === 0 && !playoffCutTied,
        final_round_editable: false,
        final_sections: [],
        ladder_rounds: rounds,
        movement,
        fallback_games: games.filter(g => g.fallback).map(g => `g${g.round}-${g.rank}`),
        playoff_rounds: playoffRounds,
        playoff_ready: ladderDone && playoff.length === 0 && !playoffCutTied,
        playoff_editable: false,
        tie_groups: tieGroups.map(g => g.map(reg)),
        playoff_cut_tied: playoffCutTied,
    };
    if (!options.legacy) return board;
    // An API from before the contract: no queen fields at all, and every row without them.
    const without = <T extends object>(o: T, keys: string[]): Partial<T> =>
        Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as Partial<T>;
    return {
        ...without(board, ['ladder_rounds', 'movement', 'fallback_games', 'playoff_rounds', 'playoff_ready', 'playoff_editable', 'tie_groups', 'playoff_cut_tied']),
        standings: standings.map(row => without(row, ['is_tied', 'playoff_points', 'playoff_wins', 'playoff_diff', 'is_finalist'])),
    };
}

/** The public-bracket envelope around a Queen of the Court board, parsed as the page receives it. */
export function queenBracket(board: unknown, name = 'Queen of the Court night'): PublicBracketData {
    return PublicBracketSchema.parse({
        tournament_id: 't-qc',
        tournament_name: name,
        structure: 'americano',
        club_name: null,
        club_logo_url: null,
        sponsors: [],
        videos: [],
        groups: null,
        knockout_rounds: null,
        plate_rounds: null,
        league_standings: null,
        third_place_match: null,
        americano: board,
    });
}
