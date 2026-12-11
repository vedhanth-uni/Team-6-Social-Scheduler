# events: create / list / read / edit / delete / join, and who is allowed to see what

WINDOW = {"start": "2026-12-01T00:00:00", "end": "2027-01-31T00:00:00"}


def new_event(**overrides):
    body = {
        "title": "CS 445 Study Session",
        "location": "Library",
        "start": "2026-12-10T10:00:00",
        "end": "2026-12-10T12:00:00",
        "timezone": "America/New_York",
        "visibility": "private",
    }
    body.update(overrides)
    return body


def make_event(api, user, **overrides):
    api.login(user)
    res = api.post("/events", json=new_event(**overrides))
    assert res.status_code == 201, res.text
    return res.json()


# ---------- create ----------

def test_create_event_on_my_calendar(api, alice):
    api.login(alice)
    res = api.post("/events", json=new_event(description="finals prep"))
    me = api.get("/me").json()

    assert res.status_code == 201
    body = res.json()
    assert body["title"] == "CS 445 Study Session"
    assert body["location"] == "Library"
    assert body["description"] == "finals prep"
    assert body["calendar_id"] == me["calendar_id"]
    assert body["created_by"] == str(alice.id)
    assert body["can_edit"] is True
    assert body["joined"] is False


def test_visibility_defaults_to_private(api, alice):
    api.login(alice)
    body = new_event()
    del body["visibility"]

    assert api.post("/events", json=body).json()["visibility"] == "private"


def test_all_day_event_needs_no_end(api, alice):
    api.login(alice)
    res = api.post("/events", json={"title": "Holiday", "all_day": True, "start": "2026-12-25T00:00:00"})

    assert res.status_code == 201
    assert res.json()["all_day"] is True
    assert res.json()["end"] > res.json()["start"]


def test_timed_event_requires_an_end(api, alice):
    api.login(alice)
    body = new_event()
    del body["end"]

    assert api.post("/events", json=body).status_code == 422


def test_end_must_be_after_start(api, alice):
    api.login(alice)

    assert api.post("/events", json=new_event(end="2026-12-10T10:00:00")).status_code == 422
    assert api.post("/events", json=new_event(end="2026-12-10T09:00:00")).status_code == 422


def test_rejects_bad_visibility_title_and_rrule(api, alice):
    api.login(alice)

    assert api.post("/events", json=new_event(visibility="everyone")).status_code == 422
    body = new_event()
    del body["title"]
    assert api.post("/events", json=body).status_code == 422
    assert api.post("/events", json=new_event(rrule="FREQ=SOMETIMES")).status_code == 422


def test_accepts_all_four_visibilities(api, alice):
    api.login(alice)
    for vis in ("public", "close", "professional", "private"):
        assert api.post("/events", json=new_event(visibility=vis)).status_code == 201


def test_cannot_create_event_on_someone_elses_calendar(api, alice, bob):
    api.login(alice)
    alice_cal = api.get("/me").json()["calendar_id"]
    api.login(bob)

    assert api.post(f"/calendars/{alice_cal}/events", json=new_event()).status_code == 404


def test_viewer_cannot_create_but_editor_can(api, alice, bob):
    api.login(alice)
    cal = api.get("/me").json()["calendar_id"]
    api.post(f"/calendars/{cal}/shares", json={"username": "bob", "permission": "viewer"})
    api.login(bob)
    assert api.post(f"/calendars/{cal}/events", json=new_event()).status_code == 403

    api.login(alice)
    api.post(f"/calendars/{cal}/shares", json={"username": "bob", "permission": "editor"})
    api.login(bob)
    res = api.post(f"/calendars/{cal}/events", json=new_event())
    assert res.status_code == 201
    assert res.json()["created_by"] == str(bob.id)


# ---------- list ----------

def test_list_events_returns_my_events_in_window(api, alice):
    make_event(api, alice, title="first", start="2026-12-10T10:00:00", end="2026-12-10T11:00:00")
    make_event(api, alice, title="second", start="2026-12-11T10:00:00", end="2026-12-11T11:00:00")
    res = api.get("/events", params=WINDOW)

    assert res.status_code == 200
    assert [e["title"] for e in res.json()] == ["first", "second"]  # sorted by start


def test_list_events_excludes_events_outside_window(api, alice):
    make_event(api, alice)
    res = api.get("/events", params={"start": "2027-03-01T00:00:00", "end": "2027-03-08T00:00:00"})

    assert res.json() == []


