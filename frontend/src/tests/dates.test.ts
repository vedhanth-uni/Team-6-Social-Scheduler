import { describe, it, expect } from 'vitest';
import { buildMonthGrid, formatDateKey } from '../lib/dates';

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
