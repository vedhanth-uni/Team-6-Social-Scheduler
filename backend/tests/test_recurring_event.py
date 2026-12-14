import sys
from zoneinfo import ZoneInfo
from datetime import datetime
from uuid import uuid4
from unittest.mock import Mock, patch

import pytest
from fastapi import HTTPException

#create a fake database
database = Mock()
database.get_session = Mock()
sys.modules["app.database"] = database

#create a fake auth
supabase_auth = Mock()
supabase_auth.get_current_claims = Mock()
supabase_auth.get_current_user_id = Mock()
sys.modules["app.supabase_auth"] = supabase_auth

#import application code after setting up mocks
from app.schemas.event import EventCreate
from app.routers import events

#recurrence rule makes it through validation and is included when event is created
def test_create_recurring_event():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.timezone = "America/New_York"
    calendar.deleted_at = None

    session = Mock()
    session.get.return_value = calendar

    body = EventCreate(
        title="Weekly CS 445 Study Session",
        start=datetime(2026, 12, 10, 10, 0),
        end=datetime(2026, 12, 10, 12, 0),
        timezone="America/New_York",
        rrule="FREQ=WEEKLY;COUNT=3"
    )

    created_event = Mock()

    with patch.object(events, "Event", return_value=created_event) as mock_event:
        with patch.object(events, "to_read", return_value="success"):
            result = events.create_event(
                cal_id=1,
                body=body,
                user=user,
                session=session
            )

    assert result == "success"
    assert mock_event.call_args.kwargs["rrule"] == "FREQ=WEEKLY;COUNT=3"

    session.add.assert_called_once_with(created_event)
    session.commit.assert_called_once()

#recurrence service only allows daily, weekly, monthly, and yearly frequencies
def test_create_event_invalid_rrule():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.timezone = "America/New_York"
    calendar.deleted_at = None

    session = Mock()
    session.get.return_value = calendar

    body = EventCreate(
        title="Invalid Recurring Event",
        start=datetime(2026, 12, 10, 10, 0),
        end=datetime(2026, 12, 10, 12, 0),
        rrule="FREQ=HOURLY;COUNT=3"
    )

    with pytest.raises(HTTPException) as exc_info:
        events.create_event(
            cal_id=1,
            body=body,
            user=user,
            session=session
        )

    assert exc_info.value.status_code == 422
    session.add.assert_not_called()
    session.commit.assert_not_called()

#tests 3 recurrences, makes sure they have correct start and end times
def test_recurring_event_occurrences():
    start = datetime(2026, 12, 10, 10, 0)
    end = datetime(2026, 12, 10, 12, 0)

    window_start = datetime(
        2026, 12, 1, 0, 0,
        tzinfo=ZoneInfo("America/New_York")
    )
    window_end = datetime(
        2026, 12, 31, 0, 0,
        tzinfo=ZoneInfo("America/New_York")
    )

    occurrences = events.recurrence.expand(
        start_local=start,
        end_local=end,
        tz="America/New_York",
        rule="FREQ=WEEKLY;COUNT=3",
        window_start=window_start,
        window_end=window_end
    )

    assert len(occurrences) == 3

    assert occurrences[0][0].day == 10
    assert occurrences[1][0].day == 17
    assert occurrences[2][0].day == 24

    for occurrence_start, occurrence_end in occurrences:
        assert occurrence_start.hour == 10
        assert occurrence_end.hour == 12

def test_non_recurring_event():
    start = datetime(2026, 12, 10, 10, 0)
    end = datetime(2026, 12, 10, 12, 0)

    window_start = datetime(
        2026, 12, 1, 0, 0,
        tzinfo=ZoneInfo("America/New_York")
    )
    window_end = datetime(
        2026, 12, 31, 0, 0,
        tzinfo=ZoneInfo("America/New_York")
    )

    occurrences = events.recurrence.expand(
        start_local=start,
        end_local=end,
        tz="America/New_York",
        rule=None,
        window_start=window_start,
        window_end=window_end
    )

    assert len(occurrences) == 1
    assert occurrences[0][0].day == 10
    assert occurrences[0][0].hour == 10
    assert occurrences[0][1].hour == 12