def test_list_events_rejects_backwards_window(api, alice):
    api.login(alice)

    assert api.get("/events", params={"start": "2026-12-10T00:00:00", "end": "2026-12-01T00:00:00"}).status_code == 422


def test_list_only_shows_my_own_events(api, alice, bob):
    make_event(api, alice, title="alice only")
    make_event(api, bob, title="bob only")
    api.login(alice)

    assert [e["title"] for e in api.get("/events", params=WINDOW).json()] == ["alice only"]


def test_weekly_recurring_event_expands_into_occurrences(api, alice):
    make_event(api, alice, rrule="FREQ=WEEKLY;COUNT=4")
    res = api.get("/events", params={"start": "2026-12-01T00:00:00", "end": "2027-02-01T00:00:00"}).json()

    assert len(res) == 4
    assert all(o["is_recurring"] for o in res)
    starts = [o["start"] for o in res]
    assert starts == sorted(starts)


def test_recurring_event_only_returns_occurrences_in_window(api, alice):
    make_event(api, alice, rrule="FREQ=DAILY;COUNT=30")
    res = api.get("/events", params={"start": "2026-12-12T00:00:00", "end": "2026-12-15T00:00:00"}).json()

    assert len(res) == 3


# ---------- read ----------

def test_owner_can_get_event(api, alice):
    ev = make_event(api, alice)
    res = api.get(f"/events/{ev['id']}")

    assert res.status_code == 200
    assert res.json()["title"] == ev["title"]


def test_missing_event_is_404(api, alice):
    api.login(alice)

    assert api.get("/events/99999").status_code == 404


def test_private_event_hidden_from_other_users(api, alice, bob):
    ev = make_event(api, alice, visibility="private")
    api.login(bob)

    assert api.get(f"/events/{ev['id']}").status_code == 404


def test_public_event_visible_to_anyone_but_not_editable(api, alice, bob):
    ev = make_event(api, alice, visibility="public")
    api.login(bob)
    res = api.get(f"/events/{ev['id']}")

    assert res.status_code == 200
    assert res.json()["can_edit"] is False


def test_close_event_visible_to_close_friend_only(api, alice, bob, carol):
    ev = make_event(api, alice, visibility="close")
    api.befriend(alice, bob, "close")
    api.befriend(alice, carol, "professional")

    api.login(bob)
    assert api.get(f"/events/{ev['id']}").status_code == 200
    api.login(carol)
    assert api.get(f"/events/{ev['id']}").status_code == 404


def test_professional_event_visible_to_professional_friend_only(api, alice, bob, carol):
    ev = make_event(api, alice, visibility="professional")
    api.befriend(alice, bob, "professional")
    api.befriend(carol, alice, "close")  # friendship stored the other way round

    api.login(bob)
    assert api.get(f"/events/{ev['id']}").status_code == 200
    api.login(carol)
    assert api.get(f"/events/{ev['id']}").status_code == 404


def test_friends_never_see_private_events(api, alice, bob):
    ev = make_event(api, alice, visibility="private")
    api.befriend(alice, bob, "close")
    api.login(bob)

    assert api.get(f"/events/{ev['id']}").status_code == 404


# ---------- edit ----------

def test_owner_can_edit_event(api, alice):
    ev = make_event(api, alice)
    res = api.patch(f"/events/{ev['id']}", json={"title": "Final review", "location": "ILC", "visibility": "public"})

    assert res.status_code == 200
    assert res.json()["title"] == "Final review"
    assert res.json()["location"] == "ILC"
    assert res.json()["visibility"] == "public"


def test_edit_keeps_untouched_fields(api, alice):
    ev = make_event(api, alice, description="bring notes")
    res = api.patch(f"/events/{ev['id']}", json={"title": "Renamed"}).json()

    assert res["description"] == "bring notes"
    assert res["start"] == ev["start"]
    assert res["end"] == ev["end"]


def test_moving_start_keeps_the_duration(api, alice):
    ev = make_event(api, alice)  # 10:00-12:00
    res = api.patch(f"/events/{ev['id']}", json={"start": "2026-12-11T14:00:00"}).json()

    assert res["start"].startswith("2026-12-11T14:00")
    assert res["end"].startswith("2026-12-11T16:00")


def test_edit_rejects_end_before_start(api, alice):
    ev = make_event(api, alice)

    res = api.patch(f"/events/{ev['id']}", json={"end": "2026-12-10T08:00:00"})
    assert res.status_code == 422


