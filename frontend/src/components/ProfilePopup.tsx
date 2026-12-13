import { useState, useEffect } from 'react';
import { UserRound } from 'lucide-react';
import './ProfilePopup.css';
import { getMyProfile, updateProfileUsername } from '../api files/profileApi';
import type { UserProfile } from '../api files/profileApi';
import { fetchFriends } from '../api files/friendsApi';
import type { Friend } from '../api files/friendsApi';
import { supabase } from '../api files/supabaseClient';

function ProfilePopup() {
    const [showProfile, setShowProfile] = useState(false);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const [showFriends, setShowFriends] = useState(false);
    const [friends, setFriends] = useState<Friend[]>([]);
    const [friendsLoading, setFriendsLoading] = useState(false);
    const [friendsError, setFriendsError] = useState('');

    const [editUsername, setEditUsername] = useState(false);
    const [newUsername, setNewUsername] = useState('');
    const [savingUsername, setSavingUsername] = useState(false);
    const [usernameError, setUsernameError] = useState('');
    const [usernameSuccess, setUsernameSuccess]= useState('');
    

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

    async function logOut() {
        // 'local' ends the session in this browser only. AuthProvider sees it end and
        // RequireAuth sends the page back to login
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) console.error('Error logging out:', error);
    }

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
    async function saveUsername(){
        const username = newUsername.trim().toLowerCase().replace(/^@+/, '');
        const validChar = 'abcdefghijklmnopqrstuvwxyz0123456789_';
        if(username.length < 3 || username.length >30){
            setUsernameError('Username must be between 3 and 30 characters.')
            return;
        }
        for(const char of username){
            if(!validChar.includes(char)){
                setUsernameError('Username can only contain, letters, numbers, and underscores');
                return;
            }
        }
        try{
            setSavingUsername(true);
            setUsernameError('');
            setUsernameSuccess('');
            const updatedProfile = await updateProfileUsername({
                username: username,
                display_name: username,
            });
            setProfile(updatedProfile);
            setEditUsername(false);
            setUsernameSuccess('Username updated successfully!');
        }
        catch(error){
            console.error('Error updating username:', error);
            setUsernameError('Could not update username.');
        }
        finally{
            setSavingUsername(false);
        }
    }

    return (
    <div className="profile-container">
        <button
            className="profile-icon"
            aria-label="Toggle profile"
            onClick={() => {
                setShowProfile(!showProfile);
                if(showProfile){
                    setUsernameSuccess('');
                }
            }}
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
                        {!editUsername && <p>@{profile.username}</p>}

                        {usernameSuccess && (
                            <p className="username-success">
                                {usernameSuccess}
                            </p>
                        )}

                        {editUsername && (
                            <div className="username-edit">
                                <label htmlFor="username-input">
                                   Username
                                </label>

                                <div className="username-input-wrapper">
                                    <span>@</span>
                                    <input
                                        id="username-input"
                                        type="text"
                                        value={newUsername}
                                        onChange={(e) => {
                                            setNewUsername(e.target.value);
                                            setUsernameError('');
                                        }}
                                        maxLength={30}
                                        placeholder="Enter username"
                                    />
                                </div>

                                {usernameError && (
                                    <p className="username-error">
                                        {usernameError}
                                    </p>
                                )}

                                <div className="username-actions">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditUsername(false);
                                            setUsernameError('');
                                        }}
                                        disabled={savingUsername}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="button"
                                        onClick={saveUsername}
                                        disabled={savingUsername}
                                    >
                                        {savingUsername ? 'Saving...' : 'Save'}
                                    </button>
                                </div>
                            </div>
                        )}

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

                                {!friendsLoading &&
                                    !friendsError &&
                                    friends.length === 0 && (
                                        <li>No friends yet</li>
                                    )}

                                {friends.map((f) => (
                                    <li key={f.user.id}>
                                        <span className="friend-name">
                                            {f.user.display_name}
                                        </span>
                                        <span className="friend-username">
                                            @{f.user.username}
                                        </span>
                                        <span className={`friend-level level-${f.level}`}>
                                            {f.level}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {!editUsername && (
                            <button
                                type="button"
                                className="edit-profile-button"
                                onClick={() => {
                                    setNewUsername(profile.username);
                                    setEditUsername(true);
                                    setUsernameError('');
                                    setUsernameSuccess('');
                                }}
                            >
                                Edit Username
                            </button>
                        )}
                    </>
                )}

                <button type="button" className="logout-button" onClick={logOut}>
                    Log out
                </button>
            </div>
        )}
    </div>
);
}

export default ProfilePopup;