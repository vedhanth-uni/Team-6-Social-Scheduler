import { apiFetch } from './api';

export interface UserProfile {
    id: string;
    username: string;
    display_name: string;
    email: string | null;
    calendar_id: number;
    friend_count:number;
}

export async function getMyProfile(): Promise<UserProfile> {
    return apiFetch('/me');
}

export async function updateProfileUsername(data: {
    username?:string;
    display_name?: string; }): Promise<UserProfile>{
        return apiFetch('/me', {
            method: 'PATCH',
            body: JSON.stringify(data),
        });
    }
