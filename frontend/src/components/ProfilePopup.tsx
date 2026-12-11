import { useState, useEffect } from 'react';
import { UserRound } from 'lucide-react';
import './ProfilePopup.css';
import { getMyProfile } from '../api files/profileApi';
import type { UserProfile } from '../api files/profileApi';
import { fetchFriends } from '../api files/friendsApi';
import type { Friend } from '../api files/friendsApi';

function ProfilePopup() {
    const [showProfile, setShowProfile] = useState(false);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const [showFriends, setShowFriends] = useState(false);
    const [friends, setFriends] = useState<Friend[]>([]);
    const [friendsLoading, setFriendsLoading] = useState(false);
    const [friendsError, setFriendsError] = useState('');

    useEffect(() => {
        if (!showProfile) return;

        async function fetchProfile() {
            try {
                setLoading(true);
                setError('');
                const data = await getMyProfile();
                setProfile(data);
            } catch (error) {
                console.error('Error fetching profile:', error);
                setError('Could not load profile information.');
            } finally {
                setLoading(false);
            }
        }

        fetchProfile();
    }, [showProfile]);

    async function toggleFriends() {
        if (showFriends) {
            setShowFriends(false);
            return;
        }
        setShowFriends(true);
        try {
            setFriendsLoading(true);
            setFriendsError('');
            setFriends(await fetchFriends());
        } catch (error) {
            console.error('Error fetching friends:', error);
            setFriendsError('Could not load friends.');
        } finally {
            setFriendsLoading(false);
        }
    }

    return (
        <div className="profile-container">
            <button
                className="profile-icon"
                aria-label="Toggle profile"
                onClick={() => setShowProfile(!showProfile)}
            >
                <UserRound size={50} />
            </button>

            {showProfile && (
                <div className="profile-popup">
                    {loading && <p>Loading profile...</p>}
                    {error && <p>{error}</p>}
                    {profile && !loading && (
                        <>
                            <h3>{profile.display_name}</h3>
                            <p>@{profile.username}</p>

                            <button
                                type="button"
                                className="friend-count-button"
                                onClick={toggleFriends}
                                aria-expanded={showFriends}
                            >
                                <strong>{profile.friend_count}</strong>{' '}
                                {profile.friend_count === 1 ? 'friend' : 'friends'}
                            </button>

                            {showFriends && (
                                <ul className="friend-list">
                                    {friendsLoading && <li>Loading...</li>}
                                    {friendsError && <li>{friendsError}</li>}
                                    {!friendsLoading && !friendsError && friends.length === 0 && (
                                        <li>No friends yet</li>
                                    )}
                                    {friends.map((f) => (
                                        <li key={f.user.id}>
                                            <span className="friend-name">{f.user.display_name}</span>
                                            <span className="friend-username">@{f.user.username}</span>
                                            <span className={`friend-level level-${f.level}`}>{f.level}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default ProfilePopup;