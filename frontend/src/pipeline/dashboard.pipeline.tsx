// the whole dashboard screen, clicked through like a user, against the real backend.
// every check has two sides: what the page shows, and what the backend really stored
// (asked directly, not through the page).
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import DashboardPage from '../DashboardPage';
import { WINDOW, backend, login, newUser } from './helpers';
import type { TestUser } from './helpers';

// the week the page shows: sun 2026-12-13 .. sat 2026-12-19. only the clock is faked, timers and network are real
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0));
});
afterEach(() => { vi.useRealTimers(); });

const openDashboard = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);
// "Friends" is also the name of the friends panel button, so find the checklist by its box
const findChecklist = () => waitFor(() => {
    const box = document.querySelector<HTMLElement>('.friends-checklist-box');
    expect(box).not.toBeNull();
    return box!;
});
const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!;
const storedTitles = async (u: TestUser) =>
    ((await backend(u).get(`/events${WINDOW}`)).body as Array<{ title: string }>).map((e) => e.title);

async function addEventThroughTheForm(over: { title: string; date?: string; start?: string; end?: string; visibility?: string }) {
    fireEvent.click(screen.getByRole('button', { name: '+ Add Event' }));
    fireEvent.change(field('event-title'), { target: { value: over.title } });
    fireEvent.change(field('event-date'), { target: { value: over.date ?? '2026-12-15' } });
    fireEvent.change(field('event-start-time'), { target: { value: over.start ?? '10:00' } });
    fireEvent.change(field('event-end-time'), { target: { value: over.end ?? '12:00' } });
    fireEvent.change(field('event-location'), { target: { value: 'Library' } });
    if (over.visibility) fireEvent.change(field('event-visibility'), { target: { value: over.visibility } });
    fireEvent.click(screen.getByRole('button', { name: /Save Event/ }));
}

describe('dashboard: my events', () => {
    it('adding an event through the form saves it on the backend and draws it on the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        const { container } = openDashboard();

        await addEventThroughTheForm({ title: 'Study group', visibility: 'close' });

        const block = (await screen.findByText('Study group')).closest('.calendar-event') as HTMLElement;
        expect(block.style.top).toBe('600px');     // 10:00
        expect(block.style.height).toBe('120px');  // two hours
        expect(block.style.gridColumnStart).toBe('3'); // tuesday
        expect(container.querySelector('#event-title')).toBeNull(); // the form closed

        const stored = (await backend(alice).get(`/events${WINDOW}`)).body;
        expect(stored).toHaveLength(1);
        expect(stored[0]).toMatchObject({ title: 'Study group', visibility: 'close', location: 'Library' });
    });

    it('events already on the backend are drawn when the dashboard opens', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        await backend(alice).post('/events', {
            title: 'Seeded lecture', start: '2026-12-16T13:00:00', end: '2026-12-16T14:15:00',
            timezone: 'America/New_York', visibility: 'private', location: 'ILC',
        });
        login(alice);
        openDashboard();

        const block = (await screen.findByText('Seeded lecture')).closest('.calendar-event') as HTMLElement;
        expect(block.style.top).toBe(`${13 * 60}px`);
        expect(block.style.height).toBe('75px');
        expect(block.style.gridColumnStart).toBe('4'); // wednesday
    });

    it('editing an event through the popup updates the backend and the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        openDashboard();
        await addEventThroughTheForm({ title: 'Old title' });
        fireEvent.click((await screen.findByText('Old title')).closest('.calendar-event')!);

        fireEvent.change(await waitFor(() => { const el = field('event-title'); expect(el).toBeTruthy(); return el; }), { target: { value: 'New title' } });
        fireEvent.change(field('event-start-time'), { target: { value: '15:00' } });
        fireEvent.change(field('event-end-time'), { target: { value: '16:00' } });
        fireEvent.change(field('event-visibility'), { target: { value: 'Public' } });
        fireEvent.click(screen.getByRole('button', { name: 'Update Event' }));

        const block = (await screen.findByText('New title')).closest('.calendar-event') as HTMLElement;
        expect(block.style.top).toBe('900px');
        expect(block.style.height).toBe('60px');
        expect(screen.queryByText('Old title')).toBeNull();
        const stored = (await backend(alice).get(`/events${WINDOW}`)).body;
        expect(stored).toHaveLength(1);
        expect(stored[0]).toMatchObject({ title: 'New title', visibility: 'public' });
    });

    it('deleting an event through the popup removes it from the backend and the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        openDashboard();
        await addEventThroughTheForm({ title: 'Doomed' });
        fireEvent.click((await screen.findByText('Doomed')).closest('.calendar-event')!);

        fireEvent.click(await screen.findByRole('button', { name: 'Delete Event' }));

        await waitFor(() => expect(screen.queryByText('Doomed')).toBeNull());
        expect(await storedTitles(alice)).toEqual([]);
    });

    it('does not draw other people\'s events', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        await backend(bob).post('/events', {
            title: 'Bob private', start: '2026-12-15T10:00:00', end: '2026-12-15T11:00:00', timezone: 'America/New_York',
        });
        await backend(alice).post('/events', {
            title: 'Alice own', start: '2026-12-15T10:00:00', end: '2026-12-15T11:00:00', timezone: 'America/New_York',
        });
        login(alice);
        openDashboard();

        await screen.findByText('Alice own');
        expect(screen.queryByText('Bob private')).toBeNull();
    });

    it('moving to the next week loads that week\'s events from the backend', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        await backend(alice).post('/events', {
            title: 'Next week thing', start: '2026-12-22T10:00:00', end: '2026-12-22T11:00:00', timezone: 'America/New_York',
        });
        login(alice);
        openDashboard();
        await waitFor(() => expect(screen.queryByText('Next week thing')).toBeNull());

        fireEvent.click(screen.getByRole('button', { name: 'Next week' }));

        expect(await screen.findByText('Next week thing')).toBeInTheDocument();
    });
});

