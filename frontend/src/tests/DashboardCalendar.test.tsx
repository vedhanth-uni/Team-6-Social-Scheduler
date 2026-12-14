import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router';

vi.mock('../api files/eventApi', () => ({
    getMyEvents: vi.fn(),
    createCalendarEvent: vi.fn(),
    deleteCalendarEvent: vi.fn(),
    updateCalendarEvent: vi.fn(),
}));
vi.mock('../api files/friendsApi', () => ({
    getCalendarFriends: vi.fn().mockResolvedValue([]),
    getFriendEvents: vi.fn().mockResolvedValue([]),
    fetchIncomingRequests: vi.fn().mockResolvedValue([]),
    fetchFriends: vi.fn().mockResolvedValue([]),
    acceptFriendRequest: vi.fn(),
    declineFriendRequest: vi.fn(),
    deleteFriend: vi.fn(),
    searchProfiles: vi.fn().mockResolvedValue([]),
    sendFriendRequest: vi.fn(),
}));
vi.mock('../api files/profileApi', () => ({
    getMyProfile: vi.fn().mockResolvedValue({ id: 'me', username: 'john', display_name: 'John', email: 'john@test.com' }),
}));
vi.mock('../api files/importApi', () => ({ importSchedule: vi.fn() }));

import DashboardPage from '../DashboardPage';
import { getMyEvents } from '../api files/eventApi';

const getMyEventsMock = vi.mocked(getMyEvents);
const dateKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

describe('Dashboard calendar', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 10, 9, 30));
        getMyEventsMock.mockReset();
        getMyEventsMock.mockResolvedValue([{
            id: 1, weekday: 5, timeStartPixels: 540, timeLengthPixels: 60, title: 'Class',
            privacyTag: 'Public', location: '', date: '2026-12-10', allDay: false,
            startTime: '09:00', endTime: '10:00', description: '',
        }]);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('starts the week at 12AM so a 9:00 event sits at 540px', async () => {
        const { container } = render(<MemoryRouter><DashboardPage /></MemoryRouter>);
        const event = (await screen.findByText('Class')).closest('.calendar-event') as HTMLElement;
        expect(container.querySelector('.time-label')?.textContent).toBe('12AM');
        expect(event.style.top).toBe('540px');
    });

    it('loads the whole month when switching to monthly', async () => {
        render(<MemoryRouter><DashboardPage /></MemoryRouter>);
        await screen.findByText('Class');
        fireEvent.click(screen.getByRole('button', { name: /▾/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Monthly' }));

        await waitFor(() => expect(getMyEventsMock).toHaveBeenCalledTimes(2));
        const [start, end] = getMyEventsMock.mock.calls[1];
        expect(dateKey(start)).toBe('2026-11-29');
        expect(dateKey(end as Date)).toBe('2027-1-3');
        expect(await screen.findByText('Class')).toBeInTheDocument();
    });

    it('steps through months with the arrows in the monthly view', async () => {
        render(<MemoryRouter><DashboardPage /></MemoryRouter>);
        await screen.findByText('Class');
        fireEvent.click(screen.getByRole('button', { name: /▾/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Monthly' }));
        expect(screen.getByLabelText('Showing')).toHaveValue('December 2026');

        fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
        expect(screen.getByLabelText('Showing')).toHaveValue('January 2027');
        await waitFor(() => {
            const [start, end] = getMyEventsMock.mock.calls.at(-1)!;
            expect(dateKey(start)).toBe('2026-12-27');
            expect(dateKey(end as Date)).toBe('2027-2-7');
        });

        fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
        fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
        expect(screen.getByLabelText('Showing')).toHaveValue('November 2026');
    });

    it('steps a week at a time in the weekly view', async () => {
        render(<MemoryRouter><DashboardPage /></MemoryRouter>);
        await screen.findByText('Class');

        fireEvent.click(screen.getByRole('button', { name: 'Next week' }));

        await waitFor(() => {
            const [start] = getMyEventsMock.mock.calls.at(-1)!;
            expect(dateKey(start)).toBe('2026-12-13');
        });
    });
});
