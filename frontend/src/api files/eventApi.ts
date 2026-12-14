import { apiFetch } from "./api";
import type { CalendarEvent } from "../AddEventForm";

interface Occurrence {
    event_id: number;
    title: string;
    start: string;
    end: string;
    all_day: boolean;
    visibility: string;
    location: string | null;
    description: string | null;
    going: number;
    host: string | null;
    rrule: string | null;
}

export interface MyEvent {
    id: number;
    weekday: number;
    timeStartPixels: number;
    timeLengthPixels: number;
    title: string;
    privacyTag: string;
    location: string;
    date: string;
    allDay: boolean;
    startTime: string;
    endTime: string;
    description: string;
    going?: number;
    host?: string | null; // set when you joined someone else's event
    rrule?: string | null;
}

const TO_LABEL: Record<string, string> = { private: 'Private', close: 'Close', professional: 'Professional', public: 'Public' };
const TO_VISIBILITY: Record<string, string> = { Private: 'private', Close: 'close', Professional: 'professional', Public: 'public' };

const pad = (n: number) => String(n).padStart(2, '0');
const dateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeStr = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export async function getMyEvents(weekStart: Date, rangeEnd?: Date): Promise<MyEvent[]> {
    const weekEnd = rangeEnd ? new Date(rangeEnd) : new Date(weekStart);
    if (!rangeEnd) weekEnd.setDate(weekEnd.getDate() + 7);

    const qs = new URLSearchParams({
        start: weekStart.toISOString(),
        end: weekEnd.toISOString(),
    });
    const occurrences: Occurrence[] = await apiFetch(`/events?${qs}`);

    return occurrences
        .map((o) => ({ o, s: new Date(o.start), e: new Date(o.end) }))
        .filter(({ s }) => s >= weekStart)
        .map(({ o, s, e }) => ({
            id: o.event_id,
            weekday: s.getDay() + 1,
            timeStartPixels: o.all_day ? 0 : s.getHours() * 60 + s.getMinutes(),
            timeLengthPixels: o.all_day ? 30 : Math.max(15, (e.getTime() - s.getTime()) / 60000),
            title: o.title,
            privacyTag: TO_LABEL[o.visibility] ?? o.visibility,
            location: o.location ?? '',
            date: dateStr(s),
            allDay: o.all_day,
            startTime: o.all_day ? '' : timeStr(s),
            endTime: o.all_day ? '' : timeStr(e),
            description: o.description ?? '',
            going: o.going,
            host: o.host,
            rrule: o.rrule,
        }));
}

export async function createCalendarEvent(event: CalendarEvent) {
    const body = {
        title: event.title,
        description: event.description || null,
        location: event.location || null,
        all_day: event.allDay,
        start: event.allDay ? `${event.date}T00:00:00` : `${event.date}T${event.startTime}:00`,
        end: event.allDay ? null : `${event.date}T${event.endTime}:00`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        visibility: event.visibility,
        rrule: event.rrule,
    };

    return apiFetch('/events', {
        method: 'POST',
        body: JSON.stringify(body),
    });
}

// apiFetch already throws on any non-2xx response, so no res.ok checks here
export async function deleteCalendarEvent(eventId: number) {
    await apiFetch(`/events/${eventId}`, { method: "DELETE" });
}

export async function updateCalendarEvent(eventId: number, event: CalendarEvent) {
    const body = {
        title: event.title,
        description: event.description || null,
        location: event.location || null,
        all_day: event.allDay,
        start: event.allDay ? `${event.date}T00:00:00` : `${event.date}T${event.startTime}:00`,
        end: event.allDay ? null : `${event.date}T${event.endTime}:00`,
        timezone: null,
        visibility: TO_VISIBILITY[event.visibility] ?? event.visibility,
        rrule: event.rrule,
    };
    return apiFetch(`/events/${eventId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
    });
}