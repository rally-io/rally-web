import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { QueenCourt, type QueenCourtLayout, type QueenCourtSize } from './QueenCourt';
import { RoundStepper } from './RoundStepper';
import { courtsTopFirst, ladderRoundLabel, ladderRounds, playoffRounds } from '../queen';
import { activeRoundIndex, roundStateLabel, roundStateOf } from '../utils';
import type { PublicBracketData, PublicRound } from '../types';

type QueenCourtsBoardProps = {
    bracket: PublicBracketData;
    isBigScreen: boolean;
    /** One line under the courts — who sits the round out (only after a disqualification). */
    roundNote?: (round: PublicRound) => string | null;
};

/** The venue screen's tiers by court count: every court of the round on one screen, top court first. */
function tvTier(courts: number): { layout: QueenCourtLayout; size: QueenCourtSize; cols: string } {
    if (courts <= 4) return { layout: 'wide', size: 'lg', cols: 'mx-auto w-full max-w-[1400px] grid-cols-1' };
    if (courts <= 8) return { layout: 'wide', size: 'md', cols: 'grid-cols-2' };
    return { layout: 'card', size: 'sm', cols: 'grid-cols-4' };
}

/**
 * A Queen of the Court evening's courts: the ladder round being played, its TOP court first
 * (court numbers are ranks), every player with the arrow that says how they got there. The venue
 * screen shows that one round — the next is drawn only once it is fully recorded, so there is never
 * a drawn round waiting behind it. The phone can step back through the rounds already played.
 */
export function QueenCourtsBoard({ bracket, isBigScreen, roundNote }: QueenCourtsBoardProps): React.ReactElement {
    const { t } = useTranslation();
    const rounds = ladderRounds(bracket);
    const active = activeRoundIndex(rounds);
    const [picked, setPicked] = useState(active);
    // Follow the evening as KnockoutMobile does: a new round on court moves the phone to it, but a
    // viewer who stepped back stays put until then.
    const lastActive = useRef(active);
    useEffect(() => {
        if (lastActive.current !== active) {
            lastActive.current = active;
            setPicked(active);
        }
    }, [active]);
    const index = isBigScreen ? active : Math.min(picked, Math.max(rounds.length - 1, 0));
    const round = rounds[index];
    if (!round) return <></>;

    const board = bracket.americano;
    const state = roundStateOf(round.matches);
    const ladderDone = index === rounds.length - 1 && state === 'done'
        && board?.ladder_rounds != null && round.round_number >= board.ladder_rounds;
    const waitingForPlayoff = ladderDone && playoffRounds(bracket).length === 0;
    const courts = courtsTopFirst(round);
    // Court `courts` is the top court (contract); an API without the count: the highest seat drawn.
    const topRank = board?.courts ?? Math.max(...courts.map(c => c.rank));
    const note = roundNote?.(round) ?? null;

    const title = (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', isBigScreen ? 'justify-center' : 'justify-between')}>
            <span className={cn(
                'flex items-center gap-1.5 rounded-full bg-(--pb-accent-bg) px-2.5 py-0.5 font-black uppercase tracking-wider text-(--pb-accent)',
                isBigScreen ? 'text-[13px]' : 'text-[10px]',
            )}>
                <Crown size={isBigScreen ? 14 : 11} aria-hidden />
                {t('public_bracket.queen.format_name', 'Queen of the Court')}
            </span>
            <h2 data-testid="queen-round-label" className={cn('font-black text-(--pb-text)', isBigScreen ? 'text-[28px]' : 'text-[17px]', 'leading-tight')}>
                {ladderRoundLabel(board, round.round_number, t)}
            </h2>
            {state !== 'upcoming' && (
                <span className={cn(
                    'flex items-center gap-1.5 rounded-md px-2 py-0.5 font-black',
                    isBigScreen ? 'text-[13px]' : 'text-[10px]',
                    state === 'live' ? 'text-(--pb-live)' : 'text-(--pb-highlight)',
                )}>
                    {state === 'live' && <span className="pb-live-dot h-1.5 w-1.5 rounded-full bg-(--pb-live)" />}
                    {roundStateLabel(state, t)}
                </span>
            )}
        </div>
    );

    const after = waitingForPlayoff ? (
        <p data-testid="queen-ladder-note" className={cn('text-center font-bold text-(--pb-text-muted)', isBigScreen ? 'text-[15px]' : 'text-xs')}>
            {board?.playoff_cut_tied
                ? t('public_bracket.queen.cut_tied', 'Level on wins and point difference for a playoff seat — the organizer will set the order')
                : t('public_bracket.queen.playoff_next', 'The ladder is over — the playoff is drawn next')}
        </p>
    ) : null;

    if (!isBigScreen) {
        return (
            <div className="flex flex-col gap-3 px-4 pb-8">
                {rounds.length > 1 && <RoundStepper rounds={rounds} activeIndex={index} onSelect={setPicked} />}
                {title}
                {note && <p data-testid="round-note" className="text-xs font-bold text-(--pb-text-muted)">{note}</p>}
                <div data-testid="queen-courts" className="flex flex-col gap-2.5">
                    {courts.map(({ match, rank }) => (
                        <QueenCourt key={match.id} match={match} rank={rank} isTop={rank === topRank} board={board} layout="card" size="sm" />
                    ))}
                </div>
                {after}
            </div>
        );
    }

    const tier = tvTier(courts.length);
    return (
        <div className="flex h-full min-h-0 flex-col justify-center gap-3 px-8 pb-4">
            <div className="shrink-0">{title}</div>
            <div data-testid="queen-courts" className={cn('grid min-h-0 shrink gap-3', tier.cols)}>
                {courts.map(({ match, rank }) => (
                    <QueenCourt key={match.id} match={match} rank={rank} isTop={rank === topRank} board={board} layout={tier.layout} size={tier.size} />
                ))}
            </div>
            {note && <p data-testid="round-note" className="shrink-0 text-center text-sm font-bold text-(--pb-text-muted)">{note}</p>}
            {after && <div className="shrink-0">{after}</div>}
        </div>
    );
}
