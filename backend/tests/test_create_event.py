import sys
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

#should successfully create an event
def test_create_event():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = user.id
    calendar.timezone = "America/New_York"
    calendar.deleted_at = None

    session = Mock()
    session.get.return_value = calendar

#borrowed same fake event idea from Sahasra
    body = EventCreate(
        title="CS 445 Study Session",
        description="Study for Finals",
        location="Library",
        all_day=False,
        start=datetime(2026, 12, 10, 10, 0),
        end=datetime(2026, 12, 10, 12, 0),
        visibility="private"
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
    mock_event.assert_called_once()
    assert mock_event.call_args.kwargs["title"] == "CS 445 Study Session"
    assert mock_event.call_args.kwargs["location"] == "Library"
    assert mock_event.call_args.kwargs["calendar_id"] == 1
    assert mock_event.call_args.kwargs["created_by"] == user.id

    session.add.assert_called_once_with(created_event)
    session.commit.assert_called_once()
    session.refresh.assert_called_once_with(created_event)

    #checks that the event is actually being made with the info supplied in the request
    assert mock_event.call_args.kwargs["description"] == "Study for Finals"
    assert mock_event.call_args.kwargs["all_day"] == False
    assert mock_event.call_args.kwargs["visibility"] == "private"
    assert mock_event.call_args.kwargs["timezone"] == "America/New_York"
    assert mock_event.call_args.kwargs["start_local"] == datetime(2026, 12, 10, 10, 0)
    assert mock_event.call_args.kwargs["end_local"] == datetime(2026, 12, 10, 12, 0)

#check preventing users without permission from creating events
def test_create_event_unauthorized():
    user = Mock()
    user.id = uuid4()

    calendar = Mock()
    calendar.id = 1
    calendar.owner_id = uuid4()  #this is different from the user's ID
    calendar.timezone = "America/New_York"
    calendar.deleted_at = None

    session = Mock()
    #first call returns the calendar
    #second call finds no editor share
    session.get.side_effect = [calendar, None]

    body = EventCreate(
        title="CS 445 Study Session",
        start=datetime(2026, 12, 10, 10, 0),
        end=datetime(2026, 12, 10, 12, 0)
    )

    with pytest.raises(HTTPException) as exc_info:
        events.create_event(
            cal_id=1,
            body=body,
            user=user,
            session=session
        )

    assert exc_info.value.status_code == 404
    session.add.assert_not_called()
    session.commit.assert_not_called()

def test_create_event_invalid_time():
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
        title="CS 445 Study Session",
        start=datetime(2026, 12, 10, 12, 0),
        end=datetime(2026, 12, 10, 10, 0)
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

#wrapper around create_event() -> passes calendar ID and event info to main creation function
def test_create_my_event():
    user = Mock()
    user.id = uuid4()

    session = Mock()

    body = EventCreate(
        title="CS 445 Study Session",
        start=datetime(2026, 12, 10, 10, 0),
        end=datetime(2026, 12, 10, 12, 0)
    )

    with patch.object(events, "create_event", return_value="success") as mock_create:
        result = events.create_my_event(
            body=body,
            user=user,
            cal_id=1,
            session=session
        )

    assert result == "success"
    mock_create.assert_called_once_with(1, body, user, session)
