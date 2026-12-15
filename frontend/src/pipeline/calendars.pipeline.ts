// @vitest-environment node
// CALENDARS, frontend -> backend. the app has exactly one calendar per person and no screen to
// create or rename one, so what matters is: it exists from the first login, the frontend reads
// the right calendar id from /me, and everything the frontend saves lands in THAT calendar.
import { describe, it, expect } from 'vitest';
import { createCalendarEvent, getMyEvents } from '../api files/eventApi';
import { importSchedule } from '../api files/importApi';
import { getMyProfile } from '../api files/profileApi';
import { WEEK_END, WEEK_START, WINDOW, backend, eventForm, login, newUser } from './helpers';

describe('the calendar every user gets', () => {
    it('is created on the first login and the frontend can read its id', async () => {
        const alice = newUser('alice');
        login(alice);

        const profile = await getMyProfile(); // the very first request makes the profile + calendar

        const calendars = (await backend(alice).get('/calendars')).body;
        expect(calendars).toHaveLength(1);
        expect(calendars[0]).toMatchObject({ id: profile.calendar_id, my_access: 'owner', is_primary: true });
        expect(calendars[0].owner_id).toBe(profile.id);
    });

    it('stays the same single calendar however many times the page loads', async () => {
        const alice = newUser('alice');
        login(alice);

        const ids = [(await getMyProfile()).calendar_id, (await getMyProfile()).calendar_id, (await getMyProfile()).calendar_id];
        await getMyEvents(WEEK_START, WEEK_END);

        expect(new Set(ids).size).toBe(1);
        expect((await backend(alice).get('/calendars')).body).toHaveLength(1);
    });

    it('gives every user their own calendar', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        login(alice);
        const a = await getMyProfile();
        login(bob);
        const b = await getMyProfile();

        expect(a.calendar_id).not.toBe(b.calendar_id);
    });
});

describe('what the frontend saves lands in my calendar', () => {
    it('an event created in the frontend is listed under my calendar id', async () => {
        const alice = newUser('alice');
        login(alice);
        const { calendar_id } = await getMyProfile();

        const created = await createCalendarEvent(eventForm());

        expect(created.calendar_id).toBe(calendar_id);
        const inCalendar = (await backend(alice).get(`/calendars/${calendar_id}/events${WINDOW}`)).body;
        expect(inCalendar.map((o: { event_id: number }) => o.event_id)).toEqual([created.id]);
    });

    it('imported events land in my calendar too', async () => {
        const alice = newUser('alice');
        login(alice);
        const { calendar_id } = await getMyProfile();
        const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//t//EN', 'BEGIN:VEVENT', 'UID:c1@test',
            'DTSTAMP:20261201T000000Z', 'DTSTART;TZID=America/New_York:20261216T090000',
            'DTEND;TZID=America/New_York:20261216T100000', 'SUMMARY:Imported class', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

        await importSchedule(new File([ics], 'schedule.ics', { type: 'text/calendar' }));

        const inCalendar = (await backend(alice).get(`/calendars/${calendar_id}/events${WINDOW}`)).body;
        expect(inCalendar.map((o: { title: string }) => o.title)).toEqual(['Imported class']);
    });

    it('the calendar view and the backend calendar always agree', async () => {
        const alice = newUser('alice');
        login(alice);
        const { calendar_id } = await getMyProfile();
        await createCalendarEvent(eventForm({ title: 'one' }));
        await createCalendarEvent(eventForm({ title: 'two', date: '2026-12-17', startTime: '08:00', endTime: '09:00' }));

        const shown = (await getMyEvents(WEEK_START, WEEK_END)).map((e) => e.title).sort();
        const stored = (await backend(alice).get(`/calendars/${calendar_id}/events${WINDOW}`)).body
            .map((o: { title: string }) => o.title).sort();

        expect(shown).toEqual(['one', 'two']);
        expect(stored).toEqual(shown);
    });
});

describe('calendars are private to their owner', () => {
    it('someone else cannot open my calendar, or see my private events', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        login(alice);
        const { calendar_id } = await getMyProfile();
        await createCalendarEvent(eventForm({ visibility: 'private' }));
        login(bob);
        await getMyProfile();

        expect((await backend(bob).get(`/calendars/${calendar_id}`)).status).toBe(404);
        expect((await backend(bob).get(`/calendars/${calendar_id}/events${WINDOW}`)).status).toBe(404);
        expect((await backend(bob).patch(`/calendars/${calendar_id}`, { name: 'mine now' })).status).toBe(404);
    });

    it('a public event is visible on my calendar to others, my private ones are not', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        login(alice);
        const { calendar_id } = await getMyProfile();
        await createCalendarEvent(eventForm({ title: 'open house', visibility: 'public' }));
        await createCalendarEvent(eventForm({ title: 'secret', visibility: 'private', date: '2026-12-16' }));
        login(bob);
        await getMyProfile();

        const seen = (await backend(bob).get(`/calendars/${calendar_id}/events${WINDOW}`)).body;
        expect(seen.map((o: { title: string }) => o.title)).toEqual(['open house']);
    });

    it('nobody can create or delete calendars (one per user)', async () => {
        const alice = newUser('alice');
        login(alice);
        const { calendar_id } = await getMyProfile();

        expect((await backend(alice).post('/calendars', { name: 'second' })).status).toBe(405);
        expect((await backend(alice).delete(`/calendars/${calendar_id}`)).status).toBe(405);
        expect((await backend(alice).get('/calendars')).body).toHaveLength(1);
    });

    it('a calendar rename is stored (backend feature, the app has no screen for it yet)', async () => {
        const alice = newUser('alice');
        login(alice);
        const { calendar_id } = await getMyProfile();

        const res = await backend(alice).patch(`/calendars/${calendar_id}`, { name: 'Spring 2027', color: '#336699' });

        expect(res.status).toBe(200);
        expect((await backend(alice).get(`/calendars/${calendar_id}`)).body).toMatchObject({ name: 'Spring 2027', color: '#336699' });
    });
});
