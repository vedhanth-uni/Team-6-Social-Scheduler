from urllib.parse import parse_qs, urlparse

import pytest
from sqlmodel import select

from app.config import settings
from app.models.friendships import STATUS_ACCEPTED, STATUS_PENDING, Friendship


@pytest.fixture
def alice(make_profile):
    return make_profile("alice")


@pytest.fixture
def bob(make_profile):
    return make_profile("bob")


def log_in(client, auth_as, profile):
    # any authed call stores the login email in profile_emails, like a real first visit
    auth_as(profile)
    assert client.get("/friends").status_code == 200


def send(client, auth_as, sender, recipient, level="close") -> int:
    auth_as(sender)
    res = client.post("/friend-requests", json={"username": recipient.username, "level": level})
    assert res.status_code == 201, res.text
    return res.json()["id"]


def rows(session):
    session.expire_all()
    return session.exec(select(Friendship)).all()


def link_params(url: str) -> dict:
    parsed = urlparse(url)
    assert f"{parsed.scheme}://{parsed.netloc}" == settings.FRONTEND_URL
    assert parsed.path == "/friends/respond"
    return {k: v[0] for k, v in parse_qs(parsed.query).items()}


def links_in(text: str) -> dict[str, str]:
    out = {}
    for line in text.splitlines():
        for label in ("Accept", "Decline"):
            if line.startswith(f"{label}:"):
                out[label.lower()] = line.split(":", 1)[1].strip()
    return out


# ---- sending ----

def test_send_request_emails_recipient_with_working_links(client, auth_as, outbox, alice, bob):
    log_in(client, auth_as, alice)
    log_in(client, auth_as, bob)

    req_id = send(client, auth_as, alice, bob, level="professional")

    (mail,) = outbox
    assert mail.to == "bob@example.com"
    assert "Alice" in mail.subject
    links = links_in(mail.text)
    assert link_params(links["accept"]) == {"token": str(req_id), "action": "accept"}
    assert link_params(links["decline"]) == {"token": str(req_id), "action": "decline"}
    assert links["accept"].replace("&", "&amp;") in mail.html


def test_send_request_to_user_without_stored_email_sends_nothing(client, auth_as, outbox, alice, bob):
    send(client, auth_as, alice, bob)
    assert outbox == []


# ---- accept from the dashboard ----

def test_dashboard_accept_makes_both_friends_and_emails_sender(client, auth_as, session, outbox, alice, bob):
    log_in(client, auth_as, alice)
    req_id = send(client, auth_as, alice, bob, level="close")
    outbox.clear()

    auth_as(bob)
    assert [r["id"] for r in client.get("/friend-requests").json()] == [req_id]
    res = client.post(f"/friend-requests/{req_id}/accept")

    assert res.status_code == 200, res.text
    assert res.json()["status"] == STATUS_ACCEPTED
    assert [r.status for r in rows(session)] == [STATUS_ACCEPTED]
    assert client.get("/friend-requests").json() == []
    assert [(f["user"]["username"], f["level"]) for f in client.get("/friends").json()] == [("alice", "close")]
    auth_as(alice)
    assert [f["user"]["username"] for f in client.get("/friends").json()] == ["bob"]

    (mail,) = outbox
    assert mail.to == "alice@example.com"
    assert mail.subject == "Bob accepted your friend request"
    assert "close friends" in mail.text
    assert f'{settings.FRONTEND_URL}/Dash' in mail.html


def test_dashboard_accept_by_sender_is_404(client, auth_as, session, alice, bob):
    req_id = send(client, auth_as, alice, bob)
    auth_as(alice)
    assert client.post(f"/friend-requests/{req_id}/accept").status_code == 404
    assert [r.status for r in rows(session)] == [STATUS_PENDING]


def test_dashboard_accept_twice_is_404_and_emails_once(client, auth_as, outbox, alice, bob):
    log_in(client, auth_as, alice)
    req_id = send(client, auth_as, alice, bob)
    outbox.clear()
    auth_as(bob)
    assert client.post(f"/friend-requests/{req_id}/accept").status_code == 200
    assert client.post(f"/friend-requests/{req_id}/accept").status_code == 404
    assert len(outbox) == 1


def test_dashboard_decline_deletes_row_and_sends_no_email(client, auth_as, session, outbox, alice, bob):
    log_in(client, auth_as, alice)
    req_id = send(client, auth_as, alice, bob)
    outbox.clear()
    auth_as(bob)
    res = client.post(f"/friend-requests/{req_id}/decline")
    assert res.status_code == 200 and res.json()["status"] == "declined"
    assert rows(session) == []
    assert outbox == []


# ---- accept from the email link ----

