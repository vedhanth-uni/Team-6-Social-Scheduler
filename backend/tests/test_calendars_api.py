
def my_calendar(api, user):
    api.login(user)
    cals = api.get("/calendars").json()
    assert len(cals) == 1
    return cals[0]


def test_first_login_creates_exactly_one_calendar(api, alice):
    api.login(alice)
    me = api.get("/me").json()
    cals = api.get("/calendars").json()

    assert len(cals) == 1
    assert cals[0]["id"] == me["calendar_id"]
    assert cals[0]["owner_id"] == str(alice.id)
    assert cals[0]["my_access"] == "owner"
    assert cals[0]["is_primary"] is True


def test_calendar_is_not_duplicated_on_later_requests(api, alice):
    api.login(alice)
    first = api.get("/me").json()["calendar_id"]
    second = api.get("/me").json()["calendar_id"]
    api.get("/calendars")

    assert first == second
    assert len(api.get("/calendars").json()) == 1


def test_get_own_calendar(api, alice):
    cal = my_calendar(api, alice)
    res = api.get(f"/calendars/{cal['id']}")

    assert res.status_code == 200
    assert res.json()["id"] == cal["id"]


def test_cannot_see_someone_elses_calendar(api, alice, bob):
    alice_cal = my_calendar(api, alice)
    api.login(bob)

    assert api.get(f"/calendars/{alice_cal['id']}").status_code == 404


def test_other_users_calendar_not_in_my_list(api, alice, bob):
    my_calendar(api, alice)
    api.login(bob)
    ids = [c["owner_id"] for c in api.get("/calendars").json()]

    assert ids == [str(bob.id)]


def test_owner_can_rename_calendar(api, alice):
    cal = my_calendar(api, alice)
    res = api.patch(f"/calendars/{cal['id']}", json={"name": "Spring 2027", "color": "#ff0000"})

    assert res.status_code == 200
    assert res.json()["name"] == "Spring 2027"
    assert res.json()["color"] == "#ff0000"
    assert api.get(f"/calendars/{cal['id']}").json()["name"] == "Spring 2027"


def test_patch_only_changes_fields_that_were_sent(api, alice):
    cal = my_calendar(api, alice)
    api.patch(f"/calendars/{cal['id']}", json={"name": "New name"})
    after = api.get(f"/calendars/{cal['id']}").json()

    assert after["timezone"] == cal["timezone"]
    assert after["description"] == cal["description"]


def test_stranger_cannot_edit_calendar(api, alice, bob):
    cal = my_calendar(api, alice)
    api.login(bob)

    assert api.patch(f"/calendars/{cal['id']}", json={"name": "hacked"}).status_code == 404
    api.login(alice)
    assert api.get(f"/calendars/{cal['id']}").json()["name"] == cal["name"]


def test_users_cannot_create_or_delete_calendars(api, alice):
    # one calendar per user, those routes were removed on purpose
    cal = my_calendar(api, alice)

    assert api.post("/calendars", json={"name": "second"}).status_code == 405
    assert api.delete(f"/calendars/{cal['id']}").status_code == 405


def test_owner_can_share_calendar_as_viewer(api, alice, bob):
    cal = my_calendar(api, alice)
    res = api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "viewer"})

    assert res.status_code == 201
    assert res.json()["permission"] == "viewer"

    api.login(bob)
    shared = api.get(f"/calendars/{cal['id']}")
    assert shared.status_code == 200
    assert shared.json()["my_access"] == "viewer"
    assert len(api.get("/calendars").json()) == 2  # his own + the shared one


def test_viewer_cannot_edit_shared_calendar(api, alice, bob):
    cal = my_calendar(api, alice)
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "viewer"})
    api.login(bob)

    assert api.patch(f"/calendars/{cal['id']}", json={"name": "nope"}).status_code == 403


def test_editor_can_edit_shared_calendar(api, alice, bob):
    cal = my_calendar(api, alice)
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "editor"})
    api.login(bob)
    res = api.patch(f"/calendars/{cal['id']}", json={"name": "Team calendar"})

    assert res.status_code == 200
    assert res.json()["name"] == "Team calendar"


def test_sharing_again_updates_permission(api, alice, bob):
    cal = my_calendar(api, alice)
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "viewer"})
    res = api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "editor"})

    assert res.status_code == 200
    assert res.json()["permission"] == "editor"
    assert len(api.get(f"/calendars/{cal['id']}/shares").json()) == 1


def test_cannot_share_with_yourself_or_unknown_user(api, alice):
    cal = my_calendar(api, alice)

    assert api.post(f"/calendars/{cal['id']}/shares", json={"username": "alice"}).status_code == 400
    assert api.post(f"/calendars/{cal['id']}/shares", json={"username": "nobody"}).status_code == 404


def test_only_owner_can_share_or_list_shares(api, alice, bob, carol):
    cal = my_calendar(api, alice)
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob", "permission": "editor"})
    api.login(bob)

    assert api.post(f"/calendars/{cal['id']}/shares", json={"username": "carol"}).status_code == 403
    assert api.get(f"/calendars/{cal['id']}/shares").status_code == 403


def test_owner_can_remove_share_and_viewer_can_leave(api, alice, bob, carol):
    cal = my_calendar(api, alice)
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "bob"})
    api.post(f"/calendars/{cal['id']}/shares", json={"username": "carol"})

    # owner removes bob
    assert api.delete(f"/calendars/{cal['id']}/shares/{bob.id}").status_code == 204
    api.login(bob)
    assert api.get(f"/calendars/{cal['id']}").status_code == 404

    # carol removes herself
    api.login(carol)
    assert api.delete(f"/calendars/{cal['id']}/shares/{carol.id}").status_code == 204
    assert api.get(f"/calendars/{cal['id']}").status_code == 404

    # removing someone who has no share
    api.login(alice)
    assert api.delete(f"/calendars/{cal['id']}/shares/{bob.id}").status_code == 404