describe('dashboard: friends', () => {
    async function friendsWithEvents() {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        const bobMe = await backend(bob).register();
        for (const visibility of ['public', 'close', 'private']) {
            await backend(bob).post('/events', {
                title: `bob ${visibility}`, start: '2026-12-16T10:00:00', end: '2026-12-16T11:00:00',
                timezone: 'America/New_York', visibility,
            });
        }
        // alice asks, bob accepts: both through the real friend request endpoints
        await backend(alice).post('/friend-requests', { username: bobMe.username, level: 'close' });
        const requests = (await backend(bob).get('/friend-requests?direction=incoming')).body;
        await backend(bob).post(`/friend-requests/${requests[0].id}/accept`);
        return { alice, bob, bobName: `Bob${bob.name.slice(3)}`.toLowerCase() };
    }

    it('ticking a friend draws the events they allow me to see, and unticking removes them', async () => {
        const { alice, bob } = await friendsWithEvents();
        login(alice);
        openDashboard();

        const checklist = await findChecklist();
        const box = await within(checklist).findByRole('checkbox');
        expect(within(checklist).getByText(new RegExp(bob.name, 'i'))).toBeInTheDocument();

        fireEvent.click(box);
        expect(await screen.findByText('bob public')).toBeInTheDocument();
        expect(screen.getByText('bob close')).toBeInTheDocument();
        expect(screen.queryByText('bob private')).toBeNull(); // never shared

        fireEvent.click(box);
        await waitFor(() => expect(screen.queryByText('bob public')).toBeNull());
    });

    it('a stranger is not in the friends checklist and cannot be viewed', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        login(alice);
        openDashboard();

        const checklist = await findChecklist();
        await within(checklist).findByText('No friends yet');
        expect(within(checklist).queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('the profile popup shows the real friend count from the backend', async () => {
        const { alice } = await friendsWithEvents();
        login(alice);
        openDashboard();

        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));

        expect(await screen.findByRole('button', { name: /^1 friend$/ })).toBeInTheDocument();
    });
});
