import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { FitText } from './FitText';
import { RatingChip } from './RatingChip';
import { DiffLabel, SignedDiff } from './SignedDiff';
import { TvCard, TvCardColumns } from './TvCard';
import { hasPlayoffLine, playoffCut, PLAYOFF_SIZE, sharedPlaces } from '../queen';
import { playerFullName } from '../utils';
import type { PublicAmericano, PublicAmericanoStanding } from '../types';

type QueenLadderProps = {
    board: PublicAmericano;
    isBigScreen: boolean;
};

type Row = {
    s: PublicAmericanoStanding;
    index: number;
    /** The place a tied row shares with the rest of its tie; null when not tied. */
    shared: number | null;
    /** Holds a playoff seat: above the cut line and not still contending for it. */
    finalist: boolean;
    /** Level with the 4th for the last seat(s) while the cut is tied: above the line, outlined. */
    contender: boolean;
};

/**
 * A Queen of the Court evening's table: wins, losses and the ladder's point difference (+/-), in
 * the order the API sends (owner's rules 2026-12-12 — places 1–4 by playoff wins then playoff
 * difference once there is a playoff, the rest by ladder wins then ladder difference; rows still
 * level on both are ordered by the organiser). No points for / against columns on the public page
 * (owner: fewer numbers). The playoff seats are highlighted and closed off by the cut line, which
 * always reads the playoff's four seats; while the cut is tied the line sits under the tied group
 * and that group's rows are outlined (`playoffCut`). A row level with a neighbour that the
 * organiser has not ordered reads the shared place (5) on each row of the tie. Once a playoff exists the finalists' playoff wins and playoff +/- get their own column.
 */
export function QueenLadder({ board, isBigScreen }: QueenLadderProps): React.ReactElement {
    const { t } = useTranslation();
    const standings = board.standings;
    // Until a game is played every row is level and the order is registration order: nothing is
    // highlighted, tied or cut yet (the group card's rule).
    const ranked = standings.some(s => s.games > 0);
    const shared = ranked ? sharedPlaces(board) : new Map<number, number>();
    const showPlayoff = standings.some(hasPlayoffLine);
    // The cut line always reads the playoff's size, four; while the cut is tied it sits under the
    // tied group (see playoffCut) and the rows of that group are outlined, not highlighted.
    const cut = playoffCut(board);
    const rows: Row[] = standings.map((s, index) => {
        const contender = cut.contenders.has(index);
        return {
            s, index, shared: shared.get(index) ?? null, contender,
            finalist: !s.is_disqualified && index <= cut.after && !contender,
        };
    });
    const cutNote = ranked && board.playoff_cut_tied && !showPlayoff ? (
        <p data-testid="queen-cut-tied" className={cn('text-center font-bold text-(--pb-text-muted)', isBigScreen ? 'text-[14px]' : 'text-xs')}>
            {t('public_bracket.queen.cut_tied', 'Level on wins and point difference for a playoff seat — the organizer will set the order')}
        </p>
    ) : null;

    if (!isBigScreen) {
        return (
            <div className="flex flex-col gap-2 px-4 pb-8">
                {cutNote}
                <div data-testid="queen-ladder" className="overflow-hidden rounded-xl border border-(--pb-border) bg-(--pb-card)">
                    <div className="flex items-center gap-2 border-b border-(--pb-border) bg-(--pb-card-header) px-3 py-2 text-[9px] font-black uppercase text-(--pb-text-faint)">
                        <span className="min-w-0 flex-1 text-[10px] tracking-widest">{t('public_bracket.standings', 'Standings')}</span>
                        <PhoneColumns showPlayoff={showPlayoff} />
                    </div>
                    {rows.map(row => (
                        <React.Fragment key={`${row.s.position}-${row.s.player?.id ?? row.index}`}>
                            <PhoneRow row={row} ranked={ranked} showPlayoff={showPlayoff} first={row.index === 0} />
                            {row.index === cut.after && row.index < rows.length - 1 && <CutLine count={PLAYOFF_SIZE} isBigScreen={false} />}
                        </React.Fragment>
                    ))}
                </div>
            </div>
        );
    }

    const columns = splitColumns(rows);
    const perColumn = Math.max(...columns.map(c => c.rows.length));
    // Row height by the longest column: past nine rows dense, past twelve tight (measured at
    // 1600×900 in /preview.html, `variant=queen&courts=N`). Three or more columns narrow the
    // number columns so the names keep some width.
    const height: RowHeight = perColumn > 12 ? 'tight' : perColumn > 9 ? 'dense' : 'normal';
    const narrow = columns.length >= 3;
    const w = narrow ? NARROW : WIDE;
    return (
        <div className="flex h-full min-h-0 flex-col justify-center gap-3 px-8 pb-5">
            {cutNote && <div className="shrink-0">{cutNote}</div>}
            <div className={cn('grid min-h-0', narrow ? 'gap-3' : 'gap-5', GRID_COLS[columns.length] ?? 'grid-cols-4')}>
                {columns.map(col => {
                    // Only the column holding the finalists has the playoff column; the others give
                    // that width to the names.
                    const colPlayoff = showPlayoff && col.rows.some(r => hasPlayoffLine(r.s));
                    return (
                    <TvCard
                        key={col.from}
                        header={(
                            <p className="truncate text-[15px] font-extrabold text-(--pb-text)">
                                {t('public_bracket.places_range', { from: col.from, to: col.to, defaultValue: 'Places {{from}}–{{to}}' })}
                            </p>
                        )}
                    >
                        {/* Labels over the cells: the rows sit in px-3 and pad px-3 (wide) or
                            px-1.5 (narrow), so the narrow labels pad 18px, not 24. */}
                        <TvCardColumns className={narrow ? 'px-[18px]' : undefined}>
                            <span className={cn(w.place, 'shrink-0')} />
                            <span className="flex-1" />
                            <span className={cn(w.wl, 'shrink-0 text-center')}>{t('public_bracket.col_wins', 'W')}</span>
                            <span className={cn(w.wl, 'shrink-0 text-center')}>{t('public_bracket.col_losses', 'L')}</span>
                            <DiffLabel className={cn(w.diff, 'shrink-0 text-center')} />
                            {colPlayoff && <span className={cn(w.playoff, 'shrink-0 text-center text-(--pb-highlight)')}>{t('public_bracket.queen.col_playoff', 'Playoff')}</span>}
                        </TvCardColumns>
                        <div data-testid="queen-ladder" className="flex flex-col gap-0.5 px-3 pb-2">
                            {col.rows.map(row => (
                                <React.Fragment key={`${row.s.position}-${row.s.player?.id ?? row.index}`}>
                                    <TvRow row={row} ranked={ranked} showPlayoff={colPlayoff} height={height} w={w} />
                                    {row.index === cut.after && row.index < rows.length - 1 && <CutLine count={PLAYOFF_SIZE} isBigScreen />}
                                </React.Fragment>
                            ))}
                        </div>
                    </TvCard>
                    );
                })}
            </div>
        </div>
    );
}

