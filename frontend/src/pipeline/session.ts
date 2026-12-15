// who is "logged in" for the pipeline tests. the supabase client is replaced (see setup.ts) so
// apiFetch sends "Bearer test-<name>", which the test backend turns into that user.
import { vi } from 'vitest';

const state = vi.hoisted(() => ({ name: null as string | null }));

export const currentUser = () => state.name;
export const loginAs = (name: string | null) => { state.name = name; };

export const fakeSupabase = {
    auth: {
        getSession: async () => ({
            data: {
                session: state.name
                    ? { access_token: `test-${state.name}`, user: { id: state.name, email: `${state.name}@example.com` } }
                    : null,
            },
        }),
        getUser: async () => ({ data: { user: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: async () => ({ error: null }),
    },
};
