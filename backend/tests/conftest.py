# shared setup for the API tests (test_calendars_api.py, test_events_api.py)
#
# these tests run the real FastAPI app against a throwaway SQLite database, so they exercise the
# actual routes, queries and permission checks instead of mocks. nothing touches Supabase.
#
# the older test files (test_create_event.py etc.) replace app.database / app.supabase_auth with
# mocks when pytest imports them. everything the real app needs is imported at the top of THIS
# file first (pytest loads conftest.py before them), so the two styles can live side by side.

import os
import tempfile
import uuid

# must happen before app.database is imported: it reads DATABASE_URL at import time
_tmp = tempfile.mkdtemp(prefix="scheduler-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel

from app import models  
from app.database import engine, get_session
from app.main import app
from app.models.friendships import STATUS_ACCEPTED, Friendship
from app.supabase_auth import get_current_claims, get_current_user_id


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
    SQLModel.metadata.drop_all(engine)
    SQLModel.metadata.create_all(engine)

    holder: dict = {}
    wrapper = Api(TestClient(app), engine)

    def fake_user_id():
        return wrapper.current.id

    def fake_claims():
        return {"email": wrapper.current.email, "user_metadata": {"full_name": wrapper.current.name.title()}}

    def session_dep():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_current_user_id] = fake_user_id
    app.dependency_overrides[get_current_claims] = fake_claims
    app.dependency_overrides[get_session] = session_dep
    try:
        yield wrapper
    finally:
        app.dependency_overrides.clear()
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