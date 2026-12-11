import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { MyEvent } from '../api files/eventApi';
import MonthView from '../components/MonthView';

function makeEvent(overrides: Partial<MyEvent>): MyEvent {
    return {
        id: 1, weekday: 5, timeStartPixels: 540, timeLengthPixels: 60, title: 'Event',
        privacyTag: 'Public', location: '', date: '2026-12-10', allDay: false,
        startTime: '09:00', endTime: '10:00', description: '',
        ...overrides,
    };
}

function renderMonth(events: MyEvent[] = []) {
    render(
        <MonthView
            viewDate={new Date(2026, 11, 10)}
            now={new Date(2026, 11, 10, 9, 30)}
            friends={[]}
            events={events}
            friendEvents={[]}
            onSelectEvent={vi.fn()}
        />
    );
}

const dayCell = (day: number) =>
    screen.getAllByText(String(day), { selector: '.day-number' })[0].closest('.month-cell') as HTMLElement;

describe('MonthView', () => {
    it('highlights today', () => {
        renderMonth();
        expect(screen.getByText('10', { selector: '.day-number' })).toHaveClass('today');
    });

    it('puts an event on its date', () => {
        renderMonth([makeEvent({ title: 'MATH 545', date: '2026-12-15', timeStartPixels: 600 })]);
        expect(within(dayCell(15)).getByText('MATH 545')).toBeInTheDocument();
        expect(within(dayCell(15)).getByText('10:00 AM')).toBeInTheDocument();
    });

    it('shows 3 events a day and "+N more" for the rest', () => {
        renderMonth([1, 2, 3, 4, 5].map((n) => makeEvent({ id: n, title: `Event ${n}`, timeStartPixels: n * 60 })));
        expect(within(dayCell(10)).queryByText('Event 4')).toBeNull();
        expect(within(dayCell(10)).getByText('+2 more')).toBeInTheDocument();
    });
});
