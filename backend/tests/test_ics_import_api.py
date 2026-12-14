import pytest
from sqlmodel import select

from app.models.event import Event

LECTURE_ICS = (
    "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//test//EN\r\n"
    "BEGIN:VEVENT\r\nUID:lecture@example.com\r\nSUMMARY:CS320 Lecture\r\n"
    "DTSTART;TZID=America/New_York:20261207T100000\r\n"
    "DTEND;TZID=America/New_York:20261207T111500\r\n"
    "LOCATION:Room 101\r\nEND:VEVENT\r\n"
    "BEGIN:VEVENT\r\nUID:party@example.com\r\nSUMMARY:Party\r\n"
    "DTSTART;TZID=America/New_York:20261209T190000\r\n"
    "DTEND;TZID=America/New_York:20261209T220000\r\nEND:VEVENT\r\n"
    "END:VCALENDAR\r\n"
)


@pytest.fixture
def misha(make_profile, auth_as):
    profile = make_profile("misha")
    auth_as(profile)
    return profile


def upload(client, content):
    return client.post(
        "/events/import",
        params={"default_tz": "America/New_York"},
        files={"file": ("schedule.ics", content, "text/calendar")},
    )


def saved_events(session):
    session.expire_all()
    return session.exec(select(Event).order_by(Event.start_local)).all()


def test_import_saves_events_to_database(client, session, misha):
    res = upload(client, LECTURE_ICS)

    assert res.status_code == 200, res.text
    assert res.json()["created"] == 2
    lecture, party = saved_events(session)
    assert lecture.title == "CS320 Lecture"
    assert lecture.location == "Room 101"
    assert lecture.timezone == "America/New_York"
    assert lecture.start_local.isoformat() == "2026-12-07T10:00:00"
    assert lecture.end_local.isoformat() == "2026-12-07T11:15:00"
    assert party.title == "Party"


def test_imported_events_show_up_in_the_calendar_feed(client, misha):
    upload(client, LECTURE_ICS)

    # the same request the dashboard makes to draw the week view
    res = client.get("/events", params={"start": "2026-12-07T00:00:00Z", "end": "2026-12-14T00:00:00Z"})

    assert res.status_code == 200
    assert sorted(e["title"] for e in res.json()) == ["CS320 Lecture", "Party"]


def test_importing_the_same_file_twice_does_not_duplicate(client, session, misha):
    upload(client, LECTURE_ICS)
    res = upload(client, LECTURE_ICS)

    assert res.json()["created"] == 0
    assert res.json()["duplicates"] == 2
    assert len(saved_events(session)) == 2


def test_bad_file_is_rejected_and_nothing_is_saved(client, session, misha):
    res = upload(client, "this is not a calendar")

    assert res.status_code == 422
    assert saved_events(session) == []


def test_imported_events_belong_only_to_the_importer(client, session, make_profile, auth_as, misha):
    upload(client, LECTURE_ICS)

    auth_as(make_profile("someone_else"))
    res = client.get("/events", params={"start": "2026-12-07T00:00:00Z", "end": "2026-12-14T00:00:00Z"})

    assert res.status_code == 200
    assert res.json() == []
