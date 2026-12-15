import './DashboardPage.css';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ViewDropdown from './components/ViewDropdown';
import type { CalendarView } from './components/ViewDropdown';
import MonthView from './components/MonthView';
import PrivacyToggle from './components/PrivacyToggle';
import AddEventForm from './AddEventForm';
import FindFriend from './components/FindFriend';
import FriendsPanel from './components/FriendsPanel';
import ImportButton from './components/ImportButton';
import { createCalendarEvent, deleteCalendarEvent, updateCalendarEvent, getMyEvents } from './api files/eventApi';
import type { MyEvent } from './api files/eventApi';
import { getCalendarFriends, getFriendEvents } from './api files/friendsApi';
import type { CalendarFriend, FriendEvent } from './api files/friendsApi';
import type { CalendarEvent } from './AddEventForm';
import ProfilePopup from './components/ProfilePopup';
import FriendsChecklist from './components/FriendsChecklist';
import EditEventForm from './components/EditEventForm';
import { useNow } from './hooks/useNow';
import { addDays, addMonths, buildMonthGrid, buildWeekDates, formatDateKey, isSameDay, minutesSinceMidnight, startOfWeek } from './lib/dates';

function DashboardPage() {
    const [currentView, setCurrentView] = useState<CalendarView>('Weekly');
    const [selectedPrivacy, setSelectedPrivacy] = useState<string[]>(['Private', 'Close', 'Professional', 'Public']);
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]); //friend ids (UUIDs) ticked in FriendsChecklist
    const [friends, setFriends] = useState<CalendarFriend[]>([]);
    //now = the client's clock (ticks every minute), viewDate = the day the calendar is showing
    const now = useNow();
    const [viewDate, setViewDate] = useState(() => new Date());
    //the arrows step a month in the monthly view and a week in the weekly view
    const step = (direction: 1 | -1) =>
        setViewDate((d) => (currentView === 'Weekly' ? addDays(d, 7 * direction) : addMonths(d, direction)));
    const stepLabel = currentView === 'Weekly' ? 'week' : 'month';
    const currentMonth = viewDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
    });

    //days the current view covers: [rangeStart, rangeEnd), used to fetch and filter friend events
    const monthGrid = buildMonthGrid(viewDate);
    const rangeStart = currentView === 'Weekly' ? startOfWeek(viewDate) : monthGrid[0];
    const rangeEnd = currentView === 'Weekly' ? addDays(rangeStart, 7) : addDays(monthGrid[monthGrid.length - 1], 1);
    const rangeStartMs = rangeStart.getTime(); //numbers, so the fetch effect only reruns when the range changes
    const rangeEndMs = rangeEnd.getTime();

    //events live here (not inside a view) so every calendar view shows the same data
    const [events, setEvents] = useState<MyEvent[]>([]);
    const [selectedEvent, setSelectedEvent] = useState<MyEvent | null>(null);
    const [eventsVersion, setEventsVersion] = useState(0);
    const [friendsVersion, setFriendsVersion] = useState(0); //bumped whenever the friends panel reloads its list
    //real friends' events, loaded from the backend for the ticked friends
    const [friendEvents, setFriendEvents] = useState<FriendEvent[]>([]);

    useEffect(() => {
        getCalendarFriends()
            .then(setFriends)
            .catch((error) => console.error('Error loading friends:', error));
    }, [friendsVersion]);

    useEffect(() => {
        getMyEvents(new Date(rangeStartMs), new Date(rangeEndMs))
            .then(setEvents)
            .catch((error) => console.error('Error loading events:', error));
    }, [rangeStartMs, rangeEndMs, eventsVersion]);

    useEffect(() => {
        if (selectedFriends.length === 0) return; // nothing to fetch; render filter hides old events

        let cancelled = false; //ignore results from an outdated selection
        const start = new Date(rangeStartMs);
        const end = new Date(rangeEndMs);
        Promise.allSettled(selectedFriends.map((id) => getFriendEvents(id, start, end)))
            .then((results) => {
                if (cancelled) return;
                const loaded: FriendEvent[] = [];
                results.forEach((r) => {
                    if (r.status === 'fulfilled') loaded.push(...r.value);
                    else console.error('Error loading friend events:', r.reason);
                });
                setFriendEvents(loaded); // runs asynchronously in .then, so the lint rule is fine with it
            });
        return () => { cancelled = true; };
    }, [selectedFriends, rangeStartMs, rangeEndMs]);

    //only show own events whose privacy tag is toggled on, and friend events for ticked friends
    //the date check also hides month results for a moment after switching back to weekly, until the week refetch lands
    const rangeStartKey = formatDateKey(rangeStart);
    const rangeEndKey = formatDateKey(rangeEnd);
    const visibleEvents = events.filter((event) =>
        selectedPrivacy.includes(event.privacyTag) && event.date >= rangeStartKey && event.date < rangeEndKey
    );
    const visibleFriendEvents = friendEvents.filter((event) =>
        selectedFriends.includes(event.friendId) && event.date >= rangeStartKey && event.date < rangeEndKey
    );

    const handleFriendSelection = (friendIds: string[]) => {
        setSelectedFriends(friendIds);
    }

    //tracks whether add event popup is open
    const [showEventForm, setShowEventForm] = useState(false);

    async function handleSaveEvent(event: CalendarEvent) {
        try {
            await createCalendarEvent(event);
            setShowEventForm(false);
            setEventsVersion((v) => v + 1);
        } catch (error) {
            console.error('Error creating the event:', error);
        }
    }

    async function handleDeleteEvent(eventId: number) {
        try {
            await deleteCalendarEvent(eventId);
            setSelectedEvent(null);
            setEventsVersion((v) => v + 1);
        }
        catch (error) {
            console.error("Error deleting event ", error);
        }
    }

    async function handleUpdateEvent(updatedEvent: CalendarEvent) {
        if (!selectedEvent) return;
        try {
            await updateCalendarEvent(selectedEvent.id, updatedEvent);
            setSelectedEvent(null);
            setEventsVersion((v) => v + 1);
        } catch (error) {
            console.error("Error updating event:", error);
        }
    }

    // joined events belong to someone else, so there's nothing to edit
    const openEvent = (event: MyEvent) => {
        if (!event.host) setSelectedEvent(event);
    };

    return (
        <div className='dashboard'>
            <header className='toolbar'>
                <img
                    src="/logo_small.svg"
                    className="dash-logo"
                />
                <div className="month-title">
                    <button
                        type="button"
                        className="view-button month-nav-button"
                        aria-label={`Previous ${stepLabel}`}
                        onClick={() => step(-1)}
                    >
                        <ChevronLeft size={24} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="view-button month-nav-button"
                        aria-label={`Next ${stepLabel}`}
                        onClick={() => step(1)}
                    >
                        <ChevronRight size={24} aria-hidden="true" />
                    </button>
                    <input
                        id="current-month"
                        type="text"
                        value={currentMonth}
                        aria-label="Showing"
                        readOnly
                    />
                </div>
                <FindFriend />
                <FriendsPanel onChange={() => setFriendsVersion((v) => v + 1)} />
                <Link to='/Feed' className='view-button feed-link'>Feed</Link>
                <ProfilePopup />
            </header>

            <div className='content'>
                <aside className='sidebar'>
                    <ViewDropdown
                        currentView={currentView}
                        setCurrentView={setCurrentView}
                    />

                    <PrivacyToggle
                        selectedPrivacy={selectedPrivacy}
                        setSelectedPrivacy={setSelectedPrivacy}
                    />
                    <FriendsChecklist
                        friends={friends}
                        onSelectionChange={handleFriendSelection}
                    />

                    <div className='add-class-button'>
                        <button
                            type="button"
                            onClick={() => setShowEventForm(true)}
                        >
                            + Add Event
                        </button>
                        {showEventForm && (
                            <AddEventForm
                                onSave={handleSaveEvent}
                                onCancel={() => setShowEventForm(false)}
                            />
                        )}
                    </div>

                    <ImportButton onImported={() => setEventsVersion((v) => v + 1)} />
                </aside>

                <div className='calendar-container'>
                    {currentView === 'Weekly' ? (
                        <CalendarEvents
                            friends={friends}
                            events={visibleEvents}
                            friendEvents={visibleFriendEvents}
                            onSelectEvent={openEvent}
                            now={now}
                            viewDate={viewDate}
                        />
                    ) : (
                        <MonthView
                            friends={friends}
                            events={visibleEvents}
                            friendEvents={visibleFriendEvents}
                            onSelectEvent={openEvent}
                            now={now}
                            viewDate={viewDate}
                        />
                    )}
                </div>
            </div>

            {selectedEvent && (
                <EditEventForm
                    event={selectedEvent}
                    onCancel={() => setSelectedEvent(null)}
                    onDelete={handleDeleteEvent}
                    onUpdate={handleUpdateEvent}
                />
            )}
        </div>
    )
}