#checks that list_events() returns all three weekly occurrences
def test_list_recurring_events():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.deleted_at = None

    event = Mock()
    event.id = 1
    event.title = "Weekly CS 445 Study Session"
    event.description = "Study for Finals"
    event.location = "Library"
    event.all_day = False
    event.visibility = "private"
    event.timezone = "America/New_York"
    event.start_local = datetime(2026, 12, 10, 10, 0)
    event.end_local = datetime(2026, 12, 10, 12, 0)
    event.rrule = "FREQ=WEEKLY;COUNT=3"
    event.deleted_at = None

    session = Mock()
    session.get.return_value = calendar
    session.exec.return_value.all.return_value = [event]

    start = datetime(2026, 12, 1, 0, 0, tzinfo=ZoneInfo("America/New_York"))
    end = datetime(2026, 12, 31, 0, 0, tzinfo=ZoneInfo("America/New_York"))

    with patch.object(events, "has_joined", return_value=False), \
            patch.object(events, "joined_events", return_value=[]), \
            patch.object(events, "going_counts", return_value={}):
        result = events.list_events(
            cal_id=1,
            start=start,
            end=end,
            user=user,
            session=session
        )

    assert len(result) == 3

    assert result[0].event_id == 1
    assert result[0].title == "Weekly CS 445 Study Session"
    assert result[0].is_recurring == True

    assert result[0].start.day == 10
    assert result[1].start.day == 17
    assert result[2].start.day == 24

    for occurrence in result:
        assert occurrence.start.hour == 10
        assert occurrence.end.hour == 12

#checking that list_events() doesn't accidentally generate 
#extra occurrences when an event has no recurrence rule
def test_list_non_recurring_event():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.deleted_at = None

    event = Mock()
    event.id = 2
    event.title = "One-Time Study Session"
    event.description = "Study for Finals"
    event.location = "Library"
    event.all_day = False
    event.visibility = "private"
    event.timezone = "America/New_York"
    event.start_local = datetime(2026, 12, 10, 10, 0)
    event.end_local = datetime(2026, 12, 10, 12, 0)
    event.rrule = None
    event.deleted_at = None

    session = Mock()
    session.get.return_value = calendar
    session.exec.return_value.all.return_value = [event]

    start = datetime(2026, 12, 1, 0, 0, tzinfo=ZoneInfo("America/New_York"))
    end = datetime(2026, 12, 31, 0, 0, tzinfo=ZoneInfo("America/New_York"))

    with patch.object(events, "has_joined", return_value=False), \
            patch.object(events, "joined_events", return_value=[]), \
            patch.object(events, "going_counts", return_value={}):
        result = events.list_events(
            cal_id=1,
            start=start,
            end=end,
            user=user,
            session=session
        )

    assert len(result) == 1
    assert result[0].event_id == 2
    assert result[0].title == "One-Time Study Session"
    assert result[0].is_recurring == False
    assert result[0].start.day == 10

#list_events() should only return occurrences that overlap the requested date range
def test_list_recurring_events_outside_date_range():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.deleted_at = None

    event = Mock()
    event.id = 3
    event.title = "Weekly CS 445 Study Session"
    event.description = "Study for Finals"
    event.location = "Library"
    event.all_day = False
    event.visibility = "private"
    event.timezone = "America/New_York"
    event.start_local = datetime(2026, 12, 10, 10, 0)
    event.end_local = datetime(2026, 12, 10, 12, 0)
    event.rrule = "FREQ=WEEKLY;COUNT=3"
    event.deleted_at = None

    session = Mock()
    session.get.return_value = calendar
    session.exec.return_value.all.return_value = [event]

    #all three occurrences have already passed by December 25th
    start = datetime(2026, 12, 25, 0, 0, tzinfo=ZoneInfo("America/New_York"))
    end = datetime(2026, 12, 31, 0, 0, tzinfo=ZoneInfo("America/New_York"))

    with patch.object(events, "has_joined", return_value=False), \
            patch.object(events, "joined_events", return_value=[]), \
            patch.object(events, "going_counts", return_value={}):
        result = events.list_events(
            cal_id=1,
            start=start,
            end=end,
            user=user,
            session=session
        )

    assert len(result) == 0
