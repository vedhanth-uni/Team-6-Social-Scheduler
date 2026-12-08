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
        self.visibility = "private"
        self.timezone = "America/New_York"
        self.all_day = False
        self.start_local = datetime(2026, 12, 10, 10, 0)
        self.end_local = datetime(2026, 12, 10, 12, 0)
        self.deleted_at = None
        self.rrule = None


def fake_resolve_times(tz, all_day, start, end):
    return start, end

def fake_to_read(event, access, joined):
    return event

def setup_event(event, body):
    session = Mock()
    user = Mock()

    with patch.object(events, "load_event", return_value=(event, "edit")), \
         patch.object(events, "has_joined", return_value=False), \
         patch.object(events, "resolve_times", side_effect=fake_resolve_times), \
         patch.object(events, "to_read", side_effect=fake_to_read):

        updated_event = events.update_event(
            event_id=1,
            body=body,
            user=user,
            session=session
        )

    return updated_event, session
    

def test_edit_event_title():
    event = FakeEvent()
    updated_event, session = setup_event(
            event,
            EventUpdate(title="CS 515 Study Session"),
            
        )

    assert updated_event.title == "CS 515 Study Session"
    assert updated_event.description == "Study for Finals"
    assert updated_event.location == "Library"
    assert updated_event.visibility == "private"
    session.commit.assert_called_once()

def test_edit_event_description():
    event = FakeEvent()
    updated_event, session = setup_event(
        event, 
        EventUpdate(description = "Review for Finals"),
    )
    assert updated_event.description == "Review for Finals"
    assert updated_event.title == "CS 445 Study Session"
    session.commit.assert_called_once()

def test_edit_event_location():
    event = FakeEvent()
    updated_event, session = setup_event(
        event, 
        EventUpdate(location = "ILC"),
    )
    assert updated_event.location == "ILC"
    assert updated_event.title == "CS 445 Study Session"
    session.commit.assert_called_once()

def test_edit_event_visibility():
    event = FakeEvent()
    updated_event, session = setup_event(
        event, 
        EventUpdate(visibility = "public"),
    )
    assert updated_event.visibility == "public"
    assert updated_event.title == "CS 445 Study Session"
    session.commit.assert_called_once()

def test_edit_event_time():
    event = FakeEvent()
    new_start_time = datetime(2026, 12, 10, 3, 0)
    new_end_time = datetime(2026, 12, 10, 5, 0)
    updated_event, session = setup_event(
        event, 
        EventUpdate(start = new_start_time,
                    end = new_end_time),
    )
    assert updated_event.start_local == new_start_time
    assert updated_event.end_local == new_end_time
    session.commit.assert_called_once()

def test_edit_event_time_day(): #different days 
    event = FakeEvent()
    new_start_time = datetime(2026, 12, 15, 1, 0)
    new_end_time = datetime(2026, 12, 15, 2, 0)
    updated_event, session = setup_event(
        event, 
        EventUpdate(start = new_start_time,
                    end = new_end_time),
    )
    assert updated_event.start_local == new_start_time
    assert updated_event.end_local == new_end_time
    session.commit.assert_called_once()

def test_edit_event_allday_true(): #Changing False to True
    event = FakeEvent()
    updated_event, session = setup_event(
        event, 
        EventUpdate(all_day = True)
    )
    assert updated_event.all_day == True
    session.commit.assert_called_once()

def test_edit_event_allday_false(): #Changing True to False
    event = FakeEvent()
    event.all_day = True
    updated_event, session = setup_event(
        event, 
        EventUpdate(all_day = False)
    )
    assert updated_event.all_day == False
    session.commit.assert_called_once()

def test_edit_multiple_fields(): 
    event = FakeEvent()
    new_start_time = datetime(2026, 11, 7, 8, 0)
    new_end_time = datetime(2026, 11, 7, 10, 0)
    updated_event, session = setup_event(
        event, 
        EventUpdate(title = "Movie Night",
                    visibility = "public",
                    start = new_start_time,
                    end = new_end_time),
    )
    assert updated_event.title == "Movie Night"
    assert updated_event.visibility == "public"
    assert updated_event.start_local == new_start_time
    assert updated_event.end_local == new_end_time
    session.commit.assert_called_once()

def test_edit_event_rrule(): 
    event = FakeEvent()
    updated_event, session = setup_event(
        event, 
        EventUpdate(rrule = "FREQ=WEEKLY"),
    )
    assert updated_event.rrule == "FREQ=WEEKLY"
    session.commit.assert_called_once()