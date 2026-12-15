// helpers for the pipeline tests.
//   newUser()   a brand new user with a name nobody else has used (so tests never collide)
//   backend(u)  talks to the backend DIRECTLY as that user, without any frontend code. this is the
//               "what is really stored" side of every check
import { loginAs } from './session';

export const API = import.meta.env.VITE_API_URL as string;

let counter = 0;
export interface TestUser { name: string; id?: string }

export function newUser(prefix: string): TestUser {
    counter += 1;
    const run = Math.random().toString(36).slice(2, 6); // letters+digits only: usernames are built from this
    return { name: `${prefix}${run}${counter}` };
}

export const login = (u: TestUser) => loginAs(u.name);

export function backend(u: TestUser) {
    async function call(method: string, path: string, body?: unknown) {
        const res = await fetch(`${API}${path}`, {
            method,
            headers: { Authorization: `Bearer test-${u.name}`, 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await res.text();
        return { status: res.status, body: text ? JSON.parse(text) : null };
    }
    return {
        get: (p: string) => call('GET', p),
        post: (p: string, b?: unknown) => call('POST', p, b),
        patch: (p: string, b?: unknown) => call('PATCH', p, b),
        delete: (p: string) => call('DELETE', p),
        // first request makes the profile + calendar, like a real first login
        async register() {
            const me = await call('GET', '/me');
            u.id = me.body.id;
            return me.body as { id: string; username: string; calendar_id: number; friend_count: number };
        },
    };
}

// a wide window that covers every date the tests use
export const WINDOW = '?start=2026-11-01T00:00:00Z&end=2027-02-28T00:00:00Z';

// the week of Sunday 2026-12-13 .. Saturday 2026-12-19, in local time (TZ is fixed to New York)
export const WEEK_START = new Date(2026, 11, 13);
export const WEEK_END = new Date(2026, 11, 20);

export function eventForm(over: Partial<import('../AddEventForm').CalendarEvent> = {}): import('../AddEventForm').CalendarEvent {
    return {
        title: 'CS 445 Study Session',
        date: '2026-12-15', // a tuesday
        allDay: false,
        startTime: '10:00',
        endTime: '12:00',
        location: 'Library',
        description: 'bring notes',
        visibility: 'private',
        rrule: null,
        ...over,
    };
}
