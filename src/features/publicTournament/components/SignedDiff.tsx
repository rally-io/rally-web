import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { signedDiff } from '../queen';

/**
 * A point difference cell: "+12" / "−5" / "0", coloured won / lost / muted like the other live
 * tables' +/- column. One `dir="ltr"` isolate around the whole signed number, and no wrap between
 * the sign and the digits — under RTL a leading sign otherwise lands right of the digits (wiki
 * gotchas/web-rtl-score-string-mirroring, crm-rtl-money-minus-and-line-break).
 */
export function SignedDiff({ value, className, muted, testId }: {
    value: number | null | undefined;
    className?: string;
    /** Grey whatever the sign (a disqualified row). */
    muted?: boolean;
    testId?: string;
}): React.ReactElement {
    const n = value ?? 0;
    return (
        <span
            dir="ltr"
            data-testid={testId}
            className={cn(
                'whitespace-nowrap tabular-nums',
                muted || n === 0 ? 'text-(--pb-text-muted)' : n > 0 ? 'text-(--pb-won)' : 'text-(--pb-lost)',
                className,
            )}
        >
            {value == null ? '' : signedDiff(n)}
        </span>
    );
}

/**
 * The "+/-" column label. Left-to-right on its own: three neutral characters under an RTL row
 * otherwise draw as "-/+".
 */
export function DiffLabel({ className }: { className?: string }): React.ReactElement {
    const { t } = useTranslation();
    return <span dir="ltr" className={className}>{t('public_bracket.standings_headers.diff', '+/-')}</span>;
}
