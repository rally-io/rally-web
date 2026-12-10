import React from 'react';
import { useTranslation } from 'react-i18next';
import { QueenCourtsBoard } from './QueenCourtsBoard';
import { QueenLadder } from './QueenLadder';
import { QueenPlayoff } from './QueenPlayoff';
import { EmptyBracket } from './PageStates';
import { restingNames } from '../americano';
import { playoffRounds } from '../queen';
import type { ViewMode } from '../liveLayouts';
import type { PublicBracketData, PublicRound } from '../types';

type QueenLayoutProps = {
    view: ViewMode;
    bracket: PublicBracketData;
    isBigScreen: boolean;
};

/**
 * A live Queen of the Court evening (rally-api contract 2026-12-10): Matches (the courts of the
 * round on court, top court first), Standings (the ladder) and, once drawn, Playoff. The layout
 * descriptor is `queenLayout` in ../liveLayouts.ts; a plain Americano never reaches this file.
 */
export function QueenLayout({ view, bracket, isBigScreen }: QueenLayoutProps): React.ReactElement {
    const { t } = useTranslation();
    const board = bracket.americano;
    if (!board) return <EmptyBracket />;

    // Nobody sits out a ladder round; after a disqualification the API may still list someone.
    // Unescaped for the same reason as AmericanoLayout's: React escapes the text node already.
    const restingLine = (round: PublicRound): string | null => {
        const names = restingNames(board, round.round_number);
        return names
            ? t('public_bracket.resting', { names, defaultValue: 'Resting: {{names}}', interpolation: { escapeValue: false } })
            : null;
    };

    if (view === 'playoff' && playoffRounds(bracket).length > 0) {
        return <QueenPlayoff bracket={bracket} isBigScreen={isBigScreen} />;
    }
    if (view === 'standings') return <QueenLadder board={board} isBigScreen={isBigScreen} />;
    return <QueenCourtsBoard bracket={bracket} isBigScreen={isBigScreen} roundNote={restingLine} />;
}
