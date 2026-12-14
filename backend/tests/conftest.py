# shared setup for every backend test.
#
# the tests run the real FastAPI app against a throwaway database, so they exercise the actual
# routes, queries and permission checks. every test drops and recreates all tables, so this must
# never be the real database.
#
# TEST_DATABASE_URL can be a throwaway local postgres (same engine as supabase), e.g.
#   postgresql+psycopg://postgres:postgres@localhost:5432/scheduler_test
# leave it unset and the tests use a temporary sqlite file.
#
# two styles of fixture live here:
#   client + auth_as + make_profile   (friends, friend requests, email, ics import)
#   api + alice/bob/carol             (calendars and events)

import os
import tempfile
import uuid
from pathlib import Path

# app.database reads DATABASE_URL on import, so this has to run before anything from app is imported
TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{Path(tempfile.mkdtemp()) / 'test.db'}"
if "supabase" in TEST_DATABASE_URL:
    raise RuntimeError("TEST_DATABASE_URL points at supabase. The tests wipe every table, use a local database.")
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import Session, SQLModel  # noqa: E402

# load the real app now, before pytest collects the test files. some of them put fakes in
# sys.modules["app.database"] / ["app.supabase_auth"] at import time, and anything imported after
# that would get the fakes instead of the real database.
from app import database, main, supabase_auth  # noqa: E402
from app.models.friendships import STATUS_ACCEPTED, Friendship  # noqa: E402
from app.models.profile import Profile  # noqa: E402
from app.services import email  # noqa: E402


# ---- client + auth_as style ----

class AuthAs:
    # swaps the logged in user for a test instead of verifying a real supabase token

    def __init__(self) -> None:
        self.profile_id: uuid.UUID | None = None
        self.email: str | None = None

    def __call__(self, profile, email: str | None = None) -> None:
        self.profile_id = profile.id
        self.email = email or f"{profile.username}@example.com"

    def claims(self) -> dict:
        assert self.profile_id is not None, "call auth_as(profile) before making a request"
        return {"sub": str(self.profile_id), "email": self.email}


@pytest.fixture
def session():
    SQLModel.metadata.drop_all(database.engine)
    SQLModel.metadata.create_all(database.engine)
    with Session(database.engine) as db:
        yield db


@pytest.fixture
def auth_as():
    auth = AuthAs()
    main.app.dependency_overrides[supabase_auth.get_current_claims] = auth.claims
    yield auth
    main.app.dependency_overrides.clear()


@pytest.fixture
def outbox(monkeypatch):
    # emails the app sends during a test land here instead of going out
    sent: list = []
    monkeypatch.setattr(email, "sender", sent.append)
    return sent


@pytest.fixture
def client(session, auth_as, outbox):
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def make_profile(session):
    def make(username: str) -> Profile:
        profile = Profile(id=uuid.uuid4(), username=username, display_name=username.title())
        session.add(profile)
        session.commit()
        session.refresh(profile)
        return profile

    return make


# ---- api + alice/bob/carol style ----

class User:
    def __init__(self, name: str):
        self.name = name
        self.id = uuid.uuid4()
        self.email = f"{name}@example.com"


class Api:
    """a test client that can switch which user is 'logged in'"""

    def __init__(self, client: TestClient, db_engine):
        self.client = client
        self.engine = db_engine
        self.current: User | None = None

    def login(self, user: User) -> "Api":
        self.current = user
        return self

    def get(self, *a, **kw):
        return self.client.get(*a, **kw)

    def post(self, *a, **kw):
        return self.client.post(*a, **kw)

    def patch(self, *a, **kw):
        return self.client.patch(*a, **kw)

    def delete(self, *a, **kw):
        return self.client.delete(*a, **kw)

    def register(self, user: User) -> User:
        """first request makes the profile + calendar, same as a real first login"""
        self.login(user)
        assert self.get("/me").status_code == 200
        return user

    def befriend(self, a: User, b: User, level: str = "close") -> None:
        with Session(self.engine) as s:
            s.add(Friendship(sender_id=a.id, reciever_id=b.id, status=STATUS_ACCEPTED, level=level))
            s.commit()


@pytest.fixture()
def api():
    engine = database.engine
    SQLModel.metadata.drop_all(engine)
    SQLModel.metadata.create_all(engine)

    wrapper = Api(TestClient(main.app), engine)

    def fake_user_id():
        return wrapper.current.id

    def fake_claims():
        return {"email": wrapper.current.email, "user_metadata": {"full_name": wrapper.current.name.title()}}

    def session_dep():
        with Session(engine) as s:
            yield s

    main.app.dependency_overrides[supabase_auth.get_current_user_id] = fake_user_id
    main.app.dependency_overrides[supabase_auth.get_current_claims] = fake_claims
    main.app.dependency_overrides[database.get_session] = session_dep
    try:
        yield wrapper
    finally:
        main.app.dependency_overrides.clear()
        SQLModel.metadata.drop_all(engine)


@pytest.fixture()
def alice(api):
    return api.register(User("alice"))


@pytest.fixture()
def bob(api):
    return api.register(User("bob"))


@pytest.fixture()
def carol(api):
    return api.register(User("carol"))
