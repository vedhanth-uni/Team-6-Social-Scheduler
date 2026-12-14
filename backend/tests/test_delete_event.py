import sys
from datetime import datetime
from app.schemas.event import EventUpdate
from unittest.mock import Mock, patch
import pytest
from fastapi import HTTPException 

#creates a fake database 
database = Mock()
database.get_session = Mock()
sys.modules["app.database"] = database
supabase_auth = Mock()

#creates a fake auth
supabase_auth.get_current_claims = Mock()
supabase_auth.get_current_user_id = Mock()
sys.modules["app.supabase_auth"] = supabase_auth

from app.routers import events


class FakeEvent:
    def __init__(self):
        self.id = 1
        self.title = "CS 445 Study Session"
        self.description = "Study for Finals"
        self.location = "Library"
        self.visibility = "private"
        self.timezone = "America/New_York"
        self.all_day = False
        self.start_local = datetime(2026, 12, 10, 10, 0)
        self.end_local = datetime(2026, 12, 10, 12, 0)
        self.deleted_at = None
        self.rrule = None

def test_delete_event():
    event = FakeEvent()
    session = Mock()
    user = Mock()
    with patch.object(events, "load_event", return_value = (event, "edit")):
        events.delete_event(
            event_id=1,
            user=user,
            session = session
        )
    assert event.deleted_at is not None
    session.add.assert_called_once_with(event)
    session.commit.assert_called_once()

def test_unauthorized_delete():
    session = Mock()
    user = Mock()
    with patch.object(events, "load_event", side_effect = HTTPException(status_code=403)):
        with pytest.raises(HTTPException):
            events.delete_event(
                event_id=1, 
                user=user,
                session = session
            )
    session.commit.assert_not_called()

def test_delete_event_correct_id(): #checks if correct event id is being deleted 
    event = FakeEvent()
    session = Mock()
    user = Mock()
    with patch.object(events, "load_event", return_value = (event, "edit")) as mock_event:
        events.delete_event(
            event_id =2,
            user = user,
            session = session
        )
    mock_event.assert_called_once_with(2, user, session, need = "edit")
    


