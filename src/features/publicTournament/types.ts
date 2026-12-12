import { z } from 'zod';

export const BRACKET_THEMES = ['dark', 'light', 'gradient'] as const;
export type BracketTheme = (typeof BRACKET_THEMES)[number];

export const PublicPlayerSchema = z.object({
    id: z.string().catch(''),
    first_name: z.string().nullish().catch(null),
    last_name: z.string().nullish().catch(null),
    skill_level: z.number().nullish().catch(null),
    is_guest: z.boolean().nullish().catch(null),
});
export type PublicPlayer = z.infer<typeof PublicPlayerSchema>;

export const PublicTeamSchema = z.object({
    team_name: z.string().nullish().catch(null),
    player_1: PublicPlayerSchema.nullish().catch(null),
    player_2: PublicPlayerSchema.nullish().catch(null),
    /** Promoted into a main-knockout bye slot by best-loser ranking. Main knockout only. */
    is_lucky_loser: z.boolean().nullish().catch(null),
});
export type PublicTeam = z.infer<typeof PublicTeamSchema>;

export const SetScoreSchema = z.object({
    team_a_score: z.number().catch(0),
    team_b_score: z.number().catch(0),
    is_tiebreak: z.boolean().nullish().catch(null),
});
export type SetScore = z.infer<typeof SetScoreSchema>;

/** An empty first-round knockout side, named by what will fill it (API `SlotPlaceholder`). */
export const SlotPlaceholderSchema = z.object({
    kind: z.enum(['group_position', 'lucky_loser']),
    group: z.string().nullish().catch(null),
    position: z.number().nullish().catch(null),
});
export type SlotPlaceholder = z.infer<typeof SlotPlaceholderSchema>;

export const PublicMatchSchema = z.object({
    id: z.string(),
    match_label: z.union([z.string(), z.number()]).nullish().catch(null),
    /** Round-robin round within a group (1-based). Knockout matches use 100+ offsets. */
    round_number: z.number().nullish().catch(null),
    team_a: PublicTeamSchema.nullish().catch(null),
    team_b: PublicTeamSchema.nullish().catch(null),
    team_a_placeholder: SlotPlaceholderSchema.nullish().catch(null),
    team_b_placeholder: SlotPlaceholderSchema.nullish().catch(null),
    sets: z.array(SetScoreSchema).catch([]),
    winner_team: z.enum(['team_a', 'team_b']).nullish().catch(null),
    next_match_id: z.string().nullish().catch(null),
    status: z.string().catch('scheduled'),
    court_name: z.string().nullish().catch(null),
    scheduled_at: z.string().nullish().catch(null),
    /**
     * The game's seat in its round (1-based). An Americano's final seats places 4k+1…4k+4 on seat
     * k+1, so the seat — not the game's index after cancelled games are dropped — names who plays.
     */
    position_in_round: z.number().nullish().catch(null),
});
export type PublicMatch = z.infer<typeof PublicMatchSchema>;

export const PublicRoundSchema = z.object({
    round_number: z.number(),
    round_name: z.string().catch(''),
    matches: z.array(PublicMatchSchema).catch([]),
});
export type PublicRound = z.infer<typeof PublicRoundSchema>;

export const PublicStandingSchema = z.object({
    position: z.number(),
    /**
     * Removed from the competition mid-tournament. The row is still sent so a
     * group that loses a team stays legible, but its record was voided, so the
     * stats below are all zero and must render as dashes rather than numbers
     * that would contradict the rows above.
     *
     * `.catch(false)` is load-bearing: `standings` is parsed with
     * `z.array(...).catch([])`, so a single element failing validation blanks
     * the entire group's table — silently.
     */
    is_disqualified: z.boolean().catch(false),
    player_name: z.string().nullish().catch(null),
    team_name: z.string().nullish().catch(null),
    player_1: PublicPlayerSchema.nullish().catch(null),
    player_2: PublicPlayerSchema.nullish().catch(null),
    matches_played: z.number().nullish().catch(null),
    wins: z.number().catch(0),
    losses: z.number().catch(0),
    sets_won: z.number().catch(0),
    sets_lost: z.number().catch(0),
    games_won: z.number().catch(0),
    games_lost: z.number().catch(0),
    points: z.number().nullish().catch(null),
    /**
     * Americano rows only — set by `toLiveBoard` (../americano.ts), never sent for a league or a
     * group: games drawn, and points scored minus conceded. An Americano row carries its total
     * points in `points` above.
     */
    ties: z.number().nullish().catch(null),
    points_diff: z.number().nullish().catch(null),
    /** Americano rows only (`toLiveBoard`): the final court this player would play on if it were drawn now. */
    projected_final_court: z.number().nullish().catch(null),
});
export type PublicStanding = z.infer<typeof PublicStandingSchema>;