/** The row's place. A tied row shows the place its tie shares, as a plain number (owner feedback
 * 2026-12-12: no "=" sign); the banner above the table says a tie is waiting for the organiser. */
function Place({ row }: { row: Row }): React.ReactElement {
    const { t } = useTranslation();
    if (row.s.is_disqualified) return <>—</>;
    if (row.shared == null) return <>{row.s.position}</>;
    return (
        <span data-testid="tied-place" title={t('public_bracket.queen.tied', 'Level on wins and point difference')}>
            {row.shared}
        </span>
    );
}

function rowName(s: PublicAmericanoStanding): string {
    return s.player ? playerFullName(s.player) : '';
}

function DqBadge({ small }: { small?: boolean }): React.ReactElement {
    const { t } = useTranslation();
    return (
        <span className={cn(
            'shrink-0 rounded font-black uppercase tracking-widest text-(--pb-text-faint) ring-1 ring-(--pb-border)',
            small ? 'px-1 py-0.5 text-[8px]' : 'px-1.5 py-0.5 text-[10px]',
        )}>
            {t('public_bracket.disqualified', 'Disqualified')}
        </span>
    );
}

/**
 * A row still contending for the last playoff seat(s) while the cut is tied: a dashed outline in
 * the highlight colour, drawn inside the row (an outline takes no layout space, so no row grows).
 */
const CONTENDER = 'outline-1 -outline-offset-1 outline-dashed outline-(--pb-highlight)';

type RowHeight = 'normal' | 'dense' | 'tight';
type Widths = { place: string; wl: string; diff: string; playoff: string; poWins: string; poDiff: string };
/**
 * The playoff column holds two numbers — playoff wins and playoff +/- — under one "Playoff" label,
 * each in a fixed slot with a gap so "−12" and "0" never read as one number.
 */
