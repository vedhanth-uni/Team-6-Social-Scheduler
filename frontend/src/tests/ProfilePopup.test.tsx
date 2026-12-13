import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ProfilePopup from '../components/ProfilePopup';

//mock the profile API so it doesn't make an actual backend request
vi.mock('../api files/profileApi', () => ({
    getMyProfile: vi.fn(),
    updateProfileUsername: vi.fn(),
}));
vi.mock('../api files/friendsApi', () => ({
    fetchFriends: vi.fn(),
}));
vi.mock('../api files/supabaseClient', () => ({
    supabase: { auth: { signOut: vi.fn().mockResolvedValue({ error: null }) } },
}));

import { getMyProfile } from '../api files/profileApi';
import { supabase } from '../api files/supabaseClient';

describe('ProfilePopup', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('opens the popup when the profile icon is clicked', async () => {
        vi.mocked(getMyProfile).mockResolvedValue({
            id: 'test-user-id',
            username: 'testuser',
            display_name: 'Test User',
            email: 'test@example.com',
            calendar_id: 1,
            friend_count: 0,
        });

        render(<ProfilePopup />);

        //popup should not be visible initially
        expect(screen.queryByText('Test User')).not.toBeInTheDocument();

        //click the profile icon
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));

        //popup should display the username
        expect(await screen.findByText('Test User')).toBeInTheDocument();
    });

    it('displays the username when the profile loads', async () => {
        vi.mocked(getMyProfile).mockResolvedValue({
            id: 'test-user-id',
            username: 'testuser',
            display_name: 'Test User',
            email: 'test@example.com',
            calendar_id: 1,
            friend_count: 0,
        });

        render(<ProfilePopup />);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));
        expect(await screen.findByText('@testuser')).toBeInTheDocument();
    });

    it('displays an error message when the profile fails to load', async () => {
        vi.mocked(getMyProfile).mockRejectedValue(
            new Error('Failed to fetch profile')
        );

        render(<ProfilePopup />);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));
        expect(await screen.findByText('Could not load profile information.')).toBeInTheDocument();
    });


    it('closes the popup when the profile icon is clicked again', async () => {
        vi.mocked(getMyProfile).mockResolvedValue({
            id: 'test-user-id',
            username: 'testuser',
            display_name: 'Test User',
            email: 'test@example.com',
            calendar_id: 1,
            friend_count: 0,
        });

        render(<ProfilePopup />);
        const profileButton = screen.getByRole('button', { name: 'Toggle profile' });
        fireEvent.click(profileButton);
        expect(await screen.findByText('Test User')).toBeInTheDocument();
        fireEvent.click(profileButton);
        expect(screen.queryByText('Test User')).not.toBeInTheDocument();
    });

    it('displays a loading message while the profile is being fetched', () => {
        vi.mocked(getMyProfile).mockReturnValue(new Promise(() => {}));
        render(<ProfilePopup />);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));
        expect(screen.getByText('Loading profile...')).toBeInTheDocument();
    });

    it('does not fetch profile information before the popup is opened', () => {
        render(<ProfilePopup />);
        expect(getMyProfile).not.toHaveBeenCalled();
    });

    it('logs out of this browser when Log out is clicked', async () => {
        vi.mocked(getMyProfile).mockResolvedValue({
            id: 'test-user-id',
            username: 'testuser',
            display_name: 'Test User',
            email: 'test@example.com',
            calendar_id: 1,
            friend_count: 0,
        });

        render(<ProfilePopup />);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

        expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });

    it('still offers Log out when the profile fails to load', async () => {
        vi.mocked(getMyProfile).mockRejectedValue(new Error('Failed to fetch profile'));

        render(<ProfilePopup />);
        fireEvent.click(screen.getByRole('button', { name: 'Toggle profile' }));

        expect(await screen.findByText('Could not load profile information.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    });
});