export const PublicGroupSchema = z.object({
    group_name: z.string().catch(''),
    matches: z.array(PublicMatchSchema).catch([]),
    standings: z.array(PublicStandingSchema).catch([]),
});
export type PublicGroup = z.infer<typeof PublicGroupSchema>;

export const PublicSponsorSchema = z.object({
    name: z.string().catch(''),
    image_url: z.string().nullish().catch(null),
    website_url: z.string().nullish().catch(null),
});
export type PublicSponsor = z.infer<typeof PublicSponsorSchema>;

export const PublicVideoSchema = z.object({
    id: z.string().catch(''),
    label: z.string().nullish().catch(null),
    /** User-facing host name ("YouTube"). Display only — never branch on it. */
    provider: z.string().catch(''),
    /** Server-rendered, already provider-correct. The page puts this in an iframe as-is. */
    embed_url: z.string().catch(''),
    /** Original link, for the "open on provider" fallback when an embed is blocked. */
    url: z.string().nullish().catch(null),
    display_order: z.number().nullish().catch(null),
});
export type PublicVideo = z.infer<typeof PublicVideoSchema>;

/**
 * One player's line in an Americano table (rally-api `AmericanoStandingEntry`). Every field
 * `.catch`es: `standings` is parsed with `z.array(...).catch([])`, so one bad row must degrade
 * that row, never blank the whole table.
 */
export const PublicAmericanoStandingSchema = z.object({
    position: z.number().catch(0),
    player: PublicPlayerSchema.nullish().catch(null),
    games: z.number().catch(0),
    points_for: z.number().catch(0),
    points_against: z.number().catch(0),
    /** points_for − points_against. On Queen of the Court: the LADDER games only, never the playoff. */
    points_diff: z.number().catch(0),
    wins: z.number().catch(0),
    ties: z.number().catch(0),
    losses: z.number().catch(0),
    /** rally-api Plan C. An API build without it sends nothing, which reads as false. */
    is_disqualified: z.boolean().catch(false),
    /**
     * rally-api 2026-10-04: the court (1-based) this player would play the final on if it were
     * drawn now. Null once it is drawn, when the evening has no final, and for anyone sitting it
     * out (paused, disqualified, no game yet, below the last full group). Null from an older API.
     */
    projected_final_court: z.number().nullable().catch(null),
    /**
     * Queen of the Court (rally-api contract 2026-12-10) — every field below defaults to what an
     * older API means by sending nothing. The row's registration, which `tie_groups` lists.
     */
    registration_id: z.string().nullish().catch(null),
    /**
     * Level with a neighbour on BOTH ranking values — wins, then point difference (the ladder's, or
     * the playoff's for places 1–4) — and not yet ordered by the organiser.
     */
    is_tied: z.boolean().catch(false),
    /**
     * Points scored in the playoff, for the finalists once a playoff exists; null otherwise. Kept
     * for an API from before the 2026-12-12 ranking rules; the page ranks and shows the two below.
     */
    playoff_points: z.number().nullish().catch(null),
    /**
     * rally-api 2026-12-12 (owner-confirmed ranking): the finalist's wins and point difference over
     * the three playoff games only (the playoff starts from zero) — places 1–4 are ordered by these,
     * wins first. Null for everyone else, before the playoff is drawn, and from an older API.
     */
    playoff_wins: z.number().nullish().catch(null),
    playoff_diff: z.number().nullish().catch(null),
    /** One of the playoff seats (projected before the draw). */
    is_finalist: z.boolean().catch(false),
});
export type PublicAmericanoStanding = z.infer<typeof PublicAmericanoStandingSchema>;

