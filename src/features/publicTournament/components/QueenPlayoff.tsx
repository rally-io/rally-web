import React from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FitText } from './FitText';
import { GameLine } from './GameLine';
import { DiffLabel, SignedDiff } from './SignedDiff';
import { TvCard } from './TvCard';
import { hasPlayoffLine, playoffRounds, queenWinner } from '../queen';
import { activeRoundIndex, playerFullName, roundStateLabel, roundStateOf } from '../utils';
import type { PublicAmericanoStanding, PublicBracketData } from '../types';

type QueenPlayoffProps = {
    bracket: PublicBracketData;
    isBigScreen: boolean;
};

/**
 * A Queen of the Court evening's playoff: the top four of the ladder play all three pairings on the
 * top court, one game a round. Places 1–4 go by playoff wins, then playoff point difference, both
 * counted over the three playoff games only (owner 2026-12-12); still level on both, the organiser
 * orders them. On screen: the three games, the finalists' playoff wins and +/- in the API's order,
 * and — once every playoff game is in — the winner.
 */
export function QueenPlayoff({ bracket, isBigScreen }: QueenPlayoffProps): React.ReactElement {
    const { t } = useTranslation();
    const rounds = playoffRounds(bracket);
    const board = bracket.americano;
    const winner = queenWinner(bracket);
    const games = rounds.map((round, i) => ({ round, num: i + 1, state: roundStateOf(round.matches) }));
    const current = games[activeRoundIndex(rounds)];
    // The finalists in the API's order (places 1–4 by playoff wins, then playoff +/-): rows with a
    // playoff line, or — from an API that sends none — the seats the ladder gave them.
    const standings = board?.standings ?? [];
    const withLine = standings.filter(hasPlayoffLine);
    const finalists = withLine.length > 0 ? withLine : standings.filter(s => s.is_finalist);

    const gameLabel = (num: number): string =>
        t('public_bracket.queen.playoff_game', { num, total: rounds.length, defaultValue: 'Game {{num}} of {{total}}' });

    const title = (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Crown size={isBigScreen ? 30 : 22} className="text-(--pb-highlight)" aria-hidden />
            <h2 data-testid="queen-round-label" className={cn('pb-display text-(--pb-highlight)', isBigScreen ? 'text-[52px]' : 'text-[34px]', 'leading-none')}>
                {t('public_bracket.queen.playoff', 'Playoff')}
            </h2>
            {current && !winner && (
                <span className={cn(
                    'flex items-center gap-1.5 rounded-md bg-(--pb-accent-bg) px-2 py-0.5 font-black text-(--pb-accent)',
                    isBigScreen ? 'text-[14px]' : 'text-[11px]',
                )}>
                    {current.state === 'live' && <span className="pb-live-dot h-1.5 w-1.5 rounded-full bg-(--pb-live)" />}
                    {gameLabel(current.num)}
                </span>
            )}
        </div>
    );

    const winnerBar = winner?.player ? (
        <div data-testid="queen-winner" className="flex items-center justify-center gap-3 rounded-2xl border border-(--pb-highlight)/60 bg-(--pb-winner-bg) px-5 py-2.5 shadow-[0_0_24px_var(--pb-glow)]">
            <Trophy size={isBigScreen ? 28 : 20} className="shrink-0 text-(--pb-highlight)" aria-hidden />
            <span className="shrink-0 text-[11px] font-black uppercase tracking-[0.25em] text-(--pb-text-faint)">
                {t('public_bracket.evening_champion', 'Champion of the evening')}
            </span>
            <FitText text={playerFullName(winner.player)} maxPx={isBigScreen ? 26 : 17} minPx={11} wrapAtFloor className="min-w-0 font-black text-(--pb-highlight)" />
        </div>
    ) : null;

    const gameList = (
        <div data-testid="queen-playoff-games" className={cn('flex flex-col', isBigScreen ? 'gap-3' : 'gap-2')}>
            {games.map(({ round, num, state }) => (
                <div key={round.round_number} className="flex flex-col gap-1">
                    <p className={cn('flex items-center gap-2 font-black uppercase tracking-wider text-(--pb-text-muted)', isBigScreen ? 'text-[13px]' : 'text-[11px]')}>
                        {gameLabel(num)}
                        {state !== 'upcoming' && (
                            <span className={state === 'live' ? 'text-(--pb-live)' : 'text-(--pb-highlight)'}>· {roundStateLabel(state, t)}</span>
                        )}
                    </p>
                    {round.matches.map(m => <GameLine key={m.id} match={m} size={isBigScreen ? 'lg' : 'sm'} />)}
                </div>
            ))}
        </div>
    );

    const pointsCard = (
        <TvCard header={(
            <p className={cn('min-w-0 flex-1 truncate font-extrabold text-(--pb-text)', isBigScreen ? 'text-[15px]' : 'text-[12px]')}>
                {t('public_bracket.queen.playoff_table', 'Playoff standings')}
            </p>
        )}>
            {/* Column labels: one element each in this row's own direction, so under RTL they
                reverse with the cells below (never one joined "W +/-" string). */}
            <div className={cn(
                'flex items-center gap-3 font-black uppercase tracking-wider text-(--pb-text-faint)',
                isBigScreen ? 'px-6 pt-1.5 text-[11px]' : 'px-5 pt-1 text-[9px]',
            )}>
                <span className="w-7 shrink-0" />
                <span className="flex-1" />
                <span className={cn('shrink-0 text-center', WINS_W[isBigScreen ? 'big' : 'small'])}>{t('public_bracket.col_wins', 'W')}</span>
                <DiffLabel className={cn('shrink-0 text-center', DIFF_W[isBigScreen ? 'big' : 'small'])} />
            </div>
            <div data-testid="queen-playoff-table" className={cn('flex flex-col', isBigScreen ? 'gap-1 p-3 pt-1' : 'gap-0.5 p-2 pt-0.5')}>
                {finalists.map((s, i) => (
                    <PlayoffRow key={s.player?.id ?? i} s={s} place={i + 1} leading={winner != null && i === 0} isBigScreen={isBigScreen} />
                ))}
            </div>
        </TvCard>
    );

    if (!isBigScreen) {
        return (
            <div className="flex flex-col gap-4 px-4 pb-8">
                {title}
                {winnerBar}
                {pointsCard}
                {gameList}
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 px-8 pb-4">
            <div className="shrink-0">{title}</div>
            {winnerBar && <div className="w-full max-w-3xl shrink-0">{winnerBar}</div>}
            <div className="mx-auto grid w-full max-w-[1320px] min-h-0 grid-cols-2 items-start gap-6">
                {gameList}
                {pointsCard}
            </div>
        </div>
    );
}

const WINS_W = { big: 'w-14', small: 'w-9' } as const;
const DIFF_W = { big: 'w-16', small: 'w-11' } as const;

function PlayoffRow({ s, place, leading, isBigScreen }: { s: PublicAmericanoStanding; place: number; leading: boolean; isBigScreen: boolean }): React.ReactElement {
    const size = isBigScreen ? 'big' : 'small';
    return (
        <div
            data-testid="queen-playoff-row"
            className={cn(
                'flex items-center gap-3 rounded-xl px-3',
                isBigScreen ? 'min-h-[52px]' : 'min-h-9',
                leading && 'bg-(--pb-winner-bg)',
                s.is_disqualified && 'opacity-60',
            )}
        >
            <span className={cn('w-7 shrink-0 text-center font-black', isBigScreen ? 'text-2xl' : 'text-base', leading ? 'text-(--pb-highlight)' : 'text-(--pb-text-faint)')}>
                {s.is_disqualified ? '—' : place}
            </span>
            <FitText
                text={s.player ? playerFullName(s.player) : ''}
                maxPx={isBigScreen ? 22 : 14}
                minPx={10}
                wrapAtFloor
                className={cn('min-w-0 flex-1 font-extrabold', s.is_disqualified ? 'text-(--pb-text-muted) line-through' : 'text-(--pb-text)')}
            />
            <span
                data-testid="playoff-wins"
                className={cn(
                    'shrink-0 rounded-lg py-0.5 text-center font-black tabular-nums',
                    WINS_W[size],
                    isBigScreen ? 'text-[26px]' : 'text-[16px]',
                    leading ? 'text-(--pb-highlight)' : 'bg-(--pb-card-raised) text-(--pb-text)',
                )}
            >
                {s.playoff_wins ?? ''}
            </span>
            <span className={cn('shrink-0 text-center font-extrabold', DIFF_W[size], isBigScreen ? 'text-[20px]' : 'text-[14px]')}>
                <SignedDiff value={s.playoff_diff} muted={s.is_disqualified} testId="playoff-diff" />
            </span>
        </div>
    );
}