def test_edit_can_add_and_clear_recurrence(api, alice):
    ev = make_event(api, alice)
    added = api.patch(f"/events/{ev['id']}", json={"rrule": "FREQ=WEEKLY;COUNT=3"}).json()
    assert added["rrule"] == "FREQ=WEEKLY;COUNT=3"

    cleared = api.patch(f"/events/{ev['id']}", json={"rrule": None}).json()
    assert cleared["rrule"] is None


def test_cannot_edit_someone_elses_event(api, alice, bob):
    private = make_event(api, alice, visibility="private")
    public = make_event(api, alice, visibility="public")
    api.login(bob)

    assert api.patch(f"/events/{private['id']}", json={"title": "x"}).status_code == 404  # can't even see it
    assert api.patch(f"/events/{public['id']}", json={"title": "x"}).status_code == 403   # can see, can't edit


def test_calendar_editor_can_edit_event(api, alice, bob):
    ev = make_event(api, alice)
    cal = api.get("/me").json()["calendar_id"]
    api.post(f"/calendars/{cal}/shares", json={"username": "bob", "permission": "editor"})
    api.login(bob)

    assert api.patch(f"/events/{ev['id']}", json={"title": "edited by bob"}).status_code == 200


# ---------- delete ----------

def test_owner_can_delete_event(api, alice):
    ev = make_event(api, alice)

    assert api.delete(f"/events/{ev['id']}").status_code == 204
    assert api.get(f"/events/{ev['id']}").status_code == 404
    assert api.get("/events", params=WINDOW).json() == []


def test_deleting_twice_returns_404(api, alice):
    ev = make_event(api, alice)
    api.delete(f"/events/{ev['id']}")

    assert api.delete(f"/events/{ev['id']}").status_code == 404


def test_cannot_delete_someone_elses_event(api, alice, bob):
    private = make_event(api, alice, visibility="private")
    public = make_event(api, alice, visibility="public")
    api.login(bob)

    assert api.delete(f"/events/{private['id']}").status_code == 404
    assert api.delete(f"/events/{public['id']}").status_code == 403
    api.login(alice)
    assert api.get(f"/events/{public['id']}").status_code == 200  # still there


# ---------- join / leave ----------

def test_join_and_leave_public_event(api, alice, bob):
    ev = make_event(api, alice, visibility="public")
    api.login(bob)

    assert api.post(f"/events/{ev['id']}/join").status_code == 201
    assert api.get(f"/events/{ev['id']}").json()["joined"] is True
    assert api.post(f"/events/{ev['id']}/join").status_code == 200  # already joined, no duplicate

    assert api.delete(f"/events/{ev['id']}/join").status_code == 204
    assert api.get(f"/events/{ev['id']}").json()["joined"] is False
    assert api.delete(f"/events/{ev['id']}/join").status_code == 404  # wasn't joined any more


def test_cannot_join_event_you_cannot_see(api, alice, bob):
    ev = make_event(api, alice, visibility="private")
    api.login(bob)

    assert api.post(f"/events/{ev['id']}/join").status_code == 404


# ---------- friends' events (dashboard checklist) ----------

def test_friend_events_requires_accepted_friendship(api, alice, bob):
    make_event(api, alice, visibility="public")
    api.login(bob)

    assert api.get(f"/friends/{alice.id}/events", params=WINDOW).status_code == 404


def test_close_friend_sees_public_and_close_only(api, alice, bob):
    for vis in ("public", "close", "professional", "private"):
        make_event(api, alice, title=vis, visibility=vis)
    api.befriend(alice, bob, "close")
    api.login(bob)
    titles = {e["title"] for e in api.get(f"/friends/{alice.id}/events", params=WINDOW).json()}

    assert titles == {"public", "close"}


def test_professional_friend_sees_public_and_professional_only(api, alice, bob):
    for vis in ("public", "close", "professional", "private"):
        make_event(api, alice, title=vis, visibility=vis)
    api.befriend(bob, alice, "professional")
    api.login(bob)
    titles = {e["title"] for e in api.get(f"/friends/{alice.id}/events", params=WINDOW).json()}

    assert titles == {"public", "professional"}


def test_friend_events_skips_deleted_events(api, alice, bob):
    ev = make_event(api, alice, visibility="public")
    api.delete(f"/events/{ev['id']}")
    api.befriend(alice, bob, "close")
    api.login(bob)

    assert api.get(f"/friends/{alice.id}/events", params=WINDOW).json() == []