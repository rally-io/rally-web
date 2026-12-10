import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Movement } from '../queen';

/**
 * How a Queen of the Court player reached this round's court: up a court, down a court, or the
 * same one. Courts are ranks, so the arrows are vertical — up means a higher court in Hebrew and
 * in English alike. Never a left/right arrow: under `dir="rtl"` that would read backwards.
 */
export function MoveArrow({ move, px }: { move: Movement | null; px: number }): React.ReactElement | null {
    const { t } = useTranslation();
    if (!move) return null;
    const label = move === 'up'
        ? t('public_bracket.queen.moved_up', 'Moved up a court')
        : move === 'down'
            ? t('public_bracket.queen.moved_down', 'Moved down a court')
            : t('public_bracket.queen.stayed', 'Same court');
    const Icon = move === 'up' ? ArrowUp : move === 'down' ? ArrowDown : Minus;
    return (
        <span
            role="img"
            aria-label={label}
            title={label}
            data-movement={move}
            className={cn(
                'flex shrink-0 items-center justify-center',
                move === 'up' ? 'text-(--pb-won)' : move === 'down' ? 'text-(--pb-lost)' : 'text-(--pb-text-faint)',
            )}
        >
            <Icon size={px} strokeWidth={3} aria-hidden />
        </span>
    );
}