const WIDE: Widths = { place: 'w-8', wl: 'w-9', diff: 'w-12', playoff: 'w-28', poWins: 'w-9', poDiff: 'w-12' };
const NARROW: Widths = { place: 'w-7', wl: 'w-7', diff: 'w-10', playoff: 'w-20', poWins: 'w-7', poDiff: 'w-10' };
const GRID_COLS: Record<number, string> = { 1: 'mx-auto w-full max-w-3xl grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };

function TvRow({ row, ranked, showPlayoff, height, w }: { row: Row; ranked: boolean; showPlayoff: boolean; height: RowHeight; w: Widths }): React.ReactElement {
    const { s } = row;
    const dense = height !== 'normal';
    const tight = height === 'tight';
    const narrow = w === NARROW;
    const num = tight || narrow ? 'text-[14px]' : 'text-[16px]';
    const big = tight ? 'text-[16px]' : dense ? 'text-[19px]' : 'text-[22px]';
    const dq = s.is_disqualified;
    const { finalist, contender } = row;
    return (
        <div
            data-testid="queen-row"
            data-finalist={finalist || undefined}
            data-contender={contender || undefined}
            data-tied={(ranked && s.is_tied) || undefined}
            className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-xl',
                contender && CONTENDER,
                narrow ? 'px-1.5' : 'px-3',
                tight ? 'min-h-7' : dense ? 'min-h-10' : 'min-h-[52px]',
                finalist && 'bg-(--pb-winner-bg)',
                dq && 'opacity-60',
            )}
        >
            {/* Owner feedback 2026-12-12: the place is a small, muted label, not a big numeral. */}
            <span data-testid="queen-place" className={cn(w.place, num, 'shrink-0 text-center font-bold tabular-nums', finalist ? 'text-(--pb-highlight)' : 'text-(--pb-text-faint)')}>
                <Place row={row} />
            </span>
            {/* Narrow columns wrap the disqualified badge under the name rather than squeeze it. */}
            <span className={cn('flex min-w-0 flex-1 items-center', narrow ? 'flex-wrap gap-x-2' : 'gap-2')}>
                <FitText
                    text={rowName(s)}
                    maxPx={tight ? 14 : dense ? 17 : 20}
                    minPx={narrow ? 9 : 11}
                    wrapAtFloor
                    className={cn('min-w-0 font-extrabold', dq ? 'text-(--pb-text-muted) line-through' : 'text-(--pb-text)')}
                />
                <RatingChip rating={s.player?.skill_level} />
                {dq && <DqBadge small={narrow} />}
            </span>
            <span className={cn(w.wl, 'shrink-0 rounded-lg text-center font-black tabular-nums', tight ? 'py-0' : 'py-0.5', big, finalist ? 'text-(--pb-highlight)' : 'bg-(--pb-card-raised) text-(--pb-text)')}>
                {s.wins}
            </span>
            <span className={cn(w.wl, num, 'shrink-0 text-center font-bold tabular-nums text-(--pb-text-muted)')}>{s.losses}</span>
            {/* The LADDER difference (the API's points_diff; the playoff's is in its own column). */}
            <span className={cn(w.diff, num, 'shrink-0 text-center font-bold')}>
                <SignedDiff value={s.points_diff} muted={dq} testId="ladder-diff" />
            </span>
            {showPlayoff && (
                <span data-testid="playoff-line" className={cn(w.playoff, 'flex shrink-0 items-center justify-center gap-1.5')}>
                    {hasPlayoffLine(s) && <PlayoffLine s={s} winsClass={cn(w.poWins, big, 'font-black')} diffClass={cn(w.poDiff, num, 'font-bold')} />}
                </span>
            )}
        </div>
    );
}

function PhoneColumns({ showPlayoff }: { showPlayoff: boolean }): React.ReactElement {
    const { t } = useTranslation();
    // One element per column, in this row's own direction, so under RTL the labels reverse with
    // the cells under them — never one joined "W–L" string.
    return (
        <span className="flex shrink-0 gap-2">
            <span className="w-5 text-center">{t('public_bracket.col_wins', 'W')}</span>
            <span className="w-5 text-center">{t('public_bracket.col_losses', 'L')}</span>
            <DiffLabel className="w-8 text-center" />
            {showPlayoff && <span className="w-[76px] text-center text-(--pb-highlight)">{t('public_bracket.queen.col_playoff', 'Playoff')}</span>}
        </span>
    );
}