/**
 * One section of an Americano's final round (rally-api 2026-10-08, `AmericanoFinalSection`): its
 * final courts (1-based), its name (null = label the courts by their places) and whether its games
 * count. Court 1's entry is the Final. The places are not read: a court's places follow from its
 * number. A malformed field degrades that field only.
 */
export const PublicAmericanoFinalSectionSchema = z.object({
    name: z.string().nullable().catch(null),
    courts: z.array(z.number()).catch([]),
    counts: z.boolean().catch(true),
});
export type PublicAmericanoFinalSection = z.infer<typeof PublicAmericanoFinalSectionSchema>;

/**
 * The `americano` block of the public bracket (rally-api `AmericanoBoard`), sent only when
 * `structure === 'americano'`. Only what the live page draws is parsed; zod drops the rest.
 * Each game is an ordinary match: four players, one set holding the points, `winner_team` null
 * on a tie.
 */
export const PublicAmericanoSchema = z.object({
    rounds: z.array(PublicRoundSchema).catch([]),
    /** Round number (a string: JSON keys are) → the players sitting that round out. Every round. */
    resting: z.record(z.string(), z.array(PublicPlayerSchema)).catch({}),
    standings: z.array(PublicAmericanoStandingSchema).catch([]),
    /** rally-api 2026-10-04: the final round's number once drawn; null before (or from an older API). */
    final_round_number: z.number().nullable().catch(null),
    /** The evening ends with a final round by ranking (rally-api 2026-10-03); false from an older API. */
    final_round_enabled: z.boolean().catch(false),
    /** rally-api 2026-10-08: the final round's sections, which title its courts; [] from an older API. */
    final_sections: z.array(PublicAmericanoFinalSectionSchema).catch([]),
    /**
     * Queen of the Court (rally-api contract 2026-12-10). Every field below is optional on the wire
     * and defaults to "not a Queen of the Court evening", so an older API changes nothing.
     *
     * `'americano'` or `'queen_of_court'`; the page branches on the latter (`isQueenOfCourt`).
     */
    variant: z.string().nullish().catch(null),
    /** The evening's court count; for Queen of the Court, court `courts` is the TOP court. */
    courts: z.number().nullish().catch(null),
    /** How many ladder rounds the evening plays (cfg.rounds); null for every other variant. */
    ladder_rounds: z.number().nullish().catch(null),
    /**
     * Round number → player id (the same ids as the games' players) → how that player moved from
     * their court in the previous ladder round. Absent for round 1 and for the playoff. An unknown
     * value draws no arrow rather than a wrong one.
     */
    movement: z.record(z.string(), z.record(z.string(), z.string())).catch({}),
    /** The drawn playoff rounds' numbers (three games, one per round, named "Playoff"). */
    playoff_rounds: z.array(z.number()).catch([]),
    /** The 4th and 5th places are level on wins and point difference, unordered: no playoff draw yet. */
    playoff_cut_tied: z.boolean().catch(false),
    /** Registration ids level on wins AND point difference and not fully ordered, one list per group, in table order. */
    tie_groups: z.array(z.array(z.string())).catch([]),
    /** The evening is complete (rally-api sets it with the tournament's status). */
    is_finished: z.boolean().catch(false),
});
export type PublicAmericano = z.infer<typeof PublicAmericanoSchema>;

export const PublicBracketSchema = z.object({
    tournament_id: z.string(),
    tournament_name: z.string().catch(''),
    structure: z.string().catch('single_elimination'),
    club_name: z.string().nullish().catch(null),
    club_logo_url: z.string().nullish().catch(null),
    sponsors: z.array(PublicSponsorSchema).catch([]),
    videos: z.array(PublicVideoSchema).catch([]),
    knockout_rounds: z.array(PublicRoundSchema).catch([]),
    plate_rounds: z.array(PublicRoundSchema).catch([]),
    league_standings: z.array(PublicStandingSchema).nullish().catch(null),
    groups: z.array(PublicGroupSchema).nullish().catch(null),
    third_place_match: PublicMatchSchema.nullish().catch(null),
    /** Americano only. Malformed → null, and the page shows its ordinary empty board. */
    americano: PublicAmericanoSchema.nullish().catch(null),
});
export type PublicBracketData = z.infer<typeof PublicBracketSchema>;
