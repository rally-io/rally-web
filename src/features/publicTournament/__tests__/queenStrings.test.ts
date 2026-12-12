import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import he from '@/i18n/locales/he.json';

/**
 * The Queen of the Court live-page strings. `literalKeys.test.ts` proves every literal key exists
 * in both files; this adds that the Hebrew is Hebrew and the interpolation slots survived. It also
 * covers the one dynamic key the feature adds: ViewTabs reads `public_bracket.view_playoff` through
 * its TAB_LABELS map, which the literal-key scan cannot see.
 */
const QUEEN = [
    'format_name', 'round_of', 'court_n', 'top_court', 'moved_up', 'moved_down', 'stayed',
    'col_playoff', 'tied', 'cut_line', 'cut_tied', 'playoff_next', 'playoff', 'playoff_game',
    'playoff_table',
].map(k => `public_bracket.queen.${k}`);
const KEYS = [...QUEEN, 'public_bracket.view_playoff', 'public_bracket.rounds.playoff'];

const read = (bundle: unknown, path: string): string =>
    String(path.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], bundle) ?? '');

describe('queen of the court live-page strings', () => {
    it.each(KEYS)('%s exists in English and in real Hebrew', key => {
        expect(read(en, key).trim()).not.toBe('');
        expect(read(he, key)).toMatch(/[֐-׿]/);
    });

    it('lists every key under public_bracket.queen', () => {
        expect(Object.keys(en.public_bracket.queen).sort()).toEqual(QUEEN.map(k => k.split('.').pop()).sort());
    });

    it.each([
        ['public_bracket.queen.round_of', ['{{num}}', '{{total}}']],
        ['public_bracket.queen.playoff_game', ['{{num}}', '{{total}}']],
        ['public_bracket.queen.court_n', ['{{num}}']],
        ['public_bracket.queen.cut_line', ['{{num}}']],
    ] as const)('%s keeps its slots in both languages', (key, slots) => {
        slots.forEach(slot => {
            expect(read(en, key)).toContain(slot);
            expect(read(he, key)).toContain(slot);
        });
    });

    it('says a tie is level on wins AND point difference, not left to the organiser alone (owner 2026-12-12)', () => {
        ['tied', 'cut_tied'].forEach(k => {
            expect(read(en, `public_bracket.queen.${k}`)).toMatch(/wins and point difference/);
            expect(read(he, `public_bracket.queen.${k}`)).toMatch(/ניצחונות.*הפרש/);
        });
    });

    it('calls the format מלכת המגרש in Hebrew', () => {
        expect(read(he, 'public_bracket.queen.format_name')).toBe('מלכת המגרש');
    });
});
