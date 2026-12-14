import sys
from datetime import datetime
from app.schemas.event import EventUpdate
from unittest.mock import Mock, patch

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
        self.visibility = "public"
        self.timezone = "America/New_York"
        self.all_day = False
        self.start_local = datetime(2026, 12, 10, 10, 0)
        self.end_local = datetime(2026, 12, 10, 12, 0)
        self.deleted_at = None
        self.rrule = None

def test_public_event_viewable(): #checks if a public event can be seen by another user
    event = FakeEvent()
    event.visibility = "public"
    calendar = Mock()
    calendar.owner_id =1
    calendar.deleted_at = None

    user = Mock()
    user.id = 2
    session = Mock()
    session.get.return_value = None
    access = events.event_access(event, calendar, user, session)
    assert access == "view"

def test_private_event_unviewable(): #checks if a private event can be seen by another user
    event = FakeEvent()
    event.visibility = "private"
    calendar = Mock()
    calendar.owner_id =1
    calendar.deleted_at = None

    user = Mock()
    user.id = 2
    session = Mock()
    session.get.return_value = None
    
    with patch.object(events, "friendship_level", return_value = None):
        access = events.event_access(event, calendar, user, session)
    assert access is None

def test_private_event_viewable_by_owner(): #checks whether an owner can see their own private event
    event = FakeEvent()
    event.visibility = "private"
    calendar = Mock()
    calendar.owner_id =1
    calendar.deleted_at = None

    user = Mock()
    user.id = 1
    session = Mock()
    access = events.event_access(event, calendar, user, session)
    assert access == "edit"

def test_unshared_prof_event(): #checks that if a prof event is not shared, then another user can't access it
    event = FakeEvent()
    event.visibility = "professional"
    calendar = Mock()
    calendar.owner_id =1
    calendar.deleted_at = None

    user = Mock()
    user.id = 2
    session = Mock()
    session.get.return_value = None

    with patch.object(events, "friendship_level", return_value = None):
        access = events.event_access(event, calendar, user, session)
    assert access is None





