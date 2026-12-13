import { describe, it, expect } from 'vitest';
import { addMonths, buildMonthGrid, formatDateKey } from '../lib/dates';

describe('buildMonthGrid', () => {
    it('fills whole weeks from the sunday before the 1st', () => {
        const cells = buildMonthGrid(new Date(2026, 11, 10));
        expect(cells).toHaveLength(35);
        expect(formatDateKey(cells[0])).toBe('2026-11-29');
        expect(formatDateKey(cells[34])).toBe('2027-01-02');
    });

    it('uses 4 or 6 rows when the month needs it', () => {
        expect(buildMonthGrid(new Date(2026, 1, 1))).toHaveLength(28);
        expect(buildMonthGrid(new Date(2026, 7, 1))).toHaveLength(42);
    });
});

describe('addMonths', () => {
    it('moves to the 1st of the next or previous month, across years', () => {
        expect(formatDateKey(addMonths(new Date(2026, 11, 10), 1))).toBe('2027-01-01');
        expect(formatDateKey(addMonths(new Date(2026, 0, 31), -1))).toBe('2025-12-01');
    });

    it('does not skip a month from the 31st', () => {
        expect(formatDateKey(addMonths(new Date(2026, 0, 31), 1))).toBe('2026-02-01');
    });
});