def test_email_link_accept_makes_both_friends_and_emails_sender(client, auth_as, session, outbox, alice, bob):
    log_in(client, auth_as, alice)
    log_in(client, auth_as, bob)
    send(client, auth_as, alice, bob, level="professional")
    params = link_params(links_in(outbox.pop().text)["accept"])

    auth_as(bob)
    assert client.post("/friend-requests/lookup", json={"token": params["token"]}).json()["status"] == "pending"
    res = client.post("/friend-requests/respond", json=params)

    assert res.status_code == 200, res.text
    assert res.json()["status"] == STATUS_ACCEPTED
    assert res.json()["sender"]["display_name"] == "Alice"
    assert [r.status for r in rows(session)] == [STATUS_ACCEPTED]
    auth_as(alice)
    assert [(f["user"]["username"], f["level"]) for f in client.get("/friends").json()] == [("bob", "professional")]
    (mail,) = outbox
    assert mail.to == "alice@example.com" and "professional contacts" in mail.text


def test_email_link_decline_deletes_row(client, auth_as, session, outbox, alice, bob):
    log_in(client, auth_as, bob)
    send(client, auth_as, alice, bob)
    params = link_params(links_in(outbox.pop().text)["decline"])
    auth_as(bob)
    res = client.post("/friend-requests/respond", json=params)
    assert res.status_code == 200 and res.json()["status"] == "declined"
    assert rows(session) == []


def test_email_link_opened_by_wrong_account_is_403(client, auth_as, session, make_profile, alice, bob):
    req_id = send(client, auth_as, alice, bob)
    auth_as(make_profile("mallory"))
    res = client.post("/friend-requests/respond", json={"token": str(req_id), "action": "accept"})
    assert res.status_code == 403
    assert [r.status for r in rows(session)] == [STATUS_PENDING]


def test_email_link_after_dashboard_accept_is_409(client, auth_as, alice, bob):
    req_id = send(client, auth_as, alice, bob)
    auth_as(bob)
    client.post(f"/friend-requests/{req_id}/accept")
    res = client.post("/friend-requests/respond", json={"token": str(req_id), "action": "accept"})
    assert res.status_code == 409


def test_email_link_after_decline_or_cancel_is_404(client, auth_as, alice, bob):
    req_id = send(client, auth_as, alice, bob)
    auth_as(alice)
    assert client.delete(f"/friend-requests/{req_id}").status_code == 204
    auth_as(bob)
    res = client.post("/friend-requests/respond", json={"token": str(req_id), "action": "accept"})
    assert res.status_code == 404


def test_email_link_with_garbage_token_is_404(client, auth_as, bob):
    auth_as(bob)
    res = client.post("/friend-requests/respond", json={"token": "abc", "action": "accept"})
    assert res.status_code == 404


# ---- database rules ----

def test_reverse_request_while_pending_is_409(client, auth_as, alice, bob):
    send(client, auth_as, alice, bob)
    auth_as(bob)
    res = client.post("/friend-requests", json={"username": "alice", "level": "close"})
    assert res.status_code == 409


# ---- the gmail sender itself ----

class FakeSMTP:
    instances: list = []

    def __init__(self, host, port, timeout=None):
        self.host, self.port, self.calls, self.sent = host, port, [], []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.calls.append("quit")

    def starttls(self, context=None):
        self.calls.append("starttls")

    def login(self, user, password):
        self.calls.append(("login", user, password))

    def send_message(self, msg):
        self.calls.append("send")
        self.sent.append(msg)


def test_gmail_send_uses_starttls_login_and_multipart(monkeypatch):
    from app.services import email

    FakeSMTP.instances.clear()
    monkeypatch.setattr(email.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(settings, "GMAIL_ADDRESS", "team6@gmail.com")
    monkeypatch.setattr(settings, "GMAIL_APP_PASSWORD", "abcdabcdabcdabcd")

    email.gmail_send(email.Email(to="bob@example.com", subject="Hi", text="plain", html="<p>html</p>"))

    (smtp,) = FakeSMTP.instances
    assert (smtp.host, smtp.port) == ("smtp.gmail.com", 587)
    assert smtp.calls == ["starttls", ("login", "team6@gmail.com", "abcdabcdabcdabcd"), "send", "quit"]
    (msg,) = smtp.sent
    assert msg["From"] == "Social Scheduler <team6@gmail.com>"
    assert msg["To"] == "bob@example.com"
    assert [p.get_content_type() for p in msg.iter_parts()] == ["text/plain", "text/html"]


def test_send_email_failure_is_logged_not_raised(monkeypatch, caplog):
    from app.services import email

    def boom(_):
        raise OSError("smtp down")

    monkeypatch.setattr(email, "sender", boom)
    email.send_email(email.Email(to="x@example.com", subject="s", text="t"))
    assert "failed to send email to x@example.com" in caplog.text


def test_accept_still_succeeds_when_email_fails(client, auth_as, session, monkeypatch, alice, bob):
    from app.services import email

    log_in(client, auth_as, alice)
    req_id = send(client, auth_as, alice, bob)

    def boom(_):
        raise OSError("smtp down")

    monkeypatch.setattr(email, "sender", boom)
    auth_as(bob)
    assert client.post(f"/friend-requests/{req_id}/accept").status_code == 200
    assert [r.status for r in rows(session)] == [STATUS_ACCEPTED]