function PhoneRow({ row, ranked, showPlayoff, first }: { row: Row; ranked: boolean; showPlayoff: boolean; first: boolean }): React.ReactElement {
    const { s } = row;
    const dq = s.is_disqualified;
    const { finalist, contender } = row;
    return (
        <div
            data-testid="queen-row"
            data-finalist={finalist || undefined}
            data-contender={contender || undefined}
            data-tied={(ranked && s.is_tied) || undefined}
            className={cn(
                'flex items-center gap-2 px-3 py-2 text-xs',
                contender && CONTENDER,
                !first && 'border-t border-(--pb-border)',
                finalist && 'bg-(--pb-winner-bg)',
                dq && 'opacity-60',
            )}
        >
            <span className={cn('w-7 shrink-0 font-black tabular-nums', finalist ? 'text-(--pb-highlight)' : 'text-(--pb-text-faint)')}>
                <Place row={row} />
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <FitText
                    text={rowName(s)}
                    maxPx={13}
                    minPx={9}
                    wrapAtFloor
                    className={cn('min-w-0 font-bold', dq ? 'text-(--pb-text-muted) line-through' : 'text-(--pb-text)')}
                />
                {dq && <DqBadge small />}
            </span>
            <span className="flex shrink-0 items-center gap-2 font-extrabold tabular-nums">
                <span className={cn('w-5 text-center', finalist ? 'text-(--pb-highlight)' : 'text-(--pb-text)')}>{s.wins}</span>
                <span className="w-5 text-center text-(--pb-text-muted)">{s.losses}</span>
                <span className="w-8 text-center">
                    <SignedDiff value={s.points_diff} muted={dq} testId="ladder-diff" />
                </span>
                {showPlayoff && (
                    <span data-testid="playoff-line" className="flex w-[76px] items-center justify-center gap-2">
                        {hasPlayoffLine(s) && <PlayoffLine s={s} winsClass="w-5" diffClass="w-10" />}
                    </span>
                )}
            </span>
        </div>
    );
}

/**
 * A finalist's playoff wins and playoff +/-, in this row's own direction (so under RTL they sit in
 * the same order as W … +/- before them). From an API before 2026-12-12, which sends only playoff
 * points, the wins cell is empty rather than a number that means something else.
 */
function PlayoffLine({ s, winsClass, diffClass }: { s: PublicAmericanoStanding; winsClass?: string; diffClass?: string }): React.ReactElement {
    return (
        <>
            <span data-testid="playoff-wins" className={cn('shrink-0 text-center tabular-nums text-(--pb-highlight)', winsClass)}>
                {s.playoff_wins ?? ''}
            </span>
            <span className={cn('shrink-0 text-center', diffClass)}>
                <SignedDiff value={s.playoff_diff} testId="playoff-diff" />
            </span>
        </>
    );
}

/** The line under the last playoff seat (or, while the cut is tied, under the tied group). */
function CutLine({ count, isBigScreen }: { count: number; isBigScreen: boolean }): React.ReactElement {
    const { t } = useTranslation();
    return (
        <p
            data-testid="queen-cut-line"
            className={cn(
                "flex shrink-0 items-center gap-2 font-black uppercase tracking-wider text-(--pb-highlight) after:h-px after:flex-1 after:border-t after:border-dashed after:border-(--pb-highlight) after:opacity-60 after:content-['']",
                isBigScreen ? 'px-3 py-0.5 text-[12px]' : 'px-3 py-1 text-[9px]',
            )}
        >
            {t('public_bracket.queen.cut_line', { num: count, defaultValue: 'Top {{num}} play the playoff' })}
        </p>
    );
}

type Column = { from: number; to: number; rows: Row[] };

/** Rows a column holds before the table takes another column (measured at 1600×900, dense rows). */
const ROWS_PER_COLUMN = 11;

/**
 * One card up to ten players; past that as many columns as keep each to eleven rows — two for
 * sixteen players, three for thirty-two — up to four, split evenly. Sixty-four players (sixteen
 * courts) is four columns of sixteen tight rows.
 */
function splitColumns(rows: Row[]): Column[] {
    if (rows.length <= 10) return [{ from: 1, to: Math.max(rows.length, 1), rows }];
    const count = Math.min(4, Math.max(2, Math.ceil(rows.length / ROWS_PER_COLUMN)));
    const per = Math.ceil(rows.length / count);
    return Array.from({ length: count }, (_, i) => rows.slice(i * per, (i + 1) * per))
        .filter(chunk => chunk.length > 0)
        .map((chunk, i) => ({ from: i * per + 1, to: i * per + chunk.length, rows: chunk }));
}
