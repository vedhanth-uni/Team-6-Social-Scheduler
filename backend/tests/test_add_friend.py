import sys
import uuid
from unittest.mock import Mock, patch

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

# Fake database
database = Mock()
database.get_session = Mock()
sys.modules["app.database"] = database

# Fake authentication
auth_profile = Mock()
auth_profile.current_profile = Mock()
sys.modules["app.auth_profile"] = auth_profile

# Import application code after setting up mocks
from app.schemas.friend import FriendRequestCreate
from app.models.friendships import STATUS_PENDING, STATUS_ACCEPTED
from app.routers import friends


def test_send_friend_request():
    #create the current user
    me = Mock()
    me.id = uuid.uuid4()
    me.username = "alice"
    me.display_name = "Alice"

    # Create the person Alice wants to add
    target = Mock()
    target.id = uuid.uuid4()
    target.username = "bob"
    target.display_name = "Bob"

    # Fake database session
    session = Mock()

    # First query: find Bob by username
    # Second query: check whether a friendship already exists
    query_result = Mock()
    query_result.first.side_effect = [target, None]
    session.exec.return_value = query_result

    # No email associated with Bob WHY 
    session.get.return_value = None

    # Request body
    body = FriendRequestCreate(
        username="bob",
        level='close'
    )

    # Fake background task handler
    background = Mock()

    # Mock Friendship creation
    with patch.object(friends, "row_between", return_value=None):
        with patch.object(friends, "Friendship", wraps=friends.Friendship) as mock_friendship:
            with patch.object(friends, "to_read", return_value="success"):
                result = friends.send_request(
                    body=body,
                    background=background,
                    me=me,
                    session=session
                )


    # Check returned result
    assert result == "success"

    # Check that the friendship was created with the correct information
    mock_friendship.assert_called_once_with(
        sender_id=me.id,
        reciever_id=target.id,
        level='close'
    )

    # Check database operations
    session.commit.assert_called_once()

    # Get the actual object passed to session.add()
    added_friendship = session.add.call_args.args[0]

    session.commit.assert_called_once()
    session.refresh.assert_called_once_with(added_friendship)

    # Verify the actual friendship object
    assert added_friendship.sender_id == me.id
    assert added_friendship.reciever_id == target.id
    assert added_friendship.level == "close"
    assert added_friendship.status == STATUS_PENDING

    # Check email behavior (no email, so no background task)
    background.add_task.assert_not_called()

def test_send_friend_request_sends_email():
    #create the current user
    me = Mock()
    me.id = uuid.uuid4()
    me.username = "alice"
    me.display_name = "Alice"

    # Create the person Alice wants to add
    target = Mock()
    target.id = uuid.uuid4()
    target.username = "bob"
    target.display_name = "Bob"
    target.email = "bob@example.com"

    # Fake database session
    session = Mock()

    # First query: find Bob by username
    # Second query: check whether a friendship already exists
    query_result = Mock()
    query_result.first.side_effect = [target, None]
    session.exec.return_value = query_result

    # There is an email associated with Bob  
    #session.get.return_value = "bob@example.com"

    # Request body
    body = FriendRequestCreate(
        username="bob",
        level='close'
    )

    # Fake background task handler
    background = Mock()


    with patch.object(friends, "row_between", return_value=None):
        with patch.object(friends, "email_of", return_value="bob@example.com"):
            with patch.object(
                friends, "friend_request_email", return_value="email content"
            ) as mock_email:
                 with patch.object(friends, "to_read", return_value="success"):

                    result = friends.send_request(
                        body=body,
                        background=background,
                        me=me,
                        session=session
                    )
            
    # Verify email was scheduled
    background.add_task.assert_called_once_with(
        friends.send_email,
        "email content"
    )    

def test_send_friend_request_self():
    me = Mock()
    me.id = uuid.uuid4()

    target = Mock()
    target.id = me.id

    session = Mock()
    session.exec.return_value.first.return_value = target

    body = FriendRequestCreate(
        username="alice",
        level='close'
    )

    with pytest.raises(HTTPException) as exc_info:
        friends.send_request(
            body=body,
            background=Mock(),
            me=me,
            session=session
        )

    assert exc_info.value.status_code == 400
    session.add.assert_not_called()
    session.commit.assert_not_called()    

def test_send_friend_request_already_friends():
    me = Mock()
    me.id = uuid.uuid4()

    target = Mock()
    target.id = uuid.uuid4()
    target.display_name = "Bob"

    existing = Mock()
    existing.status = STATUS_ACCEPTED

    session = Mock()

    query_result = Mock()
    query_result.first.side_effect = [target, existing]
    session.exec.return_value = query_result

    body = FriendRequestCreate(
        username="bob",
        level='close'
    )

    with pytest.raises(HTTPException) as exc_info:
        friends.send_request(
            body=body,
            background=Mock(),
            me=me,
            session=session
        )

    assert exc_info.value.status_code == 409
    session.add.assert_not_called()
    session.commit.assert_not_called()

def test_send_friend_request_duplicate():
    me = Mock()
    me.id = uuid.uuid4()

    target = Mock()
    target.id = uuid.uuid4()

    existing = Mock()
    existing.status = STATUS_PENDING
    existing.sender_id = me.id

    session = Mock()

    query_result = Mock()
    query_result.first.side_effect = [target, existing]
    session.exec.return_value = query_result

    body = FriendRequestCreate(
        username="bob",
        level='close'
    )

    with pytest.raises(HTTPException) as exc_info:
        friends.send_request(
            body=body,
            background=Mock(),
            me=me,
            session=session
        )

    assert exc_info.value.status_code == 409
    session.add.assert_not_called()
    session.commit.assert_not_called()    