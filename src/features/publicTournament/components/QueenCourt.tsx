import React from 'react';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FitText } from './FitText';
import { MoveArrow } from './MoveArrow';
import { TieLabel } from './TieLabel';
import { movementOf } from '../queen';
import { NAME_TONE_CLASS, SCORE_TONE_CLASS, isFinishedStatus, isLiveStatus, nameTone, playerFullName, scoreTone } from '../utils';
import type { PublicAmericano, PublicMatch, PublicPlayer } from '../types';

/**
 * `wide`: the venue screen's ladder row — the court, then pair A, the two scores and pair B side
 * by side, one court a row so the courts stack like the ladder they are. `card`: the court as a
 * small card, the pairs on two lines — the phone, and a venue screen with nine or more courts.
 */
export type QueenCourtLayout = 'wide' | 'card';
export type QueenCourtSize = 'lg' | 'md' | 'sm';

const NAME_PX: Record<QueenCourtSize, number> = { lg: 26, md: 20, sm: 15 };
const ARROW_PX: Record<QueenCourtSize, number> = { lg: 22, md: 18, sm: 14 };

type QueenCourtProps = {
    match: PublicMatch;
    /** The court's rank (its seat in the round); the highest is the top court. */
    rank: number;
    isTop: boolean;
    /** The board's `movement`, read for this game's round. */
    board: PublicAmericano | null | undefined;
    layout: QueenCourtLayout;
    size: QueenCourtSize;
};

export function QueenCourt({ match, rank, isTop, board, layout, size }: QueenCourtProps): React.ReactElement {
    const { t } = useTranslation();
    const isLive = isLiveStatus(match.status);
    const isDone = isFinishedStatus(match.status);
    const isTie = scoreTone(match, 'team_a') === 'tie';
    const round = match.round_number ?? 0;
    const courtName = match.court_name || t('public_bracket.queen.court_n', { num: rank, defaultValue: 'Court {{num}}' });

    const players = (side: 'team_a' | 'team_b'): PublicPlayer[] => {
        const team = side === 'team_a' ? match.team_a : match.team_b;
        return [team?.player_1, team?.player_2].filter((p): p is PublicPlayer => Boolean(p));
    };
    const score = (side: 'team_a' | 'team_b'): number | null => {
        const set = match.sets[0];
        if (!set) return null;
        return side === 'team_a' ? set.team_a_score : set.team_b_score;
    };

    // One player per line, the arrow on the line's outer edge: pair B's lines mirror pair A's in
    // the wide row, so both arrows sit away from the scores in the middle.
    const pair = (side: 'team_a' | 'team_b', mirrored: boolean): React.ReactElement => (
        <div className={cn('flex min-w-0 flex-1 flex-col', size === 'lg' ? 'gap-1.5' : 'gap-0.5')} data-side={side}>
            {players(side).map(p => (
                <div key={p.id} className={cn('flex min-w-0 items-center gap-2', mirrored && 'flex-row-reverse')}>
                    <MoveArrow move={movementOf(board, round, p.id)} px={ARROW_PX[size]} />
                    <FitText
                        text={playerFullName(p)}
                        maxPx={NAME_PX[size]}
                        minPx={10}
                        wrapAtFloor
                        className={cn('min-w-0 leading-tight', mirrored && 'text-end', NAME_TONE_CLASS[nameTone(match, side)])}
                    />
                </div>
            ))}
        </div>
    );

    // Each score is its own element beside its own pair — never one "16–10" string, which an RTL
    // page can mirror (wiki gotchas/web-rtl-score-string-mirroring).
    const scoreCell = (side: 'team_a' | 'team_b'): React.ReactElement => {
        const value = score(side);
        return (
            <b
                data-testid={`score-${side}`}
                className={cn(
                    'shrink-0 text-center font-black tabular-nums',
                    size === 'lg' ? 'w-16 text-[40px]' : size === 'md' ? 'w-12 text-[30px]' : 'w-8 text-[18px]',
                    'leading-none',
                    SCORE_TONE_CLASS[scoreTone(match, side)],
                )}
            >
                {value ?? ''}
            </b>
        );
    };

    const header = (
        <span className={cn('flex min-w-0 items-center gap-1.5', layout === 'wide' && 'flex-col items-start gap-0.5')}>
            <span className="flex min-w-0 items-center gap-1.5">
                {isTop && <Crown size={size === 'lg' ? 22 : size === 'md' ? 18 : 14} className="shrink-0 text-(--pb-highlight)" aria-hidden />}
                <span className={cn(
                    'truncate font-black',
                    size === 'lg' ? 'text-[22px]' : size === 'md' ? 'text-[17px]' : 'text-[13px]',
                    'leading-tight',
                    isLive ? 'text-(--pb-live)' : isTop ? 'text-(--pb-highlight)' : 'text-(--pb-text)',
                )}>
                    {courtName}
                </span>
                {isLive && <span className="pb-live-dot h-2 w-2 shrink-0 rounded-full bg-(--pb-live)" />}
            </span>
            {isTop && (
                <span className={cn(
                    'shrink-0 font-black uppercase tracking-wider text-(--pb-highlight)',
                    size === 'sm' ? 'text-[10px]' : 'text-[12px]',
                )}>
                    {t('public_bracket.queen.top_court', 'Top court')}
                </span>
            )}
        </span>
    );

    const frame = cn(
        'flex min-w-0 rounded-2xl border bg-(--pb-card)',
        isLive ? 'pb-live-card border-(--pb-live)' : isTop ? 'border-(--pb-highlight)/60 shadow-[0_0_18px_var(--pb-glow)]' : 'border-(--pb-border)',
        isDone && !isTop && 'opacity-90',
    );

    if (layout === 'wide') {
        return (
            <div
                data-testid="queen-court"
                data-court-rank={rank}
                className={cn(frame, 'items-center', size === 'lg' ? 'gap-6 px-6 py-3' : 'gap-4 px-4 py-2')}
            >
                <div className={cn('shrink-0', size === 'lg' ? 'w-44' : 'w-32')}>{header}</div>
                {pair('team_a', false)}
                <div className="flex shrink-0 items-center gap-1">
                    {scoreCell('team_a')}
                    <span className="font-normal text-(--pb-text-faint)">–</span>
                    {scoreCell('team_b')}
                </div>
                {pair('team_b', true)}
                {isTie && <TieLabel />}
            </div>
        );
    }

    return (
        <div data-testid="queen-court" data-court-rank={rank} className={cn(frame, 'flex-col gap-1.5 px-3 py-2')}>
            <div className="flex items-center justify-between gap-2">
                {header}
                {isTie && <TieLabel />}
            </div>
            <div className="flex min-w-0 items-center gap-2">
                {pair('team_a', false)}
                {scoreCell('team_a')}
            </div>
            <div className="border-t border-(--pb-border)" />
            <div className="flex min-w-0 items-center gap-2">
                {pair('team_b', false)}
                {scoreCell('team_b')}
            </div>
        </div>
    );
}