type EventProps = {
    friends: CalendarFriend[];
    events: MyEvent[]; //already filtered by the privacy toggle
    friendEvents: FriendEvent[]; //already filtered by the friends checklist
    onSelectEvent: (event: MyEvent) => void;
    now: Date;
    viewDate: Date; //any day in the week to show
}

function CalendarEvents({ friends, events, friendEvents, onSelectEvent, now, viewDate }: EventProps) {
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const weekDate = buildWeekDates(viewDate);
    //grid column of today (1-7), or 0 when today isn't in the week being shown
    const todayColumn = weekDate.findIndex((date) => isSameDay(date, now)) + 1;

    const hours = Array.from({ length: 24 }, (_, i) => i + 1);
    //row 1 starts at midnight (1px = 1 min from the top), so the first label is 12AM
    const hourLabels = ["12AM", "1AM", "2AM", "3AM", "4AM", "5AM", "6AM", "7AM", "8AM", "9AM", "10AM", "11AM",
        "12PM", "1PM", "2PM", "3PM", "4PM", "5PM", "6PM", "7PM", "8PM", "9PM", "10PM", "11PM"];

    //layer that allows row line styling and hours written on calendar
    const labels = [];

    for (let i = 1; i <= 7; i++) {
        labels.push(
            hours.map((hour) => (
                <div
                    className='hour-row'
                    id="first-row"
                    key={`${i}-${hour}`}
                    style={{
                        gridColumnStart: i,
                        gridRowStart: hour,
                        borderRight: i === 7 ? 'none' : '1px solid gray',
                        borderTop: hour === 1 ? 'none' : '1px solid gray'
                    }}>
                    <div className='time-label'>
                        {hourLabels[hour - 1]}
                    </div>
                </div>
            ))
        );
    }

    return (
        <div className='calendar'>
            <div className="week-header">
                {weekdays.map((day, i) => (
                    <div className="weekday" key={day}>
                        {day}{' '}
                        <span className={isSameDay(weekDate[i], now) ? 'day-number today' : 'day-number'}>
                            {weekDate[i].getDate()}
                        </span>
                    </div>
                ))}
            </div>
            <div className='canvas'>
                {labels}

                {events.map((event) => {
                    const overlappingEvent = events.find(other =>
                        other.id !== event.id &&
                        other.id < event.id &&
                        other.weekday === event.weekday &&
                        other.date === event.date &&
                        event.timeStartPixels < other.timeStartPixels + other.timeLengthPixels &&
                        other.timeStartPixels < event.timeStartPixels + event.timeLengthPixels
                    )
                    return (
                    <div
                        key={`${event.id}-${event.date}-${event.timeStartPixels}`}
                        className={`calendar-event ${overlappingEvent ? 'overlapping-event' : ''} ${event.host ? 'joined-event' : ''}`}
                        onClick={() => onSelectEvent(event)}
                        style={{
                            gridColumnStart: `${event.weekday}`,
                            gridColumnEnd: `${event.weekday + 1}`,
                            gridRow: '1 / -1', //without this, top is measured from the canvas padding edge (16px above row 1)
                            top: `${event.timeStartPixels}px`, //1 px = 1 min
                            height: `${event.timeLengthPixels}px`
                        }}
                    >
                        <h1> {event.title} </h1>
                        <p> {event.host ? `Going · ${event.host}` : event.location} </p>
                    </div>
                    )
                })}

                {friendEvents.map((event) => {
                    const friend = friends.find((f) => f.id === event.friendId);

                    return (
                        <div
                            key={`${event.friendId}-${event.id}-${event.weekday}-${event.timeStartPixels}`}
                            className='calendar-event friend-event'
                            style={{
                                gridColumnStart: `${event.weekday}`,
                                gridColumnEnd: `${event.weekday + 1}`,
                                gridRow: '1 / -1',
                                top: `${event.timeStartPixels}px`,
                                height: `${event.timeLengthPixels}px`,
                                backgroundColor: friend ? `${friend.color}A6` : "#EEEEEE", //A6 = 65% opacity
                                borderColor: friend ? `${friend.borderColor}A6` : "#CCCCCC"
                            }}
                        >
                            <h1>{event.title}</h1>
                            <p>{event.location}</p>
                        </div>
                    );
                })}

                {todayColumn > 0 && (
                    <div
                        className='now-line'
                        aria-hidden='true'
                        style={{
                            gridColumn: `${todayColumn} / ${todayColumn + 1}`,
                            gridRow: '1 / -1', //measure top from row 1 instead of the canvas padding edge
                            top: `${minutesSinceMidnight(now)}px`, //1 px = 1 min, same as events
                        }}
                    />
                )}
            </div>
        </div>
    )
}

export default DashboardPage;
