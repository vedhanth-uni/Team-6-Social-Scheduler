// @vitest-environment node
// EVENTS, frontend -> backend: every test calls the real frontend api code (eventApi.ts, friendsApi.ts,
// importApi.ts) against the real backend, then checks what the backend actually stored by asking it
// directly (helpers.backend), not through the frontend.
import { describe, it, expect } from 'vitest';
import { createCalendarEvent, deleteCalendarEvent, getMyEvents, updateCalendarEvent } from '../api files/eventApi';
import { acceptFriendRequest, fetchFriends, fetchIncomingRequests, getFriendEvents, sendFriendRequest, getCalendarFriends } from '../api files/friendsApi';
import { importSchedule } from '../api files/importApi';
import { WEEK_END, WEEK_START, WINDOW, backend, eventForm, login, newUser } from './helpers';

async function storedEvents(user: ReturnType<typeof newUser>) {
    return (await backend(user).get(`/events${WINDOW}`)).body as Array<Record<string, unknown>>;
}

describe('creating events from the frontend', () => {
    it('saves the event on the backend exactly as the form filled it in', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);

        const created = await createCalendarEvent(eventForm({ visibility: 'close' }));

        const stored = await backend(alice).get(`/events/${created.id}`);
        expect(stored.status).toBe(200);
        expect(stored.body).toMatchObject({
            title: 'CS 445 Study Session',
            location: 'Library',
            description: 'bring notes',
            all_day: false,
            visibility: 'close',
            timezone: 'America/New_York',
            rrule: null,
            can_edit: true,
        });
        expect(stored.body.start).toMatch(/^2026-12-15T10:00:00/);
        expect(stored.body.end).toMatch(/^2026-12-15T12:00:00/);
    });

    it('shows up in the calendar at the right day, time and length', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await createCalendarEvent(eventForm());

        const week = await getMyEvents(WEEK_START, WEEK_END);

        expect(week).toHaveLength(1);
        expect(week[0]).toMatchObject({
            title: 'CS 445 Study Session',
            date: '2026-12-15',
            weekday: 3,              // tuesday (1 = sunday)
            timeStartPixels: 600,    // 10:00 = 600 minutes after midnight
            timeLengthPixels: 120,   // two hours
            startTime: '10:00',
            endTime: '12:00',
            privacyTag: 'Private',
            location: 'Library',
            description: 'bring notes',
        });
    });

    it('is not shown for a week that does not contain it', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await createCalendarEvent(eventForm());

        expect(await getMyEvents(new Date(2026, 11, 20), new Date(2026, 11, 27))).toEqual([]);
    });

    it('stores an all-day event as all-day', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await createCalendarEvent(eventForm({ title: 'Holiday', allDay: true, startTime: '', endTime: '' }));

        const stored = (await storedEvents(alice))[0];
        expect(stored).toMatchObject({ title: 'Holiday', all_day: true });
        const shown = (await getMyEvents(WEEK_START, WEEK_END))[0];
        expect(shown).toMatchObject({ allDay: true, startTime: '', endTime: '' });
    });

    it.each([
        ['private', 'Private'], ['close', 'Close'], ['professional', 'Professional'], ['public', 'Public'],
    ] as const)('maps visibility %s to the "%s" label', async (visibility, label) => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await createCalendarEvent(eventForm({ visibility }));

        expect((await storedEvents(alice))[0].visibility).toBe(visibility);
        expect((await getMyEvents(WEEK_START, WEEK_END))[0].privacyTag).toBe(label);
    });

    it('stores a repeating event once and shows every repeat in the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await createCalendarEvent(eventForm({ rrule: 'FREQ=WEEKLY;COUNT=3' }));

        const stored = await storedEvents(alice);
        expect(stored).toHaveLength(3);                         // three occurrences...
        expect(new Set(stored.map((s) => s.event_id)).size).toBe(1); // ...of one event
        expect(stored.every((s) => s.is_recurring)).toBe(true);

        const wide = await getMyEvents(new Date(2026, 11, 1), new Date(2027, 1, 1));
        expect(wide.map((e) => e.date)).toEqual(['2026-12-15', '2026-12-22', '2026-12-29']);
    });

    it('shows the backend error when the event is invalid', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);

        await expect(createCalendarEvent(eventForm({ startTime: '12:00', endTime: '10:00' })))
            .rejects.toThrow('end must be after start');
        expect(await storedEvents(alice)).toEqual([]); // nothing half-saved
    });

    it('keeps each person\'s events separate', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        login(alice);
        await createCalendarEvent(eventForm({ title: 'alice only' }));
        login(bob);
        await createCalendarEvent(eventForm({ title: 'bob only' }));

        expect((await getMyEvents(WEEK_START, WEEK_END)).map((e) => e.title)).toEqual(['bob only']);
        login(alice);
        expect((await getMyEvents(WEEK_START, WEEK_END)).map((e) => e.title)).toEqual(['alice only']);
    });
});

