# test-only backend for the frontend -> backend pipeline tests (frontend/src/pipeline/*.pipeline.*)
#
#   python backend/tests/pipeline_server.py --port 8765
#
# it is the REAL app (every router, query and permission check) on a throwaway sqlite file. the
# only thing swapped out is the Supabase login: instead of a real JWT the frontend tests send
# "Authorization: Bearer test-<name>", and <name> becomes the logged in user.
# the vitest global setup starts and stops this for you, nobody has to run it by hand.

import argparse
import os
import sys
import tempfile
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # so `import app` works from anywhere

_db = Path(tempfile.mkdtemp(prefix="scheduler-pipeline-")) / "pipeline.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_db}"  # never the real database
os.environ["GMAIL_ADDRESS"] = ""                # friend request emails get printed, not sent
os.environ["GMAIL_APP_PASSWORD"] = ""

import uvicorn  # noqa: E402
from fastapi import Depends, Header, HTTPException  # noqa: E402
from sqlmodel import SQLModel  # noqa: E402

from app import models  # noqa: E402,F401
from app.database import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.supabase_auth import get_current_claims, get_current_user_id  # noqa: E402

NAMESPACE = uuid.UUID("00000000-0000-0000-0000-00000000e2e0")


def test_user_name(authorization: str = Header(default="")) -> str:
    if not authorization.startswith("Bearer test-"):
        raise HTTPException(401, "Not logged in")
    return authorization.removeprefix("Bearer test-")


def fake_user_id(name: str = Depends(test_user_name)) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, name)


def fake_claims(name: str = Depends(test_user_name)) -> dict:
    return {"email": f"{name}@example.com", "user_metadata": {"full_name": name.title()}}


app.dependency_overrides[get_current_user_id] = fake_user_id
app.dependency_overrides[get_current_claims] = fake_claims

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    SQLModel.metadata.create_all(engine)
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")
