# a friend's events for the friends checklist on the dashboard
#
#   GET /friends/{profile_id}/events?start=...&end=...
#
# you have to be friends (accepted). close friends see public + close, professional
# friends see public + professional, private events never show. events your friend
# joined count as their close-friends events, so only close friends see those.

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import or_
from sqlmodel import Session, func, select

from app.auth_profile import current_profile
from app.database import get_session
from app.models.calendar import Calendar
from app.models.event import Attendee, Event
from app.models.friendships import STATUS_ACCEPTED, Friendship
from app.models.profile import Profile
from app.services import recurrence

router = APIRouter(tags=["Friends"])

VISIBLE_TO = {
    "close": {"public", "close"},
    "professional": {"public", "professional"},
}


def friendship_level(a: uuid.UUID, b: uuid.UUID, session: Session) -> str | None:
    friendship = session.exec(
        select(Friendship).where(
            Friendship.status == STATUS_ACCEPTED,
            or_(
                (Friendship.sender_id == a) & (Friendship.reciever_id == b),
                (Friendship.sender_id == b) & (Friendship.reciever_id == a),
            ),
        )
    ).first()
    return friendship.level if friendship else None


def going_counts(event_ids: list[int], session: Session) -> dict[int, int]:
    # the host plus everyone who joined
    if not event_ids:
        return {}
    rows = session.exec(
        select(Attendee.event_id, func.count()).where(Attendee.event_id.in_(event_ids)).group_by(Attendee.event_id)
    ).all()
    joined = dict(rows)
    return {i: joined.get(i, 0) + 1 for i in event_ids}


def joined_ids(user_id: uuid.UUID, event_ids: list[int], session: Session) -> set[int]:
    if not event_ids:
        return set()
    return set(session.exec(
        select(Attendee.event_id).where(Attendee.user_id == user_id, Attendee.event_id.in_(event_ids))
    ).all())


class FriendOccurrence(BaseModel):
    event_id: int
    title: str
    location: str | None
    start: datetime
    end: datetime
    all_day: bool
    visibility: str
    is_host: bool = True
    going: int = 1
    joined: bool = False


@router.get("/friends/{profile_id}/events", response_model=list[FriendOccurrence])
def friend_events(
    profile_id: uuid.UUID,
    start: datetime = Query(description="window start, iso (no offset = utc)"),
    end: datetime = Query(description="window end, iso (no offset = utc)"),
    me: Profile = Depends(current_profile),
    session: Session = Depends(get_session),
):
    start = start if start.tzinfo else start.replace(tzinfo=timezone.utc)
    end = end if end.tzinfo else end.replace(tzinfo=timezone.utc)
    if end <= start:
        raise HTTPException(422, "end must be after start")

    level = friendship_level(me.id, profile_id, session)
    if level is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You're not friends with that user")

    allowed = VISIBLE_TO.get(level, {"public"})
    cal_ids = select(Calendar.id).where(Calendar.owner_id == profile_id, Calendar.deleted_at == None)  # noqa: E711
    events = session.exec(
        select(Event).where(
            Event.calendar_id.in_(cal_ids),
            Event.deleted_at == None,  # noqa: E711
            Event.visibility.in_(allowed),
        )
    ).all()

    attending = []
    if level == "close":
        attending = session.exec(
            select(Event).join(Attendee, Attendee.event_id == Event.id).where(
                Attendee.user_id == profile_id,
                Event.deleted_at == None,  # noqa: E711
            )
        ).all()

    hosted_ids = {ev.id for ev in events}
    attending = [ev for ev in attending if ev.id not in hosted_ids]
    ids = [ev.id for ev in [*events, *attending]]
    going = going_counts(ids, session)
    mine = joined_ids(me.id, ids, session)

    out = []
    for ev in [*events, *attending]:
        hosting = ev.id in hosted_ids
        for s, e in recurrence.expand(ev.start_local, ev.end_local, ev.timezone, ev.rrule, start, end):
            out.append(FriendOccurrence(
                event_id=ev.id,
                title=ev.title,
                location=ev.location,
                start=s,
                end=e,
                all_day=ev.all_day,
                visibility=ev.visibility if hosting else "close",
                is_host=hosting,
                going=going[ev.id],
                joined=ev.id in mine,
            ))
    out.sort(key=lambda o: o.start)
    return out