describe('editing events from the frontend', () => {
    it('updates the stored event, and the calendar reads back the change', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        const created = await createCalendarEvent(eventForm());

        await updateCalendarEvent(created.id, eventForm({
            title: 'Final review', location: 'ILC', description: '', date: '2026-12-16',
            startTime: '14:30', endTime: '15:30', visibility: 'Public' as never, // the edit form sends the label
        }));

        const stored = (await backend(alice).get(`/events/${created.id}`)).body;
        expect(stored).toMatchObject({ title: 'Final review', location: 'ILC', visibility: 'public' });
        expect(stored.start).toMatch(/^2026-12-16T14:30:00/);
        expect(stored.end).toMatch(/^2026-12-16T15:30:00/);

        const shown = (await getMyEvents(WEEK_START, WEEK_END))[0];
        expect(shown).toMatchObject({ title: 'Final review', weekday: 4, timeStartPixels: 14 * 60 + 30, timeLengthPixels: 60, privacyTag: 'Public' });
    });

    it('can turn repeating on and off', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        const created = await createCalendarEvent(eventForm());

        await updateCalendarEvent(created.id, eventForm({ rrule: 'FREQ=DAILY;COUNT=4' }));
        expect((await backend(alice).get(`/events/${created.id}`)).body.rrule).toBe('FREQ=DAILY;COUNT=4');
        expect(await storedEvents(alice)).toHaveLength(4);

        await updateCalendarEvent(created.id, eventForm({ rrule: null }));
        expect((await backend(alice).get(`/events/${created.id}`)).body.rrule).toBeNull();
        expect(await storedEvents(alice)).toHaveLength(1);
    });

    it('is rejected when someone edits an event that is not theirs', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        login(alice);
        const created = await createCalendarEvent(eventForm({ visibility: 'public' }));

        login(bob);
        await expect(updateCalendarEvent(created.id, eventForm({ title: 'hacked' }))).rejects.toThrow();
        expect((await backend(alice).get(`/events/${created.id}`)).body.title).toBe('CS 445 Study Session');
    });
});

describe('deleting events from the frontend', () => {
    it('removes the event from the backend and from the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        const created = await createCalendarEvent(eventForm());

        await deleteCalendarEvent(created.id);

        expect((await backend(alice).get(`/events/${created.id}`)).status).toBe(404);
        expect(await storedEvents(alice)).toEqual([]);
        expect(await getMyEvents(WEEK_START, WEEK_END)).toEqual([]);
    });

    it('only deletes the one event', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        const keep = await createCalendarEvent(eventForm({ title: 'keep' }));
        const drop = await createCalendarEvent(eventForm({ title: 'drop', date: '2026-12-16' }));

        await deleteCalendarEvent(drop.id);

        expect((await getMyEvents(WEEK_START, WEEK_END)).map((e) => e.id)).toEqual([keep.id]);
    });

    it('cannot delete an event that is not yours', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        login(alice);
        const created = await createCalendarEvent(eventForm({ visibility: 'public' }));

        login(bob);
        await expect(deleteCalendarEvent(created.id)).rejects.toThrow();
        expect((await backend(alice).get(`/events/${created.id}`)).status).toBe(200);
    });
});

describe('importing a schedule (.ics)', () => {
    const ics = (uid: string, summary: string) => [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pipeline test//EN',
        'BEGIN:VEVENT', `UID:${uid}@test`, 'DTSTAMP:20261201T000000Z',
        'DTSTART;TZID=America/New_York:20261215T090000', 'DTEND;TZID=America/New_York:20261215T103000',
        `SUMMARY:${summary}`, 'LOCATION:Room 101', 'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
    const file = (text: string) => new File([text], 'schedule.ics', { type: 'text/calendar' });

    it('creates the events on the backend and they show in the calendar', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);

        const result = await importSchedule(file(ics('a1', 'Lecture')));

        expect(result).toMatchObject({ created: 1, duplicates: 0 });
        const stored = await storedEvents(alice);
        expect(stored).toHaveLength(1);
        expect(stored[0]).toMatchObject({ title: 'Lecture', location: 'Room 101', visibility: 'private' });
        const shown = (await getMyEvents(WEEK_START, WEEK_END))[0];
        expect(shown).toMatchObject({ title: 'Lecture', date: '2026-12-15', timeStartPixels: 540, timeLengthPixels: 90 });
    });

    it('does not create the same event twice when the file is imported again', async () => {
        const alice = newUser('alice');
        await backend(alice).register();
        login(alice);
        await importSchedule(file(ics('a2', 'Lecture')));

        const again = await importSchedule(file(ics('a2', 'Lecture')));

        expect(again).toMatchObject({ created: 0, duplicates: 1 });
        expect(await storedEvents(alice)).toHaveLength(1);
    });

    it('puts the imported events on the importing user\'s calendar only', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        login(alice);
        await importSchedule(file(ics('a3', 'Lecture')));

        expect(await storedEvents(bob)).toEqual([]);
    });
});

describe('friends\' events on my calendar', () => {
    async function makeFriends(level: 'close' | 'professional') {
        const alice = newUser('alice');
        const bob = newUser('bob');
        await backend(alice).register();
        await backend(bob).register();
        const bobProfile = (await backend(bob).get('/me')).body;

        login(alice);
        await sendFriendRequest(bobProfile.username, level);
        login(bob);
        const [request] = await fetchIncomingRequests();
        await acceptFriendRequest(request.id);
        return { alice, bob };
    }

    it('a friend request goes through send -> incoming -> accept -> friends list on both sides', async () => {
        const { alice, bob } = await makeFriends('close');

        login(alice);
        expect((await fetchFriends()).map((f) => f.user.id)).toEqual([bob.id ?? (await backend(bob).get('/me')).body.id]);
        expect((await backend(alice).get('/me')).body.friend_count).toBe(1);
        login(bob);
        expect(await fetchFriends()).toHaveLength(1);
        expect(await fetchIncomingRequests()).toEqual([]);
    });

    it('a close friend sees public and close events, never professional or private', async () => {
        const { alice, bob } = await makeFriends('close');
        login(alice);
        for (const visibility of ['public', 'close', 'professional', 'private'] as const) {
            await createCalendarEvent(eventForm({ title: visibility, visibility }));
        }

        login(bob);
        const aliceId = (await backend(alice).get('/me')).body.id;
        const seen = await getFriendEvents(aliceId, WEEK_START, WEEK_END);

        expect(seen.map((e) => e.title).sort()).toEqual(['close', 'public']);
        expect(seen[0]).toMatchObject({ friendId: aliceId, weekday: 3, timeStartPixels: 600, timeLengthPixels: 120 });
    });

    it('a professional friend sees public and professional events only', async () => {
        const { alice, bob } = await makeFriends('professional');
        login(alice);
        for (const visibility of ['public', 'close', 'professional', 'private'] as const) {
            await createCalendarEvent(eventForm({ title: visibility, visibility }));
        }

        login(bob);
        const aliceId = (await backend(alice).get('/me')).body.id;
        const seen = await getFriendEvents(aliceId, WEEK_START, WEEK_END);

        expect(seen.map((e) => e.title).sort()).toEqual(['professional', 'public']);
    });

    it('lists accepted friends for the checklist, with the level', async () => {
        const { bob } = await makeFriends('professional');
        login(bob);
        const [friend] = await getCalendarFriends();

        expect(friend).toMatchObject({ level: 'professional' });
        expect(friend.color).toMatch(/^#/);
    });

    it('cannot read the events of someone who is not a friend', async () => {
        const alice = newUser('alice');
        const bob = newUser('bob');
        const aliceId = (await backend(alice).register()).id;
        await backend(bob).register();
        login(alice);
        await createCalendarEvent(eventForm({ visibility: 'public' }));

        login(bob);
        await expect(getFriendEvents(aliceId, WEEK_START, WEEK_END)).rejects.toThrow("You're not friends");
    });

    it('stops showing events after unfriending', async () => {
        const { alice, bob } = await makeFriends('close');
        login(alice);
        await createCalendarEvent(eventForm({ visibility: 'public' }));
        const aliceId = (await backend(alice).get('/me')).body.id;
        const bobId = (await backend(bob).get('/me')).body.id;

        login(bob);
        expect(await getFriendEvents(aliceId, WEEK_START, WEEK_END)).toHaveLength(1);
        await backend(alice).delete(`/friends/${bobId}`);
        await expect(getFriendEvents(aliceId, WEEK_START, WEEK_END)).rejects.toThrow();
    });
});
